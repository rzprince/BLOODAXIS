package models

import "time"

type User struct {
	UserID        int64     `json:"user_id"`
	FullName      string    `json:"full_name"`
	Email         string    `json:"email"`
	Phone         *string   `json:"phone,omitempty"`
	Role          string    `json:"role"`
	AccountStatus string    `json:"account_status"`
	CreatedAt     time.Time `json:"created_at"`
}

type Location struct {
	LocationID       int64    `json:"location_id"`
	ParentLocationID *int64   `json:"parent_location_id"`
	LocationName     string   `json:"location_name"`
	LocationLevel    string   `json:"location_level"`
	Latitude         *float64 `json:"latitude,omitempty"`
	Longitude        *float64 `json:"longitude,omitempty"`
}

type DonorProfile struct {
	DonorID               int64      `json:"donor_id"`
	FullName              string     `json:"full_name,omitempty"`
	LocationID            int64      `json:"location_id"`
	LocationName          string     `json:"location_name,omitempty"`
	BloodGroup            string     `json:"blood_group"`
	AvailabilityStatus    string     `json:"availability_status"`
	LastDonationDate      *string    `json:"last_donation_date,omitempty"`
	ContactConsent        bool       `json:"contact_consent"`
	LiveLocationOptIn     bool       `json:"live_location_opt_in"`
	LiveLatitude          *float64   `json:"live_latitude,omitempty"`
	LiveLongitude         *float64   `json:"live_longitude,omitempty"`
	LiveLocationUpdatedAt *time.Time `json:"live_location_updated_at,omitempty"`
	IsLiveGPS             bool       `json:"is_live_gps"`
	DistanceKM            *float64   `json:"distance_km,omitempty"`
	ProfileVerified       bool       `json:"profile_verified"`
	ReliabilityScore      float64    `json:"reliability_score"`
	CompletedDonations    int        `json:"completed_donations"`
	Phone                 *string    `json:"phone,omitempty"`
	ProfileUpdatedAt      time.Time  `json:"profile_updated_at"`
}

type Organization struct {
	OrganizationID     int64      `json:"organization_id"`
	OwnerUserID        int64      `json:"owner_user_id"`
	OwnerName          string     `json:"owner_name,omitempty"`
	OrganizationName   string     `json:"organization_name"`
	OrganizationType   string     `json:"organization_type"`
	VerificationStatus string     `json:"verification_status"`
	VerifiedByUserID   *int64     `json:"verified_by_user_id,omitempty"`
	VerifiedAt         *time.Time `json:"verified_at,omitempty"`
	ContactPhone       string     `json:"contact_phone"`
	Facilities         []Facility `json:"facilities,omitempty"`
}

type Facility struct {
	FacilityID       int64             `json:"facility_id"`
	OrganizationID   int64             `json:"organization_id"`
	OrganizationName string            `json:"organization_name,omitempty"`
	LocationID       int64             `json:"location_id"`
	LocationName     string            `json:"location_name,omitempty"`
	FacilityName     string            `json:"facility_name"`
	Address          string            `json:"address"`
	Latitude         *float64          `json:"latitude,omitempty"`
	Longitude        *float64          `json:"longitude,omitempty"`
	ContactPhone     *string           `json:"contact_phone,omitempty"`
	DistanceKM       *float64          `json:"distance_km,omitempty"`
	IsActive         bool              `json:"is_active"`
	Inventory        []InventoryRecord `json:"inventory,omitempty"`
}

type BloodRequest struct {
	RequestID           int64             `json:"request_id"`
	RequesterID         int64             `json:"requester_id"`
	RequesterName       string            `json:"requester_name,omitempty"`
	LocationID          int64             `json:"location_id"`
	LocationName        string            `json:"location_name,omitempty"`
	PreferredFacilityID *int64            `json:"preferred_facility_id,omitempty"`
	PreferredFacility   string            `json:"preferred_facility_name,omitempty"`
	TargetDonorID       *int64            `json:"target_donor_id,omitempty"`
	BloodGroup          string            `json:"blood_group"`
	Component           string            `json:"component"`
	UnitsRequested      int16             `json:"units_requested"`
	Urgency             string            `json:"urgency"`
	NeededBy            time.Time         `json:"needed_by"`
	RequestStatus       string            `json:"request_status"`
	Latitude            *float64          `json:"latitude,omitempty"`
	Longitude           *float64          `json:"longitude,omitempty"`
	Details             *string           `json:"details,omitempty"`
	CreatedAt           time.Time         `json:"created_at"`
	Responses           []RequestResponse `json:"responses,omitempty"`
}

