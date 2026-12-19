-- ============================================================================
-- BLOODAXIS v3 — Notification preferences (006)
-- Per-user opt-in flags for in-app and email notifications. No row means
-- the defaults apply (both on). Email delivery itself is out of scope for
-- this build; the flags record the user's choice for when it is wired up.
-- ============================================================================

CREATE TABLE IF NOT EXISTS notification_preferences (
    user_id      BIGINT      PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
    email_opt_in BOOLEAN     NOT NULL DEFAULT TRUE,
    in_app       BOOLEAN     NOT NULL DEFAULT TRUE,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
