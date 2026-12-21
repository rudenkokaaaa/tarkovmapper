//go:build windows

package main

import (
	"fmt"
	"runtime"
	"unsafe"

	"golang.org/x/sys/windows"
)

var hotkeyUser32 = windows.NewLazySystemDLL("user32.dll")
var registerHotKey = hotkeyUser32.NewProc("RegisterHotKey")
var unregisterHotKey = hotkeyUser32.NewProc("UnregisterHotKey")
var getMessageW = hotkeyUser32.NewProc("GetMessageW")
var postThreadMessageW = hotkeyUser32.NewProc("PostThreadMessageW")
var getCurrentThreadID = windows.NewLazySystemDLL("kernel32.dll").NewProc("GetCurrentThreadId")

type hotkeyMessage struct {
	window  uintptr
	message uint32
	wParam  uintptr
	lParam  uintptr
	time    uint32
	x, y    int32
	private uint32
}

func registerMapHotkey(shortcut string, onPress func()) (func(), error) {
	mods, key, err := parseMinimapHotkey(shortcut)
	if err != nil {
		return nil, err
	}
	return registerShortcut(mods|0x4000, key, shortcut, onPress)
}

func registerMinimapHotkey(shortcut string, onPress func()) (func(), error) {
	mods, key, err := parseMinimapHotkey(shortcut)
	if err != nil {
		return nil, err
	}
	return registerShortcut(mods|0x4000, key, shortcut, onPress)
}

func registerShortcut(mods, key uintptr, name string, onPress func()) (func(), error) {
	type result struct {
		thread uintptr
		err    error
	}
	ready := make(chan result, 1)
	stopped := make(chan struct{})
	go func() {
		runtime.LockOSThread()
		defer runtime.UnlockOSThread()
		defer close(stopped)
		thread, _, _ := getCurrentThreadID.Call()
		ok, _, err := registerHotKey.Call(0, 1, mods, key)
		if ok == 0 {
			ready <- result{err: fmt.Errorf("%s: %w", name, err)}
			return
		}
		defer unregisterHotKey.Call(0, 1)
		ready <- result{thread: thread}
		var msg hotkeyMessage
		for {
			ret, _, _ := getMessageW.Call(uintptr(unsafe.Pointer(&msg)), 0, 0, 0)
			if int32(ret) <= 0 {
				return
			}
			if msg.message == 0x0312 && msg.wParam == 1 {
				onPress()
			}
		}
	}()
	r := <-ready
	if r.err != nil {
		return nil, r.err
	}
	return func() {
		postThreadMessageW.Call(r.thread, 0x0012, 0, 0)
		<-stopped
	}, nil
}
