package main

import (
	"context"
	"errors"
	"testing"
	"time"
)

func TestGameExitAfterObservedRunning(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	states := []struct {
		running bool
		err     error
	}{{false, nil}, {true, nil}, {false, errors.New("access unavailable")}, {true, nil}, {false, nil}}
	calls := 0
	closed := false
	waitForGameExit(ctx, time.Millisecond, func() (bool, error) { s := states[calls]; calls++; return s.running, s.err }, func() { closed = true })
	if !closed || calls != len(states) {
		t.Fatalf("closed=%v calls=%d", closed, calls)
	}
}
