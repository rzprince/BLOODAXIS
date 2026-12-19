package handlers

import (
	"encoding/json"
	"net/http"

	"github.com/rzprince/bloodaxis/backend/internal/auth"
	"github.com/rzprince/bloodaxis/backend/internal/models"
)

// GET /api/v1/notifications/preferences — the caller's opt-in flags.
// No stored row means the defaults: email on, in-app on.
func (a *API) GetNotificationPreferences(w http.ResponseWriter, r *http.Request) {
	c := auth.GetClaims(r.Context())
	prefs := models.NotificationPreferences{UserID: c.UserID, EmailOptIn: true, InApp: true}
	_ = a.DB.QueryRow(r.Context(), `
		SELECT user_id, email_opt_in, in_app, updated_at
		FROM notification_preferences WHERE user_id = $1
	`, c.UserID).Scan(&prefs.UserID, &prefs.EmailOptIn, &prefs.InApp, &prefs.UpdatedAt)
	writeJSON(w, http.StatusOK, map[string]any{"preferences": prefs})
}

// PUT /api/v1/notifications/preferences — upsert the caller's opt-in
// flags. Fields omitted from the body keep their current value.
func (a *API) UpdateNotificationPreferences(w http.ResponseWriter, r *http.Request) {
	c := auth.GetClaims(r.Context())
	var body struct {
		EmailOptIn *bool `json:"email_opt_in"`
		InApp      *bool `json:"in_app"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid JSON payload")
		return
	}
	// Start from the stored (or default) values, then apply what was sent.
	prefs := models.NotificationPreferences{UserID: c.UserID, EmailOptIn: true, InApp: true}
	_ = a.DB.QueryRow(r.Context(), `
		SELECT user_id, email_opt_in, in_app, updated_at
		FROM notification_preferences WHERE user_id = $1
	`, c.UserID).Scan(&prefs.UserID, &prefs.EmailOptIn, &prefs.InApp, &prefs.UpdatedAt)
	if body.EmailOptIn != nil {
		prefs.EmailOptIn = *body.EmailOptIn
	}
	if body.InApp != nil {
		prefs.InApp = *body.InApp
	}
	err := a.DB.QueryRow(r.Context(), `
		INSERT INTO notification_preferences (user_id, email_opt_in, in_app, updated_at)
		VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
		ON CONFLICT (user_id) DO UPDATE SET
			email_opt_in = EXCLUDED.email_opt_in,
			in_app = EXCLUDED.in_app,
			updated_at = CURRENT_TIMESTAMP
		RETURNING user_id, email_opt_in, in_app, updated_at
	`, c.UserID, prefs.EmailOptIn, prefs.InApp).Scan(
		&prefs.UserID, &prefs.EmailOptIn, &prefs.InApp, &prefs.UpdatedAt,
	)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to save notification preferences")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"preferences": prefs})
}
