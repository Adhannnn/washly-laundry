package handlers

import "testing"

func TestNormalizePaymentMethod(t *testing.T) {
	tests := []struct {
		input string
		want  string
	}{
		{"Scan Qris Sendiri", "Scan Qris Sendiri"},
		{"scan qris sendiri", "Scan Qris Sendiri"},
		{"  SCAN QRIS SENDIRI  ", "Scan Qris Sendiri"},
		{"self_scan_qris", "Scan Qris Sendiri"},
		{"qris", "qris"},
		{"QRIS", "qris"},
		{"Scan QRIS", "qris"},
		{"cash", "cash"},
		{"Tunai", "cash"},
		{"", ""},
	}

	for _, tc := range tests {
		got := normalizePaymentMethod(tc.input)
		if got != tc.want {
			t.Errorf("normalizePaymentMethod(%q) = %q, want %q", tc.input, got, tc.want)
		}
	}
}

func TestIsSelfScanQrisEligibleService(t *testing.T) {
	allowed := []struct {
		id, name, code, cat string
	}{
		{"srv_1", "Cuci basah", "CB", "Layanan Cuci"},
		{"srv_2", "Cuci Basah", "CB", "Umum"},
		{"srv_2b", "Cuci basah saja", "CB", "Satuan"},
		{"srv_3", "Cuci kering", "CK", "Layanan Cuci"},
		{"srv_3b", "Cuci Kering (Max 10 kg / mesin)", "CK", "Satuan"},
		{"srv_4", "Cuci + Kering", "CK", "Layanan Cuci"},
		{"srv_4b", "Cuci dan Kering", "CK", "Layanan Cuci"},
		{"srv_5", "Kering", "KR", "Layanan Cuci"},
		{"srv_6", "Kering Saja", "KR", "Umum"},
		{"wash_wet", "Cuci basah (10 kg)", "CB", "Umum"},
		{"wash_dry", "Cuci kering 10kg", "CK", "Layanan Cuci"},
		{"dry_only", "Kering (Reguler)", "KR", "Layanan Cuci"},
	}

	for _, tc := range allowed {
		if !isSelfScanQrisEligibleService(tc.id, tc.name, tc.code, tc.cat, "service") {
			t.Errorf("expected service %q (id=%s, cat=%s) to be eligible for Scan Qris Sendiri", tc.name, tc.id, tc.cat)
		}
	}

	disallowed := []struct {
		id, name, code, cat, itemType string
	}{
		{"do_1", "Drop off cuci", "DOC", "Layanan Cuci", "service"},
		{"do_2", "Drop off cuci kering", "DOCK", "Layanan Cuci", "service"},
		{"do_3", "Drop off kering", "DOK", "Layanan Cuci", "service"},
		{"do_4", "Dropp off cuci", "DOC", "Layanan Cuci", "service"},
		{"gsk_1", "Gosok ( reguler )", "GR", "Umum", "service"},
		{"gsk_2", "Gosok (express)", "GE", "Umum", "service"},
		{"pls_1", "Plastik", "PL", "Umum", "service"},
		{"cks_1", "Cuci kering setrika", "CKS", "Layanan Cuci", "service"},
		{"ckl_1", "Cuci kering lipat", "CKL", "Layanan Cuci", "service"},
		{"ckx_1", "Cuci kering express", "CKX", "Layanan Cuci", "service"},
		{"cbk_1", "Cuci basah kilat", "CBK", "Layanan Cuci", "service"},
		{"bc_1", "Bedcover Besar", "BC", "Satuan", "service"},
		{"p_rinso", "Rinso Sabun Cair", "SB", "Umum", "product"},
	}

	for _, tc := range disallowed {
		if isSelfScanQrisEligibleService(tc.id, tc.name, tc.code, tc.cat, tc.itemType) {
			t.Errorf("expected service %q (id=%s, type=%s) to be DISALLOWED for Scan Qris Sendiri", tc.name, tc.id, tc.itemType)
		}
	}
}

