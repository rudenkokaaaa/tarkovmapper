package main

import (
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
