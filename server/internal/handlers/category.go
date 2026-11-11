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

type CategoryHandler struct {
	DB *database.DB
}

func NewCategoryHandler(db *database.DB) *CategoryHandler {
	return &CategoryHandler{DB: db}
}

var nonAlphaNumRegex = regexp.MustCompile(`[^a-z0-9_]+`)

func slugifyCategory(name string) string {
	clean := strings.ToLower(strings.TrimSpace(name))
	clean = strings.ReplaceAll(clean, " ", "_")
	clean = strings.ReplaceAll(clean, "-", "_")
	clean = nonAlphaNumRegex.ReplaceAllString(clean, "")
	clean = strings.Trim(clean, "_")
	if clean == "" {
		return "cat_" + uuid.New().String()[:6]
	}
	return clean
}

type CategoryRequest struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Icon        string `json:"icon"`
	Description string `json:"description"`
	SortOrder   int    `json:"sort_order"`
	IsActive    *bool  `json:"is_active"`
}

// ==========================================
// Product Categories (Retail & Inventory)
// ==========================================

func (h *CategoryHandler) GetProductCategories(w http.ResponseWriter, r *http.Request) {
	rows, err := h.DB.Pool.Query(r.Context(), `
		SELECT id, name, icon, COALESCE(description, ''), sort_order, is_active, created_at, updated_at
		FROM product_categories
		ORDER BY sort_order ASC, name ASC
	`)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memuat kategori produk: "+err.Error())
		return
	}
	defer rows.Close()

	categories := make([]models.ProductCategory, 0)
	for rows.Next() {
		var c models.ProductCategory
		if err := rows.Scan(&c.ID, &c.Name, &c.Icon, &c.Description, &c.SortOrder, &c.IsActive, &c.CreatedAt, &c.UpdatedAt); err == nil {
			categories = append(categories, c)
		}
	}

	utils.RespondJSON(w, http.StatusOK, categories)
}

func (h *CategoryHandler) CreateProductCategory(w http.ResponseWriter, r *http.Request) {
	var req CategoryRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		utils.RespondError(w, http.StatusBadRequest, "Payload request tidak valid.")
		return
	}

	req.Name = strings.TrimSpace(req.Name)
	if req.Name == "" {
		utils.RespondError(w, http.StatusBadRequest, "Nama kategori wajib diisi.")
		return
	}

	categoryID := strings.TrimSpace(req.ID)
	if categoryID == "" {
		categoryID = slugifyCategory(req.Name)
	} else {
		categoryID = slugifyCategory(categoryID)
	}

	icon := strings.TrimSpace(req.Icon)
	if icon == "" {
		icon = "📦"
	}

	var exists bool
	_ = h.DB.Pool.QueryRow(r.Context(), "SELECT EXISTS(SELECT 1 FROM product_categories WHERE id = $1)", categoryID).Scan(&exists)
	if exists {
		utils.RespondError(w, http.StatusConflict, fmt.Sprintf("ID kategori '%s' sudah terdaftar.", categoryID))
		return
	}

	var cat models.ProductCategory
	err := h.DB.Pool.QueryRow(r.Context(), `
		INSERT INTO product_categories (id, name, icon, description, sort_order, is_active, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, TRUE, NOW(), NOW())
		RETURNING id, name, icon, COALESCE(description, ''), sort_order, is_active, created_at, updated_at
	`, categoryID, req.Name, icon, req.Description, req.SortOrder).Scan(
		&cat.ID, &cat.Name, &cat.Icon, &cat.Description, &cat.SortOrder, &cat.IsActive, &cat.CreatedAt, &cat.UpdatedAt,
	)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal menyimpan kategori produk: "+err.Error())
		return
	}

	utils.RespondJSON(w, http.StatusCreated, cat)
}

