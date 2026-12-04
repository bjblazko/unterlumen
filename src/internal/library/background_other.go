//go:build !linux

package library

// lowerThisThread does nothing here: a desktop's scheduler already favours
// the window in front, and only Linux sets a priority per thread.
func lowerThisThread() {}
