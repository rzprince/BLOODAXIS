package handlers

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/rzprince/bloodaxis/backend/internal/auth"
	"github.com/rzprince/bloodaxis/backend/internal/models"
)

type API struct {
	DB        *pgxpool.Pool
	JWTSecret string
}

var validBloodGroups = map[string]bool{
	"A+": true, "A-": true, "B+": true, "B-": true,
	"AB+": true, "AB-": true, "O+": true, "O-": true,
}

var validComponents = map[string]bool{
	"whole_blood": true, "packed_red_cells": true, "platelets": true, "plasma": true,
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeErr(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

// HaversineKM computes great-circle distance in kilometers between two WGS-84 coordinates.
func HaversineKM(lat1, lng1, lat2, lng2 float64) float64 {
	const earthRadiusKM = 6371.0
	dLat := (lat2 - lat1) * math.Pi / 180.0
	dLng := (lng2 - lng1) * math.Pi / 180.0
	a := math.Sin(dLat/2)*math.Sin(dLat/2) +
		math.Cos(lat1*math.Pi/180.0)*math.Cos(lat2*math.Pi/180.0)*
			math.Sin(dLng/2)*math.Sin(dLng/2)
	c := 2 * math.Atan2(math.Sqrt(a), math.Sqrt(1-a))
	return math.Round(earthRadiusKM*c*100) / 100
}

func validCoords(lat, lng *float64) bool {
	if lat == nil || lng == nil {
		return false
	}
	return *lat >= -90 && *lat <= 90 && *lng >= -180 && *lng <= 180
}

// parsePagination reads page/page_size query params: page defaults to 1,
// page_size defaults to 20 and is capped at 50.
func parsePagination(r *http.Request) (page, pageSize int) {
	page = 1
	pageSize = 20
	if v, err := strconv.Atoi(r.URL.Query().Get("page")); err == nil && v >= 1 {
		page = v
	}
	if v, err := strconv.Atoi(r.URL.Query().Get("page_size")); err == nil && v >= 1 {
		pageSize = v
	}
	if pageSize > 50 {
		pageSize = 50
	}
	return page, pageSize
}

func paginate[T any](items []T, page, pageSize int) ([]T, int) {
	total := len(items)
	start := (page - 1) * pageSize
	if start >= total {
		return []T{}, total
	}
	end := start + pageSize
	if end > total {
		end = total
	}
	return items[start:end], total
}

func (a *API) locationExists(ctx context.Context, id int64) bool {
	var exists bool
	_ = a.DB.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM locations WHERE location_id = $1)`, id).Scan(&exists)
	return exists
}

// facilityOwnerID returns the owner user id of a facility's organization.
func (a *API) facilityOwnerID(ctx context.Context, facilityID int64) (int64, error) {
	var ownerID int64
	err := a.DB.QueryRow(ctx, `
		SELECT o.owner_user_id FROM facilities f
		JOIN organizations o ON o.organization_id = f.organization_id
		WHERE f.facility_id = $1
	`, facilityID).Scan(&ownerID)
	return ownerID, err
}

// orgOwnerID returns the owner user id of an organization.
func (a *API) orgOwnerID(ctx context.Context, orgID int64) (int64, error) {
	var ownerID int64
	err := a.DB.QueryRow(ctx, `SELECT owner_user_id FROM organizations WHERE organization_id = $1`, orgID).Scan(&ownerID)
	return ownerID, err
}

// canManageFacility reports whether the caller may manage the facility:
// its organization's owner, or an admin. organization_staff is NOT a
// bypass — staff must own the organization.
func (a *API) canManageFacility(ctx context.Context, c *auth.Claims, facilityID int64) bool {
	if c.Role == "admin" {
		return true
	}
	ownerID, err := a.facilityOwnerID(ctx, facilityID)
	return err == nil && ownerID == c.UserID
}

// issueTokens signs a fresh access token and creates a rotated refresh
// token (only its hash is stored). Access tokens live 24h; refresh tokens
// live 30 days (auth.RefreshTokenTTL).
func (a *API) issueTokens(ctx context.Context, u models.User) (access, refresh string, err error) {
	access, err = auth.SignToken(a.JWTSecret, auth.Claims{UserID: u.UserID, Role: u.Role, Email: u.Email}, 24*time.Hour)
	if err != nil {
		return "", "", err
	}
	refresh, err = auth.GenerateRefreshToken()
	if err != nil {
		return "", "", err
	}
	_, err = a.DB.Exec(ctx, `
		INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
		VALUES ($1, $2, $3)
	`, u.UserID, auth.HashRefreshToken(refresh), time.Now().Add(auth.RefreshTokenTTL))
	if err != nil {
		return "", "", err
	}
	return access, refresh, nil
}

// ExpireStaleRequests marks open requests whose needed_by has passed as
// expired. Called by the background sweeper in main and by tests.
func (a *API) ExpireStaleRequests(ctx context.Context) (int64, error) {
	tag, err := a.DB.Exec(ctx, `
		UPDATE blood_requests
		SET request_status = 'expired'
		WHERE request_status = 'open' AND needed_by < NOW()
	`)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

func (a *API) Health(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
	defer cancel()
	dbStatus := "ok"
	status := http.StatusOK
	if err := a.DB.Ping(ctx); err != nil {
		dbStatus = "degraded"
		status = http.StatusServiceUnavailable
	}
	writeJSON(w, status, map[string]string{
		"status":  "ok",
		"service": "bloodaxis-api",
		"mode":    "non-clinical-coordination",
		"db":      dbStatus,
	})
}

// POST /api/v1/auth/register
func (a *API) Register(w http.ResponseWriter, r *http.Request) {
	var body struct {
		FullName   string  `json:"full_name"`
		Email      string  `json:"email"`
		Phone      *string `json:"phone"`
		Password   string  `json:"password"`
		Role       string  `json:"role"`
		BloodGroup string  `json:"blood_group"`
		LocationID *int64  `json:"location_id"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid JSON payload")
		return
	}
	body.FullName = strings.TrimSpace(body.FullName)
	body.Email = strings.TrimSpace(strings.ToLower(body.Email))
	if body.FullName == "" || body.Email == "" {
		writeErr(w, http.StatusBadRequest, "full_name and email are required")
		return
	}
	if !auth.ValidEmail(body.Email) {
		writeErr(w, http.StatusBadRequest, "invalid email address")
		return
	}
	if err := auth.ValidatePassword(body.Password); err != nil {
		writeErr(w, http.StatusBadRequest, err.Error())
		return
	}
	phone := ""
	if body.Phone != nil {
		phone = strings.TrimSpace(*body.Phone)
		if phone != "" {
			normalized := auth.NormalizeBangladeshPhone(phone)
			if normalized == "" {
				writeErr(w, http.StatusBadRequest, "phone must be a valid Bangladeshi mobile number (+8801XXXXXXXXX or 01XXXXXXXXX)")
				return
			}
			phone = normalized
		}
	}
	if body.Role == "" {
		body.Role = "member"
	}
	if body.Role != "member" && body.Role != "organization_staff" {
		writeErr(w, http.StatusBadRequest, "role must be member or organization_staff")
		return
	}
	// Members must supply a valid blood group and a real location — no
	// silent defaults (a wrong default blood group is a safety issue).
	if body.Role == "member" {
		if !validBloodGroups[body.BloodGroup] {
			writeErr(w, http.StatusBadRequest, "blood_group is required and must be one of A+, A-, B+, B-, AB+, AB-, O+, O-")
			return
		}
		if body.LocationID == nil || *body.LocationID <= 0 {
			writeErr(w, http.StatusBadRequest, "location_id is required")
			return
		}
		if !a.locationExists(r.Context(), *body.LocationID) {
			writeErr(w, http.StatusBadRequest, "location_id does not exist")
			return
		}
	} else if body.LocationID != nil && *body.LocationID > 0 && !a.locationExists(r.Context(), *body.LocationID) {
		writeErr(w, http.StatusBadRequest, "location_id does not exist")
		return
	}
	var emailTaken bool
	_ = a.DB.QueryRow(r.Context(), `SELECT EXISTS(SELECT 1 FROM users WHERE email = $1)`, body.Email).Scan(&emailTaken)
	if emailTaken {
		writeErr(w, http.StatusConflict, "an account with this email already exists")
		return
	}

	hash, err := auth.HashPassword(body.Password)
	if err != nil {
		writeErr(w, http.StatusBadRequest, err.Error())
		return
	}

	var phoneArg *string
	if phone != "" {
		phoneArg = &phone
	}
	var u models.User
	err = a.DB.QueryRow(r.Context(), `
		INSERT INTO users (full_name, email, phone, password_hash, role, account_status)
		VALUES ($1, $2, $3, $4, $5, 'active')
		RETURNING user_id, full_name, email, phone, role, account_status, created_at
	`, body.FullName, body.Email, phoneArg, hash, body.Role).Scan(
		&u.UserID, &u.FullName, &u.Email, &u.Phone, &u.Role, &u.AccountStatus, &u.CreatedAt,
	)
	if err != nil {
		writeErr(w, http.StatusConflict, "account could not be created (email may already exist)")
		return
	}

	// Donor-first onboarding: create the donor profile from the values the
	// member actually supplied.
	if body.Role == "member" {
		_, _ = a.DB.Exec(r.Context(), `
			INSERT INTO donor_profiles (donor_id, location_id, blood_group, availability_status, contact_consent, live_location_opt_in, profile_verified)
			VALUES ($1, $2, $3, 'available', false, false, false)
			ON CONFLICT (donor_id) DO NOTHING
		`, u.UserID, *body.LocationID, body.BloodGroup)
	}

	// Welcome notification
	_, _ = a.DB.Exec(r.Context(), `
		INSERT INTO notifications (user_id, message)
		VALUES ($1, 'Welcome to BLOODAXIS. Confirm your donor profile and enable opt-in live location whenever you are ready to donate.')
	`, u.UserID)

	access, refresh, err := a.issueTokens(r.Context(), u)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to issue session tokens")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"token": access, "refresh_token": refresh, "user": u})
}

