package db

import (
	"context"
	"crypto/rand"
	"embed"
	"fmt"
	"log"
	"math/big"
	"os"
	"sort"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/rzprince/bloodaxis/backend/internal/auth"
)

//go:embed migrations/*.sql
var embeddedMigrations embed.FS

// EnsureSchemaAndSeed applies the embedded SQL migrations (001–006, in
// filename order, tracked in schema_migrations so each runs exactly once),
// then applies idempotent column/index upgrades for databases created by
// the v2 bootstrap, and finally seeds academic demo data only when
// BLOODAXIS_DEMO_SEED=1.
func EnsureSchemaAndSeed(ctx context.Context, pool *pgxpool.Pool) error {
	if err := applyEmbeddedMigrations(ctx, pool); err != nil {
		return err
	}
	if err := applyIdempotentUpgrades(ctx, pool); err != nil {
		return err
	}

	// Seed demo organizations/facilities/donors only when explicitly enabled
	// and only if no organizations exist yet.
	if os.Getenv("BLOODAXIS_DEMO_SEED") != "1" {
		return nil
	}
	var orgCount int
	if err := pool.QueryRow(ctx, `SELECT COUNT(*) FROM organizations`).Scan(&orgCount); err == nil && orgCount == 0 {
		if err := seedAcademicDemoData(ctx, pool); err != nil {
			log.Printf("demo seed notice: %v", err)
		}
	}
	return nil
}

