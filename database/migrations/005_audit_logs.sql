-- ============================================================================
-- BLOODAXIS v3 — Audit log (005)
-- Append-only record of coordination actions. details is a JSON object of
-- non-sensitive facts only (ids, statuses, counts). Secrets, passwords and
-- tokens are NEVER written here — see handlers.writeAuditLog.
-- ============================================================================

CREATE TABLE IF NOT EXISTS audit_logs (
    log_id     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_id   BIGINT      NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
    action     VARCHAR(40) NOT NULL,
    entity_type VARCHAR(40) NOT NULL,
    entity_id  BIGINT      NULL,
    details    JSONB       NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs (actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs (entity_type, entity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs (action, created_at DESC);
