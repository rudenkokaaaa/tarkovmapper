//go:build windows

package config

import (
	"golang.org/x/sys/windows"
	"path/filepath"
)

func documentsPath(home string) string {
	if path, err := windows.KnownFolderPath(windows.FOLDERID_Documents, 0); err == nil && path != "" {
		return path
	}
	return filepath.Join(home, "Documents")
}
