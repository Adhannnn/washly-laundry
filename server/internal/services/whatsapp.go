package services

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/Adhannnn/washly-laundry/server/internal/utils"
)

type WhatsAppService struct {
	BaseURL    string
	Session    string
	APIKey     string
	httpClient *http.Client
}

type WhatsAppStatusResponse struct {
	Connected   bool   `json:"connected"`
	Status      string `json:"status"` // WORKING, SCAN_QR_CODE, STARTING, STOPPED, FAILED, OFFLINE
	Phone       string `json:"phone,omitempty"`
	SessionName string `json:"session_name"`
	Error       string `json:"error,omitempty"`
}

func NewWhatsAppService(baseURL, session, apiKey string) *WhatsAppService {
	cleanURL := strings.TrimRight(baseURL, "/")
	if cleanURL == "" {
		cleanURL = "http://localhost:3000"
	}
	if session == "" {
		session = "default"
	}

	return &WhatsAppService{
		BaseURL: cleanURL,
		Session: session,
		APIKey:  apiKey,
		httpClient: &http.Client{
			Timeout: 15 * time.Second,
		},
	}
}

// decorateRequest adds authentication headers (X-Api-Key) if configured
func (s *WhatsAppService) decorateRequest(req *http.Request) {
	if s.APIKey != "" {
		req.Header.Set("X-Api-Key", s.APIKey)
	}
}

// NormalizePhone converts local Indonesian numbers (08xxx, +62xxx) to standard international digits (628xxx)
func (s *WhatsAppService) NormalizePhone(phone string) string {
	// Strip all non-digit characters
	reg := regexp.MustCompile(`\D`)
	digits := reg.ReplaceAllString(phone, "")

	if strings.HasPrefix(digits, "0") {
		digits = "62" + digits[1:]
	} else if strings.HasPrefix(digits, "8") {
		digits = "62" + digits
	}

	return digits
}

// FormatChatID converts digits to WAHA chatId format (e.g. 628123456789@c.us)
func (s *WhatsAppService) FormatChatID(phone string) string {
	digits := s.NormalizePhone(phone)
	if digits == "" {
		return ""
	}
	if strings.HasSuffix(digits, "@c.us") {
		return digits
	}
	return digits + "@c.us"
}

// GetSessionStatus checks the current status of the WhatsApp session in WAHA
func (s *WhatsAppService) GetSessionStatus(ctx context.Context) (*WhatsAppStatusResponse, error) {
	// 1. First query /api/sessions?all=true to retrieve all session states safely
	listURL := fmt.Sprintf("%s/api/sessions?all=true", s.BaseURL)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, listURL, nil)
	if err != nil {
		return nil, err
	}
	s.decorateRequest(req)
	req.Header.Set("Accept", "application/json")

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return &WhatsAppStatusResponse{
			Connected:   false,
			Status:      "OFFLINE",
			SessionName: s.Session,
			Error:       fmt.Sprintf("WAHA service unreachable: %v", err),
		}, nil
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}

	// Try unmarshaling list of sessions
	var sessions []struct {
		Name   string `json:"name"`
		Status string `json:"status"` // WORKING, SCAN_QR_CODE, STARTING, STOPPED, FAILED
		Me     *struct {
			ID   string `json:"id"`
			Push string `json:"pushName"`
		} `json:"me"`
	}

	found := false
	var targetSession struct {
		Name   string `json:"name"`
		Status string `json:"status"`
		Me     *struct {
			ID   string `json:"id"`
			Push string `json:"pushName"`
		} `json:"me"`
	}

	if err := json.Unmarshal(body, &sessions); err == nil && len(sessions) > 0 {
		for _, sess := range sessions {
			if sess.Name == s.Session {
				targetSession = sess
				found = true
				break
			}
		}
	} else {
		// Fallback: try parsing single session object
		var single struct {
			Name   string `json:"name"`
			Status string `json:"status"`
			Me     *struct {
				ID   string `json:"id"`
				Push string `json:"pushName"`
			} `json:"me"`
		}
		if err := json.Unmarshal(body, &single); err == nil && single.Name != "" {
			targetSession = single
			found = true
		}
	}

	if !found {
		// Session does not exist yet in WAHA - auto initialize!
		_ = s.EnsureSession(ctx)
		return &WhatsAppStatusResponse{
			Connected:   false,
			Status:      "STARTING",
			SessionName: s.Session,
			Error:       "Menginisialisasi sesi WhatsApp baru... Silakan klik Cek Status beberapa saat lagi.",
		}, nil
	}

	phone := ""
	if targetSession.Me != nil && targetSession.Me.ID != "" {
		phone = strings.Split(targetSession.Me.ID, "@")[0]
		phone = strings.Split(phone, ":")[0]
	}

	// If session status is STOPPED, trigger start in background safely
	if targetSession.Status == "STOPPED" {
		utils.SafeGo("waha-start-stopped-session", func() {
			_ = s.StartSession(context.Background())
		})
	}

	connected := targetSession.Status == "WORKING"

	return &WhatsAppStatusResponse{
		Connected:   connected,
		Status:      targetSession.Status,
		Phone:       phone,
		SessionName: s.Session,
	}, nil
}

