package overlay

import (
	"bytes"
	"image"
	"image/png"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestTileCacheAcceptsPNGAndRetainsItOnInvalidUpdate(t *testing.T) {
	var imageData bytes.Buffer
	if err := png.Encode(&imageData, image.NewRGBA(image.Rect(0, 0, 2, 2))); err != nil {
		t.Fatal(err)
	}
	body := imageData.Bytes()
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { _, _ = w.Write(body) }))
	defer server.Close()
	path := filepath.Join(t.TempDir(), "tile.png")
	if err := cacheRemoteAsset(server.Client(), server.URL, path, false); err != nil {
		t.Fatal(err)
	}
	body = []byte("not a PNG")
	if err := cacheRemoteAsset(server.Client(), server.URL, path, false); err == nil {
		t.Fatal("invalid PNG accepted")
	}
	got, err := os.ReadFile(path)
	if err != nil || !bytes.Equal(got, imageData.Bytes()) {
		t.Fatal("valid cached tile was replaced")
	}
}

func TestMapCacheKeepsLastValidImage(t *testing.T) {
	status := http.StatusOK
	body := `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>`
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(status); _, _ = w.Write([]byte(body)) }))
	defer server.Close()
	path := filepath.Join(t.TempDir(), "map.svg")
	if err := cacheMapAsset(server.Client(), server.URL, path); err != nil {
		t.Fatal(err)
	}
	status = http.StatusBadGateway
	if err := cacheMapAsset(server.Client(), server.URL, path); err == nil {
		t.Fatal("expected network error")
	}
	got, err := os.ReadFile(path)
	if err != nil || string(got) != body {
		t.Fatalf("cached image lost: %q, %v", got, err)
	}
	status = http.StatusOK
	body = "<html>not a map</html>"
	if err := cacheMapAsset(server.Client(), server.URL, path); err == nil {
		t.Fatal("non-SVG accepted")
	}
	got, _ = os.ReadFile(path)
	if string(got) == body {
		t.Fatal("invalid content replaced cached SVG")
	}
}

func TestLocalCatalogHasUsableAssets(t *testing.T) {
	maps := availableLocalMaps()
	if len(maps) == 0 {
		t.Fatal("embedded catalog contains no usable SVG maps")
	}
	for _, m := range maps {
		if len(m.Bounds) < 2 {
			t.Fatalf("incomplete map: %+v", m)
		}
	}
}
