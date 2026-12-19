package handlers

import (
	"context"
	"net/http"
	"sort"
	"strconv"
	"time"

	"github.com/rzprince/bloodaxis/backend/internal/auth"
	"github.com/rzprince/bloodaxis/backend/internal/models"
)

// Donor matching.
//
// Ranking for a blood request, in order:
//  1. exact blood-group match (a hard filter, not a score),
//  2. location proximity tier: same upazila (0) < same district (1) <
//     same division (2) < elsewhere in Bangladesh (3),
//  3. reliability score, then completed donations.
//
// Coordination interval: a donor is only suggested when at least
// CoordinationIntervalDays (56) have passed since their last recorded
// donation. This is a COORDINATION interval for scheduling suggestions —
// it is NOT a medical eligibility decision. Donation timing and medical
// eligibility are decided by the donor and the licensed facility, never
// by BLOODAXIS. Donors inside the interval are counted (not listed) in
// the response as withheld_by_coordination_interval.
const CoordinationIntervalDays = 56

// LocationAncestry is the division/district/upazila chain a location
// belongs to. A field is 0 when that level does not apply (e.g. the
// location itself is a district, so there is no upazila).
type LocationAncestry struct {
	UpazilaID  int64
	DistrictID int64
	DivisionID int64
}

// MatchCandidate is one available donor considered for a request.
type MatchCandidate struct {
	DonorID            int64
	FullName           string
	BloodGroup         string
	LocationName       string
	UpazilaID          int64
	DistrictID         int64
	DivisionID         int64
	LastDonationDate   *time.Time
	ReliabilityScore   float64
	CompletedDonations int
}

// RankedMatch is a candidate that passed every filter, with its tier and
// a human-readable reason for the ranking.
type RankedMatch struct {
	DonorID                  int64   `json:"donor_id"`
	FullName                 string  `json:"full_name"`
	BloodGroup               string  `json:"blood_group"`
	LocationName             string  `json:"location_name"`
	DistanceTier             int     `json:"distance_tier"`
	TierLabel                string  `json:"tier_label"`
	Reason                   string  `json:"reason"`
	ReliabilityScore         float64 `json:"reliability_score"`
	CompletedDonations       int     `json:"completed_donations"`
	DaysSinceLastDonation    *int    `json:"days_since_last_donation,omitempty"`
	CoordinationIntervalDays int     `json:"coordination_interval_days"`
}

func tierLabel(tier int) string {
	switch tier {
	case 0:
		return "same_upazila"
	case 1:
		return "same_district"
	case 2:
		return "same_division"
	default:
		return "elsewhere"
	}
}

// distanceTier returns 0-3 for how close the donor's location chain is
// to the request's chain, comparing the finest level that both share.
func distanceTier(req, donor LocationAncestry) int {
	if req.UpazilaID != 0 && donor.UpazilaID != 0 && req.UpazilaID == donor.UpazilaID {
		return 0
	}
	if req.DistrictID != 0 && donor.DistrictID != 0 && req.DistrictID == donor.DistrictID {
		return 1
	}
	if req.DivisionID != 0 && donor.DivisionID != 0 && req.DivisionID == donor.DivisionID {
		return 2
	}
	return 3
}

// RankDonorMatches is the pure ranking core: exact blood-group filter,
// coordination-interval filter, tier ranking, reliability tie-break.
// It returns the ranked matches and the number of donors withheld only
// because they are inside the coordination interval.
func RankDonorMatches(reqBloodGroup string, req LocationAncestry, candidates []MatchCandidate, now time.Time) ([]RankedMatch, int) {
	ranked := make([]RankedMatch, 0, len(candidates))
	withheld := 0
	interval := time.Duration(CoordinationIntervalDays) * 24 * time.Hour
	for _, c := range candidates {
		if c.BloodGroup != reqBloodGroup {
			continue
		}
		var daysSince *int
		if c.LastDonationDate != nil {
			d := int(now.Sub(*c.LastDonationDate).Hours() / 24)
			if d < 0 {
				d = 0
			}
			daysSince = &d
			if now.Sub(*c.LastDonationDate) < interval {
				withheld++
				continue
			}
		}
		tier := distanceTier(req, LocationAncestry{UpazilaID: c.UpazilaID, DistrictID: c.DistrictID, DivisionID: c.DivisionID})
		reason := "exact blood-group match; " + tierLabel(tier)
		if daysSince == nil {
			reason += "; no prior donation recorded"
		} else {
			reason += "; coordination interval satisfied"
		}
		ranked = append(ranked, RankedMatch{
			DonorID:                  c.DonorID,
			FullName:                 c.FullName,
			BloodGroup:               c.BloodGroup,
			LocationName:             c.LocationName,
			DistanceTier:             tier,
			TierLabel:                tierLabel(tier),
			Reason:                   reason,
			ReliabilityScore:         c.ReliabilityScore,
			CompletedDonations:       c.CompletedDonations,
			DaysSinceLastDonation:    daysSince,
			CoordinationIntervalDays: CoordinationIntervalDays,
		})
	}
	sort.SliceStable(ranked, func(i, j int) bool {
		if ranked[i].DistanceTier != ranked[j].DistanceTier {
			return ranked[i].DistanceTier < ranked[j].DistanceTier
		}
		if ranked[i].ReliabilityScore != ranked[j].ReliabilityScore {
			return ranked[i].ReliabilityScore > ranked[j].ReliabilityScore
		}
		if ranked[i].CompletedDonations != ranked[j].CompletedDonations {
			return ranked[i].CompletedDonations > ranked[j].CompletedDonations
		}
		return ranked[i].DonorID < ranked[j].DonorID
	})
	return ranked, withheld
}

