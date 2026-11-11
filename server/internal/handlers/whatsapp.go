package handlers

import (
	"encoding/json"
	"log"
	"net/http"
	"strings"
	"time"

	"github.com/Adhannnn/washly-laundry/server/internal/database"
	"github.com/Adhannnn/washly-laundry/server/internal/models"
	"github.com/Adhannnn/washly-laundry/server/internal/services"
	"github.com/Adhannnn/washly-laundry/server/internal/utils"
)

// NotificationTemplateParams holds values for formatting WhatsApp notification templates
type NotificationTemplateParams struct {
	CustomerName  string
	InvoiceNo     string
	StoreName     string
	StorePhone    string
	StoreAddress  string
	StatusName    string
	ServiceName   string
	ItemsText     string
	TotalAmount   float64
	PaymentStatus string
	RackLocation  string
	TrackingURL   string
	Notes         string
}

// FormatNotificationMessage substitutes placeholder variables into a notification template
func FormatNotificationMessage(templateText string, p NotificationTemplateParams) string {
	msg := templateText
	msg = strings.ReplaceAll(msg, "{customer_name}", p.CustomerName)
	msg = strings.ReplaceAll(msg, "{invoice_no}", p.InvoiceNo)
	msg = strings.ReplaceAll(msg, "{store_name}", p.StoreName)
	msg = strings.ReplaceAll(msg, "{store_phone}", p.StorePhone)
	msg = strings.ReplaceAll(msg, "{store_address}", p.StoreAddress)
	msg = strings.ReplaceAll(msg, "{status_name}", p.StatusName)
	msg = strings.ReplaceAll(msg, "{service_name}", p.ServiceName)
	msg = strings.ReplaceAll(msg, "{items}", p.ItemsText)
	msg = strings.ReplaceAll(msg, "{total_amount}", utils.FormatRupiah(p.TotalAmount))
	msg = strings.ReplaceAll(msg, "{payment_status}", p.PaymentStatus)
	msg = strings.ReplaceAll(msg, "{rack_location}", p.RackLocation)
	msg = strings.ReplaceAll(msg, "{tracking_url}", p.TrackingURL)
	msg = strings.ReplaceAll(msg, "{notes}", p.Notes)
	return msg
}

type WhatsAppHandler struct {
	DB *database.DB
	WA *services.WhatsAppService
}

func NewWhatsAppHandler(db *database.DB, wa *services.WhatsAppService) *WhatsAppHandler {
	return &WhatsAppHandler{
		DB: db,
		WA: wa,
	}
}

// GetStatus returns the current connection and session status of the WhatsApp bot
func (h *WhatsAppHandler) GetStatus(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	status, err := h.WA.GetSessionStatus(ctx)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memeriksa status WhatsApp: "+err.Error())
		return
	}

	utils.RespondJSON(w, http.StatusOK, utils.JSONResponse{
		"connected":    status.Connected,
		"status":       status.Status,
		"phone":        status.Phone,
		"session_name": status.SessionName,
		"error":        status.Error,
		"timestamp":    time.Now().UTC().Format(time.RFC3339),
	})
}

// GetQR returns the pairing QR code data URL
func (h *WhatsAppHandler) GetQR(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	qrCode, err := h.WA.GetQRCode(ctx)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal mengambil QR code dari WhatsApp Gateway: "+err.Error())
		return
	}

	utils.RespondJSON(w, http.StatusOK, utils.JSONResponse{
		"qr":        qrCode,
		"timestamp": time.Now().UTC().Format(time.RFC3339),
	})
}

// RestartSession restarts the WAHA session
func (h *WhatsAppHandler) RestartSession(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	if err := h.WA.RestartSession(ctx); err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal me-restart sesi WhatsApp: "+err.Error())
		return
	}

	utils.RespondJSON(w, http.StatusOK, utils.JSONResponse{
		"message": "Sesi WhatsApp berhasil di-restart.",
	})
}

// DeleteSession unlinks, logs out, and removes the WhatsApp session in WAHA
func (h *WhatsAppHandler) DeleteSession(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	if err := h.WA.DeleteSession(ctx); err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal menghapus sesi WhatsApp: "+err.Error())
		return
	}

	utils.RespondJSON(w, http.StatusOK, utils.JSONResponse{
		"message": "Sesi WhatsApp berhasil dihapus. Silakan hubungkan nomor baru dengan memindai QR code.",
	})
}

