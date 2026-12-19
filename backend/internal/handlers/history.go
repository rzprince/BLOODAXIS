package handlers

import (
	"net/http"
	"time"

	"github.com/rzprince/bloodaxis/backend/internal/auth"
	"github.com/rzprince/bloodaxis/backend/internal/models"
)

// GET /api/v1/donors/me/history — the caller's own coordination history:
// every response they made, the request it answered, and their donation
// counters. The "next suggested donation window" is last donation +
// CoordinationIntervalDays: a COORDINATION suggestion only, not medical
// advice. Donation timing is decided by the donor and the licensed
// facility.
func (a *API) GetDonorHistory(w http.ResponseWriter, r *http.Request) {
	c := auth.GetClaims(r.Context())

	var lastDonation *time.Time
	var completed int
	_ = a.DB.QueryRow(r.Context(), `
		SELECT last_donation_date, completed_donations
		FROM donor_profiles WHERE donor_id = $1
	`, c.UserID).Scan(&lastDonation, &completed)

	rows, err := a.DB.Query(r.Context(), `
		SELECT rr.response_id, rr.request_id, br.blood_group, br.component,
		       rr.response_status, rr.units_offered, br.request_status,
		       br.needed_by, rr.responded_at
		FROM request_responses rr
		JOIN blood_requests br ON br.request_id = rr.request_id
		WHERE rr.donor_user_id = $1
		ORDER BY rr.responded_at DESC
	`, c.UserID)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to fetch donor history")
		return
	}
	defer rows.Close()
	history := make([]models.DonorHistoryEntry, 0)
	for rows.Next() {
		var e models.DonorHistoryEntry
		if err := rows.Scan(
			&e.ResponseID, &e.RequestID, &e.BloodGroup, &e.Component,
			&e.ResponseStatus, &e.UnitsOffered, &e.RequestStatus,
			&e.NeededBy, &e.RespondedAt,
		); err == nil {
			history = append(history, e)
		}
	}

	var nextWindow *string
	if lastDonation != nil {
		s := lastDonation.AddDate(0, 0, CoordinationIntervalDays).Format("2006-01-02")
		nextWindow = &s
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"history":                        history,
		"total_responses":                len(history),
		"completed_donations":            completed,
		"last_donation_date":             lastDonation,
		"next_suggested_donation_window": nextWindow,
		"coordination_interval_days":     CoordinationIntervalDays,
		"suggestion_note":                "Coordination suggestion only — not medical advice. Donation timing is decided by the donor and the licensed facility.",
	})
}

// GET /api/v1/admin/stats — admin-only coordination counts: totals plus
// requests broken down by blood group and by status.
func (a *API) AdminStats(w http.ResponseWriter, r *http.Request) {
	stats := models.AdminStats{
		RequestsByBloodGroup: map[string]int{},
		RequestsByStatus:     map[string]int{},
	}
	_ = a.DB.QueryRow(r.Context(), `SELECT COUNT(*) FROM donor_profiles`).Scan(&stats.TotalDonors)
	_ = a.DB.QueryRow(r.Context(), `SELECT COUNT(*) FROM blood_requests WHERE request_status = 'open'`).Scan(&stats.OpenRequests)
	_ = a.DB.QueryRow(r.Context(), `SELECT COUNT(*) FROM blood_requests WHERE request_status = 'fulfilled'`).Scan(&stats.FulfilledRequests)
	_ = a.DB.QueryRow(r.Context(), `SELECT COUNT(*) FROM facilities`).Scan(&stats.Facilities)

	rows, err := a.DB.Query(r.Context(), `SELECT blood_group, COUNT(*) FROM blood_requests GROUP BY blood_group`)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var bg string
			var n int
			if err := rows.Scan(&bg, &n); err == nil {
				stats.RequestsByBloodGroup[bg] = n
			}
		}
	}
	rows2, err := a.DB.Query(r.Context(), `SELECT request_status, COUNT(*) FROM blood_requests GROUP BY request_status`)
	if err == nil {
		defer rows2.Close()
		for rows2.Next() {
			var st string
			var n int
			if err := rows2.Scan(&st, &n); err == nil {
				stats.RequestsByStatus[st] = n
			}
		}
	}
	writeJSON(w, http.StatusOK, stats)
}
