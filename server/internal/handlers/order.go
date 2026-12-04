package handlers

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"math"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/Adhannnn/washly-laundry/server/internal/database"
	"github.com/Adhannnn/washly-laundry/server/internal/middleware"
	"github.com/Adhannnn/washly-laundry/server/internal/models"
	"github.com/Adhannnn/washly-laundry/server/internal/services"
	"github.com/Adhannnn/washly-laundry/server/internal/utils"
	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type OrderHandler struct {
	DB            *database.DB
	WA            *services.WhatsAppService
	TrackSecurity *TrackSecurity
}

func NewOrderHandler(db *database.DB, wa *services.WhatsAppService) *OrderHandler {
	return &OrderHandler{
		DB:            db,
		WA:            wa,
		TrackSecurity: NewTrackSecurity(),
	}
}

var wibLocation = time.FixedZone("WIB", 7*3600)

var dropOffRegex = regexp.MustCompile(`(?i)\b(drop[\s_-]?off|drop_off|dropoff|drop|titip(an)?)\b`)
var laundryServiceKeywordRegex = regexp.MustCompile(`(?i)\b(cuci|kering|setrika|gosok|drop|titip|bedcover|selimut|karpet|sepatu|helm|gorden|kilo|mesin|express|kilat|reguler|laundry|lipat|antar|jemput|paket|komplit|satuan|wash|dry|iron)\b`)
var soapRetailKeywordRegex = regexp.MustCompile(`(?i)(sabun|deterjen|detergent|rinso|daia|soklin|so\s*klin|attack|boom|vanish|softergent)`)
var pureRetailItemKeywordRegex = regexp.MustCompile(`(?i)(sabun|deterjen|detergent|rinso|daia|soklin|so\s*klin|attack|boom|vanish|pewangi|parfum|perfume|softener|pelembut|pelicin|downy|molto|kispray|trika|aqua|le\s*minerale|minerale|air\s*mineral|teh\s*botol|teh\s*pucuk|frestea|pocari|larutan|nutrisari|nescafe|minuman)`)

const selfScanQrisPaymentMethod = "Scan Qris Sendiri"

var selfScanQrisDenyRegex = regexp.MustCompile(`(?i)\b(dropp?(\s+off)?|drop[\s_-]?off|dropoff|titip(an)?|gosok|setrika|iron|express|kilat|plastik|kresek|hanger|bedcover|selimut|karpet|sepatu|helm|gorden|boneka|tas|jaket|jas|sabun|deterjen|pewangi|parfum|minuman|snack|retail|lipat|komplit|complete|satuan|antar|jemput|delivery)\b`)
var selfScanQrisMetaDenyRegex = regexp.MustCompile(`(?i)\b(dropp?(\s+off)?|drop[\s_-]?off|dropoff|titip(an)?|gosok|setrika|iron|express|kilat|plastik|kresek|hanger|bedcover|selimut|karpet|sepatu|helm|gorden|boneka|tas|jaket|jas|sabun|deterjen|pewangi|parfum|minuman|snack|retail|lipat|komplit|complete|antar|jemput|delivery)\b`)
var selfScanQrisAllowedNameRegex = regexp.MustCompile(`(?i)^(cuci\s+basah|cuci\s+kering|kering)(\s+(saja|aja))?$`)
var selfScanQrisQtyPrefixRegex = regexp.MustCompile(`(?i)^\d+\s*x\s+`)
var selfScanQrisCuciParenRegex = regexp.MustCompile(`(?i)\bcuci\s*\(\s*(?:cuci\s+)?(basah|kering)\s*\)`)
var selfScanQrisParenRegex = regexp.MustCompile(`\(([^()]*)\)`)
var selfScanQrisTokenSplitRegex = regexp.MustCompile(`[\s/,.-]+`)
var selfScanQrisNumUnitTokenRegex = regexp.MustCompile(`(?i)^\d+(?:[.,]\d+)?(?:kg|mesin|menit|mnt|jam)?$`)
var selfScanQrisSepRegex = regexp.MustCompile(`[+&/_-]+`)
var selfScanQrisSpaceRegex = regexp.MustCompile(`\s+`)
var selfScanQrisCuciDanKeringRegex = regexp.MustCompile(`(?i)\bcuci\s+dan\s+kering\b`)
var selfScanQrisCuciKeringPlusRegex = regexp.MustCompile(`(?i)cuci\s*\+\s*kering`)

var selfScanQrisBenignTokens = map[string]bool{
	"maks":         true,
	"max":          true,
	"kapasitas":    true,
	"per":          true,
	"sd":           true,
	"hingga":       true,
	"hanya":        true,
	"mengeringkan": true,
	"reguler":      true,
	"regular":      true,
	"standar":      true,
	"standard":     true,
	"mandiri":      true,
	"self":         true,
	"service":      true,
	"mesin":        true,
	"kg":           true,
	"menit":        true,
	"mnt":          true,
	"jam":          true,
	"saja":         true,
	"aja":          true,
}

func isBenignSelfScanQualifierToken(token string) bool {
	if token == "" {
		return true
	}
	if selfScanQrisBenignTokens[token] {
		return true
	}
	return selfScanQrisNumUnitTokenRegex.MatchString(token)
}

func isSelfScanQrisMethod(raw string) bool {
	lower := strings.ToLower(strings.TrimSpace(raw))
	if lower == "" {
		return false
	}
	return (strings.Contains(lower, "qris") && (strings.Contains(lower, "sendiri") || strings.Contains(lower, "self"))) ||
		lower == "scan_qris_sendiri" ||
		lower == "self_scan_qris"
}

func normalizePaymentMethod(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return ""
	}
	if isSelfScanQrisMethod(trimmed) {
		return selfScanQrisPaymentMethod
	}
	lower := strings.ToLower(trimmed)
	if strings.Contains(lower, "qris") {
		return "qris"
	}
	if strings.Contains(lower, "cash") || strings.Contains(lower, "tunai") {
		return "cash"
	}
	return trimmed
}

func normalizeSelfScanServiceName(rawName string) string {
	s := strings.ToLower(strings.TrimSpace(rawName))
	s = selfScanQrisQtyPrefixRegex.ReplaceAllString(s, "")
	s = selfScanQrisCuciParenRegex.ReplaceAllString(s, "cuci $1")
	s = selfScanQrisParenRegex.ReplaceAllStringFunc(s, func(match string) string {
		inner := strings.TrimSpace(match[1 : len(match)-1])
		tokens := selfScanQrisTokenSplitRegex.Split(inner, -1)
		hasToken := false
		for _, tok := range tokens {
			if tok == "" {
				continue
			}
			hasToken = true
			if !isBenignSelfScanQualifierToken(tok) {
				return match
			}
		}
		if hasToken {
			return " "
		}
		return match
	})
	s = selfScanQrisSepRegex.ReplaceAllString(s, " ")
	s = selfScanQrisSpaceRegex.ReplaceAllString(s, " ")
	s = strings.TrimSpace(s)
	s = selfScanQrisCuciDanKeringRegex.ReplaceAllString(s, "cuci kering")

	words := strings.Fields(s)
	for len(words) > 1 && isBenignSelfScanQualifierToken(words[len(words)-1]) {
		words = words[:len(words)-1]
	}
	return strings.TrimSpace(strings.Join(words, " "))
}

func isSelfScanQrisEligibleService(id, name, code, category, itemType string) bool {
	if strings.EqualFold(strings.TrimSpace(itemType), "product") {
		return false
	}
	rawName := strings.TrimSpace(name)
	rawID := strings.TrimSpace(id)
	rawCode := strings.TrimSpace(code)
	rawCat := strings.TrimSpace(category)

	if isDropOffText(rawName) || isDropOffText(rawID) || isDropOffText(rawCode) || isDropOffText(rawCat) {
		return false
	}
	if selfScanQrisDenyRegex.MatchString(rawName) ||
		selfScanQrisMetaDenyRegex.MatchString(rawID) ||
		selfScanQrisMetaDenyRegex.MatchString(rawCode) ||
		selfScanQrisMetaDenyRegex.MatchString(rawCat) {
		return false
	}
	if rawName != "" {
		return selfScanQrisAllowedNameRegex.MatchString(normalizeSelfScanServiceName(rawName))
	}
	switch strings.ToLower(rawID) {
	case "wash_wet", "wash_dry", "dry_only", "srv_cuci_basah", "srv_cuci_kering", "srv_kering":
		return true
	default:
		return false
	}
}

func isSelfScanQrisEligibleServiceOrCombined(id, name, code, category, itemType string) bool {
	if isSelfScanQrisEligibleService(id, name, code, category, itemType) {
		return true
	}
	rawName := strings.TrimSpace(name)
	if rawName == "" || !strings.Contains(rawName, "+") {
		return false
	}
	safeCombined := selfScanQrisCuciKeringPlusRegex.ReplaceAllString(rawName, "Cuci kering")
	parts := strings.Split(safeCombined, "+")
	validParts := 0
	for _, p := range parts {
		trimmed := strings.TrimSpace(p)
		if trimmed == "" {
			continue
		}
		validParts++
		if !isSelfScanQrisEligibleService("", trimmed, "", "", itemType) {
			return false
		}
	}
	return validParts > 0
}

func isSelfScanQrisEligibleOrder(
	orderType, serviceName, serviceType string,
	selectedServices []interface{},
	retailItems []interface{},
	expressFee float64,
	ironOption bool,
	dropOffFee float64,
) bool {
	ot := strings.ToLower(strings.TrimSpace(orderType))
	if ot == "retail_only" || ot == "drop_off" || expressFee > 0 || ironOption || dropOffFee > 0 {
		return false
	}

	for _, itRaw := range retailItems {
		if itMap, ok := itRaw.(map[string]interface{}); ok {
			parsed := parseRetailItemPayload(itMap)
			if parsed.Qty > 0 {
				return false
			}
		}
	}

	activeServices := 0
	for _, sRaw := range selectedServices {
		sMap, ok := sRaw.(map[string]interface{})
		if !ok {
			continue
		}
		itemType, _ := sMap["item_type"].(string)
		if itemType == "" {
			itemType, _ = sMap["itemType"].(string)
		}
		if strings.EqualFold(strings.TrimSpace(itemType), "product") {
			return false
		}
		qty, okQty := getFloat(sMap["quantity"])
		if !okQty {
			qty, okQty = getFloat(sMap["qty"])
		}
		if okQty && qty <= 0 {
			continue
		}
		activeServices++
		sID, _ := sMap["id"].(string)
		if sID == "" {
			sID, _ = sMap["service_id"].(string)
		}
		sName, _ := sMap["name"].(string)
		if sName == "" {
			sName, _ = sMap["item_name"].(string)
		}
		sCode, _ := sMap["code"].(string)
		sCat, _ := sMap["category"].(string)
		if !isSelfScanQrisEligibleService(sID, sName, sCode, sCat, itemType) {
			return false
		}
	}

	if activeServices > 0 {
		return true
	}

	// Fallback for legacy payloads without selected_services array
	fallback := strings.TrimSpace(serviceName)
	if fallback == "" || isPureRetailServiceName(fallback) {
		return false
	}
	return isSelfScanQrisEligibleServiceOrCombined(serviceType, fallback, "", "", "service")
}

func isSelfScanQrisEligibleFromDB(ctx context.Context, db *database.DB, orderID string) (bool, error) {
	var orderType string
	var ironOption bool
	err := db.Pool.QueryRow(ctx, `
		SELECT COALESCE(order_type, 'laundry_only'), COALESCE(iron_option, false)
		FROM orders
		WHERE id = $1
	`, orderID).Scan(&orderType, &ironOption)
	if err != nil {
		return false, err
	}
	ot := strings.ToLower(strings.TrimSpace(orderType))
	if ot == "retail_only" || ot == "drop_off" || ironOption {
		return false, nil
	}

	rows, err := db.Pool.Query(ctx, `
		SELECT oi.item_type, COALESCE(oi.service_id, ''), oi.product_id, COALESCE(oi.item_name, ''), COALESCE(s.code, ''), COALESCE(s.category, ''), COALESCE(oi.qty, 0)
		FROM order_items oi
		LEFT JOIN services s ON s.id = oi.service_id
		WHERE oi.order_id = $1
	`, orderID)
	if err != nil {
		return false, err
	}
	defer rows.Close()

	serviceCount := 0
	for rows.Next() {
		var itemType, svcID, itemName, svcCode, svcCat string
		var prodID *string
		var qty float64
		if scanErr := rows.Scan(&itemType, &svcID, &prodID, &itemName, &svcCode, &svcCat, &qty); scanErr != nil {
			return false, scanErr
		}
		if qty <= 0 {
			continue
		}
		if isRetailOrderItem(itemType, prodID, itemName) {
			return false, nil
		}
		serviceCount++
		if !isSelfScanQrisEligibleServiceOrCombined(svcID, itemName, svcCode, svcCat, itemType) {
			return false, nil
		}
	}
	return serviceCount > 0, nil
}

func isDropOffText(text string) bool {
	clean := strings.ToLower(strings.TrimSpace(text))
	if clean == "" || clean == "customer_drop" || clean == "none" {
		return false
	}
	return dropOffRegex.MatchString(clean) || strings.Contains(clean, "drop_off") || strings.Contains(clean, "drop off")
}

func isSoapRetailName(name string) bool {
	clean := strings.TrimSpace(name)
	if clean == "" {
		return false
	}
	return soapRetailKeywordRegex.MatchString(clean) && !laundryServiceKeywordRegex.MatchString(clean)
}

func isRetailOrderItem(itemType string, productID *string, itemName string) bool {
	t := strings.ToLower(strings.TrimSpace(itemType))
	if t == "product" || t == "retail" || t == "barang" || t == "produk" {
		return true
	}
	if productID != nil && strings.TrimSpace(*productID) != "" {
		return true
	}
	cleanName := strings.TrimSpace(itemName)
	if cleanName != "" && !isPureRetailServiceName(cleanName) && pureRetailItemKeywordRegex.MatchString(cleanName) && !laundryServiceKeywordRegex.MatchString(cleanName) {
		return true
	}
	return false
}

func resolveProductTx(ctx context.Context, tx pgx.Tx, prodID string, prodName string) (*string, float64, float64) {
	if strings.TrimSpace(prodID) != "" {
		var dbID string
		var dbCost, dbSell float64
		if err := tx.QueryRow(ctx, `
			SELECT id, COALESCE(cost_price, 0), COALESCE(selling_price, 0)
			FROM products
			WHERE id = $1 OR sku = $1 OR barcode = $1
			LIMIT 1
		`, strings.TrimSpace(prodID)).Scan(&dbID, &dbCost, &dbSell); err == nil && dbID != "" {
			return &dbID, dbCost, dbSell
		}
	}
	if strings.TrimSpace(prodName) != "" {
		var dbID string
		var dbCost, dbSell float64
		if err := tx.QueryRow(ctx, `
			SELECT id, COALESCE(cost_price, 0), COALESCE(selling_price, 0)
			FROM products
			WHERE LOWER(TRIM(name)) = LOWER(TRIM($1))
			ORDER BY is_active DESC, updated_at DESC
			LIMIT 1
		`, strings.TrimSpace(prodName)).Scan(&dbID, &dbCost, &dbSell); err == nil && dbID != "" {
			return &dbID, dbCost, dbSell
		}
	}
	return nil, 0, 0
}

func isPureRetailServiceName(name string) bool {
	clean := strings.ToLower(strings.TrimSpace(name))
	if clean == "" {
		return false
	}
	return clean == "retail" ||
		clean == "penjualan retail" ||
		clean == "penjualan retail / minuman" ||
		clean == "retail / minuman" ||
		clean == "kasir retail" ||
		strings.HasPrefix(clean, "penjualan retail")
}

