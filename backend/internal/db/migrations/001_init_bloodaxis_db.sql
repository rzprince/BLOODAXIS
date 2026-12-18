-- ============================================================================
-- BLOODAXIS - Blood Donor & Request Coordination System
-- Database: bloodaxis_db (PostgreSQL 17 + Optional PostGIS)
-- Exact 9-Table Schema per Eastern University Project Proposal (Section 4)
-- ============================================================================

DO $$
BEGIN
    CREATE EXTENSION IF NOT EXISTS postgis;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'PostGIS extension not installed locally; continuing with standard lat/lng coordinates.';
END $$;

-- 4.2 Table: users
CREATE TABLE IF NOT EXISTS users (
    user_id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name      VARCHAR(120) NOT NULL,
    email          VARCHAR(160) NOT NULL UNIQUE,
    phone          VARCHAR(20)  NULL,
    password_hash  TEXT         NOT NULL,
    role           VARCHAR(24)  NOT NULL CHECK (role IN ('member', 'organization_staff', 'admin')),
    account_status VARCHAR(20)  NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'pending', 'suspended')),
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 4.3 Table: locations (Self-referencing Division -> District -> Upazila hierarchy)
CREATE TABLE IF NOT EXISTS locations (
    location_id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    parent_location_id BIGINT       NULL REFERENCES locations(location_id) ON DELETE RESTRICT,
    location_name      VARCHAR(100) NOT NULL,
    location_level     VARCHAR(12)  NOT NULL CHECK (location_level IN ('division', 'district', 'upazila')),
    latitude           DOUBLE PRECISION NULL,
    longitude          DOUBLE PRECISION NULL,
    CONSTRAINT uq_locations_parent_name UNIQUE (parent_location_id, location_name)
);

