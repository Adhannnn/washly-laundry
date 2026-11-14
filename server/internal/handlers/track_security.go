package handlers

import (
	"crypto/subtle"
	"log"
	"math"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/Adhannnn/washly-laundry/server/internal/utils"
)

var trustedProxyNets []*net.IPNet

func init() {
	cidrs := []string{
		// Cloudflare IPv4 ranges
		"173.245.48.0/20",
		"103.21.244.0/22",
		"103.22.200.0/22",
		"103.31.4.0/22",
		"141.101.64.0/18",
		"108.162.192.0/18",
		"190.93.240.0/20",
		"188.114.96.0/20",
		"197.234.240.0/22",
		"198.41.128.0/17",
		"162.158.0.0/15",
		"104.16.0.0/13",
		"104.24.0.0/14",
		"172.64.0.0/13",
		"131.0.72.0/22",
		// Cloudflare IPv6 ranges
		"2400:cb00::/32",
		"2606:4700::/32",
		"2803:f800::/32",
		"2405:b500::/32",
		"2405:8100::/32",
		"2a06:98c0::/29",
		"2c0f:f248::/32",
		// Localhost and Private RFC1918 / loopback networks (docker, cloudflared tunnel)
		"127.0.0.0/8",
		"10.0.0.0/8",
		"172.16.0.0/12",
		"192.168.0.0/16",
		"::1/128",
		"fc00::/7",
		"fe80::/10",
	}
	for _, cidr := range cidrs {
		_, ipNet, err := net.ParseCIDR(cidr)
		if err == nil {
			trustedProxyNets = append(trustedProxyNets, ipNet)
		}
	}
}

// GetTrustedClientIP extracts the genuine client IP, trusting CF-Connecting-IP
// or X-Forwarded-For only when the immediate peer is a verified Cloudflare or private proxy
func GetTrustedClientIP(r *http.Request) string {
	remoteHost, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		remoteHost = r.RemoteAddr
	}
	remoteIP := net.ParseIP(strings.TrimSpace(remoteHost))
	if remoteIP == nil {
		return remoteHost
	}

	trusted := false
	for _, ipNet := range trustedProxyNets {
		if ipNet.Contains(remoteIP) {
			trusted = true
			break
		}
	}

	if trusted {
		cfIP := strings.TrimSpace(r.Header.Get("CF-Connecting-IP"))
		if cfIP != "" && net.ParseIP(cfIP) != nil {
			return cfIP
		}
		xff := r.Header.Get("X-Forwarded-For")
		if xff != "" {
			parts := strings.Split(xff, ",")
			first := strings.TrimSpace(parts[0])
			if first != "" && net.ParseIP(first) != nil {
				return first
			}
		}
	}

	return remoteIP.String()
}

// VerifyCustomerPhone verifies the last 4 digits of customer phone using subtle.ConstantTimeCompare
func VerifyCustomerPhone(actualPhone, inputPhone4 string) bool {
	cleanActual := utils.CleanPhoneDigits(actualPhone)
	cleanInput := utils.CleanPhoneDigits(inputPhone4)
	if len(cleanInput) != 4 || len(cleanActual) < 4 {
		return false
	}
	expectedLast4 := cleanActual[len(cleanActual)-4:]
	return subtle.ConstantTimeCompare([]byte(expectedLast4), []byte(cleanInput)) == 1
}

// --- IP PENALTY TRACKER ---

type ipFailures struct {
	timestamps  []time.Time
	bannedUntil time.Time
}

// IPPenaltyTracker tracks 404/verification failures per IP and enforces temporary 15-minute bans
type IPPenaltyTracker struct {
	mu      sync.Mutex
	records map[string]*ipFailures
}

func NewIPPenaltyTracker() *IPPenaltyTracker {
	tracker := &IPPenaltyTracker{
		records: make(map[string]*ipFailures),
	}
	go func() {
		ticker := time.NewTicker(3 * time.Minute)
		defer ticker.Stop()
		for range ticker.C {
			tracker.cleanExpired()
		}
	}()
	return tracker
}

func (t *IPPenaltyTracker) cleanExpired() {
	t.mu.Lock()
	defer t.mu.Unlock()
	now := time.Now()
	for ip, rec := range t.records {
		if now.After(rec.bannedUntil) && (len(rec.timestamps) == 0 || now.Sub(rec.timestamps[len(rec.timestamps)-1]) > time.Minute) {
			delete(t.records, ip)
		}
	}
}

