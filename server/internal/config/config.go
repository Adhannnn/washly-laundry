package config

import (
	"fmt"
	"os"
	"strconv"
)

type Config struct {
	Port               string
	DatabaseURL        string
	JWTSecret          string
	DefaultOwnerPass   string
	DefaultCashierPass string
	Environment        string
	WAHAURL            string
	WAHASession        string
	WAHAAPIKey         string
}

func Load() (*Config, error) {
	port := os.Getenv("PORT")
	if port == "" {
		port = "5000"
	}

	dbURL := os.Getenv("DATABASE_URL")
	if dbURL == "" {
		host := getEnvOrDefault("PGHOST", "localhost")
		portStr := getEnvOrDefault("PGPORT", "5432")
		user := getEnvOrDefault("PGUSER", "postgres")
		pass := getEnvOrDefault("PGPASSWORD", "postgrespassword")
		dbname := getEnvOrDefault("PGDATABASE", "washly_db")

		p, err := strconv.Atoi(portStr)
		if err != nil {
			p = 5432
		}
		dbURL = fmt.Sprintf("postgres://%s:%s@%s:%d/%s?sslmode=disable", user, pass, host, p, dbname)
	}

	jwtSecret := os.Getenv("JWT_SECRET")
	if jwtSecret == "" {
		// Enforce fatal error in production per AGENT.md rules
		if os.Getenv("NODE_ENV") == "production" || os.Getenv("ENV") == "production" {
			return nil, fmt.Errorf("FATAL: JWT_SECRET environment variable is strictly required in production")
		}
		// Ephemeral development secret
		jwtSecret = "washly_ephemeral_dev_secret_key_2026_super_secure"
	}

	return &Config{
		Port:               port,
		DatabaseURL:        dbURL,
		JWTSecret:          jwtSecret,
		DefaultOwnerPass:   getEnvOrDefault("DEFAULT_OWNER_PASSWORD", "washly123"),
		DefaultCashierPass: getEnvOrDefault("DEFAULT_CASHIER_PASSWORD", "kasir123"),
		Environment:        getEnvOrDefault("ENV", getEnvOrDefault("NODE_ENV", "development")),
		WAHAURL:            getEnvOrDefault("WAHA_URL", "http://localhost:3000"),
		WAHASession:        getEnvOrDefault("WAHA_SESSION", "default"),
		WAHAAPIKey:         getEnvOrDefault("WAHA_API_KEY", getEnvOrDefault("WAHA_DASHBOARD_PASSWORD", "washlydev2026")),
	}, nil
}

func getEnvOrDefault(key, fallback string) string {
	val := os.Getenv(key)
	if val == "" {
		return fallback
	}
	return val
}
