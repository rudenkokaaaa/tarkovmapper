//go:build cgo

package storage

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestAccountSessionLifecycle(t *testing.T) {
	dir := t.TempDir()
	s, err := NewStorage(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	first, err := s.RegisterAccount("alice", "correct horse battery staple", "Alice")
	if err != nil {
		t.Fatal(err)
	}
	if first.ClientID == "alice" || len(first.ClientID) != 64 {
		t.Fatal("identity is not server generated")
	}
	if _, err = s.Login("alice", "wrong password"); err == nil {
		t.Fatal("accepted wrong password")
	}
	if _, err = s.ValidateAccess(first.RefreshToken); err == nil {
		t.Fatal("refresh token used for access")
	}
	next, err := s.Refresh(first.RefreshToken)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = s.ValidateAccess(first.AccessToken); err == nil {
		t.Fatal("rotated access accepted")
	}
	if _, err = s.Refresh(first.RefreshToken); err == nil {
		t.Fatal("refresh replay accepted")
	}
	if id, err := s.ValidateAccess(next.AccessToken); err != nil || id != first.ClientID {
		t.Fatal("identity lost")
	}
	if _, err = s.db.Exec(`UPDATE auth_sessions SET expires_at=?`, time.Now().Add(-time.Second).Unix()); err != nil {
		t.Fatal(err)
	}
	if _, err = s.ValidateAccess(next.AccessToken); err == nil {
		t.Fatal("expired token accepted")
	}
	logged, err := s.Login("ALICE", "correct horse battery staple")
	if err != nil {
		t.Fatal(err)
	}
	if err = s.RevokeAll(first.ClientID); err != nil {
		t.Fatal(err)
	}
	if _, err = s.ValidateAccess(logged.AccessToken); err == nil {
		t.Fatal("revoked session accepted")
	}
	if _, err = s.Refresh(logged.RefreshToken); err == nil {
		t.Fatal("revoked refresh accepted")
	}
	var hash string
	if err = s.db.QueryRow(`SELECT password_hash FROM accounts`).Scan(&hash); err != nil {
		t.Fatal(err)
	}
	if hash == "correct horse battery staple" {
		t.Fatal("plaintext password stored")
	}
}

func TestLegacyIdentityCannotClaimAccountAndMigrationBackup(t *testing.T) {
	dir := t.TempDir()
	s, err := NewStorage(dir)
	if err != nil {
		t.Fatal(err)
	}
	if err = s.RegisterClient("old-client-id", "Legacy"); err != nil {
		t.Fatal(err)
	}
	s.db.Exec(`DROP TABLE schema_versions`)
	s.Close()
	s, err = NewStorage(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	copies, err := filepath.Glob(filepath.Join(dir, "party.db.pre-migration-*"))
	if err != nil || len(copies) != 1 {
		t.Fatal("missing migration backup", err)
	}
	if info, err := os.Stat(copies[0]); err != nil || info.Size() == 0 {
		t.Fatal("empty migration backup")
	}
	if _, err = s.Login("old-client-id", "old-client-id"); err == nil {
		t.Fatal("legacy id grants account access")
	}
	account, err := s.RegisterAccount("newuser", "correct horse battery staple", "New")
	if err != nil {
		t.Fatal(err)
	}
	if account.ClientID == "old-client-id" {
		t.Fatal("legacy identity claimed")
	}
}

func TestShortPasswordMinimum(t *testing.T) {
	s, err := NewStorage(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	if _, err = s.RegisterAccount("short", "abcd", "Short"); err == nil {
		t.Fatal("accepted 4-character password")
	}
	if _, err = s.RegisterAccount("valid", "?????", "Valid"); err != nil {
		t.Fatal(err)
	}
	if _, err = s.Login("valid", "?????"); err != nil {
		t.Fatal(err)
	}
}