func (h *CategoryHandler) UpdateProductCategory(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if id == "" {
		utils.RespondError(w, http.StatusBadRequest, "ID kategori tidak boleh kosong.")
		return
	}

	var req CategoryRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		utils.RespondError(w, http.StatusBadRequest, "Payload request tidak valid.")
		return
	}

	req.Name = strings.TrimSpace(req.Name)
	if req.Name == "" {
		utils.RespondError(w, http.StatusBadRequest, "Nama kategori wajib diisi.")
		return
	}

	icon := strings.TrimSpace(req.Icon)
	if icon == "" {
		icon = "📦"
	}

	isActive := true
	if req.IsActive != nil {
		isActive = *req.IsActive
	}

	var cat models.ProductCategory
	err := h.DB.Pool.QueryRow(r.Context(), `
		UPDATE product_categories
		SET name = $1, icon = $2, description = $3, sort_order = $4, is_active = $5, updated_at = NOW()
		WHERE id = $6
		RETURNING id, name, icon, COALESCE(description, ''), sort_order, is_active, created_at, updated_at
	`, req.Name, icon, req.Description, req.SortOrder, isActive, id).Scan(
		&cat.ID, &cat.Name, &cat.Icon, &cat.Description, &cat.SortOrder, &cat.IsActive, &cat.CreatedAt, &cat.UpdatedAt,
	)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memperbarui kategori produk: "+err.Error())
		return
	}

	utils.RespondJSON(w, http.StatusOK, cat)
}

func (h *CategoryHandler) DeleteProductCategory(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if id == "" {
		utils.RespondError(w, http.StatusBadRequest, "ID kategori tidak boleh kosong.")
		return
	}

	// Cek apakah ada produk yang masih menggunakan kategori ini
	var usageCount int
	err := h.DB.Pool.QueryRow(r.Context(), "SELECT COUNT(*) FROM products WHERE category = $1", id).Scan(&usageCount)
	if err == nil && usageCount > 0 {
		utils.RespondError(w, http.StatusBadRequest, fmt.Sprintf("Kategori '%s' masih digunakan oleh %d produk inventaris/retail. Pindahkan produk ke kategori lain sebelum menghapus.", id, usageCount))
		return
	}

	res, err := h.DB.Pool.Exec(r.Context(), "DELETE FROM product_categories WHERE id = $1", id)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal menghapus kategori produk: "+err.Error())
		return
	}
	if res.RowsAffected() == 0 {
		utils.RespondError(w, http.StatusNotFound, "Kategori produk tidak ditemukan.")
		return
	}

	utils.RespondJSON(w, http.StatusOK, map[string]interface{}{
		"success": true,
		"message": "Kategori produk berhasil dihapus.",
	})
}

// ==========================================
// Service Categories (Laundry Services)
// ==========================================

func (h *CategoryHandler) GetServiceCategories(w http.ResponseWriter, r *http.Request) {
	rows, err := h.DB.Pool.Query(r.Context(), `
		SELECT id, name, icon, COALESCE(description, ''), sort_order, is_active, created_at, updated_at
		FROM service_categories
		ORDER BY sort_order ASC, name ASC
	`)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memuat kategori layanan: "+err.Error())
		return
	}
	defer rows.Close()

	categories := make([]models.ServiceCategory, 0)
	for rows.Next() {
		var c models.ServiceCategory
		if err := rows.Scan(&c.ID, &c.Name, &c.Icon, &c.Description, &c.SortOrder, &c.IsActive, &c.CreatedAt, &c.UpdatedAt); err == nil {
			categories = append(categories, c)
		}
	}

	utils.RespondJSON(w, http.StatusOK, categories)
}