// IsBanned checks if an IP is currently banned
func (t *IPPenaltyTracker) IsBanned(ip string) (bool, int) {
	t.mu.Lock()
	defer t.mu.Unlock()
	rec, exists := t.records[ip]
	if !exists {
		return false, 0
	}
	now := time.Now()
	if rec.bannedUntil.After(now) {
		remaining := int(math.Ceil(time.Until(rec.bannedUntil).Seconds()))
		if remaining <= 0 {
			remaining = 1
		}
		return true, remaining
	}
	return false, 0
}

// RecordFailure records a 404 or failed verification for an IP.
// When 5 failures happen within 1 minute, the IP is banned for 15 minutes.
func (t *IPPenaltyTracker) RecordFailure(ip string) (bannedNow bool, retryAfterSecs int) {
	t.mu.Lock()
	defer t.mu.Unlock()
	now := time.Now()
	rec, exists := t.records[ip]
	if !exists {
		rec = &ipFailures{}
		t.records[ip] = rec
	}

	// Filter timestamps to 1-minute window
	valid := rec.timestamps[:0]
	for _, ts := range rec.timestamps {
		if now.Sub(ts) <= time.Minute {
			valid = append(valid, ts)
		}
	}
	valid = append(valid, now)
	rec.timestamps = valid

	if len(valid) >= 5 {
		rec.bannedUntil = now.Add(15 * time.Minute)
		log.Printf("🚨 [SECURITY ALERT] IP %s banned for 15 minutes due to %d consecutive 404/verification failures in 1 minute", ip, len(valid))
		return true, 900
	}
	return false, 0
}

// RecordSuccess clears failure records for an IP upon successful verified request
func (t *IPPenaltyTracker) RecordSuccess(ip string) {
	t.mu.Lock()
	defer t.mu.Unlock()
	delete(t.records, ip)
}

// --- PER-IDENTIFIER TOKEN LOCK TRACKER ---

type tokenLock struct {
	failedCount int
	lockedUntil time.Time
}

// TokenLockTracker locks a tracking token / invoice number for 15 minutes after 5 failed verifications across all IPs
type TokenLockTracker struct {
	mu      sync.Mutex
	records map[string]*tokenLock
}

func NewTokenLockTracker() *TokenLockTracker {
	tracker := &TokenLockTracker{
		records: make(map[string]*tokenLock),
	}
	go func() {
		ticker := time.NewTicker(3 * time.Minute)
		defer ticker.Stop()
		for range ticker.C {
			tracker.cleanExpired()
		}
	}()
	return tracker
}

func (t *TokenLockTracker) cleanExpired() {
	t.mu.Lock()
	defer t.mu.Unlock()
	now := time.Now()
	for key, rec := range t.records {
		if now.After(rec.lockedUntil) && rec.failedCount == 0 {
			delete(t.records, key)
		}
	}
}

// IsLocked checks if an identifier is locked
func (t *TokenLockTracker) IsLocked(identifier string) (bool, int) {
	t.mu.Lock()
	defer t.mu.Unlock()
	key := strings.ToLower(strings.TrimSpace(identifier))
	rec, exists := t.records[key]
	if !exists {
		return false, 0
	}
	now := time.Now()
	if rec.lockedUntil.After(now) {
		remaining := int(math.Ceil(time.Until(rec.lockedUntil).Seconds()))
		if remaining <= 0 {
			remaining = 1
		}
		return true, remaining
	}
	return false, 0
}

// RecordFailedVerification records a failed phone verification attempt on this identifier.
// After 5 failed attempts, the identifier is locked for 15 minutes across all IPs.
func (t *TokenLockTracker) RecordFailedVerification(identifier string) (lockedNow bool, retryAfterSecs int) {
	t.mu.Lock()
	defer t.mu.Unlock()
	key := strings.ToLower(strings.TrimSpace(identifier))
	rec, exists := t.records[key]
	if !exists {
		rec = &tokenLock{}
		t.records[key] = rec
	}
	rec.failedCount++
	if rec.failedCount >= 5 {
		rec.lockedUntil = time.Now().Add(15 * time.Minute)
		log.Printf("🚨 [SECURITY ALERT] Tracking identifier '%s' locked across all IPs for 15 minutes due to 5 failed phone verifications", identifier)
		return true, 900
	}
	return false, 0
}