type parsedRetailItem struct {
	ProdID       string
	ProdName     string
	Qty          float64
	UnitPrice    float64
	ItemSubtotal float64
}

func parseRetailItemPayload(itMap map[string]interface{}) parsedRetailItem {
	prodID, _ := itMap["id"].(string)
	if prodID == "" {
		prodID, _ = itMap["itemId"].(string)
		if prodID == "" {
			prodID, _ = itMap["product_id"].(string)
		}
	}
	prodID = strings.TrimSpace(prodID)

	prodName, _ := itMap["name"].(string)
	if prodName == "" {
		prodName, _ = itMap["item_name"].(string)
	}
	prodName = strings.TrimSpace(prodName)

	qty, _ := getFloat(itMap["quantity"])
	if qty == 0 {
		qty, _ = getFloat(itMap["qty"])
	}

	price, _ := getFloat(itMap["unitPrice"])
	if price == 0 {
		price, _ = getFloat(itMap["unit_price"])
		if price == 0 {
			price, _ = getFloat(itMap["selling_price"])
			if price == 0 {
				price, _ = getFloat(itMap["sellingPrice"])
				if price == 0 {
					price, _ = getFloat(itMap["price"])
				}
			}
		}
	}

	itemSubtotal, _ := getFloat(itMap["subtotal"])
	if itemSubtotal == 0 {
		itemSubtotal, _ = getFloat(itMap["total_price"])
		if itemSubtotal == 0 {
			itemSubtotal, _ = getFloat(itMap["totalPrice"])
		}
	}

	if qty > 0 {
		if itemSubtotal <= 0 && price > 0 {
			itemSubtotal = qty * price
		} else if price <= 0 && itemSubtotal > 0 {
			price = itemSubtotal / qty
		}
	}

	return parsedRetailItem{
		ProdID:       prodID,
		ProdName:     prodName,
		Qty:          qty,
		UnitPrice:    price,
		ItemSubtotal: itemSubtotal,
	}
}

func (h *OrderHandler) GetOrders(w http.ResponseWriter, r *http.Request) {
	pageStr := r.URL.Query().Get("page")
	limitStr := r.URL.Query().Get("limit")
	status := strings.TrimSpace(r.URL.Query().Get("status"))
	search := strings.TrimSpace(r.URL.Query().Get("search"))

	isPaginated := pageStr != "" || limitStr != ""
	page := 1
	limit := 5000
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

	var whereClauses []string
	var args []interface{}
	argIdx := 1

	if status == "in_progress" || status == "active" {
		whereClauses = append(whereClauses, "o.production_status IN ('received', 'washing', 'drying', 'ironing', 'ready')")
	} else if status != "" && status != "all" {
		whereClauses = append(whereClauses, fmt.Sprintf("o.production_status = $%d", argIdx))
		args = append(args, status)
		argIdx++
	}

	if search != "" {
		searchPattern := "%" + search + "%"
		whereClauses = append(whereClauses, fmt.Sprintf("(o.invoice_no ILIKE $%d OR o.customer_name ILIKE $%d OR o.customer_phone ILIKE $%d)", argIdx, argIdx, argIdx))
		args = append(args, searchPattern)
		argIdx++
	}

	paymentStatus := strings.TrimSpace(r.URL.Query().Get("payment_status"))
	if paymentStatus == "unpaid" {
		whereClauses = append(whereClauses, "o.payment_status IN ('unpaid', 'partial')")
	} else if paymentStatus != "" && paymentStatus != "all" {
		whereClauses = append(whereClauses, fmt.Sprintf("o.payment_status = $%d", argIdx))
		args = append(args, paymentStatus)
		argIdx++
	}

	whereSQL := ""
	if len(whereClauses) > 0 {
		whereSQL = " WHERE " + strings.Join(whereClauses, " AND ")
	}

	// 1. Get total items count for pagination
	var totalItems int
	countQuery := "SELECT COUNT(*) FROM orders o" + whereSQL
	_ = h.DB.Pool.QueryRow(r.Context(), countQuery, args...).Scan(&totalItems)

	// 2. Query paginated orders
	query := fmt.Sprintf(`
		SELECT 
			o.id, o.invoice_no, COALESCE(o.tracking_token, ''), o.customer_id, o.customer_name, o.customer_phone, 
			COALESCE(o.customer_address, ''), COALESCE(o.cashier_id, ''), o.cashier_name,
			o.order_type, o.production_status, o.payment_status, o.subtotal, 
			o.discount_amount, o.total_amount, o.amount_paid, o.change_amount,
			COALESCE(o.notes, ''), COALESCE(o.rack_location, ''), o.wa_notification_sent,
			o.created_at, o.estimated_completion_at, o.completed_at,
			COALESCE(o.payment_method, ''), COALESCE(o.iron_option, false),
			COALESCE(o.soap_option, 'shop_soap'), COALESCE(o.perfume_option, 'standard'),
			COALESCE(o.drop_off_type, 'customer_drop'), COALESCE(o.is_express, false),
			COALESCE(o.weight_kg, 0)
		FROM orders o
		%s
		ORDER BY o.created_at DESC
		LIMIT $%d OFFSET $%d
	`, whereSQL, argIdx, argIdx+1)

	queryArgs := append(args, limit, offset)
	rows, err := h.DB.Pool.Query(r.Context(), query, queryArgs...)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal mengambil daftar pesanan.")
		return
	}
	defer rows.Close()

	orders := make([]models.Order, 0)
	orderMap := make(map[string]int)
	orderIDs := make([]string, 0)
	hasDbWeight := make(map[string]bool)

	for rows.Next() {
		var o models.Order
		var custID, cashierID *string
		if err := rows.Scan(
			&o.ID, &o.InvoiceNo, &o.TrackingToken, &custID, &o.CustomerName, &o.CustomerPhone,
			&o.CustomerAddress, &cashierID, &o.CashierName,
			&o.OrderType, &o.ProductionStatus, &o.PaymentStatus, &o.Subtotal,
			&o.DiscountAmount, &o.TotalAmount, &o.AmountPaid, &o.ChangeAmount,
			&o.Notes, &o.RackLocation, &o.WANotificationSent,
			&o.CreatedAt, &o.EstimatedCompletionAt, &o.CompletedAt,
			&o.PaymentMethod, &o.IronOption,
			&o.SoapOption, &o.PerfumeOption,
			&o.DropOffType, &o.IsExpress,
			&o.WeightKg,
		); err == nil {
			o.CustomerID = custID
			o.CashierID = cashierID
			o.Items = make([]models.OrderItem, 0)
			o.RetailItems = make([]models.OrderItem, 0)

			if o.WeightKg > 0 {
				hasDbWeight[o.ID] = true
			}

			orderMap[o.ID] = len(orders)
			orderIDs = append(orderIDs, o.ID)
			orders = append(orders, o)
		}
	}

	// 3. Batch fetch all order items in ONE single query with lateral fallback to catalog selling_price
	if len(orderIDs) > 0 {
		itemRows, err := h.DB.Pool.Query(r.Context(), `
			SELECT oi.id, oi.order_id, oi.item_type, oi.service_id, COALESCE(oi.product_id, p.id), oi.item_name,
			       oi.qty, oi.unit, oi.unit_cost_price, oi.unit_price, oi.subtotal, COALESCE(oi.notes, ''),
			       COALESCE(p.selling_price, 0)
			FROM order_items oi
			LEFT JOIN LATERAL (
				SELECT id, selling_price
				FROM products
				WHERE id = oi.product_id OR (oi.product_id IS NULL AND LOWER(TRIM(name)) = LOWER(TRIM(oi.item_name)))
				ORDER BY (id = oi.product_id) DESC NULLS LAST, is_active DESC, updated_at DESC
				LIMIT 1
			) p ON TRUE
			WHERE oi.order_id = ANY($1)
			ORDER BY oi.created_at ASC
		`, orderIDs)
		if err == nil {
			defer itemRows.Close()
			for itemRows.Next() {
				var it models.OrderItem
				var sID, pID *string
				var catalogSellingPrice float64
				if err := itemRows.Scan(&it.ID, &it.OrderID, &it.ItemType, &sID, &pID, &it.ItemName, &it.Qty, &it.Unit, &it.UnitCostPrice, &it.UnitPrice, &it.Subtotal, &it.Notes, &catalogSellingPrice); err == nil {
					it.ServiceID = sID
					it.ProductID = pID
					if idx, exists := orderMap[it.OrderID]; exists {
						if isRetailOrderItem(it.ItemType, it.ProductID, it.ItemName) {
							it.ItemType = "product"
							if it.Subtotal <= 0 && it.Qty > 0 && it.UnitPrice > 0 {
								it.Subtotal = it.Qty * it.UnitPrice
							}
							if it.UnitPrice <= 0 && it.Subtotal > 0 && it.Qty > 0 {
								it.UnitPrice = it.Subtotal / it.Qty
							}
							if it.UnitPrice <= 0 && it.Subtotal <= 0 && it.Qty > 0 && catalogSellingPrice > 0 {
								it.UnitPrice = catalogSellingPrice
								it.Subtotal = it.Qty * catalogSellingPrice
							}
							orders[idx].Items = append(orders[idx].Items, it)
							orders[idx].RetailItems = append(orders[idx].RetailItems, it)
							orders[idx].RetailTotal += it.Subtotal
						} else {
							orders[idx].Items = append(orders[idx].Items, it)
							if orders[idx].ServiceName == "" {
								orders[idx].ServiceName = it.ItemName
								orders[idx].ServiceType = it.ItemName
								orders[idx].UnitPrice = it.UnitPrice
								orders[idx].BaseAmount = it.Subtotal
							} else {
								orders[idx].ServiceName = orders[idx].ServiceName + " + " + it.ItemName
								orders[idx].BaseAmount += it.Subtotal
							}
							// Fallback for legacy orders where weight_kg was not explicitly stored in orders table
							if !hasDbWeight[it.OrderID] && strings.ToLower(it.Unit) == "kg" {
								orders[idx].WeightKg += it.Qty
							}

							if orders[idx].TotalAmount > 0 && it.Subtotal > orders[idx].TotalAmount {
								it.Subtotal = orders[idx].Subtotal
								if it.Subtotal == 0 {
									it.Subtotal = orders[idx].TotalAmount
								}
							}

							if !orders[idx].IronOption && ShouldRequireIroning(false, it.ItemName) {
								orders[idx].IronOption = true
							}
						}
					}
				}
			}
		}
	}

	// 4. Normalize pure retail orders & recover any remaining zero-priced legacy product items from order residual
	for i := range orders {
		if len(orders[i].RetailItems) > 0 && orders[i].WeightKg <= 0 {
			hasRealService := false
			for _, it := range orders[i].Items {
				if it.ItemType != "product" && !isPureRetailServiceName(it.ItemName) {
					hasRealService = true
					break
				}
			}
			if !hasRealService || orders[i].OrderType == "retail_only" {
				filteredItems := make([]models.OrderItem, 0, len(orders[i].Items))
				for _, it := range orders[i].Items {
					if it.ItemType == "product" || !isPureRetailServiceName(it.ItemName) {
						filteredItems = append(filteredItems, it)
					}
				}
				orders[i].Items = filteredItems
				orders[i].OrderType = "retail_only"
				orders[i].BaseAmount = 0
				orders[i].UnitPrice = 0
				orders[i].ServiceType = "custom"
				if orders[i].ServiceName == "" {
					orders[i].ServiceName = "Penjualan Retail / Minuman"
				}
			}
		}

		// Recover residual subtotal if exactly 1 legacy product item still has subtotal == 0
		zeroIdx := -1
		zeroCount := 0
		for ri := range orders[i].RetailItems {
			if orders[i].RetailItems[ri].Subtotal <= 0 && orders[i].RetailItems[ri].Qty > 0 {
				zeroIdx = ri
				zeroCount++
			}
		}
		if zeroCount == 1 && zeroIdx >= 0 {
			effectiveSub := orders[i].Subtotal
			if effectiveSub <= 0 {
				effectiveSub = orders[i].TotalAmount + orders[i].DiscountAmount
			}
			gap := effectiveSub - orders[i].BaseAmount - orders[i].RetailTotal
			if gap > 0 {
				qty := orders[i].RetailItems[zeroIdx].Qty
				orders[i].RetailItems[zeroIdx].Subtotal = gap
				orders[i].RetailItems[zeroIdx].UnitPrice = gap / qty
				orders[i].RetailTotal += gap
				targetID := orders[i].RetailItems[zeroIdx].ID
				for ii := range orders[i].Items {
					if orders[i].Items[ii].ID == targetID {
						orders[i].Items[ii].Subtotal = gap
						orders[i].Items[ii].UnitPrice = gap / qty
						break
					}
				}
			}
		}
	}

	totalPages := 1
	if limit > 0 {
		totalPages = (totalItems + limit - 1) / limit
		if totalPages < 1 {
			totalPages = 1
		}
	}

	if isPaginated {
		utils.RespondJSON(w, http.StatusOK, map[string]interface{}{
			"orders": orders,
			"pagination": map[string]interface{}{
				"page":        page,
				"limit":       limit,
				"total_items": totalItems,
				"total_pages": totalPages,
			},
		})
	} else {
		utils.RespondJSON(w, http.StatusOK, orders)
	}
}

