package updater

import (
	"context"
	"os"
	"testing"
)

func TestPublicManifestCompatibilityWith102(t *testing.T) {
	if os.Getenv("VERIFY_PUBLIC_UPDATES") != "1" {
		t.Skip("explicit public server check")
	}
	client := NewReleaseClient(GitHubOwner, GitHubRepo)
	releases, err := client.List(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	release, err := latestFromList(releases, ChannelStable)
	if err != nil {
		t.Fatal(err)
	}
	newer, err := IsNewerVersion("1.0.2", release.TagName)
	if err != nil || !newer {
		t.Fatalf("1.0.2 must receive an update: %v", err)
	}
	asset, err := pickUpdaterAsset(release)
	if err != nil {
		t.Fatal(err)
	}
	if asset.Size <= 0 || release.Body == "" {
		t.Fatal("incomplete public release")
	}
	note, err := client.GetReleaseNotes(context.Background(), release.TagName)
	if err != nil || note.Body != release.Body {
		t.Fatalf("exact-tag notes mismatch: %v", err)
	}
	t.Logf("1.0.2 receives %s, %s (%d bytes)", release.TagName, asset.Name, asset.Size)
}
