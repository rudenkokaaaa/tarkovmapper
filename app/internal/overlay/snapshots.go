package overlay

import (
	"bytes"
	"compress/gzip"
	_ "embed"
	"io"
	"net/http"
)

//go:embed mapassets/poi.json.gz
var poiSnapshot []byte

//go:embed mapassets/tasks.json.gz
var taskSnapshot []byte

func snapshotHandler(data []byte) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		gz, err := gzip.NewReader(bytes.NewReader(data))
		if err != nil {
			http.Error(w, "snapshot unavailable", 500)
			return
		}
		defer gz.Close()
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.Header().Set("Access-Control-Allow-Origin", "*")
		_, _ = io.Copy(w, gz)
	}
}
