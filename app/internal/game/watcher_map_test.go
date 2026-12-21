package game

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestNewLogDiscoveredWithExistingMapEvent(t *testing.T) {
	folder := t.TempDir()
	path := filepath.Join(folder, "application_000.log")
	line := "2026-12-16 12:00:00.000|application|TRACE-NetworkGameCreate Location: bigmap, RaidMode: Online\n"
	if err := os.WriteFile(path, []byte(line), 0600); err != nil {
		t.Fatal(err)
	}
	w := NewWatcher(questTestLogger{})
	defer w.Stop()
	events := make(chan string, 2)
	w.OnEvent("mapLoaded", func(v interface{}) { events <- v.(map[string]interface{})["raidInfo"].(RaidInfo).NormalizedMap })
	if err := w.watchLogsFolder(folder); err != nil {
		t.Fatal(err)
	}
	select {
	case got := <-events:
		if got != "customs" {
			t.Fatalf("map = %s", got)
		}
	case <-time.After(time.Second):
		t.Fatal("map event was not replayed for newly discovered log")
	}
	w.watcherMutex.Lock()
	position := w.filePositions[path]
	w.watcherMutex.Unlock()
	if position != int64(len(line)) {
		t.Fatalf("initial position = %d, want %d", position, len(line))
	}
	if err := w.watchLogsFolder(folder); err != nil {
		t.Fatal(err)
	}
	select {
	case got := <-events:
		t.Fatalf("duplicate replay: %s", got)
	case <-time.After(100 * time.Millisecond):
	}
}
