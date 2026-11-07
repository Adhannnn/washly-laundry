package handlers

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestGetExpenseCategoryName(t *testing.T) {
	tests := []struct {
		category string
		expected string
	}{
		{"detergent_chemical", "Beli Deterjen / Sabun"},
		{"gas", "Beli Gas (LPG)"},
		{"electricity", "Token Listrik"},
		{"water", "Air PDAM / Galon"},
		{"salary", "Gaji Karyawan / Uang Makan"},
		{"maintenance", "Servis Mesin / Perawatan"},
		{"packaging", "Plastik & Kresek / Hanger"},
		{"other", "Lain-lain"},
		{"unknown_category", "Lain-lain"},
		{"", "Lain-lain"},
	}

	for _, tt := range tests {
		t.Run(tt.category, func(t *testing.T) {
			got := GetExpenseCategoryName(tt.category)
			if got != tt.expected {
				t.Errorf("GetExpenseCategoryName(%q) = %q; want %q", tt.category, got, tt.expected)
			}
		})
	}
}

func TestExpensePayloadValidation(t *testing.T) {
	t.Run("Payload with invalid JSON", func(t *testing.T) {
		h := &ExpenseHandler{}
		req := httptest.NewRequest("POST", "/api/expenses", bytes.NewBufferString("{invalid-json}"))
		w := httptest.NewRecorder()

		h.CreateExpense(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("Expected status 400 for invalid JSON, got %d", w.Code)
		}
	})

	t.Run("Payload with empty category", func(t *testing.T) {
		h := &ExpenseHandler{}
		payload := ExpensePayload{
			Category: "",
			Amount:   50000,
		}
		body, _ := json.Marshal(payload)
		req := httptest.NewRequest("POST", "/api/expenses", bytes.NewBuffer(body))
		w := httptest.NewRecorder()

		h.CreateExpense(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("Expected status 400 for empty category, got %d", w.Code)
		}
	})

	t.Run("Payload with zero or negative amount", func(t *testing.T) {
		h := &ExpenseHandler{}
		payload := ExpensePayload{
			Category: "gas",
			Amount:   0,
		}
		body, _ := json.Marshal(payload)
		req := httptest.NewRequest("POST", "/api/expenses", bytes.NewBuffer(body))
		w := httptest.NewRecorder()

		h.CreateExpense(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("Expected status 400 for amount <= 0, got %d", w.Code)
		}
	})

	t.Run("Update payload with negative amount", func(t *testing.T) {
		h := &ExpenseHandler{}
		payload := ExpensePayload{
			Amount: -5000,
		}
		body, _ := json.Marshal(payload)
		req := httptest.NewRequest("PUT", "/api/expenses/exp-1", bytes.NewBuffer(body))
		w := httptest.NewRecorder()

		h.UpdateExpense(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("Expected status 400 for negative amount update, got %d", w.Code)
		}
	})
}
