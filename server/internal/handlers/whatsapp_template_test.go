package handlers

import (
	"strings"
	"testing"
)

func TestFormatNotificationMessage(t *testing.T) {
	template := "Halo Kak *{customer_name}*, pesanan *#{invoice_no}* di *{store_name}* sudah *{status_name}*.\nLayanan: {service_name}\nTotal: Rp {total_amount}\nStatus Bayar: {payment_status}{rack_location}\nCek: {tracking_url}\nCatatan: {notes}"

	params := NotificationTemplateParams{
		CustomerName:  "Dhan",
		InvoiceNo:     "WSH-261103-099",
		StoreName:     "Washly Laundry Outlet 1",
		StorePhone:    "081234567890",
		StoreAddress:  "Jl. Kebon Jeruk No. 5",
		StatusName:    "Sedang Dicuci (Washing)",
		ServiceName:   "Cuci Kering Lipat",
		ItemsText:     "\n• Cuci Kering Lipat (5.0 kg)",
		TotalAmount:   35000,
		PaymentStatus: "✅ Lunas",
		RackLocation:  "\n📍 *Nomor Rak/Lemari:* Rak B-02",
		TrackingURL:   "https://washlylaundry.my.id/track?nota=WSH-261103-099",
		Notes:         "Pisahkan kaos hitam",
	}

	result := FormatNotificationMessage(template, params)

	if !strings.Contains(result, "Halo Kak *Dhan*") {
		t.Errorf("expected customer name replaced, got %s", result)
	}
	if !strings.Contains(result, "*#WSH-261103-099*") {
		t.Errorf("expected invoice no replaced, got %s", result)
	}
	if !strings.Contains(result, "Layanan: Cuci Kering Lipat") {
		t.Errorf("expected service name replaced to chosen service, got %s", result)
	}
	if !strings.Contains(result, "Status Bayar: ✅ Lunas") {
		t.Errorf("expected payment status replaced, got %s", result)
	}
	if !strings.Contains(result, "Rak B-02") {
		t.Errorf("expected rack location replaced, got %s", result)
	}
	if !strings.Contains(result, "Pisahkan kaos hitam") {
		t.Errorf("expected notes replaced, got %s", result)
	}
}

func TestFormatNotificationMessageWithCustomService(t *testing.T) {
	template := "Pesanan *#{invoice_no}* dengan layanan *{service_name}* telah masuk tahap *{status_name}*."

	params := NotificationTemplateParams{
		InvoiceNo:   "WSH-261103-100",
		ServiceName: "Cuci Sepatu Premium",
		StatusName:  "Mulai Dicuci",
	}

	result := FormatNotificationMessage(template, params)

	expected := "Pesanan *#WSH-261103-100* dengan layanan *Cuci Sepatu Premium* telah masuk tahap *Mulai Dicuci*."
	if result != expected {
		t.Errorf("expected %q, got %q", expected, result)
	}
}
