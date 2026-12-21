package main

import (
	"encoding/json"
	"tarkov-screenshot-analyzer/internal/config"
)

// DiagnosticReport uses an allowlist so paths, credentials and log contents
// cannot accidentally enter a report copied for support.
func (a *App) DiagnosticReport() string {
	a.stateMutex.RLock()
	report := map[string]interface{}{"appVersion": config.AppVersion, "protocolVersion": config.ProtocolVersion, "server": config.APIBaseURL, "connected": centralPartyState.connected, "registered": centralPartyState.registered, "inParty": centralPartyState.inParty, "memberCount": len(centralPartyState.members)}
	integration := a.integration
	a.stateMutex.RUnlock()
	if integration != nil {
		status := integration.GetStatus()
		for _, key := range []string{"initialized", "monitoring", "currentMap", "currentNormalizedMap", "lastPositionUpdate"} {
			if value, ok := status[key]; ok {
				report[key] = value
			}
		}
	}
	data, _ := json.MarshalIndent(report, "", "  ")
	return string(data)
}
