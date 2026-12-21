package party

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

type testLogger struct{}

func (testLogger) Debug(string)   {}
func (testLogger) Info(string)    {}
func (testLogger) Warning(string) {}
func (testLogger) Error(string)   {}

func TestCentralClientMeasuresWebSocketLatency(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		conn, err := (&websocket.Upgrader{}).Upgrade(w, r, nil)
		if err != nil {
			return
		}
		defer conn.Close()
		for {
			if _, _, err := conn.ReadMessage(); err != nil {
				return
			}
		}
	}))
	defer server.Close()
	c := NewCentralClient("ws"+strings.TrimPrefix(server.URL, "http"), testLogger{})
	if err := c.Connect("id", "remote", "nickname"); err != nil {
		t.Fatal(err)
	}
	defer c.Disconnect()
	deadline := time.Now().Add(3 * time.Second)
	for time.Now().Before(deadline) {
		if c.LatencyMillis() >= 0 {
			return
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatal("no pong latency was recorded")
}