// POST /api/v1/auth/login
func (a *API) Login(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid JSON payload")
		return
	}
	var u models.User
	var pwHash string
	err := a.DB.QueryRow(r.Context(), `
		SELECT user_id, full_name, email, phone, password_hash, role, account_status, created_at
		FROM users WHERE email = $1
	`, strings.TrimSpace(strings.ToLower(body.Email))).Scan(
		&u.UserID, &u.FullName, &u.Email, &u.Phone, &pwHash, &u.Role, &u.AccountStatus, &u.CreatedAt,
	)
	if err != nil || !auth.VerifyPassword(pwHash, body.Password) {
		writeErr(w, http.StatusUnauthorized, "invalid email or password")
		return
	}
	if u.AccountStatus != "active" {
		writeErr(w, http.StatusForbidden, "account is "+u.AccountStatus)
		return
	}
	access, refresh, err := a.issueTokens(r.Context(), u)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to issue session tokens")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"token": access, "refresh_token": refresh, "user": u})
}

// POST /api/v1/auth/refresh — rotate a refresh token into a fresh
// access + refresh pair. The presented token is revoked (single use).
func (a *API) Refresh(w http.ResponseWriter, r *http.Request) {
	var body struct {
		RefreshToken string `json:"refresh_token"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || strings.TrimSpace(body.RefreshToken) == "" {
		writeErr(w, http.StatusBadRequest, "refresh_token is required")
		return
	}
	var u models.User
	var tokenID int64
	err := a.DB.QueryRow(r.Context(), `
		SELECT rt.id, u.user_id, u.full_name, u.email, u.phone, u.role, u.account_status, u.created_at
		FROM refresh_tokens rt
		JOIN users u ON u.user_id = rt.user_id
		WHERE rt.token_hash = $1 AND rt.revoked = FALSE AND rt.expires_at > NOW()
	`, auth.HashRefreshToken(body.RefreshToken)).Scan(
		&tokenID, &u.UserID, &u.FullName, &u.Email, &u.Phone, &u.Role, &u.AccountStatus, &u.CreatedAt,
	)
	if err != nil {
		writeErr(w, http.StatusUnauthorized, "invalid or expired refresh token")
		return
	}
	if u.AccountStatus != "active" {
		writeErr(w, http.StatusForbidden, "account is "+u.AccountStatus)
		return
	}
	// Rotate: revoke the presented token, then issue a fresh pair.
	if _, err := a.DB.Exec(r.Context(), `UPDATE refresh_tokens SET revoked = TRUE WHERE id = $1`, tokenID); err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to rotate refresh token")
		return
	}
	access, refresh, err := a.issueTokens(r.Context(), u)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to issue session tokens")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"token": access, "refresh_token": refresh, "user": u})
}

// POST /api/v1/auth/logout — revoke refresh tokens. With a refresh_token
// in the body only that token is revoked; without one, all of the caller's
// refresh tokens are revoked.
func (a *API) Logout(w http.ResponseWriter, r *http.Request) {
	c := auth.GetClaims(r.Context())
	var body struct {
		RefreshToken string `json:"refresh_token"`
	}
	_ = json.NewDecoder(r.Body).Decode(&body)
	if strings.TrimSpace(body.RefreshToken) != "" {
		_, _ = a.DB.Exec(r.Context(), `
			UPDATE refresh_tokens SET revoked = TRUE
			WHERE user_id = $1 AND token_hash = $2
		`, c.UserID, auth.HashRefreshToken(body.RefreshToken))
	} else {
		_, _ = a.DB.Exec(r.Context(), `
			UPDATE refresh_tokens SET revoked = TRUE WHERE user_id = $1
		`, c.UserID)
	}
	writeJSON(w, http.StatusOK, map[string]any{"status": "ok"})
}

// GET /api/v1/auth/me
func (a *API) GetMe(w http.ResponseWriter, r *http.Request) {
	c := auth.GetClaims(r.Context())
	var u models.User
	err := a.DB.QueryRow(r.Context(), `
		SELECT user_id, full_name, email, phone, role, account_status, created_at
		FROM users WHERE user_id = $1
	`, c.UserID).Scan(&u.UserID, &u.FullName, &u.Email, &u.Phone, &u.Role, &u.AccountStatus, &u.CreatedAt)
	if err != nil {
		writeErr(w, http.StatusNotFound, "user not found")
		return
	}

	var dp *models.DonorProfile
	var p models.DonorProfile
	var lastDon *time.Time
	err = a.DB.QueryRow(r.Context(), `
		SELECT dp.donor_id, u.full_name, dp.location_id, l.location_name, dp.blood_group,
		       dp.availability_status, dp.last_donation_date, dp.contact_consent,
		       dp.live_location_opt_in, dp.live_latitude, dp.live_longitude, dp.live_location_updated_at,
		       dp.profile_verified, dp.reliability_score, dp.completed_donations, u.phone, dp.profile_updated_at
		FROM donor_profiles dp
		JOIN users u ON u.user_id = dp.donor_id
		JOIN locations l ON l.location_id = dp.location_id
		WHERE dp.donor_id = $1
	`, c.UserID).Scan(
		&p.DonorID, &p.FullName, &p.LocationID, &p.LocationName, &p.BloodGroup,
		&p.AvailabilityStatus, &lastDon, &p.ContactConsent,
		&p.LiveLocationOptIn, &p.LiveLatitude, &p.LiveLongitude, &p.LiveLocationUpdatedAt,
		&p.ProfileVerified, &p.ReliabilityScore, &p.CompletedDonations, &p.Phone, &p.ProfileUpdatedAt,
	)
	if err == nil {
		if lastDon != nil {
			s := lastDon.Format("2006-01-02")
			p.LastDonationDate = &s
		}
		p.IsLiveGPS = p.LiveLocationOptIn && p.LiveLatitude != nil && p.LiveLongitude != nil
		dp = &p
	}

	var unread int
	_ = a.DB.QueryRow(r.Context(), `SELECT COUNT(*) FROM notifications WHERE user_id = $1 AND is_read = FALSE`, c.UserID).Scan(&unread)

	writeJSON(w, http.StatusOK, map[string]any{
		"user":                 u,
		"donor_profile":        dp,
		"unread_notifications": unread,
	})
}

// GET /api/v1/locations
func (a *API) ListLocations(w http.ResponseWriter, r *http.Request) {
	rows, err := a.DB.Query(r.Context(), `
		SELECT location_id, parent_location_id, location_name, location_level, latitude, longitude
		FROM locations ORDER BY location_level, location_name
	`)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to query locations")
		return
	}
	defer rows.Close()
	list := make([]models.Location, 0)
	for rows.Next() {
		var loc models.Location
		if err := rows.Scan(&loc.LocationID, &loc.ParentLocationID, &loc.LocationName, &loc.LocationLevel, &loc.Latitude, &loc.Longitude); err == nil {
			list = append(list, loc)
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"locations": list})
}

// PUT /api/v1/donors/me
func (a *API) UpsertMyDonorProfile(w http.ResponseWriter, r *http.Request) {
	c := auth.GetClaims(r.Context())
	var body struct {
		LocationID         int64    `json:"location_id"`
		BloodGroup         string   `json:"blood_group"`
		AvailabilityStatus string   `json:"availability_status"`
		LastDonationDate   *string  `json:"last_donation_date"`
		ContactConsent     bool     `json:"contact_consent"`
		LiveLocationOptIn  bool     `json:"live_location_opt_in"`
		LiveLatitude       *float64 `json:"live_latitude"`
		LiveLongitude      *float64 `json:"live_longitude"`
		Phone              *string  `json:"phone"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid JSON payload")
		return
	}
	if !validBloodGroups[body.BloodGroup] {
		writeErr(w, http.StatusBadRequest, "invalid blood_group")
		return
	}
	if body.LocationID <= 0 {
		writeErr(w, http.StatusBadRequest, "location_id is required")
		return
	}
	if body.AvailabilityStatus != "available" && body.AvailabilityStatus != "unavailable" {
		body.AvailabilityStatus = "available"
	}
	if body.Phone != nil {
		trimmed := strings.TrimSpace(*body.Phone)
		if trimmed != "" {
			normalized := auth.NormalizeBangladeshPhone(trimmed)
			if normalized == "" {
				writeErr(w, http.StatusBadRequest, "phone must be a valid Bangladeshi mobile number (+8801XXXXXXXXX or 01XXXXXXXXX)")
				return
			}
			_, _ = a.DB.Exec(r.Context(), `UPDATE users SET phone = $1 WHERE user_id = $2`, normalized, c.UserID)
		}
	}

	var lat, lng *float64
	var locUpdated *time.Time
	if body.LiveLocationOptIn && validCoords(body.LiveLatitude, body.LiveLongitude) {
		lat = body.LiveLatitude
		lng = body.LiveLongitude
		now := time.Now()
		locUpdated = &now
	}

	var dp models.DonorProfile
	var lastDon *time.Time
	err := a.DB.QueryRow(r.Context(), `
		INSERT INTO donor_profiles (
			donor_id, location_id, blood_group, availability_status, last_donation_date,
			contact_consent, live_location_opt_in, live_latitude, live_longitude, live_location_updated_at,
			profile_verified, profile_updated_at
		)
		VALUES ($1, $2, $3, $4, NULLIF($5, '')::date, $6, $7, $8, $9, $10, TRUE, CURRENT_TIMESTAMP)
		ON CONFLICT (donor_id) DO UPDATE SET
			location_id = EXCLUDED.location_id,
			blood_group = EXCLUDED.blood_group,
			availability_status = EXCLUDED.availability_status,
			last_donation_date = EXCLUDED.last_donation_date,
			contact_consent = EXCLUDED.contact_consent,
			live_location_opt_in = EXCLUDED.live_location_opt_in,
			live_latitude = CASE
				WHEN EXCLUDED.live_location_opt_in = FALSE THEN NULL
				WHEN EXCLUDED.live_latitude IS NOT NULL THEN EXCLUDED.live_latitude
				ELSE donor_profiles.live_latitude
			END,
			live_longitude = CASE
				WHEN EXCLUDED.live_location_opt_in = FALSE THEN NULL
				WHEN EXCLUDED.live_longitude IS NOT NULL THEN EXCLUDED.live_longitude
				ELSE donor_profiles.live_longitude
			END,
			live_location_updated_at = CASE
				WHEN EXCLUDED.live_location_opt_in = FALSE THEN NULL
				WHEN EXCLUDED.live_location_updated_at IS NOT NULL THEN EXCLUDED.live_location_updated_at
				ELSE donor_profiles.live_location_updated_at
			END,
			profile_verified = TRUE,
			profile_updated_at = CURRENT_TIMESTAMP
		RETURNING donor_id, location_id, blood_group, availability_status, last_donation_date,
		          contact_consent, live_location_opt_in, live_latitude, live_longitude, live_location_updated_at,
		          profile_verified, reliability_score, completed_donations, profile_updated_at
	`, c.UserID, body.LocationID, body.BloodGroup, body.AvailabilityStatus, body.LastDonationDate,
		body.ContactConsent, body.LiveLocationOptIn, lat, lng, locUpdated).Scan(
		&dp.DonorID, &dp.LocationID, &dp.BloodGroup, &dp.AvailabilityStatus, &lastDon,
		&dp.ContactConsent, &dp.LiveLocationOptIn, &dp.LiveLatitude, &dp.LiveLongitude, &dp.LiveLocationUpdatedAt,
		&dp.ProfileVerified, &dp.ReliabilityScore, &dp.CompletedDonations, &dp.ProfileUpdatedAt,
	)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "failed to save donor profile")
		return
	}
	if lastDon != nil {
		s := lastDon.Format("2006-01-02")
		dp.LastDonationDate = &s
	}
	dp.IsLiveGPS = dp.LiveLocationOptIn && dp.LiveLatitude != nil && dp.LiveLongitude != nil
	writeJSON(w, http.StatusOK, map[string]any{"donor_profile": dp})
}

