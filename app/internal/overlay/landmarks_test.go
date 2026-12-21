package overlay

import "testing"

func TestWoodsLandmarksHaveLocalizedCoordinates(t *testing.T) {
	for _, m := range availableLocalMaps() {
		if m.Name != "woods" {
			continue
		}
		found := map[string]bool{}
		for _, label := range m.Labels {
			if len(label.Position) == 2 {
				found[label.Text] = true
			}
		}
		if !found["Лагерь USEC"] || !found["Лагерь МЧС"] {
			t.Fatalf("expected translated camps with coordinates, got %v", found)
		}
		return
	}
	t.Fatal("woods map missing")
}
