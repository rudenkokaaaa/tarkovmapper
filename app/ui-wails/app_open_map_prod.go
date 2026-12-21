//go:build !dev

package main

import (
	"fmt"
	"os"
	"os/exec"
	"strings"
)

// OpenMapWindow — production build.
//
// Spawns a second instance of this executable with --map-window, which opens
// a standalone Tarkov Nexus window that loads tarkov.dev and auto-injects the
// party markers script.  No browser, no Tampermonkey.
//
// Only one map window is allowed at a time. If one is already running, the
// call is a no-op (logged as info).
func (a *App) OpenMapWindow() error {
	return a.openMapWindow(false)
}

// ToggleLargeMapWindow controls the full-size map without closing the minimap.
func (a *App) ToggleLargeMapWindow() error { return a.toggleLargeMapWindow(false) }

func (a *App) toggleLargeMapWindow(returnFocus bool) error {
	a.mapWindowMu.Lock()
	if a.largeMapWindowCmd != nil {
		cmd := a.largeMapWindowCmd
		a.largeMapWindowCmd = nil
		a.mapWindowMu.Unlock()
		if err := cmd.Process.Kill(); err != nil {
			return err
		}
		if returnFocus {
			return focusGameWindow()
		}
		return nil
	}
	a.mapWindowMu.Unlock()
	return a.openMapWindow(true, returnFocus)
}

func (a *App) openMapWindow(large bool, returnFocus ...bool) error {
	exe, err := os.Executable()
	if err != nil {
		a.logWarning("Could not resolve executable path, falling back to browser")
		return a.openTarkovDevMap()
	}

	args := []string{"--map-window"}
	if len(returnFocus) > 0 && returnFocus[0] {
		args = append(args, "--return-game-focus")
	}
	if a.overlayControlToken != "" {
		args = append(args, "--overlay-token="+a.overlayControlToken)
	}
	if large {
		args = append(args, "--large-map-window")
	}

	if a.config.RemoteID != "" && a.config.RemoteID != "your_remote_id_here" {
		args = append(args, "--remote-id="+a.config.RemoteID)
	}

	// Open on the current detected map so the window shows the right map immediately
	status := a.GetStatus()
	if m, ok := status["currentNormalizedMap"].(string); ok && m != "" {
		args = append(args, "--map-name="+m)
	} else if m, ok := status["currentMap"].(string); ok && m != "" {
		args = append(args, "--map-name="+m)
	}

	cmd := exec.Command(exe, args...)

	// Strip dev-server env vars — the child is a production binary and must not
	// try to connect to a Vite dev server that isn't running.
	filtered := make([]string, 0, len(os.Environ()))
	for _, e := range os.Environ() {
		if !strings.HasPrefix(e, "WAILS_VITE_DEV_SERVER") {
			filtered = append(filtered, e)
		}
	}
	cmd.Env = filtered

	// Check, start, and register under one lock so two overlapping clicks
	// cannot both observe a nil cmd and spawn two windows. The cmd pointer
	// is the liveness flag — Wait nils it — so we never read ProcessState.
	a.mapWindowMu.Lock()
	active := a.mapWindowCmd
	if large {
		active = a.largeMapWindowCmd
	}
	if active != nil {
		a.mapWindowMu.Unlock()
		a.logInfo("Map window is already open")
		return nil
	}
	if err := cmd.Start(); err != nil {
		a.mapWindowMu.Unlock()
		a.logError(fmt.Sprintf("Failed to spawn map window: %v", err))
		return a.openTarkovDevMap()
	}
	if large {
		a.largeMapWindowCmd = cmd
	} else {
		a.mapWindowCmd = cmd
	}
	a.mapWindowMu.Unlock()

	go func() {
		cmd.Wait()
		a.mapWindowMu.Lock()
		if large && a.largeMapWindowCmd == cmd {
			a.largeMapWindowCmd = nil
		}
		if !large && a.mapWindowCmd == cmd {
			a.mapWindowCmd = nil
		}
		a.mapWindowMu.Unlock()
	}()

	a.logInfo("Opened party map window")
	return nil
}
