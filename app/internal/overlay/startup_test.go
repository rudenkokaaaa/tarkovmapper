package overlay

import (
	"net"
	"testing"
)

func TestStartReportsOccupiedPortBeforeReturning(t *testing.T) {
	occupied, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer occupied.Close()
	server := NewServer(occupied.Addr().(*net.TCPAddr).Port, nopLogger{})
	if err := server.Start(); err == nil {
		server.Stop()
		t.Fatal("second client must not silently use the first client's overlay")
	}
}
