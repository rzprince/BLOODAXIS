export const SESSION_KEY = "bloodaxis_session_v2";
/** Read the signed-in session from sessionStorage, or null when absent/corrupt. */
export function readSession() {
    if (typeof window === "undefined")
        return null;
    try {
        const raw = window.sessionStorage.getItem(SESSION_KEY);
        if (!raw)
            return null;
        const parsed = JSON.parse(raw);
        if (!parsed?.token || !parsed?.user?.user_id)
            return null;
        return parsed;
    }
    catch {
        return null;
    }
}
export function saveSession(session) {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
}
export function clearSession() {
    if (typeof window === "undefined")
        return;
    window.sessionStorage.removeItem(SESSION_KEY);
}
