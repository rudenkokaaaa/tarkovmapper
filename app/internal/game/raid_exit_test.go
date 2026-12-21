package game

import (
	"testing"
	"time"
)

func TestRaidExitComesOnlyFromLiveLog(t *testing.T) {
	watcher := NewWatcher(questTestLogger{})
	events := make(chan interface{}, 2)
	watcher.OnEvent("raidExited", func(data interface{}) { events <- data })
	watcher.processLogEvent("Got notification | UserMatchOver", time.Now(), true)
	watcher.processLogEvent("Got notification | UserMatchOver", time.Now(), false)
	select {
	case <-events:
	case <-time.After(time.Second):
		t.Fatal("live raid exit missing")
	}
	select {
	case <-events:
		t.Fatal("historical log emitted raid exit")
	case <-time.After(20 * time.Millisecond):
	}
}
