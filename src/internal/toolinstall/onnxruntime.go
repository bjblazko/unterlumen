package toolinstall

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"runtime"

	"huepattl.de/unterlumen/internal/onnx"
)

const ortVersion = "1.32.0"

// ortDownloads take ONNX Runtime's C library from Microsoft's Python
// packages on PyPI: since 2026-11-17 github.com/microsoft/onnxruntime, with
// its release archives, answers 404. A wheel is a zip; the library in it is
// the one the C API is called on (OrtGetApiBase), and it needs no Python.
// The macOS wheel needs macOS 14 or later.
var ortDownloads = map[string]download{
	"darwin/arm64": {
		url:    ortWheel("6f/a4/480cd367bc135dd9951c89d461cc6af6be9302cd2ce91e231f6cb0e7ee1b", "macosx_14_0_arm64"),
		sha256: "d52510bbbcc880c13b826f7d75cdf33ac5cf0bb864d960000fc29ce73f0cb83e",
		entry:  "onnxruntime/capi/libonnxruntime." + ortVersion + ".dylib",
		size:   22519308,
	},
	"linux/amd64": {
		url:    ortWheel("a3/81/55845186c20cba59f614991f4065dea148e48eeb9749893768c85ce64327", "manylinux_2_28_x86_64"),
		sha256: "99e1074c4b2197accd5073052a465361be17b89c093b8ffb6e6bd8f986c52df8",
		entry:  "onnxruntime/capi/libonnxruntime.so." + ortVersion,
		size:   27780211,
	},
	"linux/arm64": {
		url:    ortWheel("4a/8f/1e43fb994513c7c7a9c6965272ef89d963c1bd4080993a6267bf913701d1", "manylinux_2_28_aarch64"),
		sha256: "e36c187006e7a7c8b8d6d57f1a209dd63f52430dca6c282b177718ad6b841054",
		entry:  "onnxruntime/capi/libonnxruntime.so." + ortVersion,
		size:   23196724,
	},
	"windows/amd64": {
		url:    ortWheel("a9/3e/27039badc39a1b01628b6b40b1ff1bf4a886e6dfb2f311c483606b7c86f7", "win_amd64"),
		sha256: "efe7456952c243a05a53d5b8732953625144642c2f3989094277f6217f0c0c40",
		entry:  "onnxruntime/capi/onnxruntime.dll",
		size:   16698767,
	},
}

// ortWheel is a wheel's address on PyPI's file host: its hash path, then
// its name, of which only the platform differs.
func ortWheel(hashPath, platform string) string {
	return "https://files.pythonhosted.org/packages/" + hashPath + "/onnxruntime-" + ortVersion + "-cp312-cp312-" + platform + ".whl"
}

// RuntimeInstalled reports whether runtimeDir holds ONNX Runtime.
func RuntimeInstalled(runtimeDir string) bool {
	_, err := os.Stat(filepath.Join(runtimeDir, onnx.LibraryFile()))
	return err == nil
}

// installRuntime downloads ONNX Runtime into runtimeDir unless it is there.
func installRuntime(ctx context.Context, report Reporter, runtimeDir string) error {
	if RuntimeInstalled(runtimeDir) {
		return nil
	}
	ort, ok := ortDownloads[runtime.GOOS+"/"+runtime.GOARCH]
	if !ok {
		return fmt.Errorf("ONNX Runtime %s has no build for %s on %s", ortVersion, runtime.GOARCH, runtime.GOOS)
	}
	tmp := runtimeDir + ".download"
	os.RemoveAll(tmp) //nolint:errcheck
	if err := os.MkdirAll(tmp, 0o755); err != nil {
		return err
	}
	defer os.RemoveAll(tmp) //nolint:errcheck
	report.Step("Downloading ONNX Runtime " + ortVersion + "…")
	if err := fetchInto(ctx, ort, tmp, onnx.LibraryFile()); err != nil {
		return fmt.Errorf("ONNX Runtime: %w", err)
	}
	os.RemoveAll(runtimeDir) //nolint:errcheck
	return os.Rename(tmp, runtimeDir)
}