type RequestResponse struct {
	ResponseID     int64     `json:"response_id"`
	RequestID      int64     `json:"request_id"`
	DonorUserID    *int64    `json:"donor_user_id,omitempty"`
	FacilityID     *int64    `json:"facility_id,omitempty"`
	ResponderName  string    `json:"responder_name,omitempty"`
	ResponderType  string    `json:"responder_type,omitempty"`
	ResponderPhone *string   `json:"responder_phone,omitempty"`
	ResponseStatus string    `json:"response_status"`
	UnitsOffered   int16     `json:"units_offered"`
	Message        *string   `json:"message,omitempty"`
	RespondedAt    time.Time `json:"responded_at"`
}

type InventoryRecord struct {
	InventoryID    int64     `json:"inventory_id"`
	FacilityID     int64     `json:"facility_id"`
	FacilityName   string    `json:"facility_name,omitempty"`
	BloodGroup     string    `json:"blood_group"`
	Component      string    `json:"component"`
	AvailableUnits int       `json:"available_units"`
	UpdatedAt      time.Time `json:"updated_at"`
}

type Notification struct {
	NotificationID int64     `json:"notification_id"`
	UserID         int64     `json:"user_id"`
	RequestID      *int64    `json:"request_id,omitempty"`
	Message        string    `json:"message"`
	IsRead         bool      `json:"is_read"`
	CreatedAt      time.Time `json:"created_at"`
}

// NotificationPreferences records a user's opt-in choices for
// notifications. Absence of a row means the defaults (both on).
type NotificationPreferences struct {
	UserID     int64     `json:"user_id"`
	EmailOptIn bool      `json:"email_opt_in"`
	InApp      bool      `json:"in_app"`
	UpdatedAt  time.Time `json:"updated_at"`
}

// AuditLog is one append-only row in audit_logs. Details carries only
// non-sensitive facts (ids, statuses, counts) — never secrets.
type AuditLog struct {
	LogID      int64          `json:"log_id"`
	ActorID    int64          `json:"actor_id"`
	Action     string         `json:"action"`
	EntityType string         `json:"entity_type"`
	EntityID   *int64         `json:"entity_id,omitempty"`
	Details    map[string]any `json:"details"`
	CreatedAt  time.Time      `json:"created_at"`
}

// DonorHistoryEntry is one of a donor's own coordination responses,
// joined with the request it answered.
type DonorHistoryEntry struct {
	ResponseID     int64     `json:"response_id"`
	RequestID      int64     `json:"request_id"`
	BloodGroup     string    `json:"blood_group"`
	Component      string    `json:"component"`
	ResponseStatus string    `json:"response_status"`
	UnitsOffered   int16     `json:"units_offered"`
	RequestStatus  string    `json:"request_status"`
	NeededBy       time.Time `json:"needed_by"`
	RespondedAt    time.Time `json:"responded_at"`
}

// AdminStats is the coordination overview for administrators: counts only,
// no personal data.
type AdminStats struct {
	TotalDonors          int            `json:"total_donors"`
	OpenRequests         int            `json:"open_requests"`
	FulfilledRequests    int            `json:"fulfilled_requests"`
	Facilities           int            `json:"facilities"`
	RequestsByBloodGroup map[string]int `json:"requests_by_blood_group"`
	RequestsByStatus     map[string]int `json:"requests_by_status"`
}

// RefreshToken is a stored (hashed) refresh token. The raw token is never
// persisted — only its SHA-256 hash (see auth.HashRefreshToken).
type RefreshToken struct {
	ID        int64     `json:"id"`
	UserID    int64     `json:"user_id"`
	TokenHash string    `json:"-"`
	ExpiresAt time.Time `json:"expires_at"`
	Revoked   bool      `json:"revoked"`
	CreatedAt time.Time `json:"created_at"`
}
