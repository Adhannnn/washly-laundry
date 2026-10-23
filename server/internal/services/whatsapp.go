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
)

type WhatsAppService struct {
	BaseURL    string
	Session    string
	httpClient *http.Client
}

type WhatsAppStatusResponse struct {
	Connected   bool   `json:"connected"`
	Status      string `json:"status"` // WORKING, SCAN_QR_CODE, STARTING, STOPPED, FAILED, OFFLINE
	Phone       string `json:"phone,omitempty"`
	SessionName string `json:"session_name"`
	Error       string `json:"error,omitempty"`
}

func NewWhatsAppService(baseURL, session string) *WhatsAppService {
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
		httpClient: &http.Client{
			Timeout: 15 * time.Second,
		},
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
	url := fmt.Sprintf("%s/api/sessions/%s", s.BaseURL, s.Session)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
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

	if resp.StatusCode == http.StatusNotFound {
		// Session might not be initialized yet in WAHA - auto initialize!
		_ = s.EnsureSession(ctx)
		return &WhatsAppStatusResponse{
			Connected:   false,
			Status:      "STARTING",
			SessionName: s.Session,
			Error:       "Menginisialisasi sesi WhatsApp baru... Silakan klik Cek Status beberapa saat lagi.",
		}, nil
	}

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}

	var sessionData struct {
		Name   string `json:"name"`
		Status string `json:"status"` // WORKING, SCAN_QR_CODE, STARTING, STOPPED, FAILED
		Me     struct {
			ID   string `json:"id"`
			Push string `json:"pushName"`
		} `json:"me"`
	}

	if err := json.Unmarshal(body, &sessionData); err != nil {
		return nil, fmt.Errorf("failed to parse WAHA session status: %w", err)
	}

	phone := ""
	if sessionData.Me.ID != "" {
		phone = strings.Split(sessionData.Me.ID, "@")[0]
		phone = strings.Split(phone, ":")[0]
	}

	connected := sessionData.Status == "WORKING"

	return &WhatsAppStatusResponse{
		Connected:   connected,
		Status:      sessionData.Status,
		Phone:       phone,
		SessionName: s.Session,
	}, nil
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
	postReq.Header.Set("Content-Type", "application/json")
	resp, err := s.httpClient.Do(postReq)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	// If session already exists but is stopped, call start
	if resp.StatusCode >= 400 {
		startURL := fmt.Sprintf("%s/api/sessions/%s/start", s.BaseURL, s.Session)
		startReq, _ := http.NewRequestWithContext(ctx, http.MethodPost, startURL, nil)
		if startResp, startErr := s.httpClient.Do(startReq); startErr == nil {
			defer startResp.Body.Close()
		}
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
		QR    string `json:"qr"`
		Image string `json:"image"`
	}
	if err := json.Unmarshal(body, &jsonResp); err == nil {
		if jsonResp.Image != "" {
			return jsonResp.Image, nil
		}
		if jsonResp.QR != "" {
			return jsonResp.QR, nil
		}
	}

	return string(body), nil
}

// GetQRCode fetches the QR code for pairing WhatsApp
func (s *WhatsAppService) GetQRCode(ctx context.Context) (string, error) {
	url := fmt.Sprintf("%s/api/sessions/%s/auth/qr", s.BaseURL, s.Session)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return "", err
	}
	req.Header.Set("Accept", "image/png, application/json")

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return "", fmt.Errorf("gagal menghubungi WAHA: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusOK {
		return s.parseQRResponse(resp)
	}

	// If not ready or 404, ensure session and retry once
	_ = s.EnsureSession(ctx)
	time.Sleep(1 * time.Second)

	retryReq, _ := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	retryReq.Header.Set("Accept", "image/png, application/json")
	retryResp, retryErr := s.httpClient.Do(retryReq)
	if retryErr == nil && retryResp.StatusCode == http.StatusOK {
		defer retryResp.Body.Close()
		return s.parseQRResponse(retryResp)
	}
	if retryResp != nil {
		defer retryResp.Body.Close()
	}

	body, _ := io.ReadAll(resp.Body)
	return "", fmt.Errorf("WAHA QR belum siap (%d): %s", resp.StatusCode, string(body))
}

// RestartSession restarts or boots up the WAHA session
func (s *WhatsAppService) RestartSession(ctx context.Context) error {
	url := fmt.Sprintf("%s/api/sessions/%s/restart", s.BaseURL, s.Session)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, nil)
	if err != nil {
		return err
	}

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
