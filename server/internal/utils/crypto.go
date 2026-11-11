package utils

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"golang.org/x/crypto/scrypt"
)

const (
	scryptN      = 16384
	scryptR      = 8
	scryptP      = 1
	scryptKeyLen = 64
)

// HashPassword hashes a plaintext password using Scrypt with a 16-byte random salt.
// Returns salt:derivedKey in hex representation, identical to Node.js crypto.scrypt format.
func HashPassword(password string) (string, error) {
	saltBytes := make([]byte, 16)
	if _, err := rand.Read(saltBytes); err != nil {
		return "", err
	}
	saltHex := hex.EncodeToString(saltBytes)

	derivedKey, err := scrypt.Key([]byte(password), []byte(saltHex), scryptN, scryptR, scryptP, scryptKeyLen)
	if err != nil {
		return "", err
	}

	return fmt.Sprintf("%s:%s", saltHex, hex.EncodeToString(derivedKey)), nil
}

// VerifyPassword verifies a plaintext password against a stored salt:hash string using ConstantTimeCompare.
func VerifyPassword(password, storedHash string) bool {
	parts := strings.Split(storedHash, ":")
	if len(parts) != 2 {
		return false
	}
	saltHex, keyHex := parts[0], parts[1]

	expectedKey, err := hex.DecodeString(keyHex)
	if err != nil || len(expectedKey) != scryptKeyLen {
		return false
	}

	derivedKey, err := scrypt.Key([]byte(password), []byte(saltHex), scryptN, scryptR, scryptP, scryptKeyLen)
	if err != nil {
		return false
	}

	return subtle.ConstantTimeCompare(expectedKey, derivedKey) == 1
}

// JWTPayload defines the user claims stored in the JWT
type JWTPayload struct {
	ID       string `json:"id"`
	Username string `json:"username"`
	Role     string `json:"role"`
	Name     string `json:"name"`
	IAT      int64  `json:"iat"`
	EXP      int64  `json:"exp"`
}

// GenerateToken generates an HMAC-SHA256 signed JWT valid for 30 days
func GenerateToken(id, username, role, name, secret string) (string, error) {
	headerBytes, _ := json.Marshal(map[string]string{"alg": "HS256", "typ": "JWT"})
	header := base64.RawURLEncoding.EncodeToString(headerBytes)

	now := time.Now().Unix()
	payload := JWTPayload{
		ID:       id,
		Username: username,
		Role:     role,
		Name:     name,
		IAT:      now,
		EXP:      now + (30 * 24 * 60 * 60), // 30 days
	}
	payloadBytes, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}
	body := base64.RawURLEncoding.EncodeToString(payloadBytes)

	unsignedToken := fmt.Sprintf("%s.%s", header, body)
	h := hmac.New(sha256.New, []byte(secret))
	h.Write([]byte(unsignedToken))
	signature := base64.RawURLEncoding.EncodeToString(h.Sum(nil))

	return fmt.Sprintf("%s.%s", unsignedToken, signature), nil
}

// VerifyToken validates the JWT signature and expiration, returning the parsed payload
func VerifyToken(token, secret string) (*JWTPayload, error) {
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		return nil, errors.New("invalid token format")
	}

	header, body, signature := parts[0], parts[1], parts[2]
	unsignedToken := fmt.Sprintf("%s.%s", header, body)

	h := hmac.New(sha256.New, []byte(secret))
	h.Write([]byte(unsignedToken))
	expectedSig := base64.RawURLEncoding.EncodeToString(h.Sum(nil))

	if subtle.ConstantTimeCompare([]byte(signature), []byte(expectedSig)) != 1 {
		return nil, errors.New("invalid signature")
	}

	payloadBytes, err := base64.RawURLEncoding.DecodeString(body)
	if err != nil {
		return nil, errors.New("invalid payload encoding")
	}

	var payload JWTPayload
	if err := json.Unmarshal(payloadBytes, &payload); err != nil {
		return nil, errors.New("failed to parse payload")
	}

	if time.Now().Unix() > payload.EXP {
		return nil, errors.New("token expired")
	}

	return &payload, nil
}

const tokenCharset = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"

// GenerateSecureToken generates an unguessable alphanumeric random token using crypto/rand
func GenerateSecureToken(length int) string {
	if length <= 0 {
		length = 12
	}
	b := make([]byte, length)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("trk%d", time.Now().UnixNano())
	}
	charsetLen := byte(len(tokenCharset))
	for i := range b {
		b[i] = tokenCharset[b[i]%charsetLen]
	}
	return string(b)
}

