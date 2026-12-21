package deploy

import (
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

func TestSSHArgsNoOptionalFields(t *testing.T) {
	target := Target{Host: "example.com", User: "alice", RemotePath: "/var/www"}
	got := sshArgs(target, "true")
	want := []string{"-o", "BatchMode=yes", "-o", "ConnectTimeout=10", "alice@example.com", "true"}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("sshArgs() = %v, want %v", got, want)
	}
	assertNoAcceptNew(t, got)
}

func TestSSHArgsPortOnly(t *testing.T) {
	target := Target{Host: "example.com", User: "alice", RemotePath: "/var/www", Port: 2222}
	got := sshArgs(target, "true")
	want := []string{"-o", "BatchMode=yes", "-o", "ConnectTimeout=10", "-p", "2222", "alice@example.com", "true"}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("sshArgs() = %v, want %v", got, want)
	}
	assertNoAcceptNew(t, got)
}

func TestSSHArgsIdentityFileOnly(t *testing.T) {
	target := Target{Host: "example.com", User: "alice", RemotePath: "/var/www", IdentityFile: "/home/alice/.ssh/id_ed25519"}
	got := sshArgs(target, "true")
	want := []string{"-o", "BatchMode=yes", "-o", "ConnectTimeout=10", "-i", "/home/alice/.ssh/id_ed25519", "alice@example.com", "true"}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("sshArgs() = %v, want %v", got, want)
	}
	assertNoAcceptNew(t, got)
}

func TestSSHArgsBoth(t *testing.T) {
	target := Target{
		Host: "example.com", User: "alice", RemotePath: "/var/www",
		Port: 2222, IdentityFile: "/home/alice/.ssh/id_ed25519",
	}
	got := sshArgs(target, "true")
	want := []string{
		"-o", "BatchMode=yes",
		"-o", "ConnectTimeout=10",
		"-i", "/home/alice/.ssh/id_ed25519",
		"-p", "2222",
		"alice@example.com", "true",
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("sshArgs() = %v, want %v", got, want)
	}
	assertNoAcceptNew(t, got)
}

func assertNoAcceptNew(t *testing.T, args []string) {
	t.Helper()
	for _, a := range args {
		if strings.Contains(a, "StrictHostKeyChecking") {
			t.Errorf("sshArgs() must never include StrictHostKeyChecking, got arg %q in %v", a, args)
		}
	}
}

func TestRsyncArgsNoOptionalFields(t *testing.T) {
	target := Target{Host: "example.com", User: "alice", RemotePath: "/var/www/site"}
	got := rsyncArgs(target, "/local/output")
	want := []string{
		"-az",
		"--timeout=120",
		"--exclude=site.json",
		"--exclude=gallery.json",
		"--exclude=drafts.json",
		"--exclude=.DS_Store",
		"-e", "ssh -o BatchMode=yes -o ConnectTimeout=10",
		"/local/output/",
		"alice@example.com:/var/www/site/",
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("rsyncArgs() = %v, want %v", got, want)
	}
}

func TestRsyncArgsPortAndIdentity(t *testing.T) {
	target := Target{
		Host: "example.com", User: "alice", RemotePath: "/var/www/site",
		Port: 2222, IdentityFile: "/home/alice/.ssh/id_ed25519",
	}
	got := rsyncArgs(target, "/local/output")
	want := []string{
		"-az",
		"--timeout=120",
		"--exclude=site.json",
		"--exclude=gallery.json",
		"--exclude=drafts.json",
		"--exclude=.DS_Store",
		"-e", "ssh -o BatchMode=yes -o ConnectTimeout=10 -i /home/alice/.ssh/id_ed25519 -p 2222",
		"/local/output/",
		"alice@example.com:/var/www/site/",
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("rsyncArgs() = %v, want %v", got, want)
	}
}

