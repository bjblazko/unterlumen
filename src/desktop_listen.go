package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net"
	"net/http"
	"strconv"
	"time"
)

// desktopPortTries is how many ports after the configured one the desktop
// app tries when another program holds it.
const desktopPortTries = 20

// errAlreadyRunning means Unterlumen itself answers on the port: the app was
// opened a second time.
var errAlreadyRunning = errors.New("unterlumen is already running")

// listenDesktop binds the desktop app's port. When Unterlumen already
// answers there, it returns errAlreadyRunning with that address, so the app
// only opens a window to it. When another program holds it, the next free
// port is taken and said in the log — before, the app quit with a log line
// nobody saw, and a double-click seemed to do nothing.
func listenDesktop(host string, port int) (net.Listener, string, error) {
	addr := net.JoinHostPort(host, strconv.Itoa(port))
	ln, err := net.Listen("tcp", addr)
	if err == nil {
		return ln, addr, nil
	}
	if isUnterlumen(addr) {
		return nil, addr, errAlreadyRunning
	}
	for p := port + 1; p <= port+desktopPortTries; p++ {
		next := net.JoinHostPort(host, strconv.Itoa(p))
		if ln, err := net.Listen("tcp", next); err == nil {
			log.Printf("Port %d is taken by another program; using %d instead", port, p)
			return ln, next, nil
		}
	}
	return nil, addr, fmt.Errorf("port %d and the %d after it are taken: %w", port, desktopPortTries, err)
}

// isUnterlumen says whether an Unterlumen answers at addr.
func isUnterlumen(addr string) bool {
	client := http.Client{Timeout: 2 * time.Second}
	resp, err := client.Get("http://" + addr + "/api/config")
	if err != nil {
		return false
	}
	defer resp.Body.Close()
	var cfg struct {
		Version  *string `json:"version"`
		Boundary *string `json:"boundary"`
	}
	return resp.StatusCode == http.StatusOK && json.NewDecoder(resp.Body).Decode(&cfg) == nil &&
		cfg.Version != nil && cfg.Boundary != nil
}
