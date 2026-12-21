package main

import (
	"testing"

	"tarkov-screenshot-analyzer/internal/config"
)

func TestHotkeyChoicesAndConflicts(t *testing.T) {
	for _, shortcut := range []string{"Alt+X", "Alt+M", "Ctrl+Alt+X", "Ctrl+Alt+M", "Ctrl+Shift+M", "Alt+F8"} {
		if _, _, err := parseMinimapHotkey(shortcut); err != nil {
			t.Errorf("%s: %v", shortcut, err)
		}
	}
	if _, _, err := parseMinimapHotkey("Win+X"); err == nil {
		t.Fatal("unsupported shortcut accepted")
	}
	app := &App{}
	cfg := config.DefaultConfig()
	cfg.MinimapHotkey = cfg.MapHotkey
	if err := app.applyHotkeys(cfg); err == nil {
		t.Fatal("same shortcut accepted for both actions")
	}
}
