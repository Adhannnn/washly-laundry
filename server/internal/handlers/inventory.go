package handlers

import (
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"strconv"
	"strings"

	"github.com/Adhannnn/washly-laundry/server/internal/database"
	"github.com/Adhannnn/washly-laundry/server/internal/middleware"
	"github.com/Adhannnn/washly-laundry/server/internal/models"
	"github.com/Adhannnn/washly-laundry/server/internal/utils"
	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

type InventoryHandler struct {
	DB *database.DB
}

func NewInventoryHandler(db *database.DB) *InventoryHandler {
	return &InventoryHandler{DB: db}
}

// GetProducts returns all products/inventory items formatted for frontend with optional pagination
func (h *InventoryHandler) GetProducts(w http.ResponseWriter, r *http.Request) {
	pageStr := r.URL.Query().Get("page")
	limitStr := r.URL.Query().Get("limit")
	category := strings.TrimSpace(r.URL.Query().Get("category"))
	search := strings.TrimSpace(r.URL.Query().Get("q"))
	if search == "" {
		search = strings.TrimSpace(r.URL.Query().Get("search"))
	}

	isPaginated := pageStr != "" || limitStr != ""
	page := 1
	limit := 500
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

	whereClauses := []string{"is_active = TRUE"}
	var args []interface{}
	argIdx := 1

	if category != "" && category != "all" {
		whereClauses = append(whereClauses, fmt.Sprintf("category = $%d", argIdx))
		args = append(args, category)
		argIdx++
	}

	if search != "" {
		whereClauses = append(whereClauses, fmt.Sprintf("(name ILIKE $%d OR COALESCE(sku, '') ILIKE $%d)", argIdx, argIdx))
		args = append(args, "%"+search+"%")
		argIdx++
	}

	whereSQL := " WHERE " + strings.Join(whereClauses, " AND ")

	var totalItems int
	if isPaginated {
		countQuery := "SELECT COUNT(*) FROM products" + whereSQL
		_ = h.DB.Pool.QueryRow(r.Context(), countQuery, args...).Scan(&totalItems)
	}

	query := fmt.Sprintf(`
		SELECT id, COALESCE(sku, ''), name, COALESCE(category, 'umum'), COALESCE(unit, 'pcs'), 
		       COALESCE(cost_price, 0), COALESCE(selling_price, 0), COALESCE(current_stock, 0), 
		       COALESCE(min_stock_alert, 0), COALESCE(is_active, TRUE), created_at, updated_at
		FROM products
		%s
		ORDER BY category ASC, name ASC
	`, whereSQL)

	if isPaginated {
		query += fmt.Sprintf(" LIMIT $%d OFFSET $%d", argIdx, argIdx+1)
		args = append(args, limit, offset)
	} else {
		query += " LIMIT 500"
	}

	rows, err := h.DB.Pool.Query(r.Context(), query, args...)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal mengambil daftar inventaris.")
		return
	}
	defer rows.Close()

	items := make([]utils.JSONResponse, 0)
	for rows.Next() {
		var p models.Product
		var sku string
		if err := rows.Scan(&p.ID, &sku, &p.Name, &p.Category, &p.Unit, &p.CostPrice, &p.SellingPrice, &p.CurrentStock, &p.MinStockAlert, &p.IsActive, &p.CreatedAt, &p.UpdatedAt); err == nil {
			items = append(items, utils.JSONResponse{
				"id":                     p.ID,
				"name":                   p.Name,
				"category":               p.Category,
				"sku":                    sku,
				"cost_price":             p.CostPrice,
				"selling_price":          p.SellingPrice,
				"stock_quantity":         p.CurrentStock,
				"unit":                   p.Unit,
				"min_stock_alert":        p.MinStockAlert,
				"auto_deduct_on_wash_kg": 0,
				"updated_at":             p.UpdatedAt,
			})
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
			"items": items,
			"pagination": map[string]interface{}{
				"page":        page,
				"limit":       limit,
				"total_items": totalItems,
				"total_pages": totalPages,
			},
		})
	} else {
		utils.RespondJSON(w, http.StatusOK, items)
	}
}