func (h *CategoryHandler) CreateServiceCategory(w http.ResponseWriter, r *http.Request) {
	var req CategoryRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		utils.RespondError(w, http.StatusBadRequest, "Payload request tidak valid.")
		return
	}

	req.Name = strings.TrimSpace(req.Name)
	if req.Name == "" {
		utils.RespondError(w, http.StatusBadRequest, "Nama kategori wajib diisi.")
		return
	}

	categoryID := strings.TrimSpace(req.ID)
	if categoryID == "" {
		categoryID = slugifyCategory(req.Name)
	} else {
		categoryID = slugifyCategory(categoryID)
	}

	icon := strings.TrimSpace(req.Icon)
	if icon == "" {
		icon = "✨"
	}

	var exists bool
	_ = h.DB.Pool.QueryRow(r.Context(), "SELECT EXISTS(SELECT 1 FROM service_categories WHERE id = $1)", categoryID).Scan(&exists)
	if exists {
		utils.RespondError(w, http.StatusConflict, fmt.Sprintf("ID kategori '%s' sudah terdaftar.", categoryID))
		return
	}

	var cat models.ServiceCategory
	err := h.DB.Pool.QueryRow(r.Context(), `
		INSERT INTO service_categories (id, name, icon, description, sort_order, is_active, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, TRUE, NOW(), NOW())
		RETURNING id, name, icon, COALESCE(description, ''), sort_order, is_active, created_at, updated_at
	`, categoryID, req.Name, icon, req.Description, req.SortOrder).Scan(
		&cat.ID, &cat.Name, &cat.Icon, &cat.Description, &cat.SortOrder, &cat.IsActive, &cat.CreatedAt, &cat.UpdatedAt,
	)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal menyimpan kategori layanan: "+err.Error())
		return
	}

	utils.RespondJSON(w, http.StatusCreated, cat)
}

func (h *CategoryHandler) UpdateServiceCategory(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if id == "" {
		utils.RespondError(w, http.StatusBadRequest, "ID kategori tidak boleh kosong.")
		return
	}

	var req CategoryRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		utils.RespondError(w, http.StatusBadRequest, "Payload request tidak valid.")
		return
	}

	req.Name = strings.TrimSpace(req.Name)
	if req.Name == "" {
		utils.RespondError(w, http.StatusBadRequest, "Nama kategori wajib diisi.")
		return
	}

	icon := strings.TrimSpace(req.Icon)
	if icon == "" {
		icon = "✨"
	}

	isActive := true
	if req.IsActive != nil {
		isActive = *req.IsActive
	}

	var cat models.ServiceCategory
	err := h.DB.Pool.QueryRow(r.Context(), `
		UPDATE service_categories
		SET name = $1, icon = $2, description = $3, sort_order = $4, is_active = $5, updated_at = NOW()
		WHERE id = $6
		RETURNING id, name, icon, COALESCE(description, ''), sort_order, is_active, created_at, updated_at
	`, req.Name, icon, req.Description, req.SortOrder, isActive, id).Scan(
		&cat.ID, &cat.Name, &cat.Icon, &cat.Description, &cat.SortOrder, &cat.IsActive, &cat.CreatedAt, &cat.UpdatedAt,
	)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memperbarui kategori layanan: "+err.Error())
		return
	}

	utils.RespondJSON(w, http.StatusOK, cat)
}

func (h *CategoryHandler) DeleteServiceCategory(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if id == "" {
		utils.RespondError(w, http.StatusBadRequest, "ID kategori tidak boleh kosong.")
		return
	}

	// Cek apakah ada layanan yang masih menggunakan kategori ini
	var usageCount int
	err := h.DB.Pool.QueryRow(r.Context(), "SELECT COUNT(*) FROM services WHERE category = $1 AND deleted_at IS NULL", id).Scan(&usageCount)
	if err == nil && usageCount > 0 {
		utils.RespondError(w, http.StatusBadRequest, fmt.Sprintf("Kategori '%s' masih digunakan oleh %d layanan laundry. Pindahkan layanan ke kategori lain sebelum menghapus.", id, usageCount))
		return
	}

	res, err := h.DB.Pool.Exec(r.Context(), "DELETE FROM service_categories WHERE id = $1", id)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal menghapus kategori layanan: "+err.Error())
		return
	}
	if res.RowsAffected() == 0 {
		utils.RespondError(w, http.StatusNotFound, "Kategori layanan tidak ditemukan.")
		return
	}

	utils.RespondJSON(w, http.StatusOK, map[string]interface{}{
		"success": true,
		"message": "Kategori layanan berhasil dihapus.",
	})
}