// CreateOrder handles creating a hybrid laundry & retail invoice
func (h *OrderHandler) CreateOrder(w http.ResponseWriter, r *http.Request) {
	var body map[string]interface{}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		utils.RespondError(w, http.StatusBadRequest, "Format JSON tidak valid.")
		return
	}

	customerName, _ := body["customer_name"].(string)
	if customerName == "" {
		customerName, _ = body["customerName"].(string)
	}
	customerPhone, _ := body["customer_phone"].(string)
	if customerPhone == "" {
		customerPhone, _ = body["customerPhone"].(string)
	}
	customerAddress, _ := body["customer_address"].(string)
	if customerAddress == "" {
		customerAddress, _ = body["customerAddress"].(string)
	}

	if customerName == "" {
		utils.RespondError(w, http.StatusBadRequest, "Nama pelanggan wajib diisi.")
		return
	}

	tx, err := h.DB.Pool.Begin(r.Context())
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memulai transaksi database.")
		return
	}
	defer tx.Rollback(r.Context())

	// 1. Link or Auto-Create Customer (if phone is provided)
	customerPhone = utils.CleanPhoneDigits(customerPhone)
	var customerIDPtr *string
	if customerPhone != "" {
		var customerID string
		err = tx.QueryRow(r.Context(), `SELECT id FROM customers WHERE phone = $1 LIMIT 1`, customerPhone).Scan(&customerID)
		if err == pgx.ErrNoRows || customerID == "" {
			customerID = "cst_" + uuid.New().String()
			_, err = tx.Exec(r.Context(), `
				INSERT INTO customers (id, name, phone, address)
				VALUES ($1, $2, $3, $4)
				ON CONFLICT (phone) DO UPDATE SET name = EXCLUDED.name, address = EXCLUDED.address
			`, customerID, customerName, customerPhone, customerAddress)
			if err != nil {
				_ = tx.QueryRow(r.Context(), `SELECT id FROM customers WHERE phone = $1 LIMIT 1`, customerPhone).Scan(&customerID)
			}
		}
		if customerID != "" {
			customerIDPtr = &customerID
		}
	} else {
		// Customer without phone: link by existing name if exists without phone, or create customer
		var customerID string
		_ = tx.QueryRow(r.Context(), `SELECT id FROM customers WHERE LOWER(name) = LOWER($1) AND (phone IS NULL OR phone = '') LIMIT 1`, customerName).Scan(&customerID)
		if customerID == "" {
			customerID = "cst_" + uuid.New().String()
			_, _ = tx.Exec(r.Context(), `
				INSERT INTO customers (id, name, address)
				VALUES ($1, $2, $3)
			`, customerID, customerName, customerAddress)
		}
		if customerID != "" {
			customerIDPtr = &customerID
		}
	}

	// 2. Determine Cashier Info
	currentUser := middleware.GetUserFromContext(r.Context())
	var cashierID *string
	cashierName := "Kasir Toko"
	if currentUser != nil {
		cashierID = &currentUser.ID
		cashierName = currentUser.Name
	}

	// 3. Generate Invoice No (e.g. WSH-YYYYMMDD-XXXX) in WIB timezone
	invoiceNo, _ := body["invoice_no"].(string)
	if invoiceNo == "" {
		invoiceNo, _ = body["invoiceNo"].(string)
	}
	if invoiceNo == "" {
		nowStr := time.Now().In(wibLocation).Format("20060102")
		invoiceNo = fmt.Sprintf("WSH-%s-%s", nowStr, uuid.New().String()[:4])
	}

	// Generate unpredictable random tracking token (min 8 chars, 12 chars base62)
	trackingToken := utils.GenerateSecureToken(12)

	orderID := "ord_" + uuid.New().String()
	totalAmount, _ := getFloat(body["total_amount"])
	if totalAmount == 0 {
		totalAmount, _ = getFloat(body["totalAmount"])
	}
	subtotal, _ := getFloat(body["subtotal"])
	if subtotal == 0 {
		subtotal = totalAmount
	}
	discount, _ := getFloat(body["discount"])
	amountPaid, _ := getFloat(body["amount_paid"])
	if amountPaid == 0 {
		amountPaid, _ = getFloat(body["amountPaid"])
	}
	change, _ := getFloat(body["change"])
	paymentMethod, _ := body["payment_method"].(string)
	if paymentMethod == "" {
		paymentMethod, _ = body["paymentMethod"].(string)
	}
	paymentMethod = normalizePaymentMethod(paymentMethod)

	paymentStatus, _ := body["payment_status"].(string)
	if paymentStatus == "" {
		paymentStatus, _ = body["paymentStatus"].(string)
		if paymentStatus == "" {
			if amountPaid >= totalAmount && totalAmount > 0 {
				paymentStatus = "paid"
			} else if amountPaid > 0 {
				paymentStatus = "partial"
			} else {
				paymentStatus = "unpaid"
			}
		}
	}
	if paymentStatus == "unpaid" && amountPaid == 0 {
		paymentMethod = ""
	} else if paymentMethod == "" {
		paymentMethod = "cash"
	}
	notes, _ := body["notes"].(string)

	// Extract selected services & retail items early so pure retail orders are classified accurately
	selectedServicesRaw, ok := body["selected_services"].([]interface{})
	if !ok {
		selectedServicesRaw, _ = body["selectedServices"].([]interface{})
	}
	retailItemsRaw, ok := body["retail_items"].([]interface{})
	if !ok {
		retailItemsRaw, _ = body["retailItems"].([]interface{})
	}

	rawBaseAmount, _ := getFloat(body["base_amount"])
	if rawBaseAmount == 0 {
		rawBaseAmount, _ = getFloat(body["baseAmount"])
	}

	// Determine order type
	orderType := "laundry_only"
	if ot, ok := body["order_type"].(string); ok && ot != "" {
		orderType = ot
	} else if ot, ok := body["orderType"].(string); ok && ot != "" {
		orderType = ot
	}
	serviceName, _ := body["service_name"].(string)
	if serviceName == "" {
		serviceName, _ = body["serviceName"].(string)
	}

	// Extract laundry weight & unit price
	weightKg, _ := getFloat(body["weight_kg"])
	if weightKg == 0 {
		weightKg, _ = getFloat(body["weightKg"])
	}
	if weightKg < 0 || weightKg > 1000 || math.IsNaN(weightKg) || math.IsInf(weightKg, 0) {
		utils.RespondError(w, http.StatusBadRequest, "Berat cucian (weight_kg) tidak valid. Harus antara 0 dan 1000 kg.")
		return
	}
	unitPrice, _ := getFloat(body["unit_price"])
	if unitPrice == 0 {
		unitPrice, _ = getFloat(body["unitPrice"])
	}

	// Auto-detect pure retail sale (no laundry services, has retail products, weight 0)
	if orderType != "retail_only" && len(selectedServicesRaw) == 0 && len(retailItemsRaw) > 0 && weightKg == 0 && (rawBaseAmount == 0 || isPureRetailServiceName(serviceName)) {
		orderType = "retail_only"
	}

	// Calculate completion estimate
	estHours := 48
	isExpress, _ := body["is_express"].(bool)
	if !isExpress {
		isExpress, _ = body["isExpress"].(bool)
	}
	if isExpress {
		estHours = 8
	}
	estCompletion := time.Now().Add(time.Duration(estHours) * time.Hour)

	// Options
	ironOption, _ := body["iron_option"].(bool)
	if !ironOption {
		ironOption, _ = body["ironOption"].(bool)
	}
	nameLower := strings.ToLower(serviceName)
	if strings.Contains(nameLower, "setrika") || strings.Contains(nameLower, "gosok") || strings.Contains(nameLower, "iron") {
		ironOption = true
	}

	soapOption, _ := body["soap_option"].(string)
	if soapOption == "" {
		soapOption, _ = body["soapOption"].(string)
		if soapOption == "" {
			soapOption = "bring_own"
		}
	}
	if orderType != "retail_only" && soapOption != "shop_soap" {
		for _, itRaw := range retailItemsRaw {
			if itMap, ok := itRaw.(map[string]interface{}); ok {
				parsed := parseRetailItemPayload(itMap)
				if parsed.Qty > 0 && isSoapRetailName(parsed.ProdName) {
					soapOption = "shop_soap"
					break
				}
			}
		}
	}
	perfumeOption, _ := body["perfume_option"].(string)
	if perfumeOption == "" {
		perfumeOption, _ = body["perfumeOption"].(string)
		if perfumeOption == "" {
			perfumeOption = "standard"
		}
	}
	dropOffType, _ := body["drop_off_type"].(string)
	if dropOffType == "" {
		dropOffType, _ = body["dropOffType"].(string)
	}

	// Deteksi otomatis jika pesanan bertipe Drop-Off / Titip dari nama paket atau rincian layanan
	if orderType == "laundry_only" {
		isDrop := isDropOffText(orderType) || isDropOffText(serviceName)
		if !isDrop {
			for _, sRaw := range selectedServicesRaw {
				if sMap, ok := sRaw.(map[string]interface{}); ok {
					sName, _ := sMap["name"].(string)
					sCat, _ := sMap["category"].(string)
					sCode, _ := sMap["code"].(string)
					sID, _ := sMap["id"].(string)
					if isDropOffText(sName) || isDropOffText(sCat) || isDropOffText(sCode) || isDropOffText(sID) {
						isDrop = true
						break
					}
				}
			}
		}
		if isDrop {
			orderType = "drop_off"
		}
	}

	if dropOffType == "" {
		if orderType == "drop_off" {
			dropOffType = "drop_off"
		} else {
			dropOffType = "customer_drop"
		}
	} else if (dropOffType == "customer_drop" || dropOffType == "none") && orderType == "drop_off" {
		dropOffType = "drop_off"
	}

	productionStatus := "received"
	var completedAtPtr *time.Time
	requestedStatus, _ := body["status"].(string)
	if requestedStatus == "" {
		requestedStatus, _ = body["production_status"].(string)
	}
	if orderType == "retail_only" || (requestedStatus == "completed" && len(selectedServicesRaw) == 0 && len(retailItemsRaw) > 0) {
		productionStatus = "completed"
		nowCompleted := time.Now()
		completedAtPtr = &nowCompleted
	}

	if paymentStatus != "unpaid" && isSelfScanQrisMethod(paymentMethod) {
		serviceTypeStr, _ := body["service_type"].(string)
		if serviceTypeStr == "" {
			serviceTypeStr, _ = body["serviceType"].(string)
		}
		dropOffFee, _ := getFloat(body["drop_off_fee"])
		if dropOffFee == 0 {
			dropOffFee, _ = getFloat(body["dropOffFee"])
		}
		expressFee, _ := getFloat(body["express_fee"])
		if expressFee == 0 {
			expressFee, _ = getFloat(body["expressFee"])
		}
		if !isSelfScanQrisEligibleOrder(orderType, serviceName, serviceTypeStr, selectedServicesRaw, retailItemsRaw, expressFee, ironOption, dropOffFee) {
			utils.RespondError(w, http.StatusBadRequest, "Metode pembayaran Scan Qris Sendiri hanya berlaku untuk layanan Cuci basah, Cuci kering, dan/atau Kering saja (tanpa Drop Off, Gosok, Plastik, atau produk retail).")
			return
		}
		// Prevent stale duration-based is_express=true from persisting on regular self-service wash/dry orders
		if expressFee <= 0 {
			isExpress = false
		}
	}

	// Insert order header and capture exact DB created_at timestamp
	var createdAt time.Time
	err = tx.QueryRow(r.Context(), `
		INSERT INTO orders (
			id, invoice_no, tracking_token, customer_id, customer_name, customer_phone, customer_address,
			cashier_id, cashier_name, order_type, production_status, payment_status,
			subtotal, discount_amount, total_amount, amount_paid, change_amount,
			notes, created_at, estimated_completion_at, completed_at,
			payment_method, iron_option, soap_option, perfume_option, drop_off_type, is_express, weight_kg
		) VALUES (
			$1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
			$13, $14, $15, $16, $17, $18, NOW(), $19, $20,
			$21, $22, $23, $24, $25, $26, $27
		)
		RETURNING created_at
	`, orderID, invoiceNo, trackingToken, customerIDPtr, customerName, customerPhone, customerAddress,
		cashierID, cashierName, orderType, productionStatus, paymentStatus,
		subtotal, discount, totalAmount, amountPaid, change,
		notes, estCompletion, completedAtPtr,
		paymentMethod, ironOption, soapOption, perfumeOption, dropOffType, isExpress, weightKg,
	).Scan(&createdAt)
	if err != nil {
		log.Printf("❌ ERROR inserting order header %s: %v", orderID, err)
		utils.RespondError(w, http.StatusInternalServerError, "Gagal membuat nota pesanan: "+err.Error())
		return
	}

	// 4. Save Laundry Services (only for laundry/drop-off orders, NEVER insert fake service row for pure retail)
	if len(selectedServicesRaw) > 0 {
		for _, sRaw := range selectedServicesRaw {
			sMap, ok := sRaw.(map[string]interface{})
			if !ok {
				continue
			}
			sID, _ := sMap["id"].(string)
			sName, _ := sMap["name"].(string)
			if orderType == "retail_only" && isPureRetailServiceName(sName) {
				continue
			}
			sQty, _ := getFloat(sMap["quantity"])
			if sQty == 0 {
				sQty = 1
			}
			sPrice, _ := getFloat(sMap["price"])
			sAmount, _ := getFloat(sMap["amount"])
			if sAmount == 0 {
				sAmount = sQty * sPrice
			}
			pricingModel, _ := sMap["pricingModel"].(string)
			if pricingModel == "" {
				pricingModel, _ = sMap["pricing_model"].(string)
			}
			unit := "paket"
			sLower := strings.ToLower(sName)
			if pricingModel == "per_kg" || strings.Contains(sLower, "/kg") || strings.Contains(sLower, "kilo") || strings.Contains(sLower, " kg") {
				unit = "kg"
				if weightKg > 0 {
					sQty = weightKg
				}
			} else if pricingModel == "per_mesin" {
				unit = "mesin"
			} else if pricingModel == "per_pcs" {
				unit = "pcs"
			}

			itemID := "itm_" + uuid.New().String()
			var validServiceID *string
			if sID != "" {
				var dbServiceID string
				if err := tx.QueryRow(r.Context(), `SELECT id FROM services WHERE id = $1 OR code = $1 LIMIT 1`, sID).Scan(&dbServiceID); err == nil && dbServiceID != "" {
					validServiceID = &dbServiceID
				}
			}

			_, err = tx.Exec(r.Context(), `
				INSERT INTO order_items (id, order_id, item_type, service_id, item_name, qty, unit, unit_price, subtotal)
				VALUES ($1, $2, 'service', $3, $4, $5, $6, $7, $8)
			`, itemID, orderID, validServiceID, sName, sQty, unit, sPrice, sAmount)
			if err != nil {
				log.Printf("❌ ERROR inserting order item in CreateOrder for order %s: %v", orderID, err)
				utils.RespondError(w, http.StatusInternalServerError, "Gagal mencatat rincian paket layanan cucian: "+err.Error())
				return
			}
		}
	} else if serviceName != "" && orderType != "retail_only" && !isPureRetailServiceName(serviceName) {
		baseAmount := rawBaseAmount
		if baseAmount == 0 {
			baseAmount = subtotal
		}
		itemSubtotal := baseAmount
		itemQty := weightKg
		unit := "kg"
		if itemQty == 0 {
			itemQty = 1
			unit = "paket"
		}
		if unitPrice == 0 && itemQty > 0 {
			unitPrice = itemSubtotal / itemQty
		}

		itemID := "itm_" + uuid.New().String()
		_, err = tx.Exec(r.Context(), `
			INSERT INTO order_items (id, order_id, item_type, item_name, qty, unit, unit_price, subtotal)
			VALUES ($1, $2, 'service', $3, $4, $5, $6, $7)
		`, itemID, orderID, serviceName, itemQty, unit, unitPrice, itemSubtotal)
		if err != nil {
			log.Printf("❌ ERROR inserting single service item for order %s: %v", orderID, err)
			utils.RespondError(w, http.StatusInternalServerError, "Gagal mencatat rincian layanan cucian: "+err.Error())
			return
		}
	}

	// 5. Save Retail Items & Deduct Stock
	var calculatedRetailTotal float64
	saleMutationNote := "Penjualan kasir retail"
	if orderType != "retail_only" {
		saleMutationNote = "Tambahan retail nota laundry"
	}

	for _, itRaw := range retailItemsRaw {
		itMap, ok := itRaw.(map[string]interface{})
		if !ok {
			continue
		}
		parsed := parseRetailItemPayload(itMap)
		if parsed.Qty <= 0 {
			continue
		}

		rItemID := "itm_" + uuid.New().String()
		validProdID, unitCostPrice, dbSellPrice := resolveProductTx(r.Context(), tx, parsed.ProdID, parsed.ProdName)
		if parsed.UnitPrice <= 0 && parsed.ItemSubtotal <= 0 && dbSellPrice > 0 {
			parsed.UnitPrice = dbSellPrice
			parsed.ItemSubtotal = parsed.Qty * dbSellPrice
		}

		_, err = tx.Exec(r.Context(), `
			INSERT INTO order_items (id, order_id, item_type, product_id, item_name, qty, unit, unit_cost_price, unit_price, subtotal)
			VALUES ($1, $2, 'product', $3, $4, $5, 'pcs', $6, $7, $8)
		`, rItemID, orderID, validProdID, parsed.ProdName, parsed.Qty, unitCostPrice, parsed.UnitPrice, parsed.ItemSubtotal)
		if err != nil {
			log.Printf("❌ ERROR inserting retail item in CreateOrder for order %s: %v", orderID, err)
			utils.RespondError(w, http.StatusInternalServerError, "Gagal mencatat item retail pesanan: "+err.Error())
			return
		}
		calculatedRetailTotal += parsed.ItemSubtotal

		// Deduct inventory stock & record mutation if product exists in database
		if validProdID != nil {
			var remaining float64
			err = tx.QueryRow(r.Context(), `
				UPDATE products 
				SET current_stock = GREATEST(0, current_stock - $1), updated_at = NOW() 
				WHERE id = $2 
				RETURNING current_stock
			`, parsed.Qty, *validProdID).Scan(&remaining)

			if err == nil {
				_, _ = tx.Exec(r.Context(), `
					INSERT INTO stock_mutations (id, product_id, mutation_type, qty_change, remaining_stock, reference_id, notes, created_by_user_id)
					VALUES ($1, $2, 'out_sale', $3, $4, $5, $6, $7)
				`, uuid.New().String(), *validProdID, -parsed.Qty, remaining, invoiceNo, saleMutationNote, cashierID)
			}
		}
	}

	// 6. Record Payment
	if amountPaid > 0 {
		_, err = tx.Exec(r.Context(), `
			INSERT INTO order_payments (id, order_id, payment_method, amount, received_by_user_id)
			VALUES ($1, $2, $3, $4, $5)
		`, uuid.New().String(), orderID, paymentMethod, amountPaid, cashierID)
		if err != nil {
			utils.RespondError(w, http.StatusInternalServerError, "Gagal mencatat pembayaran pesanan.")
			return
		}
	}

	// 7. Update Customer Statistics (if customer is linked)
	if customerIDPtr != nil && *customerIDPtr != "" {
		_, _ = tx.Exec(r.Context(), `
			UPDATE customers 
			SET total_orders = total_orders + 1, total_spent = total_spent + $1, updated_at = NOW()
			WHERE id = $2
		`, totalAmount, *customerIDPtr)
	}

	if err := tx.Commit(r.Context()); err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal menyelesaikan penyimpanan pesanan.")
		return
	}

	// Trigger automated WhatsApp notification worker for 'received' laundry orders
	if h.WA != nil && customerPhone != "" && orderType != "retail_only" {
		newOrderID := orderID
		utils.SafeGo("whatsapp-received-notification", func() {
			if notifyErr := h.DispatchStatusNotification(newOrderID, "received"); notifyErr != nil {
				log.Printf("⚠️ Background WhatsApp notification failed for order %s (received): %v", newOrderID, notifyErr)
			}
		})
	}

	// Invalidate negative tracking cache so newly created orders can be verified immediately without false 404
	if h.TrackSecurity != nil && h.TrackSecurity.Cache != nil {
		h.TrackSecurity.Cache.InvalidateNegative()
	}

	utils.RespondJSON(w, http.StatusCreated, utils.JSONResponse{
		"id":             orderID,
		"invoice_no":     invoiceNo,
		"tracking_token": trackingToken,
		"tracking_url":   fmt.Sprintf("https://washlylaundry.my.id/track?token=%s", trackingToken),
		"total_amount":   totalAmount,
		"retail_total":   calculatedRetailTotal,
		"order_type":     orderType,
		"status":         productionStatus,
		"payment_status": paymentStatus,
		"created_at":     createdAt,
		"message":        "Pesanan berhasil dibuat.",
	})
}

