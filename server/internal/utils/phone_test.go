package utils

import "testing"

func TestMaskPhone(t *testing.T) {
	tests := []struct {
		input    string
		expected string
	}{
		{"", ""},
		{"0812", "0812"},
		{"081234567890", "0812****7890"},
		{"6281298765432", "6281****5432"},
		{"1234567", "12****4567"},
	}

	for _, tc := range tests {
		actual := MaskPhone(tc.input)
		if actual != tc.expected {
			t.Errorf("MaskPhone(%q) = %q; expected %q", tc.input, actual, tc.expected)
		}
	}
}
