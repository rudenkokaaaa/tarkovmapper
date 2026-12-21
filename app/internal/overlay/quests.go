package overlay

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"time"
)

// SetQuestFile loads locally observed completions. No raw log data is saved.
func (s *Server) SetQuestFile(path string) error {
	s.stateMu.Lock()
	defer s.stateMu.Unlock()
	data, err := os.ReadFile(path)
	if os.IsNotExist(err) {
		s.questFile = path
		return nil
	}
	if err != nil {
		return err
	}
	var quests map[string]time.Time
	if err := json.Unmarshal(data, &quests); err != nil {
		return err
	}
	if quests != nil {
		s.completedQuests = quests
	}
	s.questFile = path
	return nil
}

func (s *Server) completedQuestsSnapshotLocked() map[string]time.Time {
	copy := make(map[string]time.Time, len(s.completedQuests))
	for id, timestamp := range s.completedQuests {
		copy[id] = timestamp
	}
	return copy
}

// RecordQuestCompletion persists an observed completion by ID and broadcasts it.
func (s *Server) RecordQuestCompletion(id string, at time.Time) error {
	if id == "" {
		return fmt.Errorf("empty quest ID")
	}
	s.stateMu.Lock()
	defer s.stateMu.Unlock()
	if _, exists := s.completedQuests[id]; exists {
		return nil
	}
	if at.IsZero() {
		at = time.Now()
	}
	updated := s.completedQuestsSnapshotLocked()
	updated[id] = at
	if s.questFile != "" {
		data, err := json.MarshalIndent(updated, "", "  ")
		if err != nil {
			return err
		}
		file, err := os.CreateTemp(filepath.Dir(s.questFile), ".quests-*.tmp")
		if err != nil {
			return err
		}
		tmp := file.Name()
		defer os.Remove(tmp)
		if _, err = file.Write(data); err != nil {
			file.Close()
			return err
		}
		if err = file.Close(); err != nil {
			return err
		}
		if err = os.Rename(tmp, s.questFile); err != nil {
			return err
		}
	}
	s.completedQuests = updated
	go s.broadcastRaw(map[string]interface{}{"type": "questCompleted", "questId": id, "timestamp": at})
	return nil
}
