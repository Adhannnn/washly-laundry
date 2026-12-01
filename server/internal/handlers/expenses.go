package handlers

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/Adhannnn/washly-laundry/server/internal/database"
	"github.com/Adhannnn/washly-laundry/server/internal/middleware"
	"github.com/Adhannnn/washly-laundry/server/internal/models"
	"github.com/Adhannnn/washly-laundry/server/internal/utils"
	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type ExpenseHandler struct {
	DB *database.DB
}

func NewExpenseHandler(db *database.DB) *ExpenseHandler {
	return &ExpenseHandler{DB: db}
}

// GetExpenseCategoryName maps category ID to user-friendly Indonesian label
func GetExpenseCategoryName(category string) string {
	switch category {
	case "detergent_chemical":
		return "Beli Deterjen / Sabun"
	case "gas":
		return "Beli Gas (LPG)"
	case "electricity":
		return "Token Listrik"
	case "water":
		return "Air PDAM / Galon"
	case "salary":
		return "Gaji Karyawan / Uang Makan"
	case "maintenance":
		return "Servis Mesin / Perawatan"
	case "packaging":
		return "Plastik & Kresek / Hanger"
	case "retail_stock":
		return "Belanja / Restock Stok Retail"
	case "drop_off_withdrawal", "Penarikan Drop-Off Karyawan":
		return "Penarikan Drop-Off Karyawan"
	case "other":
		return "Lain-lain"
	default:
		return "Lain-lain"
	}
}

// ResolveExpenseCategoryDisplay returns user-friendly label for display, preserving custom categories
func ResolveExpenseCategoryDisplay(category string) string {
	if category == "" || category == "other" || category == "unknown_category" || category == "[object Object]" {
		return "Lain-lain"
	}
	mapped := GetExpenseCategoryName(category)
	if mapped != "Lain-lain" {
		return mapped
	}
	trimmed := strings.TrimSpace(category)
	if trimmed != "" {
		return trimmed
	}
	return "Lain-lain"
}

// GetExpenses returns list of daily operational expenses with optional filters and pagination
func (h *ExpenseHandler) GetExpenses(w http.ResponseWriter, r *http.Request) {
	pageStr := r.URL.Query().Get("page")
	limitStr := r.URL.Query().Get("limit")
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	category := strings.TrimSpace(r.URL.Query().Get("category"))
	startDate := strings.TrimSpace(r.URL.Query().Get("start_date"))
	if startDate == "" {
		startDate = strings.TrimSpace(r.URL.Query().Get("startDate"))
	}
	endDate := strings.TrimSpace(r.URL.Query().Get("end_date"))
	if endDate == "" {
		endDate = strings.TrimSpace(r.URL.Query().Get("endDate"))
	}

	isPaginated := pageStr != "" || limitStr != ""
	page := 1
	limit := 2000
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

	whereSQL := ""
	var args []interface{}
	argIdx := 1

	if category != "" && category != "all" {
		whereSQL += fmt.Sprintf(" AND category = $%d", argIdx)
		args = append(args, category)
		argIdx++
	}

	if startDate != "" {
		whereSQL += fmt.Sprintf(" AND date >= $%d::date", argIdx)
		args = append(args, startDate)
		argIdx++
	}

	if endDate != "" {
		whereSQL += fmt.Sprintf(" AND date <= $%d::date", argIdx)
		args = append(args, endDate)
		argIdx++
	}

	if q != "" {
		whereSQL += fmt.Sprintf(" AND (notes ILIKE $%d OR recorded_by ILIKE $%d)", argIdx, argIdx)
		args = append(args, "%"+q+"%")
		argIdx++
	}

	var totalItems int
	if isPaginated {
		countQuery := "SELECT COUNT(*) FROM expenses WHERE 1=1" + whereSQL
		_ = h.DB.Pool.QueryRow(r.Context(), countQuery, args...).Scan(&totalItems)
	}

	query := `
		SELECT id, TO_CHAR(date, 'YYYY-MM-DD') AS date_str, category, amount, notes, recorded_by, created_at, updated_at
		FROM expenses
		WHERE 1=1` + whereSQL + ` ORDER BY date DESC, created_at DESC`

	if isPaginated {
		query += fmt.Sprintf(" LIMIT $%d OFFSET $%d", argIdx, argIdx+1)
		args = append(args, limit, offset)
	} else {
		query += " LIMIT 2000"
	}

	rows, err := h.DB.Pool.Query(r.Context(), query, args...)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memuat daftar pengeluaran.")
		return
	}
	defer rows.Close()

	expenses := make([]models.DailyExpense, 0)
	for rows.Next() {
		var exp models.DailyExpense
		var notes, recordedBy *string
		if err := rows.Scan(
			&exp.ID,
			&exp.Date,
			&exp.Category,
			&exp.Amount,
			&notes,
			&recordedBy,
			&exp.CreatedAt,
			&exp.UpdatedAt,
		); err == nil {
			if notes != nil {
				exp.Notes = *notes
			}
			if recordedBy != nil {
				exp.RecordedBy = *recordedBy
			}
			exp.CategoryName = ResolveExpenseCategoryDisplay(exp.Category)
			expenses = append(expenses, exp)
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
			"expenses": expenses,
			"pagination": map[string]interface{}{
				"page":        page,
				"limit":       limit,
				"total_items": totalItems,
				"total_pages": totalPages,
			},
		})
	} else {
		utils.RespondJSON(w, http.StatusOK, expenses)
	}
}

