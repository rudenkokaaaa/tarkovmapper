//go:build !windows

package credentials

import "errors"

func Protect([]byte) ([]byte, error) {
	return nil, errors.New("secure account storage requires Windows")
}
func Unprotect([]byte) ([]byte, error) {
	return nil, errors.New("secure account storage requires Windows")
}
