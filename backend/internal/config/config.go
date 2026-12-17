package config

import (
	"fmt"
	"os"
	"strings"
)

type Config struct {
	Port        string
	DatabaseURL string
	JWTSecret   string
	CORSOrigin  string
	// Environment is "development" by default; set BLOODAXIS_ENV=production
	// (or APP_ENV=production) for deployed environments.
	Environment string
}

func Load() Config {
	return Config{
		Port:        getEnv("PORT", "8080"),
		DatabaseURL: getEnv("DATABASE_URL", "postgres://bloodaxis:bloodaxis@localhost:5432/bloodaxis_db?sslmode=disable"),
		JWTSecret:   getEnv("JWT_SECRET", ""),
		CORSOrigin:  getEnv("CORS_ORIGIN", "http://localhost:3000"),
		Environment: getEnv("BLOODAXIS_ENV", getEnv("APP_ENV", "development")),
	}
}

// IsProduction reports whether the server runs in a production environment.
func (c Config) IsProduction() bool {
	return strings.EqualFold(strings.TrimSpace(c.Environment), "production")
}

var knownBadSecrets = []string{
	"",
	"change-me",
	"change-me-in-production-min-32-chars",
	"bloodaxis-dev-secret-change-in-production-32chars",
	"bloodaxis-dev-secret",
	"dev-secret",
	"test-secret",
	"secret",
}

// Validate fails closed: the server must NOT boot with a weak or placeholder
// JWT secret, and must not use the default database password in production.
// The returned error tells the operator how to fix it.
func (c Config) Validate() error {
	secret := c.JWTSecret
	if len(secret) < 32 {
		return fmt.Errorf("JWT_SECRET must be at least 32 characters (got %d); generate a strong secret with scripts/generate-secrets.sh and set JWT_SECRET", len(secret))
	}
	lower := strings.ToLower(secret)
	for _, bad := range knownBadSecrets {
		if bad != "" && lower == bad {
			return fmt.Errorf("JWT_SECRET is a known placeholder/default value; generate a strong secret with scripts/generate-secrets.sh and set JWT_SECRET")
		}
	}
	if strings.Contains(lower, "change-me") || strings.Contains(lower, "change-in-production") || strings.Contains(lower, "bloodaxis-dev-secret") {
		return fmt.Errorf("JWT_SECRET looks like a placeholder/default value; generate a strong secret with scripts/generate-secrets.sh and set JWT_SECRET")
	}
	if c.IsProduction() {
		u := c.DatabaseURL
		if strings.Contains(u, "bloodaxis:bloodaxis@") || strings.Contains(u, "://bloodaxis:bloodaxis") || strings.Contains(u, "password=bloodaxis") {
			return fmt.Errorf("DATABASE_URL still uses the default database password in production; set a strong POSTGRES_PASSWORD / DATABASE_URL (see scripts/generate-secrets.sh)")
		}
		if c.CORSOrigin == "http://localhost:3000" {
			return fmt.Errorf("CORS_ORIGIN is still the localhost default in production; set CORS_ORIGIN to the deployed frontend origin")
		}
	}
	return nil
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
