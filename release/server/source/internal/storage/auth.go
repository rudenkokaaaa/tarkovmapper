package storage

import (
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"errors"
	"strings"
	"time"
)

var ErrCredentials = errors.New("invalid credentials or session")

type Session struct {
	ClientID     string `json:"clientId"`
	AccessToken  string `json:"accessToken"`
	RefreshToken string `json:"refreshToken"`
	ExpiresAt    int64  `json:"expiresAt"`
}

func randomToken() string {
	var b [32]byte
	if _, err := rand.Read(b[:]); err != nil {
		panic(err)
	}
	return hex.EncodeToString(b[:])
}
func digest(s string) string { b := sha256.Sum256([]byte(s)); return hex.EncodeToString(b[:]) }
func passwordHash(password, salt string) string {
	b, err := pbkdf2.Key(sha256.New, password, []byte(salt), 600000, 32)
	if err != nil {
		panic(err)
	}
	return hex.EncodeToString(b)
}

func (s *Storage) initAuth() error {
	_, err := s.db.Exec(`CREATE TABLE IF NOT EXISTS accounts (client_id TEXT PRIMARY KEY, login TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, password_hash TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS auth_sessions (access_hash TEXT PRIMARY KEY, refresh_hash TEXT NOT NULL UNIQUE, client_id TEXT NOT NULL, expires_at INTEGER NOT NULL, refresh_expires_at INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS auth_sessions_client ON auth_sessions(client_id);
 CREATE TABLE IF NOT EXISTS schema_versions(version INTEGER PRIMARY KEY, applied_at TEXT DEFAULT CURRENT_TIMESTAMP);
 INSERT OR IGNORE INTO schema_versions(version) VALUES(1);`)
	return err
}

func (s *Storage) RegisterAccount(login, password, name string) (*Session, error) {
	login = strings.ToLower(strings.TrimSpace(login))
	if len(login) < 3 || len(login) > 64 || len([]rune(password)) < 5 || len(password) > 256 || len([]rune(name)) < 1 || len([]rune(name)) > 16 {
		return nil, errors.New("login: 3–64 characters; password: 12–256 bytes; name: 1–16 characters")
	}
	for _, r := range login {
		if !(r >= 'a' && r <= 'z' || r >= '0' && r <= '9' || r == '_' || r == '-' || r == '.') {
			return nil, errors.New("invalid login")
		}
	}
	id, salt := randomToken(), randomToken()
	hash := passwordHash(password, salt)
	tx, err := s.db.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	if _, err = tx.Exec(`INSERT INTO accounts VALUES(?,?,?,?)`, id, login, salt, hash); err != nil {
		return nil, ErrCredentials
	}
	if _, err = tx.Exec(`INSERT INTO clients(client_id,display_name) VALUES(?,?)`, id, name); err != nil {
		return nil, err
	}
	if err = tx.Commit(); err != nil {
		return nil, err
	}
	return s.newSession(id)
}
func (s *Storage) Login(login, password string) (*Session, error) {
	if len(password) > 256 {
		return nil, ErrCredentials
	}
	var id, salt, hash string
	err := s.db.QueryRow(`SELECT client_id,salt,password_hash FROM accounts WHERE login=?`, strings.ToLower(strings.TrimSpace(login))).Scan(&id, &salt, &hash)
	if err != nil {
		_ = passwordHash(password, "unknown-account-timing-salt")
		return nil, ErrCredentials
	}
	actual := passwordHash(password, salt)
	if subtle.ConstantTimeCompare([]byte(actual), []byte(hash)) != 1 {
		return nil, ErrCredentials
	}
	return s.newSession(id)
}
func (s *Storage) newSession(id string) (*Session, error) {
	session := &Session{ClientID: id, AccessToken: randomToken(), RefreshToken: randomToken(), ExpiresAt: time.Now().Add(15 * time.Minute).Unix()}
	_, err := s.db.Exec(`INSERT INTO auth_sessions VALUES(?,?,?,?,?)`, digest(session.AccessToken), digest(session.RefreshToken), id, session.ExpiresAt, time.Now().Add(30*24*time.Hour).Unix())
	return session, err
}
func (s *Storage) ValidateAccess(token string) (string, error) {
	if len(token) != 64 {
		return "", ErrCredentials
	}
	var id string
	err := s.db.QueryRow(`SELECT client_id FROM auth_sessions WHERE access_hash=? AND expires_at>?`, digest(token), time.Now().Unix()).Scan(&id)
	if err != nil {
		return "", ErrCredentials
	}
	return id, nil
}
func (s *Storage) Refresh(token string) (*Session, error) {
	tx, err := s.db.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	var id string
	if err = tx.QueryRow(`SELECT client_id FROM auth_sessions WHERE refresh_hash=? AND refresh_expires_at>?`, digest(token), time.Now().Unix()).Scan(&id); err != nil {
		return nil, ErrCredentials
	}
	result, err := tx.Exec(`DELETE FROM auth_sessions WHERE refresh_hash=?`, digest(token))
	if err != nil {
		return nil, err
	}
	n, _ := result.RowsAffected()
	if n != 1 {
		return nil, ErrCredentials
	}
	session := &Session{ClientID: id, AccessToken: randomToken(), RefreshToken: randomToken(), ExpiresAt: time.Now().Add(15 * time.Minute).Unix()}
	if _, err = tx.Exec(`INSERT INTO auth_sessions VALUES(?,?,?,?,?)`, digest(session.AccessToken), digest(session.RefreshToken), id, session.ExpiresAt, time.Now().Add(30*24*time.Hour).Unix()); err != nil {
		return nil, err
	}
	return session, tx.Commit()
}
func (s *Storage) Revoke(token string) error {
	_, err := s.db.Exec(`DELETE FROM auth_sessions WHERE access_hash=? OR refresh_hash=?`, digest(token), digest(token))
	return err
}
func (s *Storage) RevokeAll(id string) error {
	_, err := s.db.Exec(`DELETE FROM auth_sessions WHERE client_id=?`, id)
	return err
}
