package handlers

import (
	"encoding/json"
	"log"
	"net/http"

	"github.com/Adhannnn/washly-laundry/server/internal/database"
	"github.com/Adhannnn/washly-laundry/server/internal/middleware"
	"github.com/Adhannnn/washly-laundry/server/internal/models"
	"github.com/Adhannnn/washly-laundry/server/internal/utils"
	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type AuthHandler struct {
	DB        *database.DB
	JWTSecret string
}

func NewAuthHandler(db *database.DB, jwtSecret string) *AuthHandler {
	return &AuthHandler{DB: db, JWTSecret: jwtSecret}
}

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

func (h *AuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var req LoginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Username == "" || req.Password == "" {
		utils.RespondError(w, http.StatusBadRequest, "Username dan password wajib diisi.")
		return
	}

	var user models.User
	query := `SELECT id, username, password_hash, COALESCE(NULLIF(full_name, ''), name, username), role, COALESCE(is_active, TRUE) FROM users WHERE username = $1`
	err := h.DB.Pool.QueryRow(r.Context(), query, req.Username).Scan(
		&user.ID, &user.Username, &user.PasswordHash, &user.FullName, &user.Role, &user.IsActive,
	)

	if err != nil {
		if err == pgx.ErrNoRows {
			utils.RespondError(w, http.StatusUnauthorized, "Username atau password salah.")
			return
		}
		log.Printf("❌ Database error during login for '%s': %v", req.Username, err)
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memproses login.")
		return
	}

	if !user.IsActive {
		utils.RespondError(w, http.StatusForbidden, "Akun Anda telah dinonaktifkan. Silakan hubungi Owner.")
		return
	}

	if !utils.VerifyPassword(req.Password, user.PasswordHash) {
		utils.RespondError(w, http.StatusUnauthorized, "Username atau password salah.")
		return
	}

	// Update last_login_at
	_, _ = h.DB.Pool.Exec(r.Context(), `UPDATE users SET last_login_at = NOW() WHERE id = $1`, user.ID)

	token, err := utils.GenerateToken(user.ID, user.Username, user.Role, user.FullName, h.JWTSecret)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal membuat sesi login.")
		return
	}

	utils.RespondJSON(w, http.StatusOK, utils.JSONResponse{
		"token": token,
		"user": utils.JSONResponse{
			"id":       user.ID,
			"username": user.Username,
			"name":     user.FullName,
			"role":     user.Role,
		},
	})
}

// GetMe returns current authenticated user details
func (h *AuthHandler) GetMe(w http.ResponseWriter, r *http.Request) {
	currentUser := middleware.GetUserFromContext(r.Context())
	if currentUser == nil {
		utils.RespondError(w, http.StatusUnauthorized, "Autentikasi diperlukan.")
		return
	}

	var user models.User
	query := `SELECT id, username, COALESCE(NULLIF(full_name, ''), name, username), role, COALESCE(is_active, TRUE) FROM users WHERE id = $1`
	err := h.DB.Pool.QueryRow(r.Context(), query, currentUser.ID).Scan(
		&user.ID, &user.Username, &user.FullName, &user.Role, &user.IsActive,
	)
	if err != nil {
		utils.RespondError(w, http.StatusUnauthorized, "Pengguna tidak ditemukan.")
		return
	}

	utils.RespondJSON(w, http.StatusOK, utils.JSONResponse{
		"user": utils.JSONResponse{
			"id":       user.ID,
			"username": user.Username,
			"name":     user.FullName,
			"role":     user.Role,
		},
	})
}

func (h *AuthHandler) GetUsers(w http.ResponseWriter, r *http.Request) {
	rows, err := h.DB.Pool.Query(r.Context(), `
		SELECT id, username, COALESCE(NULLIF(full_name, ''), name, username), role, COALESCE(is_active, TRUE), created_at, COALESCE(updated_at, created_at) 
		FROM users ORDER BY created_at ASC
	`)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal mengambil daftar pengguna.")
		return
	}
	defer rows.Close()

	users := make([]models.User, 0)
	for rows.Next() {
		var u models.User
		if err := rows.Scan(&u.ID, &u.Username, &u.FullName, &u.Role, &u.IsActive, &u.CreatedAt, &u.UpdatedAt); err == nil {
			users = append(users, u)
		}
	}

	utils.RespondJSON(w, http.StatusOK, users)
}

type CreateUserRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
	Name     string `json:"name"`
	Role     string `json:"role"`
}

func (h *AuthHandler) CreateUser(w http.ResponseWriter, r *http.Request) {
	var req CreateUserRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Username == "" || req.Password == "" || req.Name == "" {
		utils.RespondError(w, http.StatusBadRequest, "Username, password, dan nama wajib diisi.")
		return
	}

	if len(req.Password) < 6 {
		utils.RespondError(w, http.StatusBadRequest, "Kata sandi minimal 6 karakter.")
		return
	}

	role := req.Role
	if role != "owner" && role != "cashier" {
		role = "cashier"
	}

	hash, err := utils.HashPassword(req.Password)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal mengenkripsi kata sandi.")
		return
	}

	id := uuid.New().String()
	_, err = h.DB.Pool.Exec(r.Context(), `
		INSERT INTO users (id, username, password_hash, full_name, name, role)
		VALUES ($1, $2, $3, $4, $4, $5)
	`, id, req.Username, hash, req.Name, role)

	if err != nil {
		utils.RespondError(w, http.StatusBadRequest, "Username sudah digunakan.")
		return
	}

	utils.RespondJSON(w, http.StatusCreated, utils.JSONResponse{
		"id":       id,
		"username": req.Username,
		"name":     req.Name,
		"role":     role,
	})
}

