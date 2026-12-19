package handlers

import (
	"testing"
	"time"
)

// Fixture geography: Dhaka division (1) > Dhaka district (2) >
// Dhanmondi (3) / Shahbagh (4); Chattogram division (5) > Chattogram
// district (6) > Panchlaish (7).
func TestRankDonorMatches_TiersAndInterval(t *testing.T) {
	now := time.Now()
	req := LocationAncestry{UpazilaID: 4, DistrictID: 2, DivisionID: 1}
	daysAgo := func(d int) *time.Time {
		t := now.AddDate(0, 0, -d)
		return &t
	}
	candidates := []MatchCandidate{
		// Same upazila, interval satisfied, high reliability.
		{DonorID: 1, FullName: "Same Upazila", BloodGroup: "O+", UpazilaID: 4, DistrictID: 2, DivisionID: 1, LastDonationDate: daysAgo(100), ReliabilityScore: 4.90, CompletedDonations: 6},
		// Same district, higher reliability — still behind tier 0.
		{DonorID: 2, FullName: "Same District", BloodGroup: "O+", UpazilaID: 3, DistrictID: 2, DivisionID: 1, LastDonationDate: daysAgo(60), ReliabilityScore: 5.00, CompletedDonations: 9},
		// Same district, lower reliability than donor 2.
		{DonorID: 3, FullName: "Same District Lower", BloodGroup: "O+", UpazilaID: 3, DistrictID: 2, DivisionID: 1, LastDonationDate: daysAgo(90), ReliabilityScore: 4.50, CompletedDonations: 2},
		// Elsewhere, no prior donation recorded.
		{DonorID: 4, FullName: "Elsewhere", BloodGroup: "O+", UpazilaID: 7, DistrictID: 6, DivisionID: 5, LastDonationDate: nil, ReliabilityScore: 5.00, CompletedDonations: 8},
		// Same upazila but inside the 56-day coordination interval.
		{DonorID: 5, FullName: "Too Recent", BloodGroup: "O+", UpazilaID: 4, DistrictID: 2, DivisionID: 1, LastDonationDate: daysAgo(10), ReliabilityScore: 5.00, CompletedDonations: 10},
		// Wrong blood group.
		{DonorID: 6, FullName: "Wrong Group", BloodGroup: "A+", UpazilaID: 4, DistrictID: 2, DivisionID: 1, LastDonationDate: daysAgo(100), ReliabilityScore: 5.00, CompletedDonations: 10},
		// Same upazila, exactly at the 56-day boundary — included.
		{DonorID: 7, FullName: "Boundary", BloodGroup: "O+", UpazilaID: 4, DistrictID: 2, DivisionID: 1, LastDonationDate: daysAgo(56), ReliabilityScore: 4.50, CompletedDonations: 1},
		// Same upazila, 55 days — withheld.
		{DonorID: 8, FullName: "Day 55", BloodGroup: "O+", UpazilaID: 4, DistrictID: 2, DivisionID: 1, LastDonationDate: daysAgo(55), ReliabilityScore: 5.00, CompletedDonations: 10},
	}

	ranked, withheld := RankDonorMatches("O+", req, candidates, now)
	if withheld != 2 {
		t.Fatalf("withheld = %d, want 2 (donors 5 and 8)", withheld)
	}
	// Expected order: tier 0 by reliability (1, then 7), tier 1 by
	// reliability (2, then 3), tier 3 (4).
	wantOrder := []int64{1, 7, 2, 3, 4}
	if len(ranked) != len(wantOrder) {
		t.Fatalf("ranked %d matches, want %d", len(ranked), len(wantOrder))
	}
	for i, id := range wantOrder {
		if ranked[i].DonorID != id {
			t.Fatalf("ranked[%d] donor = %d, want %d", i, ranked[i].DonorID, id)
		}
	}
	if ranked[0].DistanceTier != 0 || ranked[0].TierLabel != "same_upazila" {
		t.Fatalf("first match tier = %d (%s), want 0 (same_upazila)", ranked[0].DistanceTier, ranked[0].TierLabel)
	}
	if ranked[2].DistanceTier != 1 || ranked[2].TierLabel != "same_district" {
		t.Fatalf("third match tier = %d (%s), want 1 (same_district)", ranked[2].DistanceTier, ranked[2].TierLabel)
	}
	if ranked[4].DistanceTier != 3 || ranked[4].TierLabel != "elsewhere" {
		t.Fatalf("last match tier = %d (%s), want 3 (elsewhere)", ranked[4].DistanceTier, ranked[4].TierLabel)
	}
	if ranked[0].DaysSinceLastDonation == nil || *ranked[0].DaysSinceLastDonation < 99 {
		t.Fatalf("first match days_since_last_donation = %v, want ~100", ranked[0].DaysSinceLastDonation)
	}
	if ranked[4].DaysSinceLastDonation != nil {
		t.Fatalf("donor with no prior donation should have nil days_since_last_donation, got %v", ranked[4].DaysSinceLastDonation)
	}
	for _, m := range ranked {
		if m.CoordinationIntervalDays != CoordinationIntervalDays {
			t.Fatalf("match coordination_interval_days = %d, want %d", m.CoordinationIntervalDays, CoordinationIntervalDays)
		}
		if m.Reason == "" {
			t.Fatal("match reason must not be empty")
		}
	}
}

func TestDistanceTier(t *testing.T) {
	req := LocationAncestry{UpazilaID: 4, DistrictID: 2, DivisionID: 1}
	cases := []struct {
		donor LocationAncestry
		want  int
	}{
		{LocationAncestry{UpazilaID: 4, DistrictID: 2, DivisionID: 1}, 0},
		{LocationAncestry{UpazilaID: 3, DistrictID: 2, DivisionID: 1}, 1},
		{LocationAncestry{UpazilaID: 9, DistrictID: 8, DivisionID: 1}, 2},
		{LocationAncestry{UpazilaID: 7, DistrictID: 6, DivisionID: 5}, 3},
		// Request at district level: a donor in that district is tier 1.
		{LocationAncestry{UpazilaID: 3, DistrictID: 2, DivisionID: 1}, 1},
	}
	for i, tc := range cases {
		if got := distanceTier(req, tc.donor); got != tc.want {
			t.Fatalf("case %d: tier = %d, want %d", i, got, tc.want)
		}
	}
	// Request at district level (no upazila): same-district donor is tier 1.
	districtReq := LocationAncestry{DistrictID: 2, DivisionID: 1}
	if got := distanceTier(districtReq, LocationAncestry{UpazilaID: 3, DistrictID: 2, DivisionID: 1}); got != 1 {
		t.Fatalf("district-level request tier = %d, want 1", got)
	}
}
