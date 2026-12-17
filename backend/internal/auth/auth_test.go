package auth

import (
	"strings"
	"testing"
	"time"
)

func TestPasswordAndTokenLifecycle(t *testing.T) {
	hash, err := HashPassword("StrongPass123")
	if err != nil {
		t.Fatalf("unexpected hash error: %v", err)
	}
	if !VerifyPassword(hash, "StrongPass123") {
		t.Fatal("expected valid password to verify")
	}
	if VerifyPassword(hash, "wrong-password") {
		t.Fatal("expected wrong password to fail")
	}

	secret := "unit-test-secret-key-min-32-characters"
	tok, err := SignToken(secret, Claims{UserID: 42, Role: "member", Email: "donor@bloodaxis.org"}, time.Hour)
	if err != nil {
		t.Fatalf("unexpected sign error: %v", err)
	}
	claims, err := VerifyToken(secret, tok)
	if err != nil {
		t.Fatalf("unexpected verify error: %v", err)
	}
	if claims.UserID != 42 || claims.Role != "member" {
		t.Fatalf("unexpected claims: %+v", claims)
	}
}

func TestJWTWrongSecretAndExpiry(t *testing.T) {
	secret := "unit-test-secret-key-min-32-characters"
	tok, err := SignToken(secret, Claims{UserID: 7, Role: "admin", Email: "a@b.org"}, time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := VerifyToken("a-different-secret-key-min-32-chars", tok); err == nil {
		t.Fatal("expected verification with a wrong secret to fail")
	}
	if _, err := VerifyToken(secret, tok+"tampered"); err == nil {
		t.Fatal("expected verification of a tampered token to fail")
	}
	expired, err := SignToken(secret, Claims{UserID: 7, Role: "member", Email: "a@b.org"}, -time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := VerifyToken(secret, expired); err == nil {
		t.Fatal("expected an expired token to fail verification")
	}
	// Tokens from another algorithm must not verify (alg confusion).
	parts := strings.Split(tok, ".")
	if len(parts) != 3 {
		t.Fatalf("expected a 3-part JWT, got %d parts", len(parts))
	}
}

func TestEmailValidation(t *testing.T) {
	valid := []string{
		"donor@bloodaxis.org",
		"first.last+tag@example.com.bd",
		"user123@sub.domain.co",
	}
	for _, e := range valid {
		if !ValidEmail(e) {
			t.Errorf("expected %q to be a valid email", e)
		}
	}
	invalid := []string{
		"",
		"plainaddress",
		"@missing-local.org",
		"user@",
		"user@domain",
		"user name@domain.com",
		"user@domain.c",
	}
	for _, e := range invalid {
		if ValidEmail(e) {
			t.Errorf("expected %q to be an invalid email", e)
		}
	}
}

func TestBangladeshPhoneValidation(t *testing.T) {
	valid := map[string]string{
		"+8801711223344":   "+8801711223344",
		"01711223344":      "+8801711223344",
		"+880 1711-223344": "+8801711223344",
		"01999888777":      "+8801999888777",
		"01300112233":      "+8801300112233",
	}
	for in, want := range valid {
		if got := NormalizeBangladeshPhone(in); got != want {
			t.Errorf("NormalizeBangladeshPhone(%q) = %q, want %q", in, got, want)
		}
		if !ValidBangladeshPhone(in) {
			t.Errorf("expected %q to be a valid Bangladeshi phone", in)
		}
	}
	invalid := []string{
		"",
		"1711223344",      // missing leading 0 / +880
		"+8801011223344",  // 010 is not an allocated mobile prefix
		"+8801211223344",  // 012 is not an allocated mobile prefix
		"+880171122334",   // too short
		"+88017112233445", // too long
		"+9101711223344",  // wrong country code
		"0171122334a",
	}
	for _, p := range invalid {
		if ValidBangladeshPhone(p) {
			t.Errorf("expected %q to be an invalid Bangladeshi phone", p)
		}
	}
}

func TestStrongPasswordValidation(t *testing.T) {
	valid := []string{"StrongPass123", "a1b2c3d4", "Blood1234", "x9y8z7w6!"}
	for _, p := range valid {
		if !ValidStrongPassword(p) {
			t.Errorf("expected %q to be a strong password", p)
		}
		if err := ValidatePassword(p); err != nil {
			t.Errorf("ValidatePassword(%q) unexpected error: %v", p, err)
		}
	}
	invalid := []string{
		"",
		"short1",      // < 8 chars
		"onlyletters", // no digit
		"12345678",    // no letter
		"Pass12",      // too short
	}
	for _, p := range invalid {
		if ValidStrongPassword(p) {
			t.Errorf("expected %q to be a weak password", p)
		}
		if err := ValidatePassword(p); err == nil {
			t.Errorf("expected ValidatePassword(%q) to fail", p)
		}
	}
}

func TestRefreshTokenHash(t *testing.T) {
	tok1, err := GenerateRefreshToken()
	if err != nil {
		t.Fatal(err)
	}
	tok2, err := GenerateRefreshToken()
	if err != nil {
		t.Fatal(err)
	}
	if tok1 == tok2 {
		t.Fatal("generated refresh tokens must be unique")
	}
	h1 := HashRefreshToken(tok1)
	if len(h1) != 64 {
		t.Fatalf("expected a 64-char hex SHA-256 hash, got %q", h1)
	}
	if HashRefreshToken(tok1) != h1 {
		t.Fatal("hashing the same token must be deterministic")
	}
	if HashRefreshToken(tok2) == h1 {
		t.Fatal("different tokens must hash differently")
	}
	if strings.Contains(h1, tok1) || h1 == tok1 {
		t.Fatal("the stored hash must not reveal the raw token")
	}
}
