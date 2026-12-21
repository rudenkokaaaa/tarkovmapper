//go:build !windows

package main

import "fmt"

func registerMapHotkey(string, func()) (func(), error) {
	return nil, fmt.Errorf("глобальные клавиши поддерживаются только в Windows")
}

func registerMinimapHotkey(string, func()) (func(), error) {
	return nil, fmt.Errorf("global shortcuts require Windows")
}
