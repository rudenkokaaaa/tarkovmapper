package overlay

import (
	"bytes"
	_ "embed"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"image/png"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
)

//go:embed mapassets/maps.json
var mapCatalogJSON []byte

//go:embed mapassets/labels-ru.json
var mapLabelsRU []byte

//go:embed mapassets/localmap.html
var localMapPage []byte

type mapVariant struct {
	Projection string      `json:"projection"`
	SVGPath    string      `json:"svgPath"`
	TilePath   string      `json:"tilePath"`
	SVGBase    string      `json:"svgLayer"`
	Bounds     [][]float64 `json:"bounds"`
	SVGBounds  [][]float64 `json:"svgBounds"`
	Rotation   float64     `json:"coordinateRotation"`
	Transform  []float64   `json:"transform"`
	Author     string      `json:"author"`
	AuthorLink string      `json:"authorLink"`
	Labels     []mapLabel  `json:"labels"`
}
type mapLabel struct {
	Position []float64 `json:"position"`
	Text     string    `json:"text"`
}
type mapGroup struct {
	Name string       `json:"normalizedName"`
	Maps []mapVariant `json:"maps"`
}
type localMap struct {
	Name       string      `json:"name"`
	Asset      string      `json:"asset"`
	Tiles      string      `json:"tiles"`
	Layer      string      `json:"layer"`
	Bounds     [][]float64 `json:"bounds"`
	Rotation   float64     `json:"rotation"`
	Transform  []float64   `json:"transform"`
	Author     string      `json:"author"`
	AuthorLink string      `json:"authorLink"`
	Labels     []mapLabel  `json:"labels"`
	Source     string      `json:"-"`
	TileSource string      `json:"-"`
}

var mapNamePattern = regexp.MustCompile(`^[a-z0-9-]+$`)

func availableLocalMaps() []localMap {
	var groups []mapGroup
	if json.Unmarshal(mapCatalogJSON, &groups) != nil {
		return nil
	}
	var translated map[string]string
	_ = json.Unmarshal(mapLabelsRU, &translated)
	var result []localMap
	for _, group := range groups {
		if !mapNamePattern.MatchString(group.Name) {
			continue
		}
		for _, v := range group.Maps {
			u, err := url.Parse(v.SVGPath)
			if v.Projection != "interactive" || len(v.Bounds) < 2 {
				continue
			}
			if v.SVGPath != "" && (err != nil || u.Scheme != "https" || u.Host != "assets.tarkov.dev") {
				continue
			}
			if v.SVGPath == "" && v.TilePath != "" {
				sample := strings.NewReplacer("{z}", "2", "{x}", "0", "{y}", "0").Replace(v.TilePath)
				tu, err := url.Parse(sample)
				if err != nil || tu.Scheme != "https" || tu.Host != "assets.tarkov.dev" {
					continue
				}
			}
			bounds := v.Bounds
			if len(v.SVGBounds) >= 2 {
				bounds = v.SVGBounds
			}
			if len(bounds[0]) < 2 || len(bounds[1]) < 2 {
				continue
			}
			for i := range v.Labels {
				if text := translated[v.Labels[i].Text]; text != "" {
					v.Labels[i].Text = text
				}
			}
			asset := ""
			tiles := ""
			if v.SVGPath != "" {
				asset = "/nexus/map-asset/" + group.Name
			} else if v.TilePath != "" {
				tiles = "/nexus/map-tile/" + group.Name + "/{x}/{y}"
			}
			result = append(result, localMap{Name: group.Name, Asset: asset, Tiles: tiles, Layer: v.SVGBase, Bounds: bounds, Rotation: v.Rotation, Transform: v.Transform, Author: v.Author, AuthorLink: v.AuthorLink, Labels: v.Labels, Source: v.SVGPath, TileSource: v.TilePath})
			break
		}
	}
	return result
}

func (s *Server) mapCacheDir() string {
	dir, err := os.UserCacheDir()
	if err != nil {
		return ""
	}
	return filepath.Join(dir, "TarkovSquadMapper", "maps")
}

func (s *Server) StartMapCacheRefresh() { go s.refreshMapAssets() }