// TestRsyncArgsExcludesStatefiles guards finding #1: deploy must never push
// site.json/gallery.json to the remote, since site.json records every
// Unlisted album's supposedly-unguessable slug — publishing it defeats the
// whole point of the token. drafts.json is worse still: it sits at the channel
// output root, so it would be served at <host>/drafts.json, exposing photos
// that have not been published yet.
func TestRsyncArgsExcludesStatefiles(t *testing.T) {
	target := Target{Host: "example.com", User: "alice", RemotePath: "/var/www/site"}
	got := rsyncArgs(target, "/local/output")

	for _, want := range []string{"--exclude=site.json", "--exclude=gallery.json", "--exclude=drafts.json"} {
		found := false
		for _, a := range got {
			if a == want {
				found = true
				break
			}
		}
		if !found {
			t.Errorf("rsyncArgs() = %v, missing required flag %q", got, want)
		}
	}
}

// TestRsyncArgsNoDelete guards against deploying with rsync --delete:
// multiple channels can share the same RemotePath (e.g. several
// single-gallery channels publishing to one domain, each in its own postID
// subfolder) — --delete would mirror the destination to exactly one
// channel's local output and silently wipe out every sibling channel's
// already-deployed content the moment their paths overlap.
func TestRsyncArgsNoDelete(t *testing.T) {
	target := Target{Host: "example.com", User: "alice", RemotePath: "/var/www/site"}
	got := rsyncArgs(target, "/local/output")
	for _, a := range got {
		if a == "--delete" {
			t.Errorf("rsyncArgs() = %v, must never include --delete (see comment on rsyncArgs)", got)
		}
	}
}

func TestRsyncArgsTrailingSlashHandling(t *testing.T) {
	// Already-trailing-slash input should not become double-slashed.
	target := Target{Host: "example.com", User: "alice", RemotePath: "/var/www/site/"}
	got := rsyncArgs(target, "/local/output/")
	if got[len(got)-2] != "/local/output/" {
		t.Errorf("local dir = %q, want %q", got[len(got)-2], "/local/output/")
	}
	if got[len(got)-1] != "alice@example.com:/var/www/site/" {
		t.Errorf("remote dest = %q, want %q", got[len(got)-1], "alice@example.com:/var/www/site/")
	}
}

func TestTargetFromConfigValid(t *testing.T) {
	cfg := map[string]string{
		"host":         "example.com",
		"user":         "alice",
		"remotePath":   "/var/www/site",
		"port":         "2222",
		"identityFile": "/home/alice/.ssh/id_ed25519",
	}
	target, err := TargetFromConfig(cfg)
	if err != nil {
		t.Fatalf("TargetFromConfig() error = %v", err)
	}
	want := Target{
		Host: "example.com", User: "alice", RemotePath: "/var/www/site",
		Port: 2222, IdentityFile: "/home/alice/.ssh/id_ed25519",
	}
	if target != want {
		t.Errorf("TargetFromConfig() = %+v, want %+v", target, want)
	}
}

func TestTargetFromConfigMissingOptionalFields(t *testing.T) {
	cfg := map[string]string{
		"host":       "example.com",
		"user":       "alice",
		"remotePath": "/var/www/site",
	}
	target, err := TargetFromConfig(cfg)
	if err != nil {
		t.Fatalf("TargetFromConfig() error = %v", err)
	}
	if target.Port != 0 {
		t.Errorf("Port = %d, want 0", target.Port)
	}
	if target.IdentityFile != "" {
		t.Errorf("IdentityFile = %q, want empty", target.IdentityFile)
	}
}

func TestTargetFromConfigInvalidPortDefaultsToZero(t *testing.T) {
	cfg := map[string]string{
		"host":       "example.com",
		"user":       "alice",
		"remotePath": "/var/www/site",
		"port":       "not-a-number",
	}
	target, err := TargetFromConfig(cfg)
	if err != nil {
		t.Fatalf("TargetFromConfig() error = %v", err)
	}
	if target.Port != 0 {
		t.Errorf("Port = %d, want 0 for invalid input", target.Port)
	}
}

