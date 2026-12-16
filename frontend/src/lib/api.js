// API base: an explicit env var wins (Vercel sets the live Render URL).
// Without one, use the same origin /api path, which Next.js proxies to
// the live API (see next.config.js rewrites). The old localhost:8080
// fallback broke signup on local runs, because no backend listens there
// and a direct browser call to Render is blocked by CORS.
export const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "/api/v1";
export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
export const COMPONENTS = [
    { value: "whole_blood", label: "Whole Blood" },
    { value: "packed_red_cells", label: "Packed Red Cells" },
    { value: "platelets", label: "Platelets" },
    { value: "plasma", label: "Fresh Frozen Plasma" },
];
export function componentLabel(code) {
    return COMPONENTS.find((c) => c.value === code)?.label || code;
}
export function formatTimestamp(iso) {
    if (!iso)
        return "Not set";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime()))
        return "Not set";
    return d.toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
    });
}
export async function apiRequest(path, options = {}, token) {
    const headers = {
        "Content-Type": "application/json",
        ...options.headers,
    };
    if (token)
        headers["Authorization"] = `Bearer ${token}`;
    const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
    if (!res.ok) {
        const err = await res.json().catch(() => ({ error: res.statusText }));
        throw new Error(err.error || "Request failed");
    }
    return res.json();
}
/** Normalize either a paginated envelope or a legacy bare array into items + total. */
export function normalizePage(res, fallbackKey) {
    const items = (res.items ?? res[fallbackKey] ?? []);
    return { items, total: typeof res.total === "number" ? res.total : null };
}
/**
 * Exchange a refresh token for a fresh access + refresh pair.
 * Backend: POST /auth/refresh with { refresh_token } in the body, no
 * Authorization header: the refresh token itself is the credential.
 */
export function refreshToken(refreshTokenValue) {
    return apiRequest("/auth/refresh", {
        method: "POST",
        body: JSON.stringify({ refresh_token: refreshTokenValue }),
    });
}
/** End the server side session (best effort: the client always clears local state too). */
export function logout(token) {
    return apiRequest("/auth/logout", { method: "POST" }, token);
}
/** Add a facility to an organization. Backend: POST /organizations/{id}/facilities. */
export function createFacility(organizationId, body, token) {
    return apiRequest(`/organizations/${organizationId}/facilities`, { method: "POST", body: JSON.stringify(body) }, token);
}
/** Update a facility's details. Backend: PATCH /facilities/{id}. */
export function updateFacility(facilityId, body, token) {
    return apiRequest(`/facilities/${facilityId}`, { method: "PATCH", body: JSON.stringify(body) }, token);
}
/** Update an organization you own. Backend: PATCH /organizations/{id}. */
export function updateOrganization(organizationId, body, token) {
    return apiRequest(`/organizations/${organizationId}`, { method: "PATCH", body: JSON.stringify(body) }, token);
}
/**
 * Admin moderation of a blood request (e.g. flag/remove a misleading listing).
 * Backend: PATCH /admin/requests/{id}/moderate with { request_status }.
 */
export function moderateRequest(requestId, status, token) {
    return apiRequest(`/admin/requests/${requestId}/moderate`, { method: "PATCH", body: JSON.stringify({ request_status: status }) }, token);
}
/** Delete a blood request (admin-only moderation). Backend: DELETE /requests/{id}. */
export function deleteRequest(requestId, token) {
    return apiRequest(`/requests/${requestId}`, { method: "DELETE" }, token);
}
/** Ranked donor suggestions for one request. Backend: GET /requests/{id}/matches. */
export function getRequestMatches(requestId, token) {
    return apiRequest(`/requests/${requestId}/matches`, {}, token);
}
/** The caller's own donation/response history. Backend: GET /donors/me/history (member only). */
export function getDonorHistory(token) {
    return apiRequest("/donors/me/history", {}, token);
}
/** Admin-only coordination counts. Backend: GET /admin/stats. */
export function getAdminStats(token) {
    return apiRequest("/admin/stats", {}, token);
}
/** Admin-only audit log, newest first. Backend: GET /admin/audit-logs?page=&page_size=&action=&entity_type=. */
export function getAuditLogs(page, pageSize, action, entityType, token) {
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("page_size", String(pageSize));
    if (action)
        params.set("action", action);
    if (entityType)
        params.set("entity_type", entityType);
    return apiRequest(`/admin/audit-logs?${params.toString()}`, {}, token);
}
/** The caller's notification opt-in flags. Backend: GET /notifications/preferences. */
export function getNotificationPreferences(token) {
    return apiRequest("/notifications/preferences", {}, token);
}
/**
 * Save notification opt-in flags. Backend: PUT /notifications/preferences.
 * Fields omitted from the body keep their current value.
 */
export function updateNotificationPreferences(body, token) {
    return apiRequest("/notifications/preferences", { method: "PUT", body: JSON.stringify(body) }, token);
}
