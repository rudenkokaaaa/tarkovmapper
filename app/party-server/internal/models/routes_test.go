package models

import (
	"math"
	"testing"
)

func TestRouteColorsAreStableAndDistinct(t *testing.T) {
	p := NewParty("GROUP", "host")
	seen := map[string]bool{}
	for _, id := range []string{"a", "b", "c", "d", "e"} {
		color := p.RouteColor(id)
		if seen[color] || color != p.RouteColor(id) { t.Fatalf("color for %s is duplicated or unstable: %s", id, color) }
		seen[color] = true
	}
}

func TestRouteEditsAndMapIsolation(t *testing.T) {
	p := NewParty("GROUP", "host")
	add := RouteMessage{Op: "add", RouteStroke: RouteStroke{ID: "a", Map: "customs", Points: [][2]float64{{1, 2}, {3, 4}}}}
	state, err := p.EditRoute(add)
	if err != nil || len(state.Strokes) != 1 {
		t.Fatalf("add: %+v %v", state, err)
	}
	add.ID = "b"
	add.Map = "woods"
	if _, err = p.EditRoute(add); err != nil {
		t.Fatal(err)
	}
	state, err = p.EditRoute(RouteMessage{Op: "clear", RouteStroke: RouteStroke{Map: "customs"}})
	if err != nil || len(state.Strokes) != 1 || state.Strokes[0].Map != "woods" {
		t.Fatalf("clear must affect only current map: %+v", state)
	}
	state, err = p.EditRoute(RouteMessage{Op: "delete", RouteStroke: RouteStroke{ID: "b", Map: "woods"}})
	if err != nil || len(state.Strokes) != 0 || state.Revision != 4 {
		t.Fatalf("delete: %+v %v", state, err)
	}
	if len(p.RouteSnapshot().Strokes) != 0 {
		t.Fatal("deleted stroke returned in snapshot")
	}
}
func TestRouteRejectsInvalidAndOversizedStrokes(t *testing.T) {
	p := NewParty("GROUP", "host")
	for _, points := range [][][2]float64{nil, {{1, 2}}, {{math.NaN(), 2}, {3, 4}}, {{1e8, 2}, {3, 4}}, make([][2]float64, 257)} {
		if _, err := p.EditRoute(RouteMessage{Op: "add", RouteStroke: RouteStroke{ID: "a", Map: "woods", Points: points}}); err == nil {
			t.Fatal("accepted invalid stroke")
		}
	}
	if len(p.RouteSnapshot().Strokes) != 0 {
		t.Fatal("invalid stroke mutated state")
	}
}

func TestRaidResetRejectsDelayedDrawing(t *testing.T) {
	p := NewParty("GROUP", "host")
	old := RouteMessage{Op: "add", RouteStroke: RouteStroke{ID: "before", Map: "woods", Points: [][2]float64{{1, 2}, {3, 4}}}}
	if _, err := p.EditRoute(old); err != nil {
		t.Fatal(err)
	}
	state, err := p.EditRoute(RouteMessage{Op: "raid_end"})
	if err != nil || state.Epoch != 1 || len(state.Strokes) != 0 {
		t.Fatalf("reset: %+v %v", state, err)
	}
	if _, err = p.EditRoute(old); err == nil {
		t.Fatal("delayed stroke resurrected previous raid")
	}
	old.ID = "next-raid"
	old.Epoch = state.Epoch
	if _, err = p.EditRoute(old); err != nil {
		t.Fatal(err)
	}
	if _, err = p.EditRoute(RouteMessage{Op: "raid_end"}); err == nil {
		t.Fatal("delayed reset erased the next raid")
	}
	if snapshot := p.RouteSnapshot(); len(snapshot.Strokes) != 1 || snapshot.Strokes[0].ID != "next-raid" {
		t.Fatalf("delayed reset changed the current route: %+v", snapshot)
	}
}
