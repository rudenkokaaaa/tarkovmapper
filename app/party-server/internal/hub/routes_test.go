//go:build cgo

package hub

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

func TestRoutesOverWebSocket(t *testing.T) {
	h := newTestHub(t)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		conn, err := (&websocket.Upgrader{CheckOrigin: func(*http.Request) bool { return true }}).Upgrade(w, r, nil)
		if err == nil {
			h.HandleConnection(conn, strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer "))
		}
	}))
	defer server.Close()
	read := func(c *websocket.Conn, want string) map[string]interface{} {
		t.Helper()
		c.SetReadDeadline(time.Now().Add(5 * time.Second))
		for {
			var msg map[string]interface{}
			if err := c.ReadJSON(&msg); err != nil {
				t.Fatal(err)
			}
			if msg["type"] == want {
				return msg
			}
		}
	}
	dial := func(id string) *websocket.Conn {
		t.Helper()
		session, err := h.storage.RegisterAccount(id, "test-password-12345", id)
		if err != nil {
			t.Fatal(err)
		}
		c, _, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(server.URL, "http"), http.Header{"Authorization": []string{"Bearer " + session.AccessToken}})
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { c.Close() })
		c.WriteJSON(map[string]string{"type": "register", "clientId": session.ClientID, "displayName": id})
		read(c, "registered")
		return c
	}
	a := dial("route-alpha")
	a.WriteJSON(map[string]string{"type": "create_party"})
	code := read(a, "party_created")["partyCode"].(string)
	read(a, "party_routes")
	b := dial("route-bravo")
	b.WriteJSON(map[string]string{"type": "join_party", "partyCode": code})
	read(b, "party_joined")
	read(b, "party_routes")
	a.WriteJSON(map[string]interface{}{"type": "party_route", "op": "add", "id": "line-1", "map": "customs", "points": [][2]float64{{1, 2}, {3, 4}}})
	for _, c := range []*websocket.Conn{a, b} {
		msg := read(c, "party_routes")
		if len(msg["strokes"].([]interface{})) != 1 {
			t.Fatal("route not broadcast")
		}
	}
	quest := "657315ddab5a49b71f098853"
	publish := func(c *websocket.Conn, plan interface{}) {
		t.Helper()
		if err := c.WriteJSON(map[string]interface{}{"type": "party_route", "op": "plan", "partyCode": code, "plan": plan}); err != nil {
			t.Fatal(err)
		}
	}
	checkPlans := func(count int, clients ...*websocket.Conn) {
		t.Helper()
		for _, c := range clients {
			msg := read(c, "party_routes")
			plans, _ := msg["plans"].(map[string]interface{})
			if len(plans) != count {
				t.Fatalf("want %d plans, got %+v", count, plans)
			}
			for _, entry := range plans {
				plan := entry.(map[string]interface{})
				if plan["name"] == "route-alpha" && plan["active"].([]interface{})[0] != quest {
					t.Fatal("other member overwrote active task")
				}
			}
		}
	}
	publish(a, map[string]interface{}{"mode": "PvE", "active": []string{quest}})
	checkPlans(1, a, b)
	publish(b, map[string]interface{}{"mode": "PvE", "completed": []string{quest}})
	checkPlans(2, a, b)
	publish(a, nil)
	checkPlans(1, a, b)
	late := dial("route-late")
	late.WriteJSON(map[string]string{"type": "join_party", "partyCode": code})
	read(late, "party_joined")
	if len(read(late, "party_routes")["strokes"].([]interface{})) != 1 {
		t.Fatal("late join missed route")
	}
	outsider := dial("route-outsider")
	outsider.WriteJSON(map[string]string{"type": "create_party"})
	other := read(outsider, "party_created")["partyCode"].(string)
	read(outsider, "party_routes")
	outsider.WriteJSON(map[string]string{"type": "party_route", "op": "delete", "id": "line-1", "map": "customs", "partyCode": code})
	msg := read(outsider, "party_routes")
	if msg["partyCode"] != other || len(msg["strokes"].([]interface{})) != 0 {
		t.Fatal("foreign group accessed route")
	}
	h.mu.RLock()
	group := h.parties[code]
	h.mu.RUnlock()
	if len(group.RouteSnapshot().Strokes) != 1 {
		t.Fatal("foreign group deleted route")
	}
	b.WriteJSON(map[string]string{"type": "party_route", "op": "delete", "id": "line-1", "map": "customs"})
	for _, c := range []*websocket.Conn{a, b, late} {
		msg := read(c, "party_routes")
		if len(msg["strokes"].([]interface{})) != 0 {
			t.Fatal("deletion not synchronized")
		}
	}
	a.WriteJSON(map[string]interface{}{"type": "party_route", "op": "add", "id": "line-2", "map": "woods", "points": [][2]float64{{5, 6}, {7, 8}}})
	read(a, "party_routes")
	read(b, "party_routes")
	read(late, "party_routes")
	b.WriteJSON(map[string]string{"type": "party_route", "op": "clear", "map": "woods"})
	for _, c := range []*websocket.Conn{a, b, late} {
		if len(read(c, "party_routes")["strokes"].([]interface{})) != 0 {
			t.Fatal("clear not synchronized")
		}
	}
	a.WriteJSON(map[string]interface{}{"type": "party_route", "op": "add", "id": "last-raid", "map": "customs", "points": [][2]float64{{1, 2}, {3, 4}}})
	for _, c := range []*websocket.Conn{a, b, late} {
		read(c, "party_routes")
	}
	b.WriteJSON(map[string]string{"type": "party_route", "op": "raid_end"})
	read(b, "error")
	if len(group.RouteSnapshot().Strokes) != 1 {
		t.Fatal("non-leader reset raid")
	}
	a.WriteJSON(map[string]string{"type": "party_route", "op": "raid_end"})
	for _, c := range []*websocket.Conn{a, b, late} {
		msg := read(c, "party_routes")
		if msg["epoch"] != float64(1) || len(msg["strokes"].([]interface{})) != 0 {
			t.Fatal("leader raid reset not synchronized")
		}
	}
	b.WriteJSON(map[string]interface{}{"type": "party_route", "op": "add", "epoch": 0, "id": "late-old-raid", "map": "customs", "points": [][2]float64{{1, 2}, {3, 4}}})
	read(b, "error")
	if len(group.RouteSnapshot().Strokes) != 0 {
		t.Fatal("delayed stroke survived raid reset")
	}

}