-- 4.4 Table: donor_profiles (1 : 0..1 with users, includes opt-in live GPS & reliability stats)
CREATE TABLE IF NOT EXISTS donor_profiles (
    donor_id                 BIGINT           PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
    location_id              BIGINT           NOT NULL REFERENCES locations(location_id) ON DELETE RESTRICT,
    blood_group              VARCHAR(3)       NOT NULL CHECK (blood_group IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
    availability_status      VARCHAR(16)      NOT NULL DEFAULT 'available' CHECK (availability_status IN ('available', 'unavailable')),
    last_donation_date       DATE             NULL,
    contact_consent          BOOLEAN          NOT NULL DEFAULT FALSE,
    live_location_opt_in     BOOLEAN          NOT NULL DEFAULT FALSE,
    live_latitude            DOUBLE PRECISION NULL,
    live_longitude           DOUBLE PRECISION NULL,
    live_location_updated_at TIMESTAMPTZ      NULL,
    profile_verified         BOOLEAN          NOT NULL DEFAULT FALSE,
    reliability_score        NUMERIC(3,2)     NOT NULL DEFAULT 5.00,
    completed_donations      INTEGER          NOT NULL DEFAULT 0,
    profile_updated_at       TIMESTAMPTZ      NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 4.5 Table: organizations
CREATE TABLE IF NOT EXISTS organizations (
    organization_id     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    owner_user_id       BIGINT       NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
    organization_name   VARCHAR(160) NOT NULL,
    organization_type   VARCHAR(30)  NOT NULL CHECK (organization_type IN ('blood_bank', 'donation_organization')),
    verification_status VARCHAR(16)  NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
    verified_by_user_id BIGINT       NULL REFERENCES users(user_id) ON DELETE SET NULL,
    verified_at         TIMESTAMPTZ  NULL,
    contact_phone       VARCHAR(20)  NOT NULL
);

-- 4.6 Table: facilities
CREATE TABLE IF NOT EXISTS facilities (
    facility_id     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    organization_id BIGINT           NOT NULL REFERENCES organizations(organization_id) ON DELETE CASCADE,
    location_id     BIGINT           NOT NULL REFERENCES locations(location_id) ON DELETE RESTRICT,
    facility_name   VARCHAR(160)     NOT NULL,
    address         TEXT             NOT NULL,
    latitude        DOUBLE PRECISION NULL,
    longitude       DOUBLE PRECISION NULL,
    contact_phone   VARCHAR(20)      NULL,
    is_active       BOOLEAN          NOT NULL DEFAULT TRUE
);

-- 4.7 Table: blood_requests
CREATE TABLE IF NOT EXISTS blood_requests (
    request_id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    requester_id          BIGINT           NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
    location_id           BIGINT           NOT NULL REFERENCES locations(location_id) ON DELETE RESTRICT,
    preferred_facility_id BIGINT           NULL REFERENCES facilities(facility_id) ON DELETE SET NULL,
    target_donor_id       BIGINT           NULL REFERENCES users(user_id) ON DELETE SET NULL,
    blood_group           VARCHAR(3)       NOT NULL CHECK (blood_group IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
    component             VARCHAR(24)      NOT NULL CHECK (component IN ('whole_blood', 'packed_red_cells', 'platelets', 'plasma')),
    units_requested       SMALLINT         NOT NULL CHECK (units_requested > 0),
    urgency               VARCHAR(12)      NOT NULL CHECK (urgency IN ('routine', 'urgent')),
    needed_by             TIMESTAMPTZ      NOT NULL,
    request_status        VARCHAR(20)      NOT NULL DEFAULT 'open' CHECK (request_status IN ('open', 'partially_fulfilled', 'fulfilled', 'cancelled', 'expired')),
    latitude              DOUBLE PRECISION NULL,
    longitude             DOUBLE PRECISION NULL,
    details               TEXT             NULL,
    created_at            TIMESTAMPTZ      NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 4.8 Table: request_responses (Exact XOR responder rule: donor_user_id XOR facility_id)
CREATE TABLE IF NOT EXISTS request_responses (
    response_id     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    request_id      BIGINT       NOT NULL REFERENCES blood_requests(request_id) ON DELETE CASCADE,
    donor_user_id   BIGINT       NULL REFERENCES users(user_id) ON DELETE CASCADE,
    facility_id     BIGINT       NULL REFERENCES facilities(facility_id) ON DELETE CASCADE,
    response_status VARCHAR(20)  NOT NULL DEFAULT 'offered' CHECK (response_status IN ('offered', 'accepted', 'declined', 'withdrawn')),
    units_offered   SMALLINT     NOT NULL CHECK (units_offered > 0),
    message         VARCHAR(500) NULL,
    responded_at    TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_responder_xor CHECK (
        (donor_user_id IS NOT NULL AND facility_id IS NULL) OR
        (donor_user_id IS NULL AND facility_id IS NOT NULL)
    )
);

-- 4.9 Table: inventory_records
CREATE TABLE IF NOT EXISTS inventory_records (
    inventory_id    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    facility_id     BIGINT      NOT NULL REFERENCES facilities(facility_id) ON DELETE CASCADE,
    blood_group     VARCHAR(3)  NOT NULL CHECK (blood_group IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
    component       VARCHAR(24) NOT NULL CHECK (component IN ('whole_blood', 'packed_red_cells', 'platelets', 'plasma')),
    available_units INTEGER     NOT NULL CHECK (available_units >= 0),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_inventory_facility_group_comp UNIQUE (facility_id, blood_group, component)
);

-- 4.10 Table: notifications
CREATE TABLE IF NOT EXISTS notifications (
    notification_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id         BIGINT       NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    request_id      BIGINT       NULL REFERENCES blood_requests(request_id) ON DELETE SET NULL,
    message         VARCHAR(500) NOT NULL,
    is_read         BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_donor_profiles_bg_loc ON donor_profiles (blood_group, location_id, availability_status);
CREATE INDEX IF NOT EXISTS idx_donor_profiles_live ON donor_profiles (live_location_opt_in, availability_status) WHERE live_location_opt_in = TRUE;
CREATE INDEX IF NOT EXISTS idx_blood_requests_status_bg_loc ON blood_requests (request_status, blood_group, location_id);
CREATE INDEX IF NOT EXISTS idx_inventory_facility_updated ON inventory_records (facility_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_responses_request ON request_responses (request_id, response_status);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications (user_id, is_read, created_at DESC);
