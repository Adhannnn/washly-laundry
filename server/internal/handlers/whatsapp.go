package handlers

import (
	"encoding/json"
	"net/http"
	"time"

	"github.com/Adhannnn/washly-laundry/server/internal/database"
	"github.com/Adhannnn/washly-laundry/server/internal/services"
	"github.com/Adhannnn/washly-laundry/server/internal/utils"
)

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
