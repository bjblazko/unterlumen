package batchrename

import (
	"fmt"
	"path/filepath"
	"strings"

	"huepattl.de/unterlumen/internal/media"
	"huepattl.de/unterlumen/internal/pathguard"
)

func resolveBatchMappings(root string, files []string, pattern string) []batchRenameMapping {
	mappings := make([]batchRenameMapping, len(files))
	for i, file := range files {
		mappings[i] = resolveOneMapping(root, file, pattern, i+1)
	}
	return mappings
}

func resolveOneMapping(root, file, pattern string, seq int) batchRenameMapping {
	abs, ok := pathguard.SafePath(root, file)
	if !ok {
		return batchRenameMapping{File: file, Error: "invalid path"}
	}

	originalName := strings.TrimSuffix(filepath.Base(abs), filepath.Ext(abs))
	ext := strings.ToLower(filepath.Ext(abs))

	exifData, err := media.ExtractAllEXIF(abs)
	var tags map[string]string
	var dateTaken string
	if err == nil && exifData != nil {
		tags = exifData.Tags
		if exifData.DateTaken != nil {
			dateTaken = *exifData.DateTaken
		}
	} else {
		tags = make(map[string]string)
	}

	var photoTitle string
	if t, tErr := media.ReadTitle(abs); tErr == nil {
		photoTitle = t
	}

	resolved := resolvePattern(pattern, tags, dateTaken, originalName, photoTitle, seq)
	newName := sanitizeFilename(resolved) + ext
	return batchRenameMapping{File: file, NewName: newName}
}

// applyConflictSuffixes gives every new name a stem of its own, letter case
// ignored: on macOS and on a NAS share "A.jpg" and "a.jpg" are one file, and
// a sidecar belongs to the name before its extension, so "X.jpg" and "X.heic"
// would share one — the second rename overwrote the first's sidecar, or on a
// case-insensitive disk the first photo. Photos that already shared a name
// (the HEIF and the JPEG of one shot) may keep sharing the new one.
func applyConflictSuffixes(mappings []batchRenameMapping) int {
	groups := make(map[string][]int)
	var order []string
	for i, m := range mappings {
		if m.Error != "" {
			continue
		}
		key := strings.ToLower(stemOf(m.NewName))
		if _, seen := groups[key]; !seen {
			order = append(order, key)
		}
		groups[key] = append(groups[key], i)
	}

	conflicts := 0
	for _, key := range order {
		indices := groups[key]
		if len(indices) <= 1 || onePhotoPair(mappings, indices) {
			continue
		}
		conflicts += len(indices)
		for j, idx := range indices {
			m := &mappings[idx]
			ext := filepath.Ext(m.NewName)
			m.NewName = fmt.Sprintf("%s_%03d%s", stemOf(m.NewName), j+1, ext)
		}
	}
	return conflicts
}

// onePhotoPair says the files already share a name in one folder and differ
// only in their extensions: one shot in several formats, one sidecar.
func onePhotoPair(mappings []batchRenameMapping, indices []int) bool {
	source := strings.ToLower(filepath.Join(filepath.Dir(mappings[indices[0]].File), stemOf(mappings[indices[0]].File)))
	exts := make(map[string]bool, len(indices))
	for _, idx := range indices {
		m := mappings[idx]
		if strings.ToLower(filepath.Join(filepath.Dir(m.File), stemOf(m.File))) != source {
			return false
		}
		ext := strings.ToLower(filepath.Ext(m.NewName))
		if exts[ext] {
			return false
		}
		exts[ext] = true
	}
	return true
}

func stemOf(name string) string {
	base := filepath.Base(name)
	return strings.TrimSuffix(base, filepath.Ext(base))
}
