package utils

import (
	"testing"
)

func TestNodeScryptCompatibility(t *testing.T) {
	nodeHash := "a1b2c3d4e5f607182930415263748596:868da3aceeb10c2d7ad8cef633b1338ad58a887512f28cc10e9d8381a87b8bea9e16ebca5be2600bbfd747460085feb7d5768dbfb6ae022540ef5f02cd082649"
	password := "washly123"

	if !VerifyPassword(password, nodeHash) {
		t.Fatal("Failed! Node.js scrypt hash is not compatible with Go scrypt verify!")
	}
}

func TestHashAndVerifyPassword(t *testing.T) {
	password := "washlySuperSecure2026!"

	hash, err := HashPassword(password)
	if err != nil {
		t.Fatalf("Failed to hash password: %v", err)
	}

	if hash == "" {
		t.Fatal("Expected non-empty password hash")
	}

	// Verify correct password
	if !VerifyPassword(password, hash) {
		t.Fatal("Expected VerifyPassword to return true for correct password")
	}

	// Verify incorrect password
	if VerifyPassword("wrongPassword123", hash) {
		t.Fatal("Expected VerifyPassword to return false for wrong password")
	}

	// Verify malformed hash format
	if VerifyPassword(password, "invalidhashformathere") {
		t.Fatal("Expected VerifyPassword to return false for malformed hash")
	}
}

func TestJWTTokenGenerationAndVerification(t *testing.T) {
	secret := "test-secret-key-for-unit-testing"
	userID := "usr_12345"
	username := "admin"
	role := "owner"
	fullName := "Adhan"

	token, err := GenerateToken(userID, username, role, fullName, secret)
	if err != nil {
		t.Fatalf("Failed to generate token: %v", err)
	}

	if token == "" {
		t.Fatal("Expected non-empty JWT token")
	}

	// Verify valid token
	payload, err := VerifyToken(token, secret)
	if err != nil {
		t.Fatalf("Failed to verify token: %v", err)
	}

	if payload.ID != userID {
		t.Errorf("Expected userID %s, got %s", userID, payload.ID)
	}
	if payload.Username != username {
		t.Errorf("Expected username %s, got %s", username, payload.Username)
	}
	if payload.Role != role {
		t.Errorf("Expected role %s, got %s", role, payload.Role)
	}
	if payload.Name != fullName {
		t.Errorf("Expected fullName %s, got %s", fullName, payload.Name)
	}

	// Verify token with wrong secret
	_, err = VerifyToken(token, "wrong-secret-key")
	if err == nil {
		t.Fatal("Expected VerifyToken to fail with wrong secret")
	}

	// Verify tampered token
	tamperedToken := token + "tampered"
	_, err = VerifyToken(tamperedToken, secret)
	if err == nil {
		t.Fatal("Expected VerifyToken to fail with tampered token")
	}
}

func TestGenerateSecureToken(t *testing.T) {
	tok1 := GenerateSecureToken(12)
	tok2 := GenerateSecureToken(12)

	if len(tok1) != 12 {
		t.Fatalf("Expected token length 12, got %d (%s)", len(tok1), tok1)
	}
	if len(tok2) != 12 {
		t.Fatalf("Expected token length 12, got %d (%s)", len(tok2), tok2)
	}
	if tok1 == tok2 {
		t.Fatalf("Expected unique random tokens, got identical tokens: %s", tok1)
	}

	tokDefault := GenerateSecureToken(0)
	if len(tokDefault) != 12 {
		t.Fatalf("Expected default token length 12, got %d", len(tokDefault))
	}
}

