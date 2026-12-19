package handlers

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/rzprince/bloodaxis/backend/internal/auth"
	"github.com/rzprince/bloodaxis/backend/internal/db"
)

const featuresTestSecret = "features-test-secret-min-32-chars!!"

// newFeaturesMux wires the new endpoints (plus the existing ones the
// tests drive) through the real auth middleware, so PathValue routing
// and role checks are exercised exactly as in production.
func newFeaturesMux(api *API) *http.ServeMux {
	mux := http.NewServeMux()
	s := featuresTestSecret
	mux.HandleFunc("POST /api/v1/requests", auth.RequireRoles(s, []string{"member", "organization_staff", "admin"}, api.CreateBloodRequest))
	mux.HandleFunc("GET /api/v1/requests/{id}/matches", auth.RequireAuth(s, api.ListRequestMatches))
	mux.HandleFunc("POST /api/v1/requests/{id}/responses", auth.RequireRoles(s, []string{"member", "organization_staff", "admin"}, api.RespondToRequest))
	mux.HandleFunc("PATCH /api/v1/admin/requests/{id}/moderate", auth.RequireRoles(s, []string{"admin"}, api.ModerateRequest))
	mux.HandleFunc("GET /api/v1/donors/me/history", auth.RequireRoles(s, []string{"member"}, api.GetDonorHistory))
	mux.HandleFunc("GET /api/v1/admin/stats", auth.RequireRoles(s, []string{"admin"}, api.AdminStats))
	mux.HandleFunc("GET /api/v1/admin/audit-logs", auth.RequireRoles(s, []string{"admin"}, api.ListAuditLogs))
	mux.HandleFunc("GET /api/v1/notifications", auth.RequireAuth(s, api.ListNotifications))
	mux.HandleFunc("GET /api/v1/notifications/preferences", auth.RequireAuth(s, api.GetNotificationPreferences))
	mux.HandleFunc("PUT /api/v1/notifications/preferences", auth.RequireAuth(s, api.UpdateNotificationPreferences))
	return mux
}

func featuresToken(t *testing.T, userID int64, role, email string) string {
	t.Helper()
	tok, err := auth.SignToken(featuresTestSecret, auth.Claims{UserID: userID, Role: role, Email: email}, time.Hour)
	if err != nil {
		t.Fatalf("sign test token: %v", err)
	}
	return tok
}

func featuresCall(t *testing.T, mux *http.ServeMux, method, path, token string, body any) (int, map[string]any) {
	t.Helper()
	var buf bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&buf).Encode(body); err != nil {
			t.Fatalf("encode body: %v", err)
		}
	}
	req := httptest.NewRequest(method, path, &buf)
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	var decoded map[string]any
	_ = json.Unmarshal(rec.Body.Bytes(), &decoded)
	return rec.Code, decoded
}

// featuresUser inserts a user (and, for members, a donor profile) and
// returns its id. locName must be an upazila name from migration 004.
func featuresUser(t *testing.T, api *API, suffix, role, bloodGroup, locName string, lastDonation *time.Time) int64 {
	t.Helper()
	ctx := context.Background()
	email := fmt.Sprintf("feat-%s-%d@bloodaxis.test", suffix, time.Now().UnixNano())
	hash, err := auth.HashPassword("StrongPass123")
	if err != nil {
		t.Fatalf("hash password: %v", err)
	}
	var userID int64
	if err := api.DB.QueryRow(ctx, `
		INSERT INTO users (full_name, email, phone, password_hash, role, account_status)
		VALUES ($1, $2, '+8801711223344', $3, $4, 'active')
		RETURNING user_id
	`, "Feature "+suffix, email, hash, role).Scan(&userID); err != nil {
		t.Fatalf("insert feature user %s: %v", suffix, err)
	}
	if role == "member" {
		var locID int64
		if err := api.DB.QueryRow(ctx, `SELECT location_id FROM locations WHERE location_name = $1 AND location_level = 'upazila' LIMIT 1`, locName).Scan(&locID); err != nil {
			t.Fatalf("no upazila %q: %v", locName, err)
		}
		var lastArg any
		if lastDonation != nil {
			lastArg = lastDonation.Format("2006-01-02")
		}
		if _, err := api.DB.Exec(ctx, `
			INSERT INTO donor_profiles (donor_id, location_id, blood_group, availability_status, last_donation_date, contact_consent, live_location_opt_in, profile_verified)
			VALUES ($1, $2, $3, 'available', $4, TRUE, FALSE, TRUE)
		`, userID, locID, bloodGroup, lastArg); err != nil {
			t.Fatalf("insert donor profile %s: %v", suffix, err)
		}
	}
	return userID
}

