package models

import (
	"errors"
	"regexp"
)

type PlanProgress struct {
	Active     []string `json:"active"`
	Completed  []string `json:"completed"`
	Objectives []string `json:"objectives"`
	Priority   string   `json:"priority"`
	Mode       string   `json:"mode"`
	Name       string   `json:"name"`
	Version    uint64   `json:"version"`
}

var catalogID = regexp.MustCompile("^[0-9a-f]{24}$")

func (p *Party) EditPlan(client *Client, m RouteMessage) (RouteState, error) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.Members[client.ID] != client || m.PartyCode != p.Code || m.Epoch != p.routeEpoch {
		return RouteState{}, errors.New("group or raid changed")
	}
	if m.Plan == nil {
		delete(p.plans, client.ID)
	} else {
		plan := *m.Plan
		if len(plan.Active) > 800 || len(plan.Completed) > 1000 || len(plan.Objectives) > 4000 || (plan.Mode != "PvP" && plan.Mode != "PvE" && plan.Mode != "unknown") || (plan.Priority != "" && !catalogID.MatchString(plan.Priority)) {
			return RouteState{}, errors.New("invalid planning progress")
		}
		for _, ids := range [][]string{plan.Active, plan.Completed, plan.Objectives} {
			for _, id := range ids {
				if !catalogID.MatchString(id) {
					return RouteState{}, errors.New("invalid catalog ID")
				}
			}
		}
		plan.Name = client.DisplayName
		plan.Version = p.routeRevision + 1
		if p.plans == nil {
			p.plans = make(map[string]PlanProgress)
		}
		p.plans[client.ID] = plan
	}
	p.routeRevision++
	return p.routeSnapshotLocked(), nil
}
