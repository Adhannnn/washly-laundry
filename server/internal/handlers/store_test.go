package handlers

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestUpdateStoreProfileRequest_ToModel(t *testing.T) {
	t.Run("Maps snake_case correctly", func(t *testing.T) {
		req := updateStoreProfileRequest{
			StoreName:            "Berkah Laundry",
			Tagline:              "Bersih Wangi",
			Address:              "Jl. Melati No. 1",
			Phone:                "0812345678",
			OwnerName:            "Dhan",
			QRISImageUrl:         "https://example.com/qris.jpg",
			BankAccountInfo:      "BCA 12345678",
			ReceiptFooterMessage: "Terima kasih",
		}

		m := req.toModel()
		if m.StoreName != "Berkah Laundry" {
			t.Errorf("Expected StoreName to be 'Berkah Laundry', got '%s'", m.StoreName)
		}
		if m.OwnerName != "Dhan" {
			t.Errorf("Expected OwnerName to be 'Dhan', got '%s'", m.OwnerName)
		}
		if m.QRISImageUrl != "https://example.com/qris.jpg" {
			t.Errorf("Expected QRISImageUrl to match, got '%s'", m.QRISImageUrl)
		}
		if m.BankAccountInfo != "BCA 12345678" {
			t.Errorf("Expected BankAccountInfo to match, got '%s'", m.BankAccountInfo)
		}
		if m.ReceiptFooterMessage != "Terima kasih" {
			t.Errorf("Expected ReceiptFooterMessage to match, got '%s'", m.ReceiptFooterMessage)
		}
	})

	t.Run("Maps camelCase fallback correctly", func(t *testing.T) {
		req := updateStoreProfileRequest{
			StoreNameCamel:            "Washly Express",
			Tagline:                   "Cepat Rapi",
			Address:                   "Jl. Mawar No. 2",
			Phone:                     "0898765432",
			OwnerNameCamel:            "Wahyu",
			QRISImageUrlCamel:         "https://example.com/qris2.jpg",
			BankAccountInfoCamel:      "Mandiri 87654321",
			ReceiptFooterMessageCamel: "Sampai jumpa lagi",
		}

		m := req.toModel()
		if m.StoreName != "Washly Express" {
			t.Errorf("Expected StoreName to be 'Washly Express', got '%s'", m.StoreName)
		}
		if m.OwnerName != "Wahyu" {
			t.Errorf("Expected OwnerName to be 'Wahyu', got '%s'", m.OwnerName)
		}
		if m.QRISImageUrl != "https://example.com/qris2.jpg" {
			t.Errorf("Expected QRISImageUrl to match, got '%s'", m.QRISImageUrl)
		}
		if m.BankAccountInfo != "Mandiri 87654321" {
			t.Errorf("Expected BankAccountInfo to match, got '%s'", m.BankAccountInfo)
		}
		if m.ReceiptFooterMessage != "Sampai jumpa lagi" {
			t.Errorf("Expected ReceiptFooterMessage to match, got '%s'", m.ReceiptFooterMessage)
		}
	})
}

func TestStoreHandler_UpdateStoreProfileValidation(t *testing.T) {
	h := &StoreHandler{}

	t.Run("Invalid JSON returns 400", func(t *testing.T) {
		req := httptest.NewRequest("PUT", "/api/store", bytes.NewBufferString("{invalid-json}"))
		w := httptest.NewRecorder()

		h.UpdateStoreProfile(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("Expected status 400, got %d", w.Code)
		}
	})

	t.Run("Empty store name returns 400", func(t *testing.T) {
		req := httptest.NewRequest("PUT", "/api/store", bytes.NewBufferString(`{"store_name": "", "storeName": ""}`))
		w := httptest.NewRecorder()

		h.UpdateStoreProfile(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("Expected status 400, got %d", w.Code)
		}
	})

	t.Run("Whitespace only store name returns 400", func(t *testing.T) {
		req := httptest.NewRequest("PUT", "/api/store", bytes.NewBufferString(`{"store_name": "   ", "storeName": "   "}`))
		w := httptest.NewRecorder()

		h.UpdateStoreProfile(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("Expected status 400 for whitespace store name, got %d", w.Code)
		}
	})
}
