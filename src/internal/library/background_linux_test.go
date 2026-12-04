//go:build linux

package library

import (
	"syscall"
	"testing"
)

func TestLowerThisThreadLowersItsThread(t *testing.T) {
	// The raw getpriority call answers 20 - nice.
	nice := func() int {
		p, err := syscall.Getpriority(syscall.PRIO_PROCESS, syscall.Gettid())
		if err != nil {
			t.Fatal(err)
		}
		return 20 - p
	}
	before := nice()
	got := make(chan int)
	go func() {
		lowerThisThread()
		got <- nice()
	}()
	// Lowering is always allowed; a thread already lower than that stays so.
	if n, want := <-got, max(before, backgroundNice); n != want {
		t.Errorf("nice %d after lowering, want %d", n, want)
	}
}
