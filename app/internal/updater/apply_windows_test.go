//go:build windows

package updater

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestApplyWindowsUpdateRejectsModifiedPayload(t *testing.T) {
	dir := t.TempDir()
	target := filepath.Join(dir, "client.exe")
	staged := filepath.Join(dir, "replacement.exe")
	if err := os.WriteFile(target, []byte("old"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(staged, []byte("new"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := ApplyWindowsUpdate(target, staged, strings.Repeat("0", 64)); err == nil {
		t.Fatal("modified update must not replace the original executable")
	}
	got, err := os.ReadFile(target)
	if err != nil || string(got) != "old" {
		t.Fatalf("original executable was modified: %q, %v", got, err)
	}
}
