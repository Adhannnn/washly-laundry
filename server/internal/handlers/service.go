package handlers

import (
	"encoding/json"
	"fmt"
	"net/http"
	"regexp"
	"strings"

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
		SELECT id, code, name, category, unit, base_price, est_duration_hours, COALESCE(est_duration_minutes, est_duration_hours * 60, 1440), COALESCE(requires_ironing, FALSE), COALESCE(pricing_model, 'per_unit'), COALESCE(description, ''), is_active, sort_order, created_at, updated_at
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
		if err := rows.Scan(&s.ID, &s.Code, &s.Name, &s.Category, &s.Unit, &s.BasePrice, &s.EstDurationHours, &s.EstDurationMinutes, &s.RequiresIroning, &s.PricingModel, &s.Description, &s.IsActive, &s.SortOrder, &s.CreatedAt, &s.UpdatedAt); err == nil {
			if s.EstDurationMinutes <= 0 {
				if s.EstDurationHours > 0 {
					s.EstDurationMinutes = s.EstDurationHours * 60
				} else {
					s.EstDurationMinutes = 1440
				}
			}
			if s.EstDurationHours <= 0 {
				s.EstDurationHours = s.EstDurationMinutes / 60
			}
			services = append(services, s)
		}
	}

	utils.RespondJSON(w, http.StatusOK, services)
}

type CreateServiceRequest struct {
	Code               string  `json:"code"`
	Name               string  `json:"name"`
	Category           string  `json:"category"`
	Unit               string  `json:"unit"`
	BasePrice          float64 `json:"base_price"`
	EstDurationHours   int     `json:"est_duration_hours"`
	EstDurationMinutes int     `json:"est_duration_minutes"`
	RequiresIroning    bool    `json:"requires_ironing"`
	PricingModel       string  `json:"pricing_model"`
	Description        string  `json:"description"`
	SortOrder          int     `json:"sort_order"`
}

// GenerateServiceCode creates a clean uppercase slug code from a service name
func GenerateServiceCode(name string) string {
	clean := strings.ToUpper(regexp.MustCompile(`[^a-zA-Z0-9]+`).ReplaceAllString(name, "_"))
	clean = strings.Trim(clean, "_")
	if len(clean) > 30 {
		clean = clean[:30]
	}
	if clean == "" {
		clean = "SRV_" + uuid.New().String()[:8]
	}
	return clean
}

// NormalizeDurationMinutes ensures duration in minutes is positive, syncing hours
func NormalizeDurationMinutes(estMinutes, estHours int) (minutes int, hours int) {
	if estMinutes <= 0 {
		if estHours > 0 {
			estMinutes = estHours * 60
		} else {
			estMinutes = 1440
		}
	}
	hours = estMinutes / 60
	return estMinutes, hours
}

func (h *ServiceHandler) CreateService(w http.ResponseWriter, r *http.Request) {
	var req CreateServiceRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Name) == "" || req.BasePrice < 0 {
		utils.RespondError(w, http.StatusBadRequest, "Nama layanan dan harga dasar wajib diisi.")
		return
	}

	req.Name = strings.TrimSpace(req.Name)
	if req.Unit == "" {
		req.Unit = "kg"
	}
	if req.Category == "" {
		req.Category = "kiloan"
	}
	if req.PricingModel == "" {
		req.PricingModel = "per_unit"
	}

	// Otomatis buat code unik dari nama layanan jika tidak diisi
	if strings.TrimSpace(req.Code) == "" {
		req.Code = GenerateServiceCode(req.Name)
	}

	// Normalisasi estimasi durasi dalam menit (default 1440 menit = 24 jam)
	req.EstDurationMinutes, req.EstDurationHours = NormalizeDurationMinutes(req.EstDurationMinutes, req.EstDurationHours)

	id := "srv_" + uuid.New().String()
	_, err := h.DB.Pool.Exec(r.Context(), `
		INSERT INTO services (id, code, name, category, unit, base_price, est_duration_hours, est_duration_minutes, requires_ironing, pricing_model, description, sort_order)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
	`, id, req.Code, req.Name, req.Category, req.Unit, req.BasePrice, req.EstDurationHours, req.EstDurationMinutes, req.RequiresIroning, req.PricingModel, req.Description, req.SortOrder)

	if err != nil {
		// Jika terjadi duplikasi code, beri akhiran unik dan coba kembali
		uniqueCode := fmt.Sprintf("%s_%s", req.Code, uuid.New().String()[:4])
		_, retryErr := h.DB.Pool.Exec(r.Context(), `
			INSERT INTO services (id, code, name, category, unit, base_price, est_duration_hours, est_duration_minutes, requires_ironing, pricing_model, description, sort_order)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
		`, id, uniqueCode, req.Name, req.Category, req.Unit, req.BasePrice, req.EstDurationHours, req.EstDurationMinutes, req.RequiresIroning, req.PricingModel, req.Description, req.SortOrder)
		if retryErr != nil {
			utils.RespondError(w, http.StatusInternalServerError, "Gagal membuat layanan baru.")
			return
		}
		req.Code = uniqueCode
	}

	utils.RespondJSON(w, http.StatusCreated, utils.JSONResponse{"id": id, "name": req.Name, "code": req.Code})
}

