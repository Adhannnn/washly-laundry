package handlers

import (
	"testing"
)

func TestShouldRequireIroning(t *testing.T) {
	tests := []struct {
		name       string
		ironOption bool
		itemName   string
		expected   bool
	}{
		{
			name:       "Cuci basah only should not require ironing",
			ironOption: false,
			itemName:   "1x Cuci (Cuci Basah)",
			expected:   false,
		},
		{
			name:       "Cuci kering only should not require ironing",
			ironOption: false,
			itemName:   "1x Cuci Kering (Lipat)",
			expected:   false,
		},
		{
			name:       "Dryer only should not require ironing",
			ironOption: false,
			itemName:   "Pengeringan 10kg",
			expected:   false,
		},
		{
			name:       "Setrika reguler should require ironing",
			ironOption: false,
			itemName:   "1x Setrika Reguler",
			expected:   true,
		},
		{
			name:       "Cuci + Setrika combo should require ironing",
			ironOption: false,
			itemName:   "Cuci + Setrika 5kg",
			expected:   true,
		},
		{
			name:       "Gosok kilat should require ironing",
			ironOption: false,
			itemName:   "Gosok Kilat Express",
			expected:   true,
		},
		{
			name:       "Iron only English keyword should require ironing",
			ironOption: false,
			itemName:   "Bedcover Iron Only",
			expected:   true,
		},
		{
			name:       "Explicit ironOption true should require ironing regardless of name",
			ironOption: true,
			itemName:   "Custom Laundry",
			expected:   true,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := ShouldRequireIroning(tt.ironOption, tt.itemName)
			if got != tt.expected {
				t.Errorf("ShouldRequireIroning(%v, %q) = %v; want %v", tt.ironOption, tt.itemName, got, tt.expected)
			}
		})
	}
}
