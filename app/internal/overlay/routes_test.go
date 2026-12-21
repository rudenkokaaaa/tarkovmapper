package overlay

import (
	"encoding/json"
	"testing"
)

func TestRoutesSnapshotRejectsOldAndOtherGroupState(t *testing.T) {
	s := NewServer(0, nopLogger{})
	s.SetRouteGroup("A")
	send := func(code string, revision uint64, strokes []RouteStroke) {
		b, _ := json.Marshal(RouteState{Type: "party_routes", PartyCode: code, Revision: revision, Strokes: strokes})
		s.ReceiveRoutes(b)
	}
	send("A", 2, []RouteStroke{{ID: "line", Map: "woods", Points: [][2]float64{{1, 2}, {3, 4}}}})
	send("B", 20, nil)
	send("A", 1, nil)
	if len(s.routes.Strokes) != 1 {
		t.Fatal("stale or foreign snapshot replaced current routes")
	}
	send("A", 3, []RouteStroke{})
	if len(s.snapshotState()["routes"].(RouteState).Strokes) != 0 {
		t.Fatal("deletion missing from reconnect snapshot")
	}
	s.SetRouteGroup("")
	send("A", 4, []RouteStroke{{ID: "stale"}})
	if len(s.routes.Strokes) != 0 {
		t.Fatal("routes leaked after leaving group")
	}
}