// PATCH /api/v1/donors/me/location — Confirm ready to donate & push real GPS coordinates
func (a *API) UpdateMyLiveLocation(w http.ResponseWriter, r *http.Request) {
	c := auth.GetClaims(r.Context())
	var body struct {
		LiveLocationOptIn bool     `json:"live_location_opt_in"`
		Latitude          *float64 `json:"latitude"`
		Longitude         *float64 `json:"longitude"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid JSON payload")
		return
	}
	if body.LiveLocationOptIn && !validCoords(body.Latitude, body.Longitude) {
		writeErr(w, http.StatusBadRequest, "valid GPS latitude and longitude are required when enabling live location")
		return
	}

	// Ensure donor profile exists if user hasn't explicitly saved one yet
	var exists bool
	_ = a.DB.QueryRow(r.Context(), `SELECT EXISTS(SELECT 1 FROM donor_profiles WHERE donor_id = $1)`, c.UserID).Scan(&exists)
	if !exists {
		var defaultLoc int64
		_ = a.DB.QueryRow(r.Context(), `SELECT location_id FROM locations WHERE location_level = 'upazila' ORDER BY location_id ASC LIMIT 1`).Scan(&defaultLoc)
		if defaultLoc > 0 {
			_, _ = a.DB.Exec(r.Context(), `
				INSERT INTO donor_profiles (donor_id, location_id, blood_group, availability_status, contact_consent, live_location_opt_in, profile_verified)
				VALUES ($1, $2, 'O+', 'available', false, false, true)
				ON CONFLICT (donor_id) DO NOTHING
			`, c.UserID, defaultLoc)
		}
	}

	var dp models.DonorProfile
	if body.LiveLocationOptIn {
		err := a.DB.QueryRow(r.Context(), `
			UPDATE donor_profiles
			SET live_location_opt_in = TRUE,
			    availability_status = 'available',
			    profile_verified = TRUE,
			    live_latitude = $1,
			    live_longitude = $2,
			    live_location_updated_at = CURRENT_TIMESTAMP,
			    profile_updated_at = CURRENT_TIMESTAMP
			WHERE donor_id = $3
			RETURNING donor_id, location_id, blood_group, availability_status, contact_consent,
			          live_location_opt_in, live_latitude, live_longitude, live_location_updated_at,
			          profile_verified, reliability_score, completed_donations, profile_updated_at
		`, body.Latitude, body.Longitude, c.UserID).Scan(
			&dp.DonorID, &dp.LocationID, &dp.BloodGroup, &dp.AvailabilityStatus, &dp.ContactConsent,
			&dp.LiveLocationOptIn, &dp.LiveLatitude, &dp.LiveLongitude, &dp.LiveLocationUpdatedAt,
			&dp.ProfileVerified, &dp.ReliabilityScore, &dp.CompletedDonations, &dp.ProfileUpdatedAt,
		)
		if err != nil {
			writeErr(w, http.StatusBadRequest, "failed to update live location")
			return
		}
		dp.IsLiveGPS = true
	} else {
		err := a.DB.QueryRow(r.Context(), `
			UPDATE donor_profiles
			SET live_location_opt_in = FALSE,
			    live_latitude = NULL,
			    live_longitude = NULL,
			    live_location_updated_at = NULL,
			    profile_updated_at = CURRENT_TIMESTAMP
			WHERE donor_id = $1
			RETURNING donor_id, location_id, blood_group, availability_status, contact_consent,
			          live_location_opt_in, live_latitude, live_longitude, live_location_updated_at,
			          profile_verified, reliability_score, completed_donations, profile_updated_at
		`, c.UserID).Scan(
			&dp.DonorID, &dp.LocationID, &dp.BloodGroup, &dp.AvailabilityStatus, &dp.ContactConsent,
			&dp.LiveLocationOptIn, &dp.LiveLatitude, &dp.LiveLongitude, &dp.LiveLocationUpdatedAt,
			&dp.ProfileVerified, &dp.ReliabilityScore, &dp.CompletedDonations, &dp.ProfileUpdatedAt,
		)
		if err != nil {
			writeErr(w, http.StatusBadRequest, "failed to pause live location")
			return
		}
		dp.IsLiveGPS = false
	}

	writeJSON(w, http.StatusOK, map[string]any{"donor_profile": dp})
}

// GET /api/v1/discovery/donors (Consent-safe, distance-sorted nearby live donor discovery)
func (a *API) DiscoverDonors(w http.ResponseWriter, r *http.Request) {
	bg := r.URL.Query().Get("blood_group")
	locID, _ := strconv.ParseInt(r.URL.Query().Get("location_id"), 10, 64)
	onlyLive := r.URL.Query().Get("only_live") == "true"
	page, pageSize := parsePagination(r)

	var userLat, userLng float64
	hasUserCoords := false
	if latStr, lngStr := r.URL.Query().Get("lat"), r.URL.Query().Get("lng"); latStr != "" && lngStr != "" {
		if la, err1 := strconv.ParseFloat(latStr, 64); err1 == nil {
			if ln, err2 := strconv.ParseFloat(lngStr, 64); err2 == nil {
				userLat, userLng, hasUserCoords = la, ln, true
			}
		}
	}

	// Total count (same filters) for pagination. When the caller passes
	// coordinates the results are distance-sorted in Go, so the total is
	// computed from the fetched page instead.
	var total int
	limit, offset := 150, 0
	if !hasUserCoords {
		_ = a.DB.QueryRow(r.Context(), `
			SELECT COUNT(*)
			FROM donor_profiles dp
			JOIN users u ON u.user_id = dp.donor_id
			WHERE u.account_status = 'active'
			  AND dp.availability_status = 'available'
			  AND ($1 = '' OR dp.blood_group = $1)
			  AND ($2 = 0 OR dp.location_id = $2)
			  AND ($3 = FALSE OR (dp.live_location_opt_in = TRUE AND dp.live_latitude IS NOT NULL AND dp.live_longitude IS NOT NULL))
		`, bg, locID, onlyLive).Scan(&total)
		limit, offset = pageSize, (page-1)*pageSize
	}

	rows, err := a.DB.Query(r.Context(), `
		SELECT dp.donor_id, u.full_name, dp.location_id, l.location_name, dp.blood_group,
		       dp.availability_status, dp.contact_consent, dp.live_location_opt_in,
		       CASE WHEN dp.live_location_opt_in AND dp.live_latitude IS NOT NULL THEN dp.live_latitude ELSE l.latitude END AS lat,
		       CASE WHEN dp.live_location_opt_in AND dp.live_longitude IS NOT NULL THEN dp.live_longitude ELSE l.longitude END AS lng,
		       dp.live_location_updated_at,
		       (dp.live_location_opt_in AND dp.live_latitude IS NOT NULL AND dp.live_longitude IS NOT NULL) AS is_live_gps,
		       dp.profile_verified, dp.reliability_score, dp.completed_donations,
		       CASE WHEN dp.contact_consent THEN u.phone ELSE NULL END AS visible_phone,
		       dp.profile_updated_at
		FROM donor_profiles dp
		JOIN users u ON u.user_id = dp.donor_id
		JOIN locations l ON l.location_id = dp.location_id
		WHERE u.account_status = 'active'
		  AND dp.availability_status = 'available'
		  AND ($1 = '' OR dp.blood_group = $1)
		  AND ($2 = 0 OR dp.location_id = $2)
		  AND ($3 = FALSE OR (dp.live_location_opt_in = TRUE AND dp.live_latitude IS NOT NULL AND dp.live_longitude IS NOT NULL))
		ORDER BY dp.live_location_opt_in DESC, dp.profile_updated_at DESC
		LIMIT $4 OFFSET $5
	`, bg, locID, onlyLive, limit, offset)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "donor discovery query failed")
		return
	}
	defer rows.Close()

	list := make([]models.DonorProfile, 0)
	for rows.Next() {
		var d models.DonorProfile
		if err := rows.Scan(
			&d.DonorID, &d.FullName, &d.LocationID, &d.LocationName, &d.BloodGroup,
			&d.AvailabilityStatus, &d.ContactConsent, &d.LiveLocationOptIn,
			&d.LiveLatitude, &d.LiveLongitude, &d.LiveLocationUpdatedAt,
			&d.IsLiveGPS, &d.ProfileVerified, &d.ReliabilityScore, &d.CompletedDonations,
			&d.Phone, &d.ProfileUpdatedAt,
		); err == nil {
			if hasUserCoords && d.LiveLatitude != nil && d.LiveLongitude != nil {
				dist := HaversineKM(userLat, userLng, *d.LiveLatitude, *d.LiveLongitude)
				d.DistanceKM = &dist
			}
			list = append(list, d)
		}
	}

	// Sort nearest donors first when user coordinates are provided
	if hasUserCoords {
		sort.SliceStable(list, func(i, j int) bool {
			if list[i].DistanceKM == nil {
				return false
			}
			if list[j].DistanceKM == nil {
				return true
			}
			return *list[i].DistanceKM < *list[j].DistanceKM
		})
		// Paginate after distance sorting so page 1 is truly the nearest.
		total = len(list)
		list, _ = paginate(list, page, pageSize)
	}

	writeJSON(w, http.StatusOK, map[string]any{"donors": list, "total": total, "page": page, "page_size": pageSize})
}

// GET /api/v1/discovery/facilities (Only verified organizations, includes real coordinates + inventory)
func (a *API) DiscoverFacilities(w http.ResponseWriter, r *http.Request) {
	page, pageSize := parsePagination(r)
	var userLat, userLng float64
	hasUserCoords := false
	if latStr, lngStr := r.URL.Query().Get("lat"), r.URL.Query().Get("lng"); latStr != "" && lngStr != "" {
		if la, err1 := strconv.ParseFloat(latStr, 64); err1 == nil {
			if ln, err2 := strconv.ParseFloat(lngStr, 64); err2 == nil {
				userLat, userLng, hasUserCoords = la, ln, true
			}
		}
	}

	rows, err := a.DB.Query(r.Context(), `
		SELECT f.facility_id, f.organization_id, o.organization_name, f.location_id, l.location_name,
		       f.facility_name, f.address,
		       COALESCE(f.latitude, l.latitude) AS lat,
		       COALESCE(f.longitude, l.longitude) AS lng,
		       COALESCE(f.contact_phone, o.contact_phone) AS phone,
		       f.is_active
		FROM facilities f
		JOIN organizations o ON o.organization_id = f.organization_id
		JOIN locations l ON l.location_id = f.location_id
		WHERE o.verification_status = 'verified' AND f.is_active = TRUE
		ORDER BY f.facility_name
	`)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "facility discovery query failed")
		return
	}
	defer rows.Close()

	list := make([]models.Facility, 0)
	facIndex := make(map[int64]int)
	for rows.Next() {
		var f models.Facility
		if err := rows.Scan(
			&f.FacilityID, &f.OrganizationID, &f.OrganizationName, &f.LocationID, &f.LocationName,
			&f.FacilityName, &f.Address, &f.Latitude, &f.Longitude, &f.ContactPhone, &f.IsActive,
		); err == nil {
			if hasUserCoords && f.Latitude != nil && f.Longitude != nil {
				dist := HaversineKM(userLat, userLng, *f.Latitude, *f.Longitude)
				f.DistanceKM = &dist
			}
			f.Inventory = make([]models.InventoryRecord, 0)
			facIndex[f.FacilityID] = len(list)
			list = append(list, f)
		}
	}

	// Attach inventory snapshots with timestamps
	invRows, err := a.DB.Query(r.Context(), `
		SELECT inventory_id, facility_id, blood_group, component, available_units, updated_at
		FROM inventory_records
		ORDER BY blood_group, component
	`)
	if err == nil {
		defer invRows.Close()
		for invRows.Next() {
			var rec models.InventoryRecord
			if err := invRows.Scan(&rec.InventoryID, &rec.FacilityID, &rec.BloodGroup, &rec.Component, &rec.AvailableUnits, &rec.UpdatedAt); err == nil {
				if idx, ok := facIndex[rec.FacilityID]; ok {
					list[idx].Inventory = append(list[idx].Inventory, rec)
				}
			}
		}
	}

	if hasUserCoords {
		sort.SliceStable(list, func(i, j int) bool {
			if list[i].DistanceKM == nil {
				return false
			}
			if list[j].DistanceKM == nil {
				return true
			}
			return *list[i].DistanceKM < *list[j].DistanceKM
		})
	}

	pageList, total := paginate(list, page, pageSize)
	writeJSON(w, http.StatusOK, map[string]any{"facilities": pageList, "total": total, "page": page, "page_size": pageSize})
}

// POST /api/v1/requests
func (a *API) CreateBloodRequest(w http.ResponseWriter, r *http.Request) {
	c := auth.GetClaims(r.Context())
	var body struct {
		LocationID          int64    `json:"location_id"`
		PreferredFacilityID *int64   `json:"preferred_facility_id"`
		TargetDonorID       *int64   `json:"target_donor_id"`
		BloodGroup          string   `json:"blood_group"`
		Component           string   `json:"component"`
		UnitsRequested      int16    `json:"units_requested"`
		Urgency             string   `json:"urgency"`
		NeededBy            string   `json:"needed_by"`
		Latitude            *float64 `json:"latitude"`
		Longitude           *float64 `json:"longitude"`
		Details             *string  `json:"details"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid JSON payload")
		return
	}
	if !validBloodGroups[body.BloodGroup] || !validComponents[body.Component] {
		writeErr(w, http.StatusBadRequest, "invalid blood_group or component")
		return
	}
	if body.UnitsRequested < 1 || body.UnitsRequested > 20 {
		writeErr(w, http.StatusBadRequest, "units_requested must be between 1 and 20")
		return
	}
	if body.LocationID <= 0 {
		writeErr(w, http.StatusBadRequest, "location_id is required")
		return
	}
	if !a.locationExists(r.Context(), body.LocationID) {
		writeErr(w, http.StatusBadRequest, "location_id does not exist")
		return
	}
	if body.Details != nil && len(*body.Details) > 1000 {
		writeErr(w, http.StatusBadRequest, "details must be at most 1000 characters")
		return
	}
	if body.Latitude != nil || body.Longitude != nil {
		if !validCoords(body.Latitude, body.Longitude) {
			writeErr(w, http.StatusBadRequest, "invalid latitude/longitude")
			return
		}
	}
	if body.PreferredFacilityID != nil {
		var exists bool
		_ = a.DB.QueryRow(r.Context(), `SELECT EXISTS(SELECT 1 FROM facilities WHERE facility_id = $1)`, *body.PreferredFacilityID).Scan(&exists)
		if !exists {
			writeErr(w, http.StatusBadRequest, "preferred_facility_id does not exist")
			return
		}
	}
	if body.TargetDonorID != nil {
		var exists bool
		_ = a.DB.QueryRow(r.Context(), `SELECT EXISTS(SELECT 1 FROM users WHERE user_id = $1)`, *body.TargetDonorID).Scan(&exists)
		if !exists {
			writeErr(w, http.StatusBadRequest, "target_donor_id does not exist")
			return
		}
	}
	if body.Urgency != "routine" && body.Urgency != "urgent" {
		body.Urgency = "urgent"
	}
	neededBy, err := time.Parse(time.RFC3339, body.NeededBy)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "needed_by is required and must be an RFC3339 timestamp")
		return
	}
	if !neededBy.After(time.Now()) {
		writeErr(w, http.StatusBadRequest, "needed_by must be in the future")
		return
	}

	var req models.BloodRequest
	err = a.DB.QueryRow(r.Context(), `
		INSERT INTO blood_requests (
			requester_id, location_id, preferred_facility_id, target_donor_id,
			blood_group, component, units_requested, urgency, needed_by, request_status,
			latitude, longitude, details
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'open', $10, $11, $12)
		RETURNING request_id, requester_id, location_id, preferred_facility_id, target_donor_id,
		          blood_group, component, units_requested, urgency, needed_by, request_status,
		          latitude, longitude, details, created_at
	`, c.UserID, body.LocationID, body.PreferredFacilityID, body.TargetDonorID,
		body.BloodGroup, body.Component, body.UnitsRequested, body.Urgency, neededBy,
		body.Latitude, body.Longitude, body.Details).Scan(
		&req.RequestID, &req.RequesterID, &req.LocationID, &req.PreferredFacilityID, &req.TargetDonorID,
		&req.BloodGroup, &req.Component, &req.UnitsRequested, &req.Urgency,
		&req.NeededBy, &req.RequestStatus, &req.Latitude, &req.Longitude, &req.Details, &req.CreatedAt,
	)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "failed to create blood request")
		return
	}
	a.writeAuditLog(r.Context(), c.UserID, "request.create", "blood_request", req.RequestID, map[string]any{
		"blood_group": req.BloodGroup, "component": req.Component,
		"units_requested": req.UnitsRequested, "urgency": req.Urgency,
	})

	// Notify specifically targeted nearby donor if selected from the live map
	if body.TargetDonorID != nil && *body.TargetDonorID != c.UserID {
		directMsg := fmt.Sprintf("Direct %s blood request near you: %d unit(s) of %s (%s). Review and respond in Blood Requests.",
			req.Urgency, req.UnitsRequested, req.BloodGroup, req.Component)
		_, _ = a.DB.Exec(r.Context(), `
			INSERT INTO notifications (user_id, request_id, message) VALUES ($1, $2, $3)
		`, *body.TargetDonorID, req.RequestID, directMsg)
	}

	// Notify matching available donors in same blood group
	msg := fmt.Sprintf("New %s blood request: %d unit(s) of %s (%s) needed.", req.Urgency, req.UnitsRequested, req.BloodGroup, req.Component)
	_, _ = a.DB.Exec(r.Context(), `
		INSERT INTO notifications (user_id, request_id, message)
		SELECT dp.donor_id, $1, $2
		FROM donor_profiles dp
		WHERE dp.blood_group = $3
		  AND dp.availability_status = 'available'
		  AND dp.donor_id <> $4
		  AND ($5::bigint IS NULL OR dp.donor_id <> $5)
	`, req.RequestID, msg, req.BloodGroup, c.UserID, body.TargetDonorID)

	writeJSON(w, http.StatusCreated, map[string]any{"blood_request": req})
}

