"use client";

import { useEffect, useState } from "react";
import DashboardWorkspace from "@/components/DashboardWorkspace";
import VideoHero from "@/components/VideoHero";
import PublicLiveMap from "@/components/PublicLiveMap";
import Icon from "@/components/Icon";
import { LanguageProvider, useLang } from "@/lib/i18n";
import {
  apiRequest,
  logout,
  BLOOD_GROUPS,
} from "@/lib/api";
import { clearSession } from "@/lib/session";

const STORAGE_KEY = "bloodaxis_session_v2";

// Feature and impact cards read their strings from the shared copy
// (lib/copy.js) through the language provider, so the language toggle
// switches every string on the page. Keys, not hardcoded text.
const FEATURES = [
  { icon: "shield", tone: "feature-icon-red", titleKey: "feat1Title", bodyKey: "feat1Body" },
  { icon: "pin", tone: "feature-icon-green", titleKey: "feat2Title", bodyKey: "feat2Body" },
  { icon: "bank", tone: "feature-icon-amber", titleKey: "feat3Title", bodyKey: "feat3Body" },
  { icon: "broadcast", tone: "feature-icon-rose", titleKey: "feat4Title", bodyKey: "feat4Body" },
  { icon: "badge", tone: "feature-icon-red", titleKey: "feat5Title", bodyKey: "feat5Body" },
  { icon: "lock", tone: "feature-icon-green", titleKey: "feat6Title", bodyKey: "feat6Body" },
];

const IMPACT = [
  { icon: "bolt", tone: "feature-icon-red", titleKey: "impact1Title", bodyKey: "impact1Body" },
  { icon: "phone", tone: "feature-icon-green", titleKey: "impact2Title", bodyKey: "impact2Body" },
  { icon: "checkCircle", tone: "feature-icon-amber", titleKey: "impact3Title", bodyKey: "impact3Body" },
];

// The three steps, in order. Rendered as a connected timeline (see below).
const HOW_STEPS = [
  { tone: "", titleKey: "how1Title", bodyKey: "how1Body" },
  { tone: "how-node-green", titleKey: "how2Title", bodyKey: "how2Body" },
  { tone: "", titleKey: "how3Title", bodyKey: "how3Body" },
];

