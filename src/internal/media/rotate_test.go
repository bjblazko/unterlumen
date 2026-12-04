package media

import (
	"bytes"
	"context"
	"errors"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"testing"
)

// markerImage is w×h, dark green, with a red square in its top-left corner.
func markerImage(w, h int) *image.RGBA {
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	side := min(w, h) / 4
	for y := range h {
		for x := range w {
			c := color.RGBA{32, 96, 32, 255}
			if x < side && y < side {
				c = color.RGBA{255, 0, 0, 255}
			}
			img.Set(x, y, c)
		}
	}
	return img
}

// markerCorner says in which corner of img the red marker lies: 0 top left,
// 1 top right, 2 bottom right, 3 bottom left — clockwise, so a quarter turn
// right adds one.
func markerCorner(t *testing.T, img image.Image) int {
	t.Helper()
	b := img.Bounds()
	var sx, sy, n float64
	for y := b.Min.Y; y < b.Max.Y; y++ {
		for x := b.Min.X; x < b.Max.X; x++ {
			r, g, bl, _ := img.At(x, y).RGBA()
			if r>>8 > 180 && g>>8 < 90 && bl>>8 < 90 {
				sx += float64(x - b.Min.X)
				sy += float64(y - b.Min.Y)
				n++
			}
		}
	}
	if n == 0 {
		t.Fatal("no marker in the picture")
	}
	right := sx/n > float64(b.Dx())/2
	bottom := sy/n > float64(b.Dy())/2
	switch {
	case !right && !bottom:
		return 0
	case right && !bottom:
		return 1
	case right && bottom:
		return 2
	}
	return 3
}

// shownJPEG decodes JPEG bytes as a browser shows them: their EXIF
// orientation applied.
func shownJPEG(t *testing.T, data []byte) image.Image {
	t.Helper()
	img, err := jpeg.Decode(bytes.NewReader(data))
	if err != nil {
		t.Fatal(err)
	}
	return applyOrientation(img, extractJPEGOrientation(data))
}

func needTools(t *testing.T, tools ...string) {
	t.Helper()
	for _, tool := range tools {
		if _, err := exec.LookPath(tool); err != nil {
			t.Skipf("%s not installed", tool)
		}
	}
}

func writeFile(t *testing.T, path string, encode func(*os.File) error) {
	t.Helper()
	f, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if err := encode(f); err != nil {
		t.Fatal(err)
	}
}

func TestTurnOrientationComposesWithApplyOrientation(t *testing.T) {
	src := markerImage(6, 4)
	src.Set(5, 0, color.RGBA{0, 0, 255, 255}) // a second mark, so mirrors show
	for o := 1; o <= 8; o++ {
		for q := 1; q <= 3; q++ {
			want := applyOrientation(applyOrientation(src, o), quarterOrientation(q))
			got := applyOrientation(src, turnOrientation(o, q))
			if !samePixels(want, got) {
				t.Errorf("orientation %d turned %d quarters: %d does not show the same", o, q, turnOrientation(o, q))
			}
		}
	}
}

func samePixels(a, b image.Image) bool {
	if a.Bounds().Size() != b.Bounds().Size() {
		return false
	}
	ab, bb := a.Bounds(), b.Bounds()
	for y := range ab.Dy() {
		for x := range ab.Dx() {
			if a.At(ab.Min.X+x, ab.Min.Y+y) != b.At(bb.Min.X+x, bb.Min.Y+y) {
				return false
			}
		}
	}
	return true
}

func TestRotateJPEGChangesOnlyItsOrientation(t *testing.T) {
	needTools(t, "exiftool")
	path := filepath.Join(t.TempDir(), "photo.jpg")
	writeFile(t, path, func(f *os.File) error { return jpeg.Encode(f, markerImage(64, 48), &jpeg.Options{Quality: 90}) })
	stored := func() image.Image {
		data, err := os.ReadFile(path)
		if err != nil {
			t.Fatal(err)
		}
		img, err := jpeg.Decode(bytes.NewReader(data))
		if err != nil {
			t.Fatal(err)
		}
		return img
	}
	before := stored()

	corner := 0
	for _, q := range []int{1, 1, 2, 3, 1} {
		if err := RotateImage(path, q); err != nil {
			t.Fatal(err)
		}
		corner = (corner + q) % 4
		data, _ := os.ReadFile(path)
		if got := markerCorner(t, shownJPEG(t, data)); got != corner {
			t.Fatalf("after a turn of %d: marker in corner %d, want %d", q, got, corner)
		}
	}
	if !samePixels(before, stored()) {
		t.Error("turning a JPEG changed its pixels; only its orientation should change")
	}
	if o := ExtractOrientation(path); o != turnOrientation(1, corner) {
		t.Errorf("orientation %d, want %d", o, turnOrientation(1, corner))
	}
}

