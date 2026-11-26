package handlers

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestCreateWithdrawalPayload_ResolveRecipientName(t *testing.T) {
	t.Run("Uses camelCase recipientName when provided", func(t *testing.T) {
		p := createWithdrawalPayload{Amount: 15000, RecipientName: "  Siti  "}
		if got := p.resolveRecipientName(); got != "Siti" {
			t.Errorf("Expected 'Siti', got %q", got)
		}
	})

	t.Run("Falls back to snake_case recipient_name", func(t *testing.T) {
		p := createWithdrawalPayload{Amount: 15000, RecipientNameSnake: "  Budi "}
		if got := p.resolveRecipientName(); got != "Budi" {
			t.Errorf("Expected 'Budi', got %q", got)
		}
	})
}

func TestDropOffHandler_CreateWithdrawalValidation(t *testing.T) {
	h := &DropOffHandler{}

	t.Run("Invalid JSON returns 400", func(t *testing.T) {
		req := httptest.NewRequest("POST", "/api/drop-off/withdrawals", bytes.NewBufferString("{bad-json}"))
		w := httptest.NewRecorder()

		h.CreateWithdrawal(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("Expected 400, got %d", w.Code)
		}
	})

	t.Run("Zero or negative amount returns 400", func(t *testing.T) {
		req := httptest.NewRequest("POST", "/api/drop-off/withdrawals", bytes.NewBufferString(`{"amount": 0, "recipientName": "Siti"}`))
		w := httptest.NewRecorder()

		h.CreateWithdrawal(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("Expected 400 for zero amount, got %d", w.Code)
		}
	})

	t.Run("Empty recipientName returns 400", func(t *testing.T) {
		req := httptest.NewRequest("POST", "/api/drop-off/withdrawals", bytes.NewBufferString(`{"amount": 10000, "recipientName": "   "}`))
		w := httptest.NewRecorder()

		h.CreateWithdrawal(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("Expected 400 for empty recipientName, got %d", w.Code)
		}
	})
}