func TestTargetFromConfigMissingRequiredFields(t *testing.T) {
	cases := []struct {
		name string
		cfg  map[string]string
	}{
		{"missing host", map[string]string{"user": "alice", "remotePath": "/var/www"}},
		{"missing user", map[string]string{"host": "example.com", "remotePath": "/var/www"}},
		{"missing remotePath", map[string]string{"host": "example.com", "user": "alice"}},
		{"all missing", map[string]string{}},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			_, err := TargetFromConfig(c.cfg)
			if err == nil {
				t.Fatalf("TargetFromConfig(%v) expected error, got nil", c.cfg)
			}
		})
	}
}

func TestCheckLocalDirDeployableMissing(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "does-not-exist")
	err := checkLocalDirDeployable(dir)
	if err == nil {
		t.Fatal("checkLocalDirDeployable() expected error for missing dir, got nil")
	}
	if !strings.Contains(err.Error(), "does not exist") {
		t.Errorf("checkLocalDirDeployable() error = %q, want mention of nonexistence", err.Error())
	}
}

func TestCheckLocalDirDeployableEmpty(t *testing.T) {
	dir := t.TempDir()
	err := checkLocalDirDeployable(dir)
	if err == nil {
		t.Fatal("checkLocalDirDeployable() expected error for empty dir, got nil")
	}
	if !strings.Contains(err.Error(), "empty") {
		t.Errorf("checkLocalDirDeployable() error = %q, want mention of emptiness", err.Error())
	}
}

func TestCheckLocalDirDeployableNonEmpty(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "index.html"), []byte("hi"), 0o644); err != nil {
		t.Fatalf("setup: %v", err)
	}
	if err := checkLocalDirDeployable(dir); err != nil {
		t.Errorf("checkLocalDirDeployable() = %v, want nil for non-empty dir", err)
	}
}

// TestDeployRefusesEmptyLocalDir is an integration-style test for finding
// #3: Deploy must refuse to run (and must never reach the exec.CommandContext
// call) when localDir is missing/empty, rather than wasting a deploy
// round-trip pushing nothing.
func TestDeployRefusesEmptyLocalDir(t *testing.T) {
	dir := t.TempDir() // exists but empty
	target := Target{Host: "example.com", User: "alice", RemotePath: "/var/www/site"}

	_, err := Deploy(target, dir)
	if err == nil {
		t.Fatal("Deploy() expected error for empty local dir, got nil")
	}
	if !strings.Contains(err.Error(), "empty") {
		t.Errorf("Deploy() error = %q, want mention of emptiness", err.Error())
	}
}

func TestShellQuoteSingle(t *testing.T) {
	cases := []struct {
		name string
		in   string
		want string
	}{
		{"plain path", "/var/www/photos", `'/var/www/photos'`},
		{"path with space", "/var/www/my photos", `'/var/www/my photos'`},
		{"embedded single quote", "/var/www/o'brien", `'/var/www/o'\''brien'`},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if got := shellQuoteSingle(c.in); got != c.want {
				t.Errorf("shellQuoteSingle(%q) = %q, want %q", c.in, got, c.want)
			}
		})
	}
}

func TestFixRemotePermissionsCommandShape(t *testing.T) {
	// fixRemotePermissions itself shells out; verify indirectly that the
	// remote command it would build is well-formed and safely quotes a
	// RemotePath containing a space, by reconstructing it the same way and
	// checking it round-trips through sshArgs without corrupting the path.
	target := Target{Host: "example.com", User: "alice", RemotePath: "/var/www/my photos/"}
	remotePath := shellQuoteSingle(strings.TrimRight(target.RemotePath, "/"))
	remoteCmd := "find " + remotePath + " -type d -exec chmod 755 {} + && find " + remotePath + " -type f -exec chmod 644 {} +"
	args := sshArgs(target, remoteCmd)
	last := args[len(args)-1]
	if !strings.Contains(last, `'/var/www/my photos'`) {
		t.Errorf("remote command %q does not safely quote the space-containing RemotePath", last)
	}
	if strings.HasSuffix(target.RemotePath, "/") == false {
		t.Fatalf("test setup bug: expected trailing slash in fixture")
	}
	if strings.Contains(last, "my photos/'") {
		t.Errorf("remote command %q still has a trailing slash inside the quoted path", last)
	}
	assertNoAcceptNew(t, args)
}

