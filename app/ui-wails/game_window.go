package main

import "fmt"

func focusKnownGameWindow(find func(string, string) uintptr, activate func(uintptr) bool) error {
	for _, caption := range []string{"EscapeFromTarkov", "Escape From Tarkov"} {
		hwnd := find("UnityWndClass", caption)
		if hwnd == 0 {
			continue
		}
		if !activate(hwnd) {
			return fmt.Errorf("Windows did not allow the Tarkov window to receive focus")
		}
		return nil
	}
	return fmt.Errorf("Tarkov window not found")
}
