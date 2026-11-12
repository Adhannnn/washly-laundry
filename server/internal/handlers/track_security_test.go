package handlers

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
)

func TestIPPenaltyTracker_BanAfter5FailuresIn1Min(t *testing.T) {
	tracker := NewIPPenaltyTracker()
	testIP := "198.51.100.42"

	// Initial check: not banned
	banned, _ := tracker.IsBanned(testIP)
	if banned {
		t.Fatal("Expected new IP to not be banned")
	}

	// 1st to 4th failures
	for i := 1; i <= 4; i++ {
		bannedNow, _ := tracker.RecordFailure(testIP)
		if bannedNow {
			t.Fatalf("Failure %d should not yet trigger ban", i)
		}
		banned, _ = tracker.IsBanned(testIP)
		if banned {
			t.Fatalf("IP should not be banned after %d failures", i)
		}
	}

	// 5th failure: triggers 15-minute ban
	bannedNow, retryAfter := tracker.RecordFailure(testIP)
	if !bannedNow {
		t.Fatal("Expected 5th failure to trigger ban")
	}
	if retryAfter <= 0 || retryAfter > 900 {
		t.Fatalf("Expected retryAfter around 900, got %d", retryAfter)
	}

	// 6th request: check IsBanned
	banned, retryAfter = tracker.IsBanned(testIP)
	if !banned {
		t.Fatal("Expected request 6 to be banned")
	}
	if retryAfter <= 0 {
		t.Fatalf("Expected positive retryAfter, got %d", retryAfter)
	}

	// Success clears ban
	tracker.RecordSuccess(testIP)
	banned, _ = tracker.IsBanned(testIP)
	if banned {
		t.Fatal("Expected IP ban to be cleared after RecordSuccess")
	}
}

func TestTokenLockTracker_LockAfter5FailedVerifications(t *testing.T) {
	tracker := NewTokenLockTracker()
	testToken := "trk_abc123xyz"

	// Initial check: not locked
	locked, _ := tracker.IsLocked(testToken)
	if locked {
		t.Fatal("Expected token to not be locked initially")
	}

	// 1st to 4th failed verification
	for i := 1; i <= 4; i++ {
		lockedNow, _ := tracker.RecordFailedVerification(testToken)
		if lockedNow {
			t.Fatalf("Attempt %d should not yet lock token", i)
		}
		locked, _ = tracker.IsLocked(testToken)
		if locked {
			t.Fatalf("Token should not be locked after %d failures", i)
		}
	}

	// 5th failed verification: triggers 15-minute lock across all IPs
	lockedNow, retryAfter := tracker.RecordFailedVerification(testToken)
	if !lockedNow {
		t.Fatal("Expected 5th failed verification to lock token")
	}
	if retryAfter <= 0 || retryAfter > 900 {
		t.Fatalf("Expected retryAfter around 900, got %d", retryAfter)
	}

	// Check IsLocked
	locked, retryAfter = tracker.IsLocked(testToken)
	if !locked {
		t.Fatal("Expected token to be locked")
	}
	if retryAfter <= 0 {
		t.Fatalf("Expected positive retryAfter, got %d", retryAfter)
	}

	// Successful verification resets lock
	tracker.RecordSuccess(testToken)
	locked, _ = tracker.IsLocked(testToken)
	if locked {
		t.Fatal("Expected token lock to be cleared after RecordSuccess")
	}
}

func TestTrackLRUCache_BoundedMemory(t *testing.T) {
	capacity := 100
	cache := NewTrackLRUCache(capacity)

	// Insert 10,000 fictitious keys (simulating 100k attack on a smaller scale)
	for i := 0; i < 10000; i++ {
		cache.Set(fmt.Sprintf("key_%d", i), i, 1*time.Minute)
	}

	if cache.Len() > capacity {
		t.Fatalf("Cache size exceeded capacity! Expected max %d, got %d", capacity, cache.Len())
	}

	// The newest keys should exist
	val, found := cache.Get("key_9999")
	if !found || val.(int) != 9999 {
		t.Fatal("Expected newest key to exist in LRU cache")
	}

	// Very old keys should have been evicted
	_, found = cache.Get("key_0")
	if found {
		t.Fatal("Expected oldest key to be evicted from LRU cache")
	}
}

