package handlers

import (
	"strings"
	"testing"
)

func TestGenerateServiceCode(t *testing.T) {
	tests := []struct {
		name     string
		input    string
		expected string
	}{
		{
			name:     "Normal Indonesian service name",
			input:    "Cuci Komplit Wangi",
			expected: "CUCI_KOMPLIT_WANGI",
		},
		{
			name:     "With punctuation and symbols",
			input:    "Cuci + Setrika (Express 6 Jam!)",
			expected: "CUCI_SETRIKA_EXPRESS_6_JAM",
		},
		{
			name:     "Extra whitespace and lowercase",
			input:    "  bedcover   king  size  ",
			expected: "BEDCOVER_KING_SIZE",
		},
		{
			name:     "Very long service name truncated to 30 chars",
			input:    "Layanan Pencucian Karpet Masjid Sangat Tebal Sekali Bersih Higienis",
			expected: "LAYANAN_PENCUCIAN_KARPET_MASJI",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := GenerateServiceCode(tt.input)
			if got != tt.expected {
				t.Errorf("GenerateServiceCode(%q) = %q; want %q", tt.input, got, tt.expected)
			}
		})
	}

	t.Run("Empty input generates SRV_ prefix fallback", func(t *testing.T) {
		got := GenerateServiceCode("")
		if !strings.HasPrefix(got, "SRV_") {
			t.Errorf("Expected fallback prefix SRV_, got %q", got)
		}
	})
}

func TestNormalizeDurationMinutes(t *testing.T) {
	tests := []struct {
		name        string
		minutes     int
		hours       int
		wantMinutes int
		wantHours   int
	}{
		{
			name:        "Given valid minutes (120)",
			minutes:     120,
			hours:       0,
			wantMinutes: 120,
			wantHours:   2,
		},
		{
			name:        "Given 0 minutes with legacy 48 hours",
			minutes:     0,
			hours:       48,
			wantMinutes: 2880,
			wantHours:   48,
		},
		{
			name:        "Given 0 minutes and 0 hours defaults to 1440 (24h)",
			minutes:     0,
			hours:       0,
			wantMinutes: 1440,
			wantHours:   24,
		},
		{
			name:        "Given negative minutes defaults to 1440",
			minutes:     -10,
			hours:       0,
			wantMinutes: 1440,
			wantHours:   24,
		},
		{
			name:        "Given 90 minutes",
			minutes:     90,
			hours:       0,
			wantMinutes: 90,
			wantHours:   1,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			gotMin, gotHr := NormalizeDurationMinutes(tt.minutes, tt.hours)
			if gotMin != tt.wantMinutes || gotHr != tt.wantHours {
				t.Errorf("NormalizeDurationMinutes(%d, %d) = (%d, %d); want (%d, %d)",
					tt.minutes, tt.hours, gotMin, gotHr, tt.wantMinutes, tt.wantHours)
			}
		})
	}
}

func TestServiceCodeSlugConsistency(t *testing.T) {
	nameCases := []struct {
		name string
		want string
	}{
		{"Cuci Sepatu Premium Clean", "CUCI_SEPATU_PREMIUM_CLEAN"},
		{"Setrika Kilat (1 Jam Jadi!)", "SETRIKA_KILAT_1_JAM_JADI"},
		{"Cuci Bedcover & Boneka Jumbo", "CUCI_BEDCOVER_BONEKA_JUMBO"},
	}

	for _, tc := range nameCases {
		code := GenerateServiceCode(tc.name)
		if code != tc.want {
			t.Errorf("GenerateServiceCode(%q) = %q; want %q", tc.name, code, tc.want)
		}
	}
}
