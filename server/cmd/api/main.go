package main

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/Adhannnn/washly-laundry/server/internal/config"
	"github.com/Adhannnn/washly-laundry/server/internal/database"
	"github.com/Adhannnn/washly-laundry/server/internal/handlers"
	appMiddleware "github.com/Adhannnn/washly-laundry/server/internal/middleware"
	"github.com/Adhannnn/washly-laundry/server/internal/services"
	"github.com/Adhannnn/washly-laundry/server/internal/utils"

	"github.com/go-chi/chi/v5"
	chimiddleware "github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("❌ Fatal: Failed loading config: %v", err)
	}

	// Initialize Database Connection Pool
	connectCtx, connectCancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer connectCancel()

	db, err := database.Connect(connectCtx, cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("❌ Fatal: Failed connecting to database: %v", err)
	}
	defer db.Close()

	// Run Schema Migrations and Initial Seeding
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()

	if err := database.InitTables(ctx, db.Pool, cfg); err != nil {
		log.Fatalf("❌ Fatal: Failed running database migrations: %v", err)
	}

	// Initialize Services
	waService := services.NewWhatsAppService(cfg.WAHAURL, cfg.WAHASession, cfg.WAHAAPIKey)

	// Initialize Handlers
	authHandler := handlers.NewAuthHandler(db, cfg.JWTSecret)
	orderHandler := handlers.NewOrderHandler(db, waService)
	waHandler := handlers.NewWhatsAppHandler(db, waService)
	customerHandler := handlers.NewCustomerHandler(db)
	serviceHandler := handlers.NewServiceHandler(db)
	inventoryHandler := handlers.NewInventoryHandler(db)
	pricingHandler := handlers.NewPricingHandler(db)
	storeHandler := handlers.NewStoreHandler(db)
	expenseHandler := handlers.NewExpenseHandler(db)
	categoryHandler := handlers.NewCategoryHandler(db)
	dropOffHandler := handlers.NewDropOffHandler(db)

	// Setup Chi Router
	r := chi.NewRouter()

	// Standard Middlewares
	r.Use(chimiddleware.RequestID)
	r.Use(chimiddleware.RealIP)
	r.Use(chimiddleware.Logger)
	r.Use(chimiddleware.Recoverer)

	// Cross-Origin Resource Sharing (CORS)
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   []string{"*"},
		AllowedMethods:   []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type", "X-CSRF-Token", "X-Customer-Phone4"},
		ExposedHeaders:   []string{"Link", "Retry-After"},
		AllowCredentials: false,
		MaxAge:           300,
	}))

	// Public Health Check Endpoint
	r.Get("/api/health", func(w http.ResponseWriter, r *http.Request) {
		utils.RespondJSON(w, http.StatusOK, utils.JSONResponse{
			"status":    "ok",
			"message":   "Washly Laundry Backend API (Go) is running smoothly",
			"engine":    "Golang Compiled Binary",
			"timestamp": time.Now().UTC().Format(time.RFC3339),
		})
	})

	// Public Customer Order Tracking Endpoint (Protected by rate limiter)
	r.With(appMiddleware.RateLimit(30, time.Minute)).Get("/api/track/{invoiceNo}", orderHandler.TrackOrder)

	// Public Auth Endpoints (Protected by sliding window rate limiter)
	r.With(appMiddleware.RateLimit(10, time.Minute)).Post("/api/auth/login", authHandler.Login)

	// Protected Routes (JWT Authentication Required)
	r.Group(func(protected chi.Router) {
		protected.Use(appMiddleware.AuthMiddleware(cfg.JWTSecret))

		// Auth & User Profile
		protected.Get("/api/auth/me", authHandler.GetMe)
		protected.Post("/api/auth/change-password", authHandler.ChangeOwnPassword)

		// User Management (Owner Only)
		protected.With(appMiddleware.RequireRole("owner")).Get("/api/auth/users", authHandler.GetUsers)
		protected.With(appMiddleware.RequireRole("owner")).Post("/api/auth/users", authHandler.CreateUser)
		protected.With(appMiddleware.RequireRole("owner")).Patch("/api/auth/users/{id}", authHandler.UpdateUser)
		protected.With(appMiddleware.RequireRole("owner")).Delete("/api/auth/users/{id}", authHandler.DeleteUser)

		// Laundry & Retail Orders
		protected.Get("/api/orders", orderHandler.GetOrders)
		protected.Post("/api/orders", orderHandler.CreateOrder)
		protected.Put("/api/orders/{id}", orderHandler.UpdateOrder)
		protected.Patch("/api/orders/{id}/status", orderHandler.UpdateOrderStatus)
		protected.Patch("/api/orders/{id}/payment", orderHandler.UpdateOrderPayment)
		protected.Post("/api/orders/{id}/resend-wa", orderHandler.ResendWANotification)
		protected.With(appMiddleware.RequireRole("owner")).Delete("/api/orders/{id}", orderHandler.DeleteOrder)

		// WhatsApp Automation & Gateway (WAHA)
		protected.Get("/api/whatsapp/status", waHandler.GetStatus)
		protected.Get("/api/whatsapp/qr", waHandler.GetQR)
		protected.Post("/api/whatsapp/restart", waHandler.RestartSession)
		protected.With(appMiddleware.RequireRole("owner")).Delete("/api/whatsapp/session", waHandler.DeleteSession)
		protected.Post("/api/whatsapp/test", waHandler.SendTestMessage)
		protected.Get("/api/whatsapp/templates", waHandler.GetTemplates)
		protected.With(appMiddleware.RequireRole("owner")).Put("/api/whatsapp/templates", waHandler.UpdateTemplates)

		// Inventory & Retail Products
		protected.Get("/api/inventory", inventoryHandler.GetProducts)
		protected.Post("/api/inventory", inventoryHandler.CreateProduct)
		protected.Put("/api/inventory/{id}", inventoryHandler.UpdateProduct)
		protected.Post("/api/inventory/{id}/adjust", inventoryHandler.AdjustStock)
		protected.With(appMiddleware.RequireRole("owner")).Delete("/api/inventory/{id}", inventoryHandler.DeleteProduct)
		protected.Get("/api/inventory/movements", inventoryHandler.GetStockMovements)

		// Compatibility Pricing Config
		protected.Get("/api/pricing", pricingHandler.GetPricing)
		protected.With(appMiddleware.RequireRole("owner")).Put("/api/pricing", pricingHandler.UpdatePricing)

		// Store Profile & Dashboard Summary
		protected.Get("/api/store", storeHandler.GetStoreProfile)
		protected.With(appMiddleware.RequireRole("owner")).Put("/api/store", storeHandler.UpdateStoreProfile)
		protected.Get("/api/store/summary", orderHandler.GetDashboardSummary)

		// Configurable Laundry Services & Add-ons (REST)
		protected.Get("/api/services", serviceHandler.GetServices)
		protected.With(appMiddleware.RequireRole("owner")).Post("/api/services", serviceHandler.CreateService)
		protected.With(appMiddleware.RequireRole("owner")).Put("/api/services/{id}", serviceHandler.UpdateService)
		protected.With(appMiddleware.RequireRole("owner")).Delete("/api/services/{id}", serviceHandler.DeleteService)
		protected.Get("/api/services/addons", serviceHandler.GetAddons)
		protected.With(appMiddleware.RequireRole("owner")).Post("/api/services/addons", serviceHandler.CreateAddon)

		// Customers CRM
		protected.Get("/api/customers", customerHandler.GetCustomers)
		protected.Post("/api/customers", customerHandler.CreateCustomer)
		protected.Get("/api/customers/{id}", customerHandler.GetCustomer)
		protected.Put("/api/customers/{id}", customerHandler.UpdateCustomer)
		protected.With(appMiddleware.RequireRole("owner")).Delete("/api/customers/{id}", customerHandler.DeleteCustomer)

		// Daily Expenses (Kas Keluar Operasional Outlet)
		protected.Get("/api/expenses", expenseHandler.GetExpenses)
		protected.Post("/api/expenses", expenseHandler.CreateExpense)
		protected.Put("/api/expenses/{id}", expenseHandler.UpdateExpense)
		protected.With(appMiddleware.RequireRole("owner")).Delete("/api/expenses/{id}", expenseHandler.DeleteExpense)

		// Employee Drop-Off Withdrawals (Akumulasi & Penarikan Uang Drop-Off)
		protected.Get("/api/drop-off/withdrawals", dropOffHandler.GetWithdrawals)
		protected.Post("/api/drop-off/withdrawals", dropOffHandler.CreateWithdrawal)
		protected.Delete("/api/drop-off/withdrawals/{id}", dropOffHandler.DeleteWithdrawal)

		// Configurable Categories (Products & Services)
		protected.Get("/api/categories/products", categoryHandler.GetProductCategories)
		protected.With(appMiddleware.RequireRole("owner")).Post("/api/categories/products", categoryHandler.CreateProductCategory)
		protected.With(appMiddleware.RequireRole("owner")).Put("/api/categories/products/{id}", categoryHandler.UpdateProductCategory)
		protected.With(appMiddleware.RequireRole("owner")).Delete("/api/categories/products/{id}", categoryHandler.DeleteProductCategory)

		protected.Get("/api/categories/services", categoryHandler.GetServiceCategories)
		protected.With(appMiddleware.RequireRole("owner")).Post("/api/categories/services", categoryHandler.CreateServiceCategory)
		protected.With(appMiddleware.RequireRole("owner")).Put("/api/categories/services/{id}", categoryHandler.UpdateServiceCategory)
		protected.With(appMiddleware.RequireRole("owner")).Delete("/api/categories/services/{id}", categoryHandler.DeleteServiceCategory)
	})

	// Server Configuration & Graceful Shutdown
	server := &http.Server{
		Addr:         ":" + cfg.Port,
		Handler:      r,
		ReadTimeout:  15 * time.Second,
		WriteTimeout: 15 * time.Second,
		IdleTimeout:  60 * time.Second,
	}

	stopChan := make(chan os.Signal, 1)
	signal.Notify(stopChan, os.Interrupt, syscall.SIGTERM)

	go func() {
		fmt.Println("==================================================")
		fmt.Printf("🧺 Washly Laundry Backend API (Go) is live!\n")
		fmt.Printf("📡 Port: %s | Environment: %s\n", cfg.Port, cfg.Environment)
		fmt.Println("⚡ Ultra low-memory footprint (~15 MB RAM)")
		fmt.Println("==================================================")
		if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("❌ HTTP server error: %v", err)
		}
	}()

	<-stopChan
	log.Println("🛑 Shutting down HTTP server gracefully...")

	shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer shutdownCancel()

	if err := server.Shutdown(shutdownCtx); err != nil {
		log.Printf("⚠️ Graceful shutdown error: %v", err)
	}

	log.Println("👋 Server stopped. Goodbye!")
}
