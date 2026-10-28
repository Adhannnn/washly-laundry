package handlers

import (
	"encoding/json"
	"net/http"

	"github.com/Adhannnn/washly-laundry/server/internal/database"
	"github.com/Adhannnn/washly-laundry/server/internal/models"
	"github.com/Adhannnn/washly-laundry/server/internal/utils"
	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

type ServiceHandler struct {
	DB *database.DB
}

func NewServiceHandler(db *database.DB) *ServiceHandler {
	return &ServiceHandler{DB: db}
}

func (h *ServiceHandler) GetServices(w http.ResponseWriter, r *http.Request) {
	rows, err := h.DB.Pool.Query(r.Context(), `
		SELECT id, code, name, category, unit, base_price, est_duration_hours, COALESCE(requires_ironing, FALSE), COALESCE(pricing_model, 'per_unit'), COALESCE(description, ''), is_active, sort_order, created_at, updated_at
		FROM services
		WHERE deleted_at IS NULL
		ORDER BY sort_order ASC, name ASC
	`)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal mengambil daftar layanan.")
		return
	}
	defer rows.Close()

	services := make([]models.Service, 0)
	for rows.Next() {
		var s models.Service
		if err := rows.Scan(&s.ID, &s.Code, &s.Name, &s.Category, &s.Unit, &s.BasePrice, &s.EstDurationHours, &s.RequiresIroning, &s.PricingModel, &s.Description, &s.IsActive, &s.SortOrder, &s.CreatedAt, &s.UpdatedAt); err == nil {
			services = append(services, s)
		}
	}

	utils.RespondJSON(w, http.StatusOK, services)
}

type CreateServiceRequest struct {
	Code             string  `json:"code"`
	Name             string  `json:"name"`
	Category         string  `json:"category"`
	Unit             string  `json:"unit"`
	BasePrice        float64 `json:"base_price"`
	EstDurationHours int     `json:"est_duration_hours"`
	RequiresIroning  bool    `json:"requires_ironing"`
	PricingModel     string  `json:"pricing_model"`
	Description      string  `json:"description"`
	SortOrder        int     `json:"sort_order"`
}

func (h *ServiceHandler) CreateService(w http.ResponseWriter, r *http.Request) {
	var req CreateServiceRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Name == "" || req.BasePrice < 0 {
		utils.RespondError(w, http.StatusBadRequest, "Nama layanan dan harga dasar wajib diisi.")
		return
	}

	if req.Unit == "" {
		req.Unit = "kg"
	}
	if req.Category == "" {
		req.Category = "kiloan"
	}
	if req.PricingModel == "" {
		req.PricingModel = "per_unit"
	}
	if req.Code == "" {
		req.Code = "SRV_" + uuid.New().String()[:8]
	}
	if req.EstDurationHours <= 0 {
		req.EstDurationHours = 48
	}

	id := "srv_" + uuid.New().String()
	_, err := h.DB.Pool.Exec(r.Context(), `
		INSERT INTO services (id, code, name, category, unit, base_price, est_duration_hours, requires_ironing, pricing_model, description, sort_order)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
	`, id, req.Code, req.Name, req.Category, req.Unit, req.BasePrice, req.EstDurationHours, req.RequiresIroning, req.PricingModel, req.Description, req.SortOrder)

	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal membuat layanan baru.")
		return
	}

	utils.RespondJSON(w, http.StatusCreated, utils.JSONResponse{"id": id, "name": req.Name})
}

func (h *ServiceHandler) UpdateService(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	var req models.Service
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		utils.RespondError(w, http.StatusBadRequest, "Format data tidak valid.")
		return
	}

	_, err := h.DB.Pool.Exec(r.Context(), `
		UPDATE services
		SET name = COALESCE(NULLIF($1, ''), name),
		    base_price = CASE WHEN $2 >= 0 THEN $2 ELSE base_price END,
		    category = COALESCE(NULLIF($3, ''), category),
		    unit = COALESCE(NULLIF($4, ''), unit),
		    est_duration_hours = CASE WHEN $5 > 0 THEN $5 ELSE est_duration_hours END,
		    requires_ironing = $6,
		    pricing_model = COALESCE(NULLIF($7, ''), pricing_model),
		    description = COALESCE($8, description),
		    is_active = $9,
		    sort_order = $10,
		    updated_at = NOW()
		WHERE id = $11
	`, req.Name, req.BasePrice, req.Category, req.Unit, req.EstDurationHours, req.RequiresIroning, req.PricingModel, req.Description, req.IsActive, req.SortOrder, id)

	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memperbarui layanan.")
		return
	}

	utils.RespondJSON(w, http.StatusOK, utils.JSONResponse{"message": "Layanan berhasil diperbarui."})
}

func (h *ServiceHandler) DeleteService(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	// Soft delete menggunakan deleted_at agar menjaga integritas referensial foreign key pada riwayat transaksi
	_, err := h.DB.Pool.Exec(r.Context(), `UPDATE services SET deleted_at = NOW(), is_active = FALSE WHERE id = $1`, id)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal menghapus layanan.")
		return
	}
	utils.RespondJSON(w, http.StatusOK, utils.JSONResponse{"message": "Layanan berhasil dihapus."})
}

// Service Add-ons (Perfumes, Soaps, Express)
func (h *ServiceHandler) GetAddons(w http.ResponseWriter, r *http.Request) {
	rows, err := h.DB.Pool.Query(r.Context(), `
		SELECT id, name, type, price, price_type, is_active, sort_order, created_at
		FROM service_addons
		ORDER BY sort_order ASC, name ASC
	`)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memuat daftar add-on.")
		return
	}
	defer rows.Close()

	addons := make([]models.ServiceAddon, 0)
	for rows.Next() {
		var a models.ServiceAddon
		if err := rows.Scan(&a.ID, &a.Name, &a.Type, &a.Price, &a.PriceType, &a.IsActive, &a.SortOrder, &a.CreatedAt); err == nil {
			addons = append(addons, a)
		}
	}

	utils.RespondJSON(w, http.StatusOK, addons)
}

func (h *ServiceHandler) CreateAddon(w http.ResponseWriter, r *http.Request) {
	var req models.ServiceAddon
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Name == "" || req.Type == "" {
		utils.RespondError(w, http.StatusBadRequest, "Nama dan tipe add-on wajib diisi.")
		return
	}

	id := "adn_" + uuid.New().String()
	_, err := h.DB.Pool.Exec(r.Context(), `
		INSERT INTO service_addons (id, name, type, price, price_type, sort_order)
		VALUES ($1, $2, $3, $4, $5, $6)
	`, id, req.Name, req.Type, req.Price, req.PriceType, req.SortOrder)

	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal membuat add-on baru.")
		return
	}

	utils.RespondJSON(w, http.StatusCreated, utils.JSONResponse{"id": id, "name": req.Name})
}
