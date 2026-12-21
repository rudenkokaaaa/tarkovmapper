package main

import (
	"fmt"
	"strings"
)

func parseMinimapHotkey(s string) (uintptr, uintptr, error) {
	switch s {
	case "Alt+M":
		return 1, 'M', nil
	case "Ctrl+Alt+M":
		return 3, 'M', nil
	case "Ctrl+Shift+M":
		return 6, 'M', nil
	case "Alt+F8":
		return 1, 0x77, nil
	default:
		return 0, 0, fmt.Errorf("неподдерживаемая комбинация: %s", strings.TrimSpace(s))
	}
}
func (a *App) setMinimapHotkey(s string) error {
	a.hotkeyMu.Lock()
	defer a.hotkeyMu.Unlock()
	if a.activeMinimapHotkey == s {
		return nil
	}
	stop, err := registerMinimapHotkey(s, func() { a.overlayServer.Broadcast(map[string]interface{}{"type": "toggleMinimapVisibility"}) })
	if err != nil {
		return err
	}
	if a.stopMinimapHotkey != nil {
		a.stopMinimapHotkey()
	}
	a.stopMinimapHotkey = stop
	a.activeMinimapHotkey = s
	a.stateMutex.Lock()
	a.config.MinimapHotkey = s
	cfg := a.config
	a.stateMutex.Unlock()
	return a.SaveConfig(cfg)
}
