//go:build !windows

package config

import "path/filepath"

func documentsPath(home string) string { return filepath.Join(home, "Documents") }