// GET /api/v1/requests (Includes nested responses; unlocks donor phone only when consented or accepted)
// Visibility: admins see everything; other users see their own requests,
// open requests, and requests they responded to (as a donor or via a
// facility they own). Supports ?status=&blood_group=&location_id= filters
// and page/page_size pagination (max 50, default 20).
func (a *API) ListBloodRequests(w http.ResponseWriter, r *http.Request) {
	c := auth.GetClaims(r.Context())
	page, pageSize := parsePagination(r)
	statusFilter := r.URL.Query().Get("status")
	bgFilter := r.URL.Query().Get("blood_group")
	locFilter, _ := strconv.ParseInt(r.URL.Query().Get("location_id"), 10, 64)

	validStatuses := map[string]bool{
		"open": true, "partially_fulfilled": true, "fulfilled": true, "cancelled": true, "expired": true,
	}
	if statusFilter != "" && !validStatuses[statusFilter] {
		writeErr(w, http.StatusBadRequest, "invalid status filter")
		return
	}
	if bgFilter != "" && !validBloodGroups[bgFilter] {
		writeErr(w, http.StatusBadRequest, "invalid blood_group filter")
		return
	}

	where := `WHERE 1 = 1`
	args := []any{}
	addArg := func(v any) string {
		args = append(args, v)
		return "$" + strconv.Itoa(len(args))
	}
	if statusFilter != "" {
		where += " AND br.request_status = " + addArg(statusFilter)
	}
	if bgFilter != "" {
		where += " AND br.blood_group = " + addArg(bgFilter)
	}
	if locFilter > 0 {
		where += " AND br.location_id = " + addArg(locFilter)
	}
	if c.Role != "admin" {
		me := addArg(c.UserID)
		where += ` AND (br.requester_id = ` + me + ` OR br.request_status = 'open' ` +
			`OR EXISTS (SELECT 1 FROM request_responses rr WHERE rr.request_id = br.request_id AND rr.donor_user_id = ` + me + `) ` +
			`OR EXISTS (SELECT 1 FROM request_responses rr JOIN facilities f ON f.facility_id = rr.facility_id ` +
			`JOIN organizations o ON o.organization_id = f.organization_id ` +
			`WHERE rr.request_id = br.request_id AND o.owner_user_id = ` + me + `))`
	}

	var total int
	if err := a.DB.QueryRow(r.Context(), `
		SELECT COUNT(*) FROM blood_requests br
		JOIN users u ON u.user_id = br.requester_id
		JOIN locations l ON l.location_id = br.location_id
	`+where, args...).Scan(&total); err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to count blood requests")
		return
	}

	limitArg := addArg(pageSize)
	offsetArg := addArg((page - 1) * pageSize)
	rows, err := a.DB.Query(r.Context(), `
		SELECT br.request_id, br.requester_id, u.full_name, br.location_id, l.location_name,
		       br.preferred_facility_id, COALESCE(f.facility_name, ''), br.target_donor_id,
		       br.blood_group, br.component, br.units_requested, br.urgency, br.needed_by,
		       br.request_status, COALESCE(br.latitude, f.latitude, l.latitude),
		       COALESCE(br.longitude, f.longitude, l.longitude), br.details, br.created_at
		FROM blood_requests br
		JOIN users u ON u.user_id = br.requester_id
		JOIN locations l ON l.location_id = br.location_id
		LEFT JOIN facilities f ON f.facility_id = br.preferred_facility_id
	`+where+`
		ORDER BY br.created_at DESC
		LIMIT `+limitArg+` OFFSET `+offsetArg, args...)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to list blood requests")
		return
	}
	defer rows.Close()

	list := make([]models.BloodRequest, 0)
	reqIdx := make(map[int64]int)
	reqIDs := make([]int64, 0)
	for rows.Next() {
		var br models.BloodRequest
		if err := rows.Scan(
			&br.RequestID, &br.RequesterID, &br.RequesterName, &br.LocationID, &br.LocationName,
			&br.PreferredFacilityID, &br.PreferredFacility, &br.TargetDonorID,
			&br.BloodGroup, &br.Component, &br.UnitsRequested, &br.Urgency, &br.NeededBy,
			&br.RequestStatus, &br.Latitude, &br.Longitude, &br.Details, &br.CreatedAt,
		); err == nil {
			br.Responses = make([]models.RequestResponse, 0)
			reqIdx[br.RequestID] = len(list)
			reqIDs = append(reqIDs, br.RequestID)
			list = append(list, br)
		}
	}
	rows.Close()

	if len(reqIDs) > 0 {
		respRows, err := a.DB.Query(r.Context(), `
			SELECT rr.response_id, rr.request_id, rr.donor_user_id, rr.facility_id,
			       CASE WHEN rr.donor_user_id IS NOT NULL THEN u.full_name ELSE f.facility_name END AS responder_name,
			       CASE WHEN rr.donor_user_id IS NOT NULL THEN 'donor' ELSE 'facility' END AS responder_type,
			       CASE
			           WHEN rr.facility_id IS NOT NULL THEN COALESCE(f.contact_phone, o.contact_phone)
			           WHEN rr.response_status = 'accepted' AND (br.requester_id = $1 OR rr.donor_user_id = $1) THEN u.phone
			           WHEN dp.contact_consent = TRUE THEN u.phone
			           ELSE NULL
			       END AS responder_phone,
			       rr.response_status, rr.units_offered, rr.message, rr.responded_at
			FROM request_responses rr
			JOIN blood_requests br ON br.request_id = rr.request_id
			LEFT JOIN users u ON u.user_id = rr.donor_user_id
			LEFT JOIN donor_profiles dp ON dp.donor_id = rr.donor_user_id
			LEFT JOIN facilities f ON f.facility_id = rr.facility_id
			LEFT JOIN organizations o ON o.organization_id = f.organization_id
			WHERE rr.request_id = ANY($2)
			ORDER BY rr.responded_at DESC
		`, c.UserID, reqIDs)
		if err == nil {
			defer respRows.Close()
			for respRows.Next() {
				var rr models.RequestResponse
				if err := respRows.Scan(
					&rr.ResponseID, &rr.RequestID, &rr.DonorUserID, &rr.FacilityID,
					&rr.ResponderName, &rr.ResponderType, &rr.ResponderPhone,
					&rr.ResponseStatus, &rr.UnitsOffered, &rr.Message, &rr.RespondedAt,
				); err == nil {
					if idx, ok := reqIdx[rr.RequestID]; ok {
						list[idx].Responses = append(list[idx].Responses, rr)
					}
				}
			}
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{"requests": list, "total": total, "page": page, "page_size": pageSize})
}

