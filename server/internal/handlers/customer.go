package handlers

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"

	"github.com/Adhannnn/washly-laundry/server/internal/database"
	"github.com/Adhannnn/washly-laundry/server/internal/models"
	"github.com/Adhannnn/washly-laundry/server/internal/utils"
	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type CustomerHandler struct {
	DB *database.DB
}

func NewCustomerHandler(db *database.DB) *CustomerHandler {
	return &CustomerHandler{DB: db}
}

func (h *CustomerHandler) GetCustomers(w http.ResponseWriter, r *http.Request) {
	pageStr := r.URL.Query().Get("page")
	limitStr := r.URL.Query().Get("limit")
	searchQuery := strings.TrimSpace(r.URL.Query().Get("q"))

	isPaginated := pageStr != "" || limitStr != ""
	page := 1
	limit := 100
	if isPaginated {
		limit = 25
		if p, err := strconv.Atoi(pageStr); err == nil && p > 0 {
			page = p
		}
		if l, err := strconv.Atoi(limitStr); err == nil && l > 0 {
			if l > 100 {
				limit = 100
			} else {
				limit = l
			}
		}
	}
	offset := (page - 1) * limit

	var rows pgx.Rows
	var err error
	var totalItems int

	if searchQuery != "" {
		param := "%" + searchQuery + "%"
		cleanDigits := utils.CleanPhoneDigits(searchQuery)
		cleanParam := "%" + cleanDigits + "%"

		if isPaginated {
			countQuery := `
				SELECT COUNT(*) FROM customers
				WHERE deleted_at IS NULL AND (name ILIKE $1 OR phone ILIKE $1 OR ($2 != '%%' AND phone ILIKE $2))
			`
			_ = h.DB.Pool.QueryRow(r.Context(), countQuery, param, cleanParam).Scan(&totalItems)

			query := `
				SELECT id, name, COALESCE(phone, ''), address, notes, total_orders, total_spent, created_at, updated_at
				FROM customers
				WHERE deleted_at IS NULL AND (name ILIKE $1 OR phone ILIKE $1 OR ($2 != '%%' AND phone ILIKE $2))
				ORDER BY total_orders DESC, name ASC
				LIMIT $3 OFFSET $4
			`
			rows, err = h.DB.Pool.Query(r.Context(), query, param, cleanParam, limit, offset)
		} else {
			rows, err = h.DB.Pool.Query(r.Context(), `
				SELECT id, name, COALESCE(phone, ''), address, notes, total_orders, total_spent, created_at, updated_at
				FROM customers
				WHERE deleted_at IS NULL AND (name ILIKE $1 OR phone ILIKE $1 OR ($2 != '%%' AND phone ILIKE $2))
				ORDER BY total_orders DESC, name ASC
				LIMIT 50
			`, param, cleanParam)
		}
	} else {
		if isPaginated {
			countQuery := `SELECT COUNT(*) FROM customers WHERE deleted_at IS NULL`
			_ = h.DB.Pool.QueryRow(r.Context(), countQuery).Scan(&totalItems)

			query := `
				SELECT id, name, COALESCE(phone, ''), address, notes, total_orders, total_spent, created_at, updated_at
				FROM customers
				WHERE deleted_at IS NULL
				ORDER BY total_orders DESC, created_at DESC
				LIMIT $1 OFFSET $2
			`
			rows, err = h.DB.Pool.Query(r.Context(), query, limit, offset)
		} else {
			rows, err = h.DB.Pool.Query(r.Context(), `
				SELECT id, name, COALESCE(phone, ''), address, notes, total_orders, total_spent, created_at, updated_at
				FROM customers
				WHERE deleted_at IS NULL
				ORDER BY total_orders DESC, created_at DESC
				LIMIT 100
			`)
		}
	}

	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memuat data pelanggan.")
		return
	}
	defer rows.Close()

	customers := make([]models.Customer, 0)
	for rows.Next() {
		var c models.Customer
		var addr, notes *string
		if err := rows.Scan(&c.ID, &c.Name, &c.Phone, &addr, &notes, &c.TotalOrders, &c.TotalSpent, &c.CreatedAt, &c.UpdatedAt); err == nil {
			if addr != nil {
				c.Address = *addr
			}
			if notes != nil {
				c.Notes = *notes
			}
			customers = append(customers, c)
		}
	}

	if isPaginated {
		totalPages := 1
		if limit > 0 {
			totalPages = (totalItems + limit - 1) / limit
			if totalPages < 1 {
				totalPages = 1
			}
		}
		utils.RespondJSON(w, http.StatusOK, map[string]interface{}{
			"customers": customers,
			"pagination": map[string]interface{}{
				"page":        page,
				"limit":       limit,
				"total_items": totalItems,
				"total_pages": totalPages,
			},
		})
	} else {
		utils.RespondJSON(w, http.StatusOK, customers)
	}
}

type CreateCustomerRequest struct {
	Name    string `json:"name"`
	Phone   string `json:"phone"`
	Address string `json:"address"`
	Notes   string `json:"notes"`
}

