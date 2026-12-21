package models

import (
	"errors"
	"math"
	"sort"
)

type RouteStroke struct {
	ID     string       `json:"id"`
	Map    string       `json:"map"`
	Points [][2]float64 `json:"points"`
	Author string       `json:"author,omitempty"`
	Color  string       `json:"color,omitempty"`
}
type RouteMessage struct {
	Type  string `json:"type"`
	Op    string `json:"op"`
	Epoch uint64 `json:"epoch"`
	RouteStroke
	PartyCode string        `json:"partyCode"`
	Plan      *PlanProgress `json:"plan"`
}
type RouteState struct {
	Type      string                  `json:"type"`
	PartyCode string                  `json:"partyCode"`
	Revision  uint64                  `json:"revision"`
	Epoch     uint64                  `json:"epoch"`
	Strokes   []RouteStroke           `json:"strokes"`
	Plans     map[string]PlanProgress `json:"plans,omitempty"`
}

func (p *Party) RouteColor(id string) string {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.routeColors == nil {
		p.routeColors = make(map[string]string)
	}
	if color := p.routeColors[id]; color != "" {
		return color
	}
	palette := []string{"#ffce54", "#65d6ac", "#70b7ff", "#f28fb3", "#c5a1ff", "#ff986e", "#83dce2", "#e0e77c"}
	used := make(map[string]bool)
	for _, color := range p.routeColors {
		used[color] = true
	}
	for _, color := range palette {
		if !used[color] {
			p.routeColors[id] = color
			return color
		}
	}
	color := palette[len(p.routeColors)%len(palette)]
	p.routeColors[id] = color
	return color
}

func (p *Party) RouteSnapshot() RouteState {
	p.mu.RLock()
	defer p.mu.RUnlock()
	return p.routeSnapshotLocked()
}
func (p *Party) routeSnapshotLocked() RouteState {
	s := RouteState{Type: "party_routes", PartyCode: p.Code, Revision: p.routeRevision, Epoch: p.routeEpoch, Strokes: []RouteStroke{}}
	s.Plans = make(map[string]PlanProgress, len(p.plans))
	for id, plan := range p.plans {
		s.Plans[id] = plan
	}
	for _, stroke := range p.routes {
		s.Strokes = append(s.Strokes, stroke)
	}
	sort.Slice(s.Strokes, func(i, j int) bool { return s.Strokes[i].ID < s.Strokes[j].ID })
	return s
}
func (p *Party) EditRoute(m RouteMessage) (RouteState, error) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if m.Epoch != p.routeEpoch {
		return RouteState{}, errors.New("raid route has already been reset")
	}
	if m.Op == "raid_end" {
		p.routes = make(map[string]RouteStroke)
		p.plans = nil
		p.routeEpoch++
		p.routeRevision++
		return p.routeSnapshotLocked(), nil
	}
	if len(m.Map) == 0 || len(m.Map) > 64 {
		return RouteState{}, errors.New("invalid route map")
	}
	for _, c := range m.Map {
		if !(c >= 'a' && c <= 'z' || c >= '0' && c <= '9' || c == '-') {
			return RouteState{}, errors.New("invalid route map")
		}
	}
	switch m.Op {
	case "add":
		if len(m.ID) == 0 || len(m.ID) > 96 || len(m.Points) < 2 || len(m.Points) > 256 {
			return RouteState{}, errors.New("invalid stroke")
		}
		for _, point := range m.Points {
			for _, v := range point {
				if math.IsNaN(v) || math.IsInf(v, 0) || math.Abs(v) > 1e7 {
					return RouteState{}, errors.New("invalid route coordinate")
				}
			}
		}
		if p.routes == nil {
			p.routes = make(map[string]RouteStroke)
		}
		if _, exists := p.routes[m.ID]; exists {
			return p.routeSnapshotLocked(), nil
		}
		if len(p.routes) >= 128 {
			return RouteState{}, errors.New("route limit reached; delete old strokes")
		}
		m.Points = append([][2]float64(nil), m.Points...)
		p.routes[m.ID] = m.RouteStroke
	case "delete":
		if stroke, ok := p.routes[m.ID]; ok && stroke.Map == m.Map {
			delete(p.routes, m.ID)
		}
	case "clear":
		for id, stroke := range p.routes {
			if stroke.Map == m.Map {
				delete(p.routes, id)
			}
		}
	default:
		return RouteState{}, errors.New("invalid route operation")
	}
	p.routeRevision++
	return p.routeSnapshotLocked(), nil
}
