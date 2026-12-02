package models

import (
	"time"
)

// User representation
type User struct {
	ID           string    `json:"id"`
	Username     string    `json:"username"`
	PasswordHash string    `json:"-"`
	FullName     string    `json:"name"`
	Role         string    `json:"role"`
	IsActive     bool      `json:"is_active"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}

// Customer representation
type Customer struct {
	ID          string     `json:"id"`
	Name        string     `json:"name"`
	Phone       string     `json:"phone"`
	Address     string     `json:"address"`
	Notes       string     `json:"notes"`
	TotalOrders int        `json:"total_orders"`
	TotalSpent  float64    `json:"total_spent"`
	DeletedAt   *time.Time `json:"deleted_at,omitempty"`
	CreatedAt   time.Time  `json:"created_at"`
	UpdatedAt   time.Time  `json:"updated_at"`
}

// Service representation (100% Configurable laundry service)
type Service struct {
	ID                 string     `json:"id"`
	Code               string     `json:"code"`
	Name               string     `json:"name"`
	Category           string     `json:"category"`
	Unit               string     `json:"unit"`
	BasePrice          float64    `json:"base_price"`
	EstDurationHours   int        `json:"est_duration_hours"`
	EstDurationMinutes int        `json:"est_duration_minutes"`
	RequiresIroning    bool       `json:"requires_ironing"`
	PricingModel       string     `json:"pricing_model"`
	Description        string     `json:"description"`
	IsActive           bool       `json:"is_active"`
	SortOrder          int        `json:"sort_order"`
	DeletedAt          *time.Time `json:"deleted_at,omitempty"`
	CreatedAt          time.Time  `json:"created_at"`
	UpdatedAt          time.Time  `json:"updated_at"`
}

// ServiceAddon representation (Parfum, Sabun, Express)
type ServiceAddon struct {
	ID        string    `json:"id"`
	Name      string    `json:"name"`
	Type      string    `json:"type"`
	Price     float64   `json:"price"`
	PriceType string    `json:"price_type"`
	IsActive  bool      `json:"is_active"`
	SortOrder int       `json:"sort_order"`
	CreatedAt time.Time `json:"created_at"`
}

// Product representation (Retail goods & Raw materials)
type Product struct {
	ID            string    `json:"id"`
	SKU           string    `json:"sku"`
	Barcode       string    `json:"barcode"`
	Name          string    `json:"name"`
	Category      string    `json:"category"`
	Unit          string    `json:"unit"`
	CostPrice     float64   `json:"cost_price"`
	SellingPrice  float64   `json:"selling_price"`
	CurrentStock  float64   `json:"current_stock"`
	MinStockAlert float64   `json:"min_stock_alert"`
	IsActive      bool      `json:"is_active"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

// OrderItemAddon representation
type OrderItemAddon struct {
	ID          string  `json:"id"`
	OrderItemID string  `json:"order_item_id"`
	AddonID     *string `json:"addon_id,omitempty"`
	AddonName   string  `json:"addon_name"`
	Price       float64 `json:"price"`
}

// OrderItem representation
type OrderItem struct {
	ID            string           `json:"id"`
	OrderID       string           `json:"order_id"`
	ItemType      string           `json:"item_type"` // 'service' | 'product'
	ServiceID     *string          `json:"service_id,omitempty"`
	ProductID     *string          `json:"product_id,omitempty"`
	ItemName      string           `json:"item_name"`
	Qty           float64          `json:"qty"`
	Unit          string           `json:"unit"`
	UnitCostPrice float64          `json:"unit_cost_price"`
	UnitPrice     float64          `json:"unit_price"`
	Subtotal      float64          `json:"subtotal"`
	Notes         string           `json:"notes"`
	Addons        []OrderItemAddon `json:"addons,omitempty"`
	CreatedAt     time.Time        `json:"created_at"`
}

// Order representation (Hybrid Unified Invoice)
type Order struct {
	ID                    string       `json:"id"`
	InvoiceNo             string       `json:"invoice_no"`
	TrackingToken         string       `json:"tracking_token,omitempty"`
	CustomerID            *string      `json:"customer_id,omitempty"`
	CustomerName          string       `json:"customer_name"`
	CustomerPhone         string       `json:"customer_phone"`
	CustomerAddress       string       `json:"customer_address"`
	CashierID             *string      `json:"cashier_id,omitempty"`
	CashierName           string       `json:"cashier_name"`
	OrderType             string       `json:"order_type"`
	ProductionStatus      string       `json:"status"` // Map to 'status' for frontend compatibility
	PaymentStatus         string       `json:"payment_status"`
	Subtotal              float64      `json:"subtotal"`
	DiscountAmount        float64      `json:"discount"`
	TotalAmount           float64      `json:"total_amount"`
	AmountPaid            float64      `json:"amount_paid"`
	ChangeAmount          float64      `json:"change"`
	Notes                 string       `json:"notes"`
	RackLocation          string       `json:"rack_location"`
	WANotificationSent    bool         `json:"wa_notification_sent"`
	WANotificationSentAt  *time.Time   `json:"wa_notification_sent_at,omitempty"`
	Items                 []OrderItem  `json:"items,omitempty"`
	RetailItems           []OrderItem  `json:"retail_items,omitempty"` // Compatibility mapping
	RetailTotal           float64      `json:"retail_total"`           // Compatibility mapping
	ServiceType           string       `json:"service_type,omitempty"` // Compatibility mapping
	ServiceName           string       `json:"service_name,omitempty"` // Compatibility mapping
	WeightKg              float64      `json:"weight_kg,omitempty"`    // Compatibility mapping
	UnitPrice             float64      `json:"unit_price,omitempty"`   // Compatibility mapping
	BaseAmount            float64      `json:"base_amount,omitempty"`  // Compatibility mapping
	IsExpress             bool         `json:"is_express"`
	ExpressFee            float64      `json:"express_fee"`
	DropOffType           string       `json:"drop_off_type"`
	DropOffFee            float64      `json:"drop_off_fee"`
	SoapOption            string       `json:"soap_option"`
	SoapFee               float64      `json:"soap_fee"`
	PerfumeOption         string       `json:"perfume_option"`
	PerfumeFee            float64      `json:"perfume_fee"`
	IronOption            bool         `json:"iron_option"`
	PaymentMethod         string       `json:"payment_method"`
	CreatedAt             time.Time    `json:"created_at"`
	EstimatedCompletionAt *time.Time   `json:"estimated_completion_at,omitempty"`
	CompletedAt           *time.Time   `json:"completed_at,omitempty"`
}

// OrderPayment representation
type OrderPayment struct {
	ID               string    `json:"id"`
	OrderID          string    `json:"order_id"`
	PaymentMethod    string    `json:"payment_method"`
	Amount           float64   `json:"amount"`
	ReferenceNo      string    `json:"reference_no"`
	ReceivedByUserID *string   `json:"received_by_user_id,omitempty"`
	PaidAt           time.Time `json:"paid_at"`
}

// StockMutation representation
type StockMutation struct {
	ID               string    `json:"id"`
	ProductID        string    `json:"item_id"` // Map to item_id for frontend compatibility
	ItemName         string    `json:"item_name"`
	MutationType     string    `json:"type"` // Map to type for frontend compatibility
	QtyChange        float64   `json:"quantity"`
	RemainingStock   float64   `json:"remaining_stock"`
	CostOrPrice      float64   `json:"cost_or_price"`
	ReferenceID      string    `json:"order_id"`
	Notes            string    `json:"notes"`
	CreatedByUserID  *string   `json:"created_by_user_id,omitempty"`
	CreatedAt        time.Time `json:"created_at"`
}

// StoreProfile representation
type StoreProfile struct {
	ID                   string    `json:"id"`
	StoreName            string    `json:"store_name"`
	Tagline              string    `json:"tagline"`
	Address              string    `json:"address"`
	Phone                string    `json:"phone"`
	OwnerName            string    `json:"owner_name"`
	QRISImageUrl         string    `json:"qris_image_url"`
	BankAccountInfo      string    `json:"bank_account_info"`
	ReceiptFooterMessage string    `json:"receipt_footer_message"`
	UpdatedAt            time.Time `json:"updated_at"`
}

// PricingConfig representation for backward compatibility
type PricingConfig struct {
	ID                    string    `json:"id"`
	WashIronPerKg         float64   `json:"wash_iron_per_kg"`
	WashDryPerKg          float64   `json:"wash_dry_per_kg"`
	WashWetPerKg          float64   `json:"wash_wet_per_kg"`
	IronOnlyPerKg         float64   `json:"iron_only_per_kg"`
	BedcoverSmall         float64   `json:"bedcover_small"`
	BedcoverLarge         float64   `json:"bedcover_large"`
	Blanket               float64   `json:"blanket"`
	ExpressSurchargePerKg float64   `json:"express_surcharge_per_kg"`
	ShopSoapFeePerKg      float64   `json:"shop_soap_fee_per_kg"`
	PerfumeExtraFeePerKg  float64   `json:"perfume_extra_fee_per_kg"`
	PickupDeliveryFee     float64   `json:"pickup_delivery_fee"`
	MinWeightKg           float64   `json:"min_weight_kg"`
	UpdatedAt             time.Time `json:"updated_at"`
}

// DashboardSummary representation supporting both camelCase and snake_case
type DashboardSummary struct {
	TodayRevenue       float64 `json:"todayRevenue"`
	TodayRevenueSnake  float64 `json:"today_revenue"`
	MonthRevenue       float64 `json:"monthRevenue"`
	MonthlyRevenue     float64 `json:"monthly_revenue"`
	MonthRevenueSnake  float64 `json:"month_revenue"`
	TodayKg            float64 `json:"todayKg"`
	TodayKgSnake       float64 `json:"today_kg"`
	MonthKg            float64 `json:"monthKg"`
	MonthKgSnake       float64 `json:"month_kg"`
	TotalKgWashed      float64 `json:"total_kg_washed"`
	ActiveOrdersCount  int     `json:"activeOrdersCount"`
	ActiveOrdersSnake  int     `json:"active_orders_count"`
	ReadyOrdersCount   int     `json:"readyOrdersCount"`
	ReadyOrdersSnake   int     `json:"ready_orders_count"`
	UnpaidOrdersCount  int     `json:"unpaidOrdersCount"`
	UnpaidOrdersSnake  int     `json:"unpaid_orders_count"`
	UnpaidTotalAmount  float64 `json:"unpaidTotalAmount"`
	UnpaidTotalSnake   float64 `json:"unpaid_total_amount"`
	LowStockItemsCount int     `json:"lowStockItemsCount"`
	LowStockSnake      int     `json:"low_stock_items_count"`
	CashRevenue              float64 `json:"cashRevenue"`
	CashRevenueSnake         float64 `json:"cash_revenue"`
	QrisRevenue              float64 `json:"qrisRevenue"`
	QrisRevenueSnake         float64 `json:"qris_revenue"`
	SelfScanQrisRevenue      float64 `json:"selfScanQrisRevenue"`
	SelfScanQrisRevenueSnake float64 `json:"self_scan_qris_revenue"`
	TodayExpense       float64 `json:"todayExpense"`
	TodayExpenseSnake  float64 `json:"today_expense"`
	MonthExpense       float64 `json:"monthExpense"`
	MonthExpenseSnake  float64 `json:"month_expense"`
	TodayNetProfit     float64 `json:"todayNetProfit"`
	TodayNetProfitSnake float64 `json:"today_net_profit"`
	MonthNetProfit     float64 `json:"monthNetProfit"`
	MonthNetProfitSnake float64 `json:"month_net_profit"`
	TodayDropOffOrdersCount int     `json:"todayDropOffOrdersCount"`
	TodayDropOffCountSnake  int     `json:"today_drop_off_orders_count"`
	TodayDropOffRevenue     float64 `json:"todayDropOffRevenue"`
	TodayDropOffRevSnake    float64 `json:"today_drop_off_revenue"`
	MonthDropOffOrdersCount int     `json:"monthDropOffOrdersCount"`
	MonthDropOffCountSnake  int     `json:"month_drop_off_orders_count"`
	MonthDropOffRevenue     float64 `json:"monthDropOffRevenue"`
	MonthDropOffRevSnake    float64 `json:"month_drop_off_revenue"`
	ActiveDropOffOrdersCount int     `json:"activeDropOffOrdersCount"`
	ActiveDropOffCountSnake  int     `json:"active_drop_off_orders_count"`
	ActiveDropOffRevenue     float64 `json:"activeDropOffRevenue"`
	ActiveDropOffRevSnake    float64 `json:"active_drop_off_revenue"`
	TodayRetailRevenue      float64 `json:"todayRetailRevenue"`
	TodayRetailRevSnake     float64 `json:"today_retail_revenue"`
	TodayRetailQty          float64 `json:"todayRetailQty"`
	TodayRetailQtySnake     float64 `json:"today_retail_qty"`
	MonthRetailRevenue      float64 `json:"monthRetailRevenue"`
	MonthRetailRevSnake     float64 `json:"month_retail_revenue"`
	MonthRetailQty          float64 `json:"monthRetailQty"`
	MonthRetailQtySnake     float64 `json:"month_retail_qty"`
	TotalRetailRevenue      float64 `json:"totalRetailRevenue"`
	TotalRetailRevSnake     float64 `json:"total_retail_revenue"`
	TotalRetailQty          float64 `json:"totalRetailQty"`
	TotalRetailQtySnake     float64 `json:"total_retail_qty"`
	TodayRetailExpense      float64 `json:"todayRetailExpense"`
	TodayRetailExpSnake     float64 `json:"today_retail_expense"`
	TotalRetailExpense      float64 `json:"totalRetailExpense"`
	TotalRetailExpSnake     float64 `json:"total_retail_expense"`
	TransferRevenue         float64 `json:"transferRevenue"`
	TransferRevSnake        float64 `json:"transfer_revenue"`
	TodayUnpaidRevenue      float64 `json:"todayUnpaidRevenue"`
	TodayUnpaidRevSnake     float64 `json:"today_unpaid_revenue"`
}

// DailyExpense representation for operational outlet expenses
type DailyExpense struct {
	ID           string    `json:"id"`
	Date         string    `json:"date"`
	Category     string    `json:"category"`
	CategoryName string    `json:"category_name,omitempty"`
	Amount       float64   `json:"amount"`
	Notes        string    `json:"notes"`
	RecordedBy   string    `json:"recorded_by"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}

// NotificationTemplate representation for configurable WhatsApp notifications
type NotificationTemplate struct {
	ID        string    `json:"id"`
	Status    string    `json:"status"`
	Title     string    `json:"title"`
	Template  string    `json:"template"`
	IsActive  bool      `json:"is_active"`
	SortOrder int       `json:"sort_order"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// ProductCategory representation for configurable retail goods & supplies categories
type ProductCategory struct {
	ID          string    `json:"id"`
	Name        string    `json:"name"`
	Icon        string    `json:"icon"`
	Description string    `json:"description"`
	SortOrder   int       `json:"sort_order"`
	IsActive    bool      `json:"is_active"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

// ServiceCategory representation for configurable laundry service categories
type ServiceCategory struct {
	ID          string    `json:"id"`
	Name        string    `json:"name"`
	Icon        string    `json:"icon"`
	Description string    `json:"description"`
	SortOrder   int       `json:"sort_order"`
	IsActive    bool      `json:"is_active"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

// DropOffWithdrawal representation for employee drop-off commission withdrawals
type DropOffWithdrawal struct {
	ID            string    `json:"id"`
	Amount        float64   `json:"amount"`
	RecipientName string    `json:"recipientName"`
	Date          string    `json:"date"`
	Notes         string    `json:"notes"`
	ExpenseID     string    `json:"expenseId,omitempty"`
	StartDate     string    `json:"startDate,omitempty"`
	EndDate       string    `json:"endDate,omitempty"`
	PeriodText    string    `json:"periodText,omitempty"`
	TotalDropOff  float64   `json:"totalDropOff,omitempty"`
	OrderCount    int       `json:"orderCount,omitempty"`
	OrderIDs      []string  `json:"orderIds,omitempty"`
	CreatedAt     time.Time `json:"createdAt"`
}
