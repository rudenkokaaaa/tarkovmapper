//go:build cgo

package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	"tarkov-screenshot-analyzer/party-server/internal/auth"
	"tarkov-screenshot-analyzer/party-server/internal/hub"
	"tarkov-screenshot-analyzer/party-server/internal/storage"
)

func TestTwoClientsExchangePositionWithSQLite(t *testing.T) {
	store, err := storage.NewStorage(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer store.Close()
	server := &Server{hub: hub.NewHub(store), auth: auth.New(store)}
	defer server.hub.Close()
	httpServer := httptest.NewServer(http.HandlerFunc(server.handleWebSocket))
	defer httpServer.Close()
	url := "ws" + strings.TrimPrefix(httpServer.URL, "http")
	connect := func(id, name string) *websocket.Conn {
		session, err := store.RegisterAccount(id, "test-password-12345", name)
		if err != nil {
			t.Fatal(err)
		}
		conn, _, err := websocket.DefaultDialer.Dial(url, http.Header{"Authorization": []string{"Bearer " + session.AccessToken}})
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _ = conn.Close() })
		if err := conn.WriteJSON(map[string]string{"type": "register", "clientId": session.ClientID, "displayName": name}); err != nil {
			t.Fatal(err)
		}
		readType(t, conn, "registered")
		return conn
	}
	a := connect("aaaaaaaa-1111-1111-1111-111111111111", "Alpha")
	b := connect("bbbbbbbb-2222-2222-2222-222222222222", "Bravo")
	if err := a.WriteJSON(map[string]string{"type": "create_party"}); err != nil {
		t.Fatal(err)
	}
	created := readType(t, a, "party_created")
	code, _ := created["partyCode"].(string)
	if code == "" {
		t.Fatal("server returned empty party code")
	}
	if err := b.WriteJSON(map[string]string{"type": "join_party", "partyCode": code}); err != nil {
		t.Fatal(err)
	}
	readType(t, b, "party_joined")
	a.WriteJSON(map[string]interface{}{"type": "raid_session", "sessionId": "confirmed-raid-1", "sharePosition": true})
	a.WriteJSON(map[string]string{"type": "ping"})
	readType(t, a, "pong")
	b.WriteJSON(map[string]interface{}{"type": "raid_session", "sessionId": "confirmed-raid-1", "sharePosition": true})
	b.WriteJSON(map[string]string{"type": "ping"})
	readType(t, b, "pong")
	if err := a.WriteJSON(map[string]interface{}{"type": "position", "map": "woods", "x": 12.5, "y": 3.0, "z": -7.25}); err != nil {
		t.Fatal(err)
	}
	message := readType(t, b, "position_update")
	pos, _ := message["position"].(map[string]interface{})
	if message["map"] != "woods" || pos["x"] != 12.5 || pos["y"] != float64(3) || pos["z"] != -7.25 {
		t.Fatalf("unexpected update: %#v", message)
	}
}

func readType(t *testing.T, conn *websocket.Conn, typ string) map[string]interface{} {
	t.Helper()
	_ = conn.SetReadDeadline(time.Now().Add(5 * time.Second))
	for {
		_, data, err := conn.ReadMessage()
		if err != nil {
			t.Fatalf("waiting for %s: %v", typ, err)
		}
		var message map[string]interface{}
		if err := json.Unmarshal(data, &message); err != nil {
			t.Fatal(err)
		}
		if message["type"] == typ {
			return message
		}
		if message["type"] == "error" {
			t.Fatalf("server error: %#v", message)
		}
	}
}