function BloodAxisHomePage() {
  const { lang, t } = useLang();
  const bn = lang === "bn";

  // Prevents browser extensions (e.g., bis_skin_checked="1") from causing SSR hydration mismatches
  const [mounted, setMounted] = useState(false);

  const [session, setSession] = useState(null);
  const [authModal, setAuthModal] = useState(null);
  const [locations, setLocations] = useState([]);

  // Auth form fields
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("member");
  const [bloodGroup, setBloodGroup] = useState("O+");
  const [locationId, setLocationId] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setMounted(true);

    // Load Bangladesh locations for signup selector
    apiRequest("/locations")
      .then((res) => {
        const upazilas = (res.locations || []).filter((l) => l.location_level === "upazila");
        setLocations(upazilas);
        if (upazilas.length > 0) setLocationId(upazilas[0].location_id);
      })
      .catch(() => {});

    // Restore active session cleanly if present
    try {
      const raw = window.sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.token) {
          apiRequest("/auth/me", {}, parsed.token)
            .then((me) => setSession({ token: parsed.token, refresh_token: parsed.refresh_token, user: me.user }))
            .catch(() => window.sessionStorage.removeItem(STORAGE_KEY));
        }
      }
    } catch {
      // Ignore storage read issues
    }
  }, []);

  // Reveal on scroll for the public sections below the video hero.
  // Runs after the sections render (mounted/session), and a safety timer
  // reveals every section 1.2s after mount so content can never stay
  // invisible if the observer never fires.
  useEffect(() => {
    if (!mounted) return;
    const revealAll = () => {
      document.querySelectorAll(".reveal").forEach((el) => el.classList.add("reveal-visible"));
    };
    const safety = window.setTimeout(revealAll, 1200);
    const els = Array.from(document.querySelectorAll(".reveal"));
    if (typeof IntersectionObserver === "undefined" || els.length === 0) {
      return () => window.clearTimeout(safety);
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("reveal-visible");
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12 }
    );
    els.forEach((el) => io.observe(el));
    return () => {
      window.clearTimeout(safety);
      io.disconnect();
    };
  }, [mounted, session]);

  const jumpTo = (id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth" });
  };

  const handleSignOut = () => {
    // Best effort: revoke refresh tokens server side, then clear local state.
    if (session?.token) {
      logout(session.token).catch(() => {});
    }
    clearSession();
    setSession(null);
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    if (!authModal) return;
    setErrorMsg("");
    setSubmitting(true);
    try {
      const endpoint = authModal === "signup" ? "/auth/register" : "/auth/login";
      const payload =
        authModal === "signup"
          ? {
              full_name: fullName,
              email,
              phone: phone.trim() || null,
              password,
              role,
              blood_group: bloodGroup,
              location_id: locationId || null,
            }
          : { email, password };

      const data = await apiRequest(endpoint, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      setSession(data);
      setAuthModal(null);
    } catch (err) {
      // Show a human, localised message. The server detail is not shown
      // raw because it is English only and often reads like an error code.
      setErrorMsg(authModal === "signup" ? t("authRegisterError") : t("authSignInError"));
    } finally {
      setSubmitting(false);
    }
  };

  // Quick sign in fillers set only the email. The password is never in code.
  const fillAccount = (accountEmail) => {
    setAuthModal("login");
    setEmail(accountEmail);
    setPassword("");
    setErrorMsg("");
  };

  // Blank dark frame during SSR and initial client mount. Zero hydration errors.
  if (!mounted) {
    return <div style={{ minHeight: "100vh", width: "100%", background: "#150404" }} />;
  }

  // Signed in full stack workspace
  if (session) {
    return (
      <DashboardWorkspace
        token={session.token}
        user={session.user}
        onSignOut={handleSignOut}
      />
    );
  }

  // Public visitor experience: video hero, live map, then the product story
  return (
    <>
      <VideoHero
        onOpenAuth={(m) => {
          setErrorMsg("");
          setAuthModal(m);
        }}
      />
      <main>
        <div className="band band-crimson">
          <span className="orb orb-red" style={{ top: "4%", left: "-8%" }} />
          <span className="orb orb-green" style={{ bottom: "2%", right: "-6%" }} />
          <div className="dot-grid" aria-hidden="true" />
          <div className="container">
            <section id="sec-map" className="section reveal">
              <h2 className="display-h2">
                {t("mapHeadingA")} <span className="gradient-text">{t("mapHeadingB")}</span>
              </h2>
              <p className={bn ? "section-lede bn-text" : "section-lede"}>
                {t("mapLede")}
              </p>
              <div style={{ marginTop: 24 }}>
                <PublicLiveMap
                  onOpenAuth={(m) => {
                    setErrorMsg("");
                    setAuthModal(m);
                  }}
                />
              </div>
            </section>
          </div>
        </div>

        <div className="band band-plum">
          <span className="orb orb-rose" style={{ top: "10%", right: "-4%" }} />
          <span className="orb orb-red" style={{ bottom: "0%", left: "-6%" }} />
          <div className="container">
            <section id="sec-what" className="section section-compact reveal">
              <h2 className="display-h2">
                {t("whatHeadingA")} <span className="gradient-text">{t("whatHeadingB")}</span>
              </h2>
              <p className={bn ? "section-lede bn-text" : "section-lede"}>
                {t("whatLede")}
              </p>
              {/* Editorial bento: the lead card spans wide with a large
                  icon and index number, the rest fill the grid, and the
                  last card runs full width as a closing strip. Same six
                  features and copy as before, only the presentation is
                  new, so this section reads differently from the steps
                  timeline below it. */}
              <div className="bento-grid">
                {FEATURES.map((f, i) => (
                  <article
                    key={f.titleKey}
                    className={`glass-card feature-card bento-card${i === 0 ? " bento-featured" : ""}${i === FEATURES.length - 1 ? " bento-wide" : ""}`}
                  >
                    <span className="bento-num" aria-hidden="true">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className={`feature-icon ${f.tone}`} aria-hidden="true">
                      <Icon name={f.icon} size={i === 0 ? 30 : 24} />
                    </span>
                    <h3>{t(f.titleKey)}</h3>
                    <p className={bn ? "bn-text" : undefined}>{t(f.bodyKey)}</p>
                  </article>
                ))}
              </div>
            </section>
          </div>
        </div>

        <div className="band band-crimson">
          <span className="orb orb-green" style={{ top: "6%", left: "-5%" }} />
          <span className="orb orb-gold" style={{ bottom: "4%", right: "-4%" }} />
          <div className="dot-grid" aria-hidden="true" />
          <div className="container">
            <section id="sec-how" className="section section-compact reveal">
              <h2 className="display-h2">
                {t("howHeadingA")} <span className="gradient-text">{t("howHeadingB")}</span> {t("howHeadingC")}
              </h2>
              <p className={bn ? "section-lede bn-text" : "section-lede"}>
                {t("howLede")}
              </p>
              {/* Connected timeline: one progress line runs behind three
                  numbered nodes, one per step. Same three steps and copy
                  as before, only the presentation is new. */}
              <div className="how-timeline">
                <div className="how-line" aria-hidden="true" />
                {HOW_STEPS.map((s, i) => (
                  <article key={s.titleKey} className="glass-card feature-card how-step">
                    <span className={`how-node ${s.tone}`} aria-hidden="true">
                      {i + 1}
                    </span>
                    <h3>{t(s.titleKey)}</h3>
                    <p className={bn ? "bn-text" : undefined}>{t(s.bodyKey)}</p>
                  </article>
                ))}
              </div>
            </section>
          </div>
        </div>

        <div className="band band-emerald">
          <span className="orb orb-green" style={{ top: "8%", right: "-5%" }} />
          <span className="orb orb-red" style={{ bottom: "2%", left: "-6%" }} />
          <div className="container">
            <section id="sec-impact" className="section section-compact reveal">
              <h2 className="display-h2">
                {t("impactHeadingA")} <span className="gradient-text-green">{t("impactHeadingB")}</span>
              </h2>
              <p className={bn ? "section-lede bn-text" : "section-lede"}>
                {t("impactLede")}
              </p>
              <div className="feature-grid">
                {IMPACT.map((f) => (
                  <article key={f.titleKey} className="glass-card feature-card">
                    <span className={`feature-icon ${f.tone}`} aria-hidden="true">
                      <Icon name={f.icon} size={24} />
                    </span>
                    <h3>{t(f.titleKey)}</h3>
                    <p className={bn ? "bn-text" : undefined}>{t(f.bodyKey)}</p>
                  </article>
                ))}
              </div>
            </section>
          </div>
        </div>

        <div className="band band-crimson">
          <span className="orb orb-red" style={{ top: "12%", left: "-6%" }} />
          <div className="container">
            <section id="sec-map-gate" className="section section-compact reveal">
              <div className="glass-card" style={{ padding: "42px 28px", textAlign: "center" }}>
                <span className="badge-crimson" style={{ marginBottom: 12 }}>
                  <span className="live-dot" /> {t("gateBadge")}
                </span>
                <h2 style={{ margin: "6px 0 10px", fontSize: "clamp(22px, 2.6vw, 28px)", fontWeight: 800, textAlign: "center" }}>
                  {t("gateHeading")}
                </h2>
                <p className={bn ? "bn-text" : undefined} style={{ margin: "0 auto 24px", maxWidth: 560, color: "var(--muted)", fontSize: 14.5, lineHeight: 1.7 }}>
                  {t("gateText")}
                </p>
                <div style={{ display: "flex", justifyContent: "center", gap: 12, flexWrap: "wrap" }}>
                  <button type="button" className="glass-btn-red" onClick={() => setAuthModal("signup")}>
                    <span>{t("gateCreate")} →</span>
                  </button>
                  <button type="button" className="glass-btn-white" onClick={() => setAuthModal("login")}>
                    <span>{t("gateSignIn")}</span>
                  </button>
                </div>
              </div>
            </section>
          </div>
        </div>
      </main>

      <footer className="site-footer">
        <video
          className="site-footer-video"
          src="/hero.mp4"
          autoPlay
          muted
          loop
          playsInline
          aria-hidden="true"
        />
        <div className="site-footer-overlay" aria-hidden="true" />
        <div className="site-footer-line" aria-hidden="true" />
        <div className="container">
          <div className="site-footer-inner">
            <div className="site-footer-brand">
              <div className="site-footer-brandmark">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/brand/logo-emblem.png" alt="BLOODAXIS" />
                <span className="site-footer-wordmark">BLOODAXIS</span>
              </div>
              <p className={bn ? "bn-text" : undefined}>
                {t("footerTagline")}
              </p>
            </div>
            <nav aria-label="Footer">
              <h4>{t("footerExplore")}</h4>
              <div className="site-footer-links">
                <button type="button" onClick={() => jumpTo("sec-map")}>{t("footerMapLink")}</button>
                <button type="button" onClick={() => jumpTo("sec-what")}>{t("footerWhatLink")}</button>
                <button type="button" onClick={() => jumpTo("sec-how")}>{t("footerHowLink")}</button>
              </div>
            </nav>
            <div>
              <h4>{t("footerNetwork")}</h4>
              <div className="site-footer-stat"><span>{t("footerLiveDonors")}</span><strong>5</strong></div>
              <div className="site-footer-stat"><span>{t("footerOpenRequests")}</span><strong>2</strong></div>
              <div className="site-footer-stat"><span>{t("footerVerifiedFacilities")}</span><strong>4</strong></div>
              <div className="site-footer-stat"><span>{t("footerDistricts")}</span><strong>64</strong></div>
            </div>
            <div>
              <h4>{t("footerGroups")}</h4>
              <div className="site-footer-chips">
                {BLOOD_GROUPS.map((g) => (
                  <span key={g} className="hero-chip">{g}</span>
                ))}
              </div>
              <p className={bn ? "bn-text" : undefined} style={{ margin: "12px 0 0", fontSize: 12.5, color: "var(--muted)", lineHeight: 1.6 }}>
                {t("footerGroupsNote")}
              </p>
              <div style={{ marginTop: 16 }}>
                <button type="button" className="glass-btn-red" onClick={() => setAuthModal("signup")}>
                  <span>{t("footerCreateAccount")} →</span>
                </button>
              </div>
            </div>
          </div>
          <div className="site-footer-bottom">
            <span>{t("footerBottom")}</span>
          </div>
        </div>
      </footer>

      {/* Sign In / Create Account Modal */}
      {authModal && (
        <div
          className="auth-modal-backdrop"
          onClick={() => setAuthModal(null)}
        >
          <form
            className="glass-card auth-modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleAuthSubmit}
          >
            <div className="auth-logo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/logo-emblem.png" alt="BLOODAXIS" />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0, fontSize: 20 }}>
                {authModal === "signup" ? t("authTitleSignup") : t("authTitleLogin")}
              </h3>
              <button
                type="button"
                className="glass-pill"
                aria-label={t("authClose")}
                style={{ minHeight: 30, padding: "0 10px" }}
                onClick={() => setAuthModal(null)}
              >
                <span aria-hidden="true">✕</span>
              </button>
            </div>

            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className={`glass-pill ${authModal === "signup" ? "glass-pill-active" : ""}`}
                style={{ flex: 1 }}
                onClick={() => { setAuthModal("signup"); setErrorMsg(""); }}
              >
                <span>{t("authTabCreate")}</span>
              </button>
              <button
                type="button"
                className={`glass-pill ${authModal === "login" ? "glass-pill-active" : ""}`}
                style={{ flex: 1 }}
                onClick={() => { setAuthModal("login"); setErrorMsg(""); }}
              >
                <span>{t("authTabSignIn")}</span>
              </button>
            </div>

            {authModal === "signup" && (
              <>
                <input
                  required
                  className="glass-input"
                  placeholder={t("authNamePh")}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <select className="glass-input" value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)}>
                    {BLOOD_GROUPS.map((bg) => <option key={bg} value={bg}>{bg}</option>)}
                  </select>
                  <select className="glass-input" value={locationId} onChange={(e) => setLocationId(Number(e.target.value))}>
                    {locations.length === 0 ? (
                      <option value={0}>{t("authLocationFallback")}</option>
                    ) : (
                      locations.map((loc) => (
                        <option key={loc.location_id} value={loc.location_id}>{loc.location_name}</option>
                      ))
                    )}
                  </select>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <input
                    className="glass-input"
                    placeholder={t("authPhonePh")}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                  <select className="glass-input" value={role} onChange={(e) => setRole(e.target.value)}>
                    <option value="member">{t("authRoleDonor")}</option>
                    <option value="organization_staff">{t("authRoleStaff")}</option>
                  </select>
                </div>
              </>
            )}

            <input
              required
              type="email"
              className="glass-input"
              placeholder={t("authEmailPh")}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <input
              required
              type="password"
              minLength={8}
              className="glass-input"
              placeholder={t("authPasswordPh")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            {errorMsg && (
              <div className={bn ? "bn-text" : undefined} style={{ color: "var(--logo-red-core)", fontSize: 13, fontWeight: 600 }}>
                {errorMsg}
              </div>
            )}

            <button type="submit" className="glass-btn-red" disabled={submitting}>
              <span>
                {submitting
                  ? t("authSubmitting")
                  : authModal === "signup"
                    ? `${t("authSubmitSignup")} →`
                    : `${t("authSubmitLogin")} →`}
              </span>
            </button>

            {/* Quick sign in: fills only the email. The password is never in code. */}
            <div style={{ marginTop: 6, paddingTop: 12, borderTop: "1px solid rgba(144,0,1,0.10)" }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: "var(--muted)", marginBottom: 8 }}>
                {t("authQuickTitle")}
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button type="button" className="glass-pill" style={{ minHeight: 30, fontSize: 11.5 }} onClick={() => fillAccount("donor.dhanmondi@bloodaxis.org")}>
                  <span>{t("authQuickDonor")}</span>
                </button>
                <button type="button" className="glass-pill" style={{ minHeight: 30, fontSize: 11.5 }} onClick={() => fillAccount("staff@dmc-bloodbank.org")}>
                  <span>{t("authQuickStaff")}</span>
                </button>
                <button type="button" className="glass-pill" style={{ minHeight: 30, fontSize: 11.5 }} onClick={() => fillAccount("admin@bloodaxis.org")}>
                  <span>{t("authQuickAdmin")}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </>
  );
}

// The language provider wraps the whole page, so the toggle switches every
// string: hero, sections, footer and the auth modal. Bangla is the default.
export default function BloodAxisHomePageWithLanguage() {
  return (
    <LanguageProvider>
      <BloodAxisHomePage />
    </LanguageProvider>
  );
}
