package auth

import (
	"errors"
	"regexp"
	"strings"
)

var (
	// emailRe is a pragmatic RFC-5322-subset check: local@domain.tld.
	emailRe = regexp.MustCompile(`^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$`)

	// bangladeshPhoneRe accepts +8801[3-9]xxxxxxxx and 01[3-9]xxxxxxxx.
	// Bangladesh mobile prefixes are 013–019; 010/011/012 are not allocated.
	bangladeshPhoneRe = regexp.MustCompile(`^(\+8801[3-9]\d{8}|01[3-9]\d{8})$`)
)

// ValidEmail reports whether s looks like a deliverable email address.
func ValidEmail(s string) bool {
	s = strings.TrimSpace(s)
	if len(s) > 160 || strings.Contains(s, " ") {
		return false
	}
	return emailRe.MatchString(s)
}

// NormalizeBangladeshPhone strips spaces and dashes and returns the
// canonical +880 form, or "" when the input is not a valid Bangladeshi
// mobile number.
func NormalizeBangladeshPhone(s string) string {
	s = strings.ReplaceAll(strings.ReplaceAll(strings.TrimSpace(s), " ", ""), "-", "")
	if !bangladeshPhoneRe.MatchString(s) {
		return ""
	}
	if strings.HasPrefix(s, "01") {
		return "+880" + s[1:]
	}
	return s
}

// ValidBangladeshPhone reports whether s is a valid Bangladeshi mobile number.
func ValidBangladeshPhone(s string) bool {
	return NormalizeBangladeshPhone(s) != ""
}

// ValidStrongPassword requires >= 8 characters with at least one letter
// and one digit.
func ValidStrongPassword(s string) bool {
	if len(s) < 8 {
		return false
	}
	var hasLetter, hasDigit bool
	for _, r := range s {
		switch {
		case r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z':
			hasLetter = true
		case r >= '0' && r <= '9':
			hasDigit = true
		}
	}
	return hasLetter && hasDigit
}

// ValidatePassword returns a user-facing error when the password is weak.
func ValidatePassword(s string) error {
	if len(s) < 8 {
		return errors.New("password must be at least 8 characters")
	}
	if !ValidStrongPassword(s) {
		return errors.New("password must contain at least one letter and one digit")
	}
	return nil
}
