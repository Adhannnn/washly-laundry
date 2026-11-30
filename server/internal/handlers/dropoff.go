package handlers

import (
	"encoding/json"
	"fmt"
	"net/http"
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

type DropOffHandler struct {
	DB *database.DB
}

func NewDropOffHandler(db *database.DB) *DropOffHandler {
	return &DropOffHandler{DB: db}
}

type createWithdrawalPayload struct {
	Amount             float64  `json:"amount"`
	RecipientName      string   `json:"recipientName"`
	RecipientNameSnake string   `json:"recipient_name"`
	Date               string   `json:"date"`
	Notes              string   `json:"notes"`
	StartDate          string   `json:"startDate"`
	StartDateSnake     string   `json:"start_date"`
	EndDate            string   `json:"endDate"`
	EndDateSnake       string   `json:"end_date"`
	PeriodText         string   `json:"periodText"`
	PeriodTextSnake    string   `json:"period_text"`
	TotalDropOff       float64  `json:"totalDropOff"`
	TotalDropOffSnake  float64  `json:"total_dropoff"`
	OrderCount         int      `json:"orderCount"`
	OrderCountSnake    int      `json:"order_count"`
	OrderIDs           []string `json:"orderIds"`
	OrderIDsSnake      []string `json:"order_ids"`
}

func (p *createWithdrawalPayload) resolveRecipientName() string {
	name := strings.TrimSpace(p.RecipientName)
	if name == "" {
		name = strings.TrimSpace(p.RecipientNameSnake)
	}
	return name
}

func (p *createWithdrawalPayload) resolveOrderIDs() []string {
	if len(p.OrderIDs) > 0 {
		return p.OrderIDs
	}
	return p.OrderIDsSnake
}

// GetWithdrawals returns all employee drop-off withdrawal records ordered newest first
func (h *DropOffHandler) GetWithdrawals(w http.ResponseWriter, r *http.Request) {
	rows, err := h.DB.Pool.Query(r.Context(), `
		SELECT id, amount, recipient_name, TO_CHAR(date, 'YYYY-MM-DD') AS date_str, COALESCE(notes, ''), COALESCE(expense_id, ''),
		       COALESCE(TO_CHAR(start_date, 'YYYY-MM-DD'), ''), COALESCE(TO_CHAR(end_date, 'YYYY-MM-DD'), ''),
		       COALESCE(period_text, ''), COALESCE(total_dropoff, 0), COALESCE(order_count, 0),
		       COALESCE(order_ids, '{}'), created_at
		FROM drop_off_withdrawals
		ORDER BY created_at DESC
		LIMIT 500
	`)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memuat riwayat pengambilan uang drop-off.")
		return
	}
	defer rows.Close()

	list := make([]models.DropOffWithdrawal, 0)
	for rows.Next() {
		var item models.DropOffWithdrawal
		if err := rows.Scan(
			&item.ID,
			&item.Amount,
			&item.RecipientName,
			&item.Date,
			&item.Notes,
			&item.ExpenseID,
			&item.StartDate,
			&item.EndDate,
			&item.PeriodText,
			&item.TotalDropOff,
			&item.OrderCount,
			&item.OrderIDs,
			&item.CreatedAt,
		); err == nil {
			list = append(list, item)
		}
	}

	utils.RespondJSON(w, http.StatusOK, list)
}

