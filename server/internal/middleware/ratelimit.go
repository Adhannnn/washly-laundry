package middleware

import (
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/Adhannnn/washly-laundry/server/internal/utils"
)

type clientLimit struct {
	count     int
	resetTime time.Time
}

var (
	clientsMu   sync.Mutex
	clients     = make(map[string]*clientLimit)
	cleanupOnce sync.Once
)

// RateLimit limits requests to maxRequests per window duration based on IP
func RateLimit(maxRequests int, window time.Duration) func(http.Handler) http.Handler {
	// Background cleanup of expired entries (only started once)
	cleanupOnce.Do(func() {
		go func() {
			ticker := time.NewTicker(window)
			defer ticker.Stop()
			for range ticker.C {
				clientsMu.Lock()
				now := time.Now()
				for ip, cl := range clients {
					if now.After(cl.resetTime) {
						delete(clients, ip)
					}
				}
				clientsMu.Unlock()
			}
		}()
	})

	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			ip := getClientIP(r)

			clientsMu.Lock()
			now := time.Now()
			cl, exists := clients[ip]
			if !exists || now.After(cl.resetTime) {
				clients[ip] = &clientLimit{
					count:     1,
					resetTime: now.Add(window),
				}
				clientsMu.Unlock()
				next.ServeHTTP(w, r)
				return
			}

			if cl.count >= maxRequests {
				clientsMu.Unlock()
				utils.RespondError(w, http.StatusTooManyRequests, "Terlalu banyak percobaan. Silakan coba lagi beberapa saat.")
				return
			}

			cl.count++
			clientsMu.Unlock()
			next.ServeHTTP(w, r)
		})
	}
}

func getClientIP(r *http.Request) string {
	cfIP := r.Header.Get("CF-Connecting-IP")
	if cfIP != "" {
		return cfIP
	}
	xForwardedFor := r.Header.Get("X-Forwarded-For")
	if xForwardedFor != "" {
		parts := strings.Split(xForwardedFor, ",")
		return strings.TrimSpace(parts[0])
	}
	return r.RemoteAddr
}