type CreateProductRequest struct {
	Name             string   `json:"name"`
	Category         string   `json:"category"`
	SKU              string   `json:"sku"`
	CostPrice        *float64 `json:"cost_price"`
	CostPriceAlt     *float64 `json:"costPrice"`
	SellingPrice     *float64 `json:"selling_price"`
	SellingPriceAlt  *float64 `json:"sellingPrice"`
	StockQuantity    *float64 `json:"stock_quantity"`
	StockQuantityAlt *float64 `json:"stockQuantity"`
	Unit             string   `json:"unit"`
	MinStockAlert    *float64 `json:"min_stock_alert"`
	MinStockAlertAlt *float64 `json:"minStockAlert"`
}

func (r *CreateProductRequest) GetCostPrice() float64 {
	if r.CostPrice != nil {
		return *r.CostPrice
	}
	if r.CostPriceAlt != nil {
		return *r.CostPriceAlt
	}
	return 0
}

func (r *CreateProductRequest) GetSellingPrice() float64 {
	if r.SellingPrice != nil {
		return *r.SellingPrice
	}
	if r.SellingPriceAlt != nil {
		return *r.SellingPriceAlt
	}
	return 0
}

func (r *CreateProductRequest) GetStockQuantity() float64 {
	if r.StockQuantity != nil {
		return *r.StockQuantity
	}
	if r.StockQuantityAlt != nil {
		return *r.StockQuantityAlt
	}
	return 0
}

func (r *CreateProductRequest) GetMinStockAlert() float64 {
	if r.MinStockAlert != nil {
		return *r.MinStockAlert
	}
	if r.MinStockAlertAlt != nil {
		return *r.MinStockAlertAlt
	}
	return 5
}

func (c *CreateProductRequest) UnmarshalJSON(data []byte) error {
	type Alias CreateProductRequest
	var a Alias
	if err := json.Unmarshal(data, &a); err != nil {
		return err
	}
	*c = CreateProductRequest(a)

	var raw map[string]interface{}
	if err := json.Unmarshal(data, &raw); err == nil {
		if c.CostPrice == 0 {
			if cp, ok := raw["costPrice"].(float64); ok {
				c.CostPrice = cp
			}
		}
		if c.SellingPrice == 0 {
			if sp, ok := raw["sellingPrice"].(float64); ok {
				c.SellingPrice = sp
			}
		}
		if c.StockQuantity == 0 {
			if sq, ok := raw["stockQuantity"].(float64); ok {
				c.StockQuantity = sq
			} else if cs, ok := raw["current_stock"].(float64); ok {
				c.StockQuantity = cs
			}
		}
		if c.MinStockAlert == 0 {
			if msa, ok := raw["minStockAlert"].(float64); ok {
				c.MinStockAlert = msa
			}
		}
	}
	return nil
}

func (h *InventoryHandler) CreateProduct(w http.ResponseWriter, r *http.Request) {
	var req CreateProductRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Name == "" {
		utils.RespondError(w, http.StatusBadRequest, "Nama barang wajib diisi.")
		return
	}

	if req.Unit == "" {
		req.Unit = "pcs"
	}
	if req.Category == "" {
		req.Category = "retail_goods"
	}

	costPrice := req.GetCostPrice()
	sellingPrice := req.GetSellingPrice()
	stockQuantity := req.GetStockQuantity()
	minStockAlert := req.GetMinStockAlert()

	id := "prd_" + uuid.New().String()
	_, err := h.DB.Pool.Exec(r.Context(), `
		INSERT INTO products (id, sku, name, category, unit, cost_price, selling_price, current_stock, min_stock_alert)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
	`, id, req.SKU, req.Name, req.Category, req.Unit, costPrice, sellingPrice, stockQuantity, minStockAlert)

	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal menambahkan barang ke inventaris.")
		return
	}

	// Record initial stock mutation if quantity > 0
	if stockQuantity > 0 {
		currentUser := middleware.GetUserFromContext(r.Context())
		var userID *string
		if currentUser != nil {
			userID = &currentUser.ID
		}
		_, _ = h.DB.Pool.Exec(r.Context(), `
			INSERT INTO stock_mutations (id, product_id, mutation_type, qty_change, remaining_stock, notes, created_by_user_id)
			VALUES ($1, $2, 'purchase', $3, $4, 'Stok awal barang', $5)
		`, uuid.New().String(), id, stockQuantity, stockQuantity, userID)
	}

	utils.RespondJSON(w, http.StatusCreated, utils.JSONResponse{"id": id, "name": req.Name})
}

