//go:build linux

package library

import (
	"runtime"
	"syscall"
)

// backgroundNice is the nice value of the threads that look at photos: below
// browsing, Samba and the NAS's other services, above nothing they need.
const backgroundNice = 10

// lowerThisThread puts the calling goroutine on an OS thread of its own and
// lowers that thread's priority, so a first pass over a whole library leaves
// the NAS usable. ONNX Runtime with one intra-op thread computes on the
// caller's thread, so the model runs at this priority too. The thread is
// never unlocked: when the goroutine ends, Go ends the thread with it rather
// than handing a lowered thread to other work.
func lowerThisThread() {
	runtime.LockOSThread()
	syscall.Setpriority(syscall.PRIO_PROCESS, syscall.Gettid(), backgroundNice) //nolint:errcheck // runs at normal priority otherwise
}
