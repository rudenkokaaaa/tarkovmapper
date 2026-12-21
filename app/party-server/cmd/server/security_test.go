//go:build cgo

package main

import (
	"github.com/gorilla/websocket"
	"net/http"
	"net/http/httptest"
	"strings"
	"tarkov-screenshot-analyzer/party-server/internal/auth"
	"tarkov-screenshot-analyzer/party-server/internal/hub"
	"tarkov-screenshot-analyzer/party-server/internal/storage"
	"testing"
	"time"
)

func TestWebSocketRejectsMissingRevokedAndForgedIdentity(t *testing.T) {
	store, err := storage.NewStorage(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer store.Close()
	h := hub.NewHub(store)
	defer h.Close()
	server := &Server{hub: h, auth: auth.New(store)}
	httpServer := httptest.NewServer(http.HandlerFunc(server.handleWebSocket))
	defer httpServer.Close()
	url := "ws" + strings.TrimPrefix(httpServer.URL, "http")
	if c, r, err := websocket.DefaultDialer.Dial(url, nil); err == nil {
		c.Close()
		t.Fatal("unauthenticated upgrade accepted")
	} else if r.StatusCode != 401 {
		t.Fatal(r.StatusCode)
	}
	a, err := store.RegisterAccount("alice", "test-password-12345", "Alice")
	if err != nil {
		t.Fatal(err)
	}
	b, err := store.RegisterAccount("bravo", "test-password-12345", "Bravo")
	if err != nil {
		t.Fatal(err)
	}
	c, _, err := websocket.DefaultDialer.Dial(url, http.Header{"Authorization": []string{"Bearer " + a.AccessToken}})
	if err != nil {
		t.Fatal(err)
	}
	defer c.Close()
	if err = c.WriteJSON(map[string]string{"type": "register", "clientId": b.ClientID, "displayName": "Alice"}); err != nil {
		t.Fatal(err)
	}
	c.SetReadDeadline(time.Now().Add(2 * time.Second))
	var response map[string]interface{}
	if err = c.ReadJSON(&response); err != nil {
		t.Fatal(err)
	}
	if response["type"] != "error" {
		t.Fatal("identity forgery accepted", response)
	}
	if err = store.Revoke(a.AccessToken); err != nil {
		t.Fatal(err)
	}
	if c, _, err := websocket.DefaultDialer.Dial(url, http.Header{"Authorization": []string{"Bearer " + a.AccessToken}}); err == nil {
		c.Close()
		t.Fatal("revoked token accepted")
	}
}

func TestGroupSharesPositionsWithoutRaidCode(t *testing.T) {
	store, err := storage.NewStorage(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer store.Close()
	h := hub.NewHub(store)
	defer h.Close()
	server := &Server{hub: h, auth: auth.New(store)}
	httpServer := httptest.NewServer(http.HandlerFunc(server.handleWebSocket))
	defer httpServer.Close()
	connect := func(login string) *websocket.Conn {
		session, err := store.RegisterAccount(login, "abcde", login)
		if err != nil {
			t.Fatal(err)
		}
		conn, _, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(httpServer.URL, "http"), http.Header{"Authorization": []string{"Bearer " + session.AccessToken}})
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { conn.Close() })
		conn.WriteJSON(map[string]string{"type": "register", "clientId": session.ClientID, "displayName": login})
		readType(t, conn, "registered")
		return conn
	}
	a, b := connect("alpha"), connect("bravo")
	a.WriteJSON(map[string]string{"type": "create_party"})
	code := readType(t, a, "party_created")["partyCode"].(string)
	b.WriteJSON(map[string]string{"type": "join_party", "partyCode": code})
	readType(t, b, "party_joined")
	a.WriteJSON(map[string]string{"type": "party_map", "map": "woods"})
	readType(t, a, "party_map")
	if msg := readType(t, b, "party_map"); msg["map"] != "woods" {
		t.Fatal(msg)
	}
	b.WriteJSON(map[string]string{"type": "party_map", "map": "customs"})
	b.SetReadDeadline(time.Now().Add(3 * time.Second))
	var denied map[string]interface{}
	if err := b.ReadJSON(&denied); err != nil || denied["type"] != "error" {
		t.Fatal("member changed map", denied, err)
	}
	a.WriteJSON(map[string]interface{}{"type": "position", "map": "woods", "x": 12, "y": 3, "z": 7})
	if msg := readType(t, b, "position_update"); msg["map"] != "woods" {
		t.Fatal(msg)
	}
}
