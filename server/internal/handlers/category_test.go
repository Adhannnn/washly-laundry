package handlers

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestSlugifyCategory(t *testing.T) {
	tests := []struct {
		name     string
		input    string
		expected string
	}{
		{"Normal Name", "Sabun & Pewangi", "sabun__pewangi"},
		{"Trim and Lower", "  Cuci Sepatu  ", "cuci_sepatu"},
		{"Special characters and dashes", "Minuman-Dingin!", "minuman_dingin"},
		{"Already clean slug", "kiloan", "kiloan"},
		{"Empty string fallback", "   ", "cat_"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := slugifyCategory(tt.input)
			if tt.input == "   " {
				if len(got) <= 4 {
					t.Errorf("Expected fallback random slug, got %s", got)
				}
			} else if got != tt.expected {
				t.Errorf("slugifyCategory(%q) = %q; want %q", tt.input, got, tt.expected)
			}
		})
	}
}

func TestCategoryValidation(t *testing.T) {
	handler := &CategoryHandler{}

	t.Run("Create product category with empty name returns 400", func(t *testing.T) {
		req := httptest.NewRequest("POST", "/api/categories/products", bytes.NewBufferString(`{"name": ""}`))
		w := httptest.NewRecorder()
		handler.CreateProductCategory(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("Expected status 400, got %d", w.Code)
		}
	})

	t.Run("Create service category with empty name returns 400", func(t *testing.T) {
		req := httptest.NewRequest("POST", "/api/categories/services", bytes.NewBufferString(`{"name": "   "}`))
		w := httptest.NewRecorder()
		handler.CreateServiceCategory(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("Expected status 400, got %d", w.Code)
		}
	})
}
