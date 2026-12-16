"use client";

import { useId } from "react";

/* ------------------------------------------------------------------ */
/* Icon set. Two families:                                            */
/*  - RICH: premium layered inline SVGs (gradient fills, inner detail, */
/*    accent colours from the crimson / emerald / gold palette) for    */
/*    the feature and impact tiles. Gradient ids are namespaced with   */
/*    React useId so repeated instances can never collide.             */
/*  - PATHS: the original small stroke set (24x24, currentColor) for  */
/*    the remaining marks (globe toggle, dashboard, auth).             */
/* No external images, no emoji, no new dependency.                    */
/* ------------------------------------------------------------------ */

const RICH = {
  /* 01 — verified donor account: white shield, deep-red check, gold sparkle. */
  shield: (g) => (
    <>
      <defs>
        <linearGradient id={`${g}-body`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#ffe1e1" />
        </linearGradient>
      </defs>
      <path
        d="M12 1.8 19.4 4.9v6.3c0 5.2-3.2 9.1-7.4 10.9-4.2-1.8-7.4-5.7-7.4-10.9V4.9L12 1.8z"
        fill="none" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1.1"
      />
      <path
        d="M12 3.2 18.2 5.8v5.4c0 4.6-2.7 8-6.2 9.5-3.5-1.5-6.2-4.9-6.2-9.5V5.8L12 3.2z"
        fill={`url(#${g}-body)`}
      />
      <path d="M7.6 6.4 12 4.6l4.4 1.8" fill="none" stroke="#ffffff" strokeOpacity="0.9" strokeWidth="1" strokeLinecap="round" />
      <path d="M8.6 12.1l2.4 2.4 4.6-5" fill="none" stroke="#d90429" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M18.6 2.6l.7 1.7 1.7.7-1.7.7-.7 1.7-.7-1.7-1.7-.7 1.7-.7.7-1.7z" fill="#ffd166" />
    </>
  ),

  /* 02 — live location: white pin with a red blood drop, pulse rings. */
  pin: (g) => (
    <>
      <defs>
        <linearGradient id={`${g}-body`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#d9f7e8" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="10" r="10.2" fill="none" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="1" />
      <circle cx="12" cy="10" r="8.4" fill="none" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1" />
      <path
        d="M12 2.6a6.6 6.6 0 0 0-6.6 6.6c0 4.9 6.6 12.2 6.6 12.2s6.6-7.3 6.6-12.2A6.6 6.6 0 0 0 12 2.6z"
        fill={`url(#${g}-body)`}
      />
      <path d="M12 6.4c1.2 1.4 2.1 2.5 2.1 3.6a2.1 2.1 0 1 1-4.2 0c0-1.1.9-2.2 2.1-3.6z" fill="#e50810" />
    </>
  ),

  /* 03 — blood bank stock: white bank with a red drop on the pediment. */
  bank: (g) => (
    <>
      <defs>
        <linearGradient id={`${g}-body`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#fef0c7" />
        </linearGradient>
      </defs>
      <path d="M12 2.8 2.8 8.2h18.4L12 2.8z" fill={`url(#${g}-body)`} />
      <path d="M12 4.2c.7.8 1.2 1.4 1.2 2a1.2 1.2 0 1 1-2.4 0c0-.6.5-1.2 1.2-2z" fill="#e50810" />
      <rect x="4.6" y="10" width="2.4" height="6.4" rx="1" fill="#ffffff" />
      <rect x="10.8" y="10" width="2.4" height="6.4" rx="1" fill="#ffffff" />
      <rect x="17" y="10" width="2.4" height="6.4" rx="1" fill="#ffffff" />
      <rect x="3" y="17.6" width="18" height="2.1" rx="1" fill="#ffffff" />
      <rect x="5.4" y="20.6" width="13.2" height="1.4" rx="0.7" fill="#ffffff" fillOpacity="0.55" />
    </>
  ),

  /* 04 — request broadcast + matching: radiating waves around a heart. */
  broadcast: (g) => (
    <>
      <defs>
        <linearGradient id={`${g}-heart`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#ffe1e1" />
        </linearGradient>
      </defs>
      <path d="M3.4 5.4a10.6 10.6 0 0 0 0 13.2" fill="none" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M20.6 5.4a10.6 10.6 0 0 1 0 13.2" fill="none" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M6.4 8a7 7 0 0 0 0 8" fill="none" stroke="#ffffff" strokeOpacity="0.85" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M17.6 8a7 7 0 0 1 0 8" fill="none" stroke="#ffffff" strokeOpacity="0.85" strokeWidth="1.7" strokeLinecap="round" />
      <g transform="translate(12 12) scale(0.58) translate(-12 -12)">
        <path
          d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
          fill={`url(#${g}-heart)`}
        />
      </g>
      <circle cx="12" cy="11.4" r="1.1" fill="#e50810" />
    </>
  ),

  /* 05 — admin verification: rosette disc with a check and ribbons. */
  badge: (g) => (
    <>
      <defs>
        <linearGradient id={`${g}-disc`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#ffe1e1" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="10" r="9.6" fill="none" stroke="#ffffff" strokeOpacity="0.4" strokeWidth="1" />
      <path d="M9 15.5 8.2 21.6 12 19.6l3.8 2L15 15.5z" fill="#ffffff" fillOpacity="0.9" />
      <circle cx="12" cy="10" r="7.6" fill={`url(#${g}-disc)`} />
      <path d="M8.6 10.1l2.4 2.4 4.6-5" fill="none" stroke="#b91c1c" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),

  /* 06 — consent-based privacy: padlock with a keyhole, depth ring. */
  lock: (g) => (
    <>
      <defs>
        <linearGradient id={`${g}-body`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#d9f7e8" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12.8" r="10.4" fill="none" stroke="#ffffff" strokeOpacity="0.25" strokeWidth="1" />
      <path d="M8.4 11V8a3.6 3.6 0 0 1 7.2 0v3" fill="none" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />
      <rect x="5.4" y="10.6" width="13.2" height="9.6" rx="2.6" fill={`url(#${g}-body)`} />
      <circle cx="12" cy="14.6" r="1.7" fill="#064e3b" />
      <path d="M12 15.9v2.3" stroke="#064e3b" strokeWidth="1.9" strokeLinecap="round" />
    </>
  ),

  /* Impact 1 — fast match in emergencies: solid bolt, gold sparkle, motion strokes. */
  bolt: (g) => (
    <>
      <defs>
        <linearGradient id={`${g}-bolt`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#ffe1e1" />
        </linearGradient>
      </defs>
      <path d="M2.6 6.5h3.2" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M2 10.5h2.6" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M13.2 2.4 4.8 13.6h5.9l-1.2 8 8.6-11.4h-6l1.1-7.8z" fill={`url(#${g}-bolt)`} />
      <path d="M19.4 2.8l.7 1.7 1.7.7-1.7.7-.7 1.7-.7-1.7-1.7-.7 1.7-.7.7-1.7z" fill="#ffd166" />
    </>
  ),

  /* Impact 2 — call the blood bank: solid handset, signal arcs, gold dot. */
  phone: (g) => (
    <>
      <defs>
        <linearGradient id={`${g}-phone`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#d9f7e8" />
        </linearGradient>
      </defs>
      <path d="M14.9 3.1A8 8 0 0 1 21.4 9.6" fill="none" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M14.5 5.6A5.5 5.5 0 0 1 18.9 10" fill="none" stroke="#ffffff" strokeOpacity="0.85" strokeWidth="1.7" strokeLinecap="round" />
      <path
        d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"
        fill={`url(#${g}-phone)`}
      />
      <circle cx="19.8" cy="4.2" r="1.2" fill="#ffd166" />
    </>
  ),

  /* Impact 3 — verified stock: white disc with a deep-amber check, sparkle. */
  checkCircle: (g) => (
    <>
      <defs>
        <linearGradient id={`${g}-disc`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#fef3c7" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="10" fill="none" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="1.2" />
      <circle cx="12" cy="12" r="8" fill={`url(#${g}-disc)`} />
      <path d="M8 12.4l2.7 2.7L16.4 9.2" fill="none" stroke="#b45309" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M18.8 3l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6.6-1.5z" fill="#ffffff" />
    </>
  ),
};

/* Small stroke SVG icon set (24x24, currentColor) for the rest. */
const PATHS = {
  checkCircle: "M22 11.08V12a10 10 0 1 1-5.93-9.14|M22 4L12 14.01l-3-3",
  userPlus:
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2|M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M19 8v6|M22 11h-6",
  refresh:
    "M23 4v6h-6|M1 20v-6h6|M3.51 9a9 9 0 0 1 14.85-3.36L23 10|M1 14l4.64 4.36A9 9 0 0 0 20.49 15",
  heart:
    "M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z",
  drop: "M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z",
  clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z|M12 6v6l4 2",
  users: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2|M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M23 21v-2a4 4 0 0 0-3-3.87|M16 3.13a4 4 0 0 1 0 7.75",
  globe:
    "M22 12a10 10 0 1 0-20 0 10 10 0 0 0 20 0z|M2 12h20|M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z",
};

export default function Icon({ name, size = 22 }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const rich = RICH[name];
  if (rich) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        {rich(uid)}
      </svg>
    );
  }
  const def = PATHS[name] || PATHS.checkCircle;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {def.split("|").map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}