// applyEmbeddedMigrations runs every embedded *.sql file once, in filename
// order, recording each in schema_migrations.
func applyEmbeddedMigrations(ctx context.Context, pool *pgxpool.Pool) error {
	if _, err := pool.Exec(ctx, `
		CREATE TABLE IF NOT EXISTS schema_migrations (
			filename   TEXT PRIMARY KEY,
			applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
		)
	`); err != nil {
		return fmt.Errorf("create schema_migrations: %w", err)
	}

	entries, err := embeddedMigrations.ReadDir("migrations")
	if err != nil {
		return fmt.Errorf("read embedded migrations: %w", err)
	}
	names := make([]string, 0, len(entries))
	for _, e := range entries {
		if !e.IsDir() && strings.HasSuffix(e.Name(), ".sql") {
			names = append(names, e.Name())
		}
	}
	sort.Strings(names)

	for _, name := range names {
		var applied bool
		if err := pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM schema_migrations WHERE filename = $1)`, name).Scan(&applied); err != nil {
			return fmt.Errorf("check migration %s: %w", name, err)
		}
		if applied {
			continue
		}
		content, err := embeddedMigrations.ReadFile("migrations/" + name)
		if err != nil {
			return fmt.Errorf("read migration %s: %w", name, err)
		}
		if _, err := pool.Exec(ctx, string(content)); err != nil {
			return fmt.Errorf("apply migration %s: %w", name, err)
		}
		if _, err := pool.Exec(ctx, `INSERT INTO schema_migrations (filename) VALUES ($1)`, name); err != nil {
			return fmt.Errorf("record migration %s: %w", name, err)
		}
		log.Printf("BLOODAXIS migration applied: %s", name)
	}
	return nil
}

// applyIdempotentUpgrades covers databases created by the v2 bootstrap,
// whose DDL lacked the 001 performance indexes. Every statement is
// IF NOT EXISTS, so it is safe to run on every boot.
func applyIdempotentUpgrades(ctx context.Context, pool *pgxpool.Pool) error {
	stmts := []string{
		`ALTER TABLE donor_profiles ADD COLUMN IF NOT EXISTS live_latitude DOUBLE PRECISION NULL`,
		`ALTER TABLE donor_profiles ADD COLUMN IF NOT EXISTS live_longitude DOUBLE PRECISION NULL`,
		`ALTER TABLE donor_profiles ADD COLUMN IF NOT EXISTS live_location_updated_at TIMESTAMPTZ NULL`,
		`ALTER TABLE donor_profiles ADD COLUMN IF NOT EXISTS reliability_score NUMERIC(3,2) NOT NULL DEFAULT 5.00`,
		`ALTER TABLE donor_profiles ADD COLUMN IF NOT EXISTS completed_donations INTEGER NOT NULL DEFAULT 0`,
		`ALTER TABLE facilities ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION NULL`,
		`ALTER TABLE facilities ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION NULL`,
		`ALTER TABLE facilities ADD COLUMN IF NOT EXISTS contact_phone VARCHAR(20) NULL`,
		`ALTER TABLE blood_requests ADD COLUMN IF NOT EXISTS target_donor_id BIGINT NULL REFERENCES users(user_id) ON DELETE SET NULL`,
		`ALTER TABLE blood_requests ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION NULL`,
		`ALTER TABLE blood_requests ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION NULL`,
		`CREATE INDEX IF NOT EXISTS idx_donor_profiles_bg_loc ON donor_profiles (blood_group, location_id, availability_status)`,
		`CREATE INDEX IF NOT EXISTS idx_donor_profiles_live ON donor_profiles (live_location_opt_in, availability_status) WHERE live_location_opt_in = TRUE`,
		`CREATE INDEX IF NOT EXISTS idx_blood_requests_status_bg_loc ON blood_requests (request_status, blood_group, location_id)`,
		`CREATE INDEX IF NOT EXISTS idx_inventory_facility_updated ON inventory_records (facility_id, updated_at DESC)`,
		`CREATE INDEX IF NOT EXISTS idx_responses_request ON request_responses (request_id, response_status)`,
		`CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications (user_id, is_read, created_at DESC)`,
		`CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens (user_id, expires_at)`,
	}
	for _, stmt := range stmts {
		if _, err := pool.Exec(ctx, stmt); err != nil {
			return fmt.Errorf("bootstrap upgrade failed (%s): %w", stmt, err)
		}
	}
	return nil
}

// demoPassword returns the demo-seed password: DEMO_PASSWORD when set,
// otherwise a freshly generated random 16-character password. The second
// return value reports whether the password came from the environment.
func demoPassword() (string, bool) {
	if pw := os.Getenv("DEMO_PASSWORD"); pw != "" {
		return pw, true
	}
	return generateDemoPassword(), false
}

const demoPasswordAlphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789"

func generateDemoPassword() string {
	for {
		b := make([]byte, 16)
		var hasLetter, hasDigit bool
		for i := range b {
			n, err := rand.Int(rand.Reader, big.NewInt(int64(len(demoPasswordAlphabet))))
			if err != nil {
				// Fall back to a time-based value; still 16 chars.
				return fmt.Sprintf("demo-%d-x7", time.Now().UnixNano()%100000000)
			}
			b[i] = demoPasswordAlphabet[n.Int64()]
			c := b[i]
			if c >= '0' && c <= '9' {
				hasDigit = true
			} else {
				hasLetter = true
			}
		}
		if hasLetter && hasDigit {
			return string(b)
		}
	}
}

func seedAcademicDemoData(ctx context.Context, pool *pgxpool.Pool) error {
	demoPW, fromEnv := demoPassword()
	if !fromEnv {
		// Logged exactly once, at seed time, so a local demo can sign in.
		// Set DEMO_PASSWORD to use a fixed password instead.
		log.Printf("BLOODAXIS demo seed enabled with a GENERATED demo password (set DEMO_PASSWORD to fix it): %s", demoPW)
	}
	pwHash, err := auth.HashPassword(demoPW)
	if err != nil {
		return err
	}

	getLocID := func(name string) int64 {
		var id int64
		_ = pool.QueryRow(ctx, `SELECT location_id FROM locations WHERE location_name = $1 LIMIT 1`, name).Scan(&id)
		return id
	}

	upsertUser := func(fullName, email, phone, role string) int64 {
		var id int64
		_ = pool.QueryRow(ctx, `
			INSERT INTO users (full_name, email, phone, password_hash, role, account_status)
			VALUES ($1, $2, $3, $4, $5, 'active')
			ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name
			RETURNING user_id
		`, fullName, email, phone, pwHash, role).Scan(&id)
		return id
	}

	adminID := upsertUser("System Administrator", "admin@bloodaxis.org", "+8801700000001", "admin")
	staffID := upsertUser("Dr. Farhana Rahman (Staff)", "staff@dmc-bloodbank.org", "+8801700000002", "organization_staff")
	redCrescentStaffID := upsertUser("Mahmudul Hasan (Red Crescent)", "staff@redcrescent-bd.org", "+8801700000003", "organization_staff")

	// Seed Verified Donors with Opt-in Live Locations around Dhaka
	type demoDonor struct {
		name, email, phone, bg, locName string
		lat, lng                        float64
		consent                         bool
		donations                       int
		score                           float64
	}
	donors := []demoDonor{
		{"Tanvir Ahmed", "donor.dhanmondi@bloodaxis.org", "+8801711223344", "O+", "Dhanmondi", 23.7465, 90.3760, true, 6, 4.95},
		{"Nusrat Jahan", "donor.shahbagh@bloodaxis.org", "+8801711223355", "A+", "Shahbagh", 23.7382, 90.3951, true, 4, 4.90},
		{"Rafiqul Islam", "donor.banani@bloodaxis.org", "+8801711223366", "B+", "Banani", 23.7940, 90.4043, false, 3, 4.85},
		{"Sadia Afrin", "donor.uttara@bloodaxis.org", "+8801711223377", "AB+", "Uttara", 23.8742, 90.3910, true, 5, 5.00},
		{"Imran Hossain", "donor.mohammadpur@bloodaxis.org", "+8801711223388", "O-", "Mohammadpur", 23.7654, 90.3621, true, 8, 4.98},
	}

	var firstDonorID int64
	for i, d := range donors {
		uid := upsertUser(d.name, d.email, d.phone, "member")
		if i == 0 {
			firstDonorID = uid
		}
		locID := getLocID(d.locName)
		if locID == 0 || uid == 0 {
			continue
		}
		_, _ = pool.Exec(ctx, `
			INSERT INTO donor_profiles
				(donor_id, location_id, blood_group, availability_status, contact_consent,
				 live_location_opt_in, live_latitude, live_longitude, live_location_updated_at,
				 profile_verified, reliability_score, completed_donations)
			VALUES ($1, $2, $3, 'available', $4, TRUE, $5, $6, CURRENT_TIMESTAMP, TRUE, $7, $8)
			ON CONFLICT (donor_id) DO NOTHING
		`, uid, locID, d.bg, d.consent, d.lat, d.lng, d.score, d.donations)
	}

	// Seed Verified Blood Bank Organizations & Real-Coordinate Facilities
	createOrgFacility := func(ownerID int64, orgName, orgType, status, phone, facName, addr, locName string, lat, lng float64) int64 {
		var orgID int64
		var verBy *int64
		var verAt *time.Time
		if status == "verified" {
			verBy = &adminID
			now := time.Now()
			verAt = &now
		}
		_ = pool.QueryRow(ctx, `
			INSERT INTO organizations (owner_user_id, organization_name, organization_type, verification_status, verified_by_user_id, verified_at, contact_phone)
			VALUES ($1, $2, $3, $4, $5, $6, $7)
			RETURNING organization_id
		`, ownerID, orgName, orgType, status, verBy, verAt, phone).Scan(&orgID)
		locID := getLocID(locName)
		if orgID == 0 || locID == 0 {
			return 0
		}
		var facID int64
		_ = pool.QueryRow(ctx, `
			INSERT INTO facilities (organization_id, location_id, facility_name, address, latitude, longitude, contact_phone, is_active)
			VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
			RETURNING facility_id
		`, orgID, locID, facName, addr, lat, lng, phone).Scan(&facID)
		return facID
	}

	dmcFac := createOrgFacility(
		staffID,
		"Dhaka Medical College Hospital Transfusion Service",
		"blood_bank",
		"verified",
		"+880255165088",
		"DMCH Blood Transfusion Center",
		"Secretariat Road, Shahbagh, Dhaka 1000",
		"Shahbagh",
		23.7259, 90.3976,
	)
	rcFac := createOrgFacility(
		redCrescentStaffID,
		"Bangladesh Red Crescent Society Blood Program",
		"blood_bank",
		"verified",
		"+88029116563",
		"Red Crescent Blood Center (Mohammadpur)",
		"7/5 Aurongzeb Road, Mohammadpur, Dhaka 1207",
		"Mohammadpur",
		23.7562, 90.3654,
	)
	sandhaniFac := createOrgFacility(
		staffID,
		"Sandhani BSMMU Unit",
		"donation_organization",
		"verified",
		"+88029668690",
		"Sandhani Donor Hub — BSMMU Shahbagh",
		"Kazi Nazrul Islam Ave, Shahbagh, Dhaka 1000",
		"Shahbagh",
		23.7393, 90.3949,
	)
	cmcFac := createOrgFacility(
		redCrescentStaffID,
		"Chattogram Voluntary Blood Network",
		"blood_bank",
		"verified",
		"+88031630335",
		"CMCH Transfusion Wing, Panchlaish",
		"K.B. Fazlul Kader Road, Panchlaish, Chattogram",
		"Panchlaish",
		22.3591, 91.8308,
	)
	// Also seed 1 pending organization for Admin verification workflow testing
	createOrgFacility(
		firstDonorID,
		"Eastern University Voluntary Blood Club",
		"donation_organization",
		"pending",
		"+8801711009988",
		"Eastern University Campus Desk",
		"Road 6, Block B, Ashulia Model Town / Dhanmondi Liaison, Dhaka",
		"Dhanmondi",
		23.7490, 90.3712,
	)

	// Seed inventory snapshots for verified facilities
	invRows := []struct {
		facID int64
		bg    string
		comp  string
		units int
	}{
		{dmcFac, "O+", "whole_blood", 14},
		{dmcFac, "A+", "packed_red_cells", 9},
		{dmcFac, "B+", "platelets", 6},
		{dmcFac, "O-", "whole_blood", 3},
		{rcFac, "O+", "whole_blood", 11},
		{rcFac, "AB+", "plasma", 8},
		{rcFac, "A+", "platelets", 5},
		{sandhaniFac, "B+", "whole_blood", 7},
		{sandhaniFac, "O+", "packed_red_cells", 6},
		{cmcFac, "O+", "whole_blood", 10},
		{cmcFac, "A+", "whole_blood", 4},
	}
	for _, r := range invRows {
		if r.facID == 0 {
			continue
		}
		_, _ = pool.Exec(ctx, `
			INSERT INTO inventory_records (facility_id, blood_group, component, available_units, updated_at)
			VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
			ON CONFLICT (facility_id, blood_group, component) DO NOTHING
		`, r.facID, r.bg, r.comp, r.units)
	}

	// Seed 2 realistic open blood requests
	shahbaghID := getLocID("Shahbagh")
	dhanmondiID := getLocID("Dhanmondi")
	if firstDonorID != 0 && shahbaghID != 0 {
		_, _ = pool.Exec(ctx, `
			INSERT INTO blood_requests (requester_id, location_id, preferred_facility_id, blood_group, component, units_requested, urgency, needed_by, request_status, latitude, longitude, details)
			VALUES
				($1, $2, $3, 'O+', 'packed_red_cells', 2, 'urgent', CURRENT_TIMESTAMP + INTERVAL '5 hours', 'open', 23.7259, 90.3976, 'Scheduled emergency surgery support at Shahbagh medical ward. Crossmatch handled by hospital lab.'),
				($1, $4, $5, 'A+', 'platelets', 1, 'routine', CURRENT_TIMESTAMP + INTERVAL '14 hours', 'open', 23.7461, 90.3742, 'Dengue ward platelet coordination near Dhanmondi.')
		`, firstDonorID, shahbaghID, dmcFac, dhanmondiID, rcFac)
	}

	log.Println("BLOODAXIS academic demo data seeded cleanly.")
	return nil
}
