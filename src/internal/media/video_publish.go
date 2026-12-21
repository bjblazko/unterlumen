package media

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"strings"
	"time"
)

// A published video is a copy made for the web (ADR-0068): H.264 and AAC in
// an MP4, which every browser plays whatever the original was, at most
// publishedVideoSide on its longer side. The original is never touched. The
// user's own ffmpeg encodes it; Unterlumen carries no codec.

const (
	// PublishedVideoExt is the extension of every published video.
	PublishedVideoExt = ".mp4"

	publishedVideoSide = 1920

	// Encoding runs in the order of the video's own length, on a small
	// server slower than that; externalCmdTimeout is for a single picture.
	publishVideoTimeout = 2 * time.Hour
)

// PublishVideo writes the web copy of the video at src to dst. exifMode is
// the destination's rule for photos, applied to the copy: "keep" keeps when
// and where it was taken, "keep_no_gps" only when, anything else neither.
func PublishVideo(src, dst, exifMode string) error {
	var keep []string
	if exifMode == "keep" || exifMode == "keep_no_gps" {
		if meta, err := ExtractVideoMeta(src); err == nil {
			keep = publishedVideoTags(meta, exifMode == "keep")
		}
	}
	tmp := dst + ".part.mp4"
	defer os.Remove(tmp)
	if err := encodePublishedVideo(publishVideoArgs(src, tmp, keep)); err != nil {
		return err
	}
	return os.Rename(tmp, dst)
}

// publishVideoArgs drops all of the source's metadata and its data tracks
// (an iPhone writes the place there too) and adds back only what keep names,
// so a tag nobody thought of is never published.
func publishVideoArgs(src, dst string, keep []string) []string {
	args := []string{"-y", "-i", src,
		"-map", "0:v:0", "-map", "0:a:0?",
		"-map_metadata", "-1", "-map_metadata:s:v", "-1", "-map_metadata:s:a", "-1", "-map_chapters", "-1",
		"-vf", fmt.Sprintf("scale='min(iw,%d)':'min(ih,%d)':force_original_aspect_ratio=decrease:force_divisible_by=2", publishedVideoSide, publishedVideoSide),
		"-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-maxrate", "8M", "-bufsize", "16M", "-pix_fmt", "yuv420p",
		"-c:a", "aac", "-b:a", "128k", "-ac", "2",
		"-movflags", "+faststart"}
	for _, tag := range keep {
		args = append(args, "-metadata", tag)
	}
	return append(args, dst)
}

// publishedVideoTags are the tags written into the copy.
func publishedVideoTags(meta *ExifData, withPlace bool) []string {
	var tags []string
	if meta.DateTaken != nil {
		for _, layout := range []string{"2006-01-02T15:04:05-07:00", "2006-01-02T15:04:05"} {
			if t, err := time.ParseInLocation(layout, *meta.DateTaken, time.Local); err == nil {
				tags = append(tags, "creation_time="+t.UTC().Format(time.RFC3339))
				break
			}
		}
	}
	if withPlace && meta.Latitude != nil && meta.Longitude != nil {
		tags = append(tags, fmt.Sprintf("location=%+08.4f%+09.4f/", *meta.Latitude, *meta.Longitude))
	}
	return tags
}

func encodePublishedVideo(args []string) error {
	ctx, cancel := context.WithTimeout(context.Background(), publishVideoTimeout)
	defer cancel()
	cmd := exec.CommandContext(ctx, "ffmpeg", append([]string{"-hide_banner", "-loglevel", "error"}, args...)...)
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	err := cmd.Run()
	switch {
	case err == nil:
		return nil
	case errors.Is(err, exec.ErrNotFound):
		return errors.New("ffmpeg is not installed; it is needed to publish a video")
	case ctx.Err() != nil:
		return fmt.Errorf("the video was not converted within %v", publishVideoTimeout)
	}
	return fmt.Errorf("ffmpeg could not convert the video: %s", lastLine(stderr.String()))
}

// lastLine is the last line ffmpeg wrote, which names the reason.
func lastLine(s string) string {
	lines := strings.Split(strings.TrimSpace(s), "\n")
	return lines[len(lines)-1]
}
