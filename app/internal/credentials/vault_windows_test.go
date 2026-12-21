package credentials

import (
	"bytes"
	"testing"
)

func TestWindowsCredentialProtection(t *testing.T) {
	plain := []byte("access-and-refresh-test-token")
	sealed, err := Protect(plain)
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(sealed, plain) {
		t.Fatal("plaintext token in protected data")
	}
	recovered, err := Unprotect(sealed)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(plain, recovered) {
		t.Fatal("credential round trip failed")
	}
	sealed[len(sealed)/2] ^= 1
	if _, err = Unprotect(sealed); err == nil {
		t.Fatal("accepted modified credentials")
	}
}
