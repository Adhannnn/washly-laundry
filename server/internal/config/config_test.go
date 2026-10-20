package config

import (
	"os"
	"testing"
)

func TestConfigLoadDefaults(t *testing.T) {
	_ = os.Unsetenv("PORT")
	_ = os.Unsetenv("DATABASE_URL")
	_ = os.Unsetenv("JWT_SECRET")
	_ = os.Unsetenv("NODE_ENV")
	_ = os.Unsetenv("ENV")

	cfg, err := Load()
	if err != nil {
		t.Fatalf("Expected Load() to succeed with defaults, got: %v", err)
	}

	if cfg.Port != "5000" {
		t.Errorf("Expected default port 5000, got %s", cfg.Port)
	}

	if cfg.JWTSecret == "" {
		t.Error("Expected default dev JWT secret to be set")
	}

	if cfg.Environment != "development" {
		t.Errorf("Expected environment development, got %s", cfg.Environment)
	}
}

func TestConfigEnforceProductionJWT(t *testing.T) {
	_ = os.Setenv("ENV", "production")
	_ = os.Unsetenv("JWT_SECRET")

	_, err := Load()
	if err == nil {
		t.Fatal("Expected error when JWT_SECRET is unset in production")
	}

	// Clean up
	_ = os.Unsetenv("ENV")
}
