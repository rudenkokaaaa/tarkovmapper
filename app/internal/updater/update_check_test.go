package updater

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestPublicUpdateCheck(t *testing.T) {
	for _, version := range []string{Version, "99.0.0"} {
		t.Run(version, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if r.Header.Get("Authorization") != "" {
					t.Error("updates must not require authorization")
				}
				json.NewEncoder(w).Encode([]ghRelease{{TagName: "v" + version, Assets: []ghAsset{{Name: "TarkovSquadMapper.exe", BrowserDownloadURL: "https://tarkov.koddona.ru/downloads/test.exe"}}}})
			}))
			defer server.Close()
			u := NewUpdater(consoleTestLogger{}, ChannelStable)
			u.releaseClient.baseURL = server.URL
			info, err := u.CheckForUpdates()
			if err != nil {
				t.Fatal(err)
			}
			status := u.GetStatus()
			if status.CurrentVersion != Version || status.LatestVersion != version || status.LastChecked == "" || status.Checking {
				t.Fatalf("incorrect version status: %+v", status)
			}
			wantUpdate := version != Version
			if status.UpdateAvailable != wantUpdate || (info != nil) != wantUpdate {
				t.Fatalf("incorrect update offer: %+v, %+v", info, status)
			}
			offer := u.GetAvailableUpdate()
			if (offer != nil) != wantUpdate {
				t.Fatalf("late frontend should recover update offer: %+v", offer)
			}
			if offer != nil && offer.Version != version {
				t.Fatalf("wrong recovered update: %+v", offer)
			}
		})
	}
}
