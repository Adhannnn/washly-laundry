package utils

import (
	"sync"
	"testing"
)

func TestSafeGoExecution(t *testing.T) {
	var wg sync.WaitGroup
	wg.Add(1)

	executed := false
	SafeGo("test-task", func() {
		defer wg.Done()
		executed = true
	})

	wg.Wait()
	if !executed {
		t.Errorf("expected task to be executed, but it was not")
	}
}

func TestSafeGoPanicRecovery(t *testing.T) {
	var wg sync.WaitGroup
	wg.Add(1)

	// SafeGo should catch the panic and not crash the test process
	SafeGo("panic-task", func() {
		defer wg.Done()
		panic("simulated critical worker failure")
	})

	wg.Wait()
}
