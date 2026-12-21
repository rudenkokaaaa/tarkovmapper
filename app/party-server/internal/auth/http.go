package auth

import (
	"encoding/json"
	"io"
	"net"
	"net/http"
	"strings"
	"sync"
	"tarkov-screenshot-analyzer/party-server/internal/storage"
	"time"
)

type API struct {
	Store    *storage.Storage
	mu       sync.Mutex
	attempts map[string][]time.Time
}

func New(s *storage.Storage) *API { return &API{Store: s, attempts: make(map[string][]time.Time)} }
func Bearer(r *http.Request) string {
	v := r.Header.Get("Authorization")
	if !strings.HasPrefix(v, "Bearer ") {
		return ""
	}
	return strings.TrimPrefix(v, "Bearer ")
}
func (a *API) Register(mux *http.ServeMux) {
	for _, path := range []string{"register", "login", "refresh", "logout", "logout-all", "me"} {
		mux.HandleFunc("/api/auth/"+path, a.handle)
	}
}
func (a *API) handle(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	path := strings.TrimPrefix(r.URL.Path, "/api/auth/")
	if path == "me" && r.Method == "GET" {
		id, err := a.Store.ValidateAccess(Bearer(r))
		if err != nil {
			http.Error(w, "unauthorized", 401)
			return
		}
		json.NewEncoder(w).Encode(map[string]string{"clientId": id})
		return
	}
	if r.Method != "POST" {
		http.Error(w, "method not allowed", 405)
		return
	}
	host, _, _ := net.SplitHostPort(r.RemoteAddr)
	if ip := net.ParseIP(host); ip != nil && ip.IsLoopback() {
		if realIP := net.ParseIP(r.Header.Get("X-Real-IP")); realIP != nil {
			host = realIP.String()
		}
	}
	a.mu.Lock()
	now := time.Now()
	for ip, list := range a.attempts {
		if len(list) == 0 || now.Sub(list[len(list)-1]) > time.Minute {
			delete(a.attempts, ip)
		}
	}
	list := a.attempts[host]
	for len(list) > 0 && now.Sub(list[0]) > time.Minute {
		list = list[1:]
	}
	allowed := len(list) < 20 && len(a.attempts) < 10000
	if allowed {
		a.attempts[host] = append(list, now)
	}
	a.mu.Unlock()
	if !allowed {
		w.Header().Set("Retry-After", "60")
		http.Error(w, "rate limit", 429)
		return
	}
	if path == "logout" || path == "logout-all" {
		token := Bearer(r)
		id, err := a.Store.ValidateAccess(token)
		if err != nil {
			http.Error(w, "unauthorized", 401)
			return
		}
		if path == "logout-all" {
			err = a.Store.RevokeAll(id)
		} else {
			err = a.Store.Revoke(token)
		}
		if err != nil {
			http.Error(w, "storage error", 500)
			return
		}
		json.NewEncoder(w).Encode(map[string]bool{"ok": true})
		return
	}
	var body struct {
		Login        string `json:"login"`
		Password     string `json:"password"`
		DisplayName  string `json:"displayName"`
		RefreshToken string `json:"refreshToken"`
	}
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
	dec.DisallowUnknownFields()
	if dec.Decode(&body) != nil || dec.Decode(&struct{}{}) != io.EOF {
		http.Error(w, "invalid request", 400)
		return
	}
	var session *storage.Session
	var err error
	switch path {
	case "register":
		session, err = a.Store.RegisterAccount(body.Login, body.Password, body.DisplayName)
	case "login":
		session, err = a.Store.Login(body.Login, body.Password)
	case "refresh":
		session, err = a.Store.Refresh(body.RefreshToken)
	default:
		http.NotFound(w, r)
		return
	}
	if err != nil {
		http.Error(w, "invalid credentials or request", 401)
		return
	}
	json.NewEncoder(w).Encode(session)
}