func TestTrackLRUCache_TTLAndNegativeInvalidation(t *testing.T) {
	cache := NewTrackLRUCache(50)

	// Test TTL
	cache.Set("short_lived", "data", 30*time.Millisecond)
	val, found := cache.Get("short_lived")
	if !found || val.(string) != "data" {
		t.Fatal("Expected key to exist before expiration")
	}

	time.Sleep(40 * time.Millisecond)
	_, found = cache.Get("short_lived")
	if found {
		t.Fatal("Expected key to expire after TTL")
	}

	// Test negative cache invalidation
	cache.Set("neg:WSH-1001", true, 10*time.Second)
	cache.Set("neg:WSH-1002", true, 10*time.Second)
	cache.Set("pos:WSH-2001:1234", "order_data", 45*time.Second)

	cache.InvalidateNegative()

	_, found = cache.Get("neg:WSH-1001")
	if found {
		t.Fatal("Expected negative key neg:WSH-1001 to be invalidated")
	}
	_, found = cache.Get("neg:WSH-1002")
	if found {
		t.Fatal("Expected negative key neg:WSH-1002 to be invalidated")
	}
	val, found = cache.Get("pos:WSH-2001:1234")
	if !found || val.(string) != "order_data" {
		t.Fatal("Expected positive key to remain intact after InvalidateNegative")
	}
}

func TestVerifyCustomerPhone(t *testing.T) {
	cases := []struct {
		actual   string
		input    string
		expected bool
	}{
		{"081234567890", "7890", true},
		{"0812-3456-7890", "7890", true},
		{"081234567890", "1234", false},
		{"081234567890", "890", false},   // < 4 digits
		{"081234567890", "67890", false}, // > 4 digits
		{"123", "1234", false},           // actual phone < 4 digits
		{"", "1234", false},
	}

	for _, tc := range cases {
		res := VerifyCustomerPhone(tc.actual, tc.input)
		if res != tc.expected {
			t.Errorf("VerifyCustomerPhone(%q, %q) = %v; expected %v", tc.actual, tc.input, res, tc.expected)
		}
	}
}

func TestGetTrustedClientIP(t *testing.T) {
	// 1. Request directly from Cloudflare IP with CF-Connecting-IP
	req1 := httptest.NewRequest("GET", "/api/track/test", nil)
	req1.RemoteAddr = "173.245.48.50:443" // In Cloudflare IP range
	req1.Header.Set("CF-Connecting-IP", "203.0.113.195")
	if ip := GetTrustedClientIP(req1); ip != "203.0.113.195" {
		t.Errorf("Expected trusted CF-Connecting-IP 203.0.113.195, got %s", ip)
	}

	// 2. Request from local cloudflared tunnel (127.0.0.1) with CF-Connecting-IP
	req2 := httptest.NewRequest("GET", "/api/track/test", nil)
	req2.RemoteAddr = "127.0.0.1:51234"
	req2.Header.Set("CF-Connecting-IP", "198.51.100.88")
	if ip := GetTrustedClientIP(req2); ip != "198.51.100.88" {
		t.Errorf("Expected cloudflared trusted CF-Connecting-IP 198.51.100.88, got %s", ip)
	}

	// 3. Spoofed CF-Connecting-IP from untrusted public IP
	req3 := httptest.NewRequest("GET", "/api/track/test", nil)
	req3.RemoteAddr = "198.51.100.99:54321" // Not Cloudflare, not private
	req3.Header.Set("CF-Connecting-IP", "1.1.1.1")
	if ip := GetTrustedClientIP(req3); ip != "198.51.100.99" {
		t.Errorf("Expected untrusted spoofed header to be ignored and remote IP used, got %s", ip)
	}
}

