package utils

import (
	"log"
	"runtime/debug"
)

// SafeGo executes a task in a separate background goroutine safely with panic recovery
func SafeGo(taskName string, fn func()) {
	go func() {
		defer func() {
			if r := recover(); r != nil {
				log.Printf("🔥 [PANIC RECOVERED] in goroutine [%s]: %v\nStack trace:\n%s", taskName, r, debug.Stack())
			}
		}()
		fn()
	}()
}
