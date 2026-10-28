package utils

import "fmt"

// FormatRupiah formats a numeric amount into Indonesian Rupiah thousand dot-separated format (e.g. 50.000)
func FormatRupiah(amount float64) string {
	intAmount := int64(amount)
	str := fmt.Sprintf("%d", intAmount)
	n := len(str)
	if n <= 3 {
		return str
	}
	var out []byte
	rem := n % 3
	if rem > 0 {
		out = append(out, str[:rem]...)
		if rem < n {
			out = append(out, '.')
		}
	}
	for i := rem; i < n; i += 3 {
		out = append(out, str[i:i+3]...)
		if i+3 < n {
			out = append(out, '.')
		}
	}
	return string(out)
}
