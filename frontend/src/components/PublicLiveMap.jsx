"use client";

import MiniMap from "@/components/MiniMap";
import { useLang } from "@/lib/i18n";

/*
 * Animated public mini map for the front page.
 *
 * Sample pins around Dhaka so visitors can explore the map before
 * they sign in. Real donor locations are protected by login, so the
 * public map shows the shape of the network, never a real person's
 * live GPS. No real organization names are shown on the markers.
 */
const SAMPLE_DONORS = [
  {
    donor_id: 1,
    full_name: "Donor in Dhanmondi",
    location_id: 1,
    location_name: "Dhanmondi",
    blood_group: "O+",
    availability_status: "available",
    contact_consent: false,
    live_location_opt_in: true,
    live_latitude: 23.744,
    live_longitude: 90.379,
    is_live_gps: true,
    reliability_score: 4.95,
    completed_donations: 6,
    profile_verified: true,
    profile_updated_at: "",
  },
  {
    donor_id: 2,
    full_name: "Donor in Mohammadpur",
    location_id: 2,
    location_name: "Mohammadpur",
    blood_group: "A+",
    availability_status: "available",
    contact_consent: false,
    live_location_opt_in: true,
    live_latitude: 23.769,
    live_longitude: 90.352,
    is_live_gps: true,
    reliability_score: 4.9,
    completed_donations: 4,
    profile_verified: true,
    profile_updated_at: "",
  },
  {
    donor_id: 3,
    full_name: "Donor in Uttara",
    location_id: 3,
    location_name: "Uttara",
    blood_group: "AB+",
    availability_status: "available",
    contact_consent: false,
    live_location_opt_in: true,
    live_latitude: 23.8742,
    live_longitude: 90.391,
    is_live_gps: true,
    reliability_score: 5.0,
    completed_donations: 5,
    profile_verified: true,
    profile_updated_at: "",
  },
  {
    donor_id: 4,
    full_name: "Donor in Mirpur",
    location_id: 4,
    location_name: "Mirpur",
    blood_group: "O-",
    availability_status: "available",
    contact_consent: false,
    live_location_opt_in: true,
    live_latitude: 23.806,
    live_longitude: 90.36,
    is_live_gps: true,
    reliability_score: 4.98,
    completed_donations: 8,
    profile_verified: true,
    profile_updated_at: "",
  },
];

const SAMPLE_FACILITIES = [
  {
    facility_id: 1,
    organization_id: 1,
    location_id: 1,
    location_name: "Shahbagh",
    facility_name: "Blood bank in Shahbagh",
    address: "Shahbagh, Dhaka",
    latitude: 23.7259,
    longitude: 90.3976,
    is_active: true,
  },
  {
    facility_id: 2,
    organization_id: 2,
    location_id: 2,
    location_name: "Mohammadpur",
    facility_name: "Blood bank in Mohammadpur",
    address: "Mohammadpur, Dhaka",
    latitude: 23.7562,
    longitude: 90.3654,
    is_active: true,
  },
  {
    facility_id: 3,
    organization_id: 3,
    location_id: 3,
    location_name: "Tejgaon",
    facility_name: "Blood bank in Tejgaon",
    address: "Tejgaon, Dhaka",
    latitude: 23.761,
    longitude: 90.3937,
    is_active: true,
  },
  {
    facility_id: 4,
    organization_id: 4,
    location_id: 4,
    location_name: "Panchlaish, Chattogram",
    facility_name: "Blood bank in Chattogram",
    address: "Panchlaish, Chattogram",
    latitude: 22.3591,
    longitude: 91.8308,
    is_active: true,
  },
];

const SAMPLE_REQUESTS = [
  {
    request_id: 1,
    requester_id: 0,
    location_id: 1,
    location_name: "Lalbagh",
    blood_group: "O+",
    component: "packed_red_cells",
    units_requested: 2,
    urgency: "urgent",
    needed_by: "",
    request_status: "open",
    latitude: 23.714,
    longitude: 90.379,
    created_at: "",
  },
  {
    request_id: 2,
    requester_id: 0,
    location_id: 2,
    location_name: "Banani",
    blood_group: "A+",
    component: "platelets",
    units_requested: 1,
    urgency: "routine",
    needed_by: "",
    request_status: "open",
    latitude: 23.7937,
    longitude: 90.4043,
    created_at: "",
  },
];

export default function PublicLiveMap({ onOpenAuth }) {
  const { lang, t } = useLang();
  const bn = lang === "bn";
  return (
    <div className="map-showcase public-map">
      <div className="map-showcase-inner">
        <div className="map-showcase-head">
          <div>
            <h3>
              <span className="live-dot" /> {t("previewTitle")}
            </h3>
            <p className={bn ? "bn-text" : undefined}>
              {t("previewNote")}
            </p>
          </div>
        </div>

        <MiniMap
          donors={SAMPLE_DONORS}
          facilities={SAMPLE_FACILITIES}
          requests={SAMPLE_REQUESTS}
          height={380}
          title={t("mapWidgetTitle")}
        />

        <p className={bn ? "bn-text" : undefined} style={{ margin: 0, fontSize: 12.5, color: "var(--muted)", lineHeight: 1.6 }}>
          {t("previewProtect")}
        </p>

        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <button type="button" className="glass-btn-red" onClick={() => onOpenAuth("signup")}>
            <span>{t("gateCreate")} →</span>
          </button>
          <button type="button" className="glass-btn-white" onClick={() => onOpenAuth("login")}>
            <span>{t("gateSignIn")}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
