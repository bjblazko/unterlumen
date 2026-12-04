package media

import (
	"bytes"
	"fmt"
	"image"
	"path/filepath"
	"strconv"
	"strings"
)

// Turning a photo (ADR-0065). A JPEG turns without loss: only its EXIF
// orientation changes, which every reader of it, Unterlumen included,
// applies. Every other format has its pixels turned and is written anew, as
// Crop does, with orientation 1.

// ErrRotateForeignRegions means the photo's sidecar holds face regions of
// another program, which would be left beside the faces once the pixels turn.
var ErrRotateForeignRegions = fmt.Errorf("another program keeps face regions in this photo's sidecar; turning it would leave them beside the faces")

// RotateImage turns the photo at srcPath clockwise by quarters quarter
// turns: 1 is right, 2 upside down, 3 left.
func RotateImage(srcPath string, quarters int) error {
	if quarters < 1 || quarters > 3 {
		return fmt.Errorf("a turn is 1, 2 or 3 quarters, not %d", quarters)
	}
	if isJPEGName(srcPath) {
		return turnJPEGOrientation(srcPath, quarters)
	}
	return turnPixels(srcPath, quarters)
}

func isJPEGName(path string) bool {
	ext := strings.ToLower(filepath.Ext(path))
	return ext == ".jpg" || ext == ".jpeg"
}

// turnOrientation is the EXIF orientation that shows what orientation
// showed, turned clockwise by quarters. Orientations 1, 6, 3, 8 are the
// stored picture turned 0–3 quarters; 2, 7, 4, 5 the same after a mirror.
func turnOrientation(orientation, quarters int) int {
	plain := [4]int{1, 6, 3, 8}
	mirrored := [4]int{2, 7, 4, 5}
	for i := range 4 {
		if plain[i] == orientation {
			return plain[(i+quarters)%4]
		}
		if mirrored[i] == orientation {
			return mirrored[(i+quarters)%4]
		}
	}
	return plain[quarters%4]
}

// quarterOrientation is the orientation applyOrientation and storedToUpright
// take for a plain clockwise turn.
func quarterOrientation(quarters int) int {
	return [4]int{1, 6, 3, 8}[quarters%4]
}

// turnJPEGOrientation writes the turned orientation into the JPEG's EXIF.
// The pixels and the sidecar's face regions — kept for the stored picture,
// before orientation — stay as they are.
func turnJPEGOrientation(srcPath string, quarters int) error {
	if !CheckExiftool() {
		return fmt.Errorf("turning a JPEG needs exiftool, which is not installed")
	}
	next := turnOrientation(ExtractOrientation(srcPath), quarters)
	var stderr bytes.Buffer
	cmd, cancel := commandWithTimeout("exiftool", "-n", "-Orientation="+strconv.Itoa(next), "-overwrite_original", srcPath)
	defer cancel()
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		return fmt.Errorf("exiftool orientation: %v: %s", err, stderr.String())
	}
	return nil
}

// turnPixels turns the picture itself and the faces marked in its sidecar
// with it. The regions are read first and written last, so a failed turn
// leaves both as they were.
func turnPixels(srcPath string, quarters int) error {
	if IsHEIF(srcPath) && !CheckSips() {
		return ErrHEIFNeedsSips
	}
	regions, foreign, err := ReadFaceRegions(srcPath, ExtractOrientation(srcPath))
	if err != nil {
		return err
	}
	if foreign {
		return ErrRotateForeignRegions
	}
	var size image.Point
	err = editUpright(srcPath, func(img image.Image) (image.Image, error) {
		turned := applyOrientation(img, quarterOrientation(quarters))
		size = turned.Bounds().Size()
		return turned, nil
	})
	if err != nil || len(regions) == 0 {
		return err
	}
	for i, r := range regions {
		regions[i] = storedToUpright(r, quarterOrientation(quarters))
	}
	return WriteFaceRegions(srcPath, regions, 1, size.X, size.Y)
}
