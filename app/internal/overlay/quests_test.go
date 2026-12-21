package overlay

import (
	"path/filepath"
	"testing"
	"time"
)

func TestQuestCompletionSurvivesRestart(t *testing.T) {
	path := filepath.Join(t.TempDir(), "quests.json")
	s := NewServer(0, nopLogger{})
	if err := s.SetQuestFile(path); err != nil {
		t.Fatal(err)
	}
	at := time.Date(2026, 12, 16, 10, 0, 0, 0, time.UTC)
	if err := s.RecordQuestCompletion("quest-123", at); err != nil {
		t.Fatal(err)
	}
	if err := s.RecordQuestCompletion("quest-123", at.Add(time.Hour)); err != nil {
		t.Fatal(err)
	}
	if err := s.RecordQuestCompletion("quest-456", at); err != nil {
		t.Fatal(err)
	}
	reloaded := NewServer(0, nopLogger{})
	if err := reloaded.SetQuestFile(path); err != nil {
		t.Fatal(err)
	}
	quests := reloaded.snapshotState()["completedQuests"].(map[string]time.Time)
	if len(quests) != 2 || !quests["quest-123"].Equal(at) || !quests["quest-456"].Equal(at) {
		t.Fatalf("reloaded quests: %#v", quests)
	}
}
