package utils

import "testing"

func TestFormatRupiah(t *testing.T) {
	tests := []struct {
		input    float64
		expected string
	}{
		{0, "0"},
		{500, "500"},
		{1000, "1.000"},
		{25000, "25.000"},
		{150000, "150.000"},
		{1250000, "1.250.000"},
	}

	for _, tt := range tests {
		got := FormatRupiah(tt.input)
		if got != tt.expected {
			t.Errorf("FormatRupiah(%f) = %q; want %q", tt.input, got, tt.expected)
		}
	}
}
