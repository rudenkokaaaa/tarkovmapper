package game

import (
	"bufio"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"
)

var historyHeader = regexp.MustCompile(`^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3}(?: [+-]\d{2}:\d{2})?\|`)
var historyQuestID = regexp.MustCompile(`^[0-9a-f]{24}$`)

// ImportQuestHistory reads only notification logs, without altering game files.
// These records do not establish which profile or wipe they belong to.
func ImportQuestHistory(dir string, record func(string, time.Time) error) (int, error) {
	if dir == "" {
		return 0, nil
	}
	count := 0
	var scanned int64
	err := filepath.WalkDir(dir, func(path string, entry os.DirEntry, walkErr error) error {
		if walkErr != nil {
			return nil
		}
		if entry.IsDir() || entry.Type()&os.ModeSymlink != 0 {
			return nil
		}
		name := strings.ToLower(entry.Name())
		if !strings.Contains(name, "notification") || !strings.HasSuffix(name, ".log") {
			return nil
		}
		info, err := entry.Info()
		if err != nil || info.Size() > 32<<20 || scanned+info.Size() > 128<<20 {
			return nil
		}
		scanned += info.Size()
		f, err := os.Open(path)
		if err != nil {
			return nil
		}
		defer f.Close()
		scanner := bufio.NewScanner(f)
		scanner.Buffer(make([]byte, 4096), 4<<20)
		var block strings.Builder
		process := func() error {
			text := block.String()
			if !strings.Contains(text, "Got notification | ChatMessageReceived") {
				return nil
			}
			event, err := ParseQuestNotification(text)
			if err != nil || event.Status != QuestFinished || !historyQuestID.MatchString(event.QuestID) {
				return nil
			}
			stamp := historyHeader.FindString(text)
			stamp = strings.TrimSuffix(stamp, "|")
			var at time.Time
			for _, layout := range []string{"2006-01-02 15:04:05.000 -07:00", "2006-01-02 15:04:05.000"} {
				at, err = time.ParseInLocation(layout, stamp, time.Local)
				if err == nil {
					break
				}
			}
			if at.IsZero() {
				return nil
			}
			if err := record(event.QuestID, at); err != nil {
				return err
			}
			count++
			return nil
		}
		for scanner.Scan() {
			line := scanner.Text()
			if historyHeader.MatchString(line) {
				if err := process(); err != nil {
					return err
				}
				block.Reset()
			}
			if block.Len()+len(line) < 4<<20 {
				block.WriteString(line)
				block.WriteByte('\n')
			}
		}
		if err := scanner.Err(); err != nil {
			return fmt.Errorf("read notification log: %w", err)
		}
		return process()
	})
	return count, err
}
