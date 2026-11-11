package services

import (
	"context"
	"io"
	"net/http"
	"strings"
	"testing"
)

type roundTripFunc func(req *http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(req *http.Request) (*http.Response, error) {
	return f(req)
}

func TestNormalizePhone(t *testing.T) {
	svc := NewWhatsAppService("http://localhost:3000", "default", "washlytest2026")

	tests := []struct {
		input    string
		expected string
	}{
		{"081234567890", "6281234567890"},
		{"+6281234567890", "6281234567890"},
		{"6281234567890", "6281234567890"},
		{"812-3456-7890", "6281234567890"},
		{"0812-3456-7890", "6281234567890"},
		{"0812 3456 7890", "6281234567890"},
		{"+62 812-3456-7890", "6281234567890"},
	}

	for _, tt := range tests {
		got := svc.NormalizePhone(tt.input)
		if got != tt.expected {
			t.Errorf("NormalizePhone(%q) = %q; want %q", tt.input, got, tt.expected)
		}
	}
}

func TestFormatChatID(t *testing.T) {
	svc := NewWhatsAppService("http://localhost:3000", "default", "washlytest2026")

	tests := []struct {
		input    string
		expected string
	}{
		{"081234567890", "6281234567890@c.us"},
		{"+6281234567890", "6281234567890@c.us"},
		{"6281234567890@c.us", "6281234567890@c.us"},
	}

	for _, tt := range tests {
		got := svc.FormatChatID(tt.input)
		if got != tt.expected {
			t.Errorf("FormatChatID(%q) = %q; want %q", tt.input, got, tt.expected)
		}
	}
}

func TestDeleteSession(t *testing.T) {
	calledLogout := false
	calledDelete := false
	calledCreate := false

	svc := NewWhatsAppService("http://mock-waha", "test-sess", "secret-key")
	svc.httpClient.Transport = roundTripFunc(func(req *http.Request) (*http.Response, error) {
		if strings.Contains(req.URL.Path, "/logout") && req.Method == http.MethodPost {
			calledLogout = true
			return &http.Response{
				StatusCode: http.StatusOK,
				Body:       io.NopCloser(strings.NewReader(`{"success":true}`)),
				Header:     make(http.Header),
			}, nil
		}
		if req.URL.Path == "/api/sessions/test-sess" && req.Method == http.MethodDelete {
			calledDelete = true
			return &http.Response{
				StatusCode: http.StatusOK,
				Body:       io.NopCloser(strings.NewReader(`{"success":true}`)),
				Header:     make(http.Header),
			}, nil
		}
		if req.URL.Path == "/api/sessions" && req.Method == http.MethodPost {
			calledCreate = true
			return &http.Response{
				StatusCode: http.StatusOK,
				Body:       io.NopCloser(strings.NewReader(`{"name":"test-sess"}`)),
				Header:     make(http.Header),
			}, nil
		}
		return &http.Response{
			StatusCode: http.StatusOK,
			Body:       io.NopCloser(strings.NewReader(`{}`)),
			Header:     make(http.Header),
		}, nil
	})

	err := svc.DeleteSession(context.Background())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if !calledLogout {
		t.Error("expected logout to be called")
	}
	if !calledDelete {
		t.Error("expected delete session to be called")
	}
	if !calledCreate {
		t.Error("expected session recreation to be called")
	}
}
