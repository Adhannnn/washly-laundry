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

func TestCleanPhoneDigits(t *testing.T) {
	tests := []struct {
		input    string
		expected string
	}{
		{"", ""},
		{"0813-8327-6936", "081383276936"},
		{"+62 812-1150-2261", "6281211502261"},
		{"0815 1851 519", "08151851519"},
		{"(021) 123456", "021123456"},
		{"081299887766", "081299887766"},
	}

	for _, tc := range tests {
		actual := CleanPhoneDigits(tc.input)
		if actual != tc.expected {
			t.Errorf("CleanPhoneDigits(%q) = %q; expected %q", tc.input, actual, tc.expected)
		}
	}
}
