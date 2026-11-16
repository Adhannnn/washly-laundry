package handlers

import (
	"encoding/json"
	"net/http"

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

// GetProducts returns all products/inventory items formatted for frontend
func (h *InventoryHandler) GetProducts(w http.ResponseWriter, r *http.Request) {
	rows, err := h.DB.Pool.Query(r.Context(), `
		SELECT id, sku, name, category, unit, cost_price, selling_price, current_stock, min_stock_alert, is_active, created_at, updated_at
		FROM products
		WHERE is_active = TRUE
		ORDER BY category ASC, name ASC
	`)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal mengambil daftar inventaris.")
		return
	}
	defer rows.Close()

	items := make([]utils.JSONResponse, 0)
	for rows.Next() {
		var p models.Product
		var sku *string
		if err := rows.Scan(&p.ID, &sku, &p.Name, &p.Category, &p.Unit, &p.CostPrice, &p.SellingPrice, &p.CurrentStock, &p.MinStockAlert, &p.IsActive, &p.CreatedAt, &p.UpdatedAt); err == nil {
			s := ""
			if sku != nil {
				s = *sku
			}
			items = append(items, utils.JSONResponse{
				"id":                     p.ID,
				"name":                   p.Name,
				"category":               p.Category,
				"sku":                    s,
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

	utils.RespondJSON(w, http.StatusOK, items)
}

type CreateProductRequest struct {
	Name          string  `json:"name"`
	Category      string  `json:"category"`
	SKU           string  `json:"sku"`
	CostPrice     float64 `json:"cost_price"`
	SellingPrice  float64 `json:"selling_price"`
	StockQuantity float64 `json:"stock_quantity"`
	Unit          string  `json:"unit"`
	MinStockAlert float64 `json:"min_stock_alert"`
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
	if req.MinStockAlert <= 0 {
		req.MinStockAlert = 5
	}

	id := "prd_" + uuid.New().String()
	_, err := h.DB.Pool.Exec(r.Context(), `
		INSERT INTO products (id, sku, name, category, unit, cost_price, selling_price, current_stock, min_stock_alert)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
	`, id, req.SKU, req.Name, req.Category, req.Unit, req.CostPrice, req.SellingPrice, req.StockQuantity, req.MinStockAlert)

	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal menambahkan barang ke inventaris.")
		return
	}

	// Record initial stock mutation if quantity > 0
	if req.StockQuantity > 0 {
		currentUser := middleware.GetUserFromContext(r.Context())
		var userID *string
		if currentUser != nil {
			userID = &currentUser.ID
		}
		_, _ = h.DB.Pool.Exec(r.Context(), `
			INSERT INTO stock_mutations (id, product_id, mutation_type, qty_change, remaining_stock, notes, created_by_user_id)
			VALUES ($1, $2, 'purchase', $3, $4, 'Stok awal barang', $5)
		`, uuid.New().String(), id, req.StockQuantity, req.StockQuantity, userID)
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

	// Fetch current stock to track change
	var oldStock float64
	_ = h.DB.Pool.QueryRow(r.Context(), `SELECT current_stock FROM products WHERE id = $1`, id).Scan(&oldStock)

	_, err := h.DB.Pool.Exec(r.Context(), `
		UPDATE products
		SET name = COALESCE(NULLIF($1, ''), name),
		    category = COALESCE(NULLIF($2, ''), category),
		    sku = COALESCE($3, sku),
		    cost_price = $4,
		    selling_price = $5,
		    unit = COALESCE(NULLIF($6, ''), unit),
		    min_stock_alert = $7,
		    current_stock = $8,
		    updated_at = NOW()
		WHERE id = $9
	`, req.Name, req.Category, req.SKU, req.CostPrice, req.SellingPrice, req.Unit, req.MinStockAlert, req.StockQuantity, id)

	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memperbarui barang inventaris.")
		return
	}

	// Record stock mutation if quantity adjusted
	if req.StockQuantity != oldStock {
		currentUser := middleware.GetUserFromContext(r.Context())
		var userID *string
		if currentUser != nil {
			userID = &currentUser.ID
		}
		diff := req.StockQuantity - oldStock
		mType := "adjustment"
		if diff > 0 {
			mType = "restock"
		}
		_, _ = h.DB.Pool.Exec(r.Context(), `
			INSERT INTO stock_mutations (id, product_id, mutation_type, qty_change, remaining_stock, notes, created_by_user_id)
			VALUES ($1, $2, $3, $4, $5, 'Pembaruan data & stok barang oleh kasir/owner', $6)
		`, uuid.New().String(), id, mType, diff, req.StockQuantity, userID)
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
	Type        string  `json:"type"` // 'restock' | 'adjustment' | 'usage'
	Quantity    float64 `json:"quantity"`
	CostOrPrice float64 `json:"cost_or_price"`
	Notes       string  `json:"notes"`
}

func (h *InventoryHandler) AdjustStock(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	var req StockAdjustmentRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Quantity <= 0 {
		utils.RespondError(w, http.StatusBadRequest, "Jumlah stok harus lebih dari 0.")
		return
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

	qtyChange := req.Quantity
	if req.Type == "usage" || req.Type == "out" {
		qtyChange = -req.Quantity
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

	_, err = tx.Exec(r.Context(), `
		INSERT INTO stock_mutations (id, product_id, mutation_type, qty_change, remaining_stock, notes, created_by_user_id)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
	`, uuid.New().String(), id, req.Type, qtyChange, newStock, req.Notes, userID)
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
