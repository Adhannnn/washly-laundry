package middleware

import (
	"context"
	"net/http"
	"strings"

	"github.com/Adhannnn/washly-laundry/server/internal/utils"
)

type contextKey string

const UserContextKey contextKey = "user_claims"

// AuthMiddleware validates the JWT bearer token from the Authorization header
func AuthMiddleware(secret string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			authHeader := r.Header.Get("Authorization")
			if authHeader == "" || !strings.HasPrefix(authHeader, "Bearer ") {
				utils.RespondError(w, http.StatusUnauthorized, "Autentikasi gagal: Token tidak disediakan.")
				return
			}

			token := strings.TrimPrefix(authHeader, "Bearer ")
			claims, err := utils.VerifyToken(token, secret)
			if err != nil {
				utils.RespondError(w, http.StatusUnauthorized, "Sesi login tidak valid atau telah kedaluwarsa.")
				return
			}

			ctx := context.WithValue(r.Context(), UserContextKey, claims)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

// RequireRole restricts endpoint access to specified roles (e.g. "owner")
func RequireRole(roles ...string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			claims, ok := r.Context().Value(UserContextKey).(*utils.JWTPayload)
			if !ok || claims == nil {
				utils.RespondError(w, http.StatusUnauthorized, "Autentikasi diperlukan.")
				return
			}

			allowed := false
			for _, role := range roles {
				if claims.Role == role {
					allowed = true
					break
				}
			}

			if !allowed {
				utils.RespondError(w, http.StatusForbidden, "Akses ditolak: Anda tidak memiliki izin untuk tindakan ini.")
				return
			}

			next.ServeHTTP(w, r)
		})
	}
}

// GetUserFromContext retrieves the user payload from the request context
func GetUserFromContext(ctx context.Context) *utils.JWTPayload {
	claims, ok := ctx.Value(UserContextKey).(*utils.JWTPayload)
	if !ok {
		return nil
	}
	return claims
}
