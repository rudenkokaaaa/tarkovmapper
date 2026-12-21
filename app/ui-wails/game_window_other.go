//go:build !windows

package main

import "fmt"

func focusGameWindow() error { return fmt.Errorf("window activation is available only on Windows") }

func focusOverlayWindow(hwnd uintptr) error {
	return fmt.Errorf("window activation is available only on Windows")
}
