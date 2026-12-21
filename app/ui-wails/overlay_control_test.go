package main

import (
	"bytes"
	"fmt"
	"net"
	"net/http"
	"testing"
	"time"

	"tarkov-screenshot-analyzer/internal/config"
	"tarkov-screenshot-analyzer/internal/overlay"
)

func TestOverlayControlRequiresPrivateToken(t *testing.T) {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	port := listener.Addr().(*net.TCPAddr).Port
	listener.Close()
	a := NewApp(t.TempDir())
	a.config = config.DefaultConfig()
	a.overlayServer = overlay.NewServer(port, a.logger)
	a.initializeOverlayControl()
	if err := a.overlayServer.Start(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = a.overlayServer.Stop() })
	client := &http.Client{Timeout: time.Second}
	send := func(token string) *http.Response {
		req, err := http.NewRequest(http.MethodPost, fmt.Sprintf("http://127.0.0.1:%d/nexus/control", port), bytes.NewBufferString(`{"action":"status"}`))
		if err != nil {
			t.Fatal(err)
		}
		req.Header.Set("X-Overlay-Token", token)
		var response *http.Response
		for i := 0; i < 50; i++ {
			response, err = client.Do(req)
			if err == nil {
				return response
			}
			time.Sleep(10 * time.Millisecond)
		}
		t.Fatal(err)
		return nil
	}
	bad := send("wrong")
	bad.Body.Close()
	if bad.StatusCode != http.StatusForbidden {
		t.Fatalf("unauthenticated status: %d", bad.StatusCode)
	}
	good := send(a.overlayControlToken)
	good.Body.Close()
	if good.StatusCode != http.StatusOK {
		t.Fatalf("authenticated status: %d", good.StatusCode)
	}
}
