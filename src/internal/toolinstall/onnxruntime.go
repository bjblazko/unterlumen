package toolinstall

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"runtime"

	"huepattl.de/unterlumen/internal/onnx"
)

const ortVersion = "1.31.0"

// ortDownloads take ONNX Runtime's C library from Microsoft's Python
// packages on PyPI: since 2026-11-17 github.com/microsoft/onnxruntime, with
// its release archives, answers 404. A wheel is a zip; the library in it is
// the one the C API is called on (OrtGetApiBase), and it needs no Python.
// The macOS wheel needs macOS 14 or later.
var ortDownloads = map[string]download{
	"darwin/arm64": {
		url:    ortWheel("b3/bd/2ac094311163b803e3626c3937461d6900934bd56cca7601f6150ff860c3", "macosx_14_0_arm64"),
		sha256: "aaab9b3af536b06ca27ab5e35e3d429c97457ce76cf298af103f687e8b9975c0",
		entry:  "onnxruntime/capi/libonnxruntime." + ortVersion + ".dylib",
		size:   20882054,
	},
	"linux/amd64": {
		url:    ortWheel("6c/44/1e9e762b95b7da0a8424913a1ed7c38cdaf88624a3c41ddba24ebac88bc9", "manylinux_2_28_x86_64"),
		sha256: "5e129d6c56abd53e659cb70f00a108d6824086470ff99c2e47a82e5786563db3",
		entry:  "onnxruntime/capi/libonnxruntime.so." + ortVersion,
		size:   23760984,
	},
	"linux/arm64": {
		url:    ortWheel("53/1a/561b43ca1536d9e81d1785bb8a1a260a9e314ef6d04976ba0411c652bda1", "manylinux_2_28_aarch64"),
		sha256: "35758d7606d578ec5b9d65f6e8a1f488013194c3f6097038a3223cb26d35ef9a",
		entry:  "onnxruntime/capi/libonnxruntime.so." + ortVersion,
		size:   21420804,
	},
	"windows/amd64": {
		url:    ortWheel("be/ed/b12cea136ccd7b03d924f46b8393faf7ceac21115c0c50e729faa248cf23", "win_amd64"),
		sha256: "09d56445c1753e66e0912de69d3f0184016ad9a191dcd6925bf5dd570d2bfbe5",
		entry:  "onnxruntime/capi/onnxruntime.dll",
		size:   14888841,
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