func TestRotatePNGTurnsPixelsAndFaceRegions(t *testing.T) {
	needTools(t, "exiftool")
	path := filepath.Join(t.TempDir(), "photo.png")
	writeFile(t, path, func(f *os.File) error { return png.Encode(f, markerImage(60, 30)) })
	ada := FaceRegion{Name: "Ada", X: 0, Y: 0, W: 0.2, H: 0.4}
	if err := WriteFaceRegions(path, []FaceRegion{ada}, 1, 60, 30); err != nil {
		t.Fatal(err)
	}

	if err := RotateImage(path, 1); err != nil {
		t.Fatal(err)
	}
	f, _ := os.Open(path)
	img, err := png.Decode(f)
	f.Close()
	if err != nil {
		t.Fatal(err)
	}
	if size := img.Bounds().Size(); size != (image.Point{30, 60}) {
		t.Errorf("size %v after a quarter turn, want 30×60", size)
	}
	if c := markerCorner(t, img); c != 1 {
		t.Errorf("marker in corner %d, want 1 (top right)", c)
	}
	regions, _, err := ReadFaceRegions(path, ExtractOrientation(path))
	if err != nil || len(regions) != 1 {
		t.Fatalf("regions %v, %v", regions, err)
	}
	want := FaceRegion{Name: "Ada", X: 0.6, Y: 0, W: 0.4, H: 0.2}
	if r := regions[0]; !near(r.X, want.X) || !near(r.Y, want.Y) || !near(r.W, want.W) || !near(r.H, want.H) {
		t.Errorf("region %+v, want %+v", r, want)
	}
}

func TestRotateRefusesWhenAnotherProgramKeepsRegions(t *testing.T) {
	path := filepath.Join(t.TempDir(), "photo.png")
	writeFile(t, path, func(f *os.File) error { return png.Encode(f, markerImage(20, 10)) })
	foreign := `<?xml version="1.0"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:mwg-rs="http://www.metadataworkinggroup.com/schemas/regions/"><mwg-rs:Regions/></rdf:Description>
</rdf:RDF></x:xmpmeta>`
	if err := os.WriteFile(SidecarPath(path), []byte(foreign), 0o644); err != nil {
		t.Fatal(err)
	}
	before, _ := os.ReadFile(path)
	if err := RotateImage(path, 1); !errors.Is(err, ErrRotateForeignRegions) {
		t.Fatalf("err %v, want ErrRotateForeignRegions", err)
	}
	after, _ := os.ReadFile(path)
	if !bytes.Equal(before, after) {
		t.Error("the photo changed although the turn was refused")
	}
}

// TestRotateHEIFAllDirections turns an Apple-style HEIC (rotation in its
// irot box) and a Fujifilm-style one (rotation in its EXIF only) in each
// direction and checks the marker where the thumbnail shows it: a turn
// applied twice — the HEIF orientation gotchas — would put it elsewhere.
func TestRotateHEIFAllDirections(t *testing.T) {
	if runtime.GOOS != "darwin" {
		t.Skip("writing HEIF takes sips, macOS only")
	}
	needTools(t, "sips", "exiftool")
	old := cacheDir
	cacheDir = t.TempDir()
	t.Cleanup(func() { cacheDir = old })

	base := filepath.Join(t.TempDir(), "marker.png")
	writeFile(t, base, func(f *os.File) error { return png.Encode(f, markerImage(64, 48)) })
	styles := map[string][]string{
		"apple irot":    {"sips", "-r", "90", "%s"},
		"fujifilm exif": {"exiftool", "-n", "-Orientation=6", "-overwrite_original", "%s"},
	}
	for style, turnCmd := range styles {
		for q := 1; q <= 3; q++ {
			t.Run(style+" "+strconv.Itoa(q), func(t *testing.T) {
				path := filepath.Join(t.TempDir(), "photo.heic")
				run(t, "sips", "-s", "format", "heic", base, "--out", path)
				args := append([]string(nil), turnCmd[1:]...)
				args[len(args)-1] = path
				run(t, turnCmd[0], args...)
				start := markerCorner(t, shownJPEG(t, heifThumb(t, path)))

				if err := RotateImage(path, q); err != nil {
					t.Fatal(err)
				}
				EvictFile(path)
				if got, want := markerCorner(t, shownJPEG(t, heifThumb(t, path))), (start+q)%4; got != want {
					t.Errorf("marker in corner %d after %d quarters from %d, want %d", got, q, start, want)
				}
			})
		}
	}
}

func heifThumb(t *testing.T, path string) []byte {
	t.Helper()
	data, err := GenerateHEIFThumbnail(context.Background(), path, 200)
	if err != nil {
		t.Fatal(err)
	}
	return data
}

func run(t *testing.T, name string, args ...string) {
	t.Helper()
	if out, err := exec.Command(name, args...).CombinedOutput(); err != nil {
		t.Fatalf("%s: %v: %s", name, err, out)
	}
}
