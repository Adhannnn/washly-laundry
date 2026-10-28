package services

import (
	"testing"
)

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
