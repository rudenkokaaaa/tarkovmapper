package main

import "testing"

func TestFocusUsesOnlyMatchingDesktopWindow(t *testing.T) {
	activated := uintptr(0)
	err := focusKnownGameWindow(func(class, title string) uintptr {
		if class != "UnityWndClass" {
			t.Fatal("wrong window class")
		}
		if title == "Escape From Tarkov" {
			return 42
		}
		return 0
	}, func(hwnd uintptr) bool { activated = hwnd; return true })
	if err != nil || activated != 42 {
		t.Fatalf("focus: %v hwnd=%d", err, activated)
	}
	activated = 0
	err = focusKnownGameWindow(func(string, string) uintptr { return 0 }, func(hwnd uintptr) bool { activated = hwnd; return true })
	if err == nil || activated != 0 {
		t.Fatal("must not activate unrelated windows")
	}
	err = focusKnownGameWindow(func(string, string) uintptr { return 42 }, func(uintptr) bool { return false })
	if err == nil {
		t.Fatal("Windows focus refusal must be reported")
	}
}
