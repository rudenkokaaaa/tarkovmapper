package main

import (
	"path/filepath"
	"tarkov-screenshot-analyzer/internal/config"
	"tarkov-screenshot-analyzer/internal/updater"
	"testing"
)

func TestInitializeUpdaterMigratesBetaToStable(t *testing.T) {
	a := NewApp(t.TempDir())
	a.config = a.createDefaultConfig()
	a.config.UpdateSettings.UpdateChannel = "beta"
	a.config.UpdateSettings.EnableAutoCheck = false
	a.initializeUpdater()
	defer a.updateChecker.Stop()
	if a.updater == nil || a.updater.GetChannel() != updater.ChannelStable || a.config.UpdateSettings.UpdateChannel != "stable" {
		t.Fatal("updater must initialize on the stable channel")
	}
	if a.GetUpdateStatus()["currentVersion"] != a.GetVersion() {
		t.Fatal("settings and application versions must agree")
	}
}

func TestAutoUpdateCheckPersistsForNextLaunch(t *testing.T) {
	dir := t.TempDir()
	a := NewApp(dir)
	a.config = a.createDefaultConfig()
	a.initializeUpdater()
	defer a.updateChecker.Stop()
	if err := a.SetAutoUpdateCheck(true); err != nil {
		t.Fatal(err)
	}
	saved, err := config.LoadConfig(filepath.Join(dir, "config.json"))
	if err != nil {
		t.Fatal(err)
	}
	if !saved.UpdateSettings.EnableAutoCheck || !a.updateChecker.IsRunning() {
		t.Fatal("enabled startup check must be saved and running")
	}
	if err := a.SetAutoUpdateCheck(false); err != nil {
		t.Fatal(err)
	}
	saved, err = config.LoadConfig(filepath.Join(dir, "config.json"))
	if err != nil || saved.UpdateSettings.EnableAutoCheck {
		t.Fatalf("disabled startup check must be saved: %v", err)
	}
}
