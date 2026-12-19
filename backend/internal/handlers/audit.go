package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"strconv"

	"github.com/rzprince/bloodaxis/backend/internal/models"
)

// writeAuditLog appends one row to audit_logs. details must contain only
// non-sensitive facts (ids, statuses, counts). NEVER pass passwords,
// tokens, or any credential here — callers build the details map
// explicitly, so nothing secret can leak in by accident. Failures are
// swallowed (best-effort): an audit write must never break the action
// it records.
func (a *API) writeAuditLog(ctx context.Context, actorID int64, action, entityType string, entityID int64, details map[string]any) {
	if details == nil {
		details = map[string]any{}
	}
	raw, err := json.Marshal(details)
	if err != nil {
		raw = []byte("{}")
	}
	var idArg *int64
	if entityID > 0 {
		idArg = &entityID
	}
	_, _ = a.DB.Exec(ctx, `
		INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, details)
		VALUES ($1, $2, $3, $4, $5::jsonb)
	`, actorID, action, entityType, idArg, string(raw))
}

// GET /api/v1/admin/audit-logs — admin-only, paginated, newest first.
// Optional filters: ?action=, ?entity_type=, ?actor_id=.
func (a *API) ListAuditLogs(w http.ResponseWriter, r *http.Request) {
	page, pageSize := parsePagination(r)
	actionFilter := r.URL.Query().Get("action")
	entityFilter := r.URL.Query().Get("entity_type")
	actorFilter, _ := strconv.ParseInt(r.URL.Query().Get("actor_id"), 10, 64)

	where := `WHERE 1 = 1`
	args := []any{}
	addArg := func(v any) string {
		args = append(args, v)
		return "$" + strconv.Itoa(len(args))
	}
	if actionFilter != "" {
		where += " AND action = " + addArg(actionFilter)
	}
	if entityFilter != "" {
		where += " AND entity_type = " + addArg(entityFilter)
	}
	if actorFilter > 0 {
		where += " AND actor_id = " + addArg(actorFilter)
	}

	var total int
	if err := a.DB.QueryRow(r.Context(), `SELECT COUNT(*) FROM audit_logs `+where, args...).Scan(&total); err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to count audit logs")
		return
	}
	limitArg := addArg(pageSize)
	offsetArg := addArg((page - 1) * pageSize)
	rows, err := a.DB.Query(r.Context(), `
		SELECT log_id, actor_id, action, entity_type, entity_id, details, created_at
		FROM audit_logs `+where+`
		ORDER BY created_at DESC, log_id DESC
		LIMIT `+limitArg+` OFFSET `+offsetArg, args...)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "failed to list audit logs")
		return
	}
	defer rows.Close()
	list := make([]models.AuditLog, 0)
	for rows.Next() {
		var entry models.AuditLog
		var raw []byte
		if err := rows.Scan(&entry.LogID, &entry.ActorID, &entry.Action, &entry.EntityType, &entry.EntityID, &raw, &entry.CreatedAt); err == nil {
			entry.Details = map[string]any{}
			_ = json.Unmarshal(raw, &entry.Details)
			list = append(list, entry)
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"audit_logs": list, "total": total, "page": page, "page_size": pageSize})
}