func (h *ServiceHandler) UpdateService(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	var req models.Service
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		utils.RespondError(w, http.StatusBadRequest, "Format data tidak valid.")
		return
	}

	// Sinkronisasi durasi jam dan menit
	if req.EstDurationMinutes <= 0 && req.EstDurationHours > 0 {
		req.EstDurationMinutes = req.EstDurationHours * 60
	} else if req.EstDurationMinutes > 0 && req.EstDurationHours <= 0 {
		req.EstDurationHours = req.EstDurationMinutes / 60
	}

	// Otomatis sesuaikan code dari nama jika code kosong
	if strings.TrimSpace(req.Code) == "" && strings.TrimSpace(req.Name) != "" {
		req.Code = GenerateServiceCode(req.Name)
	}

	res, err := h.DB.Pool.Exec(r.Context(), `
		UPDATE services
		SET name = COALESCE(NULLIF($1, ''), name),
		    code = COALESCE(NULLIF($2, ''), code),
		    base_price = CASE WHEN $3 >= 0 THEN $3 ELSE base_price END,
		    category = COALESCE(NULLIF($4, ''), category),
		    unit = COALESCE(NULLIF($5, ''), unit),
		    est_duration_hours = CASE WHEN $6 > 0 THEN $6 ELSE est_duration_hours END,
		    est_duration_minutes = CASE WHEN $7 > 0 THEN $7 ELSE est_duration_minutes END,
		    requires_ironing = $8,
		    pricing_model = COALESCE(NULLIF($9, ''), pricing_model),
		    description = COALESCE($10, description),
		    is_active = $11,
		    sort_order = CASE WHEN $12 > 0 THEN $12 ELSE sort_order END,
		    updated_at = NOW()
		WHERE id = $13
	`, req.Name, req.Code, req.BasePrice, req.Category, req.Unit, req.EstDurationHours, req.EstDurationMinutes, req.RequiresIroning, req.PricingModel, req.Description, req.IsActive, req.SortOrder, id)

	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memperbarui layanan.")
		return
	}

	// Jika layanan belum pernah ada di database (misal data dari localStorage / pre-seeded), lakukan upsert
	if res.RowsAffected() == 0 && strings.TrimSpace(req.Name) != "" {
		if req.Code == "" {
			req.Code = GenerateServiceCode(req.Name)
		}
		if req.EstDurationMinutes <= 0 {
			req.EstDurationMinutes = 1440
		}
		req.EstDurationHours = req.EstDurationMinutes / 60

		_, _ = h.DB.Pool.Exec(r.Context(), `
			INSERT INTO services (id, code, name, category, unit, base_price, est_duration_hours, est_duration_minutes, requires_ironing, pricing_model, description, is_active, sort_order)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
			ON CONFLICT (id) DO UPDATE SET
				name = EXCLUDED.name,
				code = EXCLUDED.code,
				category = EXCLUDED.category,
				unit = EXCLUDED.unit,
				base_price = EXCLUDED.base_price,
				est_duration_hours = EXCLUDED.est_duration_hours,
				est_duration_minutes = EXCLUDED.est_duration_minutes,
				pricing_model = EXCLUDED.pricing_model,
				description = EXCLUDED.description,
				is_active = EXCLUDED.is_active,
				updated_at = NOW()
		`, id, req.Code, req.Name, req.Category, req.Unit, req.BasePrice, req.EstDurationHours, req.EstDurationMinutes, req.RequiresIroning, req.PricingModel, req.Description, req.IsActive, req.SortOrder)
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