// StartSession boots an existing stopped session
func (s *WhatsAppService) StartSession(ctx context.Context) error {
	url := fmt.Sprintf("%s/api/sessions/%s/start", s.BaseURL, s.Session)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, nil)
	if err != nil {
		return err
	}
	s.decorateRequest(req)
	resp, err := s.httpClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	return nil
}

// EnsureSession makes sure the session is created and started in WAHA
func (s *WhatsAppService) EnsureSession(ctx context.Context) error {
	createURL := fmt.Sprintf("%s/api/sessions", s.BaseURL)
	payload := map[string]interface{}{
		"name":  s.Session,
		"start": true,
	}
	jsonBytes, _ := json.Marshal(payload)
	postReq, err := http.NewRequestWithContext(ctx, http.MethodPost, createURL, bytes.NewBuffer(jsonBytes))
	if err != nil {
		return err
	}
	s.decorateRequest(postReq)
	postReq.Header.Set("Content-Type", "application/json")
	resp, err := s.httpClient.Do(postReq)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	// If session already exists but is stopped, call start
	if resp.StatusCode >= 400 {
		_ = s.StartSession(ctx)
	}
	return nil
}

// parseQRResponse extracts data URL or string from WAHA response
func (s *WhatsAppService) parseQRResponse(resp *http.Response) (string, error) {
	contentType := resp.Header.Get("Content-Type")
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return "", err
	}

	if strings.Contains(contentType, "image") {
		// Convert binary PNG to data URI
		b64 := base64.StdEncoding.EncodeToString(body)
		return fmt.Sprintf("data:image/png;base64,%s", b64), nil
	}

	// Try JSON format
	var jsonResp struct {
		Data     string `json:"data"`
		Mimetype string `json:"mimetype"`
		QR       string `json:"qr"`
		Value    string `json:"value"`
		Image    string `json:"image"`
	}
	if err := json.Unmarshal(body, &jsonResp); err == nil {
		if jsonResp.Data != "" {
			mime := jsonResp.Mimetype
			if mime == "" {
				mime = "image/png"
			}
			return fmt.Sprintf("data:%s;base64,%s", mime, jsonResp.Data), nil
		}
		if jsonResp.Image != "" {
			return jsonResp.Image, nil
		}
		if jsonResp.QR != "" {
			return jsonResp.QR, nil
		}
		if jsonResp.Value != "" {
			return jsonResp.Value, nil
		}
	}

	return string(body), nil
}

// GetQRCode fetches the QR code for pairing WhatsApp
func (s *WhatsAppService) GetQRCode(ctx context.Context) (string, error) {
	// 1. Ensure session is started in WAHA
	_ = s.EnsureSession(ctx)

	// Try both WAHA endpoint formats:
	// 1. /api/{session}/auth/qr (Standard WAHA endpoint)
	// 2. /api/sessions/{session}/auth/qr (Legacy / alternative)
	endpoints := []string{
		fmt.Sprintf("%s/api/%s/auth/qr?format=image", s.BaseURL, s.Session),
		fmt.Sprintf("%s/api/%s/auth/qr", s.BaseURL, s.Session),
		fmt.Sprintf("%s/api/sessions/%s/auth/qr", s.BaseURL, s.Session),
	}

	var lastErr error
	for _, url := range endpoints {
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
		if err != nil {
			lastErr = err
			continue
		}
		s.decorateRequest(req)
		req.Header.Set("Accept", "image/png, application/json")

		resp, err := s.httpClient.Do(req)
		if err != nil {
			lastErr = err
			continue
		}

		if resp.StatusCode == http.StatusOK {
			defer resp.Body.Close()
			return s.parseQRResponse(resp)
		}
		resp.Body.Close()
	}

	// If not ready on first try, wait 1.5s for Baileys socket to initialize and retry once
	time.Sleep(1500 * time.Millisecond)
	retryURL := fmt.Sprintf("%s/api/%s/auth/qr", s.BaseURL, s.Session)
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, retryURL, nil)
	s.decorateRequest(req)
	req.Header.Set("Accept", "image/png, application/json")
	if resp, err := s.httpClient.Do(req); err == nil {
		defer resp.Body.Close()
		if resp.StatusCode == http.StatusOK {
			return s.parseQRResponse(resp)
		}
		body, _ := io.ReadAll(resp.Body)
		return "", fmt.Errorf("WAHA QR belum siap (HTTP %d): %s", resp.StatusCode, string(body))
	}

	return "", fmt.Errorf("gagal memuat QR dari WhatsApp Gateway: %v", lastErr)
}