func featuresCleanup(t *testing.T, api *API, userIDs ...int64) {
	t.Helper()
	ctx := context.Background()
	for _, id := range userIDs {
		_, _ = api.DB.Exec(ctx, `DELETE FROM blood_requests WHERE requester_id = $1`, id)
		_, _ = api.DB.Exec(ctx, `DELETE FROM users WHERE user_id = $1`, id)
	}
}

func TestIntegrationAuditLogWritten(t *testing.T) {
	pool := openTestPool(t)
	defer pool.Close()
	ctx := context.Background()
	if err := db.EnsureSchemaAndSeed(ctx, pool); err != nil {
		t.Fatalf("EnsureSchemaAndSeed failed: %v", err)
	}
	api := &API{DB: pool, JWTSecret: featuresTestSecret}
	mux := newFeaturesMux(api)

	var shahbaghID int64
	if err := pool.QueryRow(ctx, `SELECT location_id FROM locations WHERE location_name = 'Shahbagh' AND location_level = 'upazila' LIMIT 1`).Scan(&shahbaghID); err != nil {
		t.Fatalf("no Shahbagh upazila: %v", err)
	}
	requesterID := featuresUser(t, api, "requester", "member", "O+", "Shahbagh", nil)
	adminID := featuresUser(t, api, "admin", "admin", "", "", nil)
	defer featuresCleanup(t, api, requesterID, adminID)
	requesterTok := featuresToken(t, requesterID, "member", "requester@bloodaxis.test")
	adminTok := featuresToken(t, adminID, "admin", "admin@bloodaxis.test")

	// Creating a request must write request.create.
	code, resp := featuresCall(t, mux, http.MethodPost, "/api/v1/requests", requesterTok, map[string]any{
		"location_id": shahbaghID, "blood_group": "O+", "component": "whole_blood",
		"units_requested": 1, "urgency": "urgent",
		"needed_by": time.Now().Add(5 * time.Hour).Format(time.RFC3339),
	})
	if code != http.StatusCreated {
		t.Fatalf("create request: got %d, want 201 (%v)", code, resp)
	}
	reqObj, _ := resp["blood_request"].(map[string]any)
	reqID := int64(reqObj["request_id"].(float64))

	var auditCount int
	_ = pool.QueryRow(ctx, `SELECT COUNT(*) FROM audit_logs WHERE action = 'request.create' AND actor_id = $1 AND entity_id = $2`,
		requesterID, reqID).Scan(&auditCount)
	if auditCount != 1 {
		t.Fatalf("audit_logs request.create rows = %d, want 1", auditCount)
	}

	// Admin moderation must write request.moderate.
	code, _ = featuresCall(t, mux, http.MethodPatch, fmt.Sprintf("/api/v1/admin/requests/%d/moderate", reqID), adminTok,
		map[string]any{"request_status": "cancelled"})
	if code != http.StatusOK {
		t.Fatalf("moderate request: got %d, want 200", code)
	}
	_ = pool.QueryRow(ctx, `SELECT COUNT(*) FROM audit_logs WHERE action = 'request.moderate' AND actor_id = $1 AND entity_id = $2`,
		adminID, reqID).Scan(&auditCount)
	if auditCount != 1 {
		t.Fatalf("audit_logs request.moderate rows = %d, want 1", auditCount)
	}

	// Admin can list the audit log; a member cannot.
	code, resp = featuresCall(t, mux, http.MethodGet, "/api/v1/admin/audit-logs?action=request.create", adminTok, nil)
	if code != http.StatusOK {
		t.Fatalf("list audit logs as admin: got %d, want 200", code)
	}
	if total, _ := resp["total"].(float64); total < 1 {
		t.Fatalf("audit log total = %v, want >= 1", resp["total"])
	}
	code, _ = featuresCall(t, mux, http.MethodGet, "/api/v1/admin/audit-logs", requesterTok, nil)
	if code != http.StatusForbidden {
		t.Fatalf("list audit logs as member: got %d, want 403", code)
	}

	_, _ = pool.Exec(ctx, `DELETE FROM blood_requests WHERE request_id = $1`, reqID)
}