// UpdateOrderStatus transitions laundry production status and reconciles retail stock on cancel/reactivate
func (h *OrderHandler) UpdateOrderStatus(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	var req struct {
		Status string `json:"status"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Status == "" {
		utils.RespondError(w, http.StatusBadRequest, "Status pesanan tidak valid.")
		return
	}

	tx, err := h.DB.Pool.Begin(r.Context())
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memulai transaksi pembaruan status.")
		return
	}
	defer tx.Rollback(r.Context())

	var oldStatus, invoiceNo string
	err = tx.QueryRow(r.Context(), `SELECT production_status, invoice_no FROM orders WHERE id = $1 FOR UPDATE`, id).Scan(&oldStatus, &invoiceNo)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			utils.RespondError(w, http.StatusNotFound, "Pesanan tidak ditemukan.")
			return
		}
		utils.RespondError(w, http.StatusInternalServerError, "Gagal membaca status pesanan.")
		return
	}

	var query string
	switch req.Status {
	case "completed":
		query = `UPDATE orders SET production_status = $1, completed_at = NOW() WHERE id = $2`
	default:
		query = `UPDATE orders SET production_status = $1 WHERE id = $2`
	}

	if _, err = tx.Exec(r.Context(), query, req.Status, id); err != nil {
		log.Printf("❌ ERROR UpdateOrderStatus id=%s status=%s: %v", id, req.Status, err)
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memperbarui status pesanan: "+err.Error())
		return
	}

	// Reconcile retail stock when canceling or reactivating an order
	if (oldStatus != "canceled" && req.Status == "canceled") || (oldStatus == "canceled" && req.Status != "canceled") {
		currentUser := middleware.GetUserFromContext(r.Context())
		var cashierID *string
		if currentUser != nil {
			cashierID = &currentUser.ID
		}

		prodQtys := make(map[string]float64)
		itemRows, qErr := tx.Query(r.Context(), `
			SELECT COALESCE(oi.product_id, p.id), oi.qty
			FROM order_items oi
			LEFT JOIN LATERAL (
				SELECT id FROM products
				WHERE oi.product_id IS NULL AND LOWER(TRIM(name)) = LOWER(TRIM(oi.item_name))
				ORDER BY is_active DESC, updated_at DESC
				LIMIT 1
			) p ON TRUE
			WHERE oi.order_id = $1
			  AND (LOWER(TRIM(oi.item_type)) IN ('product', 'retail', 'barang', 'produk') OR oi.product_id IS NOT NULL)
			  AND COALESCE(oi.product_id, p.id) IS NOT NULL
		`, id)
		if qErr == nil {
			for itemRows.Next() {
				var pID string
				var q float64
				if sErr := itemRows.Scan(&pID, &q); sErr == nil && pID != "" && q > 0 {
					prodQtys[pID] += q
				}
			}
			itemRows.Close()
		}

		for pid, qty := range prodQtys {
			if req.Status == "canceled" {
				var remaining float64
				if uErr := tx.QueryRow(r.Context(), `
					UPDATE products
					SET current_stock = current_stock + $1, updated_at = NOW()
					WHERE id = $2
					RETURNING current_stock
				`, qty, pid).Scan(&remaining); uErr == nil {
					_, _ = tx.Exec(r.Context(), `
						INSERT INTO stock_mutations (id, product_id, mutation_type, qty_change, remaining_stock, reference_id, notes, created_by_user_id)
						VALUES ($1, $2, 'in', $3, $4, $5, 'Pengembalian stok (pembatalan nota)', $6)
					`, uuid.New().String(), pid, qty, remaining, invoiceNo, cashierID)
				}
			} else {
				var remaining float64
				if uErr := tx.QueryRow(r.Context(), `
					UPDATE products
					SET current_stock = GREATEST(0, current_stock - $1), updated_at = NOW()
					WHERE id = $2
					RETURNING current_stock
				`, qty, pid).Scan(&remaining); uErr == nil {
					_, _ = tx.Exec(r.Context(), `
						INSERT INTO stock_mutations (id, product_id, mutation_type, qty_change, remaining_stock, reference_id, notes, created_by_user_id)
						VALUES ($1, $2, 'out_sale', $3, $4, $5, 'Pengurangan stok (aktivasi ulang nota)', $6)
					`, uuid.New().String(), pid, -qty, remaining, invoiceNo, cashierID)
				}
			}
		}
	}

	if err := tx.Commit(r.Context()); err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal menyimpan perubahan status pesanan.")
		return
	}

	if h.TrackSecurity != nil && h.TrackSecurity.Cache != nil {
		h.TrackSecurity.Cache.InvalidateOrder(id)
	}

	// Trigger automated WhatsApp notification worker safely with panic recovery
	if h.WA != nil {
		orderID := id
		newStatus := req.Status
		utils.SafeGo(fmt.Sprintf("whatsapp-%s-notification", newStatus), func() {
			if notifyErr := h.DispatchStatusNotification(orderID, newStatus); notifyErr != nil {
				log.Printf("⚠️ Background WhatsApp notification failed for order %s (%s): %v", orderID, newStatus, notifyErr)
			}
		})
	}

	utils.RespondJSON(w, http.StatusOK, utils.JSONResponse{
		"message": "Status pesanan berhasil diperbarui.",
		"status":  req.Status,
	})
}

// ResendWANotification manually resends the WhatsApp notification for an order
func (h *OrderHandler) ResendWANotification(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if id == "" {
		utils.RespondError(w, http.StatusBadRequest, "ID pesanan tidak valid.")
		return
	}

	if h.WA == nil {
		utils.RespondError(w, http.StatusServiceUnavailable, "Layanan WhatsApp Gateway tidak aktif.")
		return
	}

	var currentStatus string
	err := h.DB.Pool.QueryRow(r.Context(), "SELECT production_status FROM orders WHERE id = $1", id).Scan(&currentStatus)
	if err != nil || currentStatus == "" {
		currentStatus = "ready"
	}

	if err := h.DispatchStatusNotification(id, currentStatus); err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal mengirim notifikasi WhatsApp: "+err.Error())
		return
	}

	utils.RespondJSON(w, http.StatusOK, utils.JSONResponse{
		"message":  "Notifikasi WhatsApp berhasil dikirim ulang ke pelanggan.",
		"order_id": id,
		"status":   currentStatus,
	})
}

// DispatchReadyNotification formats and sends a ready notification via WAHA worker (backward compatibility)
func (h *OrderHandler) DispatchReadyNotification(orderID string) error {
	return h.DispatchStatusNotification(orderID, "ready")
}

// DispatchStatusNotification formats and sends a configurable status notification via WhatsApp
func (h *OrderHandler) DispatchStatusNotification(orderID string, status string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	// 1. Fetch template for this status from database
	var templateText string
	var isActive bool
	tmplQuery := `SELECT template, is_active FROM notification_templates WHERE status = $1`
	err := h.DB.Pool.QueryRow(ctx, tmplQuery, status).Scan(&templateText, &isActive)
	if err != nil {
		if !errors.Is(err, pgx.ErrNoRows) {
			log.Printf("⚠️ Query notification_templates error for status %s: %v", status, err)
		}
		// Fallback for ready status if template table is empty
		if status == "ready" {
			isActive = true
			templateText = "🧺 *{store_name}* - Cucian Selesai & Siap Diambil! ✨\n\nHalo Kak *{customer_name}*,\nKabar gembira! Pesanan laundry Anda dengan No. Nota *#{invoice_no}* sudah selesai diproses, rapi, dan siap diambil.\n\n📋 *Layanan:* {service_name}\n📦 *Rincian Cucian:* {items}\n💰 *Total Tagihan:* Rp {total_amount}\n💳 *Status Pembayaran:* {payment_status}{rack_location}\n\n📍 *Lokasi Pengambilan:*\n{store_address}\nWhatsApp Toko: {store_phone}\n\nSilakan tunjukkan nomor nota #{invoice_no} kepada kasir saat pengambilan. Terima kasih! 🙏"
		} else {
			return nil
		}
	}

	if !isActive || strings.TrimSpace(templateText) == "" {
		log.Printf("ℹ️ Notification for status '%s' is inactive, skipping WhatsApp dispatch", status)
		return nil
	}

	// 2. Fetch order data
	var customerName, customerPhone, invoiceNo, trackingToken, paymentStatus, notes, rackLocation string
	var totalAmount float64
	orderQuery := `
		SELECT 
			customer_name, customer_phone, invoice_no, COALESCE(tracking_token, ''), payment_status,
			total_amount, COALESCE(notes, ''), COALESCE(rack_location, '')
		FROM orders
		WHERE id = $1
	`
	err = h.DB.Pool.QueryRow(ctx, orderQuery, orderID).Scan(
		&customerName, &customerPhone, &invoiceNo, &trackingToken, &paymentStatus,
		&totalAmount, &notes, &rackLocation,
	)
	if err != nil {
		log.Printf("⚠️ DispatchStatusNotification: Order not found id=%s: %v", orderID, err)
		return err
	}

	if customerPhone == "" {
		log.Printf("⚠️ DispatchStatusNotification: Order id=%s has no phone number", orderID)
		return fmt.Errorf("nomor telepon customer tidak tersedia")
	}

	// 3. Fetch store profile with graceful fallback
	var storeName, storePhone, storeAddress string
	storeQuery := `SELECT store_name, COALESCE(phone, ''), COALESCE(address, '') FROM store_profile LIMIT 1`
	if storeErr := h.DB.Pool.QueryRow(ctx, storeQuery).Scan(&storeName, &storePhone, &storeAddress); storeErr != nil {
		if !errors.Is(storeErr, pgx.ErrNoRows) {
			log.Printf("⚠️ Query store_profile warning for order %s: %v", orderID, storeErr)
		}
		storeName = "Washly Laundry"
	}
	if storeName == "" {
		storeName = "Washly Laundry"
	}

	// 4. Fetch items and detect primary service name (respecting selected service)
	var itemsLines []string
	var primaryServiceName string
	rows, err := h.DB.Pool.Query(ctx, "SELECT item_name, qty, unit, item_type FROM order_items WHERE order_id = $1 ORDER BY item_type DESC, id ASC", orderID)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var name, unit, itemType string
			var qty float64
			if err := rows.Scan(&name, &qty, &unit, &itemType); err == nil {
				itemsLines = append(itemsLines, fmt.Sprintf("• %s (%.1f %s)", name, qty, unit))
				if primaryServiceName == "" && itemType == "service" {
					primaryServiceName = name
				}
			}
		}
	}

	itemsText := ""
	if len(itemsLines) > 0 {
		itemsText = "\n" + strings.Join(itemsLines, "\n")
		if primaryServiceName == "" {
			primaryServiceName = itemsLines[0]
		}
	} else {
		itemsText = "\n• Layanan Laundry"
		primaryServiceName = "Layanan Laundry"
	}

	paymentLabel := "⏳ Belum Lunas"
	if paymentStatus == "paid" {
		paymentLabel = "✅ Lunas"
	} else if paymentStatus == "partial" {
		paymentLabel = "⏳ Sebagian"
	}

	rackText := ""
	if rackLocation != "" {
		rackText = fmt.Sprintf("\n📍 *Nomor Rak/Lemari:* %s", rackLocation)
	}

	statusNames := map[string]string{
		"received":  "Pesanan Masuk / Diterima",
		"washing":   "Sedang Dicuci (Washing)",
		"drying":    "Sedang Dikeringkan (Drying)",
		"ironing":   "Sedang Disetrika (Ironing)",
		"ready":     "Siap Diambil (Ready)",
		"completed": "Selesai / Sudah Diambil",
		"canceled":  "Dibatalkan",
	}
	statusLabel := statusNames[status]
	if statusLabel == "" {
		statusLabel = status
	}

	trackingURL := fmt.Sprintf("https://washlylaundry.my.id/track?token=%s", trackingToken)
	if trackingToken == "" {
		trackingURL = fmt.Sprintf("https://washlylaundry.my.id/track?nota=%s", invoiceNo)
	}

	// 5. Replace placeholders
	message := FormatNotificationMessage(templateText, NotificationTemplateParams{
		CustomerName:  customerName,
		InvoiceNo:     invoiceNo,
		StoreName:     storeName,
		StorePhone:    storePhone,
		StoreAddress:  storeAddress,
		StatusName:    statusLabel,
		ServiceName:   primaryServiceName,
		ItemsText:     itemsText,
		TotalAmount:   totalAmount,
		PaymentStatus: paymentLabel,
		RackLocation:  rackText,
		TrackingURL:   trackingURL,
		Notes:         notes,
	})

	if err := h.WA.SendTextMessage(ctx, customerPhone, message); err != nil {
		log.Printf("⚠️ DispatchStatusNotification failed for order %s (%s) status=%s: %v", orderID, customerPhone, status, err)
		return err
	}

	if status == "ready" {
		updateQuery := `UPDATE orders SET wa_notification_sent = TRUE, wa_notification_sent_at = NOW() WHERE id = $1`
		_, _ = h.DB.Pool.Exec(ctx, updateQuery, orderID)
	}
	log.Printf("✅ DispatchStatusNotification [%s] sent successfully for order %s to %s", status, orderID, customerPhone)
	return nil
}

// UpdateOrderPayment records payments and updates order payment status
func (h *OrderHandler) UpdateOrderPayment(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	var rawBody map[string]interface{}
	if err := json.NewDecoder(r.Body).Decode(&rawBody); err != nil {
		utils.RespondError(w, http.StatusBadRequest, "Format pembayaran tidak valid.")
		return
	}

	paymentStatus, _ := rawBody["payment_status"].(string)
	if paymentStatus == "" {
		paymentStatus, _ = rawBody["paymentStatus"].(string)
		if paymentStatus == "" {
			paymentStatus = "paid"
		}
	}

	paymentMethod, _ := rawBody["payment_method"].(string)
	if paymentMethod == "" {
		paymentMethod, _ = rawBody["paymentMethod"].(string)
		if paymentMethod == "" {
			paymentMethod = "cash"
		}
	}
	paymentMethod = normalizePaymentMethod(paymentMethod)
	if paymentMethod == "" {
		paymentMethod = "cash"
	}

	if paymentStatus != "unpaid" && isSelfScanQrisMethod(paymentMethod) {
		eligible, eligErr := isSelfScanQrisEligibleFromDB(r.Context(), h.DB, id)
		if eligErr != nil {
			utils.RespondError(w, http.StatusNotFound, "Pesanan tidak ditemukan.")
			return
		}
		if !eligible {
			utils.RespondError(w, http.StatusBadRequest, "Metode pembayaran Scan Qris Sendiri hanya berlaku untuk layanan Cuci basah, Cuci kering, dan/atau Kering saja (tanpa Drop Off, Gosok, Plastik, atau produk retail).")
			return
		}
	}

	amountPaid, _ := getFloat(rawBody["amount_paid"])
	if amountPaid == 0 {
		amountPaid, _ = getFloat(rawBody["amountPaid"])
	}
	change, _ := getFloat(rawBody["change"])
	if change == 0 {
		change, _ = getFloat(rawBody["change_amount"])
	}

	currentUser := middleware.GetUserFromContext(r.Context())
	var cashierID *string
	if currentUser != nil {
		cashierID = &currentUser.ID
	}

	_, err := h.DB.Pool.Exec(r.Context(), `
		UPDATE orders 
		SET payment_status = $1, amount_paid = amount_paid + $2, change_amount = $3, payment_method = $4
		WHERE id = $5
	`, paymentStatus, amountPaid, change, paymentMethod, id)

	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memperbarui status pembayaran.")
		return
	}

	if amountPaid > 0 {
		_, _ = h.DB.Pool.Exec(r.Context(), `
			INSERT INTO order_payments (id, order_id, payment_method, amount, received_by_user_id)
			VALUES ($1, $2, $3, $4, $5)
		`, uuid.New().String(), id, paymentMethod, amountPaid, cashierID)
	}

	if h.TrackSecurity != nil && h.TrackSecurity.Cache != nil {
		h.TrackSecurity.Cache.InvalidateOrder(id)
	}

	utils.RespondJSON(w, http.StatusOK, utils.JSONResponse{
		"message":        "Pembayaran berhasil disimpan.",
		"payment_status": paymentStatus,
		"payment_method": paymentMethod,
	})
}

// UpdateOrder handles updating an existing order's customer, items, weight, notes, and payment (Tetap 1 Nota)
func (h *OrderHandler) UpdateOrder(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	var body map[string]interface{}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		utils.RespondError(w, http.StatusBadRequest, "Payload pesanan tidak valid.")
		return
	}

	var existingInvoiceNo, existingStatus, existingOrderType, existingSoapOption string
	err := h.DB.Pool.QueryRow(r.Context(), `SELECT invoice_no, production_status, order_type, COALESCE(soap_option, 'bring_own') FROM orders WHERE id = $1`, id).Scan(&existingInvoiceNo, &existingStatus, &existingOrderType, &existingSoapOption)
	if err != nil {
		utils.RespondError(w, http.StatusNotFound, "Pesanan tidak ditemukan.")
		return
	}

	selectedServicesRaw, hasServices := body["selected_services"].([]interface{})
	if !hasServices {
		selectedServicesRaw, hasServices = body["selectedServices"].([]interface{})
	}
	retailItemsRaw, hasRetail := body["retail_items"].([]interface{})
	if !hasRetail {
		retailItemsRaw, hasRetail = body["retailItems"].([]interface{})
	}

	customerName, _ := body["customer_name"].(string)
	if customerName == "" {
		customerName, _ = body["customerName"].(string)
	}
	customerPhone, _ := body["customer_phone"].(string)
	if customerPhone == "" {
		customerPhone, _ = body["customerPhone"].(string)
	}
	customerAddress, _ := body["customer_address"].(string)
	if customerAddress == "" {
		customerAddress, _ = body["customerAddress"].(string)
	}
	notes, _ := body["notes"].(string)
	weightKg, _ := getFloat(body["weight_kg"])
	if weightKg == 0 {
		weightKg, _ = getFloat(body["weightKg"])
	}
	orderType, _ := body["order_type"].(string)
	if orderType == "" {
		orderType, _ = body["orderType"].(string)
		if orderType == "" {
			if existingOrderType != "" {
				orderType = existingOrderType
			} else {
				orderType = "laundry_only"
			}
		}
	}
	if hasServices && len(selectedServicesRaw) == 0 && hasRetail && len(retailItemsRaw) > 0 && weightKg == 0 {
		orderType = "retail_only"
	}

	dropOffType, _ := body["drop_off_type"].(string)
	if dropOffType == "" {
		dropOffType, _ = body["dropOffType"].(string)
		if dropOffType == "" {
			if orderType == "drop_off" {
				dropOffType = "store_drop"
			} else {
				dropOffType = "customer_drop"
			}
		}
	}
	isExpress, _ := body["is_express"].(bool)
	if !isExpress {
		isExpress, _ = body["isExpress"].(bool)
	}
	ironOption, _ := body["iron_option"].(bool)
	if !ironOption {
		ironOption, _ = body["ironOption"].(bool)
	}
	soapOption, _ := body["soap_option"].(string)
	if soapOption == "" {
		soapOption, _ = body["soapOption"].(string)
	}
	if soapOption == "" {
		if hasRetail {
			hasSoapItem := false
			for _, itRaw := range retailItemsRaw {
				if itMap, ok := itRaw.(map[string]interface{}); ok {
					parsed := parseRetailItemPayload(itMap)
					if parsed.Qty > 0 && isSoapRetailName(parsed.ProdName) {
						hasSoapItem = true
						break
					}
				}
			}
			if hasSoapItem {
				soapOption = "shop_soap"
			} else if existingSoapOption != "" {
				soapOption = existingSoapOption
			} else {
				soapOption = "bring_own"
			}
		} else if existingSoapOption != "" {
			soapOption = existingSoapOption
		} else {
			soapOption = "bring_own"
		}
	}

	subtotal, _ := getFloat(body["subtotal"])
	discount, _ := getFloat(body["discount"])
	if discount == 0 {
		discount, _ = getFloat(body["discount_amount"])
	}
	totalAmount, _ := getFloat(body["total_amount"])
	if totalAmount == 0 {
		totalAmount, _ = getFloat(body["totalAmount"])
	}
	if totalAmount == 0 && subtotal > 0 {
		totalAmount = subtotal - discount
		if totalAmount < 0 {
			totalAmount = 0
		}
	}
	amountPaid, _ := getFloat(body["amount_paid"])
	if amountPaid == 0 {
		amountPaid, _ = getFloat(body["amountPaid"])
	}
	change, _ := getFloat(body["change"])
	if change == 0 {
		change, _ = getFloat(body["change_amount"])
	}

	paymentMethod, _ := body["payment_method"].(string)
	if paymentMethod == "" {
		paymentMethod, _ = body["paymentMethod"].(string)
	}
	paymentMethod = normalizePaymentMethod(paymentMethod)

	paymentStatus, _ := body["payment_status"].(string)
	if paymentStatus == "" {
		paymentStatus, _ = body["paymentStatus"].(string)
		if paymentStatus == "" {
			if amountPaid >= totalAmount && totalAmount > 0 {
				paymentStatus = "paid"
			} else {
				paymentStatus = "unpaid"
			}
		}
	}
	if paymentStatus == "unpaid" {
		paymentMethod = ""
	} else if isSelfScanQrisMethod(paymentMethod) {
		dropOffFee, _ := getFloat(body["drop_off_fee"])
		if dropOffFee == 0 {
			dropOffFee, _ = getFloat(body["dropOffFee"])
		}
		expressFee, _ := getFloat(body["express_fee"])
		if expressFee == 0 {
			expressFee, _ = getFloat(body["expressFee"])
		}
		var eligible bool
		if expressFee > 0 {
			eligible = false
		} else if hasServices {
			svcNameStr, _ := body["service_name"].(string)
			if svcNameStr == "" {
				svcNameStr, _ = body["serviceName"].(string)
			}
			svcTypeStr, _ := body["service_type"].(string)
			if svcTypeStr == "" {
				svcTypeStr, _ = body["serviceType"].(string)
			}
			eligible = isSelfScanQrisEligibleOrder(orderType, svcNameStr, svcTypeStr, selectedServicesRaw, retailItemsRaw, expressFee, ironOption, dropOffFee)
			if eligible && !hasRetail {
				var existingRetailCount int
				_ = h.DB.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM order_items WHERE order_id = $1 AND item_type = 'product' AND qty > 0`, id).Scan(&existingRetailCount)
				if existingRetailCount > 0 {
					eligible = false
				}
			}
		} else {
			dbElig, dbErr := isSelfScanQrisEligibleFromDB(r.Context(), h.DB, id)
			eligible = dbErr == nil && dbElig
			if eligible && hasRetail {
				for _, itRaw := range retailItemsRaw {
					if itMap, ok := itRaw.(map[string]interface{}); ok {
						if parseRetailItemPayload(itMap).Qty > 0 {
							eligible = false
							break
						}
					}
				}
			}
		}
		if !eligible {
			utils.RespondError(w, http.StatusBadRequest, "Metode pembayaran Scan Qris Sendiri hanya berlaku untuk layanan Cuci basah, Cuci kering, dan/atau Kering saja (tanpa Drop Off, Gosok, Plastik, atau produk retail).")
			return
		}
		if expressFee <= 0 {
			isExpress = false
		}
	}

	tx, err := h.DB.Pool.Begin(r.Context())
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memulai transaksi database.")
		return
	}
	defer tx.Rollback(r.Context())

	// Update order header
	_, err = tx.Exec(r.Context(), `
		UPDATE orders SET
			customer_name = $1,
			customer_phone = $2,
			customer_address = $3,
			order_type = $4,
			payment_status = $5,
			payment_method = $6,
			subtotal = $7,
			discount_amount = $8,
			total_amount = $9,
			amount_paid = $10,
			change_amount = $11,
			notes = $12,
			iron_option = $13,
			drop_off_type = $14,
			is_express = $15,
			weight_kg = $16,
			soap_option = $17
		WHERE id = $18
	`, customerName, customerPhone, customerAddress, orderType, paymentStatus, paymentMethod,
		subtotal, discount, totalAmount, amountPaid, change, notes, ironOption, dropOffType, isExpress, weightKg, soapOption, id)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memperbarui header pesanan: "+err.Error())
		return
	}

	var updatedRetailTotal float64

	if hasServices || hasRetail {
		// 1. Reconcile retail product stock mutations if retail items were submitted on a non-canceled order
		if hasRetail && existingStatus != "canceled" {
			oldProdQtys := make(map[string]float64)
			prevRows, qErr := tx.Query(r.Context(), `
				SELECT COALESCE(oi.product_id, p.id), oi.qty
				FROM order_items oi
				LEFT JOIN LATERAL (
					SELECT id FROM products
					WHERE oi.product_id IS NULL AND LOWER(TRIM(name)) = LOWER(TRIM(oi.item_name))
					ORDER BY is_active DESC, updated_at DESC
					LIMIT 1
				) p ON TRUE
				WHERE oi.order_id = $1
				  AND (LOWER(TRIM(oi.item_type)) IN ('product', 'retail', 'barang', 'produk') OR oi.product_id IS NOT NULL)
				  AND COALESCE(oi.product_id, p.id) IS NOT NULL
			`, id)
			if qErr == nil {
				for prevRows.Next() {
					var pID string
					var q float64
					if sErr := prevRows.Scan(&pID, &q); sErr == nil && pID != "" {
						oldProdQtys[pID] += q
					}
				}
				prevRows.Close()
			}

			newProdQtys := make(map[string]float64)
			for _, itRaw := range retailItemsRaw {
				itMap, ok := itRaw.(map[string]interface{})
				if !ok {
					continue
				}
				parsed := parseRetailItemPayload(itMap)
				if parsed.Qty > 0 {
					if dbProdID, _, _ := resolveProductTx(r.Context(), tx, parsed.ProdID, parsed.ProdName); dbProdID != nil && *dbProdID != "" {
						newProdQtys[*dbProdID] += parsed.Qty
					}
				}
			}

			currentUser := middleware.GetUserFromContext(r.Context())
			var cashierID *string
			if currentUser != nil {
				cashierID = &currentUser.ID
			}

			allProdIDs := make(map[string]bool)
			for pid := range oldProdQtys {
				allProdIDs[pid] = true
			}
			for pid := range newProdQtys {
				allProdIDs[pid] = true
			}

			for pid := range allProdIDs {
				oldQ := oldProdQtys[pid]
				newQ := newProdQtys[pid]
				diff := newQ - oldQ
				if diff > 0 {
					var remaining float64
					err := tx.QueryRow(r.Context(), `
						UPDATE products 
						SET current_stock = GREATEST(0, current_stock - $1), updated_at = NOW() 
						WHERE id = $2 
						RETURNING current_stock
					`, diff, pid).Scan(&remaining)
					if err == nil {
						_, _ = tx.Exec(r.Context(), `
							INSERT INTO stock_mutations (id, product_id, mutation_type, qty_change, remaining_stock, reference_id, notes, created_by_user_id)
							VALUES ($1, $2, 'out_sale', $3, $4, $5, $6, $7)
						`, uuid.New().String(), pid, -diff, remaining, existingInvoiceNo, "Penambahan item retail via Edit Nota", cashierID)
					}
				} else if diff < 0 {
					returnQty := -diff
					var remaining float64
					err := tx.QueryRow(r.Context(), `
						UPDATE products 
						SET current_stock = current_stock + $1, updated_at = NOW() 
						WHERE id = $2 
						RETURNING current_stock
					`, returnQty, pid).Scan(&remaining)
					if err == nil {
						_, _ = tx.Exec(r.Context(), `
							INSERT INTO stock_mutations (id, product_id, mutation_type, qty_change, remaining_stock, reference_id, notes, created_by_user_id)
							VALUES ($1, $2, 'in', $3, $4, $5, $6, $7)
						`, uuid.New().String(), pid, returnQty, remaining, existingInvoiceNo, "Pengembalian item retail via Edit Nota", cashierID)
					}
				}
			}
		}

		// Scoped replacement of service items and/or product items without wiping unrelated item types
		if hasServices {
			if _, err = tx.Exec(r.Context(), `DELETE FROM order_items WHERE order_id = $1 AND item_type = 'service'`, id); err != nil {
				utils.RespondError(w, http.StatusInternalServerError, "Gagal memperbarui rincian layanan pesanan: "+err.Error())
				return
			}
			for _, sRaw := range selectedServicesRaw {
				sMap, ok := sRaw.(map[string]interface{})
				if !ok {
					continue
				}
				sID, _ := sMap["id"].(string)
				sName, _ := sMap["name"].(string)
				if orderType == "retail_only" && isPureRetailServiceName(sName) {
					continue
				}
				sQty, _ := getFloat(sMap["quantity"])
				if sQty == 0 {
					sQty = 1
				}
				sPrice, _ := getFloat(sMap["price"])
				sAmount, _ := getFloat(sMap["amount"])
				if sAmount == 0 {
					sAmount = sQty * sPrice
				}
				pricingModel, _ := sMap["pricingModel"].(string)
				if pricingModel == "" {
					pricingModel, _ = sMap["pricing_model"].(string)
				}
				unit := "paket"
				sLower := strings.ToLower(sName)
				if pricingModel == "per_kg" || strings.Contains(sLower, "/kg") || strings.Contains(sLower, "kilo") || strings.Contains(sLower, " kg") {
					unit = "kg"
					if weightKg > 0 {
						sQty = weightKg
					}
				} else if pricingModel == "per_mesin" {
					unit = "mesin"
				} else if pricingModel == "per_pcs" {
					unit = "pcs"
				}

				itemID := "itm_" + uuid.New().String()
				var validServiceID *string
				if sID != "" {
					var dbServiceID string
					if err := tx.QueryRow(r.Context(), `SELECT id FROM services WHERE id = $1 OR code = $1 LIMIT 1`, sID).Scan(&dbServiceID); err == nil && dbServiceID != "" {
						validServiceID = &dbServiceID
					}
				}

				_, err = tx.Exec(r.Context(), `
					INSERT INTO order_items (id, order_id, item_type, service_id, item_name, qty, unit, unit_price, subtotal)
					VALUES ($1, $2, 'service', $3, $4, $5, $6, $7, $8)
				`, itemID, id, validServiceID, sName, sQty, unit, sPrice, sAmount)
				if err != nil {
					utils.RespondError(w, http.StatusInternalServerError, "Gagal menyimpan rincian layanan pesanan: "+err.Error())
					return
				}
			}
		}

		if hasRetail {
			if _, err = tx.Exec(r.Context(), `DELETE FROM order_items WHERE order_id = $1 AND item_type = 'product'`, id); err != nil {
				utils.RespondError(w, http.StatusInternalServerError, "Gagal memperbarui item retail pesanan: "+err.Error())
				return
			}
			for _, itRaw := range retailItemsRaw {
				itMap, ok := itRaw.(map[string]interface{})
				if !ok {
					continue
				}
				parsed := parseRetailItemPayload(itMap)
				if parsed.Qty <= 0 {
					continue
				}

				rItemID := "itm_" + uuid.New().String()
				validProdID, unitCostPrice, dbSellPrice := resolveProductTx(r.Context(), tx, parsed.ProdID, parsed.ProdName)
				if parsed.UnitPrice <= 0 && parsed.ItemSubtotal <= 0 && dbSellPrice > 0 {
					parsed.UnitPrice = dbSellPrice
					parsed.ItemSubtotal = parsed.Qty * dbSellPrice
				}
				_, err = tx.Exec(r.Context(), `
					INSERT INTO order_items (id, order_id, item_type, product_id, item_name, qty, unit, unit_cost_price, unit_price, subtotal)
					VALUES ($1, $2, 'product', $3, $4, $5, 'pcs', $6, $7, $8)
				`, rItemID, id, validProdID, parsed.ProdName, parsed.Qty, unitCostPrice, parsed.UnitPrice, parsed.ItemSubtotal)
				if err != nil {
					utils.RespondError(w, http.StatusInternalServerError, "Gagal menyimpan item retail pesanan: "+err.Error())
					return
				}
				updatedRetailTotal += parsed.ItemSubtotal
			}
		}
	}

	if !hasRetail {
		_ = tx.QueryRow(r.Context(), `
			SELECT COALESCE(SUM(CASE WHEN subtotal > 0 THEN subtotal ELSE qty * unit_price END), 0)
			FROM order_items
			WHERE order_id = $1 AND item_type = 'product' AND qty > 0
		`, id).Scan(&updatedRetailTotal)
	}

	if err := tx.Commit(r.Context()); err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal mengonfirmasi perubahan pesanan.")
		return
	}

	if h.TrackSecurity != nil && h.TrackSecurity.Cache != nil {
		h.TrackSecurity.Cache.InvalidateOrder(id)
	}

	utils.RespondJSON(w, http.StatusOK, utils.JSONResponse{
		"message":        "Pesanan berhasil diperbarui.",
		"id":             id,
		"invoice_no":     existingInvoiceNo,
		"order_type":     orderType,
		"payment_status": paymentStatus,
		"payment_method": paymentMethod,
		"total_amount":   totalAmount,
		"subtotal":       subtotal,
		"retail_total":   updatedRetailTotal,
		"weight_kg":      weightKg,
	})
}

