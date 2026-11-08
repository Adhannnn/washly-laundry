package handlers

import (
	"encoding/json"
	"net/http"
	"strings"

	"github.com/Adhannnn/washly-laundry/server/internal/database"
	"github.com/Adhannnn/washly-laundry/server/internal/models"
	"github.com/Adhannnn/washly-laundry/server/internal/utils"
)

type StoreHandler struct {
	DB *database.DB
}

func NewStoreHandler(db *database.DB) *StoreHandler {
	return &StoreHandler{DB: db}
}

func (h *StoreHandler) GetStoreProfile(w http.ResponseWriter, r *http.Request) {
	var s models.StoreProfile
	var tagline, address, phone, owner, qris, bank, footer *string

	err := h.DB.Pool.QueryRow(r.Context(), `
		SELECT id, store_name, tagline, address, phone, owner_name, qris_image_url, bank_account_info, receipt_footer_message, updated_at
		FROM store_profile WHERE id = 'default'
	`).Scan(&s.ID, &s.StoreName, &tagline, &address, &phone, &owner, &qris, &bank, &footer, &s.UpdatedAt)

	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memuat profil toko.")
		return
	}

	if tagline != nil {
		s.Tagline = *tagline
	}
	if address != nil {
		s.Address = *address
	}
	if phone != nil {
		s.Phone = *phone
	}
	if owner != nil {
		s.OwnerName = *owner
	}
	if qris != nil {
		s.QRISImageUrl = *qris
	}
	if bank != nil {
		s.BankAccountInfo = *bank
	}
	if footer != nil {
		s.ReceiptFooterMessage = *footer
	}

	utils.RespondJSON(w, http.StatusOK, s)
}

type updateStoreProfileRequest struct {
	StoreName                 string `json:"store_name"`
	StoreNameCamel            string `json:"storeName"`
	Tagline                   string `json:"tagline"`
	Address                   string `json:"address"`
	Phone                     string `json:"phone"`
	OwnerName                 string `json:"owner_name"`
	OwnerNameCamel            string `json:"ownerName"`
	QRISImageUrl              string `json:"qris_image_url"`
	QRISImageUrlCamel         string `json:"qrisImageUrl"`
	BankAccountInfo           string `json:"bank_account_info"`
	BankAccountInfoCamel      string `json:"bankAccountInfo"`
	ReceiptFooterMessage      string `json:"receipt_footer_message"`
	ReceiptFooterMessageCamel string `json:"receiptFooterMessage"`
}

func (r *updateStoreProfileRequest) toModel() models.StoreProfile {
	storeName := strings.TrimSpace(r.StoreName)
	if storeName == "" {
		storeName = strings.TrimSpace(r.StoreNameCamel)
	}
	ownerName := strings.TrimSpace(r.OwnerName)
	if ownerName == "" {
		ownerName = strings.TrimSpace(r.OwnerNameCamel)
	}
	qris := strings.TrimSpace(r.QRISImageUrl)
	if qris == "" {
		qris = strings.TrimSpace(r.QRISImageUrlCamel)
	}
	bank := strings.TrimSpace(r.BankAccountInfo)
	if bank == "" {
		bank = strings.TrimSpace(r.BankAccountInfoCamel)
	}
	footer := strings.TrimSpace(r.ReceiptFooterMessage)
	if footer == "" {
		footer = strings.TrimSpace(r.ReceiptFooterMessageCamel)
	}
	return models.StoreProfile{
		StoreName:            storeName,
		Tagline:              strings.TrimSpace(r.Tagline),
		Address:              strings.TrimSpace(r.Address),
		Phone:                strings.TrimSpace(r.Phone),
		OwnerName:            ownerName,
		QRISImageUrl:         qris,
		BankAccountInfo:      bank,
		ReceiptFooterMessage: footer,
	}
}

func (h *StoreHandler) UpdateStoreProfile(w http.ResponseWriter, r *http.Request) {
	var input updateStoreProfileRequest
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		utils.RespondError(w, http.StatusBadRequest, "Format profil toko tidak valid.")
		return
	}

	req := input.toModel()
	if strings.TrimSpace(req.StoreName) == "" {
		utils.RespondError(w, http.StatusBadRequest, "Nama laundry tidak boleh kosong.")
		return
	}

	_, err := h.DB.Pool.Exec(r.Context(), `
		INSERT INTO store_profile (id, store_name, tagline, address, phone, owner_name, qris_image_url, bank_account_info, receipt_footer_message, updated_at)
		VALUES ('default', $1, $2, $3, $4, $5, $6, $7, $8, NOW())
		ON CONFLICT (id) DO UPDATE SET
			store_name = EXCLUDED.store_name,
			tagline = EXCLUDED.tagline,
			address = EXCLUDED.address,
			phone = EXCLUDED.phone,
			owner_name = EXCLUDED.owner_name,
			qris_image_url = EXCLUDED.qris_image_url,
			bank_account_info = EXCLUDED.bank_account_info,
			receipt_footer_message = EXCLUDED.receipt_footer_message,
			updated_at = NOW()
	`, req.StoreName, req.Tagline, req.Address, req.Phone, req.OwnerName, req.QRISImageUrl, req.BankAccountInfo, req.ReceiptFooterMessage)

	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memperbarui profil toko.")
		return
	}

	utils.RespondJSON(w, http.StatusOK, utils.JSONResponse{"message": "Profil toko berhasil disimpan."})
}