// locationAncestry walks the locations hierarchy upward from id (at most
// three levels: upazila -> district -> division) and reports which
// division/district/upazila the location belongs to.
func (a *API) locationAncestry(ctx context.Context, id int64) LocationAncestry {
	var out LocationAncestry
	cur := id
	for i := 0; i < 3 && cur > 0; i++ {
		var parent *int64
		var level string
		if err := a.DB.QueryRow(ctx, `SELECT parent_location_id, location_level FROM locations WHERE location_id = $1`, cur).Scan(&parent, &level); err != nil {
			break
		}
		switch level {
		case "upazila":
			out.UpazilaID = cur
		case "district":
			out.DistrictID = cur
		case "division":
			out.DivisionID = cur
		}
		if parent == nil {
			break
		}
		cur = *parent
	}
	return out
}

// GET /api/v1/requests/{id}/matches — ranked donor suggestions for one
// blood request. The requester, any organization staff (coordinators)
// and admins may view it; other members may not.
func (a *API) ListRequestMatches(w http.ResponseWriter, r *http.Request) {
	c := auth.GetClaims(r.Context())
	reqID, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid request id")
		return
	}
	var req models.BloodRequest
	if err := a.DB.QueryRow(r.Context(), `
		SELECT request_id, requester_id, location_id, blood_group, component,
		       units_requested, urgency, needed_by, request_status, created_at
		FROM blood_requests WHERE request_id = $1
	`, reqID).Scan(
		&req.RequestID, &req.RequesterID, &req.LocationID, &req.BloodGroup, &req.Component,
		&req.UnitsRequested, &req.Urgency, &req.NeededBy, &req.RequestStatus, &req.CreatedAt,
	); err != nil {
		writeErr(w, http.StatusNotFound, "request not found")
		return
	}
	if c.Role != "admin" && c.Role != "organization_staff" && req.RequesterID != c.UserID {
		writeErr(w, http.StatusForbidden, "only the requester, organization staff or admin can view donor matches")
		return
	}

	reqAncestry := a.locationAncestry(r.Context(), req.LocationID)

	// Available donors with the exact blood group. The donor's location
	// chain comes from self-joins on the hierarchy (donor locations are
	// upazilas, so parent = district, grandparent = division).
	rows, err := a.DB.Query(r.Context(), `
		SELECT dp.donor_id, u.full_name, dp.location_id, l.location_name, dp.blood_group,
		       dp.last_donation_date, dp.reliability_score, dp.completed_donations,
		       COALESCE(dl.location_id, 0) AS district_id,
		       COALESCE(dv.location_id, 0) AS division_id
		FROM donor_profiles dp
		JOIN users u ON u.user_id = dp.donor_id
		JOIN locations l ON l.location_id = dp.location_id
		LEFT JOIN locations dl ON dl.location_id = l.parent_location_id
		LEFT JOIN locations dv ON dv.location_id = dl.parent_location_id
		WHERE u.account_status = 'active'
		  AND dp.availability_status = 'available'
		  AND dp.blood_group = $1
		ORDER BY dp.reliability_score DESC, dp.completed_donations DESC
		LIMIT 100
	`, req.BloodGroup)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to query donor matches")
		return
	}
	defer rows.Close()
	candidates := make([]MatchCandidate, 0)
	for rows.Next() {
		var cand MatchCandidate
		var locID int64
		if err := rows.Scan(
			&cand.DonorID, &cand.FullName, &locID, &cand.LocationName, &cand.BloodGroup,
			&cand.LastDonationDate, &cand.ReliabilityScore, &cand.CompletedDonations,
			&cand.DistrictID, &cand.DivisionID,
		); err == nil {
			cand.UpazilaID = locID
			candidates = append(candidates, cand)
		}
	}

	ranked, withheld := RankDonorMatches(req.BloodGroup, reqAncestry, candidates, time.Now())
	page, pageSize := parsePagination(r)
	pageList, total := paginate(ranked, page, pageSize)
	writeJSON(w, http.StatusOK, map[string]any{
		"request_id":                        req.RequestID,
		"blood_group":                       req.BloodGroup,
		"request_status":                    req.RequestStatus,
		"coordination_interval_days":        CoordinationIntervalDays,
		"coordination_interval_note":        "Coordination interval only — not a medical eligibility decision. Donation timing is decided by the donor and the licensed facility.",
		"matches":                           pageList,
		"total":                             total,
		"withheld_by_coordination_interval": withheld,
		"page":                              page,
		"page_size":                         pageSize,
	})
}