// PATCH /api/v1/requests/{id}/status
func (a *API) UpdateBloodRequestStatus(w http.ResponseWriter, r *http.Request) {
	c := auth.GetClaims(r.Context())
	reqID, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid request id")
		return
	}
	var body struct {
		Status string `json:"request_status"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid JSON payload")
		return
	}
	validStatuses := map[string]bool{
		"open": true, "partially_fulfilled": true, "fulfilled": true, "cancelled": true, "expired": true,
	}
	if !validStatuses[body.Status] {
		writeErr(w, http.StatusBadRequest, "invalid request_status")
		return
	}

	var ownerID int64
	var prevStatus string
	if err := a.DB.QueryRow(r.Context(), `SELECT requester_id, request_status FROM blood_requests WHERE request_id = $1`, reqID).Scan(&ownerID, &prevStatus); err != nil {
		writeErr(w, http.StatusNotFound, "request not found")
		return
	}
	if ownerID != c.UserID && c.Role != "admin" {
		writeErr(w, http.StatusForbidden, "only the requester or admin can update this request")
		return
	}

	_, err = a.DB.Exec(r.Context(), `UPDATE blood_requests SET request_status = $1 WHERE request_id = $2`, body.Status, reqID)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to update request status")
		return
	}
	// On a first transition to fulfilled, reward the donors whose offers
	// were accepted: +1 completed donation and +0.05 reliability (cap 5.00).
	if body.Status == "fulfilled" && prevStatus != "fulfilled" {
		_, _ = a.DB.Exec(r.Context(), `
			UPDATE donor_profiles dp
			SET completed_donations = dp.completed_donations + 1,
			    reliability_score = LEAST(5.00, dp.reliability_score + 0.05),
			    profile_updated_at = CURRENT_TIMESTAMP
			WHERE dp.donor_id IN (
				SELECT donor_user_id FROM request_responses
				WHERE request_id = $1 AND response_status = 'accepted' AND donor_user_id IS NOT NULL
			)
		`, reqID)
	}
	a.writeAuditLog(r.Context(), c.UserID, "request.status_change", "blood_request", reqID, map[string]any{
		"from_status": prevStatus, "to_status": body.Status,
	})
	writeJSON(w, http.StatusOK, map[string]any{"request_id": reqID, "request_status": body.Status})
}

// POST /api/v1/requests/{id}/responses
func (a *API) RespondToRequest(w http.ResponseWriter, r *http.Request) {
	c := auth.GetClaims(r.Context())
	reqID, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid request id")
		return
	}
	var body struct {
		FacilityID   *int64  `json:"facility_id"`
		UnitsOffered int16   `json:"units_offered"`
		Message      *string `json:"message"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.UnitsOffered <= 0 {
		writeErr(w, http.StatusBadRequest, "units_offered must be > 0")
		return
	}
	if body.Message != nil && len(*body.Message) > 500 {
		writeErr(w, http.StatusBadRequest, "message must be at most 500 characters")
		return
	}

	// The request must exist and still be open.
	var reqStatus string
	var unitsRequested int16
	if err := a.DB.QueryRow(r.Context(), `
		SELECT request_status, units_requested FROM blood_requests WHERE request_id = $1
	`, reqID).Scan(&reqStatus, &unitsRequested); err != nil {
		writeErr(w, http.StatusNotFound, "request not found")
		return
	}
	if reqStatus != "open" {
		writeErr(w, http.StatusBadRequest, "request is not open for responses")
		return
	}
	if body.UnitsOffered > unitsRequested {
		writeErr(w, http.StatusBadRequest, "units_offered cannot exceed units_requested")
		return
	}

	var donorID *int64
	var facilityID *int64
	if body.FacilityID != nil {
		// Facility response: caller must be staff/admin AND own the
		// facility's organization (admins may respond for any facility).
		if c.Role != "organization_staff" && c.Role != "admin" {
			writeErr(w, http.StatusForbidden, "only organization staff or admin can respond on behalf of a facility")
			return
		}
		var facExists int64
		if err := a.DB.QueryRow(r.Context(), `SELECT facility_id FROM facilities WHERE facility_id = $1`, *body.FacilityID).Scan(&facExists); err != nil {
			writeErr(w, http.StatusNotFound, "facility not found")
			return
		}
		if !a.canManageFacility(r.Context(), c, *body.FacilityID) {
			writeErr(w, http.StatusForbidden, "you do not own this facility's organization")
			return
		}
		facilityID = body.FacilityID
	} else {
		uid := c.UserID
		donorID = &uid
	}

	var resp models.RequestResponse
	err = a.DB.QueryRow(r.Context(), `
		INSERT INTO request_responses (request_id, donor_user_id, facility_id, response_status, units_offered, message)
		VALUES ($1, $2, $3, 'offered', $4, $5)
		RETURNING response_id, request_id, donor_user_id, facility_id, response_status, units_offered, message, responded_at
	`, reqID, donorID, facilityID, body.UnitsOffered, body.Message).Scan(
		&resp.ResponseID, &resp.RequestID, &resp.DonorUserID, &resp.FacilityID,
		&resp.ResponseStatus, &resp.UnitsOffered, &resp.Message, &resp.RespondedAt,
	)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "failed to record response")
		return
	}

	_, _ = a.DB.Exec(r.Context(), `
		INSERT INTO notifications (user_id, request_id, message)
		SELECT requester_id, request_id, $2 FROM blood_requests WHERE request_id = $1
	`, reqID, fmt.Sprintf("New coordination response recorded (%d unit(s) offered). Open Blood Requests to accept.", resp.UnitsOffered))

	writeJSON(w, http.StatusCreated, map[string]any{"response": resp})
}