func TestTrackOrderHTTP_AcceptanceCriteria(t *testing.T) {
	h := &OrderHandler{
		TrackSecurity: NewTrackSecurity(),
	}

	makeReq := func(token, phone, ip string) *httptest.ResponseRecorder {
		req := httptest.NewRequest("GET", "/api/track/"+token+"?phone4="+phone, nil)
		req.RemoteAddr = ip + ":54321"
		rctx := chi.NewRouteContext()
		rctx.URLParams.Add("invoiceNo", token)
		req = req.WithContext(context.WithValue(req.Context(), chi.RouteCtxKey, rctx))

		rec := httptest.NewRecorder()
		h.TrackOrder(rec, req)
		return rec
	}

	testIP := "203.0.113.88"
	testToken := "trk_randomtoken"

	// 1. Request 1 to 5 with missing/invalid phone4: returns 404
	for i := 1; i <= 5; i++ {
		rec := makeReq(testToken, "12", testIP)
		if rec.Code != http.StatusNotFound {
			t.Fatalf("Request %d: expected 404, got %d", i, rec.Code)
		}
		if !strings.Contains(rec.Body.String(), "Pesanan tidak ditemukan atau verifikasi nomor telepon tidak sesuai") {
			t.Fatalf("Request %d: expected identical 404 message, got %s", i, rec.Body.String())
		}
	}

	// 2. Acceptance Criteria: Request ke-6 dari IP yang sama dalam 1 menit -> 429
	rec6 := makeReq(testToken, "12", testIP)
	if rec6.Code != http.StatusTooManyRequests {
		t.Fatalf("Request 6: expected HTTP 429, got %d (body: %s)", rec6.Code, rec6.Body.String())
	}
	retryAfter := rec6.Header().Get("Retry-After")
	if retryAfter == "" {
		t.Fatal("Request 6: expected Retry-After header on 429 response")
	}

	// 3. Acceptance Criteria: 5 verifikasi salah pada token yang sama -> token terkunci 15 menit (berlaku lintas IP)
	otherIP := "198.51.100.77"
	lockedToken := "trk_targettoken"
	for i := 1; i <= 5; i++ {
		h.TrackSecurity.TokenLock.RecordFailedVerification(lockedToken)
	}
	recLocked := makeReq(lockedToken, "9999", otherIP)
	if recLocked.Code != http.StatusTooManyRequests {
		t.Fatalf("Locked token: expected 429 from different IP, got %d (body: %s)", recLocked.Code, recLocked.Body.String())
	}
	if recLocked.Header().Get("Retry-After") == "" {
		t.Fatal("Locked token: expected Retry-After header")
	}

	// 4. Acceptance Criteria: Request berulang ke token valid dalam TTL tidak menghasilkan query ke DB (positive cache hit)
	validToken := "trk_validtoken"
	cleanPhone := "4321"
	cacheKey := fmt.Sprintf("pos:%s:%s", validToken, cleanPhone)
	cachedPayload := map[string]interface{}{
		"order": map[string]interface{}{
			"id":             "ord_cached",
			"invoice_no":     "WSH-2026-CACHED",
			"tracking_token": validToken,
		},
	}
	h.TrackSecurity.Cache.Set(cacheKey, cachedPayload, 45*time.Second)

	freshIP := "192.0.2.11"
	recCache := makeReq(validToken, cleanPhone, freshIP)
	if recCache.Code != http.StatusOK {
		t.Fatalf("Cache hit: expected HTTP 200, got %d (body: %s)", recCache.Code, recCache.Body.String())
	}
	if !strings.Contains(recCache.Body.String(), "WSH-2026-CACHED") {
		t.Fatalf("Cache hit: expected cached body, got %s", recCache.Body.String())
	}

	// 5. Tracking with NO phone (phone4 is optional) hits cache
	noPhoneKey := fmt.Sprintf("pos:%s:nophone", validToken)
	h.TrackSecurity.Cache.Set(noPhoneKey, cachedPayload, 45*time.Second)
	recNoPhone := makeReq(validToken, "", "192.0.2.22")
	if recNoPhone.Code != http.StatusOK {
		t.Fatalf("Cache hit without phone: expected HTTP 200, got %d (body: %s)", recNoPhone.Code, recNoPhone.Body.String())
	}
	if !strings.Contains(recNoPhone.Body.String(), "WSH-2026-CACHED") {
		t.Fatalf("Cache hit without phone: expected cached body, got %s", recNoPhone.Body.String())
	}
}

