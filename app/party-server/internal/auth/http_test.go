//go:build cgo

package auth

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"tarkov-screenshot-analyzer/party-server/internal/storage"
	"testing"
)

func TestAuthAPILifecycleAndBodyValidation(t *testing.T) {
	store, err := storage.NewStorage(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer store.Close()
	mux := http.NewServeMux()
	New(store).Register(mux)
	request := func(method, path, body, token string, want int) map[string]interface{} {
		req := httptest.NewRequest(method, "http://localhost/api/auth/"+path, strings.NewReader(body))
		if token != "" {
			req.Header.Set("Authorization", "Bearer "+token)
		}
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		if rec.Code != want {
			t.Fatalf("%s: status=%d want=%d", path, rec.Code, want)
		}
		var result map[string]interface{}
		if rec.Code == 200 {
			if err := json.Unmarshal(rec.Body.Bytes(), &result); err != nil {
				t.Fatal(err)
			}
		}
		return result
	}
	request("GET", "register", "", "", 405)
	request("POST", "register", `{"unexpected":true}`, "", 400)
	request("POST", "register", strings.Repeat("x", 4097), "", 400)
	first := request("POST", "register", `{"login":"alice","password":"test-password-12345","displayName":"Alice"}`, "", 200)
	access := first["accessToken"].(string)
	refresh := first["refreshToken"].(string)
	me := request("GET", "me", "", access, 200)
	if me["clientId"] != first["clientId"] {
		t.Fatal("wrong account")
	}
	request("POST", "login", `{"login":"alice","password":"wrong-password"}`, "", 401)
	next := request("POST", "refresh", `{"refreshToken":"`+refresh+`"}`, "", 200)
	request("GET", "me", "", access, 401)
	request("POST", "refresh", `{"refreshToken":"`+refresh+`"}`, "", 401)
	request("POST", "logout", `{}`, next["accessToken"].(string), 200)
	request("GET", "me", "", next["accessToken"].(string), 401)
}
