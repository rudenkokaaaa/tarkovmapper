//go:build !windows

package updater

import "fmt"

func launchWindowsUpdate(target, staged, digest string) error {
	return fmt.Errorf("Windows update helper is unavailable")
}

func ApplyWindowsUpdate(target, staged, digest string) error {
	return fmt.Errorf("Windows update helper is unavailable")
}
