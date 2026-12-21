//go:build windows

package main

import (
	"fmt"
	"golang.org/x/sys/windows"
	"unsafe"
)

// Only the desktop window manager is used. No process handles, process
// enumeration, game memory access, thread attachment or simulated input.
var gameWindowAPI = windows.NewLazySystemDLL("user32.dll")
var findGameWindowW = gameWindowAPI.NewProc("FindWindowW")
var foregroundGameWindow = gameWindowAPI.NewProc("SetForegroundWindow")

func focusGameWindow() error {
	return focusKnownGameWindow(func(className, caption string) uintptr {
		class, _ := windows.UTF16PtrFromString(className)
		title, _ := windows.UTF16PtrFromString(caption)
		hwnd, _, _ := findGameWindowW.Call(uintptr(unsafe.Pointer(class)), uintptr(unsafe.Pointer(title)))
		return hwnd
	}, func(hwnd uintptr) bool {
		ok, _, _ := foregroundGameWindow.Call(hwnd)
		return ok != 0
	})
}

func focusOverlayWindow(hwnd uintptr) error {
	if hwnd == 0 {
		return fmt.Errorf("overlay window not found")
	}
	ok, _, _ := foregroundGameWindow.Call(hwnd)
	if ok == 0 {
		return fmt.Errorf("Windows denied foreground activation")
	}
	return nil
}