type ExpensePayload struct {
	Date            string  `json:"date"`
	Category        string  `json:"category"`
	Amount          float64 `json:"amount"`
	Notes           string  `json:"notes"`
	RecordedBy      string  `json:"recorded_by"`
	RecordedByCamel string  `json:"recordedBy"`
}

// CreateExpense records a new operational expense
func (h *ExpenseHandler) CreateExpense(w http.ResponseWriter, r *http.Request) {
	var req ExpensePayload
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		utils.RespondError(w, http.StatusBadRequest, "Format payload pengeluaran tidak valid.")
		return
	}

	if req.Category == "" {
		utils.RespondError(w, http.StatusBadRequest, "Kategori pengeluaran wajib dipilih.")
		return
	}

	if req.Amount <= 0 {
		utils.RespondError(w, http.StatusBadRequest, "Nominal pengeluaran harus lebih besar dari Rp 0.")
		return
	}

	dateStr := strings.TrimSpace(req.Date)
	if dateStr == "" {
		dateStr = time.Now().In(wibLocation).Format("2006-01-02")
	}

	recordedBy := strings.TrimSpace(req.RecordedBy)
	if recordedBy == "" {
		recordedBy = strings.TrimSpace(req.RecordedByCamel)
	}
	if recordedBy == "" {
		claims := middleware.GetUserFromContext(r.Context())
		if claims != nil && claims.Name != "" {
			recordedBy = claims.Name
		} else if claims != nil && claims.Username != "" {
			recordedBy = claims.Username
		} else {
			recordedBy = "Kasir"
		}
	}

	expenseID := "exp-" + uuid.New().String()[:8]

	var exp models.DailyExpense
	var notes, rec *string
	err := h.DB.Pool.QueryRow(r.Context(), `
		INSERT INTO expenses (id, date, category, amount, notes, recorded_by, created_at, updated_at)
		VALUES ($1, $2::date, $3, $4, $5, $6, NOW(), NOW())
		RETURNING id, TO_CHAR(date, 'YYYY-MM-DD'), category, amount, notes, recorded_by, created_at, updated_at
	`, expenseID, dateStr, req.Category, req.Amount, req.Notes, recordedBy).Scan(
		&exp.ID,
		&exp.Date,
		&exp.Category,
		&exp.Amount,
		&notes,
		&rec,
		&exp.CreatedAt,
		&exp.UpdatedAt,
	)

	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal menyimpan catatan pengeluaran ke database.")
		return
	}

	if notes != nil {
		exp.Notes = *notes
	}
	if rec != nil {
		exp.RecordedBy = *rec
	}
	exp.CategoryName = ResolveExpenseCategoryDisplay(exp.Category)

	utils.RespondJSON(w, http.StatusCreated, exp)
}

// UpdateExpense updates an existing operational expense
func (h *ExpenseHandler) UpdateExpense(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if id == "" {
		utils.RespondError(w, http.StatusBadRequest, "ID pengeluaran tidak valid.")
		return
	}

	var req ExpensePayload
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		utils.RespondError(w, http.StatusBadRequest, "Format payload tidak valid.")
		return
	}

	if req.Amount < 0 {
		utils.RespondError(w, http.StatusBadRequest, "Nominal pengeluaran tidak boleh negatif.")
		return
	}

	recordedBy := strings.TrimSpace(req.RecordedBy)
	if recordedBy == "" {
		recordedBy = strings.TrimSpace(req.RecordedByCamel)
	}

	var exp models.DailyExpense
	var notes, rec *string
	err := h.DB.Pool.QueryRow(r.Context(), `
		UPDATE expenses SET
			date = COALESCE(NULLIF($1, '')::date, date),
			category = COALESCE(NULLIF($2, ''), category),
			amount = CASE WHEN $3 > 0 THEN $3 ELSE amount END,
			notes = COALESCE($4, notes),
			recorded_by = COALESCE(NULLIF($5, ''), recorded_by),
			updated_at = NOW()
		WHERE id = $6
		RETURNING id, TO_CHAR(date, 'YYYY-MM-DD'), category, amount, notes, recorded_by, created_at, updated_at
	`, req.Date, req.Category, req.Amount, req.Notes, recordedBy, id).Scan(
		&exp.ID,
		&exp.Date,
		&exp.Category,
		&exp.Amount,
		&notes,
		&rec,
		&exp.CreatedAt,
		&exp.UpdatedAt,
	)

	if err != nil {
		if err == pgx.ErrNoRows {
			utils.RespondError(w, http.StatusNotFound, "Data pengeluaran tidak ditemukan.")
			return
		}
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memperbarui catatan pengeluaran.")
		return
	}

	if notes != nil {
		exp.Notes = *notes
	}
	if rec != nil {
		exp.RecordedBy = *rec
	}
	exp.CategoryName = ResolveExpenseCategoryDisplay(exp.Category)

	utils.RespondJSON(w, http.StatusOK, exp)
}

// DeleteExpense deletes an expense record (Restricted to Owner)
func (h *ExpenseHandler) DeleteExpense(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if id == "" {
		utils.RespondError(w, http.StatusBadRequest, "ID pengeluaran tidak valid.")
		return
	}

	res, err := h.DB.Pool.Exec(r.Context(), "DELETE FROM expenses WHERE id = $1", id)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal menghapus pengeluaran.")
		return
	}

	if res.RowsAffected() == 0 {
		utils.RespondError(w, http.StatusNotFound, "Catatan pengeluaran tidak ditemukan.")
		return
	}

	utils.RespondJSON(w, http.StatusOK, map[string]interface{}{
		"success": true,
		"message": "Catatan pengeluaran berhasil dihapus.",
		"id":      id,
	})
}