// SendTestMessage sends a test WhatsApp message to test the gateway connection
func (h *WhatsAppHandler) SendTestMessage(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Phone   string `json:"phone"`
		Message string `json:"message"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Phone == "" {
		utils.RespondError(w, http.StatusBadRequest, "Nomor telepon tujuan tidak valid.")
		return
	}

	msg := req.Message
	if msg == "" {
		msg = "🔔 *Washly Laundry Test Notification*\n\nKoneksi WhatsApp Gateway (WAHA Baileys) berhasil terhubung dengan lancar! ✨"
	}

	ctx := r.Context()
	if err := h.WA.SendTextMessage(ctx, req.Phone, msg); err != nil {
		utils.RespondError(w, http.StatusBadGateway, "Gagal mengirim pesan uji coba: "+err.Error())
		return
	}

	utils.RespondJSON(w, http.StatusOK, utils.JSONResponse{
		"message": "Pesan uji coba WhatsApp berhasil dikirim.",
		"target":  req.Phone,
	})
}

// GetTemplates retrieves all notification templates for order status steps
func (h *WhatsAppHandler) GetTemplates(w http.ResponseWriter, r *http.Request) {
	rows, err := h.DB.Pool.Query(r.Context(), `
		SELECT id, status, title, template, is_active, sort_order, created_at, updated_at
		FROM notification_templates
		ORDER BY sort_order ASC, status ASC
	`)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memuat template notifikasi: "+err.Error())
		return
	}
	defer rows.Close()

	templates := make([]models.NotificationTemplate, 0)
	for rows.Next() {
		var t models.NotificationTemplate
		if err := rows.Scan(&t.ID, &t.Status, &t.Title, &t.Template, &t.IsActive, &t.SortOrder, &t.CreatedAt, &t.UpdatedAt); err == nil {
			templates = append(templates, t)
		}
	}

	utils.RespondJSON(w, http.StatusOK, templates)
}

// UpdateTemplates updates one or more notification templates
func (h *WhatsAppHandler) UpdateTemplates(w http.ResponseWriter, r *http.Request) {
	var body json.RawMessage
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		utils.RespondError(w, http.StatusBadRequest, "Format JSON tidak valid.")
		return
	}

	// Support both an array of templates or an object wrapper { "templates": [...] }
	var list []models.NotificationTemplate
	if err := json.Unmarshal(body, &list); err != nil {
		var wrapper struct {
			Templates []models.NotificationTemplate `json:"templates"`
		}
		if err2 := json.Unmarshal(body, &wrapper); err2 == nil && len(wrapper.Templates) > 0 {
			list = wrapper.Templates
		} else {
			// Try single object
			var single models.NotificationTemplate
			if err3 := json.Unmarshal(body, &single); err3 == nil && single.Status != "" {
				list = []models.NotificationTemplate{single}
			}
		}
	}

	if len(list) == 0 {
		utils.RespondError(w, http.StatusBadRequest, "Daftar template notifikasi kosong atau tidak valid.")
		return
	}

	for _, t := range list {
		if t.Status == "" {
			continue
		}
		if t.ID == "" {
			t.ID = "tmpl_" + t.Status
		}
		_, err := h.DB.Pool.Exec(r.Context(), `
			INSERT INTO notification_templates (id, status, title, template, is_active, sort_order, updated_at)
			VALUES ($1, $2, $3, $4, $5, $6, NOW())
			ON CONFLICT (status) DO UPDATE SET
				title = COALESCE(NULLIF(EXCLUDED.title, ''), notification_templates.title),
				template = EXCLUDED.template,
				is_active = EXCLUDED.is_active,
				sort_order = CASE WHEN EXCLUDED.sort_order > 0 THEN EXCLUDED.sort_order ELSE notification_templates.sort_order END,
				updated_at = NOW()
		`, t.ID, t.Status, t.Title, t.Template, t.IsActive, t.SortOrder)
		if err != nil {
			log.Printf("⚠️ Update template %s failed: %v", t.Status, err)
		}
	}

	utils.RespondJSON(w, http.StatusOK, utils.JSONResponse{
		"message": "Template notifikasi WhatsApp berhasil diperbarui.",
	})
}