type UpdateUserRequest struct {
	Name     *string `json:"name,omitempty"`
	Role     *string `json:"role,omitempty"`
	Password *string `json:"password,omitempty"`
	IsActive *bool   `json:"is_active,omitempty"`
}

func (h *AuthHandler) UpdateUser(w http.ResponseWriter, r *http.Request) {
	targetID := chi.URLParam(r, "id")
	currentUser := middleware.GetUserFromContext(r.Context())

	var req UpdateUserRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		utils.RespondError(w, http.StatusBadRequest, "Format permintaan tidak valid.")
		return
	}

	// Lockout prevention: Owner cannot deactivate themselves
	if targetID == currentUser.ID && req.IsActive != nil && !*req.IsActive {
		utils.RespondError(w, http.StatusBadRequest, "Anda tidak dapat menonaktifkan akun Anda sendiri.")
		return
	}

	if req.Password != nil && *req.Password != "" {
		if len(*req.Password) < 6 {
			utils.RespondError(w, http.StatusBadRequest, "Kata sandi minimal 6 karakter.")
			return
		}
		hash, err := utils.HashPassword(*req.Password)
		if err == nil {
			_, _ = h.DB.Pool.Exec(r.Context(), `UPDATE users SET password_hash = $1 WHERE id = $2`, hash, targetID)
		}
	}

	if req.Name != nil && *req.Name != "" {
		_, _ = h.DB.Pool.Exec(r.Context(), `UPDATE users SET full_name = $1, name = $1, updated_at = NOW() WHERE id = $2`, *req.Name, targetID)
	}

	if req.Role != nil && (*req.Role == "owner" || *req.Role == "cashier") {
		// Prevent self-demotion
		if targetID != currentUser.ID {
			_, _ = h.DB.Pool.Exec(r.Context(), `UPDATE users SET role = $1 WHERE id = $2`, *req.Role, targetID)
		}
	}

	if req.IsActive != nil {
		_, _ = h.DB.Pool.Exec(r.Context(), `UPDATE users SET is_active = $1 WHERE id = $2`, *req.IsActive, targetID)
	}

	utils.RespondJSON(w, http.StatusOK, utils.JSONResponse{"message": "Akun berhasil diperbarui."})
}

type ChangePasswordRequest struct {
	OldPassword string `json:"old_password"`
	NewPassword string `json:"new_password"`
}

// ChangeOwnPassword allows any logged-in user (Owner or Cashier) to update their password
func (h *AuthHandler) ChangeOwnPassword(w http.ResponseWriter, r *http.Request) {
	currentUser := middleware.GetUserFromContext(r.Context())
	if currentUser == nil {
		utils.RespondError(w, http.StatusUnauthorized, "Autentikasi diperlukan.")
		return
	}

	var req ChangePasswordRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.OldPassword == "" || req.NewPassword == "" {
		utils.RespondError(w, http.StatusBadRequest, "Kata sandi lama dan baru wajib diisi.")
		return
	}

	if len(req.NewPassword) < 6 {
		utils.RespondError(w, http.StatusBadRequest, "Kata sandi baru minimal 6 karakter.")
		return
	}

	var currentHash string
	err := h.DB.Pool.QueryRow(r.Context(), `SELECT password_hash FROM users WHERE id = $1`, currentUser.ID).Scan(&currentHash)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memverifikasi pengguna.")
		return
	}

	if !utils.VerifyPassword(req.OldPassword, currentHash) {
		utils.RespondError(w, http.StatusBadRequest, "Kata sandi lama tidak sesuai.")
		return
	}

	newHash, err := utils.HashPassword(req.NewPassword)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal mengenkripsi kata sandi baru.")
		return
	}

	_, err = h.DB.Pool.Exec(r.Context(), `UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`, newHash, currentUser.ID)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memperbarui kata sandi.")
		return
	}

	utils.RespondJSON(w, http.StatusOK, utils.JSONResponse{"message": "Kata sandi berhasil diubah."})
}

func (h *AuthHandler) DeleteUser(w http.ResponseWriter, r *http.Request) {
	targetID := chi.URLParam(r, "id")
	currentUser := middleware.GetUserFromContext(r.Context())

	// Lockout prevention: Owner cannot delete themselves
	if targetID == currentUser.ID {
		utils.RespondError(w, http.StatusBadRequest, "Anda tidak dapat menghapus akun Anda sendiri.")
		return
	}

	result, err := h.DB.Pool.Exec(r.Context(), `DELETE FROM users WHERE id = $1`, targetID)
	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal menghapus pengguna.")
		return
	}

	if result.RowsAffected() == 0 {
		utils.RespondError(w, http.StatusNotFound, "Pengguna tidak ditemukan.")
		return
	}

	utils.RespondJSON(w, http.StatusOK, utils.JSONResponse{"message": "Pengguna berhasil dihapus."})
}
