package overlay

import "encoding/json"

type RouteStroke struct {
	ID     string       `json:"id"`
	Map    string       `json:"map"`
	Points [][2]float64 `json:"points"`
	Author string       `json:"author,omitempty"`
	Color  string       `json:"color,omitempty"`
}
type RouteState struct {
	Type      string          `json:"type"`
	PartyCode string          `json:"partyCode"`
	Revision  uint64          `json:"revision"`
	Epoch     uint64          `json:"epoch"`
	Strokes   []RouteStroke   `json:"strokes"`
	Plans     json.RawMessage `json:"plans,omitempty"`
}

func (s *Server) OnRouteEdit(fn func([]byte) error) { s.onRouteEdit = fn }
func (s *Server) RouteEpoch() uint64 {
	s.stateMu.RLock()
	defer s.stateMu.RUnlock()
	return s.routes.Epoch
}
func (s *Server) SetRouteGroup(code string) {
	s.stateMu.Lock()
	s.routes = RouteState{Type: "party_routes", PartyCode: code, Strokes: []RouteStroke{}}
	state := s.routes
	s.stateMu.Unlock()
	s.broadcastRaw(state)
}
func (s *Server) ReceiveRoutes(data []byte) {
	var state RouteState
	if json.Unmarshal(data, &state) != nil || len(state.Strokes) > 128 {
		return
	}
	s.stateMu.Lock()
	if state.PartyCode == "" || state.PartyCode != s.routes.PartyCode || state.Revision < s.routes.Revision {
		s.stateMu.Unlock()
		return
	}
	s.routes = state
	s.stateMu.Unlock()
	s.broadcastRaw(state)
}
