package utils

import (
	"strings"
	"unicode"
)

// MaskPhone masks the middle digits of a phone number for customer privacy (e.g. 0812****7890)
func MaskPhone(phone string) string {
	if len(phone) <= 6 {
		return phone
	}
	prefixLen := 4
	if len(phone) < 8 {
		prefixLen = 2
	}
	return phone[:prefixLen] + "****" + phone[len(phone)-4:]
}

// CleanPhoneDigits extracts only numeric digits from a phone number string, removing hyphens, spaces, and punctuation
func CleanPhoneDigits(phone string) string {
	var sb strings.Builder
	for _, r := range phone {
		if unicode.IsDigit(r) {
			sb.WriteRune(r)
		}
	}
	return sb.String()
}
