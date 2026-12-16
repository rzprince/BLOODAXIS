// BLOODAXIS video hero.
// Language comes from the shared provider (lib/i18n), so the toggle in the
// top bar switches the whole page, not just this hero. Bangla is the
// default language. The right side shows only the supplied emblem,
// large and transparent on the dark hero, with a soft radial glow behind
// it. No light card, no white background anywhere behind the logo.
"use client";

import { useEffect, useRef, useState } from "react";
import { useLang } from "@/lib/i18n";
import { BLOOD_GROUPS } from "@/lib/api";
import Icon from "@/components/Icon";

export default function VideoHero({ onOpenAuth }) {
  const videoRef = useRef(null);
  const [videoFailed, setVideoFailed] = useState(false);
  const { lang, toggleLang, t } = useLang();
  const bn = lang === "bn";

  // The background video always plays: muted + loop + playsInline.
  // React does not reliably apply the muted *attribute* needed for
  // autoplay, so set the property directly once the element exists.
  useEffect(() => {
    const v = videoRef.current;
    if (v) {
      v.muted = true;
      // play() returns a Promise in browsers, but undefined in some
      // environments; guard it so a missing Promise can never break the page.
      const p = v.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => {
          // Autoplay blocked (rare): retry once on first user gesture.
          const retry = () => {
            const r = v.play();
            if (r && typeof r.catch === "function") r.catch(() => {});
          };
          window.addEventListener("pointerdown", retry, { once: true });
        });
      }
    }
  }, []);

  const heroStats = [
    { value: t("heroStatDonorsVal"), label: t("heroStatDonors") },
    { value: t("heroStatFulfilledVal"), label: t("heroStatFulfilled") },
    { value: t("heroStatWaitingVal"), label: t("heroStatWaiting") },
    { value: t("heroStatResponseVal"), label: t("heroStatResponse") },
  ];

  return (
    <section className="video-hero" aria-label="BLOODAXIS introduction">
      <div className="video-hero-media" aria-hidden="true">
        {!videoFailed ? (
          <video
            ref={videoRef}
            className="video-hero-video"
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            poster="/hero-poster.jpg"
            src="/hero.mp4"
            onError={() => setVideoFailed(true)}
          />
        ) : (
          // Poster fallback: the gradient + still image keep the hero intact
          // if the video file cannot load or the browser blocks it.
          // eslint-disable-next-line @next/next/no-img-element
          <img src="/hero-poster.jpg" alt="" className="video-hero-video" />
        )}
        <div className="video-hero-overlay" />
      </div>

      {/* Bottom edge only: soft fade into the next section. */}
      <div className="video-hero-fade" aria-hidden="true" />

      <div className="video-hero-glow" aria-hidden="true">
        <span className="orb orb-red" style={{ top: "-12%", right: "6%" }} />
        <span className="orb orb-green" style={{ bottom: "-18%", left: "30%" }} />
      </div>

      <div className="container-wide video-hero-content">
        <div className="video-hero-topbar">
          <button
            type="button"
            className="video-hero-lang"
            onClick={toggleLang}
            aria-label={bn ? "Switch to English" : "বাংলায় দেখুন"}
          >
            <Icon name="globe" size={16} />
            <span>{t("langToggle")}</span>
          </button>
        </div>

        <div className="video-hero-grid">
          <div className="video-hero-copy">
            <div>
              <h1 className="display-h1 video-hero-title">
                <span className={bn ? "hero-h1-line bn-line" : "hero-h1-line"}>
                  {t("heroLead")}
                </span>
                <span
                  className={
                    bn ? "hero-h1-line bn-line gradient-text" : "hero-h1-line gradient-text"
                  }
                >
                  {t("heroGrad")}
                </span>
              </h1>
              <p className={bn ? "video-hero-alt" : "video-hero-alt bn-text"}>
                {t("heroAlt")}
              </p>
              <p className={bn ? "video-hero-sub bn-text" : "video-hero-sub"}>
                {t("heroIntro")}
              </p>
            </div>
            <div className="video-hero-ctas">
              <button
                type="button"
                className="glass-btn-red"
                onClick={() => onOpenAuth("login")}
              >
                <span>{t("heroCtaFind")}</span>
              </button>
              <button
                type="button"
                className="glass-btn-white"
                onClick={() => onOpenAuth("signup")}
              >
                <span>{t("heroCtaRequest")}</span>
              </button>
            </div>
          </div>

          <div className="hero-emblem-wrap">
            <div className="hero-emblem-glow" aria-hidden="true" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/logo-emblem.png"
              alt={t("heroEmblemAlt")}
              className="hero-emblem"
            />
            <dl className="hero-glass-stats">
              {heroStats.map((s) => (
                <div key={s.label} className="hero-glass-stat">
                  <dt className="sr-only">{s.label}</dt>
                  <dd>
                    <strong>{s.value}</strong>
                    <span>{s.label}</span>
                  </dd>
                </div>
              ))}
            </dl>
            <div className="hero-groups">
              <p className="hero-groups-label">{t("heroGroupsLabel")}</p>
              <div className="hero-chips">
                {BLOOD_GROUPS.map((g) => (
                  <span key={g} className="hero-chip">
                    {g}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