// PATCH /api/v1/responses/{id}/status (Requester accepts/declines; responder withdraws)
func (a *API) UpdateResponseStatus(w http.ResponseWriter, r *http.Request) {
	c := auth.GetClaims(r.Context())
	respID, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid response id")
		return
	}
	var body struct {
		Status string `json:"response_status"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid JSON payload")
		return
	}
	if body.Status != "accepted" && body.Status != "declined" && body.Status != "withdrawn" {
		writeErr(w, http.StatusBadRequest, "response_status must be accepted, declined, or withdrawn")
		return
	}

	var reqID, requesterID int64
	var donorID *int64
	err = a.DB.QueryRow(r.Context(), `
		SELECT rr.request_id, br.requester_id, rr.donor_user_id
		FROM request_responses rr
		JOIN blood_requests br ON br.request_id = rr.request_id
		WHERE rr.response_id = $1
	`, respID).Scan(&reqID, &requesterID, &donorID)
	if err != nil {
		writeErr(w, http.StatusNotFound, "response not found")
		return
	}

	if body.Status == "withdrawn" {
		if (donorID == nil || *donorID != c.UserID) && c.Role != "admin" {
			writeErr(w, http.StatusForbidden, "only the responder can withdraw")
			return
		}
	} else if requesterID != c.UserID && c.Role != "admin" {
		writeErr(w, http.StatusForbidden, "only the requester can accept or decline responses")
		return
	}

	_, err = a.DB.Exec(r.Context(), `UPDATE request_responses SET response_status = $1 WHERE response_id = $2`, body.Status, respID)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to update response status")
		return
	}

	if body.Status == "accepted" && donorID != nil {
		_, _ = a.DB.Exec(r.Context(), `
			INSERT INTO notifications (user_id, request_id, message)
			VALUES ($1, $2, 'Your blood donation offer was ACCEPTED by the requester. Coordinate directly with the licensed hospital.')
		`, *donorID, reqID)
	}

	writeJSON(w, http.StatusOK, map[string]any{"response_id": respID, "response_status": body.Status})
}

// GET /api/v1/organizations (My organizations + facilities + inventory; all for admin)
func (a *API) ListOrganizations(w http.ResponseWriter, r *http.Request) {
	c := auth.GetClaims(r.Context())
	query := `
		SELECT o.organization_id, o.owner_user_id, u.full_name, o.organization_name, o.organization_type,
		       o.verification_status, o.verified_by_user_id, o.verified_at, o.contact_phone
		FROM organizations o
		JOIN users u ON u.user_id = o.owner_user_id
	`
	var args []any
	if c.Role != "admin" {
		query += ` WHERE o.owner_user_id = $1 OR o.verification_status = 'verified'`
		args = append(args, c.UserID)
	}
	query += ` ORDER BY o.organization_id DESC`

	rows, err := a.DB.Query(r.Context(), query, args...)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to list organizations")
		return
	}
	defer rows.Close()

	orgs := make([]models.Organization, 0)
	orgIdx := make(map[int64]int)
	for rows.Next() {
		var o models.Organization
		if err := rows.Scan(
			&o.OrganizationID, &o.OwnerUserID, &o.OwnerName, &o.OrganizationName, &o.OrganizationType,
			&o.VerificationStatus, &o.VerifiedByUserID, &o.VerifiedAt, &o.ContactPhone,
		); err == nil {
			o.Facilities = make([]models.Facility, 0)
			orgIdx[o.OrganizationID] = len(orgs)
			orgs = append(orgs, o)
		}
	}

	// Load facilities and inventory
	facRows, err := a.DB.Query(r.Context(), `
		SELECT f.facility_id, f.organization_id, f.location_id, l.location_name,
		       f.facility_name, f.address, COALESCE(f.latitude, l.latitude), COALESCE(f.longitude, l.longitude),
		       f.contact_phone, f.is_active
		FROM facilities f
		JOIN locations l ON l.location_id = f.location_id
		ORDER BY f.facility_id ASC
	`)
	facMap := make(map[int64]*models.Facility)
	if err == nil {
		defer facRows.Close()
		for facRows.Next() {
			var f models.Facility
			if err := facRows.Scan(&f.FacilityID, &f.OrganizationID, &f.LocationID, &f.LocationName,
				&f.FacilityName, &f.Address, &f.Latitude, &f.Longitude, &f.ContactPhone, &f.IsActive); err == nil {
				if idx, ok := orgIdx[f.OrganizationID]; ok {
					f.Inventory = make([]models.InventoryRecord, 0)
					orgs[idx].Facilities = append(orgs[idx].Facilities, f)
					facMap[f.FacilityID] = &orgs[idx].Facilities[len(orgs[idx].Facilities)-1]
				}
			}
		}
	}

	invRows, err := a.DB.Query(r.Context(), `
		SELECT inventory_id, facility_id, blood_group, component, available_units, updated_at
		FROM inventory_records ORDER BY blood_group, component
	`)
	if err == nil {
		defer invRows.Close()
		for invRows.Next() {
			var rec models.InventoryRecord
			if err := invRows.Scan(&rec.InventoryID, &rec.FacilityID, &rec.BloodGroup, &rec.Component, &rec.AvailableUnits, &rec.UpdatedAt); err == nil {
				if fPtr, ok := facMap[rec.FacilityID]; ok {
					fPtr.Inventory = append(fPtr.Inventory, rec)
				}
			}
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{"organizations": orgs})
}

// POST /api/v1/organizations
func (a *API) CreateOrganization(w http.ResponseWriter, r *http.Request) {
	c := auth.GetClaims(r.Context())
	var body struct {
		OrganizationName string   `json:"organization_name"`
		OrganizationType string   `json:"organization_type"`
		ContactPhone     string   `json:"contact_phone"`
		FacilityName     string   `json:"facility_name"`
		Address          string   `json:"address"`
		LocationID       int64    `json:"location_id"`
		Latitude         *float64 `json:"latitude"`
		Longitude        *float64 `json:"longitude"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid JSON payload")
		return
	}
	if strings.TrimSpace(body.OrganizationName) == "" || strings.TrimSpace(body.ContactPhone) == "" {
		writeErr(w, http.StatusBadRequest, "organization_name and contact_phone are required")
		return
	}
	if body.OrganizationType != "blood_bank" && body.OrganizationType != "donation_organization" {
		body.OrganizationType = "donation_organization"
	}

	var org models.Organization
	err := a.DB.QueryRow(r.Context(), `
		INSERT INTO organizations (owner_user_id, organization_name, organization_type, verification_status, contact_phone)
		VALUES ($1, $2, $3, 'pending', $4)
		RETURNING organization_id, owner_user_id, organization_name, organization_type, verification_status, contact_phone
	`, c.UserID, strings.TrimSpace(body.OrganizationName), body.OrganizationType, strings.TrimSpace(body.ContactPhone)).Scan(
		&org.OrganizationID, &org.OwnerUserID, &org.OrganizationName, &org.OrganizationType, &org.VerificationStatus, &org.ContactPhone,
	)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "failed to create organization")
		return
	}
	a.writeAuditLog(r.Context(), c.UserID, "organization.create", "organization", org.OrganizationID, map[string]any{
		"organization_name": org.OrganizationName, "organization_type": org.OrganizationType,
	})

	if strings.TrimSpace(body.FacilityName) != "" && body.LocationID > 0 {
		_, _ = a.DB.Exec(r.Context(), `
			INSERT INTO facilities (organization_id, location_id, facility_name, address, latitude, longitude, contact_phone, is_active)
			VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
		`, org.OrganizationID, body.LocationID, strings.TrimSpace(body.FacilityName), strings.TrimSpace(body.Address), body.Latitude, body.Longitude, body.ContactPhone)
	}

	writeJSON(w, http.StatusCreated, map[string]any{"organization": org})
}

