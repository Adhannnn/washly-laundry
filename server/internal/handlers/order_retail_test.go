package handlers

import "testing"

func TestIsPureRetailServiceName(t *testing.T) {
	tests := []struct {
		name     string
		input    string
		expected bool
	}{
		{"Penjualan Retail / Minuman", "Penjualan Retail / Minuman", true},
		{"Penjualan Retail", "Penjualan Retail", true},
		{"Retail exact", "retail", true},
		{"Kasir Retail", "Kasir Retail", true},
		{"Cuci Basah laundry service", "Cuci Basah", false},
		{"Drop Off Cuci Kering", "Drop Off Cuci Kering", false},
		{"Empty string", "", false},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := isPureRetailServiceName(tt.input); got != tt.expected {
				t.Errorf("isPureRetailServiceName(%q) = %v; want %v", tt.input, got, tt.expected)
			}
		})
	}
}

func TestParseRetailItemPayload(t *testing.T) {
	t.Run("Parses EditOrderModal camelCase unitPrice and totalPrice accurately", func(t *testing.T) {
		payload := map[string]interface{}{
			"itemId":     "prd_sabun_1",
			"name":       "Sabun Rinso Sachet",
			"quantity":   float64(3),
			"unitPrice":  float64(2500),
			"totalPrice": float64(7500),
		}
		got := parseRetailItemPayload(payload)
		if got.ProdID != "prd_sabun_1" {
			t.Errorf("ProdID = %q; want prd_sabun_1", got.ProdID)
		}
		if got.ProdName != "Sabun Rinso Sachet" {
			t.Errorf("ProdName = %q; want Sabun Rinso Sachet", got.ProdName)
		}
		if got.Qty != 3 {
			t.Errorf("Qty = %v; want 3", got.Qty)
		}
		if got.UnitPrice != 2500 {
			t.Errorf("UnitPrice = %v; want 2500", got.UnitPrice)
		}
		if got.ItemSubtotal != 7500 {
			t.Errorf("ItemSubtotal = %v; want 7500", got.ItemSubtotal)
		}
	})

	t.Run("Derives subtotal when only qty and unitPrice are sent", func(t *testing.T) {
		payload := map[string]interface{}{
			"product_id": "prd_aqua",
			"item_name":  "Aqua 600ml",
			"qty":        float64(2),
			"unit_price": float64(4000),
		}
		got := parseRetailItemPayload(payload)
		if got.UnitPrice != 4000 || got.ItemSubtotal != 8000 {
			t.Errorf("got unitPrice=%v subtotal=%v; want 4000 and 8000", got.UnitPrice, got.ItemSubtotal)
		}
	})

	t.Run("Derives unitPrice when only totalPrice and quantity are sent", func(t *testing.T) {
		payload := map[string]interface{}{
			"itemId":     "prd_pewangi",
			"name":       "Molto Sachet",
			"quantity":   float64(4),
			"totalPrice": float64(12000),
		}
		got := parseRetailItemPayload(payload)
		if got.UnitPrice != 3000 || got.ItemSubtotal != 12000 {
			t.Errorf("got unitPrice=%v subtotal=%v; want 3000 and 12000", got.UnitPrice, got.ItemSubtotal)
		}
	})
}

func TestIsRetailOrderItemAndSoapDetection(t *testing.T) {
	prodID := "prd_1"
	tests := []struct {
		name      string
		itemType  string
		productID *string
		itemName  string
		want      bool
	}{
		{"standard product row", "product", &prodID, "Rinso Sachet", true},
		{"legacy retail item_type", "retail", nil, "Aqua 600ml", true},
		{"service row with product_id set", "service", &prodID, "Barang Promo", true},
		{"misclassified Sabun service row", "service", nil, "Sabun Cair Rinso", true},
		{"misclassified Pewangi service row", "service", nil, "Downy Pewangi", true},
		{"pure retail placeholder must NOT be treated as individual product", "service", nil, "Penjualan Retail / Minuman", false},
		{"laundry Cuci + Kering must NOT be retail", "service", nil, "Cuci + Kering", false},
		{"Drop Off Cuci must NOT be retail", "service", nil, "Drop Off Cuci Kering", false},
		{"Paket Cuci Sabun must NOT be retail", "service", nil, "Paket Cuci Sabun", false},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := isRetailOrderItem(tt.itemType, tt.productID, tt.itemName); got != tt.want {
				t.Errorf("isRetailOrderItem(%q, %v, %q) = %v; want %v", tt.itemType, tt.productID, tt.itemName, got, tt.want)
			}
		})
	}

	if !isSoapRetailName("Rinso Matic Sachet") {
		t.Error("expected Rinso Matic Sachet to be detected as soap retail")
	}
	if isSoapRetailName("Cuci + Kering Sabun") {
		t.Error("expected laundry service name containing Cuci not to be detected as soap retail")
	}
}