func (h *InventoryHandler) UpdateProduct(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	var req CreateProductRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		utils.RespondError(w, http.StatusBadRequest, "Format data tidak valid.")
		return
	}

	tx, err := h.DB.Pool.Begin(r.Context())
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memulai transaksi pembaruan.")
		return
	}
	defer tx.Rollback(r.Context())

	var oldStock, oldCostPrice, oldSellingPrice, oldMinStock float64
	var oldName, oldCategory, oldSKU, oldUnit string
	err = tx.QueryRow(r.Context(), `
		SELECT name, category, COALESCE(sku, ''), unit, current_stock, cost_price, selling_price, min_stock_alert 
		FROM products 
		WHERE id = $1 FOR UPDATE
	`, id).Scan(&oldName, &oldCategory, &oldSKU, &oldUnit, &oldStock, &oldCostPrice, &oldSellingPrice, &oldMinStock)
	if err != nil {
		utils.RespondError(w, http.StatusNotFound, "Barang tidak ditemukan.")
		return
	}

	targetName := oldName
	if strings.TrimSpace(req.Name) != "" {
		targetName = strings.TrimSpace(req.Name)
	}

	targetCategory := oldCategory
	if strings.TrimSpace(req.Category) != "" {
		targetCategory = strings.TrimSpace(req.Category)
	}

	targetSKU := oldSKU
	if strings.TrimSpace(req.SKU) != "" {
		targetSKU = strings.TrimSpace(req.SKU)
	}

	targetUnit := oldUnit
	if strings.TrimSpace(req.Unit) != "" {
		targetUnit = strings.TrimSpace(req.Unit)
	}

	targetCostPrice := oldCostPrice
	if req.CostPrice != nil {
		targetCostPrice = *req.CostPrice
	} else if req.CostPriceAlt != nil {
		targetCostPrice = *req.CostPriceAlt
	}

	targetSellingPrice := oldSellingPrice
	if req.SellingPrice != nil {
		targetSellingPrice = *req.SellingPrice
	} else if req.SellingPriceAlt != nil {
		targetSellingPrice = *req.SellingPriceAlt
	}

	targetMinStock := oldMinStock
	if req.MinStockAlert != nil {
		targetMinStock = *req.MinStockAlert
	} else if req.MinStockAlertAlt != nil {
		targetMinStock = *req.MinStockAlertAlt
	}

	hasNewStock := req.StockQuantity != nil || req.StockQuantityAlt != nil
	targetStock := oldStock
	if req.StockQuantity != nil {
		targetStock = *req.StockQuantity
	} else if req.StockQuantityAlt != nil {
		targetStock = *req.StockQuantityAlt
	}

	_, err = tx.Exec(r.Context(), `
		UPDATE products
		SET name = $1,
		    category = $2,
		    sku = $3,
		    cost_price = $4,
		    selling_price = $5,
		    current_stock = $6,
		    unit = $7,
		    min_stock_alert = $8,
		    updated_at = NOW()
		WHERE id = $9
	`, targetName, targetCategory, targetSKU, targetCostPrice, targetSellingPrice, targetStock, targetUnit, targetMinStock, id)

	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memperbarui barang inventaris.")
		return
	}

	// Record stock mutation if stock changed during edit
	if hasNewStock && targetStock != oldStock {
		delta := targetStock - oldStock
		currentUser := middleware.GetUserFromContext(r.Context())
		var userID *string
		if currentUser != nil {
			userID = &currentUser.ID
		}
		mutType := "adjustment"
		notes := "Koreksi stok opname via edit produk"
		if delta > 0 {
			mutType = "purchase"
			notes = "Penambahan stok via edit produk"
		}
		_, err = tx.Exec(r.Context(), `
			INSERT INTO stock_mutations (id, product_id, mutation_type, qty_change, remaining_stock, notes, created_by_user_id)
			VALUES ($1, $2, $3, $4, $5, $6, $7)
		`, uuid.New().String(), id, mutType, delta, targetStock, notes, userID)
		if err != nil {
			utils.RespondError(w, http.StatusInternalServerError, "Gagal mencatat mutasi penyesuaian stok.")
			return
		}
	}

	if err := tx.Commit(r.Context()); err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal menyimpan pembaruan.")
		return
	}

	utils.RespondJSON(w, http.StatusOK, utils.JSONResponse{"message": "Barang berhasil diperbarui."})
}

func (h *InventoryHandler) DeleteProduct(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	_, err := h.DB.Pool.Exec(r.Context(), `UPDATE products SET is_active = FALSE WHERE id = $1`, id)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal menghapus barang inventaris.")
		return
	}
	utils.RespondJSON(w, http.StatusOK, utils.JSONResponse{"message": "Barang dinonaktifkan."})
}