// PUT /api/v1/facilities/{id}/inventory
func (a *API) UpdateInventory(w http.ResponseWriter, r *http.Request) {
	c := auth.GetClaims(r.Context())
	facID, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid facility id")
		return
	}
	// Check facility ownership or admin. organization_staff is NOT a
	// bypass: only the owning organization's owner (or an admin) may
	// update inventory.
	var ownerID int64
	if err := a.DB.QueryRow(r.Context(), `
		SELECT o.owner_user_id FROM facilities f
		JOIN organizations o ON o.organization_id = f.organization_id
		WHERE f.facility_id = $1
	`, facID).Scan(&ownerID); err != nil {
		writeErr(w, http.StatusNotFound, "facility not found")
		return
	}
	if ownerID != c.UserID && c.Role != "admin" {
		writeErr(w, http.StatusForbidden, "only the facility's organization owner or admin can update inventory")
		return
	}

	var body struct {
		BloodGroup     string `json:"blood_group"`
		Component      string `json:"component"`
		AvailableUnits int    `json:"available_units"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid JSON payload")
		return
	}
	if !validBloodGroups[body.BloodGroup] || !validComponents[body.Component] || body.AvailableUnits < 0 {
		writeErr(w, http.StatusBadRequest, "invalid blood_group, component, or available_units")
		return
	}
	var rec models.InventoryRecord
	err = a.DB.QueryRow(r.Context(), `
		INSERT INTO inventory_records (facility_id, blood_group, component, available_units, updated_at)
		VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
		ON CONFLICT (facility_id, blood_group, component) DO UPDATE SET
			available_units = EXCLUDED.available_units,
			updated_at = CURRENT_TIMESTAMP
		RETURNING inventory_id, facility_id, blood_group, component, available_units, updated_at
	`, facID, body.BloodGroup, body.Component, body.AvailableUnits).Scan(
		&rec.InventoryID, &rec.FacilityID, &rec.BloodGroup, &rec.Component, &rec.AvailableUnits, &rec.UpdatedAt,
	)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "failed to update inventory")
		return
	}
	a.writeAuditLog(r.Context(), c.UserID, "inventory.update", "facility", facID, map[string]any{
		"blood_group": body.BloodGroup, "component": body.Component,
		"available_units": body.AvailableUnits,
	})
	writeJSON(w, http.StatusOK, map[string]any{"inventory_record": rec})
}

// GET /api/v1/notifications
func (a *API) ListNotifications(w http.ResponseWriter, r *http.Request) {
	c := auth.GetClaims(r.Context())
	page, pageSize := parsePagination(r)
	var total int
	_ = a.DB.QueryRow(r.Context(), `SELECT COUNT(*) FROM notifications WHERE user_id = $1`, c.UserID).Scan(&total)
	rows, err := a.DB.Query(r.Context(), `
		SELECT notification_id, user_id, request_id, message, is_read, created_at
		FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3
	`, c.UserID, pageSize, (page-1)*pageSize)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to fetch notifications")
		return
	}
	defer rows.Close()
	list := make([]models.Notification, 0)
	for rows.Next() {
		var n models.Notification
		if err := rows.Scan(&n.NotificationID, &n.UserID, &n.RequestID, &n.Message, &n.IsRead, &n.CreatedAt); err == nil {
			list = append(list, n)
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"notifications": list, "total": total, "page": page, "page_size": pageSize})
}

// PATCH /api/v1/notifications/{id}/read
func (a *API) MarkNotificationRead(w http.ResponseWriter, r *http.Request) {
	c := auth.GetClaims(r.Context())
	nID, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid notification id")
		return
	}
	_, _ = a.DB.Exec(r.Context(), `UPDATE notifications SET is_read = TRUE WHERE notification_id = $1 AND user_id = $2`, nID, c.UserID)
	writeJSON(w, http.StatusOK, map[string]any{"notification_id": nID, "is_read": true})
}

// POST /api/v1/notifications/read-all
func (a *API) MarkAllNotificationsRead(w http.ResponseWriter, r *http.Request) {
	c := auth.GetClaims(r.Context())
	_, _ = a.DB.Exec(r.Context(), `UPDATE notifications SET is_read = TRUE WHERE user_id = $1`, c.UserID)
	writeJSON(w, http.StatusOK, map[string]any{"status": "ok"})
}

// GET /api/v1/admin/overview
func (a *API) AdminOverview(w http.ResponseWriter, r *http.Request) {
	uRows, err := a.DB.Query(r.Context(), `
		SELECT user_id, full_name, email, phone, role, account_status, created_at
		FROM users ORDER BY created_at DESC LIMIT 100
	`)
	users := make([]models.User, 0)
	if err == nil {
		defer uRows.Close()
		for uRows.Next() {
			var u models.User
			if err := uRows.Scan(&u.UserID, &u.FullName, &u.Email, &u.Phone, &u.Role, &u.AccountStatus, &u.CreatedAt); err == nil {
				users = append(users, u)
			}
		}
	}

	oRows, err := a.DB.Query(r.Context(), `
		SELECT o.organization_id, o.owner_user_id, u.full_name, o.organization_name, o.organization_type,
		       o.verification_status, o.verified_by_user_id, o.verified_at, o.contact_phone
		FROM organizations o
		JOIN users u ON u.user_id = o.owner_user_id
		ORDER BY CASE WHEN o.verification_status = 'pending' THEN 0 ELSE 1 END, o.organization_id DESC
	`)
	orgs := make([]models.Organization, 0)
	if err == nil {
		defer oRows.Close()
		for oRows.Next() {
			var o models.Organization
			if err := oRows.Scan(
				&o.OrganizationID, &o.OwnerUserID, &o.OwnerName, &o.OrganizationName, &o.OrganizationType,
				&o.VerificationStatus, &o.VerifiedByUserID, &o.VerifiedAt, &o.ContactPhone,
			); err == nil {
				orgs = append(orgs, o)
			}
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"users":         users,
		"organizations": orgs,
	})
}

// PATCH /api/v1/admin/organizations/{id}/verify
func (a *API) AdminVerifyOrganization(w http.ResponseWriter, r *http.Request) {
	c := auth.GetClaims(r.Context())
	orgID, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid organization id")
		return
	}
	var body struct {
		Status string `json:"verification_status"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || (body.Status != "verified" && body.Status != "rejected") {
		writeErr(w, http.StatusBadRequest, "verification_status must be verified or rejected")
		return
	}
	var org models.Organization
	err = a.DB.QueryRow(r.Context(), `
		UPDATE organizations
		SET verification_status = $1, verified_by_user_id = $2, verified_at = CURRENT_TIMESTAMP
		WHERE organization_id = $3
		RETURNING organization_id, owner_user_id, organization_name, organization_type, verification_status, verified_by_user_id, verified_at, contact_phone
	`, body.Status, c.UserID, orgID).Scan(
		&org.OrganizationID, &org.OwnerUserID, &org.OrganizationName, &org.OrganizationType,
		&org.VerificationStatus, &org.VerifiedByUserID, &org.VerifiedAt, &org.ContactPhone,
	)
	if err != nil {
		writeErr(w, http.StatusNotFound, "organization not found")
		return
	}
	_, _ = a.DB.Exec(r.Context(), `
		INSERT INTO notifications (user_id, message) VALUES ($1, $2)
	`, org.OwnerUserID, fmt.Sprintf("Your organization '%s' status has been updated to: %s.", org.OrganizationName, org.VerificationStatus))
	a.writeAuditLog(r.Context(), c.UserID, "organization.verify", "organization", orgID, map[string]any{
		"verification_status": org.VerificationStatus,
	})
	writeJSON(w, http.StatusOK, map[string]any{"organization": org})
}

// PATCH /api/v1/admin/users/{id}/status
func (a *API) AdminUpdateUserStatus(w http.ResponseWriter, r *http.Request) {
	c := auth.GetClaims(r.Context())
	uid, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid user id")
		return
	}
	var body struct {
		AccountStatus string `json:"account_status"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil ||
		(body.AccountStatus != "active" && body.AccountStatus != "pending" && body.AccountStatus != "suspended") {
		writeErr(w, http.StatusBadRequest, "account_status must be active, pending, or suspended")
		return
	}
	_, err = a.DB.Exec(r.Context(), `UPDATE users SET account_status = $1 WHERE user_id = $2`, body.AccountStatus, uid)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to update user status")
		return
	}
	a.writeAuditLog(r.Context(), c.UserID, "user.status_change", "user", uid, map[string]any{
		"account_status": body.AccountStatus,
	})
	writeJSON(w, http.StatusOK, map[string]any{"user_id": uid, "account_status": body.AccountStatus})
}

// POST /api/v1/facilities and POST /api/v1/organizations/{id}/facilities —
// create a facility under an organization the caller owns (or any
// organization, for admins). The nested route takes the org id from the
// path; the flat route takes it from the JSON body.
func (a *API) CreateFacility(w http.ResponseWriter, r *http.Request) {
	c := auth.GetClaims(r.Context())
	var body struct {
		OrganizationID int64    `json:"organization_id"`
		LocationID     int64    `json:"location_id"`
		FacilityName   string   `json:"facility_name"`
		Address        string   `json:"address"`
		Latitude       *float64 `json:"latitude"`
		Longitude      *float64 `json:"longitude"`
		ContactPhone   *string  `json:"contact_phone"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid JSON payload")
		return
	}
	if body.OrganizationID == 0 {
		if id, err := strconv.ParseInt(r.PathValue("id"), 10, 64); err == nil && id > 0 {
			body.OrganizationID = id
		}
	}
	if strings.TrimSpace(body.FacilityName) == "" || strings.TrimSpace(body.Address) == "" {
		writeErr(w, http.StatusBadRequest, "facility_name and address are required")
		return
	}
	if body.LocationID <= 0 || !a.locationExists(r.Context(), body.LocationID) {
		writeErr(w, http.StatusBadRequest, "location_id is required and must exist")
		return
	}
	if body.Latitude != nil || body.Longitude != nil {
		if !validCoords(body.Latitude, body.Longitude) {
			writeErr(w, http.StatusBadRequest, "invalid latitude/longitude")
			return
		}
	}
	if body.ContactPhone != nil && strings.TrimSpace(*body.ContactPhone) != "" {
		if auth.NormalizeBangladeshPhone(*body.ContactPhone) == "" {
			writeErr(w, http.StatusBadRequest, "contact_phone must be a valid Bangladeshi mobile number")
			return
		}
	}
	ownerID, err := a.orgOwnerID(r.Context(), body.OrganizationID)
	if err != nil {
		writeErr(w, http.StatusNotFound, "organization not found")
		return
	}
	if ownerID != c.UserID && c.Role != "admin" {
		writeErr(w, http.StatusForbidden, "only the organization's owner or admin can add facilities")
		return
	}
	var f models.Facility
	err = a.DB.QueryRow(r.Context(), `
		INSERT INTO facilities (organization_id, location_id, facility_name, address, latitude, longitude, contact_phone, is_active)
		VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
		RETURNING facility_id, organization_id, location_id, facility_name, address, latitude, longitude, contact_phone, is_active
	`, body.OrganizationID, body.LocationID, strings.TrimSpace(body.FacilityName), strings.TrimSpace(body.Address),
		body.Latitude, body.Longitude, body.ContactPhone).Scan(
		&f.FacilityID, &f.OrganizationID, &f.LocationID, &f.FacilityName, &f.Address,
		&f.Latitude, &f.Longitude, &f.ContactPhone, &f.IsActive,
	)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "failed to create facility")
		return
	}
	a.writeAuditLog(r.Context(), c.UserID, "facility.create", "facility", f.FacilityID, map[string]any{
		"organization_id": f.OrganizationID, "facility_name": f.FacilityName,
	})
	writeJSON(w, http.StatusCreated, map[string]any{"facility": f})
}

