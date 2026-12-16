"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from "react";
import { useLang } from "@/lib/i18n";
const DHAKA = { lat: 23.7461, lng: 90.3842 };
// Free, no-API-key tile sources. One map only: Esri World Imagery
// (real aerial photos, sharp to street zoom, the same base the
// BoponX project uses) with the Esri Reference Boundaries and Places
// overlay on top so streets and area names stay readable.
// OpenStreetMap standard is the automatic fallback if Esri fails.
const ESRI_WORLD_IMAGERY = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const ESRI_BOUNDARIES = "https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}";
const OSM_STANDARD = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
export default function MiniMap({ donors = [], facilities = [], requests = [], center, zoom = 12, height = 260, title, onFullMap, }) {
    const { t } = useLang();
    const containerRef = useRef(null);
    const mapRef = useRef(null);
    const tileLayerRef = useRef(null);
    const overlayLayerRef = useRef(null);
    const [status, setStatus] = useState("loading");
    const [tileSource, setTileSource] = useState("esri");
    useEffect(() => {
        let cancelled = false;
        let map = null;
        let usingFallback = false;
        let errorCount = 0;
        async function init() {
            if (!containerRef.current)
                return;
            try {
                // Dynamic import: Leaflet touches `window` at import time, so it
                // must never be evaluated during server rendering.
                const L = await import("leaflet");
                await import("leaflet/dist/leaflet.css");
                if (cancelled || !containerRef.current)
                    return;
                const liveDonor = donors.find((d) => d.live_latitude != null && d.live_longitude != null);
                const firstPoint = {
                    lat: center?.lat ?? liveDonor?.live_latitude ?? DHAKA.lat,
                    lng: center?.lng ?? liveDonor?.live_longitude ?? DHAKA.lng,
                };
                map = L.map(containerRef.current, {
                    center: [firstPoint.lat, firstPoint.lng],
                    zoom,
                    zoomControl: true,
                    scrollWheelZoom: false,
                    attributionControl: true,
                });
                mapRef.current = map;
                // One base layer: Esri World Imagery plus the Esri
                // Boundaries and Places overlay (streets and area
                // names on top of the aerial photo). If Esri is
                // unreachable, swap once to OpenStreetMap tiles.
                const addBase = (url, attribution) => {
                    const tl = L.tileLayer(url, { attribution, maxZoom: 19 });
                    tl.on("tileerror", () => {
                        errorCount += 1;
                        if (errorCount < 3 || !map || usingFallback)
                            return;
                        usingFallback = true;
                        setTileSource("osm");
                        loadBase();
                    });
                    tl.on("tileload", () => {
                        if (!cancelled)
                            setStatus("ready");
                    });
                    tl.addTo(map);
                    tileLayerRef.current = tl;
                };
                const loadBase = () => {
                    if (!map)
                        return;
                    errorCount = 0;
                    if (tileLayerRef.current) {
                        map.removeLayer(tileLayerRef.current);
                        tileLayerRef.current = null;
                    }
                    if (overlayLayerRef.current) {
                        map.removeLayer(overlayLayerRef.current);
                        overlayLayerRef.current = null;
                    }
                    if (usingFallback) {
                        addBase(OSM_STANDARD, "&copy; OpenStreetMap contributors");
                    }
                    else {
                        addBase(ESRI_WORLD_IMAGERY, "Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community");
                        const overlay = L.tileLayer(ESRI_BOUNDARIES, { attribution: "Esri, HERE, Garmin, FAO, NOAA, USGS", maxZoom: 19 });
                        overlay.addTo(map);
                        overlayLayerRef.current = overlay;
                    }
                };
                loadBase();
                const group = L.layerGroup().addTo(map);
                donors.slice(0, 60).forEach((d) => {
                    if (d.live_latitude == null || d.live_longitude == null)
                        return;
                    const icon = L.divIcon({
                        className: "",
                        html: `<div class="bloodaxis-pin-donor"><span>${d.blood_group}</span></div>`,
                        iconSize: [38, 38],
                        iconAnchor: [19, 38],
                    });
                    L.marker([d.live_latitude, d.live_longitude], { icon })
                        .bindTooltip(`${d.full_name || "Donor"} (${d.blood_group})`, { direction: "top" })
                        .addTo(group);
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
                    L.marker([f.latitude, f.longitude], { icon })
                        .bindTooltip(f.facility_name, { direction: "top" })
                        .addTo(group);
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
                    L.marker([req.latitude, req.longitude], { icon })
                        .bindTooltip(`Open request: ${req.blood_group}`, { direction: "top" })
                        .addTo(group);
                });
                // If no tile ever loads (offline), say so instead of a blank box.
                window.setTimeout(() => {
                    if (!cancelled && errorCount >= 3)
                        setStatus("offline");
                }, 9000);
            }
            catch {
                if (!cancelled)
                    setStatus("offline");
            }
        }
        init();
        return () => {
            cancelled = true;
            if (map)
                map.remove();
            mapRef.current = null;
            tileLayerRef.current = null;
            overlayLayerRef.current = null;
        };
        // Rebuild only when the data set changes identity; centre/zoom are
        // stable for a given placement.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [donors, facilities, requests]);
    return (_jsxs("div", { className: "minimap", children: [_jsxs("div", { className: "minimap-head", children: [_jsxs("span", { className: "minimap-title", children: [_jsx("span", { className: "live-dot" }), " ", title ?? t("previewTitle")] }), _jsx("span", { className: "minimap-source", children: status === "offline" ? t("miniOffline") : tileSource === "esri" ? "Esri World Imagery" : "OpenStreetMap" }), onFullMap && (_jsx("button", { type: "button", className: "glass-pill minimap-full", onClick: onFullMap, children: _jsx("span", { children: t("miniFullMap") + " \u2192" }) }))] }), _jsxs("div", { className: "minimap-canvas", style: { height }, children: [_jsx("div", { ref: containerRef, className: "minimap-leaflet" }), status === "loading" && (_jsx("div", { className: "minimap-overlay", children: _jsx("span", { children: t("miniLoading") }) })), status === "offline" && (_jsx("div", { className: "minimap-overlay", children: _jsx("span", { children: t("miniOfflineMsg") }) }))] }), _jsxs("div", { className: "minimap-legend", children: [_jsxs("span", { children: [_jsx("i", { className: "minimap-dot minimap-dot-donor" }), " ", t("miniLiveDonor")] }), _jsxs("span", { children: [_jsx("i", { className: "minimap-dot minimap-dot-facility" }), " ", t("miniBloodBank")] }), _jsxs("span", { children: [_jsx("i", { className: "minimap-dot minimap-dot-request" }), " ", t("miniOpenRequest")] })] })] }));
}
