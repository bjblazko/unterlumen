// Package transfer is how responses travel: compressed when they are text,
// and the app's own files revalidated by their content.
//
// Statistics answer with up to 4.6 MB of JSON and the page loads 3.8 MB of
// scripts; uncompressed, that is what a phone fetched from the NAS each
// time. Text compresses to a third or less.
package transfer

import (
	"bufio"
	"compress/gzip"
	"io"
	"mime"
	"net"
	"net/http"
	"strconv"
	"strings"
	"sync"
)

// minSize is the smallest body worth compressing, when its length is known:
// below it the gzip header costs more than it saves.
const minSize = 1024

// writers compress at the fastest level. Measured on 4.6 MB of Colour space
// on a Mac: 43 ms for 2.5 MB, against 118 ms for 1.7 MB at the default.
// The NAS's CPU is the slower end of the line, and the difference in bytes
// is a fraction of what compression saves either way.
var writers = sync.Pool{New: func() any {
	w, _ := gzip.NewWriterLevel(io.Discard, gzip.BestSpeed)
	return w
}}

// Gzip compresses text responses for clients that accept it. A response
// with a range, an encoding of its own, an event stream or another type
// than text passes as it is.
func Gzip(h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Add("Vary", "Accept-Encoding")
		if !acceptsGzip(r) || r.Header.Get("Range") != "" || r.Method == http.MethodHead {
			h.ServeHTTP(w, r)
			return
		}
		gw := &gzipWriter{ResponseWriter: w}
		defer gw.close()
		h.ServeHTTP(gw, r)
	})
}

func acceptsGzip(r *http.Request) bool {
	for _, part := range strings.Split(r.Header.Get("Accept-Encoding"), ",") {
		name, params, _ := strings.Cut(strings.TrimSpace(part), ";")
		if strings.EqualFold(strings.TrimSpace(name), "gzip") && !strings.Contains(strings.ReplaceAll(params, " ", ""), "q=0") {
			return true
		}
	}
	return false
}

// compressible says a response of this type and length is worth gzip.
func compressible(h http.Header, status int) bool {
	if status != http.StatusOK || h.Get("Content-Encoding") != "" {
		return false
	}
	if n, err := strconv.Atoi(h.Get("Content-Length")); err == nil && n < minSize {
		return false
	}
	mt, _, _ := mime.ParseMediaType(h.Get("Content-Type"))
	switch {
	case mt == "text/event-stream":
		return false // its events must arrive one by one
	case strings.HasPrefix(mt, "text/"):
		return true
	}
	switch mt {
	case "application/json", "application/javascript", "application/xml", "image/svg+xml", "application/manifest+json", "application/geo+json":
		return true
	}
	return false
}

// gzipWriter decides at the header whether the body is compressed.
type gzipWriter struct {
	http.ResponseWriter
	gz      *gzip.Writer
	decided bool
}

func (g *gzipWriter) WriteHeader(status int) {
	if g.decided {
		return
	}
	g.decided = true
	h := g.ResponseWriter.Header()
	if compressible(h, status) {
		h.Del("Content-Length")
		h.Del("Accept-Ranges") // a range of the compressed body is not one of the file
		h.Set("Content-Encoding", "gzip")
		if etag := h.Get("ETag"); etag != "" && !strings.HasPrefix(etag, "W/") {
			h.Set("ETag", "W/"+etag) // the bytes differ from the file's
		}
		g.gz = writers.Get().(*gzip.Writer)
		g.gz.Reset(g.ResponseWriter)
	}
	g.ResponseWriter.WriteHeader(status)
}

func (g *gzipWriter) Write(b []byte) (int, error) {
	if !g.decided {
		if g.Header().Get("Content-Type") == "" {
			g.Header().Set("Content-Type", http.DetectContentType(b))
		}
		g.WriteHeader(http.StatusOK)
	}
	if g.gz != nil {
		return g.gz.Write(b)
	}
	return g.ResponseWriter.Write(b)
}

// Flush sends what is compressed so far, for handlers that report progress.
func (g *gzipWriter) Flush() {
	if g.gz != nil {
		g.gz.Flush() //nolint:errcheck // the connection's error shows on the next write
	}
	if f, ok := g.ResponseWriter.(http.Flusher); ok {
		f.Flush()
	}
}

func (g *gzipWriter) Hijack() (net.Conn, *bufio.ReadWriter, error) {
	return http.NewResponseController(g.ResponseWriter).Hijack()
}

// Unwrap lets http.ResponseController reach the connection's own writer.
func (g *gzipWriter) Unwrap() http.ResponseWriter { return g.ResponseWriter }

func (g *gzipWriter) close() {
	if g.gz == nil {
		return
	}
	g.gz.Close() //nolint:errcheck // the client may have gone
	g.gz.Reset(io.Discard)
	writers.Put(g.gz)
	g.gz = nil
}