type StockAdjustmentRequest struct {
	Type        string   `json:"type"` // 'restock' | 'adjustment' | 'usage' | 'in' | 'out'
	Quantity    *float64 `json:"quantity"`
	Delta       *float64 `json:"delta"`
	CostOrPrice float64  `json:"cost_or_price"`
	Notes       string   `json:"notes"`
}

func (h *InventoryHandler) AdjustStock(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	var req StockAdjustmentRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		utils.RespondError(w, http.StatusBadRequest, "Format data tidak valid.")
		return
	}

	var qty float64
	if req.Quantity != nil && *req.Quantity > 0 {
		qty = *req.Quantity
	} else if req.Delta != nil && *req.Delta != 0 {
		qty = math.Abs(*req.Delta)
	}

	if qty <= 0 {
		utils.RespondError(w, http.StatusBadRequest, "Jumlah perubahan stok harus lebih dari 0.")
		return
	}

	// Tentukan arah perubahan kuantitas stok secara konsisten dan aman
	isDeduction := strings.HasPrefix(req.Type, "out") || req.Type == "usage" || (req.Delta != nil && *req.Delta < 0)
	qtyChange := qty
	if isDeduction {
		qtyChange = -qty
	}

	tx, err := h.DB.Pool.Begin(r.Context())
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memulai transaksi stok.")
		return
	}
	defer tx.Rollback(r.Context())

	var currentStock float64
	var productName string
	err = tx.QueryRow(r.Context(), `SELECT name, current_stock FROM products WHERE id = $1 FOR UPDATE`, id).Scan(&productName, &currentStock)
	if err != nil {
		utils.RespondError(w, http.StatusNotFound, "Barang tidak ditemukan.")
		return
	}

	newStock := currentStock + qtyChange
	if newStock < 0 {
		utils.RespondError(w, http.StatusBadRequest, "Stok tidak mencukupi untuk pengurangan ini.")
		return
	}

	_, err = tx.Exec(r.Context(), `UPDATE products SET current_stock = $1, updated_at = NOW() WHERE id = $2`, newStock, id)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memperbarui stok.")
		return
	}

	currentUser := middleware.GetUserFromContext(r.Context())
	var userID *string
	if currentUser != nil {
		userID = &currentUser.ID
	}

	notes := req.Notes
	if notes == "" {
		notes = "Penyesuaian stok"
	}

	mutType := "adjustment"
	if req.Type == "in" || req.Type == "restock" || req.Type == "purchase" {
		mutType = "purchase"
	} else if strings.HasPrefix(req.Type, "out") || req.Type == "usage" {
		mutType = "usage"
	}

	_, err = tx.Exec(r.Context(), `
		INSERT INTO stock_mutations (id, product_id, mutation_type, qty_change, remaining_stock, notes, created_by_user_id)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
	`, uuid.New().String(), id, mutType, qtyChange, newStock, notes, userID)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal mencatat mutasi stok.")
		return
	}

	if err := tx.Commit(r.Context()); err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal menyelesaikan penyesuaian stok.")
		return
	}

	utils.RespondJSON(w, http.StatusOK, utils.JSONResponse{
		"message":         "Stok berhasil disesuaikan.",
		"remaining_stock": newStock,
	})
}

func (h *InventoryHandler) GetStockMovements(w http.ResponseWriter, r *http.Request) {
	rows, err := h.DB.Pool.Query(r.Context(), `
		SELECT sm.id, sm.product_id, p.name, sm.mutation_type, sm.qty_change, sm.remaining_stock, 
		       COALESCE(sm.reference_id, ''), COALESCE(sm.notes, ''), sm.created_at
		FROM stock_mutations sm
		JOIN products p ON sm.product_id = p.id
		ORDER BY sm.created_at DESC
		LIMIT 100
	`)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal mengambil log mutasi stok.")
		return
	}
	defer rows.Close()

	movements := make([]models.StockMutation, 0)
	for rows.Next() {
		var sm models.StockMutation
		if err := rows.Scan(&sm.ID, &sm.ProductID, &sm.ItemName, &sm.MutationType, &sm.QtyChange, &sm.RemainingStock, &sm.ReferenceID, &sm.Notes, &sm.CreatedAt); err == nil {
			movements = append(movements, sm)
		}
	}

	utils.RespondJSON(w, http.StatusOK, movements)
}