// RecordSuccess resets failed attempts when verified correctly
func (t *TokenLockTracker) RecordSuccess(identifier string) {
	t.mu.Lock()
	defer t.mu.Unlock()
	key := strings.ToLower(strings.TrimSpace(identifier))
	delete(t.records, key)
}

// --- BOUNDED LRU CACHE WITH TTL ---

type lruNode struct {
	key       string
	value     interface{}
	expiresAt time.Time
	prev      *lruNode
	next      *lruNode
}

// TrackLRUCache is a bounded, thread-safe LRU cache with per-item TTL expiration
type TrackLRUCache struct {
	mu       sync.Mutex
	capacity int
	items    map[string]*lruNode
	head     *lruNode
	tail     *lruNode
}

func NewTrackLRUCache(capacity int) *TrackLRUCache {
	if capacity <= 0 {
		capacity = 10000
	}
	return &TrackLRUCache{
		capacity: capacity,
		items:    make(map[string]*lruNode, capacity),
	}
}

func (c *TrackLRUCache) Get(key string) (interface{}, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()

	node, exists := c.items[key]
	if !exists {
		return nil, false
	}

	if time.Now().After(node.expiresAt) {
		c.removeNode(node)
		delete(c.items, key)
		return nil, false
	}

	c.moveToHead(node)
	return node.value, true
}

func (c *TrackLRUCache) Set(key string, value interface{}, ttl time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()

	expiresAt := time.Now().Add(ttl)

	if node, exists := c.items[key]; exists {
		node.value = value
		node.expiresAt = expiresAt
		c.moveToHead(node)
		return
	}

	newNode := &lruNode{
		key:       key,
		value:     value,
		expiresAt: expiresAt,
	}

	if len(c.items) >= c.capacity {
		c.evictTail()
	}

	c.items[key] = newNode
	c.addToHead(newNode)
}

func (c *TrackLRUCache) InvalidateNegative() {
	c.mu.Lock()
	defer c.mu.Unlock()

	curr := c.head
	for curr != nil {
		next := curr.next
		if strings.HasPrefix(curr.key, "neg:") {
			c.removeNode(curr)
			delete(c.items, curr.key)
		}
		curr = next
	}
}

func (c *TrackLRUCache) InvalidateOrder(identifier string) {
	c.mu.Lock()
	defer c.mu.Unlock()

	keyLower := strings.ToLower(strings.TrimSpace(identifier))
	curr := c.head
	for curr != nil {
		next := curr.next
		if strings.Contains(curr.key, keyLower) {
			c.removeNode(curr)
			delete(c.items, curr.key)
		}
		curr = next
	}
}

func (c *TrackLRUCache) Delete(key string) {
	c.mu.Lock()
	defer c.mu.Unlock()

	if node, exists := c.items[key]; exists {
		c.removeNode(node)
		delete(c.items, key)
	}
}

func (c *TrackLRUCache) Len() int {
	c.mu.Lock()
	defer c.mu.Unlock()
	return len(c.items)
}

func (c *TrackLRUCache) addToHead(node *lruNode) {
	node.prev = nil
	node.next = c.head
	if c.head != nil {
		c.head.prev = node
	}
	c.head = node
	if c.tail == nil {
		c.tail = node
	}
}

func (c *TrackLRUCache) removeNode(node *lruNode) {
	if node.prev != nil {
		node.prev.next = node.next
	} else {
		c.head = node.next
	}
	if node.next != nil {
		node.next.prev = node.prev
	} else {
		c.tail = node.prev
	}
}

func (c *TrackLRUCache) moveToHead(node *lruNode) {
	if c.head == node {
		return
	}
	c.removeNode(node)
	c.addToHead(node)
}

func (c *TrackLRUCache) evictTail() {
	if c.tail == nil {
		return
	}
	tail := c.tail
	c.removeNode(tail)
	delete(c.items, tail.key)
}

// --- COORDINATOR ---

type TrackSecurity struct {
	IPPenalty *IPPenaltyTracker
	TokenLock *TokenLockTracker
	Cache     *TrackLRUCache
}

func NewTrackSecurity() *TrackSecurity {
	return &TrackSecurity{
		IPPenalty: NewIPPenaltyTracker(),
		TokenLock: NewTokenLockTracker(),
		Cache:     NewTrackLRUCache(10000), // Bounded capacity 10,000 entries
	}
}