func (h *CustomerHandler) CreateCustomer(w http.ResponseWriter, r *http.Request) {
	var req CreateCustomerRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Name) == "" {
		utils.RespondError(w, http.StatusBadRequest, "Nama pelanggan wajib diisi.")
		return
	}

	cleanPhone := utils.CleanPhoneDigits(req.Phone)
	if req.Phone != "" && len(cleanPhone) < 6 {
		utils.RespondError(w, http.StatusBadRequest, "Nomor telepon minimal 6 digit.")
		return
	}

	id := uuid.New().String()
	var err error
	if cleanPhone != "" {
		_, err = h.DB.Pool.Exec(r.Context(), `
			INSERT INTO customers (id, name, phone, address, notes)
			VALUES ($1, $2, $3, $4, $5)
			ON CONFLICT (phone) DO UPDATE 
			SET name = EXCLUDED.name, address = COALESCE(EXCLUDED.address, customers.address), deleted_at = NULL, updated_at = NOW()
		`, id, req.Name, cleanPhone, req.Address, req.Notes)
	} else {
		_, err = h.DB.Pool.Exec(r.Context(), `
			INSERT INTO customers (id, name, address, notes)
			VALUES ($1, $2, $3, $4)
		`, id, req.Name, req.Address, req.Notes)
	}

	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal menyimpan data pelanggan.")
		return
	}

	utils.RespondJSON(w, http.StatusCreated, utils.JSONResponse{
		"id":      id,
		"name":    req.Name,
		"phone":   cleanPhone,
		"address": req.Address,
		"notes":   req.Notes,
	})
}

func (h *CustomerHandler) GetCustomer(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")

	var c models.Customer
	var addr, notes *string
	err := h.DB.Pool.QueryRow(r.Context(), `
		SELECT id, name, COALESCE(phone, ''), address, notes, total_orders, total_spent, created_at, updated_at
		FROM customers WHERE id = $1 AND deleted_at IS NULL
	`, id).Scan(&c.ID, &c.Name, &c.Phone, &addr, &notes, &c.TotalOrders, &c.TotalSpent, &c.CreatedAt, &c.UpdatedAt)

	if err != nil {
		utils.RespondError(w, http.StatusNotFound, "Pelanggan tidak ditemukan.")
		return
	}
	if addr != nil {
		c.Address = *addr
	}
	if notes != nil {
		c.Notes = *notes
	}

	// Fetch order history for this customer
	orderRows, err := h.DB.Pool.Query(r.Context(), `
		SELECT id, invoice_no, total_amount, production_status, payment_status, created_at
		FROM orders WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 20
	`, id)
	orders := make([]utils.JSONResponse, 0)
	if err == nil {
		defer orderRows.Close()
		for orderRows.Next() {
			var oID, invNo, status, payStatus string
			var total float64
			var createdAt string
			if err := orderRows.Scan(&oID, &invNo, &total, &status, &payStatus, &createdAt); err == nil {
				orders = append(orders, utils.JSONResponse{
					"id":             oID,
					"invoice_no":     invNo,
					"total_amount":   total,
					"status":         status,
					"payment_status": payStatus,
					"created_at":     createdAt,
				})
			}
		}
	}

	utils.RespondJSON(w, http.StatusOK, utils.JSONResponse{
		"customer": c,
		"orders":   orders,
	})
}

func (h *CustomerHandler) UpdateCustomer(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	var req CreateCustomerRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		utils.RespondError(w, http.StatusBadRequest, "Format data tidak valid.")
		return
	}

	cleanPhone := utils.CleanPhoneDigits(req.Phone)

	_, err := h.DB.Pool.Exec(r.Context(), `
		UPDATE customers 
		SET name = COALESCE(NULLIF($1, ''), name),
		    phone = COALESCE(NULLIF($2, ''), phone),
		    address = COALESCE($3, address),
		    notes = COALESCE($4, notes),
		    updated_at = NOW()
		WHERE id = $5 AND deleted_at IS NULL
	`, req.Name, cleanPhone, req.Address, req.Notes, id)

	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memperbarui data pelanggan.")
		return
	}

	utils.RespondJSON(w, http.StatusOK, utils.JSONResponse{"message": "Data pelanggan berhasil diperbarui."})
}

func (h *CustomerHandler) DeleteCustomer(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	result, err := h.DB.Pool.Exec(r.Context(), `
		UPDATE customers 
		SET deleted_at = NOW(), updated_at = NOW() 
		WHERE id = $1 AND deleted_at IS NULL
	`, id)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal menghapus data pelanggan.")
		return
	}
	if result.RowsAffected() == 0 {
		utils.RespondError(w, http.StatusNotFound, "Data pelanggan tidak ditemukan atau sudah dihapus.")
		return
	}

	utils.RespondJSON(w, http.StatusOK, utils.JSONResponse{"message": "Data pelanggan berhasil dihapus."})
}