func TestRemoteDeleteCommandBuildsQuotedRmRf(t *testing.T) {
	cmd, err := remoteDeleteCommand("/var/www/my photos", "albums/summer trip")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	want := "rm -rf -- '/var/www/my photos/albums/summer trip'"
	if cmd != want {
		t.Errorf("remoteDeleteCommand() = %q, want %q", cmd, want)
	}
}

func TestRemoteDeleteCommandTrimsSlashes(t *testing.T) {
	cmd, err := remoteDeleteCommand("/var/www/", "/a1b2c3/")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if cmd != "rm -rf -- '/var/www/a1b2c3'" {
		t.Errorf("remoteDeleteCommand() = %q", cmd)
	}
}

func TestRemoteDeleteCommandRejectsTraversal(t *testing.T) {
	cases := []string{"", ".", "..", "../etc", "albums/../../etc", "albums//x"}
	for _, subpath := range cases {
		t.Run(subpath, func(t *testing.T) {
			if _, err := remoteDeleteCommand("/var/www", subpath); err == nil {
				t.Errorf("remoteDeleteCommand(%q) succeeded, want error", subpath)
			}
		})
	}
}

func TestIsHostKeyVerificationFailure(t *testing.T) {
	cases := []struct {
		name   string
		output string
		want   bool
	}{
		{"host key failure", "Host key verification failed.\r\n", true},
		{"permission denied", "alice@example.com: Permission denied (publickey).\r\n", false},
		{"connection refused", "ssh: connect to host example.com port 22: Connection refused\r\n", false},
		{"empty", "", false},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if got := isHostKeyVerificationFailure(c.output); got != c.want {
				t.Errorf("isHostKeyVerificationFailure(%q) = %v, want %v", c.output, got, c.want)
			}
		})
	}
}

// A destination's configuration is shared between installations; what
// becomes an argument of ssh must not be read as an option of it.
func TestTargetFromConfigRefusesWordsReadAsOptions(t *testing.T) {
	base := map[string]string{"host": "example.org", "user": "deploy", "remotePath": "/srv/www"}
	with := func(k, v string) map[string]string {
		c := map[string]string{}
		for key, val := range base {
			c[key] = val
		}
		c[k] = v
		return c
	}
	for _, bad := range []map[string]string{
		with("user", "-oProxyCommand=touch /tmp/x"),
		with("user", "a@b"),
		with("host", "-oProxyCommand=x"),
		with("host", "example.org extra"),
		with("identityFile", "-oProxyCommand=x"),
		with("identityFile", "/keys/id x -oProxyCommand=y"),
		with("identityFile", "/keys/it's"),
	} {
		if _, err := TargetFromConfig(bad); err == nil {
			t.Errorf("accepted %v", bad)
		}
	}
	for _, good := range []map[string]string{
		base,
		with("host", "192.168.178.148"),
		with("host", "[2001:db8::1]"),
		with("host", "2001:db8::1"),
		with("host", "my-server.example.org"),
		with("user", "timo.b_2"),
		with("identityFile", "/Users/me/.ssh/id_ed25519"),
	} {
		if _, err := TargetFromConfig(good); err != nil {
			t.Errorf("refused %v: %v", good, err)
		}
	}
}

func TestRemotePathCannotRunCommands(t *testing.T) {
	base := map[string]string{"host": "example.org", "user": "me"}
	for _, bad := range []string{"/srv/$(touch x)", "/srv/a;rm -rf ~", "/srv/`id`", "-e/srv", "/srv/a|b", "/srv/a\nb", "/srv/'x'"} {
		cfg := map[string]string{"host": base["host"], "user": base["user"], "remotePath": bad}
		if _, err := TargetFromConfig(cfg); err == nil {
			t.Errorf("remote folder %q accepted", bad)
		}
	}
	for _, good := range []string{"/srv/fotos", "/home/me/Alte Fotos (2009)", "/var/www/über"} {
		cfg := map[string]string{"host": base["host"], "user": base["user"], "remotePath": good}
		if _, err := TargetFromConfig(cfg); err != nil {
			t.Errorf("remote folder %q refused: %v", good, err)
		}
	}
}
