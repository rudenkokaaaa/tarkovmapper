package position

import (
	"testing"
	"time"
)

func TestAnalyzeScreenshotFilenameFormats(t *testing.T) {
	tests := []struct {
		name, filename, source string
		x, y, z                float64
	}{
		{"standard mixed case", "EscapeFromTarkov_2024-01-15_14-30-25_123.45_67.89_180.0.png", "filename_standard", 123.45, 67.89, 0},
		{"monitor multiple digits", "2025-07-11[22-31]_25.85, 0.78, -8.95_0.00593, -0.99715, 0.05100, 0.05531_15.47 (12).PNG", "tarkovmonitor", 25.85, 0.78, -8.95},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if !IsEFTScreenshot(tt.filename) {
				t.Fatal("screenshot was not recognized")
			}
			got, err := NewDetector().AnalyzeScreenshot(tt.filename)
			if err != nil {
				t.Fatal(err)
			}
			if got.Source != tt.source || got.X != tt.x || got.Y != tt.y || got.Z != tt.z {
				t.Fatalf("unexpected position: %+v", got)
			}
		})
	}
}

func TestRaidScreenshotVariantsAndCaptureTime(t *testing.T) {
	for _, tc := range []struct {
		name    string
		x, y, z float64
		second  int
	}{
		{"2026-08-07[17-12]_-206.52, 5.67, -290.56_0.02804, 0.62613, -0.02254, 0.77889_7.47.png", -206.52, 5.67, -290.56, 0},
		{"2026-08-07[17-12-45]_1.0, 2.0, 3.0_0, 0, 0, 1_7.47 (0).png", 1, 2, 3, 45},
	} {
		got, err := NewDetector().AnalyzeScreenshot(tc.name)
		if err != nil || !IsEFTScreenshot(tc.name) {
			t.Fatalf("%s: %v", tc.name, err)
		}
		wantTime := time.Date(2026, 8, 7, 17, 12, tc.second, 0, time.Local)
		if got.X != tc.x || got.Y != tc.y || got.Z != tc.z || !got.Timestamp.Equal(wantTime) {
			t.Fatalf("unexpected result: %+v", got)
		}
	}
}