func (h *OrderHandler) DeleteOrder(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")

	tx, err := h.DB.Pool.Begin(r.Context())
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memulai transaksi hapus pesanan.")
		return
	}
	defer tx.Rollback(r.Context())

	var existingStatus, existingInvoiceNo string
	err = tx.QueryRow(r.Context(), `SELECT production_status, invoice_no FROM orders WHERE id = $1 FOR UPDATE`, id).Scan(&existingStatus, &existingInvoiceNo)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			utils.RespondError(w, http.StatusNotFound, "Pesanan tidak ditemukan.")
			return
		}
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memeriksa pesanan yang akan dihapus.")
		return
	}

	// Restore retail product stock if deleting an active (non-canceled) order
	if existingStatus != "canceled" {
		currentUser := middleware.GetUserFromContext(r.Context())
		var cashierID *string
		if currentUser != nil {
			cashierID = &currentUser.ID
		}

		prodQtys := make(map[string]float64)
		itemRows, qErr := tx.Query(r.Context(), `
			SELECT COALESCE(oi.product_id, p.id), oi.qty
			FROM order_items oi
			LEFT JOIN LATERAL (
				SELECT id FROM products
				WHERE oi.product_id IS NULL AND LOWER(TRIM(name)) = LOWER(TRIM(oi.item_name))
				ORDER BY is_active DESC, updated_at DESC
				LIMIT 1
			) p ON TRUE
			WHERE oi.order_id = $1
			  AND (LOWER(TRIM(oi.item_type)) IN ('product', 'retail', 'barang', 'produk') OR oi.product_id IS NOT NULL)
			  AND COALESCE(oi.product_id, p.id) IS NOT NULL
		`, id)
		if qErr == nil {
			for itemRows.Next() {
				var pID string
				var q float64
				if sErr := itemRows.Scan(&pID, &q); sErr == nil && pID != "" && q > 0 {
					prodQtys[pID] += q
				}
			}
			itemRows.Close()
		}

		for pid, qty := range prodQtys {
			var remaining float64
			if uErr := tx.QueryRow(r.Context(), `
				UPDATE products
				SET current_stock = current_stock + $1, updated_at = NOW()
				WHERE id = $2
				RETURNING current_stock
			`, qty, pid).Scan(&remaining); uErr == nil {
				_, _ = tx.Exec(r.Context(), `
					INSERT INTO stock_mutations (id, product_id, mutation_type, qty_change, remaining_stock, reference_id, notes, created_by_user_id)
					VALUES ($1, $2, 'in', $3, $4, $5, 'Pengembalian stok (hapus nota)', $6)
				`, uuid.New().String(), pid, qty, remaining, existingInvoiceNo, cashierID)
			}
		}
	}

	if _, err = tx.Exec(r.Context(), `DELETE FROM orders WHERE id = $1`, id); err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal menghapus pesanan.")
		return
	}

	if err := tx.Commit(r.Context()); err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal menyelesaikan penghapusan pesanan.")
		return
	}

	if h.TrackSecurity != nil && h.TrackSecurity.Cache != nil {
		h.TrackSecurity.Cache.InvalidateOrder(id)
	}
	utils.RespondJSON(w, http.StatusOK, utils.JSONResponse{"message": "Pesanan berhasil dihapus."})
}

