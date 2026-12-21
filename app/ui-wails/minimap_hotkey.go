package main

import (
	"fmt"
	"strings"
)

func parseMinimapHotkey(s string) (uintptr, uintptr, error) {
	switch s {
	case "Alt+X":
		return 1, 'X', nil
	case "Alt+M":
		return 1, 'M', nil
	case "Ctrl+Alt+M":
		return 3, 'M', nil
	case "Ctrl+Shift+M":
		return 6, 'M', nil
	case "Alt+F8":
		return 1, 0x77, nil
	case "Ctrl+Alt+X":
		return 3, 'X', nil
	default:
		return 0, 0, fmt.Errorf("неподдерживаемая комбинация: %s", strings.TrimSpace(s))
	}
}
func (a *App) setMinimapHotkey(s string) error {
	a.stateMutex.RLock()
	cfg := *a.config
	a.stateMutex.RUnlock()
	cfg.MinimapHotkey = s
	return a.SaveConfig(&cfg)
}
