package overlay

import (
	"net/http/httptest"
	"testing"
)

func TestLocalWindowOrigin(t *testing.T) {
	for _, test := range []struct {
		origin  string
		allowed bool
	}{{"", true}, {"http://127.0.0.1:44444", true}, {"http://wails.localhost", true}, {"wails://wails.localhost", true}, {"https://attacker.example", false}, {"http://127.0.0.1:1234", false}, {"http://wails.localhost.attacker.example", false}} {
		req := httptest.NewRequest("GET", "http://127.0.0.1:44444/ws", nil)
		req.Header.Set("Origin", test.origin)
		if localWindowOrigin(req) != test.allowed {
			t.Errorf("origin %q: wrong authorization", test.origin)
		}
	}
}
