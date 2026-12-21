package media

import (
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

// makePhoneVideo is an HEVC clip in 4K with a place and a date, as an
// iPhone writes them.
func makePhoneVideo(t *testing.T, dir string) string {
	t.Helper()
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		t.Skip("ffmpeg is not installed")
	}
	src := filepath.Join(dir, "clip.mov")
	out, err := exec.Command("ffmpeg", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc=d=1:s=2160x3840:r=10",
		"-f", "lavfi", "-i", "sine=d=1", "-metadata", "location=+50.9861+006.8993/",
		"-metadata", "creation_time=2026-07-04T12:00:00Z", "-metadata", "comment=private words",
		"-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p10le", "-c:a", "aac", src).CombinedOutput()
	if err != nil {
		t.Fatalf("make the video: %v %s", err, out)
	}
	if meta, err := ExtractVideoMeta(src); err != nil || meta.Latitude == nil {
		t.Fatalf("the source has no place to strip: %+v %v", meta, err)
	}
	return src
}

func TestPublishedVideoIsForTheWebAndTellsOnlyWhatTheDestinationKeeps(t *testing.T) {
	dir := t.TempDir()
	src := makePhoneVideo(t, dir)
	for _, c := range []struct {
		mode        string
		date, place bool
	}{{"strip", false, false}, {"", false, false}, {"keep_no_gps", true, false}, {"keep", true, true}} {
		dst := filepath.Join(dir, "out-"+c.mode+".mp4")
		if err := PublishVideo(src, dst, c.mode); err != nil {
			t.Fatalf("%q: %v", c.mode, err)
		}
		probe := ffmpegProbe(dst)
		if !strings.Contains(probe, "Video: h264") || !strings.Contains(probe, "yuv420p(") || !strings.Contains(probe, "Audio: aac") {
			t.Errorf("%q: not what every browser plays:\n%s", c.mode, probe)
		}
		if strings.Contains(probe, "private words") {
			t.Errorf("%q: the comment was published", c.mode)
		}
		meta := parseVideoProbe(probe)
		if meta.Width != 1080 || meta.Height != 1920 {
			t.Errorf("%q: size %dx%d, want 1080x1920", c.mode, meta.Width, meta.Height)
		}
		if (meta.DateTaken != nil) != c.date || (meta.Latitude != nil) != c.place {
			t.Errorf("%q: date %v, place %v", c.mode, meta.DateTaken, meta.Latitude)
		}
	}
	if left, _ := filepath.Glob(filepath.Join(dir, "*.part.mp4")); len(left) > 0 {
		t.Errorf("left behind: %v", left)
	}
}

func TestPublishVideoSaysWhatIsWrong(t *testing.T) {
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		t.Skip("ffmpeg is not installed")
	}
	dir := t.TempDir()
	dst := filepath.Join(dir, "out.mp4")
	err := PublishVideo(filepath.Join(dir, "none.mov"), dst, "strip")
	if err == nil || !strings.Contains(err.Error(), "could not convert") || fileExists(dst) {
		t.Errorf("err = %v, file there: %v", err, fileExists(dst))
	}
}
