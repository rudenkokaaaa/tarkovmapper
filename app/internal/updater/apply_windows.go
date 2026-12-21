//go:build windows

package updater

import (
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"time"
	"unsafe"
)

// launchWindowsUpdate runs a copy of the current application outside its install
// directory. The helper replaces the locked executable only after it exits.
func launchWindowsUpdate(target, staged, digest string) error {
	stageDir := filepath.Dir(staged)
	helper := filepath.Join(stageDir, "update-helper.exe")
	src, err := os.Open(target)
	if err != nil {
		return err
	}
	defer src.Close()
	dst, err := os.Create(helper)
	if err != nil {
		return err
	}
	_, copyErr := io.Copy(dst, src)
	closeErr := dst.Close()
	if copyErr != nil {
		return copyErr
	}
	if closeErr != nil {
		return closeErr
	}
	args := []string{"-apply-update", "-update-target", target, "-update-source", staged, "-update-sha256", digest}
	// Program Files cannot be modified by a non-elevated installation.
	probe, err := os.CreateTemp(filepath.Dir(target), ".update-write-test-*")
	if err == nil {
		probe.Close()
		os.Remove(probe.Name())
		cmd := exec.Command(helper, args...)
		if err := cmd.Start(); err != nil {
			return err
		}
		return cmd.Process.Release()
	}
	quoted := make([]string, len(args))
	for i, arg := range args {
		quoted[i] = syscall.EscapeArg(arg)
	}
	verb, _ := syscall.UTF16PtrFromString("runas")
	file, _ := syscall.UTF16PtrFromString(helper)
	params, _ := syscall.UTF16PtrFromString(strings.Join(quoted, " "))
	ret, _, _ := syscall.NewLazyDLL("shell32.dll").NewProc("ShellExecuteW").Call(
		0, uintptr(unsafe.Pointer(verb)), uintptr(unsafe.Pointer(file)),
		uintptr(unsafe.Pointer(params)), 0, 1)
	if ret <= 32 {
		return fmt.Errorf("administrator approval required to update installed application (ShellExecute: %d)", ret)
	}
	return nil
}

// ApplyWindowsUpdate is only called by the detached helper, before Wails starts.
func ApplyWindowsUpdate(target, staged, digest string) error {
	if len(digest) != 64 || target == "" || staged == "" || filepath.Clean(target) == filepath.Clean(staged) {
		return fmt.Errorf("invalid update arguments")
	}
	actual, err := fileSHA256(staged)
	if err != nil || !strings.EqualFold(actual, digest) {
		return fmt.Errorf("staged update checksum mismatch: %v", err)
	}
	backup := fmt.Sprintf("%s.before-update-%d", target, time.Now().UnixNano())
	// Wait for the original process (and Windows image handles) to release the EXE.
	var renameErr error
	for attempt := 0; attempt < 60; attempt++ {
		renameErr = os.Rename(target, backup)
		if renameErr == nil {
			break
		}
		time.Sleep(time.Second)
	}
	if renameErr != nil {
		return fmt.Errorf("original executable is still locked or not writable: %w", renameErr)
	}
	if err := os.Rename(staged, target); err != nil {
		if rollbackErr := os.Rename(backup, target); rollbackErr != nil {
			return fmt.Errorf("replace: %v; rollback: %w", err, rollbackErr)
		}
		return fmt.Errorf("replace executable: %w", err)
	}
	cmd := exec.Command(target)
	cmd.Dir = filepath.Dir(target)
	if err := cmd.Start(); err != nil {
		// Restore the working version if the new one cannot be launched.
		os.Remove(target)
		if rollbackErr := os.Rename(backup, target); rollbackErr != nil {
			return fmt.Errorf("launch: %v; rollback: %w", err, rollbackErr)
		}
		return fmt.Errorf("launch updated application: %w", err)
	}
	cmd.Process.Release()
	os.Remove(backup)
	return nil
}
