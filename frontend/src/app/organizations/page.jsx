"use client";
import { jsx as _jsx } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import DashboardWorkspace from "@/components/DashboardWorkspace";
import { apiRequest } from "@/lib/api";
import { clearSession, readSession } from "@/lib/session";
export default function OrganizationsPage() {
    const router = useRouter();
    const [session, setSession] = useState(null);
    const [checking, setChecking] = useState(true);
    useEffect(() => {
        const stored = readSession();
        if (!stored) {
            router.replace("/");
            return;
        }
        apiRequest("/auth/me", {}, stored.token)
            .then((me) => {
            setSession({ token: stored.token, user: me.user });
            setChecking(false);
        })
            .catch(() => {
            clearSession();
            router.replace("/");
        });
    }, [router]);
    if (checking || !session) {
        return (_jsx("div", { style: { minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#150404", color: "var(--muted)", fontSize: 14, fontWeight: 600 }, children: "Loading organizations & inventory\u2026" }));
    }
    return (_jsx(DashboardWorkspace, { token: session.token, user: session.user, initialTab: "organizations", onSignOut: () => {
            clearSession();
            router.replace("/");
        } }));
}
