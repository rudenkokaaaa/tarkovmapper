package main

import (
	"fmt"

	"tarkov-screenshot-analyzer/internal/config"
)

// applyHotkeys registers replacements before releasing the old bindings, so a
// failed registration never disables a working shortcut.
// Call with hotkeyMu held when invoked after startup.
func (a *App) applyHotkeys(cfg *config.Config) error {
	if cfg.MapHotkey == "" {
		cfg.MapHotkey = "Alt+X"
	}
	if cfg.MinimapHotkey == "" {
		cfg.MinimapHotkey = "Alt+M"
	}
	mapMods, mapKey, err := parseMinimapHotkey(cfg.MapHotkey)
	if err != nil {
		return err
	}
	miniMods, miniKey, err := parseMinimapHotkey(cfg.MinimapHotkey)
	if err != nil {
		return err
	}
	if mapMods == miniMods && mapKey == miniKey {
		return fmt.Errorf("клавиши оверлея и мини-карты должны различаться")
	}

	var newMap, newMini func()
	if cfg.MapHotkey != a.activeMapHotkey {
		newMap, err = registerMapHotkey(cfg.MapHotkey, func() {
			if err := a.toggleLargeMapWindow(true); err != nil {
				a.logError(fmt.Sprintf("%s: %v", cfg.MapHotkey, err))
			}
		})
		if err != nil {
			return fmt.Errorf("клавиша оверлея: %w", err)
		}
	}
	if cfg.MinimapHotkey != a.activeMinimapHotkey {
		newMini, err = registerMinimapHotkey(cfg.MinimapHotkey, func() {
			a.overlayServer.Broadcast(map[string]interface{}{"type": "toggleMinimapVisibility"})
		})
		if err != nil {
			if newMap != nil {
				newMap()
			}
			return fmt.Errorf("клавиша мини-карты: %w", err)
		}
	}
	if newMap != nil {
		if a.stopMapHotkey != nil {
			a.stopMapHotkey()
		}
		a.stopMapHotkey = newMap
		a.activeMapHotkey = cfg.MapHotkey
	}
	if newMini != nil {
		if a.stopMinimapHotkey != nil {
			a.stopMinimapHotkey()
		}
		a.stopMinimapHotkey = newMini
		a.activeMinimapHotkey = cfg.MinimapHotkey
	}
	return nil
}
