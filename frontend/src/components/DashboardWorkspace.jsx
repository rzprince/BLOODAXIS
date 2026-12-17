"use client";
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useState } from "react";
import LiveBloodMap from "@/components/LiveBloodMap";
import MiniMap from "@/components/MiniMap";
import { apiRequest, createFacility, getAdminStats, getAuditLogs, getDonorHistory, getNotificationPreferences, getRequestMatches, updateNotificationPreferences, BLOOD_GROUPS, COMPONENTS, componentLabel, formatTimestamp, } from "@/lib/api";
import { useLang } from "@/lib/i18n";
export default function DashboardWorkspace({ token, user, onSignOut, initialTab }) {
    const { toggleLang, t } = useLang();
    const [activeTab, setActiveTab] = useState(initialTab ?? "map");
    const [toast, setToast] = useState(null);
    const [loading, setLoading] = useState(true);
    // Core Data from PostgreSQL (bloodaxis_db)
    const [locations, setLocations] = useState([]);
    const [myProfile, setMyProfile] = useState(null);
    const [donors, setDonors] = useState([]);
    const [facilities, setFacilities] = useState([]);
    const [requests, setRequests] = useState([]);
    const [organizations, setOrganizations] = useState([]);
    const [notifications, setNotifications] = useState([]);
    const [notifOpen, setNotifOpen] = useState(false);
    // Admin Overview Data
    const [adminUsers, setAdminUsers] = useState([]);
    const [adminOrgs, setAdminOrgs] = useState([]);
    // Donor matching (requests tab): ranked donors per request id.
    const [matchesByRequest, setMatchesByRequest] = useState({});
    const [matchesLoadingId, setMatchesLoadingId] = useState(null);
    const [matchesError, setMatchesError] = useState({});
    const [matchesOpenId, setMatchesOpenId] = useState(null);
    // Donor history (donor tab, members only).
    const [donorHistory, setDonorHistory] = useState(null);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [historyError, setHistoryError] = useState(null);
    // Admin stats + audit log (admin tab, admins only).
    const [adminStats, setAdminStats] = useState(null);
    const [adminStatsError, setAdminStatsError] = useState(null);
    const [auditLogs, setAuditLogs] = useState([]);
    const [auditTotal, setAuditTotal] = useState(0);
    const [auditPage, setAuditPage] = useState(1);
    const [auditActionFilter, setAuditActionFilter] = useState("");
    const [auditEntityFilter, setAuditEntityFilter] = useState("");
    const [auditLoading, setAuditLoading] = useState(false);
    const [auditError, setAuditError] = useState(null);
    const AUDIT_PAGE_SIZE = 20;
    // Notification preferences (donor tab).
    const [notifPrefs, setNotifPrefs] = useState(null);
    const [prefsLoading, setPrefsLoading] = useState(false);
    const [prefsSaving, setPrefsSaving] = useState(false);
    const [prefsSaved, setPrefsSaved] = useState(false);
    // Live Map Filters & Browser GPS State
    const [filterBG, setFilterBG] = useState("");
    const [filterLocId, setFilterLocId] = useState("");
    const [onlyLiveGPS, setOnlyLiveGPS] = useState(false);
    const [userGPS, setUserGPS] = useState(null);
    const [locating, setLocating] = useState(false);
    // Donor Profile Form State
    const [dpBloodGroup, setDpBloodGroup] = useState("O+");
    const [dpLocationId, setDpLocationId] = useState(0);
    const [dpAvailability, setDpAvailability] = useState("available");
    const [dpLastDonation, setDpLastDonation] = useState("");
    const [dpContactConsent, setDpContactConsent] = useState(false);
    const [dpLiveOptIn, setDpLiveOptIn] = useState(false);
    const [dpPhone, setDpPhone] = useState(user.phone || "");
    const [savingProfile, setSavingProfile] = useState(false);
    const [sharingGPS, setSharingGPS] = useState(false);
    // Create Blood Request Form State (also used when clicking "Request This Nearest Donor")
    const [reqTargetDonor, setReqTargetDonor] = useState(null);
    const [reqBloodGroup, setReqBloodGroup] = useState("O+");
    const [reqComponent, setReqComponent] = useState("whole_blood");
    const [reqUnits, setReqUnits] = useState(1);
    const [reqUrgency, setReqUrgency] = useState("urgent");
    const [reqLocationId, setReqLocationId] = useState(0);
    const [reqFacilityId, setReqFacilityId] = useState("");
    const [reqHoursFromNow, setReqHoursFromNow] = useState(4);
    const [reqDetails, setReqDetails] = useState("");
    const [submittingReq, setSubmittingReq] = useState(false);
    // Direct Donor Response Modal
    const [respondTarget, setRespondTarget] = useState(null);
    const [respUnits, setRespUnits] = useState(1);
    const [respMessage, setRespMessage] = useState("Available to coordinate at the hospital blood bank.");
    const [respFacilityId, setRespFacilityId] = useState("");
    // Blood Requests pagination (10 per page; server total when the API
    // returns one, otherwise client-side slicing of the loaded list).
    const REQ_PAGE_SIZE = 10;
    const [reqPage, setReqPage] = useState(1);
    const [reqTotal, setReqTotal] = useState(null);
    // Add-Facility Form State (Organizations tab)
    const [newFacOrgId, setNewFacOrgId] = useState("");
    const [newFacName, setNewFacName] = useState("");
    const [newFacAddress, setNewFacAddress] = useState("");
    const [newFacLocId, setNewFacLocId] = useState(0);
    const [savingFacility, setSavingFacility] = useState(false);
    // Organization & Inventory Form State
    const [orgName, setOrgName] = useState("");
    const [orgType, setOrgType] = useState("donation_organization");
    const [orgPhone, setOrgPhone] = useState("");
    const [facName, setFacName] = useState("");
    const [facAddress, setFacAddress] = useState("");
    const [facLocId, setFacLocId] = useState(0);
    const [invFacilityId, setInvFacilityId] = useState("");
    const [invBloodGroup, setInvBloodGroup] = useState("O+");
    const [invComponent, setInvComponent] = useState("whole_blood");
    const [invUnits, setInvUnits] = useState(5);
    const notify = useCallback((kind, text) => {
        setToast({ kind, text });
        window.setTimeout(() => {
            setToast((curr) => (curr?.text === text ? null : curr));
        }, 4500);
    }, []);
    const upazilas = useMemo(() => locations.filter((l) => l.location_level === "upazila"), [locations]);
    const unreadCount = useMemo(() => notifications.filter((n) => !n.is_read).length, [notifications]);
    const fetchDiscovery = useCallback(async (bg = filterBG, locId = filterLocId, liveOnly = onlyLiveGPS, coords = userGPS) => {
        const params = new URLSearchParams();
        if (bg)
            params.set("blood_group", bg);
        if (locId)
            params.set("location_id", locId);
        if (liveOnly)
            params.set("only_live", "true");
        if (coords) {
            params.set("lat", String(coords.lat));
            params.set("lng", String(coords.lng));
        }
        const qs = params.toString() ? `?${params.toString()}` : "";
        const facQs = coords ? `?lat=${coords.lat}&lng=${coords.lng}` : "";
        const [donorRes, facRes] = await Promise.all([
            apiRequest(`/discovery/donors${qs}`, {}, token),
            apiRequest(`/discovery/facilities${facQs}`, {}, token),
        ]);
        setDonors(donorRes.donors || []);
        setFacilities(facRes.facilities || []);
    }, [filterBG, filterLocId, onlyLiveGPS, userGPS, token]);
    const refreshAll = useCallback(async () => {
        try {
            const [meRes, locRes, reqRes, orgRes, notifRes] = await Promise.all([
                apiRequest("/auth/me", {}, token),
                apiRequest("/locations", {}, token),
                apiRequest(`/requests?page=${reqPage}&page_size=${REQ_PAGE_SIZE}`, {}, token),
                apiRequest("/organizations", {}, token),
                apiRequest("/notifications", {}, token),
            ]);
            const locs = locRes.locations || [];
            setLocations(locs);
            const firstUpazila = locs.find((l) => l.location_level === "upazila")?.location_id || locs[0]?.location_id || 0;
            if (meRes.donor_profile) {
                const dp = meRes.donor_profile;
                setMyProfile(dp);
                setDpBloodGroup(dp.blood_group);
                setDpLocationId(dp.location_id);
                setDpAvailability(dp.availability_status);
                setDpLastDonation(dp.last_donation_date || "");
                setDpContactConsent(dp.contact_consent);
                setDpLiveOptIn(dp.live_location_opt_in);
                if (dp.phone)
                    setDpPhone(dp.phone);
            }
            else if (firstUpazila) {
                setDpLocationId((prev) => prev || firstUpazila);
            }
            if (firstUpazila) {
                setReqLocationId((prev) => prev || firstUpazila);
                setFacLocId((prev) => prev || firstUpazila);
            }
            setRequests(reqRes.requests || []);
            setReqTotal(typeof reqRes.total === "number" ? reqRes.total : null);
            setOrganizations(orgRes.organizations || []);
            setNotifications(notifRes.notifications || []);
            // Pick default editable facility for inventory updates
            const allFacs = (orgRes.organizations || []).flatMap((o) => o.facilities || []);
            if (allFacs.length > 0 && !invFacilityId) {
                setInvFacilityId(String(allFacs[0].facility_id));
            }
            await fetchDiscovery();
            if (user.role === "admin") {
                const adm = await apiRequest("/admin/overview", {}, token);
                setAdminUsers(adm.users || []);
                setAdminOrgs(adm.organizations || []);
                try {
                    setAdminStats(await getAdminStats(token));
                    setAdminStatsError(null);
                }
                catch (e) {
                    setAdminStatsError(e instanceof Error ? e.message : "Failed to load admin stats");
                }
            }
        }
        catch (e) {
            notify("err", e instanceof Error ? e.message : "Failed to load workspace data");
        }
        finally {
            setLoading(false);
        }
    }, [token, user.role, fetchDiscovery, notify, invFacilityId, reqPage]);
    useEffect(() => {
        refreshAll();
    }, [refreshAll]);
    // Refetch discovery whenever filters or user GPS change
    useEffect(() => {
        if (!loading) {
            fetchDiscovery(filterBG, filterLocId, onlyLiveGPS, userGPS).catch(() => { });
        }
    }, [filterBG, filterLocId, onlyLiveGPS, userGPS, loading, fetchDiscovery]);
    // Request Browser GPS for Centering Map & Sorting Nearest Donors
    const handleCenterMyGPS = () => {
        if (typeof navigator === "undefined" || !navigator.geolocation) {
            notify("err", "Geolocation is not supported in this browser.");
            return;
        }
        setLocating(true);
        navigator.geolocation.getCurrentPosition((pos) => {
            const coords = {
                lat: Number(pos.coords.latitude.toFixed(6)),
                lng: Number(pos.coords.longitude.toFixed(6)),
            };
            setUserGPS(coords);
            setLocating(false);
            notify("ok", `GPS locked (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}). Nearest donors sorted by distance.`);
        }, (err) => {
            setLocating(false);
            notify("err", `Location permission denied or unavailable (${err.message}).`);
        }, { enableHighAccuracy: true, timeout: 12000 });
    };
    // Donor Confirmation Flow: Ask Real GPS Permission -> Share Live Location to bloodaxis_db
    const handleConfirmDonateAndShareGPS = () => {
        if (typeof navigator === "undefined" || !navigator.geolocation) {
            notify("err", "Browser geolocation is required to share live donor location.");
            return;
        }
        setSharingGPS(true);
        navigator.geolocation.getCurrentPosition(async (pos) => {
            const lat = Number(pos.coords.latitude.toFixed(6));
            const lng = Number(pos.coords.longitude.toFixed(6));
            try {
                const res = await apiRequest("/donors/me/location", {
                    method: "PATCH",
                    body: JSON.stringify({
                        live_location_opt_in: true,
                        latitude: lat,
                        longitude: lng,
                    }),
                }, token);
                setMyProfile(res.donor_profile);
                setDpLiveOptIn(true);
                setDpAvailability("available");
                setUserGPS({ lat, lng });
                await fetchDiscovery(filterBG, filterLocId, onlyLiveGPS, { lat, lng });
                notify("ok", "Confirmed! Your live GPS location is now active for nearby blood requesters.");
            }
            catch (e) {
                notify("err", e instanceof Error ? e.message : "Failed to save live GPS location");
            }
            finally {
                setSharingGPS(false);
            }
        }, (err) => {
            setSharingGPS(false);
            notify("err", `Please allow location permission in your browser to share live donor status (${err.message}).`);
        }, { enableHighAccuracy: true, timeout: 12000 });
    };
    const handlePauseLiveGPS = async () => {
        setSharingGPS(true);
        try {
            const res = await apiRequest("/donors/me/location", {
                method: "PATCH",
                body: JSON.stringify({ live_location_opt_in: false }),
            }, token);
            setMyProfile(res.donor_profile);
            setDpLiveOptIn(false);
            await fetchDiscovery();
            notify("ok", "Live GPS location sharing paused. Your coordinates were cleared from the live map.");
        }
        catch (e) {
            notify("err", e instanceof Error ? e.message : "Failed to pause live location");
        }
        finally {
            setSharingGPS(false);
        }
    };
    const handleSaveDonorProfile = async (e) => {
        e.preventDefault();
        setSavingProfile(true);
        try {
            const res = await apiRequest("/donors/me", {
                method: "PUT",
                body: JSON.stringify({
                    location_id: dpLocationId,
                    blood_group: dpBloodGroup,
                    availability_status: dpAvailability,
                    last_donation_date: dpLastDonation || null,
                    contact_consent: dpContactConsent,
                    live_location_opt_in: dpLiveOptIn,
                    live_latitude: dpLiveOptIn ? (myProfile?.live_latitude ?? userGPS?.lat ?? null) : null,
                    live_longitude: dpLiveOptIn ? (myProfile?.live_longitude ?? userGPS?.lng ?? null) : null,
                    phone: dpPhone || null,
                }),
            }, token);
            setMyProfile(res.donor_profile);
            await fetchDiscovery();
            notify("ok", "Donor profile saved to PostgreSQL (bloodaxis_db).");
        }
        catch (err) {
            notify("err", err instanceof Error ? err.message : "Failed to save donor profile");
        }
        finally {
            setSavingProfile(false);
        }
    };
    const openDirectDonorRequest = (donor) => {
        setReqTargetDonor(donor);
        setReqBloodGroup(donor.blood_group);
        setReqLocationId(donor.location_id);
        setReqUrgency("urgent");
        setReqDetails(`Direct request sent to nearby live donor ${donor.full_name || `#${donor.donor_id}`} (${donor.location_name || "Dhaka"}).`);
        setActiveTab("requests");
    };
    const handleCreateRequest = async (e) => {
        e.preventDefault();
        setSubmittingReq(true);
        try {
            const neededBy = new Date(Date.now() + reqHoursFromNow * 3600 * 1000).toISOString();
            await apiRequest("/requests", {
                method: "POST",
                body: JSON.stringify({
                    location_id: reqLocationId,
                    preferred_facility_id: reqFacilityId ? Number(reqFacilityId) : null,
                    target_donor_id: reqTargetDonor ? reqTargetDonor.donor_id : null,
                    blood_group: reqBloodGroup,
                    component: reqComponent,
                    units_requested: Number(reqUnits),
                    urgency: reqUrgency,
                    needed_by: neededBy,
                    latitude: userGPS?.lat ?? null,
                    longitude: userGPS?.lng ?? null,
                    details: reqDetails.trim() || null,
                }),
            }, token);
            setReqTargetDonor(null);
            setReqDetails("");
            await refreshAll();
            notify("ok", "Blood request published! Matching available donors have been notified.");
        }
        catch (err) {
            notify("err", err instanceof Error ? err.message : "Failed to create blood request");
        }
        finally {
            setSubmittingReq(false);
        }
    };
    const handleUpdateRequestStatus = async (requestId, status) => {
        try {
            await apiRequest(`/requests/${requestId}/status`, {
                method: "PATCH",
                body: JSON.stringify({ request_status: status }),
            }, token);
            await refreshAll();
            notify("ok", `Request #${requestId} marked as ${status}.`);
        }
        catch (err) {
            notify("err", err instanceof Error ? err.message : "Failed to update request");
        }
    };
    const handleSubmitResponse = async (e) => {
        e.preventDefault();
        if (!respondTarget)
            return;
        try {
            await apiRequest(`/requests/${respondTarget.request_id}/responses`, {
                method: "POST",
                body: JSON.stringify({
                    facility_id: respFacilityId ? Number(respFacilityId) : null,
                    units_offered: Number(respUnits),
                    message: respMessage.trim() || null,
                }),
            }, token);
            setRespondTarget(null);
            await refreshAll();
            notify("ok", "Donation response recorded and requester notified.");
        }
        catch (err) {
            notify("err", err instanceof Error ? err.message : "Failed to submit response");
        }
    };
    const handleResponseDecision = async (responseId, status) => {
        try {
            await apiRequest(`/responses/${responseId}/status`, {
                method: "PATCH",
                body: JSON.stringify({ response_status: status }),
            }, token);
            await refreshAll();
            notify("ok", `Response marked as ${status}.`);
        }
        catch (err) {
            notify("err", err instanceof Error ? err.message : "Failed to update response");
        }
    };
    const handleCreateOrganization = async (e) => {
        e.preventDefault();
        try {
            await apiRequest("/organizations", {
                method: "POST",
                body: JSON.stringify({
                    organization_name: orgName,
                    organization_type: orgType,
                    contact_phone: orgPhone,
                    facility_name: facName,
                    address: facAddress,
                    location_id: facLocId,
                    latitude: userGPS?.lat ?? null,
                    longitude: userGPS?.lng ?? null,
                }),
            }, token);
            setOrgName("");
            setOrgPhone("");
            setFacName("");
            setFacAddress("");
            await refreshAll();
            notify("ok", "Organization submitted for System Admin verification.");
        }
        catch (err) {
            notify("err", err instanceof Error ? err.message : "Failed to create organization");
        }
    };
    const handleUpdateInventory = async (e) => {
        e.preventDefault();
        if (!invFacilityId)
            return;
        try {
            await apiRequest(`/facilities/${invFacilityId}/inventory`, {
                method: "PUT",
                body: JSON.stringify({
                    blood_group: invBloodGroup,
                    component: invComponent,
                    available_units: Number(invUnits),
                }),
            }, token);
            await refreshAll();
            notify("ok", `Updated ${invBloodGroup} (${componentLabel(invComponent)}) inventory to ${invUnits} units.`);
        }
        catch (err) {
            notify("err", err instanceof Error ? err.message : "Failed to update inventory");
        }
    };
    const handleMarkAllRead = async () => {
        await apiRequest("/notifications/read-all", { method: "POST" }, token);
        setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    };
    const handleAdminVerifyOrg = async (orgId, status) => {
        try {
            await apiRequest(`/admin/organizations/${orgId}/verify`, {
                method: "PATCH",
                body: JSON.stringify({ verification_status: status }),
            }, token);
            await refreshAll();
            notify("ok", `Organization #${orgId} marked ${status}.`);
        }
        catch (err) {
            notify("err", err instanceof Error ? err.message : "Admin action failed");
        }
    };
    const handleAdminUserStatus = async (uid, accountStatus) => {
        try {
            await apiRequest(`/admin/users/${uid}/status`, {
                method: "PATCH",
                body: JSON.stringify({ account_status: accountStatus }),
            }, token);
            await refreshAll();
            notify("ok", `User #${uid} status updated to ${accountStatus}.`);
        }
        catch (err) {
            notify("err", err instanceof Error ? err.message : "Failed to update user status");
        }
    };
    // Donor matching: toggle the panel for a request; fetch once, then reuse.
    // The backend only allows the requester, organization staff and admins,
    // so a 401/403 is shown inline instead of crashing the page.
    const loadMatches = useCallback(async (requestId) => {
        if (matchesOpenId === requestId) {
            setMatchesOpenId(null);
            return;
        }
        setMatchesOpenId(requestId);
        if (matchesByRequest[requestId])
            return;
        setMatchesLoadingId(requestId);
        setMatchesError((prev) => ({ ...prev, [requestId]: "" }));
        try {
            const res = await getRequestMatches(requestId, token);
            setMatchesByRequest((prev) => ({ ...prev, [requestId]: res }));
        }
        catch (e) {
            setMatchesError((prev) => ({
                ...prev,
                [requestId]: e instanceof Error ? e.message : "Failed to load matching donors",
            }));
        }
        finally {
            setMatchesLoadingId(null);
        }
    }, [token, matchesOpenId, matchesByRequest]);
    // Donor history: member-only endpoint, so only members ever call it.
    const loadDonorHistory = useCallback(async () => {
        if (user.role !== "member")
            return;
        setHistoryLoading(true);
        setHistoryError(null);
        try {
            setDonorHistory(await getDonorHistory(token));
        }
        catch (e) {
            setHistoryError(e instanceof Error ? e.message : "Failed to load donation history");
        }
        finally {
            setHistoryLoading(false);
        }
    }, [token, user.role]);
    // Audit log: admin-only, paginated (20 per page), newest first.
    const loadAuditLogs = useCallback(async (page, action, entityType) => {
        setAuditLoading(true);
        setAuditError(null);
        try {
            const res = await getAuditLogs(page, AUDIT_PAGE_SIZE, action.trim() || undefined, entityType.trim() || undefined, token);
            setAuditLogs(res.audit_logs || []);
            setAuditTotal(typeof res.total === "number" ? res.total : 0);
        }
        catch (e) {
            setAuditError(e instanceof Error ? e.message : "Failed to load audit log");
        }
        finally {
            setAuditLoading(false);
        }
    }, [token]);
    // Notification preferences for the signed-in user.
    const loadNotifPrefs = useCallback(async () => {
        setPrefsLoading(true);
        try {
            const res = await getNotificationPreferences(token);
            setNotifPrefs(res.preferences);
        }
        catch (e) {
            notify("err", e instanceof Error ? e.message : "Failed to load notification preferences");
        }
        finally {
            setPrefsLoading(false);
        }
    }, [token, notify]);
    const handleSaveNotifPrefs = async () => {
        if (!notifPrefs)
            return;
        setPrefsSaving(true);
        setPrefsSaved(false);
        try {
            const res = await updateNotificationPreferences({ email_opt_in: notifPrefs.email_opt_in, in_app: notifPrefs.in_app }, token);
            setNotifPrefs(res.preferences);
            setPrefsSaved(true);
            notify("ok", "Notification preferences saved.");
        }
        catch (e) {
            notify("err", e instanceof Error ? e.message : "Failed to save notification preferences");
        }
        finally {
            setPrefsSaving(false);
        }
    };
    // History + notification preferences load once when the workspace opens.
    useEffect(() => {
        loadDonorHistory();
        loadNotifPrefs();
    }, [loadDonorHistory, loadNotifPrefs]);
    // Audit log loads when the admin tab is opened and whenever its page changes.
    useEffect(() => {
        if (user.role === "admin" && activeTab === "admin") {
            loadAuditLogs(auditPage, auditActionFilter, auditEntityFilter);
        }
        // Filters are applied explicitly via the Apply button, not on keystroke.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeTab, auditPage, user.role, loadAuditLogs]);
    const auditTotalPages = Math.max(1, Math.ceil(auditTotal / AUDIT_PAGE_SIZE));
    const myOwnedFacilities = useMemo(() => organizations
        .filter((o) => o.owner_user_id === user.user_id || user.role === "admin" || user.role === "organization_staff")
        .flatMap((o) => (o.facilities || []).map((f) => ({ ...f, orgName: o.organization_name }))), [organizations, user.user_id, user.role]);
    const myOrgs = useMemo(() => organizations.filter((o) => o.owner_user_id === user.user_id), [organizations, user.user_id]);
    // Default the add-facility form once organizations / locations have loaded.
    useEffect(() => {
        if (!newFacOrgId && myOrgs.length > 0)
            setNewFacOrgId(String(myOrgs[0].organization_id));
        if (!newFacLocId && upazilas.length > 0)
            setNewFacLocId(upazilas[0].location_id);
    }, [myOrgs, upazilas, newFacOrgId, newFacLocId]);
    // Requests visible on the current page. When the API returns a total it is
    // server-paginated already; otherwise slice the loaded list client-side so
    // Prev/Next still work against the v2 API.
    const visibleRequests = useMemo(() => reqTotal != null
        ? requests
        : requests.slice((reqPage - 1) * REQ_PAGE_SIZE, reqPage * REQ_PAGE_SIZE), [requests, reqPage, reqTotal]);
    const reqTotalPages = Math.max(1, Math.ceil((reqTotal ?? requests.length) / REQ_PAGE_SIZE));
    const reqHasNext = reqPage < reqTotalPages;
    const handleCreateFacility = async (e) => {
        e.preventDefault();
        if (!newFacOrgId || !newFacName.trim() || !newFacAddress.trim() || !newFacLocId) {
            notify("err", "Choose an organization and fill in the facility name, address and area.");
            return;
        }
        setSavingFacility(true);
        try {
            await createFacility(Number(newFacOrgId), {
                facility_name: newFacName.trim(),
                address: newFacAddress.trim(),
                location_id: newFacLocId,
            }, token);
            setNewFacName("");
            setNewFacAddress("");
            await refreshAll();
            notify("ok", "Facility added to your organization.");
        }
        catch (err) {
            notify("err", err instanceof Error ? err.message : "Failed to add facility");
        }
        finally {
            setSavingFacility(false);
        }
    };
    return (_jsxs("div", { style: { minHeight: "100vh", background: "radial-gradient(ellipse 90% 42% at 50% 0%, rgba(229, 8, 16, 0.20) 0%, rgba(21, 4, 4, 0) 60%), radial-gradient(ellipse 60% 30% at 88% 18%, rgba(13, 122, 95, 0.14) 0%, rgba(21, 4, 4, 0) 62%), #150404" }, children: [_jsx("header", { style: {
                    position: "sticky",
                    top: 0,
                    zIndex: 60,
                    background: "rgba(26,6,6,0.88)",
                    backdropFilter: "blur(20px)",
                    borderBottom: "1px solid rgba(255,122,122,0.16)",
                    padding: "12px 32px",
                }, children: _jsxs("div", { style: {
                        maxWidth: 1280,
                        margin: "0 auto",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 12,
                    }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 14 }, children: [_jsx("img", { src: "/brand/logo-emblem.png", alt: "BLOODAXIS", style: { height: 40, width: "auto", display: "block" } }), _jsxs("div", { style: { display: "flex", flexDirection: "column" }, children: [_jsx("span", { style: { fontSize: 13.5, fontWeight: 700 }, children: user.full_name }), _jsxs("span", { style: { fontSize: 11.5, color: "var(--muted)" }, children: [t("dashRole") + ": ", _jsx("strong", { children: user.role.replace("_", " ") }), myProfile ? `, ${myProfile.blood_group}` : ""] })] })] }), _jsxs("div", { style: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }, children: [myProfile?.is_live_gps ? (_jsx("button", { type: "button", className: "glass-btn-emerald", style: { height: 38, padding: "0 16px", fontSize: 12.5 }, onClick: handlePauseLiveGPS, disabled: sharingGPS, children: _jsxs("span", { children: [_jsx("span", { className: "live-dot-emerald", style: { background: "#86efac" } }), "Live Donor GPS: ON"] }) })) : (_jsx("button", { type: "button", className: "glass-btn-red", style: { height: 38, padding: "0 16px", fontSize: 12.5 }, onClick: handleConfirmDonateAndShareGPS, disabled: sharingGPS, children: _jsx("span", { children: sharingGPS ? "Acquiring GPS..." : "Confirm to Donate & Share Live GPS" }) })), _jsx("button", { type: "button", className: "glass-pill", onClick: () => setNotifOpen((v) => !v), children: _jsxs("span", { children: [t("dashNotifications"), unreadCount > 0 && (_jsx("strong", { style: {
                                                    background: "var(--logo-red-bright)",
                                                    color: "#fff",
                                                    borderRadius: 999,
                                                    padding: "1px 7px",
                                                    fontSize: 11,
                                                }, children: unreadCount }))] }) }), _jsx("button", { type: "button", className: "glass-pill", style: { height: 38, padding: "0 16px", fontSize: 12.5 }, onClick: toggleLang, children: _jsx("span", { children: t("langToggle") }) }), _jsx("button", { type: "button", className: "glass-btn-white", style: { height: 38, padding: "0 16px", fontSize: 12.5 }, onClick: onSignOut, children: _jsx("span", { children: t("dashSignOut") }) })] })] }) }), _jsxs("main", { style: { maxWidth: 1280, margin: "0 auto", padding: "24px 32px 80px" }, children: [toast && (_jsxs("div", { className: "glass-card", style: {
                            marginBottom: 18,
                            padding: "12px 18px",
                            borderColor: toast.kind === "ok" ? "rgba(6,78,59,0.35)" : "rgba(229,8,16,0.45)",
                            color: toast.kind === "ok" ? "var(--logo-emerald)" : "var(--logo-red-core)",
                            fontWeight: 600,
                            fontSize: 13.5,
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                        }, children: [_jsx("span", { children: toast.text }), _jsx("button", { type: "button", "aria-label": "Dismiss notification", onClick: () => setToast(null), style: { background: "none", border: "none", cursor: "pointer", fontWeight: 700, color: "inherit" }, children: _jsx("span", { "aria-hidden": "true", children: "\u2715" }) })] })), _jsxs("nav", { style: { display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 24 }, children: [_jsx("button", { type: "button", className: `glass-pill ${activeTab === "map" ? "glass-pill-active" : ""}`, onClick: () => setActiveTab("map"), children: _jsx("span", { children: t("dashTabMap") }) }), _jsx("button", { type: "button", className: `glass-pill ${activeTab === "donor" ? "glass-pill-active" : ""}`, onClick: () => setActiveTab("donor"), children: _jsx("span", { children: t("dashTabDonor") }) }), _jsx("button", { type: "button", className: `glass-pill ${activeTab === "requests" ? "glass-pill-active" : ""}`, onClick: () => setActiveTab("requests"), children: _jsxs("span", { children: [t("dashTabRequests"), " (", requests.filter((r) => r.request_status === "open").length, " ", t("dashTabRequestsOpen"), ")"] }) }), _jsx("button", { type: "button", className: `glass-pill ${activeTab === "organizations" ? "glass-pill-active" : ""}`, onClick: () => setActiveTab("organizations"), children: _jsx("span", { children: t("dashTabOrgs") }) }), user.role === "admin" && (_jsx("button", { type: "button", className: `glass-pill ${activeTab === "admin" ? "glass-pill-active" : ""}`, onClick: () => setActiveTab("admin"), children: _jsx("span", { children: t("dashTabAdmin") }) }))] }), activeTab === "map" && (_jsxs("section", { style: { display: "flex", flexDirection: "column", gap: 22 }, children: [_jsxs("div", { className: "glass-card", style: {
                                    padding: 18,
                                    display: "grid",
                                    gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
                                    gap: 12,
                                    alignItems: "end",
                                }, children: [_jsxs("div", { children: [_jsx("label", { style: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 6, color: "var(--muted)" }, children: "Required Blood Group" }), _jsxs("select", { className: "glass-input", value: filterBG, onChange: (e) => setFilterBG(e.target.value), children: [_jsx("option", { value: "", children: "All Blood Groups" }), BLOOD_GROUPS.map((bg) => (_jsx("option", { value: bg, children: bg }, bg)))] })] }), _jsxs("div", { children: [_jsx("label", { style: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 6, color: "var(--muted)" }, children: "Area / Upazila" }), _jsxs("select", { className: "glass-input", value: filterLocId, onChange: (e) => setFilterLocId(e.target.value), children: [_jsx("option", { value: "", children: "All Bangladesh Areas" }), upazilas.map((loc) => (_jsx("option", { value: loc.location_id, children: loc.location_name }, loc.location_id)))] })] }), _jsxs("label", { style: {
                                            display: "flex",
                                            alignItems: "center",
                                            gap: 10,
                                            height: 44,
                                            padding: "0 14px",
                                            borderRadius: 14,
                                            border: "1.5px solid rgba(255,255,255,0.22)",
                                            background: "rgba(30,8,8,0.85)",
                                            fontSize: 13,
                                            fontWeight: 600,
                                            cursor: "pointer",
                                        }, children: [_jsx("input", { type: "checkbox", checked: onlyLiveGPS, onChange: (e) => setOnlyLiveGPS(e.target.checked) }), _jsx("span", { children: "Live GPS Donors Only" })] }), _jsx("button", { type: "button", className: "glass-btn-red", style: { height: 44 }, onClick: () => setActiveTab("requests"), children: _jsx("span", { children: "+ Post Emergency Request" }) })] }), _jsx("div", { id: "main-live-map", children: _jsx(LiveBloodMap, { donors: donors, facilities: facilities, requests: requests, userLocation: userGPS, onSelectDonorForRequest: openDirectDonorRequest, onCenterMyLocation: handleCenterMyGPS, locating: locating }) }), _jsx("div", { className: "glass-card", style: { padding: 18 }, children: _jsx(MiniMap, { donors: donors, facilities: facilities, requests: requests, center: userGPS ?? undefined, height: 260, title: "Nearby at a glance, compact live map", onFullMap: () => document.getElementById("main-live-map")?.scrollIntoView({ behavior: "smooth" }) }) }), _jsxs("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(330px, 1fr))", gap: 20 }, children: [_jsxs("div", { className: "glass-card", style: { padding: 22 }, children: [_jsxs("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }, children: [_jsxs("h3", { style: { margin: 0, fontSize: 18 }, children: ["Available Donors (", donors.length, ")"] }), _jsx("span", { style: { fontSize: 12, color: "var(--muted)" }, children: userGPS ? "Sorted by real km distance" : "Click 'Use My Live GPS' to sort nearest" })] }), donors.length === 0 ? (_jsx("p", { style: { color: "var(--muted)", fontSize: 13.5 }, children: "No available donors match this filter yet." })) : (_jsx("div", { style: { display: "flex", flexDirection: "column", gap: 12 }, children: donors.map((d) => (_jsxs("div", { style: {
                                                        padding: 14,
                                                        borderRadius: 16,
                                                        border: "1px solid rgba(144,0,1,0.12)",
                                                        background: "rgba(30,8,8,0.85)",
                                                        display: "flex",
                                                        justifyContent: "space-between",
                                                        alignItems: "center",
                                                        gap: 12,
                                                        flexWrap: "wrap",
                                                    }, children: [_jsxs("div", { children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }, children: [_jsx("span", { className: "badge-crimson", children: d.blood_group }), _jsx("strong", { style: { fontSize: 14.5 }, children: d.full_name }), d.is_live_gps && (_jsxs("span", { className: "badge-emerald", style: { fontSize: 11 }, children: [_jsx("span", { className: "live-dot-emerald" }), " Live GPS"] }))] }), _jsxs("div", { style: { fontSize: 12.5, color: "var(--muted)", marginTop: 5 }, children: [d.location_name || "Dhaka", d.distance_km != null ? `, ${d.distance_km} km away` : "", d.phone ? `, ${d.phone}` : ", Phone protected by consent"] })] }), d.donor_id !== user.user_id ? (_jsx("button", { type: "button", className: "glass-btn-red", style: { height: 36, padding: "0 16px", fontSize: 12.5 }, onClick: () => openDirectDonorRequest(d), children: _jsx("span", { children: "Request Blood \u2192" }) })) : (_jsx("span", { className: "badge-emerald", children: "You (Active)" }))] }, d.donor_id))) }))] }), _jsxs("div", { className: "glass-card", style: { padding: 22 }, children: [_jsxs("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }, children: [_jsxs("h3", { style: { margin: 0, fontSize: 18 }, children: ["Verified Blood Banks (", facilities.length, ")"] }), _jsx("span", { className: "badge-emerald", children: "Stock With Timestamps" })] }), _jsx("div", { style: { display: "flex", flexDirection: "column", gap: 12 }, children: facilities.map((f) => (_jsxs("div", { style: {
                                                        padding: 14,
                                                        borderRadius: 16,
                                                        border: "1px solid rgba(6,78,59,0.16)",
                                                        background: "rgba(26,6,6,0.88)",
                                                    }, children: [_jsxs("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }, children: [_jsxs("div", { children: [_jsx("strong", { style: { fontSize: 14.5, color: "var(--logo-emerald)" }, children: f.facility_name }), _jsxs("div", { style: { fontSize: 12.5, color: "var(--muted)", marginTop: 3 }, children: [f.address, " ", f.distance_km != null ? `, ${f.distance_km} km` : ""] })] }), f.latitude != null && f.longitude != null && (_jsx("a", { href: `https://www.google.com/maps/dir/?api=1&destination=${f.latitude},${f.longitude}`, target: "_blank", rel: "noreferrer", className: "glass-pill", style: { height: 30, padding: "0 11px", fontSize: 11.5, textDecoration: "none" }, children: _jsx("span", { children: "Maps \u2197" }) }))] }), f.inventory && f.inventory.length > 0 && (_jsx("div", { style: { display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }, children: f.inventory.map((inv) => (_jsxs("span", { className: "badge-crimson", style: { fontSize: 11 }, children: [inv.blood_group, ": ", inv.available_units, "u (", componentLabel(inv.component), ")"] }, inv.inventory_id))) })), f.inventory && f.inventory.length > 0 && (_jsxs("div", { style: { fontSize: 11, color: "var(--muted)", marginTop: 6 }, children: ["Last reported: ", formatTimestamp(f.inventory[0].updated_at)] }))] }, f.facility_id))) })] })] })] })), activeTab === "donor" && (_jsxs("section", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 22 }, children: [_jsx("div", { className: "glass-card", style: { padding: 18, gridColumn: "1 / -1" }, children: _jsx(MiniMap, { donors: donors, facilities: facilities, requests: requests, center: userGPS ?? undefined, height: 240, title: t("dashMiniMyLocation"), onFullMap: () => { setActiveTab("map"); window.scrollTo({ top: 0, behavior: "smooth" }); } }) }), user.role === "member" && (_jsxs("div", { className: "glass-card", style: { padding: 26, gridColumn: "1 / -1" }, children: [_jsxs("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }, children: [_jsx("h2", { style: { margin: 0, fontSize: 21 }, children: "My Donation History" }), _jsx("button", { type: "button", className: "glass-pill", style: { height: 32, padding: "0 14px", fontSize: 12 }, onClick: loadDonorHistory, disabled: historyLoading, children: _jsx("span", { children: historyLoading ? "Loading…" : "Refresh" }) })] }), historyLoading && !donorHistory ? (_jsx("p", { style: { color: "var(--muted)", fontSize: 13.5, marginTop: 14 }, children: "Loading your donation history\u2026" })) : historyError ? (_jsxs("p", { style: { color: "var(--logo-red-core)", fontSize: 13.5, marginTop: 14, fontWeight: 600 }, children: ["Could not load donation history: ", historyError] })) : donorHistory ? (_jsxs(_Fragment, { children: [_jsxs("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12, marginTop: 16 }, children: [_jsxs("div", { children: [_jsx("div", { style: { fontSize: 24, fontWeight: 800, color: "var(--logo-emerald)" }, children: donorHistory.completed_donations }), _jsx("div", { style: { fontSize: 12, color: "var(--muted)" }, children: "Completed Donations" })] }), _jsxs("div", { children: [_jsx("div", { style: { fontSize: 24, fontWeight: 800 }, children: donorHistory.total_responses }), _jsx("div", { style: { fontSize: 12, color: "var(--muted)" }, children: "Responses Sent" })] }), _jsxs("div", { children: [_jsx("div", { style: { fontSize: 16, fontWeight: 800, paddingTop: 6 }, children: donorHistory.last_donation_date
                                                                    ? new Date(donorHistory.last_donation_date).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
                                                                    : "Not set" }), _jsx("div", { style: { fontSize: 12, color: "var(--muted)" }, children: "Last Donation Date" })] }), _jsxs("div", { children: [_jsx("div", { style: { fontSize: 16, fontWeight: 800, paddingTop: 6, color: "var(--logo-emerald)" }, children: donorHistory.next_suggested_donation_window ?? "Not set" }), _jsx("div", { style: { fontSize: 12, color: "var(--muted)" }, children: "Next Suggested Donation Window" })] })] }), _jsx("p", { style: { fontSize: 12.5, color: "var(--muted)", lineHeight: 1.6, marginTop: 12 }, children: donorHistory.suggestion_note }), donorHistory.history.length === 0 ? (_jsx("p", { style: { color: "var(--muted)", fontSize: 13.5, marginTop: 10 }, children: "No donation history yet. Once you respond to a blood request, your responses and donations will appear here." })) : (_jsx("div", { style: { display: "flex", flexDirection: "column", gap: 10, marginTop: 14 }, children: donorHistory.history.map((entry) => (_jsxs("div", { style: {
                                                        padding: 14,
                                                        borderRadius: 16,
                                                        border: "1px solid rgba(144,0,1,0.12)",
                                                        background: "rgba(30,8,8,0.85)",
                                                        display: "flex",
                                                        justifyContent: "space-between",
                                                        alignItems: "center",
                                                        gap: 12,
                                                        flexWrap: "wrap",
                                                    }, children: [_jsxs("div", { children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }, children: [_jsx("span", { className: "badge-crimson", children: entry.blood_group }), _jsxs("strong", { style: { fontSize: 14.5 }, children: ["Request #", entry.request_id] }), _jsx("span", { className: entry.response_status === "accepted" ? "badge-emerald" : "badge-neutral", children: entry.response_status }), _jsx("span", { className: "badge-neutral", children: entry.request_status.replace("_", " ") })] }), _jsxs("div", { style: { fontSize: 12.5, color: "var(--muted)", marginTop: 5 }, children: [entry.units_offered, "u ", componentLabel(entry.component), ", Needed by ", formatTimestamp(entry.needed_by)] })] }), _jsxs("span", { style: { fontSize: 12.5, color: "var(--muted)" }, children: ["Responded ", formatTimestamp(entry.responded_at)] })] }, entry.response_id))) }))] })) : null] })), _jsxs("div", { className: "glass-card", style: { padding: 26, gridColumn: "1 / -1" }, children: [_jsx("h2", { style: { margin: "0 0 6px", fontSize: 21 }, children: t("dashNotifications") }), _jsx("p", { style: { margin: "0 0 16px", fontSize: 13.5, color: "var(--muted)", lineHeight: 1.6 }, children: "Choose how BLOODAXIS contacts you about blood requests and responses." }), prefsLoading && !notifPrefs ? (_jsx("p", { style: { color: "var(--muted)", fontSize: 13.5 }, children: "Loading notification preferences\u2026" })) : notifPrefs ? (_jsxs(_Fragment, { children: [_jsxs("div", { style: { display: "flex", flexDirection: "column", gap: 12 }, children: [_jsxs("label", { style: { display: "flex", alignItems: "center", gap: 10, fontSize: 14, fontWeight: 600, cursor: "pointer" }, children: [_jsx("input", { type: "checkbox", checked: notifPrefs.email_opt_in, onChange: (e) => {
                                                                    setNotifPrefs({ ...notifPrefs, email_opt_in: e.target.checked });
                                                                    setPrefsSaved(false);
                                                                } }), _jsx("span", { children: "Email notifications" })] }), _jsxs("label", { style: { display: "flex", alignItems: "center", gap: 10, fontSize: 14, fontWeight: 600, cursor: "pointer" }, children: [_jsx("input", { type: "checkbox", checked: notifPrefs.in_app, onChange: (e) => {
                                                                    setNotifPrefs({ ...notifPrefs, in_app: e.target.checked });
                                                                    setPrefsSaved(false);
                                                                } }), _jsx("span", { children: t("dashNotifTitle") })] })] }), _jsxs("div", { style: { display: "flex", alignItems: "center", gap: 12, marginTop: 16, flexWrap: "wrap" }, children: [_jsx("button", { type: "button", className: "glass-btn-red", style: { height: 38, padding: "0 18px", fontSize: 13 }, onClick: handleSaveNotifPrefs, disabled: prefsSaving, children: _jsx("span", { children: prefsSaving ? "Saving…" : "Save Notification Preferences" }) }), prefsSaved && (_jsx("span", { style: { fontSize: 13, fontWeight: 700, color: "var(--logo-emerald)" }, children: "Saved \u2713" }))] })] })) : null] }), _jsxs("div", { className: "glass-card", style: { padding: 26, display: "flex", flexDirection: "column", gap: 16 }, children: [_jsxs("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center" }, children: [_jsx("h2", { style: { margin: 0, fontSize: 21 }, children: "Confirm to Donate & Live Location" }), myProfile?.is_live_gps ? (_jsxs("span", { className: "badge-emerald", children: [_jsx("span", { className: "live-dot-emerald" }), " Sharing Live"] })) : (_jsx("span", { className: "badge-neutral", children: "Not Sharing GPS" }))] }), _jsx("p", { style: { margin: 0, fontSize: 14, color: "var(--muted)", lineHeight: 1.65 }, children: "When you confirm you are ready to donate blood, BLOODAXIS requests your browser's real GPS permission so nearby users who urgently need your blood group can see you on the live map and send a coordination request. You can pause location sharing in one click anytime." }), myProfile?.is_live_gps && myProfile.live_latitude != null && myProfile.live_longitude != null && (_jsxs("div", { style: {
                                            padding: 14,
                                            borderRadius: 16,
                                            background: "rgba(6, 78, 59, 0.06)",
                                            border: "1px solid rgba(6, 78, 59, 0.22)",
                                            fontSize: 13,
                                        }, children: [_jsxs("div", { children: [_jsx("strong", { children: "Active Coordinates:" }), " ", myProfile.live_latitude.toFixed(5), ", ", myProfile.live_longitude.toFixed(5)] }), _jsxs("div", { style: { color: "var(--muted)", marginTop: 4 }, children: ["Updated: ", formatTimestamp(myProfile.live_location_updated_at)] })] })), _jsxs("div", { style: { display: "flex", gap: 10, flexWrap: "wrap" }, children: [_jsx("button", { type: "button", className: "glass-btn-red", onClick: handleConfirmDonateAndShareGPS, disabled: sharingGPS, children: _jsx("span", { children: sharingGPS
                                                        ? "Requesting GPS Permission..."
                                                        : myProfile?.is_live_gps
                                                            ? "Refresh My Live GPS Location"
                                                            : "Confirm to Donate & Enable Live GPS →" }) }), myProfile?.is_live_gps && (_jsx("button", { type: "button", className: "glass-btn-white", onClick: handlePauseLiveGPS, disabled: sharingGPS, children: _jsx("span", { children: "Pause Location Sharing" }) }))] }), _jsxs("div", { style: {
                                            marginTop: 8,
                                            padding: 18,
                                            borderRadius: 18,
                                            border: "1px solid rgba(144,0,1,0.12)",
                                            background: "rgba(30,8,8,0.82)",
                                        }, children: [_jsx("div", { style: { fontSize: 12, fontWeight: 700, textTransform: "uppercase", color: "var(--muted)", marginBottom: 8 }, children: "Donor Profile Reliability & Record" }), _jsxs("div", { style: { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }, children: [_jsxs("div", { children: [_jsx("div", { style: { fontSize: 24, fontWeight: 800 }, className: "gradient-red", children: myProfile ? myProfile.reliability_score.toFixed(2) : "5.00" }), _jsx("div", { style: { fontSize: 12, color: "var(--muted)" }, children: "Reliability / 5.0" })] }), _jsxs("div", { children: [_jsx("div", { style: { fontSize: 24, fontWeight: 800, color: "var(--logo-emerald)" }, children: myProfile?.completed_donations ?? 0 }), _jsx("div", { style: { fontSize: 12, color: "var(--muted)" }, children: "Donations Logged" })] }), _jsxs("div", { children: [_jsx("div", { style: { fontSize: 16, fontWeight: 800, color: "var(--logo-emerald)", paddingTop: 6 }, children: myProfile?.profile_verified ? "Verified" : "Pending" }), _jsx("div", { style: { fontSize: 12, color: "var(--muted)" }, children: "Profile Status" })] })] })] })] }), _jsxs("form", { className: "glass-card", onSubmit: handleSaveDonorProfile, style: { padding: 26, display: "flex", flexDirection: "column", gap: 14 }, children: [_jsx("h2", { style: { margin: 0, fontSize: 21 }, children: "Manage Donor Profile & Consent" }), _jsxs("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }, children: [_jsxs("div", { children: [_jsx("label", { style: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 6 }, children: "Blood Group" }), _jsx("select", { className: "glass-input", value: dpBloodGroup, onChange: (e) => setDpBloodGroup(e.target.value), children: BLOOD_GROUPS.map((bg) => (_jsx("option", { value: bg, children: bg }, bg))) })] }), _jsxs("div", { children: [_jsx("label", { style: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 6 }, children: "Availability" }), _jsxs("select", { className: "glass-input", value: dpAvailability, onChange: (e) => setDpAvailability(e.target.value), children: [_jsx("option", { value: "available", children: "Available to Donate" }), _jsx("option", { value: "unavailable", children: "Temporarily Unavailable" })] })] })] }), _jsxs("div", { children: [_jsx("label", { style: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 6 }, children: "Primary Area (Upazila / Thana)" }), _jsx("select", { className: "glass-input", value: dpLocationId, onChange: (e) => setDpLocationId(Number(e.target.value)), children: upazilas.map((loc) => (_jsx("option", { value: loc.location_id, children: loc.location_name }, loc.location_id))) })] }), _jsxs("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }, children: [_jsxs("div", { children: [_jsx("label", { style: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 6 }, children: "Phone Number (Protected)" }), _jsx("input", { className: "glass-input", placeholder: "+8801XXXXXXXXX", value: dpPhone, onChange: (e) => setDpPhone(e.target.value) })] }), _jsxs("div", { children: [_jsx("label", { style: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 6 }, children: "Last Donation Date (Optional)" }), _jsx("input", { type: "date", className: "glass-input", value: dpLastDonation, onChange: (e) => setDpLastDonation(e.target.value) })] })] }), _jsxs("label", { style: { display: "flex", alignItems: "flex-start", gap: 10, fontSize: 13, color: "var(--muted)", cursor: "pointer" }, children: [_jsx("input", { type: "checkbox", checked: dpContactConsent, onChange: (e) => setDpContactConsent(e.target.checked), style: { marginTop: 3 } }), _jsxs("span", { children: [_jsx("strong", { children: "Contact Consent (PDPA 2026):" }), " Allow verified signed in requesters to see my phone number when searching available donors. Leave unchecked to keep phone hidden until you accept a request."] })] }), _jsx("button", { type: "submit", className: "glass-btn-red", disabled: savingProfile, children: _jsx("span", { children: savingProfile ? "Saving Profile..." : "Save Donor Profile" }) })] })] })), activeTab === "requests" && (_jsxs("section", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 22, alignItems: "start" }, children: [_jsxs("form", { className: "glass-card", onSubmit: handleCreateRequest, style: { padding: 24, display: "flex", flexDirection: "column", gap: 13 }, children: [_jsx("h2", { style: { margin: 0, fontSize: 20 }, children: "Create Blood Request" }), reqTargetDonor && (_jsxs("div", { style: {
                                            padding: 12,
                                            borderRadius: 14,
                                            background: "rgba(229, 8, 16, 0.08)",
                                            border: "1px solid rgba(189, 2, 3, 0.25)",
                                            display: "flex",
                                            justifyContent: "space-between",
                                            alignItems: "center",
                                            fontSize: 13,
                                        }, children: [_jsxs("span", { children: ["Direct request to nearby live donor: ", _jsx("strong", { children: reqTargetDonor.full_name }), " (", reqTargetDonor.blood_group, ")"] }), _jsx("button", { type: "button", "aria-label": "Remove direct donor target", onClick: () => setReqTargetDonor(null), style: { background: "none", border: "none", cursor: "pointer", fontWeight: 700, color: "var(--logo-red-core)" }, children: _jsx("span", { "aria-hidden": "true", children: "\u2715" }) })] })), _jsxs("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }, children: [_jsxs("div", { children: [_jsx("label", { style: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 5 }, children: "Blood Group" }), _jsx("select", { className: "glass-input", value: reqBloodGroup, onChange: (e) => setReqBloodGroup(e.target.value), children: BLOOD_GROUPS.map((bg) => _jsx("option", { value: bg, children: bg }, bg)) })] }), _jsxs("div", { children: [_jsx("label", { style: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 5 }, children: "Component" }), _jsx("select", { className: "glass-input", value: reqComponent, onChange: (e) => setReqComponent(e.target.value), children: COMPONENTS.map((c) => _jsx("option", { value: c.value, children: c.label }, c.value)) })] })] }), _jsxs("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }, children: [_jsxs("div", { children: [_jsx("label", { style: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 5 }, children: "Units" }), _jsx("input", { type: "number", min: 1, max: 10, className: "glass-input", value: reqUnits, onChange: (e) => setReqUnits(Number(e.target.value)) })] }), _jsxs("div", { children: [_jsx("label", { style: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 5 }, children: "Urgency" }), _jsxs("select", { className: "glass-input", value: reqUrgency, onChange: (e) => setReqUrgency(e.target.value), children: [_jsx("option", { value: "urgent", children: "Urgent" }), _jsx("option", { value: "routine", children: "Routine" })] })] }), _jsxs("div", { children: [_jsx("label", { style: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 5 }, children: "Needed In (hrs)" }), _jsx("input", { type: "number", min: 1, max: 72, className: "glass-input", value: reqHoursFromNow, onChange: (e) => setReqHoursFromNow(Number(e.target.value)) })] })] }), _jsxs("div", { children: [_jsx("label", { style: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 5 }, children: "Hospital / Area Location" }), _jsx("select", { className: "glass-input", value: reqLocationId, onChange: (e) => setReqLocationId(Number(e.target.value)), children: upazilas.map((l) => _jsx("option", { value: l.location_id, children: l.location_name }, l.location_id)) })] }), _jsxs("div", { children: [_jsx("label", { style: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 5 }, children: "Preferred Verified Blood Bank (Optional)" }), _jsxs("select", { className: "glass-input", value: reqFacilityId, onChange: (e) => setReqFacilityId(e.target.value), children: [_jsx("option", { value: "", children: "Any Nearby Hospital / Donor" }), facilities.map((f) => _jsx("option", { value: f.facility_id, children: f.facility_name }, f.facility_id))] })] }), _jsxs("div", { children: [_jsx("label", { style: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 5 }, children: "Coordination Notes (Do not include sensitive patient NID)" }), _jsx("textarea", { className: "glass-input", style: { height: 82, padding: 12, resize: "vertical" }, placeholder: "Ward/hospital desk info, arrival time window...", value: reqDetails, onChange: (e) => setReqDetails(e.target.value) })] }), _jsx("button", { type: "submit", className: "glass-btn-red", disabled: submittingReq, children: _jsx("span", { children: submittingReq ? "Broadcasting Request..." : "Submit Blood Request →" }) }), _jsx("p", { style: { margin: 0, fontSize: 11.5, color: "var(--muted)" }, children: "Safety boundary: Blood group confirmation, crossmatching, and five pathogen screening are performed strictly by licensed hospitals." })] }), _jsxs("div", { style: { display: "flex", flexDirection: "column", gap: 14 }, children: [_jsx("div", { className: "glass-card", style: { padding: 18 }, children: _jsx(MiniMap, { donors: donors, facilities: facilities, requests: requests, height: 240, title: t("dashMiniRequests"), onFullMap: () => { setActiveTab("map"); window.scrollTo({ top: 0, behavior: "smooth" }); } }) }), _jsxs("h2", { style: { margin: "0 0 4px", fontSize: 20 }, children: ["Active & Tracked Requests (", reqTotal ?? requests.length, ")"] }), visibleRequests.map((req) => {
                                        const isMine = req.requester_id === user.user_id;
                                        return (_jsxs("article", { className: "glass-card", style: { padding: 20 }, children: [_jsxs("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }, children: [_jsxs("div", { style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }, children: [_jsx("span", { className: "badge-crimson", children: req.blood_group }), _jsxs("span", { className: "badge-neutral", children: [req.units_requested, "u ", componentLabel(req.component)] }), _jsx("span", { className: req.urgency === "urgent" ? "badge-crimson" : "badge-neutral", children: req.urgency.toUpperCase() }), _jsx("span", { className: req.request_status === "open" ? "badge-emerald" : "badge-neutral", children: req.request_status.replace("_", " ") })] }), _jsxs("span", { style: { fontSize: 12, color: "var(--muted)" }, children: ["Needed by ", formatTimestamp(req.needed_by)] })] }), _jsxs("div", { style: { marginTop: 10, fontSize: 14 }, children: [_jsx("strong", { children: req.location_name }), req.preferred_facility_name ? `, ${req.preferred_facility_name}` : "", _jsxs("span", { style: { color: "var(--muted)" }, children: [", Requested by ", isMine ? "You" : req.requester_name] })] }), req.details && (_jsx("p", { style: { margin: "6px 0 0", fontSize: 13.5, color: "var(--muted)", lineHeight: 1.55 }, children: req.details })), _jsxs("div", { style: { display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }, children: [req.request_status === "open" && !isMine && (_jsx("button", { type: "button", className: "glass-btn-red", style: { height: 36, padding: "0 16px", fontSize: 12.5 }, onClick: () => {
                                                                setRespondTarget(req);
                                                                setRespUnits(1);
                                                            }, children: _jsx("span", { children: "Offer to Donate / Respond \u2192" }) })), isMine && req.request_status === "open" && (_jsxs(_Fragment, { children: [_jsx("button", { type: "button", className: "glass-btn-emerald", style: { height: 34, padding: "0 14px", fontSize: 12 }, onClick: () => handleUpdateRequestStatus(req.request_id, "fulfilled"), children: _jsx("span", { children: "Mark Fulfilled" }) }), _jsx("button", { type: "button", className: "glass-btn-white", style: { height: 34, padding: "0 14px", fontSize: 12 }, onClick: () => handleUpdateRequestStatus(req.request_id, "cancelled"), children: _jsx("span", { children: "Cancel Request" }) })] })), (isMine || user.role === "admin" || user.role === "organization_staff") && (_jsx("button", { type: "button", className: "glass-btn-white", style: { height: 34, padding: "0 14px", fontSize: 12 }, onClick: () => loadMatches(req.request_id), disabled: matchesLoadingId === req.request_id, children: _jsx("span", { children: matchesLoadingId === req.request_id
                                                                    ? "Finding donors…"
                                                                    : matchesOpenId === req.request_id
                                                                        ? "Hide matching donors"
                                                                        : "Find matching donors" }) }))] }), matchesOpenId === req.request_id && (_jsxs("div", { style: { marginTop: 14, paddingTop: 12, borderTop: "1px solid rgba(144,0,1,0.10)" }, children: [_jsxs("div", { style: { fontSize: 12, fontWeight: 700, color: "var(--muted)", marginBottom: 8 }, children: ["Matching Donors (", matchesByRequest[req.request_id]?.total ?? 0, ")"] }), matchesLoadingId === req.request_id ? (_jsx("p", { style: { color: "var(--muted)", fontSize: 13.5, margin: 0 }, children: "Finding matching donors\u2026" })) : matchesError[req.request_id] ? (_jsxs("p", { style: { color: "var(--logo-red-core)", fontSize: 13.5, margin: 0, fontWeight: 600 }, children: ["Could not load matching donors: ", matchesError[req.request_id]] })) : matchesByRequest[req.request_id] ? (_jsxs(_Fragment, { children: [(matchesByRequest[req.request_id].matches || []).length === 0 ? (_jsx("p", { style: { color: "var(--muted)", fontSize: 13.5, margin: 0 }, children: "No available donors match this request right now." })) : (_jsx("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, children: matchesByRequest[req.request_id].matches.map((m) => (_jsxs("div", { style: {
                                                                            padding: 12,
                                                                            borderRadius: 14,
                                                                            background: "rgba(30,8,8,0.85)",
                                                                            border: "1px solid rgba(255,255,255,0.12)",
                                                                        }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }, children: [_jsx("span", { className: "badge-crimson", children: m.blood_group }), _jsx("strong", { style: { fontSize: 14 }, children: m.full_name }), _jsx("span", { className: "badge-neutral", children: m.tier_label }), _jsx("span", { style: { fontSize: 12.5, color: "var(--muted)" }, children: m.location_name })] }), _jsxs("div", { style: { fontSize: 12.5, color: "var(--muted)", marginTop: 5 }, children: ["Reliability ", m.reliability_score.toFixed(2), " / 5.0, ", m.completed_donations, " completed donation", m.completed_donations === 1 ? "" : "s", m.days_since_last_donation != null
                                                                                        ? `, ${m.days_since_last_donation} days since last donation`
                                                                                        : ""] }), _jsx("div", { style: { fontSize: 12.5, marginTop: 4 }, children: m.reason })] }, m.donor_id))) })), matchesByRequest[req.request_id].withheld_by_coordination_interval > 0 && (_jsxs("p", { style: { fontSize: 12.5, color: "var(--muted)", lineHeight: 1.6, margin: "10px 0 0" }, children: [matchesByRequest[req.request_id].withheld_by_coordination_interval, " matching donor", matchesByRequest[req.request_id].withheld_by_coordination_interval === 1 ? " is" : "s are", " inside the ", matchesByRequest[req.request_id].coordination_interval_days, "-day coordination interval and ", matchesByRequest[req.request_id].withheld_by_coordination_interval === 1 ? "is" : "are", " not listed."] })), _jsx("p", { style: { fontSize: 12, color: "var(--muted)", lineHeight: 1.6, margin: "8px 0 0" }, children: matchesByRequest[req.request_id].coordination_interval_note })] })) : null] })), req.responses && req.responses.length > 0 && (_jsxs("div", { style: { marginTop: 14, paddingTop: 12, borderTop: "1px solid rgba(144,0,1,0.10)" }, children: [_jsxs("div", { style: { fontSize: 12, fontWeight: 700, color: "var(--muted)", marginBottom: 8 }, children: ["Responses (", req.responses.length, ")"] }), _jsx("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, children: req.responses.map((resp) => (_jsxs("div", { style: {
                                                                    padding: 10,
                                                                    borderRadius: 12,
                                                                    background: "rgba(30,8,8,0.85)",
                                                                    border: "1px solid rgba(255,255,255,0.12)",
                                                                    display: "flex",
                                                                    justifyContent: "space-between",
                                                                    alignItems: "center",
                                                                    flexWrap: "wrap",
                                                                    gap: 8,
                                                                }, children: [_jsxs("div", { style: { fontSize: 13 }, children: [_jsx("strong", { children: resp.responder_name || "Responder" }), " (", resp.responder_type, ") offered", " ", _jsxs("strong", { children: [resp.units_offered, "u"] }), ",", " ", _jsx("span", { className: resp.response_status === "accepted" ? "badge-emerald" : "badge-neutral", children: resp.response_status }), resp.responder_phone && (_jsxs("span", { style: { marginLeft: 8, fontWeight: 700, color: "var(--logo-emerald)" }, children: ["Phone: ", resp.responder_phone] })), resp.message && (_jsx("div", { style: { fontSize: 12, color: "var(--muted)", marginTop: 3 }, children: resp.message }))] }), isMine && resp.response_status === "offered" && (_jsxs("div", { style: { display: "flex", gap: 6 }, children: [_jsx("button", { type: "button", className: "glass-btn-emerald", style: { height: 30, padding: "0 12px", fontSize: 11.5 }, onClick: () => handleResponseDecision(resp.response_id, "accepted"), children: _jsx("span", { children: "Accept" }) }), _jsx("button", { type: "button", className: "glass-pill", style: { height: 30, padding: "0 12px", fontSize: 11.5 }, onClick: () => handleResponseDecision(resp.response_id, "declined"), children: _jsx("span", { children: "Decline" }) })] }))] }, resp.response_id))) })] }))] }, req.request_id));
                                    }), _jsxs("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 4 }, children: [_jsx("button", { type: "button", className: "glass-pill", "aria-label": "Previous page of blood requests", disabled: reqPage <= 1, onClick: () => setReqPage((p) => Math.max(1, p - 1)), children: _jsx("span", { children: "\u2190 Previous" }) }), _jsxs("span", { style: { fontSize: 13, fontWeight: 600, color: "var(--muted)" }, children: ["Page ", reqPage, " of ", reqTotalPages] }), _jsx("button", { type: "button", className: "glass-pill", "aria-label": "Next page of blood requests", disabled: !reqHasNext, onClick: () => setReqPage((p) => p + 1), children: _jsx("span", { children: "Next \u2192" }) })] })] })] })), activeTab === "organizations" && (_jsxs("section", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(330px, 1fr))", gap: 22, alignItems: "start" }, children: [_jsxs("div", { style: { display: "flex", flexDirection: "column", gap: 20 }, children: [myOwnedFacilities.length > 0 && (_jsxs("form", { className: "glass-card", onSubmit: handleUpdateInventory, style: { padding: 24, display: "flex", flexDirection: "column", gap: 12 }, children: [_jsx("h2", { style: { margin: 0, fontSize: 20 }, children: "Update Facility Blood Inventory" }), _jsxs("div", { children: [_jsx("label", { style: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 5 }, children: "Select Facility" }), _jsx("select", { className: "glass-input", value: invFacilityId, onChange: (e) => setInvFacilityId(e.target.value), children: myOwnedFacilities.map((f) => (_jsxs("option", { value: f.facility_id, children: [f.facility_name, " (", f.orgName, ")"] }, f.facility_id))) })] }), _jsxs("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }, children: [_jsxs("div", { children: [_jsx("label", { style: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 5 }, children: "Blood Group" }), _jsx("select", { className: "glass-input", value: invBloodGroup, onChange: (e) => setInvBloodGroup(e.target.value), children: BLOOD_GROUPS.map((bg) => _jsx("option", { value: bg, children: bg }, bg)) })] }), _jsxs("div", { children: [_jsx("label", { style: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 5 }, children: "Component" }), _jsx("select", { className: "glass-input", value: invComponent, onChange: (e) => setInvComponent(e.target.value), children: COMPONENTS.map((c) => _jsx("option", { value: c.value, children: c.label }, c.value)) })] }), _jsxs("div", { children: [_jsx("label", { style: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 5 }, children: "Available Units" }), _jsx("input", { type: "number", min: 0, max: 500, className: "glass-input", value: invUnits, onChange: (e) => setInvUnits(Number(e.target.value)) })] })] }), _jsx("button", { type: "submit", className: "glass-btn-red", children: _jsx("span", { children: "Save Inventory Snapshot & Timestamp" }) })] })), _jsxs("form", { className: "glass-card", onSubmit: handleCreateOrganization, style: { padding: 24, display: "flex", flexDirection: "column", gap: 12 }, children: [_jsx("h2", { style: { margin: 0, fontSize: 20 }, children: "Register Blood Bank / Voluntary Organization" }), _jsx("input", { required: true, className: "glass-input", placeholder: "Organization Name (e.g., Badhan Campus Unit)", value: orgName, onChange: (e) => setOrgName(e.target.value) }), _jsxs("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }, children: [_jsxs("select", { className: "glass-input", value: orgType, onChange: (e) => setOrgType(e.target.value), children: [_jsx("option", { value: "donation_organization", children: "Voluntary Donation Org" }), _jsx("option", { value: "blood_bank", children: "Licensed Blood Bank" })] }), _jsx("input", { required: true, className: "glass-input", placeholder: "Official Phone", value: orgPhone, onChange: (e) => setOrgPhone(e.target.value) })] }), _jsx("input", { required: true, className: "glass-input", placeholder: "Primary Facility Name", value: facName, onChange: (e) => setFacName(e.target.value) }), _jsx("input", { required: true, className: "glass-input", placeholder: "Full Facility Street Address", value: facAddress, onChange: (e) => setFacAddress(e.target.value) }), _jsx("select", { className: "glass-input", value: facLocId, onChange: (e) => setFacLocId(Number(e.target.value)), children: upazilas.map((l) => _jsx("option", { value: l.location_id, children: l.location_name }, l.location_id)) }), _jsx("button", { type: "submit", className: "glass-btn-white", children: _jsx("span", { children: "Submit for Admin Verification \u2192" }) })] }), _jsxs("form", { className: "glass-card", onSubmit: handleCreateFacility, style: { padding: 24, display: "flex", flexDirection: "column", gap: 12 }, children: [_jsx("h2", { style: { margin: 0, fontSize: 20 }, children: "Add a Facility to My Organization" }), myOrgs.length === 0 ? (_jsx("p", { style: { margin: 0, fontSize: 13.5, color: "var(--muted)", lineHeight: 1.6 }, children: "Register an organization above first. New facilities can only be added to organizations you own." })) : (_jsxs(_Fragment, { children: [_jsxs("div", { children: [_jsx("label", { style: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 5 }, children: "Organization" }), _jsx("select", { className: "glass-input", value: newFacOrgId, onChange: (e) => setNewFacOrgId(e.target.value), children: myOrgs.map((o) => (_jsx("option", { value: o.organization_id, children: o.organization_name }, o.organization_id))) })] }), _jsx("input", { required: true, className: "glass-input", placeholder: "Facility Name", value: newFacName, onChange: (e) => setNewFacName(e.target.value) }), _jsx("input", { required: true, className: "glass-input", placeholder: "Full Facility Street Address", value: newFacAddress, onChange: (e) => setNewFacAddress(e.target.value) }), _jsx("select", { className: "glass-input", value: newFacLocId, onChange: (e) => setNewFacLocId(Number(e.target.value)), children: upazilas.map((l) => _jsx("option", { value: l.location_id, children: l.location_name }, l.location_id)) }), _jsx("button", { type: "submit", className: "glass-btn-red", disabled: savingFacility, children: _jsx("span", { children: savingFacility ? "Adding Facility..." : "Add Facility →" }) })] }))] })] }), _jsxs("div", { style: { display: "flex", flexDirection: "column", gap: 14 }, children: [_jsxs("h2", { style: { margin: "0 0 4px", fontSize: 20 }, children: ["Registered Organizations (", organizations.length, ")"] }), organizations.map((org) => (_jsxs("article", { className: "glass-card", style: { padding: 20 }, children: [_jsxs("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }, children: [_jsx("strong", { style: { fontSize: 16 }, children: org.organization_name }), _jsx("span", { className: org.verification_status === "verified" ? "badge-emerald" : "badge-crimson", children: org.verification_status.toUpperCase() })] }), _jsxs("div", { style: { fontSize: 12.5, color: "var(--muted)", marginTop: 4 }, children: [org.organization_type.replace("_", " "), ", Contact: ", org.contact_phone] }), (org.facilities || []).map((fac) => (_jsxs("div", { style: { marginTop: 12, padding: 12, borderRadius: 14, background: "rgba(30,8,8,0.85)", border: "1px solid rgba(255,255,255,0.12)" }, children: [_jsx("div", { style: { fontWeight: 700, fontSize: 13.5 }, children: fac.facility_name }), _jsx("div", { style: { fontSize: 12, color: "var(--muted)", marginBottom: 8 }, children: fac.address }), _jsx("div", { style: { display: "flex", gap: 6, flexWrap: "wrap" }, children: (fac.inventory || []).length === 0 ? (_jsx("span", { style: { fontSize: 12, color: "var(--muted)" }, children: "No inventory reported yet." })) : (fac.inventory.map((inv) => (_jsxs("span", { className: "badge-crimson", style: { fontSize: 11.5 }, children: [inv.blood_group, ", ", inv.available_units, "u ", componentLabel(inv.component)] }, inv.inventory_id)))) })] }, fac.facility_id)))] }, org.organization_id)))] })] })), activeTab === "admin" && user.role === "admin" && (_jsxs("section", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 22 }, children: [_jsxs("div", { className: "glass-card", style: { padding: 22, gridColumn: "1 / -1" }, children: [_jsx("h2", { style: { margin: "0 0 16px", fontSize: 20 }, children: "Platform Overview" }), adminStatsError ? (_jsxs("p", { style: { color: "var(--logo-red-core)", fontSize: 13.5, margin: 0, fontWeight: 600 }, children: ["Could not load admin stats: ", adminStatsError] })) : !adminStats ? (_jsx("p", { style: { color: "var(--muted)", fontSize: 13.5, margin: 0 }, children: "Loading platform stats\u2026" })) : (_jsxs(_Fragment, { children: [_jsx("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }, children: [
                                                    { label: "Total Donors", value: adminStats.total_donors },
                                                    { label: "Open Requests", value: adminStats.open_requests },
                                                    { label: "Fulfilled Requests", value: adminStats.fulfilled_requests },
                                                    { label: "Facilities", value: adminStats.facilities },
                                                ].map((s) => (_jsxs("div", { style: {
                                                        padding: 16,
                                                        borderRadius: 16,
                                                        border: "1px solid rgba(144,0,1,0.12)",
                                                        background: "rgba(30,8,8,0.85)",
                                                    }, children: [_jsx("div", { style: { fontSize: 26, fontWeight: 800 }, className: "gradient-red", children: s.value }), _jsx("div", { style: { fontSize: 12, color: "var(--muted)", marginTop: 2 }, children: s.label })] }, s.label))) }), _jsxs("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 20, marginTop: 18 }, children: [_jsxs("div", { children: [_jsx("div", { style: { fontSize: 12, fontWeight: 700, textTransform: "uppercase", color: "var(--muted)", marginBottom: 10 }, children: "Requests by Blood Group" }), Object.entries(adminStats.requests_by_blood_group).length === 0 ? (_jsx("p", { style: { fontSize: 13, color: "var(--muted)", margin: 0 }, children: "No requests yet." })) : (_jsx("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, children: Object.entries(adminStats.requests_by_blood_group)
                                                                    .sort((a, b) => b[1] - a[1])
                                                                    .map(([bg, count]) => {
                                                                    const max = Math.max(...Object.values(adminStats.requests_by_blood_group));
                                                                    return (_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 10, fontSize: 13 }, children: [_jsx("span", { className: "badge-crimson", style: { minWidth: 44, justifyContent: "center" }, children: bg }), _jsx("div", { style: { flex: 1, height: 8, borderRadius: 999, background: "rgba(255,255,255,0.10)", overflow: "hidden" }, children: _jsx("div", { style: { width: `${max > 0 ? (count / max) * 100 : 0}%`, height: "100%", background: "var(--logo-red-bright)", borderRadius: 999 } }) }), _jsx("strong", { style: { minWidth: 24, textAlign: "right" }, children: count })] }, bg));
                                                                }) }))] }), _jsxs("div", { children: [_jsx("div", { style: { fontSize: 12, fontWeight: 700, textTransform: "uppercase", color: "var(--muted)", marginBottom: 10 }, children: "Requests by Status" }), Object.entries(adminStats.requests_by_status).length === 0 ? (_jsx("p", { style: { fontSize: 13, color: "var(--muted)", margin: 0 }, children: "No requests yet." })) : (_jsx("div", { style: { display: "flex", gap: 8, flexWrap: "wrap" }, children: Object.entries(adminStats.requests_by_status)
                                                                    .sort((a, b) => b[1] - a[1])
                                                                    .map(([status, count]) => (_jsxs("span", { className: status === "open" ? "badge-emerald" : "badge-neutral", children: [status.replace("_", " "), ": ", count] }, status))) }))] })] })] }))] }), _jsxs("div", { className: "glass-card", style: { padding: 22, gridColumn: "1 / -1" }, children: [_jsxs("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }, children: [_jsxs("h2", { style: { margin: 0, fontSize: 20 }, children: ["Audit Log (", auditTotal, ")"] }), _jsxs("span", { style: { fontSize: 12, color: "var(--muted)" }, children: ["Page ", auditPage, " of ", auditTotalPages, ", ", AUDIT_PAGE_SIZE, " per page"] })] }), _jsxs("div", { style: { display: "flex", gap: 10, flexWrap: "wrap", marginTop: 16, alignItems: "end" }, children: [_jsxs("div", { children: [_jsx("label", { style: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 5, color: "var(--muted)" }, children: "Action" }), _jsx("input", { className: "glass-input", style: { width: 200 }, placeholder: "e.g. request.moderated", value: auditActionFilter, onChange: (e) => setAuditActionFilter(e.target.value) })] }), _jsxs("div", { children: [_jsx("label", { style: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 5, color: "var(--muted)" }, children: "Entity Type" }), _jsx("input", { className: "glass-input", style: { width: 200 }, placeholder: "e.g. blood_request", value: auditEntityFilter, onChange: (e) => setAuditEntityFilter(e.target.value) })] }), _jsx("button", { type: "button", className: "glass-btn-red", style: { height: 44, padding: "0 18px", fontSize: 13 }, onClick: () => {
                                                    setAuditPage(1);
                                                    loadAuditLogs(1, auditActionFilter, auditEntityFilter);
                                                }, disabled: auditLoading, children: _jsx("span", { children: auditLoading ? "Loading…" : "Apply Filters" }) }), _jsx("button", { type: "button", className: "glass-pill", style: { height: 44, padding: "0 16px", fontSize: 13 }, onClick: () => {
                                                    setAuditActionFilter("");
                                                    setAuditEntityFilter("");
                                                    setAuditPage(1);
                                                    loadAuditLogs(1, "", "");
                                                }, children: _jsx("span", { children: "Clear" }) })] }), auditError ? (_jsxs("p", { style: { color: "var(--logo-red-core)", fontSize: 13.5, marginTop: 16, fontWeight: 600 }, children: ["Could not load audit log: ", auditError] })) : auditLoading && auditLogs.length === 0 ? (_jsx("p", { style: { color: "var(--muted)", fontSize: 13.5, marginTop: 16 }, children: "Loading audit log\u2026" })) : auditLogs.length === 0 ? (_jsx("p", { style: { color: "var(--muted)", fontSize: 13.5, marginTop: 16 }, children: "No audit entries match these filters yet." })) : (_jsxs(_Fragment, { children: [_jsx("div", { style: { overflowX: "auto", marginTop: 16 }, children: _jsxs("table", { style: { width: "100%", borderCollapse: "collapse", fontSize: 13 }, children: [_jsx("thead", { children: _jsxs("tr", { style: { textAlign: "left", color: "var(--muted)", fontSize: 12 }, children: [_jsx("th", { style: { padding: "8px 10px", borderBottom: "1px solid rgba(144,0,1,0.15)" }, children: "Time" }), _jsx("th", { style: { padding: "8px 10px", borderBottom: "1px solid rgba(144,0,1,0.15)" }, children: "Actor" }), _jsx("th", { style: { padding: "8px 10px", borderBottom: "1px solid rgba(144,0,1,0.15)" }, children: "Action" }), _jsx("th", { style: { padding: "8px 10px", borderBottom: "1px solid rgba(144,0,1,0.15)" }, children: "Entity" }), _jsx("th", { style: { padding: "8px 10px", borderBottom: "1px solid rgba(144,0,1,0.15)" }, children: "Details" })] }) }), _jsx("tbody", { children: auditLogs.map((log) => (_jsxs("tr", { children: [_jsx("td", { style: { padding: "8px 10px", borderBottom: "1px solid rgba(255,255,255,0.08)", whiteSpace: "nowrap" }, children: formatTimestamp(log.created_at) }), _jsxs("td", { style: { padding: "8px 10px", borderBottom: "1px solid rgba(255,255,255,0.08)" }, children: ["#", log.actor_id] }), _jsx("td", { style: { padding: "8px 10px", borderBottom: "1px solid rgba(255,255,255,0.08)", fontWeight: 600 }, children: log.action }), _jsxs("td", { style: { padding: "8px 10px", borderBottom: "1px solid rgba(255,255,255,0.08)" }, children: [log.entity_type, log.entity_id != null ? ` #${log.entity_id}` : ""] }), _jsx("td", { style: { padding: "8px 10px", borderBottom: "1px solid rgba(255,255,255,0.08)", color: "var(--muted)", fontSize: 12, wordBreak: "break-word" }, children: Object.keys(log.details || {}).length === 0 ? "None" : JSON.stringify(log.details) })] }, log.log_id))) })] }) }), _jsxs("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 14 }, children: [_jsx("button", { type: "button", className: "glass-pill", "aria-label": "Previous page of audit log", disabled: auditPage <= 1 || auditLoading, onClick: () => setAuditPage((p) => Math.max(1, p - 1)), children: _jsx("span", { children: "\u2190 Previous" }) }), _jsxs("span", { style: { fontSize: 13, fontWeight: 600, color: "var(--muted)" }, children: ["Page ", auditPage, " of ", auditTotalPages] }), _jsx("button", { type: "button", className: "glass-pill", "aria-label": "Next page of audit log", disabled: auditPage >= auditTotalPages || auditLoading, onClick: () => setAuditPage((p) => p + 1), children: _jsx("span", { children: "Next \u2192" }) })] })] }))] }), _jsxs("div", { className: "glass-card", style: { padding: 22 }, children: [_jsxs("h2", { style: { margin: "0 0 14px", fontSize: 20 }, children: ["Organization Verification Queue (", adminOrgs.length, ")"] }), _jsx("div", { style: { display: "flex", flexDirection: "column", gap: 12 }, children: adminOrgs.map((org) => (_jsxs("div", { style: { padding: 14, borderRadius: 16, background: "rgba(26,6,6,0.88)", border: "1px solid rgba(144,0,1,0.12)" }, children: [_jsxs("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }, children: [_jsx("strong", { children: org.organization_name }), _jsx("span", { className: org.verification_status === "verified" ? "badge-emerald" : "badge-crimson", children: org.verification_status })] }), _jsxs("div", { style: { fontSize: 12.5, color: "var(--muted)", margin: "4px 0 10px" }, children: ["Owner: ", org.owner_name, ", ", org.contact_phone] }), _jsxs("div", { style: { display: "flex", gap: 8 }, children: [_jsx("button", { type: "button", className: "glass-btn-emerald", style: { height: 32, padding: "0 14px", fontSize: 12 }, onClick: () => handleAdminVerifyOrg(org.organization_id, "verified"), children: _jsx("span", { children: "Verify Organization" }) }), _jsx("button", { type: "button", className: "glass-pill", style: { height: 32, padding: "0 14px", fontSize: 12 }, onClick: () => handleAdminVerifyOrg(org.organization_id, "rejected"), children: _jsx("span", { children: "Reject" }) })] })] }, org.organization_id))) })] }), _jsxs("div", { className: "glass-card", style: { padding: 22 }, children: [_jsxs("h2", { style: { margin: "0 0 14px", fontSize: 20 }, children: ["User Accounts & Moderation (", adminUsers.length, ")"] }), _jsx("div", { style: { display: "flex", flexDirection: "column", gap: 10 }, children: adminUsers.map((u) => (_jsxs("div", { style: {
                                                padding: 12,
                                                borderRadius: 14,
                                                background: "rgba(26,6,6,0.88)",
                                                border: "1px solid rgba(255,255,255,0.12)",
                                                display: "flex",
                                                justifyContent: "space-between",
                                                alignItems: "center",
                                                gap: 10,
                                                flexWrap: "wrap",
                                            }, children: [_jsxs("div", { children: [_jsx("strong", { style: { fontSize: 14 }, children: u.full_name }), _jsxs("div", { style: { fontSize: 12, color: "var(--muted)" }, children: [u.email, ", ", u.role, ", ", _jsx("strong", { children: u.account_status })] })] }), u.user_id !== user.user_id && (_jsx("button", { type: "button", className: "glass-pill", style: { height: 30, padding: "0 12px", fontSize: 12 }, onClick: () => handleAdminUserStatus(u.user_id, u.account_status === "active" ? "suspended" : "active"), children: _jsx("span", { children: u.account_status === "active" ? "Suspend" : "Activate" }) }))] }, u.user_id))) })] })] }))] }), respondTarget && (_jsx("div", { onClick: () => setRespondTarget(null), style: {
                    position: "fixed",
                    inset: 0,
                    background: "rgba(10,2,2,0.62)",
                    backdropFilter: "blur(8px)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: 20,
                    zIndex: 100,
                }, children: _jsxs("form", { className: "glass-card", onClick: (e) => e.stopPropagation(), onSubmit: handleSubmitResponse, style: { width: "100%", maxWidth: 440, padding: 26, display: "flex", flexDirection: "column", gap: 14 }, children: [_jsxs("h3", { style: { margin: 0 }, children: ["Respond to ", respondTarget.blood_group, " Request (", respondTarget.location_name, ")"] }), myOwnedFacilities.length > 0 && (_jsxs("div", { children: [_jsx("label", { style: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 5 }, children: "Respond As" }), _jsxs("select", { className: "glass-input", value: respFacilityId, onChange: (e) => setRespFacilityId(e.target.value), children: [_jsxs("option", { value: "", children: ["Individual Voluntary Donor (", user.full_name, ")"] }), myOwnedFacilities.map((f) => (_jsxs("option", { value: f.facility_id, children: ["Facility: ", f.facility_name] }, f.facility_id)))] })] })), _jsxs("div", { children: [_jsx("label", { style: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 5 }, children: "Units Offered" }), _jsx("input", { type: "number", min: 1, max: 10, className: "glass-input", value: respUnits, onChange: (e) => setRespUnits(Number(e.target.value)) })] }), _jsxs("div", { children: [_jsx("label", { style: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 5 }, children: "Message to Requester" }), _jsx("textarea", { className: "glass-input", style: { height: 80, padding: 12 }, value: respMessage, onChange: (e) => setRespMessage(e.target.value) })] }), _jsxs("div", { style: { display: "flex", gap: 10 }, children: [_jsx("button", { type: "submit", className: "glass-btn-red", style: { flex: 1 }, children: _jsx("span", { children: "Confirm Offer \u2192" }) }), _jsx("button", { type: "button", className: "glass-btn-white", onClick: () => setRespondTarget(null), children: _jsx("span", { children: "Cancel" }) })] })] }) })), notifOpen && (_jsx("div", { onClick: () => setNotifOpen(false), style: {
                    position: "fixed",
                    inset: 0,
                    background: "rgba(10,2,2,0.55)",
                    backdropFilter: "blur(6px)",
                    display: "flex",
                    justifyContent: "flex-end",
                    zIndex: 110,
                }, children: _jsxs("aside", { className: "glass-card", onClick: (e) => e.stopPropagation(), style: {
                        width: "min(92vw, 400px)",
                        height: "100%",
                        borderRadius: "24px 0 0 24px",
                        padding: 22,
                        display: "flex",
                        flexDirection: "column",
                        gap: 12,
                        overflowY: "auto",
                    }, children: [_jsxs("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center" }, children: [_jsx("h3", { style: { margin: 0 }, children: t("dashNotifTitle") }), _jsxs("div", { style: { display: "flex", gap: 8 }, children: [unreadCount > 0 && (_jsx("button", { type: "button", className: "glass-pill", style: { height: 30, fontSize: 11.5 }, onClick: handleMarkAllRead, children: _jsx("span", { children: "Mark all read" }) })), _jsx("button", { type: "button", className: "glass-pill", "aria-label": "Close notifications", style: { height: 30, padding: "0 10px" }, onClick: () => setNotifOpen(false), children: _jsx("span", { "aria-hidden": "true", children: "\u2715" }) })] })] }), notifications.length === 0 ? (_jsx("p", { style: { color: "var(--muted)", fontSize: 13.5 }, children: "No notifications yet." })) : (notifications.map((n) => (_jsxs("div", { style: {
                                padding: 14,
                                borderRadius: 16,
                                background: n.is_read ? "rgba(30,8,8,0.75)" : "rgba(229,8,16,0.06)",
                                border: n.is_read ? "1px solid rgba(255,255,255,0.12)" : "1px solid rgba(189,2,3,0.24)",
                            }, children: [_jsx("div", { style: { fontSize: 13.5, lineHeight: 1.5 }, children: n.message }), _jsx("div", { style: { fontSize: 11.5, color: "var(--muted)", marginTop: 6 }, children: formatTimestamp(n.created_at) })] }, n.notification_id))))] }) })), _jsx("footer", { className: "site-footer", children: _jsxs("div", { className: "container site-footer-inner", children: [_jsxs("div", { children: [_jsx("img", { src: "/brand/logo-emblem.png", alt: "BLOODAXIS", style: { height: 36, width: "auto", display: "block" } }), _jsx("p", { children: t("dashFooterTagline") })] }), _jsx("div", { className: "site-footer-links", children: _jsxs("span", { style: { fontSize: 13, color: "var(--muted)" }, children: [t("dashSignedInAs") + " ", user.full_name, ", ", user.role.replace("_", " ")] }) })] }) })] }));
}
