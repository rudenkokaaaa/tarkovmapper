package main

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"fmt"
	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
	"io"
	"net/http"
	"net/url"
	"strings"

	"tarkov-screenshot-analyzer/internal/mapwindow"
)

// initializeOverlayControl connects the separate overlay window to the main
// process. The secret is passed to the child, never exposed to the map iframe.
func (a *App) initializeOverlayControl() {
	secret := make([]byte, 32)
	if _, err := rand.Read(secret); err != nil {
		a.logError("Overlay control unavailable: " + err.Error())
		return
	}
	a.overlayControlToken = hex.EncodeToString(secret)
	a.overlayServer.SetControlHandler(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || subtle.ConstantTimeCompare([]byte(r.Header.Get("X-Overlay-Token")), []byte(a.overlayControlToken)) != 1 {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		var request struct {
			Action string `json:"action"`
			Value  string `json:"value"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 200*1024)).Decode(&request); err != nil {
			http.Error(w, "invalid request", http.StatusBadRequest)
			return
		}
		var err error
		switch request.Action {
		case "status":
		case "plan":
			var input struct {
				PartyCode string          `json:"partyCode"`
				Epoch     uint64          `json:"epoch"`
				Plan      json.RawMessage `json:"plan"`
			}
			if err = json.Unmarshal([]byte(request.Value), &input); err == nil {
				data, _ := json.Marshal(map[string]interface{}{"op": "plan", "partyCode": input.PartyCode, "epoch": input.Epoch, "plan": input.Plan})
				err = a.sharePartyRoute(data)
			}
		case "connect":
			name := strings.TrimSpace(request.Value)
			if name == "" || len([]rune(name)) > 16 {
				err = fmt.Errorf("Введите ник от 1 до 16 символов")
			} else {
				err = a.ConnectToPartyServer(name)
			}
		case "disconnect":
			err = a.DisconnectFromPartyServer()
		case "create":
			_, err = a.CreateCentralParty()
		case "join":
			err = a.JoinCentralParty(strings.TrimSpace(request.Value))
		case "leave":
			err = a.LeaveCentralParty()
		case "open-minimap":
			err = a.OpenMapWindow()
		case "minimap-hotkey":
			err = a.setMinimapHotkey(request.Value)
		case "select-quest":
			id := strings.TrimSpace(request.Value)
			if len(id) > 64 {
				err = fmt.Errorf("invalid quest ID")
			} else {
				a.overlayServer.SelectQuest(id)
			}
		case "open-quest-guide":
			link, parseErr := url.Parse(request.Value)
			if parseErr != nil || link.Scheme != "https" || link.Hostname() != "mrsouer.com" || !strings.HasPrefix(link.Path, "/ru/eft/wiki/quests/") || link.User != nil || link.Port() != "" {
				err = fmt.Errorf("invalid guide URL")
			} else {
				wailsRuntime.BrowserOpenURL(a.ctx, link.String())
			}
		case "map-layers":
			var layers map[string]bool
			if json.Unmarshal([]byte(request.Value), &layers) != nil {
				err = fmt.Errorf("invalid layers")
			} else {
				a.overlayServer.Broadcast(map[string]interface{}{"type": "mapLayers", "layers": layers})
			}
		case "minimap-position":
			switch request.Value {
			case "top-left", "top-right", "bottom-left", "bottom-right":
				a.overlayServer.Broadcast(map[string]interface{}{"type": "minimapSettings", "position": request.Value})
			default:
				err = fmt.Errorf("invalid position")
			}
		case "minimap-pin":
			a.overlayServer.Broadcast(map[string]interface{}{"type": "minimapSettings", "pin": true})
		case "minimap-shape":
			if request.Value != "circle" && request.Value != "square" {
				err = fmt.Errorf("invalid shape")
			} else {
				a.overlayServer.Broadcast(map[string]interface{}{"type": "minimapSettings", "shape": request.Value})
			}
		case "minimap-opacity":
			var value int
			if _, e := fmt.Sscanf(request.Value, "%d", &value); e != nil || value < 20 || value > 100 {
				err = fmt.Errorf("invalid opacity")
			} else {
				a.overlayServer.Broadcast(map[string]interface{}{"type": "minimapSettings", "opacity": value})
			}
		default:
			err = fmt.Errorf("unknown action")
		}
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		status := a.GetCentralPartyStatus()
		if state, ok := mapwindow.NewStore(mapWindowStatePath()).Load(); ok {
			status["minimapShape"] = string(state.EffectiveShape())
			status["minimapOpacity"] = state.EffectiveOpacity()
		}
		a.stateMutex.RLock()
		status["minimapHotkey"] = a.config.MinimapHotkey
		a.stateMutex.RUnlock()
		_ = json.NewEncoder(w).Encode(status)
	})
}
