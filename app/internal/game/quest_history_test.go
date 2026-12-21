package game

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestImportQuestHistoryReadsOnlyCompletedNotifications(t *testing.T) {
	dir := t.TempDir()
	data := `2026-12-16 10:11:12.123|Info|push-notifications|Got notification | ChatMessageReceived
{
 "message": {"type":12,"templateId":"5ac23c6186f7741247042bad successMessageText"}
}
2026-12-16 10:12:12.123|Info|push-notifications|Got notification | ChatMessageReceived
{"message":{"type":10,"templateId":"5ac23c6186f7741247042bac start"}}
`
	if err := os.WriteFile(filepath.Join(dir, "push-notifications.log"), []byte(data), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "other.log"), []byte(data), 0600); err != nil {
		t.Fatal(err)
	}
	got := map[string]time.Time{}
	n, err := ImportQuestHistory(dir, func(id string, at time.Time) error { got[id] = at; return nil })
	if err != nil || n != 1 || got["5ac23c6186f7741247042bad"].Year() != 2026 {
		t.Fatalf("count=%d events=%v err=%v", n, got, err)
	}
}