func TestIsSelfScanQrisEligibleOrder(t *testing.T) {
	// 1. Single allowed service (Cuci basah)
	if !isSelfScanQrisEligibleOrder(
		"laundry_only",
		"1x Cuci basah",
		"srv_cb",
		[]interface{}{map[string]interface{}{"id": "srv_cb", "name": "Cuci basah", "quantity": float64(1)}},
		nil,
		0,
		false,
		0,
	) {
		t.Errorf("expected single Cuci basah order to be eligible")
	}

	// 1b. Single allowed service (Cuci kering)
	if !isSelfScanQrisEligibleOrder(
		"laundry_only",
		"1x Cuci kering",
		"srv_ck",
		[]interface{}{map[string]interface{}{"id": "srv_ck", "name": "Cuci kering", "quantity": float64(1)}},
		nil,
		0,
		false,
		0,
	) {
		t.Errorf("expected single Cuci kering order to be eligible")
	}

	// 1c. Single allowed service (Kering)
	if !isSelfScanQrisEligibleOrder(
		"laundry_only",
		"1x Kering",
		"srv_kr",
		[]interface{}{map[string]interface{}{"id": "srv_kr", "name": "Kering", "quantity": float64(1)}},
		nil,
		0,
		false,
		0,
	) {
		t.Errorf("expected single Kering order to be eligible")
	}

	// 2. Multiple allowed services combined (Cuci basah + Cuci kering + Kering)
	if !isSelfScanQrisEligibleOrder(
		"laundry_only",
		"1x Cuci basah + 1x Cuci kering + 1x Kering",
		"srv_cb",
		[]interface{}{
			map[string]interface{}{"id": "srv_cb", "name": "Cuci basah", "quantity": float64(1)},
			map[string]interface{}{"id": "srv_ck", "name": "Cuci kering", "quantity": float64(1)},
			map[string]interface{}{"id": "srv_kr", "name": "Kering", "quantity": float64(1)},
		},
		nil,
		0,
		false,
		0,
	) {
		t.Errorf("expected combination of Cuci basah + Cuci kering + Kering to be eligible")
	}

	// 2b. Legacy combined service string without selectedServices array
	if !isSelfScanQrisEligibleOrder(
		"laundry_only",
		"1x Cuci basah + 1x Cuci + Kering + 1x Kering",
		"srv_cb",
		nil,
		nil,
		0,
		false,
		0,
	) {
		t.Errorf("expected legacy combined Cuci basah + Cuci + Kering + Kering to be eligible")
	}

	// 3. Mixed allowed + disallowed service (Cuci kering + Plastik)
	if isSelfScanQrisEligibleOrder(
		"laundry_only",
		"1x Cuci kering + 1x Plastik",
		"srv_ck",
		[]interface{}{
			map[string]interface{}{"id": "srv_ck", "name": "Cuci kering", "quantity": float64(1)},
			map[string]interface{}{"id": "srv_pls", "name": "Plastik", "quantity": float64(1)},
		},
		nil,
		0,
		false,
		0,
	) {
		t.Errorf("expected Cuci kering + Plastik to be DISALLOWED")
	}

	// 4. Mixed allowed + Drop off
	if isSelfScanQrisEligibleOrder(
		"drop_off",
		"1x Cuci basah + 1x Drop off kering",
		"srv_cb",
		[]interface{}{
			map[string]interface{}{"id": "srv_cb", "name": "Cuci basah", "quantity": float64(1)},
			map[string]interface{}{"id": "srv_dok", "name": "Drop off kering", "quantity": float64(1)},
		},
		nil,
		0,
		false,
		0,
	) {
		t.Errorf("expected Cuci basah + Drop off kering to be DISALLOWED")
	}

	// 5. Allowed service + Retail product (Rinso)
	if isSelfScanQrisEligibleOrder(
		"laundry_only",
		"1x Cuci kering",
		"srv_ck",
		[]interface{}{map[string]interface{}{"id": "srv_ck", "name": "Cuci kering", "quantity": float64(1)}},
		[]interface{}{map[string]interface{}{"itemId": "p_rinso", "name": "Rinso Sabun Cair", "quantity": float64(1), "unitPrice": float64(2000)}},
		0,
		false,
		0,
	) {
		t.Errorf("expected Cuci kering + retail item to be DISALLOWED")
	}

	// 6. Pure retail order
	if isSelfScanQrisEligibleOrder(
		"retail_only",
		"Penjualan Retail / Minuman",
		"custom",
		nil,
		[]interface{}{map[string]interface{}{"itemId": "p_aqua", "name": "Aqua 600ml", "quantity": float64(1)}},
		0,
		false,
		0,
	) {
		t.Errorf("expected pure retail order to be DISALLOWED")
	}

	// 7. Explicit express surcharge fee must be DISALLOWED
	if isSelfScanQrisEligibleOrder(
		"laundry_only",
		"1x Cuci basah",
		"srv_cb",
		[]interface{}{map[string]interface{}{"id": "srv_cb", "name": "Cuci basah", "quantity": float64(1)}},
		nil,
		5000,
		false,
		0,
	) {
		t.Errorf("expected order with express fee > 0 to be DISALLOWED")
	}
}