// RestartSession restarts or boots up the WAHA session
func (s *WhatsAppService) RestartSession(ctx context.Context) error {
	url := fmt.Sprintf("%s/api/sessions/%s/restart", s.BaseURL, s.Session)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, nil)
	if err != nil {
		return err
	}
	s.decorateRequest(req)

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("gagal menghubungi WAHA restart: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		return s.EnsureSession(ctx)
	}

	return nil
}

// DeleteSession logs out from WhatsApp, deletes the stored session from WAHA, and re-initializes a fresh blank session
func (s *WhatsAppService) DeleteSession(ctx context.Context) error {
	// 1. Try logout endpoint to cleanly unlink device from WhatsApp
	logoutURL := fmt.Sprintf("%s/api/sessions/%s/logout", s.BaseURL, s.Session)
	reqLogout, err := http.NewRequestWithContext(ctx, http.MethodPost, logoutURL, nil)
	if err == nil {
		s.decorateRequest(reqLogout)
		if resp, err := s.httpClient.Do(reqLogout); err == nil {
			_ = resp.Body.Close()
		}
	}

	// Also try alternative endpoint /api/{session}/logout
	altLogoutURL := fmt.Sprintf("%s/api/%s/logout", s.BaseURL, s.Session)
	reqAlt, err := http.NewRequestWithContext(ctx, http.MethodPost, altLogoutURL, nil)
	if err == nil {
		s.decorateRequest(reqAlt)
		if resp, err := s.httpClient.Do(reqAlt); err == nil {
			_ = resp.Body.Close()
		}
	}

	// 2. Call DELETE /api/sessions/{session} to wipe out credentials/tokens on disk
	delURL := fmt.Sprintf("%s/api/sessions/%s", s.BaseURL, s.Session)
	reqDel, err := http.NewRequestWithContext(ctx, http.MethodDelete, delURL, nil)
	if err != nil {
		return err
	}
	s.decorateRequest(reqDel)

	respDel, err := s.httpClient.Do(reqDel)
	if err != nil {
		return fmt.Errorf("gagal menghubungi WAHA untuk hapus sesi: %w", err)
	}
	defer respDel.Body.Close()

	// 3. Re-initialize fresh session so next QR scan is instant
	_ = s.EnsureSession(ctx)

	return nil
}

// SendTextMessage dispatches a WhatsApp text message to a customer
func (s *WhatsAppService) SendTextMessage(ctx context.Context, phone, message string) error {
	chatID := s.FormatChatID(phone)
	if chatID == "" {
		return fmt.Errorf("nomor telepon pelanggan tidak valid: %s", phone)
	}

	payload := map[string]interface{}{
		"chatId":  chatID,
		"text":    message,
		"session": s.Session,
	}

	jsonBytes, err := json.Marshal(payload)
	if err != nil {
		return fmt.Errorf("failed to marshal WAHA request: %w", err)
	}

	url := fmt.Sprintf("%s/api/sendText", s.BaseURL)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewBuffer(jsonBytes))
	if err != nil {
		return err
	}
	s.decorateRequest(req)
	req.Header.Set("Content-Type", "application/json")

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("gagal mengirim pesan ke WAHA worker: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		respBody, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("WAHA rejected sendText (%d): %s", resp.StatusCode, string(respBody))
	}

	return nil
}