func TestIntegrationNotificationPreferences(t *testing.T) {
	pool := openTestPool(t)
	defer pool.Close()
	ctx := context.Background()
	if err := db.EnsureSchemaAndSeed(ctx, pool); err != nil {
		t.Fatalf("EnsureSchemaAndSeed failed: %v", err)
	}
	api := &API{DB: pool, JWTSecret: featuresTestSecret}
	mux := newFeaturesMux(api)

	userID := featuresUser(t, api, "prefs", "member", "A+", "Dhanmondi", nil)
	defer featuresCleanup(t, api, userID)
	tok := featuresToken(t, userID, "member", "prefs@bloodaxis.test")

	// Defaults: both on.
	code, resp := featuresCall(t, mux, http.MethodGet, "/api/v1/notifications/preferences", tok, nil)
	if code != http.StatusOK {
		t.Fatalf("get preferences: got %d, want 200", code)
	}
	prefs, _ := resp["preferences"].(map[string]any)
	if prefs["email_opt_in"] != true || prefs["in_app"] != true {
		t.Fatalf("default preferences = %v, want email_opt_in=true, in_app=true", prefs)
	}

	// Partial update: only email changes; in_app keeps its value.
	code, resp = featuresCall(t, mux, http.MethodPut, "/api/v1/notifications/preferences", tok,
		map[string]any{"email_opt_in": false})
	if code != http.StatusOK {
		t.Fatalf("put preferences: got %d, want 200", code)
	}
	prefs, _ = resp["preferences"].(map[string]any)
	if prefs["email_opt_in"] != false || prefs["in_app"] != true {
		t.Fatalf("updated preferences = %v, want email_opt_in=false, in_app=true", prefs)
	}

	// Persisted across reads.
	code, resp = featuresCall(t, mux, http.MethodGet, "/api/v1/notifications/preferences", tok, nil)
	if code != http.StatusOK {
		t.Fatalf("get preferences after update: got %d, want 200", code)
	}
	prefs, _ = resp["preferences"].(map[string]any)
	if prefs["email_opt_in"] != false {
		t.Fatalf("persisted preferences = %v, want email_opt_in=false", prefs)
	}

	// Existing notifications endpoints still work unchanged.
	code, _ = featuresCall(t, mux, http.MethodGet, "/api/v1/notifications", tok, nil)
	if code != http.StatusOK {
		t.Fatalf("list notifications: got %d, want 200", code)
	}
}

