package main

import (
	"context"
	"time"
)

// waitForGameExit closes only after the game was observed running. An error
// leaves the last known state unchanged and never counts as a game exit.
func waitForGameExit(ctx context.Context, interval time.Duration, check func() (bool, error), onExit func()) {
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	seen := false
	for {
		running, err := check()
		if err == nil {
			if running {
				seen = true
			} else if seen {
				onExit()
				return
			}
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}