// GetDashboardSummary aggregates real-time financials for the dashboard overview
func (h *OrderHandler) GetDashboardSummary(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-cache, no-store, must-revalidate")
	w.Header().Set("Pragma", "no-cache")

	var (
		todayRev, monthRev, cashRev, qrisRev, selfScanQrisRev, transferRev float64
		todayKg, monthKg                                                   float64
		todayExp, monthExp                               float64
		activeCount, readyCount, unpaidCount             int
		unpaidTotal                                      float64
		lowStockCount                                    int
		todayDropCount, monthDropCount                   int
		todayDropRev, monthDropRev                       float64
		activeDropCount                                  int
		activeDropRev                                    float64
		todayRetailRev, monthRetailRev                   float64
		todayRetailQty, monthRetailQty                   float64
		todayUnpaidRev                                   float64
		totalRetailRev, totalRetailQty                   float64
		todayRetailExp, totalRetailExp                   float64
	)

	query := `
		WITH bounds AS (
			SELECT 
				(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date AS today_date,
				((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date)::timestamp AT TIME ZONE 'Asia/Jakarta' AS today_start,
				(((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date + INTERVAL '1 day'))::timestamp AT TIME ZONE 'Asia/Jakarta' AS today_end,
				(DATE_TRUNC('month', CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta'))::date AS month_start_date,
				(DATE_TRUNC('month', CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta') + INTERVAL '1 month')::date AS month_end_date,
				(DATE_TRUNC('month', CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta'))::timestamp AT TIME ZONE 'Asia/Jakarta' AS month_start,
				(DATE_TRUNC('month', CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta') + INTERVAL '1 month')::timestamp AT TIME ZONE 'Asia/Jakarta' AS month_end,
				GREATEST(
					(SELECT MAX(created_at) FROM drop_off_withdrawals),
					'2026-11-28 00:00:00+07'::timestamptz
				) AS last_dropoff_withdrawal_at
		)
		SELECT 
			-- 1. Today's gross revenue (omset): total_amount of all non-canceled orders today (WIB timezone, index-friendly range)
			COALESCE(
				(SELECT SUM(o.total_amount) FROM orders o, bounds b WHERE o.created_at >= b.today_start AND o.created_at < b.today_end AND o.production_status != 'canceled'),
				0
			),
			-- 2. Monthly gross revenue (omset)
			COALESCE(
				(SELECT SUM(o.total_amount) FROM orders o, bounds b WHERE o.created_at >= b.month_start AND o.created_at < b.month_end AND o.production_status != 'canceled'),
				0
			),
			-- 3. Cash collected today (from today's orders, strictly excluding QRIS & Scan Qris Sendiri)
			COALESCE(
				(SELECT SUM(LEAST(o.total_amount, CASE WHEN o.payment_status = 'paid' AND (o.amount_paid IS NULL OR o.amount_paid = 0) THEN o.total_amount ELSE COALESCE(o.amount_paid, 0) END)) 
				 FROM orders o, bounds b 
				 WHERE o.created_at >= b.today_start AND o.created_at < b.today_end AND o.production_status != 'canceled' 
				   AND NOT (LOWER(COALESCE(o.payment_method, '')) LIKE '%qris%')),
				0
			),
			-- 4. Store QRIS collected today (strictly excluding Scan Qris Sendiri)
			COALESCE(
				(SELECT SUM(LEAST(o.total_amount, CASE WHEN o.payment_status = 'paid' AND (o.amount_paid IS NULL OR o.amount_paid = 0) THEN o.total_amount ELSE COALESCE(o.amount_paid, 0) END)) 
				 FROM orders o, bounds b 
				 WHERE o.created_at >= b.today_start AND o.created_at < b.today_end AND o.production_status != 'canceled' 
				   AND LOWER(COALESCE(o.payment_method, '')) LIKE '%qris%'
				   AND NOT (LOWER(COALESCE(o.payment_method, '')) LIKE '%sendiri%' OR LOWER(COALESCE(o.payment_method, '')) LIKE '%self%')),
				0
			),
			-- 5. Transfer collected today (deprecated/removed, always 0)
			0::numeric,
			-- 6. Today kg washed (excluding canceled): ONLY items with unit = 'kg' or order.weight_kg
			COALESCE(
				(SELECT SUM(CASE 
					WHEN o.weight_kg > 0 THEN o.weight_kg 
					ELSE COALESCE((SELECT SUM(oi.qty) FROM order_items oi WHERE oi.order_id = o.id AND LOWER(oi.unit) = 'kg'), 0) 
				 END) 
				 FROM orders o, bounds b 
				 WHERE o.created_at >= b.today_start AND o.created_at < b.today_end 
				   AND o.production_status != 'canceled'),
				0
			),
			-- 7. Monthly kg washed (excluding canceled): ONLY items with unit = 'kg' or order.weight_kg
			COALESCE(
				(SELECT SUM(CASE 
					WHEN o.weight_kg > 0 THEN o.weight_kg 
					ELSE COALESCE((SELECT SUM(oi.qty) FROM order_items oi WHERE oi.order_id = o.id AND LOWER(oi.unit) = 'kg'), 0) 
				 END) 
				 FROM orders o, bounds b 
				 WHERE o.created_at >= b.month_start AND o.created_at < b.month_end
				   AND o.production_status != 'canceled'),
				0
			),
			-- 8. Active orders count (exclude pure retail orders)
			(SELECT COUNT(*) FROM orders WHERE production_status IN ('received', 'washing', 'drying', 'ironing') AND COALESCE(order_type, '') != 'retail_only'),
			-- 9. Ready orders count
			(SELECT COUNT(*) FROM orders WHERE production_status = 'ready'),
			-- 10. Unpaid orders count (all active receivables, excluding canceled)
			(SELECT COUNT(*) FROM orders WHERE production_status != 'canceled' AND payment_status IN ('unpaid', 'partial') AND total_amount > amount_paid),
			-- 11. Unpaid total amount (all active receivables)
			COALESCE(
				(SELECT SUM(total_amount - amount_paid) FROM orders WHERE production_status != 'canceled' AND payment_status IN ('unpaid', 'partial') AND total_amount > amount_paid),
				0
			),
			-- 12. Low stock items count
			(SELECT COUNT(*) FROM products WHERE is_active = TRUE AND current_stock <= min_stock_alert),
			-- 13. Today's expenses (exact WIB calendar date, avoids UTC timestamptz::date shift bug)
			COALESCE((SELECT SUM(amount) FROM expenses, bounds b WHERE date = b.today_date), 0),
			-- 14. Monthly expenses (exact WIB calendar month)
			COALESCE((SELECT SUM(amount) FROM expenses, bounds b WHERE date >= b.month_start_date AND date < b.month_end_date), 0),
			-- 15. Today drop off count (excluding canceled)
			COALESCE((
				SELECT COUNT(DISTINCT o.id)
				FROM orders o
				JOIN order_items oi ON oi.order_id = o.id, bounds b
				LEFT JOIN services s ON (oi.service_id = s.id OR oi.service_id = s.code)
				WHERE o.created_at >= b.today_start AND o.created_at < b.today_end
				  AND o.production_status != 'canceled'
				  AND oi.item_type != 'product'
				  AND (
					LOWER(oi.item_name) LIKE '%drop%' OR oi.item_name ~* '\m(titip[a-z]*)\M' OR
					LOWER(COALESCE(s.name, '')) LIKE '%drop%' OR COALESCE(s.name, '') ~* '\m(titip[a-z]*)\M' OR
					LOWER(COALESCE(s.category, '')) LIKE '%drop%' OR COALESCE(s.category, '') ~* '\m(titip[a-z]*)\M' OR
					LOWER(COALESCE(s.code, '')) LIKE '%drop%' OR COALESCE(s.code, '') ~* '\m(titip[a-z]*)\M'
				  )
			)), 0),
			-- 16. Today drop off revenue (excluding canceled - only sums valid drop off service items)
			COALESCE((
				SELECT SUM(oi.subtotal)
				FROM order_items oi
				JOIN orders o ON oi.order_id = o.id, bounds b
				LEFT JOIN services s ON (oi.service_id = s.id OR oi.service_id = s.code)
				WHERE o.created_at >= b.today_start AND o.created_at < b.today_end
				  AND o.production_status != 'canceled'
				  AND oi.item_type != 'product'
				  AND (
					LOWER(oi.item_name) LIKE '%drop%' OR oi.item_name ~* '\m(titip[a-z]*)\M' OR
					LOWER(COALESCE(s.name, '')) LIKE '%drop%' OR COALESCE(s.name, '') ~* '\m(titip[a-z]*)\M' OR
					LOWER(COALESCE(s.category, '')) LIKE '%drop%' OR COALESCE(s.category, '') ~* '\m(titip[a-z]*)\M' OR
					LOWER(COALESCE(s.code, '')) LIKE '%drop%' OR COALESCE(s.code, '') ~* '\m(titip[a-z]*)\M'
				  )
			)), 0),
			-- 17. Monthly drop off count (excluding canceled)
			COALESCE((
				SELECT COUNT(DISTINCT o.id)
				FROM orders o
				JOIN order_items oi ON oi.order_id = o.id, bounds b
				LEFT JOIN services s ON (oi.service_id = s.id OR oi.service_id = s.code)
				WHERE o.created_at >= b.month_start AND o.created_at < b.month_end
				  AND o.production_status != 'canceled'
				  AND oi.item_type != 'product'
				  AND (
					LOWER(oi.item_name) LIKE '%drop%' OR oi.item_name ~* '\m(titip[a-z]*)\M' OR
					LOWER(COALESCE(s.name, '')) LIKE '%drop%' OR COALESCE(s.name, '') ~* '\m(titip[a-z]*)\M' OR
					LOWER(COALESCE(s.category, '')) LIKE '%drop%' OR COALESCE(s.category, '') ~* '\m(titip[a-z]*)\M' OR
					LOWER(COALESCE(s.code, '')) LIKE '%drop%' OR COALESCE(s.code, '') ~* '\m(titip[a-z]*)\M'
				  )
			)), 0),
			-- 18. Monthly drop off revenue (excluding canceled - only sums valid drop off service items)
			COALESCE((
				SELECT SUM(oi.subtotal)
				FROM order_items oi
				JOIN orders o ON oi.order_id = o.id, bounds b
				LEFT JOIN services s ON (oi.service_id = s.id OR oi.service_id = s.code)
				WHERE o.created_at >= b.month_start AND o.created_at < b.month_end
				  AND o.production_status != 'canceled'
				  AND oi.item_type != 'product'
				  AND (
					LOWER(oi.item_name) LIKE '%drop%' OR oi.item_name ~* '\m(titip[a-z]*)\M' OR
					LOWER(COALESCE(s.name, '')) LIKE '%drop%' OR COALESCE(s.name, '') ~* '\m(titip[a-z]*)\M' OR
					LOWER(COALESCE(s.category, '')) LIKE '%drop%' OR COALESCE(s.category, '') ~* '\m(titip[a-z]*)\M' OR
					LOWER(COALESCE(s.code, '')) LIKE '%drop%' OR COALESCE(s.code, '') ~* '\m(titip[a-z]*)\M'
				  )
			)), 0),
			-- 19. Today retail sales revenue (WIB 00:00:00 s.d. 23:59:59, excluding canceled)
			COALESCE((
				SELECT SUM(CASE
					WHEN oi.subtotal > 0 THEN oi.subtotal
					WHEN oi.unit_price > 0 THEN oi.qty * oi.unit_price
					WHEN COALESCE(p.selling_price, 0) > 0 THEN oi.qty * p.selling_price
					ELSE 0
				END)
				FROM order_items oi
				JOIN orders o ON oi.order_id = o.id
				LEFT JOIN LATERAL (
					SELECT selling_price FROM products
					WHERE id = oi.product_id OR (oi.product_id IS NULL AND LOWER(TRIM(name)) = LOWER(TRIM(oi.item_name)))
					ORDER BY (id = oi.product_id) DESC NULLS LAST, is_active DESC, updated_at DESC
					LIMIT 1
				) p ON TRUE, bounds b
				WHERE (LOWER(TRIM(oi.item_type)) IN ('product', 'retail', 'barang', 'produk') OR oi.product_id IS NOT NULL)
				  AND oi.qty > 0
				  AND o.created_at >= b.today_start AND o.created_at < b.today_end
				  AND o.production_status != 'canceled'
			), 0),
			-- 20. Today retail qty sold (WIB)
			COALESCE((
				SELECT SUM(oi.qty)
				FROM order_items oi
				JOIN orders o ON oi.order_id = o.id, bounds b
				WHERE (LOWER(TRIM(oi.item_type)) IN ('product', 'retail', 'barang', 'produk') OR oi.product_id IS NOT NULL)
				  AND oi.qty > 0
				  AND o.created_at >= b.today_start AND o.created_at < b.today_end
				  AND o.production_status != 'canceled'
			), 0),
			-- 21. Monthly retail sales revenue (WIB, excluding canceled)
			COALESCE((
				SELECT SUM(CASE
					WHEN oi.subtotal > 0 THEN oi.subtotal
					WHEN oi.unit_price > 0 THEN oi.qty * oi.unit_price
					WHEN COALESCE(p.selling_price, 0) > 0 THEN oi.qty * p.selling_price
					ELSE 0
				END)
				FROM order_items oi
				JOIN orders o ON oi.order_id = o.id
				LEFT JOIN LATERAL (
					SELECT selling_price FROM products
					WHERE id = oi.product_id OR (oi.product_id IS NULL AND LOWER(TRIM(name)) = LOWER(TRIM(oi.item_name)))
					ORDER BY (id = oi.product_id) DESC NULLS LAST, is_active DESC, updated_at DESC
					LIMIT 1
				) p ON TRUE, bounds b
				WHERE (LOWER(TRIM(oi.item_type)) IN ('product', 'retail', 'barang', 'produk') OR oi.product_id IS NOT NULL)
				  AND oi.qty > 0
				  AND o.created_at >= b.month_start AND o.created_at < b.month_end
				  AND o.production_status != 'canceled'
			), 0),
			-- 22. Monthly retail qty sold (WIB)
			COALESCE((
				SELECT SUM(oi.qty)
				FROM order_items oi
				JOIN orders o ON oi.order_id = o.id, bounds b
				WHERE (LOWER(TRIM(oi.item_type)) IN ('product', 'retail', 'barang', 'produk') OR oi.product_id IS NOT NULL)
				  AND oi.qty > 0
				  AND o.created_at >= b.month_start AND o.created_at < b.month_end
				  AND o.production_status != 'canceled'
			), 0),
			-- 23. Today's unpaid portion from today's orders (receivables created today)
			COALESCE((
				SELECT SUM(GREATEST(0, o.total_amount - o.amount_paid)) 
				FROM orders o, bounds b
				WHERE o.created_at >= b.today_start AND o.created_at < b.today_end
				  AND o.production_status != 'canceled' 
				  AND o.payment_status IN ('unpaid', 'partial') 
				  AND o.total_amount > o.amount_paid
			), 0),
			-- 24. Active unwithdrawn drop-off orders count (accumulates across days until withdrawn)
			COALESCE((
				SELECT COUNT(DISTINCT o.id)
				FROM orders o
				JOIN order_items oi ON oi.order_id = o.id, bounds b
				LEFT JOIN services s ON (oi.service_id = s.id OR oi.service_id = s.code)
				WHERE o.production_status != 'canceled'
				  AND o.created_at > b.last_dropoff_withdrawal_at
				  AND oi.item_type != 'product'
				  AND (
					LOWER(oi.item_name) LIKE '%drop%' OR oi.item_name ~* '\m(titip[a-z]*)\M' OR
					LOWER(COALESCE(s.name, '')) LIKE '%drop%' OR COALESCE(s.name, '') ~* '\m(titip[a-z]*)\M' OR
					LOWER(COALESCE(s.category, '')) LIKE '%drop%' OR COALESCE(s.category, '') ~* '\m(titip[a-z]*)\M' OR
					LOWER(COALESCE(s.code, '')) LIKE '%drop%' OR COALESCE(s.code, '') ~* '\m(titip[a-z]*)\M'
				  )
			)), 0),
			-- 25. Active unwithdrawn drop-off revenue (accumulates across days until withdrawn - only sums valid drop off service items)
			COALESCE((
				SELECT SUM(oi.subtotal)
				FROM order_items oi
				JOIN orders o ON oi.order_id = o.id, bounds b
				LEFT JOIN services s ON (oi.service_id = s.id OR oi.service_id = s.code)
				WHERE o.production_status != 'canceled'
				  AND o.created_at > b.last_dropoff_withdrawal_at
				  AND oi.item_type != 'product'
				  AND (
					LOWER(oi.item_name) LIKE '%drop%' OR oi.item_name ~* '\m(titip[a-z]*)\M' OR
					LOWER(COALESCE(s.name, '')) LIKE '%drop%' OR COALESCE(s.name, '') ~* '\m(titip[a-z]*)\M' OR
					LOWER(COALESCE(s.category, '')) LIKE '%drop%' OR COALESCE(s.category, '') ~* '\m(titip[a-z]*)\M' OR
					LOWER(COALESCE(s.code, '')) LIKE '%drop%' OR COALESCE(s.code, '') ~* '\m(titip[a-z]*)\M'
				  )
			)), 0),
			-- 26. Total accumulated retail sales revenue (all-time, excluding canceled)
			COALESCE((
				SELECT SUM(CASE
					WHEN oi.subtotal > 0 THEN oi.subtotal
					WHEN oi.unit_price > 0 THEN oi.qty * oi.unit_price
					WHEN COALESCE(p.selling_price, 0) > 0 THEN oi.qty * p.selling_price
					ELSE 0
				END)
				FROM order_items oi
				JOIN orders o ON oi.order_id = o.id
				LEFT JOIN LATERAL (
					SELECT selling_price FROM products
					WHERE id = oi.product_id OR (oi.product_id IS NULL AND LOWER(TRIM(name)) = LOWER(TRIM(oi.item_name)))
					ORDER BY (id = oi.product_id) DESC NULLS LAST, is_active DESC, updated_at DESC
					LIMIT 1
				) p ON TRUE
				WHERE (LOWER(TRIM(oi.item_type)) IN ('product', 'retail', 'barang', 'produk') OR oi.product_id IS NOT NULL)
				  AND oi.qty > 0
				  AND o.production_status != 'canceled'
			), 0),
			-- 27. Total accumulated retail qty sold (all-time, excluding canceled)
			COALESCE((
				SELECT SUM(oi.qty)
				FROM order_items oi
				JOIN orders o ON oi.order_id = o.id
				WHERE (LOWER(TRIM(oi.item_type)) IN ('product', 'retail', 'barang', 'produk') OR oi.product_id IS NOT NULL)
				  AND oi.qty > 0
				  AND o.production_status != 'canceled'
			), 0),
			-- 28. Today's retail stock expense (WIB calendar date)
			COALESCE((
				SELECT SUM(amount)
				FROM expenses, bounds b
				WHERE date = b.today_date
				  AND (LOWER(category) = 'retail_stock' OR LOWER(category) LIKE '%retail%' OR LOWER(COALESCE(notes, '')) LIKE '%retail%')
			), 0),
			-- 29. Total accumulated retail stock expense (all-time)
			COALESCE((
				SELECT SUM(amount)
				FROM expenses
				WHERE LOWER(category) = 'retail_stock' OR LOWER(category) LIKE '%retail%' OR LOWER(COALESCE(notes, '')) LIKE '%retail%'
			), 0),
			-- 30. Self-scan QRIS (Scan Qris Sendiri) collected today (separated from Cash and Store QRIS)
			COALESCE(
				(SELECT SUM(LEAST(o.total_amount, CASE WHEN o.payment_status = 'paid' AND (o.amount_paid IS NULL OR o.amount_paid = 0) THEN o.total_amount ELSE COALESCE(o.amount_paid, 0) END))
				 FROM orders o, bounds b
				 WHERE o.created_at >= b.today_start AND o.created_at < b.today_end AND o.production_status != 'canceled'
				   AND (
					(LOWER(COALESCE(o.payment_method, '')) LIKE '%qris%' AND (LOWER(COALESCE(o.payment_method, '')) LIKE '%sendiri%' OR LOWER(COALESCE(o.payment_method, '')) LIKE '%self%'))
					OR LOWER(TRIM(COALESCE(o.payment_method, ''))) IN ('scan_qris_sendiri', 'self_scan_qris')
				   )),
				0
			)
	`

	if err := h.DB.Pool.QueryRow(r.Context(), query).Scan(
		&todayRev,
		&monthRev,
		&cashRev,
		&qrisRev,
		&transferRev,
		&todayKg,
		&monthKg,
		&activeCount,
		&readyCount,
		&unpaidCount,
		&unpaidTotal,
		&lowStockCount,
		&todayExp,
		&monthExp,
		&todayDropCount,
		&todayDropRev,
		&monthDropCount,
		&monthDropRev,
		&todayRetailRev,
		&todayRetailQty,
		&monthRetailRev,
		&monthRetailQty,
		&todayUnpaidRev,
		&activeDropCount,
		&activeDropRev,
		&totalRetailRev,
		&totalRetailQty,
		&todayRetailExp,
		&totalRetailExp,
		&selfScanQrisRev,
	); err != nil {
		log.Printf("❌ ERROR querying dashboard summary: %v", err)
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memuat ringkasan dashboard: "+err.Error())
		return
	}

	s := models.DashboardSummary{
		TodayRevenue:            todayRev,
		TodayRevenueSnake:       todayRev,
		MonthRevenue:            monthRev,
		MonthlyRevenue:          monthRev,
		MonthRevenueSnake:       monthRev,
		TodayKg:                 todayKg,
		TodayKgSnake:            todayKg,
		MonthKg:                 monthKg,
		MonthKgSnake:            monthKg,
		TotalKgWashed:           monthKg,
		ActiveOrdersCount:       activeCount,
		ActiveOrdersSnake:       activeCount,
		ReadyOrdersCount:        readyCount,
		ReadyOrdersSnake:        readyCount,
		UnpaidOrdersCount:       unpaidCount,
		UnpaidOrdersSnake:       unpaidCount,
		UnpaidTotalAmount:       unpaidTotal,
		UnpaidTotalSnake:        unpaidTotal,
		LowStockItemsCount:      lowStockCount,
		LowStockSnake:           lowStockCount,
		CashRevenue:              cashRev,
		CashRevenueSnake:         cashRev,
		QrisRevenue:              qrisRev,
		QrisRevenueSnake:         qrisRev,
		SelfScanQrisRevenue:      selfScanQrisRev,
		SelfScanQrisRevenueSnake: selfScanQrisRev,
		TransferRevenue:          transferRev,
		TransferRevSnake:        transferRev,
		TodayUnpaidRevenue:      todayUnpaidRev,
		TodayUnpaidRevSnake:     todayUnpaidRev,
		TodayExpense:            todayExp,
		TodayExpenseSnake:       todayExp,
		MonthExpense:            monthExp,
		MonthExpenseSnake:       monthExp,
		TodayNetProfit:          todayRev - todayExp,
		TodayNetProfitSnake:     todayRev - todayExp,
		MonthNetProfit:          monthRev - monthExp,
		MonthNetProfitSnake:     monthRev - monthExp,
		TodayDropOffOrdersCount: todayDropCount,
		TodayDropOffCountSnake:  todayDropCount,
		TodayDropOffRevenue:     todayDropRev,
		TodayDropOffRevSnake:    todayDropRev,
		MonthDropOffOrdersCount: monthDropCount,
		MonthDropOffCountSnake:  monthDropCount,
		MonthDropOffRevenue:     monthDropRev,
		MonthDropOffRevSnake:    monthDropRev,
		ActiveDropOffOrdersCount: activeDropCount,
		ActiveDropOffCountSnake:  activeDropCount,
		ActiveDropOffRevenue:     activeDropRev,
		ActiveDropOffRevSnake:    activeDropRev,
		TodayRetailRevenue:      todayRetailRev,
		TodayRetailRevSnake:     todayRetailRev,
		TodayRetailQty:          todayRetailQty,
		TodayRetailQtySnake:     todayRetailQty,
		MonthRetailRevenue:      monthRetailRev,
		MonthRetailRevSnake:     monthRetailRev,
		MonthRetailQty:          monthRetailQty,
		MonthRetailQtySnake:     monthRetailQty,
		TotalRetailRevenue:      totalRetailRev,
		TotalRetailRevSnake:     totalRetailRev,
		TotalRetailQty:          totalRetailQty,
		TotalRetailQtySnake:     totalRetailQty,
		TodayRetailExpense:      todayRetailExp,
		TodayRetailExpSnake:     todayRetailExp,
		TotalRetailExpense:      totalRetailExp,
		TotalRetailExpSnake:     totalRetailExp,
	}

	utils.RespondJSON(w, http.StatusOK, s)
}

