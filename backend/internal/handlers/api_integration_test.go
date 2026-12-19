package handlers

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/rzprince/bloodaxis/backend/internal/db"
)

// openTestPool returns a live pool, or skips the test when DATABASE_URL is
// unset or the database is unreachable (CI without Postgres).
func openTestPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		t.Skip("DATABASE_URL is not set; skipping integration test")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Skipf("cannot connect to DATABASE_URL: %v", err)
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		t.Skipf("database unreachable: %v", err)
	}
	return pool
}

func TestIntegrationMigrationsAndExpiry(t *testing.T) {
	pool := openTestPool(t)
	defer pool.Close()
	ctx := context.Background()

	// Embedded migrations must apply cleanly (tracked, idempotent).
	if err := db.EnsureSchemaAndSeed(ctx, pool); err != nil {
		t.Fatalf("EnsureSchemaAndSeed failed: %v", err)
	}
	// Second run must be a no-op (migration tracking).
	if err := db.EnsureSchemaAndSeed(ctx, pool); err != nil {
		t.Fatalf("second EnsureSchemaAndSeed failed: %v", err)
	}

	var divisions, districts, upazilas int
	_ = pool.QueryRow(ctx, `SELECT COUNT(*) FROM locations WHERE location_level = 'division'`).Scan(&divisions)
	_ = pool.QueryRow(ctx, `SELECT COUNT(*) FROM locations WHERE location_level = 'district'`).Scan(&districts)
	_ = pool.QueryRow(ctx, `SELECT COUNT(*) FROM locations WHERE location_level = 'upazila'`).Scan(&upazilas)
	if divisions != 8 {
		t.Fatalf("divisions = %d, want 8", divisions)
	}
	if districts != 64 {
		t.Fatalf("districts = %d, want 64", districts)
	}
	if upazilas < 73 {
		t.Fatalf("upazilas = %d, want at least 73", upazilas)
	}

	api := &API{DB: pool, JWTSecret: "integration-test-secret-min-32-chars"}

	// A stale open request must be expired by the sweeper function.
	var locID int64
	if err := pool.QueryRow(ctx, `SELECT location_id FROM locations WHERE location_level = 'upazila' LIMIT 1`).Scan(&locID); err != nil {
		t.Fatalf("no upazila location: %v", err)
	}
	var requesterID int64
	_ = pool.QueryRow(ctx, `
		INSERT INTO users (full_name, email, password_hash, role)
		VALUES ('Integration Tester', 'integration-test@bloodaxis.test', 'x', 'member')
		ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name
		RETURNING user_id
	`).Scan(&requesterID)
	var reqID int64
	_ = pool.QueryRow(ctx, `
		INSERT INTO blood_requests (requester_id, location_id, blood_group, component, units_requested, urgency, needed_by, request_status)
		VALUES ($1, $2, 'O+', 'whole_blood', 1, 'routine', NOW() - INTERVAL '1 hour', 'open')
		RETURNING request_id
	`, requesterID, locID).Scan(&reqID)
	n, err := api.ExpireStaleRequests(ctx)
	if err != nil {
		t.Fatalf("ExpireStaleRequests failed: %v", err)
	}
	if n < 1 {
		t.Fatal("ExpireStaleRequests should have expired at least one stale request")
	}
	var status string
	_ = pool.QueryRow(ctx, `SELECT request_status FROM blood_requests WHERE request_id = $1`, reqID).Scan(&status)
	if status != "expired" {
		t.Fatalf("request status = %q, want expired", status)
	}

	// A fresh open request must NOT be expired.
	var freshID int64
	_ = pool.QueryRow(ctx, `
		INSERT INTO blood_requests (requester_id, location_id, blood_group, component, units_requested, urgency, needed_by, request_status)
		VALUES ($1, $2, 'O+', 'whole_blood', 1, 'routine', NOW() + INTERVAL '2 hours', 'open')
		RETURNING request_id
	`, requesterID, locID).Scan(&freshID)
	if _, err := api.ExpireStaleRequests(ctx); err != nil {
		t.Fatalf("second ExpireStaleRequests failed: %v", err)
	}
	_ = pool.QueryRow(ctx, `SELECT request_status FROM blood_requests WHERE request_id = $1`, freshID).Scan(&status)
	if status != "open" {
		t.Fatalf("fresh request status = %q, want open", status)
	}
	_, _ = pool.Exec(ctx, `DELETE FROM blood_requests WHERE request_id IN ($1, $2)`, reqID, freshID)
	_, _ = pool.Exec(ctx, `DELETE FROM users WHERE user_id = $1`, requesterID)
}