// CreateWithdrawal records a drop-off withdrawal and automatically creates a store cash expense in one transaction
func (h *DropOffHandler) CreateWithdrawal(w http.ResponseWriter, r *http.Request) {
	var req createWithdrawalPayload
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		utils.RespondError(w, http.StatusBadRequest, "Format payload pengambilan uang drop-off tidak valid.")
		return
	}

	if req.Amount <= 0 {
		utils.RespondError(w, http.StatusBadRequest, "Nominal pengambilan uang harus lebih dari Rp 0.")
		return
	}

	recipientName := req.resolveRecipientName()
	if recipientName == "" {
		utils.RespondError(w, http.StatusBadRequest, "Nama penerima / karyawan wajib diisi.")
		return
	}

	dateStr := strings.TrimSpace(req.Date)
	if dateStr == "" {
		loc, err := time.LoadLocation("Asia/Jakarta")
		if err == nil {
			dateStr = time.Now().In(loc).Format("2006-01-02")
		} else {
			dateStr = time.Now().Format("2006-01-02")
		}
	}

	notes := strings.TrimSpace(req.Notes)

	startDate := strings.TrimSpace(req.StartDate)
	if startDate == "" {
		startDate = strings.TrimSpace(req.StartDateSnake)
	}
	endDate := strings.TrimSpace(req.EndDate)
	if endDate == "" {
		endDate = strings.TrimSpace(req.EndDateSnake)
	}
	periodText := strings.TrimSpace(req.PeriodText)
	if periodText == "" {
		periodText = strings.TrimSpace(req.PeriodTextSnake)
	}
	totalDropOff := req.TotalDropOff
	if totalDropOff == 0 {
		totalDropOff = req.TotalDropOffSnake
	}
	orderCount := req.OrderCount
	if orderCount == 0 {
		orderCount = req.OrderCountSnake
	}

	var startDateVal, endDateVal *string
	if startDate != "" {
		startDateVal = &startDate
	}
	if endDate != "" {
		endDateVal = &endDate
	}

	tx, err := h.DB.Pool.Begin(r.Context())
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memulai transaksi database.")
		return
	}
	defer tx.Rollback(r.Context())

	recordedBy := "Kasir"
	if claims := middleware.GetUserFromContext(r.Context()); claims != nil {
		if claims.Name != "" {
			recordedBy = claims.Name
		} else if claims.Username != "" {
			recordedBy = claims.Username
		}
	}

	expenseID := "exp-" + uuid.New().String()[:8]
	periodLabel := periodText
	if periodLabel == "" {
		periodLabel = dateStr
	}
	expenseNotes := fmt.Sprintf("Penarikan uang drop-off oleh %s (periode %s)", recipientName, periodLabel)
	if notes != "" {
		expenseNotes = fmt.Sprintf("%s - %s", expenseNotes, notes)
	}

	_, err = tx.Exec(r.Context(), `
		INSERT INTO expenses (id, date, category, amount, notes, recorded_by, created_at, updated_at)
		VALUES ($1, $2::date, 'Penarikan Drop-Off Karyawan', $3, $4, $5, NOW(), NOW())
	`, expenseID, dateStr, req.Amount, expenseNotes, recordedBy)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal mencatat pengeluaran kas toko: "+err.Error())
		return
	}

	orderIDs := req.resolveOrderIDs()
	if orderIDs == nil {
		orderIDs = []string{}
	}

	withdrawalID := "wdr-" + uuid.New().String()[:8]
	var created models.DropOffWithdrawal
	err = tx.QueryRow(r.Context(), `
		INSERT INTO drop_off_withdrawals (id, amount, recipient_name, date, notes, expense_id, start_date, end_date, period_text, total_dropoff, order_count, order_ids, created_at)
		VALUES ($1, $2, $3, $4::date, $5, $6, $7::date, $8::date, $9, $10, $11, $12, NOW())
		RETURNING id, amount, recipient_name, TO_CHAR(date, 'YYYY-MM-DD'), COALESCE(notes, ''), COALESCE(expense_id, ''),
		          COALESCE(TO_CHAR(start_date, 'YYYY-MM-DD'), ''), COALESCE(TO_CHAR(end_date, 'YYYY-MM-DD'), ''),
		          COALESCE(period_text, ''), COALESCE(total_dropoff, 0), COALESCE(order_count, 0),
		          COALESCE(order_ids, '{}'), created_at
	`, withdrawalID, req.Amount, recipientName, dateStr, notes, expenseID, startDateVal, endDateVal, periodText, totalDropOff, orderCount, orderIDs).Scan(
		&created.ID,
		&created.Amount,
		&created.RecipientName,
		&created.Date,
		&created.Notes,
		&created.ExpenseID,
		&created.StartDate,
		&created.EndDate,
		&created.PeriodText,
		&created.TotalDropOff,
		&created.OrderCount,
		&created.OrderIDs,
		&created.CreatedAt,
	)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal menyimpan catatan pengambilan uang drop-off: "+err.Error())
		return
	}

	if err := tx.Commit(r.Context()); err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal menyelesaikan penyimpanan pengambilan uang drop-off.")
		return
	}

	utils.RespondJSON(w, http.StatusCreated, created)
}

// DeleteWithdrawal cancels a withdrawal record and removes its linked store cash expense
func (h *DropOffHandler) DeleteWithdrawal(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if id == "" {
		utils.RespondError(w, http.StatusBadRequest, "ID penarikan tidak valid.")
		return
	}

	tx, err := h.DB.Pool.Begin(r.Context())
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memulai transaksi database.")
		return
	}
	defer tx.Rollback(r.Context())

	var expenseID *string
	err = tx.QueryRow(r.Context(), `
		DELETE FROM drop_off_withdrawals WHERE id = $1 RETURNING expense_id
	`, id).Scan(&expenseID)
	if err != nil {
		if err == pgx.ErrNoRows {
			utils.RespondError(w, http.StatusNotFound, "Catatan penarikan tidak ditemukan.")
			return
		}
		utils.RespondError(w, http.StatusInternalServerError, "Gagal menghapus catatan penarikan.")
		return
	}

	if expenseID != nil && *expenseID != "" {
		_, _ = tx.Exec(r.Context(), `DELETE FROM expenses WHERE id = $1`, *expenseID)
	}

	if err := tx.Commit(r.Context()); err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal menyelesaikan pembatalan penarikan.")
		return
	}

	utils.RespondJSON(w, http.StatusOK, map[string]interface{}{
		"success": true,
		"message": "Catatan pengambilan uang drop-off berhasil dibatalkan.",
		"id":      id,
	})
}