// TrackOrder is a public endpoint allowing customers to look up their order status
// Protected with IP penalty, per-identifier lock, 4-digit phone verification, and in-memory LRU caching
func (h *OrderHandler) TrackOrder(w http.ResponseWriter, r *http.Request) {
	identifier := strings.TrimSpace(chi.URLParam(r, "invoiceNo"))
	if identifier == "" {
		utils.RespondError(w, http.StatusBadRequest, "Nomor nota atau token tracking wajib diisi.")
		return
	}

	phone4 := strings.TrimSpace(r.URL.Query().Get("phone4"))
	if phone4 == "" {
		phone4 = strings.TrimSpace(r.URL.Query().Get("verify"))
	}
	if phone4 == "" {
		phone4 = strings.TrimSpace(r.Header.Get("X-Customer-Phone4"))
	}
	cleanPhone4 := utils.CleanPhoneDigits(phone4)

	clientIP := GetTrustedClientIP(r)

	if h.TrackSecurity == nil {
		h.TrackSecurity = NewTrackSecurity()
	}

	// 1. Check IP Penalty Ban
	if banned, retryAfter := h.TrackSecurity.IPPenalty.IsBanned(clientIP); banned {
		w.Header().Set("Retry-After", strconv.Itoa(retryAfter))
		utils.RespondError(w, http.StatusTooManyRequests, fmt.Sprintf("Terlalu banyak percobaan tidak valid. Akses diblokir sementara. Silakan coba lagi dalam %d detik.", retryAfter))
		return
	}

	// 2. Check Per-Identifier Token Lock (applies across all IPs)
	if locked, retryAfter := h.TrackSecurity.TokenLock.IsLocked(identifier); locked {
		w.Header().Set("Retry-After", strconv.Itoa(retryAfter))
		utils.RespondError(w, http.StatusTooManyRequests, "Terlalu banyak percobaan verifikasi untuk pesanan ini. Akses dikunci sementara selama 15 menit demi keamanan.")
		return
	}

	// Helper for uniform anti-oracle response (both non-existent order and wrong verification return identical 404)
	respondIdenticalNotFound := func() {
		h.TrackSecurity.IPPenalty.RecordFailure(clientIP)
		utils.RespondError(w, http.StatusNotFound, "Pesanan tidak ditemukan atau verifikasi nomor telepon tidak sesuai.")
	}

	// 3. Customer WhatsApp 4-digit phone is optional
	// If provided, it must be exactly 4 digits.
	if cleanPhone4 != "" && len(cleanPhone4) != 4 {
		respondIdenticalNotFound()
		return
	}

	cachePhoneKey := cleanPhone4
	if cachePhoneKey == "" {
		cachePhoneKey = "nophone"
	}

	identLower := strings.ToLower(identifier)
	negKey := fmt.Sprintf("neg:%s", identLower)
	posKey := fmt.Sprintf("pos:%s:%s", identLower, cachePhoneKey)

	// 4. Negative Cache Check (TTL 10s)
	if _, isNegative := h.TrackSecurity.Cache.Get(negKey); isNegative {
		respondIdenticalNotFound()
		return
	}

	// 5. Positive Cache Check (TTL 45s) - 0 DB queries on repeated hits!
	if cachedVal, found := h.TrackSecurity.Cache.Get(posKey); found {
		h.TrackSecurity.IPPenalty.RecordSuccess(clientIP)
		h.TrackSecurity.TokenLock.RecordSuccess(identifier)
		utils.RespondJSON(w, http.StatusOK, cachedVal)
		return
	}

	// 6. Database Query (query by tracking_token OR invoice_no)
	ctx := r.Context()
	query := `
		SELECT 
			o.id, o.invoice_no, COALESCE(o.tracking_token, ''), o.customer_name, o.customer_phone, 
			COALESCE(o.customer_address, ''), o.cashier_name,
			o.order_type, o.production_status, o.payment_status, o.subtotal, 
			o.discount_amount, o.total_amount, o.amount_paid, o.change_amount,
			COALESCE(o.notes, ''), COALESCE(o.rack_location, ''), o.wa_notification_sent,
			o.created_at, o.estimated_completion_at, o.completed_at,
			COALESCE(o.payment_method, ''), COALESCE(o.iron_option, false),
			COALESCE(o.soap_option, 'shop_soap'), COALESCE(o.perfume_option, 'standard'),
			COALESCE(o.drop_off_type, 'customer_drop'), COALESCE(o.is_express, false),
			COALESCE(o.weight_kg, 0)
		FROM orders o
		WHERE LOWER(o.tracking_token) = LOWER($1) OR LOWER(o.invoice_no) = LOWER($1)
		LIMIT 1
	`

	var o models.Order
	var custPhone string
	err := h.DB.Pool.QueryRow(ctx, query, identifier).Scan(
		&o.ID, &o.InvoiceNo, &o.TrackingToken, &o.CustomerName, &custPhone,
		&o.CustomerAddress, &o.CashierName,
		&o.OrderType, &o.ProductionStatus, &o.PaymentStatus, &o.Subtotal,
		&o.DiscountAmount, &o.TotalAmount, &o.AmountPaid, &o.ChangeAmount,
		&o.Notes, &o.RackLocation, &o.WANotificationSent,
		&o.CreatedAt, &o.EstimatedCompletionAt, &o.CompletedAt,
		&o.PaymentMethod, &o.IronOption,
		&o.SoapOption, &o.PerfumeOption,
		&o.DropOffType, &o.IsExpress,
		&o.WeightKg,
	)

	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			// Cache in negative cache for 10 seconds to absorb repeated scanning
			h.TrackSecurity.Cache.Set(negKey, true, 10*time.Second)
			respondIdenticalNotFound()
			return
		}
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memuat status pesanan.")
		return
	}

	// 7. Customer 4-digit Phone Verification (only verified if phone4 is provided by user)
	if cleanPhone4 != "" {
		if custPhone != "" && !VerifyCustomerPhone(custPhone, cleanPhone4) {
			// Record wrong verification attempt for token locking (5 wrong -> lock 15 min across all IPs)
			h.TrackSecurity.TokenLock.RecordFailedVerification(identifier)
			if o.TrackingToken != "" && o.TrackingToken != identifier {
				h.TrackSecurity.TokenLock.RecordFailedVerification(o.TrackingToken)
			}
			if o.InvoiceNo != "" && o.InvoiceNo != identifier {
				h.TrackSecurity.TokenLock.RecordFailedVerification(o.InvoiceNo)
			}
			respondIdenticalNotFound()
			return
		}
	}

	// Verification succeeded: reset failed attempts
	h.TrackSecurity.IPPenalty.RecordSuccess(clientIP)
	h.TrackSecurity.TokenLock.RecordSuccess(identifier)
	if o.TrackingToken != "" {
		h.TrackSecurity.TokenLock.RecordSuccess(o.TrackingToken)
	}
	if o.InvoiceNo != "" {
		h.TrackSecurity.TokenLock.RecordSuccess(o.InvoiceNo)
	}

	// 8. Fetch items for this order with lateral fallback to catalog selling_price
	hasDbWeight := o.WeightKg > 0
	itemRows, err := h.DB.Pool.Query(ctx, `
		SELECT oi.id, oi.order_id, oi.item_type, oi.service_id, COALESCE(oi.product_id, p.id), oi.item_name,
		       oi.qty, oi.unit, oi.unit_cost_price, oi.unit_price, oi.subtotal, COALESCE(oi.notes, ''),
		       COALESCE(p.selling_price, 0)
		FROM order_items oi
		LEFT JOIN LATERAL (
			SELECT id, selling_price FROM products
			WHERE id = oi.product_id OR (oi.product_id IS NULL AND LOWER(TRIM(name)) = LOWER(TRIM(oi.item_name)))
			ORDER BY (id = oi.product_id) DESC NULLS LAST, is_active DESC, updated_at DESC
			LIMIT 1
		) p ON TRUE
		WHERE oi.order_id = $1
	`, o.ID)
	if err == nil {
		for itemRows.Next() {
			var it models.OrderItem
			var sID, pID *string
			var catalogSellingPrice float64
			if err := itemRows.Scan(&it.ID, &it.OrderID, &it.ItemType, &sID, &pID, &it.ItemName, &it.Qty, &it.Unit, &it.UnitCostPrice, &it.UnitPrice, &it.Subtotal, &it.Notes, &catalogSellingPrice); err == nil {
				it.ServiceID = sID
				it.ProductID = pID
				if isRetailOrderItem(it.ItemType, it.ProductID, it.ItemName) {
					it.ItemType = "product"
					if it.Subtotal <= 0 && it.Qty > 0 && it.UnitPrice > 0 {
						it.Subtotal = it.Qty * it.UnitPrice
					}
					if it.UnitPrice <= 0 && it.Subtotal > 0 && it.Qty > 0 {
						it.UnitPrice = it.Subtotal / it.Qty
					}
					if it.UnitPrice <= 0 && it.Subtotal <= 0 && it.Qty > 0 && catalogSellingPrice > 0 {
						it.UnitPrice = catalogSellingPrice
						it.Subtotal = it.Qty * catalogSellingPrice
					}
					o.Items = append(o.Items, it)
					o.RetailItems = append(o.RetailItems, it)
					o.RetailTotal += it.Subtotal
				} else {
					o.Items = append(o.Items, it)
					if o.ServiceName == "" {
						o.ServiceName = it.ItemName
						o.ServiceType = it.ItemName
						o.UnitPrice = it.UnitPrice
						o.BaseAmount = it.Subtotal
					}
					// Fallback for legacy orders where weight_kg was not explicitly stored in orders table
					if !hasDbWeight && strings.ToLower(it.Unit) == "kg" {
						o.WeightKg += it.Qty
					}

					// Auto-correct corrupt legacy item subtotal if single item subtotal exceeds total_amount
					if o.TotalAmount > 0 && it.Subtotal > o.TotalAmount {
						it.Subtotal = o.Subtotal
						if it.Subtotal == 0 {
							it.Subtotal = o.TotalAmount
						}
					}

					// Detect ironing option if not already flagged in database
					if !o.IronOption && ShouldRequireIroning(false, it.ItemName) {
						o.IronOption = true
					}
				}
			}
		}
		itemRows.Close()
	}

	// 9. Fetch store profile
	var storeName, storePhone, storeAddress, tagline string
	_ = h.DB.Pool.QueryRow(ctx, `SELECT store_name, COALESCE(phone, ''), COALESCE(address, ''), COALESCE(tagline, '') FROM store_profile LIMIT 1`).
		Scan(&storeName, &storePhone, &storeAddress, &tagline)
	if storeName == "" {
		storeName = "Washly Laundry"
	}

	// Mask phone for customer privacy
	maskedPhone := utils.MaskPhone(custPhone)

	respData := utils.JSONResponse{
		"order": map[string]interface{}{
			"id":                      o.ID,
			"invoice_no":              o.InvoiceNo,
			"tracking_token":          o.TrackingToken,
			"customer_name":           o.CustomerName,
			"customer_phone_masked":   maskedPhone,
			"service_type":            o.ServiceType,
			"service_name":            o.ServiceName,
			"weight_kg":               o.WeightKg,
			"production_status":       o.ProductionStatus,
			"status":                  o.ProductionStatus,
			"payment_status":          o.PaymentStatus,
			"payment_method":          o.PaymentMethod,
			"iron_option":             o.IronOption,
			"is_express":              o.IsExpress,
			"soap_option":             o.SoapOption,
			"perfume_option":          o.PerfumeOption,
			"drop_off_type":           o.DropOffType,
			"total_amount":            o.TotalAmount,
			"amount_paid":             o.AmountPaid,
			"notes":                   o.Notes,
			"rack_location":           o.RackLocation,
			"created_at":              o.CreatedAt,
			"estimated_completion_at": o.EstimatedCompletionAt,
			"completed_at":            o.CompletedAt,
			"items":                   o.Items,
		},
		"store": map[string]interface{}{
			"store_name": storeName,
			"phone":      storePhone,
			"address":    storeAddress,
			"tagline":    tagline,
		},
	}

	// Cache verified response in LRU cache (TTL 45s) for both token and invoice_no
	h.TrackSecurity.Cache.Set(posKey, respData, 45*time.Second)
	if o.TrackingToken != "" {
		h.TrackSecurity.Cache.Set(fmt.Sprintf("pos:%s:%s", strings.ToLower(o.TrackingToken), cachePhoneKey), respData, 45*time.Second)
	}
	if o.InvoiceNo != "" {
		h.TrackSecurity.Cache.Set(fmt.Sprintf("pos:%s:%s", strings.ToLower(o.InvoiceNo), cachePhoneKey), respData, 45*time.Second)
	}

	utils.RespondJSON(w, http.StatusOK, respData)
}

// ShouldRequireIroning determines if an order requires the ironing/gosok workflow step
func ShouldRequireIroning(ironOption bool, itemName string) bool {
	if ironOption {
		return true
	}
	nameLower := strings.ToLower(itemName)
	return strings.Contains(nameLower, "setrika") || strings.Contains(nameLower, "gosok") || strings.Contains(nameLower, "iron")
}

func getFloat(val interface{}) (float64, bool) {
	if val == nil {
		return 0, false
	}
	switch v := val.(type) {
	case float64:
		return v, true
	case float32:
		return float64(v), true
	case int:
		return float64(v), true
	case int64:
		return float64(v), true
	default:
		return 0, false
	}
}
