package monitor

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

type testLogger struct{}

func (testLogger) Debug(string)   {}
func (testLogger) Info(string)    {}
func (testLogger) Warning(string) {}
func (testLogger) Error(string)   {}

func TestMonitorIgnoresExistingAndDetectsNewScreenshot(t *testing.T) {
	dir := t.TempDir()
	old := filepath.Join(dir, "EscapeFromTarkov_old.png")
	if err := os.WriteFile(old, []byte("old"), 0600); err != nil {
		t.Fatal(err)
	}
	m := NewScreenshotMonitor(dir, 50*time.Millisecond, testLogger{})
	detected := make(chan *FileInfo, 4)
	m.OnEvent("eftScreenshot", func(v interface{}) { detected <- v.(*FileInfo) })
	if err := m.StartMonitoring(); err != nil {
		t.Fatal(err)
	}
	defer m.StopMonitoring()
	if err := os.WriteFile(old, []byte("modified"), 0600); err != nil {
		t.Fatal(err)
	}
	newPath := filepath.Join(dir, "EscapeFromTarkov_new.png")
	if err := os.WriteFile(newPath, []byte("new"), 0600); err != nil {
		t.Fatal(err)
	}
	select {
	case got := <-detected:
		if got.Filepath != newPath {
			t.Fatalf("detected old file: %s", got.Filepath)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("new screenshot was not detected")
	}
	select {
	case got := <-detected:
		t.Fatalf("unexpected duplicate or old file: %s", got.Filepath)
	case <-time.After(250 * time.Millisecond):
	}
}

func TestOldCopiedRaidScreenshotIsIgnored(t *testing.T) {
	dir := t.TempDir()
	m := NewScreenshotMonitor(dir, 50*time.Millisecond, testLogger{})
	detected := make(chan interface{}, 1)
	m.OnEvent("eftScreenshot", func(v interface{}) { detected <- v })
	if err := m.StartMonitoring(); err != nil {
		t.Fatal(err)
	}
	defer m.StopMonitoring()
	name := "2020-01-01[12-00]_1.0, 2.0, 3.0_0, 0, 0, 1_7.47.png"
	if err := os.WriteFile(filepath.Join(dir, name), []byte("old"), 0600); err != nil {
		t.Fatal(err)
	}
	select {
	case <-detected:
		t.Fatal("old screenshot was accepted")
	case <-time.After(300 * time.Millisecond):
	}
}