// refreshMapAssets retains the last valid file when offline or an update fails.
func (s *Server) refreshMapAssets() {
	dir := s.mapCacheDir()
	if dir == "" {
		return
	}
	if err := os.MkdirAll(dir, 0700); err != nil {
		s.logger.Warning(fmt.Sprintf("Map cache: %v", err))
		return
	}
	client := &http.Client{Timeout: 45 * time.Second}
	var wg sync.WaitGroup
	limit := make(chan struct{}, 3)
	for _, m := range availableLocalMaps() {
		if m.Source == "" && m.TileSource != "" {
			for x := 0; x < 4; x++ {
				for y := 0; y < 4; y++ {
					wg.Add(1)
					go func(m localMap, x, y int) {
						defer wg.Done()
						limit <- struct{}{}
						defer func() { <-limit }()
						source := strings.NewReplacer("{z}", "2", "{x}", strconv.Itoa(x), "{y}", strconv.Itoa(y)).Replace(m.TileSource)
						path := filepath.Join(dir, fmt.Sprintf("%s-2-%d-%d.png", m.Name, x, y))
						if err := cacheRemoteAsset(client, source, path, false); err == nil {
							s.broadcastRaw(map[string]interface{}{"type": "mapTileUpdated", "map": m.Name, "x": x, "y": y})
						} else {
							s.logger.Debug(fmt.Sprintf("Map tile %s %d/%d: %v", m.Name, x, y, err))
						}
					}(m, x, y)
				}
			}
			continue
		}
		if m.Source == "" {
			continue
		}
		wg.Add(1)
		go func(m localMap) {
			defer wg.Done()
			limit <- struct{}{}
			defer func() { <-limit }()
			if err := cacheMapAsset(client, m.Source, filepath.Join(dir, m.Name+".svg")); err != nil {
				s.logger.Warning(fmt.Sprintf("Map %s: %v", m.Name, err))
			} else {
				s.broadcastRaw(map[string]interface{}{"type": "mapAssetUpdated", "map": m.Name})
			}
		}(m)
	}
	wg.Wait()
}

func cacheMapAsset(client *http.Client, source, path string) error {
	return cacheRemoteAsset(client, source, path, true)
}
func cacheRemoteAsset(client *http.Client, source, path string, svg bool) error {
	req, err := http.NewRequest(http.MethodGet, source, nil)
	if err != nil {
		return err
	}
	req.Header.Set("User-Agent", "TarkovSquadMapper/1.0")
	if info, err := os.Stat(path); err == nil {
		req.Header.Set("If-Modified-Since", info.ModTime().UTC().Format(http.TimeFormat))
	}
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode == http.StatusNotModified {
		return nil
	}
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("HTTP %d", resp.StatusCode)
	}
	const limit = 32 << 20
	data, err := io.ReadAll(io.LimitReader(resp.Body, limit+1))
	if err != nil {
		return err
	}
	if len(data) > limit {
		return fmt.Errorf("map exceeds size limit")
	}
	if !svg {
		if !bytes.HasPrefix(data, []byte{137, 80, 78, 71, 13, 10, 26, 10}) {
			return fmt.Errorf("not a PNG")
		}
		if _, err := png.DecodeConfig(bytes.NewReader(data)); err != nil {
			return fmt.Errorf("invalid PNG: %w", err)
		}
	} else {
		dec := xml.NewDecoder(bytes.NewReader(data))
		for {
			token, err := dec.Token()
			if err != nil {
				return fmt.Errorf("invalid SVG: %w", err)
			}
			if start, ok := token.(xml.StartElement); ok {
				if strings.ToLower(start.Name.Local) != "svg" {
					return fmt.Errorf("not an SVG")
				}
				break
			}
		}
	}
	tmp, err := os.CreateTemp(filepath.Dir(path), ".map-*.tmp")
	if err != nil {
		return err
	}
	defer os.Remove(tmp.Name())
	if _, err = tmp.Write(data); err != nil {
		tmp.Close()
		return err
	}
	if err = tmp.Close(); err != nil {
		return err
	}
	return os.Rename(tmp.Name(), path)
}

func (s *Server) handleMapTile(w http.ResponseWriter, r *http.Request) {
	parts := strings.Split(strings.TrimPrefix(r.URL.Path, "/nexus/map-tile/"), "/")
	if len(parts) != 3 || !mapNamePattern.MatchString(parts[0]) {
		http.NotFound(w, r)
		return
	}
	x, e1 := strconv.Atoi(parts[1])
	y, e2 := strconv.Atoi(parts[2])
	if e1 != nil || e2 != nil || x < 0 || x >= 4 || y < 0 || y >= 4 {
		http.NotFound(w, r)
		return
	}
	for _, m := range availableLocalMaps() {
		if m.Name == parts[0] && m.TileSource != "" && m.Source == "" {
			w.Header().Set("Content-Type", "image/png")
			w.Header().Set("Cache-Control", "no-cache")
			http.ServeFile(w, r, filepath.Join(s.mapCacheDir(), fmt.Sprintf("%s-2-%d-%d.png", m.Name, x, y)))
			return
		}
	}
	http.NotFound(w, r)
}

func (s *Server) handleLocalMapPage(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Write(localMapPage)
}
func (s *Server) handleMapCatalog(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(availableLocalMaps())
}
func (s *Server) handleMapAsset(w http.ResponseWriter, r *http.Request) {
	name := strings.TrimPrefix(r.URL.Path, "/nexus/map-asset/")
	if !mapNamePattern.MatchString(name) {
		http.NotFound(w, r)
		return
	}
	for _, m := range availableLocalMaps() {
		if m.Name == name {
			w.Header().Set("Content-Type", "image/svg+xml")
			w.Header().Set("Cache-Control", "no-cache")
			http.ServeFile(w, r, filepath.Join(s.mapCacheDir(), name+".svg"))
			return
		}
	}
	http.NotFound(w, r)
}
