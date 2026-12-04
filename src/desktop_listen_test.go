package main

import (
	"errors"
	"fmt"
	"net"
	"net/http"
	"testing"
)

// freePort finds a port nothing listens on, and a few after it.
func freePort(t *testing.T) int {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	port := ln.Addr().(*net.TCPAddr).Port
	ln.Close()
	return port
}

func TestDesktopTakesItsPortWhenFree(t *testing.T) {
	port := freePort(t)
	ln, addr, err := listenDesktop("127.0.0.1", port)
	if err != nil {
		t.Fatal(err)
	}
	defer ln.Close()
	if addr != fmt.Sprintf("127.0.0.1:%d", port) {
		t.Errorf("addr %s", addr)
	}
}

func TestDesktopMovesOnWhenAnotherProgramHoldsThePort(t *testing.T) {
	port := freePort(t)
	other, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", port))
	if err != nil {
		t.Fatal(err)
	}
	defer other.Close()
	go http.Serve(other, http.NotFoundHandler()) //nolint:errcheck // a program that is not Unterlumen

	ln, addr, err := listenDesktop("127.0.0.1", port)
	if err != nil {
		t.Fatal(err)
	}
	defer ln.Close()
	if addr == fmt.Sprintf("127.0.0.1:%d", port) {
		t.Error("took the port another program holds")
	}
}

func TestDesktopOpensTheUnterlumenAlreadyRunning(t *testing.T) {
	port := freePort(t)
	running, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", port))
	if err != nil {
		t.Fatal(err)
	}
	defer running.Close()
	mux := http.NewServeMux()
	mux.HandleFunc("/api/config", func(w http.ResponseWriter, _ *http.Request) {
		w.Write([]byte(`{"boundary":"/","version":"0.25.3"}`)) //nolint:errcheck
	})
	go http.Serve(running, mux) //nolint:errcheck

	ln, addr, err := listenDesktop("127.0.0.1", port)
	if !errors.Is(err, errAlreadyRunning) || ln != nil {
		t.Fatalf("err %v, listener %v; want errAlreadyRunning", err, ln)
	}
	if addr != fmt.Sprintf("127.0.0.1:%d", port) {
		t.Errorf("addr %s, want the running one's", addr)
	}
}