func TestIntegrationRegisterValidation(t *testing.T) {
	pool := openTestPool(t)
	defer pool.Close()
	ctx := context.Background()
	if err := db.EnsureSchemaAndSeed(ctx, pool); err != nil {
		t.Fatalf("EnsureSchemaAndSeed failed: %v", err)
	}
	api := &API{DB: pool, JWTSecret: "integration-test-secret-min-32-chars"}

	var locID int64
	if err := pool.QueryRow(ctx, `SELECT location_id FROM locations WHERE location_level = 'upazila' LIMIT 1`).Scan(&locID); err != nil {
		t.Fatalf("no upazila location: %v", err)
	}

	call := func(payload map[string]any) int {
		b, _ := json.Marshal(payload)
		req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/register", bytes.NewReader(b))
		rec := httptest.NewRecorder()
		api.Register(rec, req)
		return rec.Code
	}

	// Member without a blood group must be rejected (no silent O+ default).
	if code := call(map[string]any{
		"full_name": "No Group", "email": "nogroup@bloodaxis.test",
		"password": "StrongPass123", "role": "member", "location_id": locID,
	}); code != http.StatusBadRequest {
		t.Fatalf("register without blood_group: got %d, want 400", code)
	}
	// Weak password must be rejected.
	if code := call(map[string]any{
		"full_name": "Weak", "email": "weak@bloodaxis.test",
		"password": "password", "role": "member", "blood_group": "O+", "location_id": locID,
	}); code != http.StatusBadRequest {
		t.Fatalf("register with weak password: got %d, want 400", code)
	}
	// Invalid email must be rejected.
	if code := call(map[string]any{
		"full_name": "Bad Email", "email": "not-an-email",
		"password": "StrongPass123", "role": "member", "blood_group": "O+", "location_id": locID,
	}); code != http.StatusBadRequest {
		t.Fatalf("register with invalid email: got %d, want 400", code)
	}
	// A valid member registration must succeed and return a refresh token.
	b, _ := json.Marshal(map[string]any{
		"full_name": "Valid Member", "email": "valid-member@bloodaxis.test",
		"password": "StrongPass123", "role": "member", "blood_group": "O+", "location_id": locID,
		"phone": "01711223344",
	})
	req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/register", bytes.NewReader(b))
	rec := httptest.NewRecorder()
	api.Register(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("valid register: got %d, want 201 (%s)", rec.Code, rec.Body.String())
	}
	var resp map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("register response is not JSON: %v", err)
	}
	if resp["token"] == nil || resp["refresh_token"] == nil {
		t.Fatal("register response must include both token and refresh_token")
	}
	// Duplicate email must be a 409.
	if code := call(map[string]any{
		"full_name": "Valid Member", "email": "valid-member@bloodaxis.test",
		"password": "StrongPass123", "role": "member", "blood_group": "O+", "location_id": locID,
	}); code != http.StatusConflict {
		t.Fatalf("duplicate register: got %d, want 409", code)
	}

	// Health must report the database as ok.
	hreq := httptest.NewRequest(http.MethodGet, "/health", nil)
	hrec := httptest.NewRecorder()
	api.Health(hrec, hreq)
	var health map[string]any
	if err := json.Unmarshal(hrec.Body.Bytes(), &health); err != nil {
		t.Fatalf("health response is not JSON: %v", err)
	}
	if health["db"] != "ok" {
		t.Fatalf("health db = %v, want ok", health["db"])
	}

	_, _ = pool.Exec(ctx, `DELETE FROM users WHERE email = 'valid-member@bloodaxis.test'`)
}
