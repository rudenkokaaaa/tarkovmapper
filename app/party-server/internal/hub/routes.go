package hub

import "tarkov-screenshot-analyzer/party-server/internal/models"

func (h *Hub) handleRoute(client *models.Client, msg *models.RouteMessage) {
	if client == nil {
		return
	}
	h.mu.RLock()
	defer h.mu.RUnlock()
	group := h.parties[client.GetParty()]
	current := h.clients[client.ID] == client
	if group == nil || !current {
		h.sendError(client.Conn, models.ErrCodeNotInParty, "Join a group to share routes")
		return
	}
	member := false
	for _, candidate := range group.GetMembers() {
		if candidate == client {
			member = true
		}
	}
	if !member {
		return
	}
	if msg.Op == "raid_end" && group.GetHost() != client.ID {
		h.sendError(client.Conn, models.ErrCodeInvalidParty, "Only the group leader can reset raid routes")
		return
	}
	if msg.Op == "add" {
		msg.Author = client.DisplayName
		msg.Color = group.RouteColor(client.ID)
	}
	var state models.RouteState
	var err error
	if msg.Op == "plan" {
		state, err = group.EditPlan(client, *msg)
	} else {
		state, err = group.EditRoute(*msg)
	}
	if err != nil {
		h.sendError(client.Conn, models.ErrCodeInvalidMessage, err.Error())
		return
	}
	for _, member := range group.GetMembers() {
		h.sendMessage(member.Conn, state)
	}
}