// PUT /api/v1/facilities/{id} — update name/address/active (owner or admin).
func (a *API) UpdateFacility(w http.ResponseWriter, r *http.Request) {
	c := auth.GetClaims(r.Context())
	facID, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid facility id")
		return
	}
	var body struct {
		FacilityName *string  `json:"facility_name"`
		Address      *string  `json:"address"`
		ContactPhone *string  `json:"contact_phone"`
		Latitude     *float64 `json:"latitude"`
		Longitude    *float64 `json:"longitude"`
		IsActive     *bool    `json:"is_active"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid JSON payload")
		return
	}
	var f models.Facility
	err = a.DB.QueryRow(r.Context(), `
		SELECT facility_id, organization_id, location_id, facility_name, address,
		       latitude, longitude, contact_phone, is_active
		FROM facilities WHERE facility_id = $1
	`, facID).Scan(
		&f.FacilityID, &f.OrganizationID, &f.LocationID, &f.FacilityName, &f.Address,
		&f.Latitude, &f.Longitude, &f.ContactPhone, &f.IsActive,
	)
	if err != nil {
		writeErr(w, http.StatusNotFound, "facility not found")
		return
	}
	if !a.canManageFacility(r.Context(), c, facID) {
		writeErr(w, http.StatusForbidden, "only the facility's organization owner or admin can update it")
		return
	}
	if body.FacilityName != nil {
		if strings.TrimSpace(*body.FacilityName) == "" {
			writeErr(w, http.StatusBadRequest, "facility_name must not be empty")
			return
		}
		f.FacilityName = strings.TrimSpace(*body.FacilityName)
	}
	if body.Address != nil {
		if strings.TrimSpace(*body.Address) == "" {
			writeErr(w, http.StatusBadRequest, "address must not be empty")
			return
		}
		f.Address = strings.TrimSpace(*body.Address)
	}
	if body.ContactPhone != nil {
		if strings.TrimSpace(*body.ContactPhone) != "" && auth.NormalizeBangladeshPhone(*body.ContactPhone) == "" {
			writeErr(w, http.StatusBadRequest, "contact_phone must be a valid Bangladeshi mobile number")
			return
		}
		f.ContactPhone = body.ContactPhone
	}
	if body.Latitude != nil || body.Longitude != nil {
		if !validCoords(body.Latitude, body.Longitude) {
			writeErr(w, http.StatusBadRequest, "invalid latitude/longitude")
			return
		}
		f.Latitude, f.Longitude = body.Latitude, body.Longitude
	}
	if body.IsActive != nil {
		f.IsActive = *body.IsActive
	}
	_, err = a.DB.Exec(r.Context(), `
		UPDATE facilities
		SET facility_name = $1, address = $2, contact_phone = $3,
		    latitude = $4, longitude = $5, is_active = $6
		WHERE facility_id = $7
	`, f.FacilityName, f.Address, f.ContactPhone, f.Latitude, f.Longitude, f.IsActive, facID)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to update facility")
		return
	}
	a.writeAuditLog(r.Context(), c.UserID, "facility.update", "facility", facID, map[string]any{
		"facility_name": f.FacilityName, "is_active": f.IsActive,
	})
	writeJSON(w, http.StatusOK, map[string]any{"facility": f})
}

// PUT /api/v1/organizations/{id} — update name/phone/type (owner or admin).
func (a *API) UpdateOrganization(w http.ResponseWriter, r *http.Request) {
	c := auth.GetClaims(r.Context())
	orgID, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid organization id")
		return
	}
	var body struct {
		OrganizationName *string `json:"organization_name"`
		OrganizationType *string `json:"organization_type"`
		ContactPhone     *string `json:"contact_phone"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid JSON payload")
		return
	}
	var o models.Organization
	err = a.DB.QueryRow(r.Context(), `
		SELECT organization_id, owner_user_id, organization_name, organization_type,
		       verification_status, verified_by_user_id, verified_at, contact_phone
		FROM organizations WHERE organization_id = $1
	`, orgID).Scan(
		&o.OrganizationID, &o.OwnerUserID, &o.OrganizationName, &o.OrganizationType,
		&o.VerificationStatus, &o.VerifiedByUserID, &o.VerifiedAt, &o.ContactPhone,
	)
	if err != nil {
		writeErr(w, http.StatusNotFound, "organization not found")
		return
	}
	if o.OwnerUserID != c.UserID && c.Role != "admin" {
		writeErr(w, http.StatusForbidden, "only the organization's owner or admin can update it")
		return
	}
	if body.OrganizationName != nil {
		if strings.TrimSpace(*body.OrganizationName) == "" {
			writeErr(w, http.StatusBadRequest, "organization_name must not be empty")
			return
		}
		o.OrganizationName = strings.TrimSpace(*body.OrganizationName)
	}
	if body.OrganizationType != nil {
		if *body.OrganizationType != "blood_bank" && *body.OrganizationType != "donation_organization" {
			writeErr(w, http.StatusBadRequest, "organization_type must be blood_bank or donation_organization")
			return
		}
		o.OrganizationType = *body.OrganizationType
	}
	if body.ContactPhone != nil {
		if strings.TrimSpace(*body.ContactPhone) == "" {
			writeErr(w, http.StatusBadRequest, "contact_phone must not be empty")
			return
		}
		if auth.NormalizeBangladeshPhone(*body.ContactPhone) == "" {
			writeErr(w, http.StatusBadRequest, "contact_phone must be a valid Bangladeshi mobile number")
			return
		}
		o.ContactPhone = auth.NormalizeBangladeshPhone(*body.ContactPhone)
	}
	_, err = a.DB.Exec(r.Context(), `
		UPDATE organizations
		SET organization_name = $1, organization_type = $2, contact_phone = $3
		WHERE organization_id = $4
	`, o.OrganizationName, o.OrganizationType, o.ContactPhone, orgID)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to update organization")
		return
	}
	a.writeAuditLog(r.Context(), c.UserID, "organization.update", "organization", orgID, map[string]any{
		"organization_name": o.OrganizationName,
	})
	writeJSON(w, http.StatusOK, map[string]any{"organization": o})
}

// DELETE /api/v1/requests/{id} — admin-only moderation delete. Responses
// cascade via the request_responses FK.
func (a *API) DeleteBloodRequest(w http.ResponseWriter, r *http.Request) {
	c := auth.GetClaims(r.Context())
	reqID, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid request id")
		return
	}
	tag, err := a.DB.Exec(r.Context(), `DELETE FROM blood_requests WHERE request_id = $1`, reqID)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to delete request")
		return
	}
	if tag.RowsAffected() == 0 {
		writeErr(w, http.StatusNotFound, "request not found")
		return
	}
	a.writeAuditLog(r.Context(), c.UserID, "request.delete", "blood_request", reqID, map[string]any{})
	writeJSON(w, http.StatusOK, map[string]any{"request_id": reqID, "status": "deleted"})
}

// PATCH /api/v1/admin/requests/{id}/moderate — admin sets a request to
// cancelled or expired (content moderation).
func (a *API) ModerateRequest(w http.ResponseWriter, r *http.Request) {
	c := auth.GetClaims(r.Context())
	reqID, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid request id")
		return
	}
	var body struct {
		Status string `json:"request_status"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil ||
		(body.Status != "cancelled" && body.Status != "expired") {
		writeErr(w, http.StatusBadRequest, "request_status must be cancelled or expired")
		return
	}
	tag, err := a.DB.Exec(r.Context(), `
		UPDATE blood_requests SET request_status = $1 WHERE request_id = $2
	`, body.Status, reqID)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to moderate request")
		return
	}
	if tag.RowsAffected() == 0 {
		writeErr(w, http.StatusNotFound, "request not found")
		return
	}
	a.writeAuditLog(r.Context(), c.UserID, "request.moderate", "blood_request", reqID, map[string]any{
		"to_status": body.Status,
	})
	writeJSON(w, http.StatusOK, map[string]any{"request_id": reqID, "request_status": body.Status})
}