func TestIntegrationDonorHistoryAndMatches(t *testing.T) {
	pool := openTestPool(t)
	defer pool.Close()
	ctx := context.Background()
	if err := db.EnsureSchemaAndSeed(ctx, pool); err != nil {
		t.Fatalf("EnsureSchemaAndSeed failed: %v", err)
	}
	api := &API{DB: pool, JWTSecret: featuresTestSecret}
	mux := newFeaturesMux(api)

	var shahbaghID int64
	if err := pool.QueryRow(ctx, `SELECT location_id FROM locations WHERE location_name = 'Shahbagh' AND location_level = 'upazila' LIMIT 1`).Scan(&shahbaghID); err != nil {
		t.Fatalf("no Shahbagh upazila: %v", err)
	}
	now := time.Now()
	oldDonation := now.AddDate(0, 0, -100)
	recentDonation := now.AddDate(0, 0, -10)
	requesterID := featuresUser(t, api, "req", "member", "O+", "Shahbagh", nil)
	donorOldID := featuresUser(t, api, "donor-old", "member", "O+", "Dhanmondi", &oldDonation)
	donorRecentID := featuresUser(t, api, "donor-recent", "member", "O+", "Shahbagh", &recentDonation)
	defer featuresCleanup(t, api, requesterID, donorOldID, donorRecentID)
	requesterTok := featuresToken(t, requesterID, "member", "req@bloodaxis.test")
	donorOldTok := featuresToken(t, donorOldID, "member", "donor-old@bloodaxis.test")

	code, resp := featuresCall(t, mux, http.MethodPost, "/api/v1/requests", requesterTok, map[string]any{
		"location_id": shahbaghID, "blood_group": "O+", "component": "whole_blood",
		"units_requested": 2, "urgency": "urgent",
		"needed_by": now.Add(5 * time.Hour).Format(time.RFC3339),
	})
	if code != http.StatusCreated {
		t.Fatalf("create request: got %d, want 201 (%v)", code, resp)
	}
	reqObj, _ := resp["blood_request"].(map[string]any)
	reqID := int64(reqObj["request_id"].(float64))

	// Donor with a 100-day-old donation responds; it lands in history.
	code, _ = featuresCall(t, mux, http.MethodPost, fmt.Sprintf("/api/v1/requests/%d/responses", reqID), donorOldTok,
		map[string]any{"units_offered": 1})
	if code != http.StatusCreated {
		t.Fatalf("respond to request: got %d, want 201", code)
	}

	code, resp = featuresCall(t, mux, http.MethodGet, "/api/v1/donors/me/history", donorOldTok, nil)
	if code != http.StatusOK {
		t.Fatalf("donor history: got %d, want 200 (%v)", code, resp)
	}
	if total, _ := resp["total_responses"].(float64); total < 1 {
		t.Fatalf("donor history total_responses = %v, want >= 1", resp["total_responses"])
	}
	wantWindow := oldDonation.AddDate(0, 0, CoordinationIntervalDays).Format("2006-01-02")
	if resp["next_suggested_donation_window"] != wantWindow {
		t.Fatalf("next_suggested_donation_window = %v, want %s", resp["next_suggested_donation_window"], wantWindow)
	}
	if resp["coordination_interval_days"] != float64(CoordinationIntervalDays) {
		t.Fatalf("coordination_interval_days = %v, want %d", resp["coordination_interval_days"], CoordinationIntervalDays)
	}

	// Matches: the 100-day donor is suggested (same district, tier 1);
	// the 10-day donor is withheld by the coordination interval.
	code, resp = featuresCall(t, mux, http.MethodGet, fmt.Sprintf("/api/v1/requests/%d/matches", reqID), requesterTok, nil)
	if code != http.StatusOK {
		t.Fatalf("matches: got %d, want 200 (%v)", code, resp)
	}
	matches, _ := resp["matches"].([]any)
	foundOld, foundRecent := false, false
	for _, m := range matches {
		mm, _ := m.(map[string]any)
		if id, _ := mm["donor_id"].(float64); int64(id) == donorOldID {
			foundOld = true
			if tier, _ := mm["distance_tier"].(float64); tier != 1 {
				t.Fatalf("Dhanmondi donor tier = %v, want 1 (same district as Shahbagh request)", tier)
			}
		}
		if id, _ := mm["donor_id"].(float64); int64(id) == donorRecentID {
			foundRecent = true
		}
	}
	if !foundOld {
		t.Fatal("matches should include the donor whose last donation was 100 days ago")
	}
	if foundRecent {
		t.Fatal("matches must not include the donor whose last donation was 10 days ago")
	}
	if withheld, _ := resp["withheld_by_coordination_interval"].(float64); withheld < 1 {
		t.Fatalf("withheld_by_coordination_interval = %v, want >= 1", resp["withheld_by_coordination_interval"])
	}

	// A different member (not the requester) may not see matches.
	otherTok := featuresToken(t, donorOldID, "member", "donor-old@bloodaxis.test")
	code, _ = featuresCall(t, mux, http.MethodGet, fmt.Sprintf("/api/v1/requests/%d/matches", reqID), otherTok, nil)
	if code != http.StatusForbidden {
		t.Fatalf("matches as non-requester member: got %d, want 403", code)
	}

	_, _ = pool.Exec(ctx, `DELETE FROM blood_requests WHERE request_id = $1`, reqID)
}

func TestIntegrationAdminStats(t *testing.T) {
	pool := openTestPool(t)
	defer pool.Close()
	ctx := context.Background()
	if err := db.EnsureSchemaAndSeed(ctx, pool); err != nil {
		t.Fatalf("EnsureSchemaAndSeed failed: %v", err)
	}
	api := &API{DB: pool, JWTSecret: featuresTestSecret}
	mux := newFeaturesMux(api)

	adminID := featuresUser(t, api, "stats-admin", "admin", "", "", nil)
	memberID := featuresUser(t, api, "stats-member", "member", "B+", "Banani", nil)
	defer featuresCleanup(t, api, adminID, memberID)
	adminTok := featuresToken(t, adminID, "admin", "stats-admin@bloodaxis.test")
	memberTok := featuresToken(t, memberID, "member", "stats-member@bloodaxis.test")

	code, resp := featuresCall(t, mux, http.MethodGet, "/api/v1/admin/stats", adminTok, nil)
	if code != http.StatusOK {
		t.Fatalf("admin stats: got %d, want 200 (%v)", code, resp)
	}
	if total, _ := resp["total_donors"].(float64); total < 1 {
		t.Fatalf("total_donors = %v, want >= 1", resp["total_donors"])
	}
	if _, ok := resp["requests_by_blood_group"]; !ok {
		t.Fatal("admin stats missing requests_by_blood_group")
	}
	if _, ok := resp["requests_by_status"]; !ok {
		t.Fatal("admin stats missing requests_by_status")
	}

	code, _ = featuresCall(t, mux, http.MethodGet, "/api/v1/admin/stats", memberTok, nil)
	if code != http.StatusForbidden {
		t.Fatalf("admin stats as member: got %d, want 403", code)
	}
}
