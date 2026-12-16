"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from "react";
import { componentLabel, formatTimestamp } from "@/lib/api";
import { useLang } from "@/lib/i18n";
const GOOGLE_MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";
// One map only: Esri World Imagery (real aerial photos, sharp to
// street zoom, the same base the BoponX project uses) with the Esri
// Reference Boundaries and Places overlay on top so streets and area
// names stay readable. OpenStreetMap standard is the silent fallback
// if Esri is unreachable.
const ESRI_WORLD_IMAGERY = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const ESRI_BOUNDARIES = "https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}";
const OSM_STANDARD = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
function loadScript(src, id) {
    return new Promise((resolve, reject) => {
        if (document.getElementById(id)) {
            resolve();
            return;
        }
        const s = document.createElement("script");
        s.id = id;
        s.src = src;
        s.async = true;
        s.onload = () => resolve();
        s.onerror = () => reject(new Error(`Failed to load ${src}`));
        document.head.appendChild(s);
    });
}
function loadStylesheet(href, id) {
    if (document.getElementById(id))
        return;
    const link = document.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    link.href = href;
    document.head.appendChild(link);
}
export default function LiveBloodMap({ donors, facilities, requests, userLocation, onSelectDonorForRequest, onCenterMyLocation, locating, }) {
    const containerRef = useRef(null);
    const mapInstanceRef = useRef(null);
    const layerGroupRef = useRef(null);
    const tileLayerRef = useRef(null);
    const overlayLayerRef = useRef(null);
    const googleMarkersRef = useRef([]);
    const [engine, setEngine] = useState("loading");
    const [selectedPin, setSelectedPin] = useState(null);
    const { t } = useLang();
    // Initialize Real Map Engine (Google Maps if API key is provided, else real Leaflet + OpenStreetMap)
    useEffect(() => {
        let cancelled = false;
        const defaultCenter = userLocation || { lat: 23.7461, lng: 90.3842 }; // Dhaka center
        async function init() {
            if (!containerRef.current)
                return;
            if (GOOGLE_MAPS_KEY) {
                try {
                    if (!window.google?.maps) {
                        await loadScript(`https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(GOOGLE_MAPS_KEY)}&v=weekly`, "bloodaxis-gmaps-js");
                    }
                    if (cancelled || !containerRef.current || !window.google?.maps)
                        return;
                    const gMap = new window.google.maps.Map(containerRef.current, {
                        center: defaultCenter,
                        zoom: 12,
                        mapTypeControl: false,
                        streetViewControl: false,
                        fullscreenControl: true,
                        styles: [
                            { featureType: "poi.business", stylers: [{ visibility: "off" }] },
                            { featureType: "water", stylers: [{ color: "#e6f1f8" }] },
                        ],
                    });
                    mapInstanceRef.current = gMap;
                    setEngine("google");
                    return;
                }
                catch {
                    // Fall through cleanly to real OpenStreetMap/Leaflet engine
                }
            }
            try {
                loadStylesheet("https://unpkg.com/leaflet@1.9.4/dist/leaflet.css", "bloodaxis-leaflet-css");
                if (!window.L) {
                    await loadScript("https://unpkg.com/leaflet@1.9.4/dist/leaflet.js", "bloodaxis-leaflet-js");
                }
                if (cancelled || !containerRef.current || !window.L)
                    return;
                // Clean up prior instance if hot-reloaded
                if (mapInstanceRef.current && mapInstanceRef.current.remove) {
                    mapInstanceRef.current.remove();
                }
                const L = window.L;
                const map = L.map(containerRef.current, {
                    center: [defaultCenter.lat, defaultCenter.lng],
                    zoom: 12,
                    zoomControl: true,
                });
                // One base layer: Esri World Imagery plus the Esri
                // Boundaries and Places overlay. If Esri is unreachable,
                // swap once to OpenStreetMap tiles, never a blank map.
                let usingFallback = false;
                let baseErrors = 0;
                const addLeafletTiles = () => {
                    if (tileLayerRef.current) {
                        map.removeLayer(tileLayerRef.current);
                        tileLayerRef.current = null;
                    }
                    if (overlayLayerRef.current) {
                        map.removeLayer(overlayLayerRef.current);
                        overlayLayerRef.current = null;
                    }
                    baseErrors = 0;
                    if (usingFallback) {
                        const tl = L.tileLayer(OSM_STANDARD, {
                            attribution: "&copy; OpenStreetMap contributors",
                            maxZoom: 19,
                        });
                        tl.addTo(map);
                        tileLayerRef.current = tl;
                        return;
                    }
                    const tl = L.tileLayer(ESRI_WORLD_IMAGERY, {
                        attribution: "Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community",
                        maxZoom: 19,
                    });
                    tl.on("tileerror", () => {
                        if ((baseErrors += 1) >= 3 && !usingFallback) {
                            usingFallback = true;
                            addLeafletTiles();
                        }
                    });
                    tl.addTo(map);
                    tileLayerRef.current = tl;
                    const overlay = L.tileLayer(ESRI_BOUNDARIES, {
                        attribution: "Esri, HERE, Garmin, FAO, NOAA, USGS",
                        maxZoom: 19,
                    });
                    overlay.addTo(map);
                    overlayLayerRef.current = overlay;
                };
                addLeafletTiles();
                layerGroupRef.current = L.layerGroup().addTo(map);
                mapInstanceRef.current = map;
                setEngine("leaflet");
            }
            catch {
                if (!cancelled)
                    setEngine("error");
            }
        }
        init();
        return () => {
            cancelled = true;
            if (mapInstanceRef.current && mapInstanceRef.current.remove) {
                mapInstanceRef.current.remove();
                mapInstanceRef.current = null;
            }
        };
    }, []);
    // Recenter smoothly when real browser GPS location updates
    useEffect(() => {
        if (!userLocation || !mapInstanceRef.current)
            return;
        if (engine === "google") {
            mapInstanceRef.current.panTo(userLocation);
            mapInstanceRef.current.setZoom(13);
        }
        else if (engine === "leaflet") {
            mapInstanceRef.current.flyTo([userLocation.lat, userLocation.lng], 13, { duration: 0.9 });
        }
    }, [userLocation, engine]);
    // Render Live Donors, Verified Blood Banks & Open Requests on the Real Map
    useEffect(() => {
        if (engine === "google" && mapInstanceRef.current && window.google?.maps) {
            const gMap = mapInstanceRef.current;
            googleMarkersRef.current.forEach((m) => m.setMap(null));
            googleMarkersRef.current = [];
            if (userLocation) {
                const myMarker = new window.google.maps.Marker({
                    position: userLocation,
                    map: gMap,
                    title: "Your Live GPS Location",
                    icon: {
                        path: window.google.maps.SymbolPath.CIRCLE,
                        scale: 9,
                        fillColor: "#2563eb",
                        fillOpacity: 1,
                        strokeColor: "#ffffff",
                        strokeWeight: 3,
                    },
                });
                googleMarkersRef.current.push(myMarker);
            }
            donors.forEach((d) => {
                if (d.live_latitude == null || d.live_longitude == null)
                    return;
                const m = new window.google.maps.Marker({
                    position: { lat: d.live_latitude, lng: d.live_longitude },
                    map: gMap,
                    title: `${d.full_name || "Donor"} (${d.blood_group})`,
                    label: { text: d.blood_group, color: "#ffffff", fontSize: "10px", fontWeight: "700" },
                    icon: {
                        path: window.google.maps.SymbolPath.CIRCLE,
                        scale: 15,
                        fillColor: d.is_live_gps ? "#e50810" : "#900001",
                        fillOpacity: 0.95,
                        strokeColor: "#ffffff",
                        strokeWeight: 2.5,
                    },
                });
                m.addListener("click", () => setSelectedPin({ type: "donor", item: d }));
                googleMarkersRef.current.push(m);
            });
            facilities.forEach((f) => {
                if (f.latitude == null || f.longitude == null)
                    return;
                const m = new window.google.maps.Marker({
                    position: { lat: f.latitude, lng: f.longitude },
                    map: gMap,
                    title: f.facility_name,
                    label: { text: "+", color: "#ffffff", fontSize: "14px", fontWeight: "800" },
                    icon: {
                        path: window.google.maps.SymbolPath.CIRCLE,
                        scale: 14,
                        fillColor: "#064e3b",
                        fillOpacity: 0.96,
                        strokeColor: "#ffffff",
                        strokeWeight: 2.5,
                    },
                });
                m.addListener("click", () => setSelectedPin({ type: "facility", item: f }));
                googleMarkersRef.current.push(m);
            });
            requests
                .filter((r) => r.request_status === "open" && r.latitude != null && r.longitude != null)
                .forEach((req) => {
                const m = new window.google.maps.Marker({
                    position: { lat: req.latitude, lng: req.longitude },
                    map: gMap,
                    title: `Open Request: ${req.blood_group}`,
                    label: { text: "!", color: "#ffffff", fontSize: "12px", fontWeight: "800" },
                    icon: {
                        path: window.google.maps.SymbolPath.CIRCLE,
                        scale: 12,
                        fillColor: "#d97706",
                        fillOpacity: 0.94,
                        strokeColor: "#ffffff",
                        strokeWeight: 2,
                    },
                });
                m.addListener("click", () => setSelectedPin({ type: "request", item: req }));
                googleMarkersRef.current.push(m);
            });
        }
        else if (engine === "leaflet" && layerGroupRef.current && window.L) {
            const L = window.L;
            const group = layerGroupRef.current;
            group.clearLayers();
            if (userLocation) {
                L.circle([userLocation.lat, userLocation.lng], {
                    radius: 450,
                    color: "#2563eb",
                    fillColor: "#3b82f6",
                    fillOpacity: 0.12,
                    weight: 1.5,
                }).addTo(group);
                L.circleMarker([userLocation.lat, userLocation.lng], {
                    radius: 8,
                    color: "#ffffff",
                    weight: 3,
                    fillColor: "#2563eb",
                    fillOpacity: 1,
                })
                    .bindTooltip("Your Live GPS Position", { direction: "top" })
                    .addTo(group);
            }
            donors.forEach((d) => {
                if (d.live_latitude == null || d.live_longitude == null)
                    return;
                const icon = L.divIcon({
                    className: "",
                    html: `<div class="bloodaxis-pin-donor"><span>${d.blood_group}</span></div>`,
                    iconSize: [38, 38],
                    iconAnchor: [19, 38],
                });
                const marker = L.marker([d.live_latitude, d.live_longitude], { icon });
                marker.on("click", () => setSelectedPin({ type: "donor", item: d }));
                marker.addTo(group);
            });
            facilities.forEach((f) => {
                if (f.latitude == null || f.longitude == null)
                    return;
                const icon = L.divIcon({
                    className: "",
                    html: `<div class="bloodaxis-pin-facility">+</div>`,
                    iconSize: [34, 34],
                    iconAnchor: [17, 17],
                });
                const marker = L.marker([f.latitude, f.longitude], { icon });
                marker.on("click", () => setSelectedPin({ type: "facility", item: f }));
                marker.addTo(group);
            });
            requests
                .filter((r) => r.request_status === "open" && r.latitude != null && r.longitude != null)
                .forEach((req) => {
                const icon = L.divIcon({
                    className: "",
                    html: `<div class="bloodaxis-pin-request">${req.blood_group}</div>`,
                    iconSize: [32, 32],
                    iconAnchor: [16, 16],
                });
                const marker = L.marker([req.latitude, req.longitude], { icon });
                marker.on("click", () => setSelectedPin({ type: "request", item: req }));
                marker.addTo(group);
            });
        }
    }, [engine, donors, facilities, requests, userLocation]);
    return (_jsxs("div", { style: { display: "flex", flexDirection: "column", gap: 14 }, children: [_jsxs("div", { style: {
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 10,
                }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }, children: [_jsxs("span", { className: "badge-crimson", children: [_jsx("span", { className: "live-dot" }), donors.filter((d) => d.is_live_gps).length, " ", t("mapLiveGpsDonors")] }), _jsxs("span", { className: "badge-emerald", children: ["+ ", facilities.length, " ", t("mapVerifiedBanks")] }), _jsx("span", { className: "badge-neutral", children: engine === "google"
                                    ? "Google Maps JS Live"
                                    : engine === "leaflet"
                                        ? t("mapLiveInteractive")
                                        : t("mapInitializing") })] }), _jsxs("div", { style: { display: "flex", gap: 6, alignItems: "center" }, role: "group", "aria-label": "Map style", children: [_jsx("button", { type: "button", className: "glass-pill", onClick: onCenterMyLocation, disabled: locating, children: _jsx("span", { children: locating ? t("mapLocating") : "◎ " + t("mapUseGps") }) })] })] }), _jsxs("div", { className: "glass-card", style: {
                    position: "relative",
                    width: "100%",
                    height: 450,
                    overflow: "hidden",
                    padding: 0,
                }, children: [_jsx("div", { ref: containerRef, style: { width: "100%", height: "100%" } }), engine === "error" && (_jsxs("div", { style: {
                            position: "absolute",
                            inset: 0,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            background: "#1e0808",
                            padding: 24,
                            textAlign: "center",
                            color: "var(--muted)",
                        }, children: [t("mapTilesError")] })), selectedPin && (_jsx("div", { className: "glass-card", style: {
                            position: "absolute",
                            left: 16,
                            right: 16,
                            bottom: 16,
                            maxWidth: 460,
                            padding: 18,
                            zIndex: 500,
                            background: "rgba(30,8,8,0.96)",
                        }, children: _jsxs("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }, children: [selectedPin.type === "donor" && (_jsxs("div", { children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }, children: [_jsx("span", { className: "badge-crimson", children: selectedPin.item.blood_group }), selectedPin.item.is_live_gps ? (_jsxs("span", { className: "badge-emerald", children: [_jsx("span", { className: "live-dot-emerald" }), " Live GPS Shared"] })) : (_jsx("span", { className: "badge-neutral", children: "Area Centroid" })), selectedPin.item.distance_km != null && (_jsxs("span", { className: "badge-neutral", children: [selectedPin.item.distance_km, " km away"] }))] }), _jsx("h4", { style: { margin: "8px 0 4px", fontSize: 16 }, children: selectedPin.item.full_name || `Donor #${selectedPin.item.donor_id}` }), _jsxs("p", { style: { margin: 0, fontSize: 13, color: "var(--muted)" }, children: ["Area: ", selectedPin.item.location_name || "Dhaka", ", Reliability:", " ", _jsxs("strong", { children: [selectedPin.item.reliability_score?.toFixed(2) || "5.00", "/5"] }), " (", selectedPin.item.completed_donations || 0, " donations)"] }), _jsx("p", { style: { margin: "4px 0 12px", fontSize: 12.5, color: "var(--muted)" }, children: selectedPin.item.phone
                                                ? `Consented Phone: ${selectedPin.item.phone}`
                                                : "Phone protected by PDPA 2026 consent. Send a blood request to coordinate." }), _jsxs("div", { style: { display: "flex", gap: 8, flexWrap: "wrap" }, children: [_jsx("button", { type: "button", className: "glass-btn-red", style: { height: 38, padding: "0 18px", fontSize: 13 }, onClick: () => onSelectDonorForRequest(selectedPin.item), children: _jsx("span", { children: "Request Blood from Donor \u2192" }) }), selectedPin.item.live_latitude != null && selectedPin.item.live_longitude != null && (_jsx("a", { href: `https://www.google.com/maps/search/?api=1&query=${selectedPin.item.live_latitude},${selectedPin.item.live_longitude}`, target: "_blank", rel: "noreferrer", className: "glass-pill", style: { textDecoration: "none" }, children: _jsx("span", { children: "Google Maps \u2197" }) }))] })] })), selectedPin.type === "facility" && (_jsxs("div", { children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }, children: [_jsx("span", { className: "badge-emerald", children: "Verified Blood Bank" }), selectedPin.item.distance_km != null && (_jsxs("span", { className: "badge-neutral", children: [selectedPin.item.distance_km, " km away"] }))] }), _jsx("h4", { style: { margin: "8px 0 4px", fontSize: 16 }, children: selectedPin.item.facility_name }), _jsxs("p", { style: { margin: "0 0 8px", fontSize: 13, color: "var(--muted)" }, children: [selectedPin.item.address, selectedPin.item.contact_phone ? `, ${selectedPin.item.contact_phone}` : ""] }), selectedPin.item.inventory && selectedPin.item.inventory.length > 0 && (_jsx("div", { style: { display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }, children: selectedPin.item.inventory.slice(0, 6).map((inv) => (_jsxs("span", { className: "badge-crimson", style: { fontSize: 11.5 }, children: [inv.blood_group, " (", inv.available_units, "u, ", componentLabel(inv.component), ")"] }, inv.inventory_id))) })), selectedPin.item.latitude != null && selectedPin.item.longitude != null && (_jsx("a", { href: `https://www.google.com/maps/dir/?api=1&destination=${selectedPin.item.latitude},${selectedPin.item.longitude}`, target: "_blank", rel: "noreferrer", className: "glass-btn-emerald", style: { height: 36, padding: "0 16px", textDecoration: "none", fontSize: 12.5 }, children: _jsx("span", { children: "Open Google Maps Directions \u2197" }) }))] })), selectedPin.type === "request" && (_jsxs("div", { children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 8 }, children: [_jsxs("span", { className: "badge-crimson", children: [selectedPin.item.urgency.toUpperCase(), ", ", selectedPin.item.blood_group] }), _jsxs("span", { className: "badge-neutral", children: [selectedPin.item.units_requested, " unit(s) ", componentLabel(selectedPin.item.component)] })] }), _jsxs("h4", { style: { margin: "8px 0 4px", fontSize: 15.5 }, children: ["Open Request in ", selectedPin.item.location_name || "Dhaka"] }), _jsx("p", { style: { margin: "0 0 6px", fontSize: 13, color: "var(--muted)" }, children: selectedPin.item.details || "Open blood coordination request." }), _jsxs("p", { style: { margin: 0, fontSize: 12, color: "var(--muted)" }, children: ["Needed by: ", formatTimestamp(selectedPin.item.needed_by)] })] })), _jsx("button", { type: "button", className: "glass-pill", style: { height: 30, padding: "0 10px", fontSize: 12 }, onClick: () => setSelectedPin(null), children: _jsx("span", { children: "\u2715" }) })] }) }))] })] }));
}
