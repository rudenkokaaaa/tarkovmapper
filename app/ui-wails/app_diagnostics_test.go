package main

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestDiagnosticReportDoesNotExposeLocalData(t *testing.T) {
	a := NewApp(`C:\private-user\private-data`)
	report := a.DiagnosticReport()
	var decoded map[string]interface{}
	if err := json.Unmarshal([]byte(report), &decoded); err != nil {
		t.Fatal(err)
	}
	for _, secret := range []string{"private-user", "private-data", "accessToken", "refreshToken", "password", "clientId"} {
		if strings.Contains(report, secret) {
			t.Fatalf("diagnostics disclose %s", secret)
		}
	}
	if decoded["protocolVersion"] != float64(2) {
		t.Fatal("wrong protocol version")
	}
}
