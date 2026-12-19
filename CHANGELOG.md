# Changelog — BLOODAXIS

## v3.2.9 — 13 Dec 2026 (UI fix round 9: hero bottom / fold transition)
### Fixed
- Hero is a full first screen again: `.video-hero` is `min-height: 100vh` with a `100svh` fallback (the v3.2.8 `min-height: 0` overshot — the hero ended mid-viewport, leaving a dead dark band and the next section's heading half-visible and cropped at the fold). The content is vertically centred inside that height (`align-items: center`), so no dead band sits under the buttons, and the first screen is exactly the hero — complete and balanced. The v3.2.8 column alignment is preserved: both columns still stretch to the same height and each spreads its content top to bottom, so the emblem top lines up with the headline top and the chips row ends on the buttons line.
- Clean fold transition: the hero bottom fade (140px, to `var(--page-bg)`) now lands on exactly the colour the crimson band below starts with, so the join is seamless with no dead dark strip and no hard edge. The next section (`#sec-map`) keeps its 56px top padding and no negative margin anywhere pulls its heading up, so it starts cleanly below the fold. The 640px media query keeps the same full-height hero.
- Kept: white stat text (numbers unchanged), the nine premium icons, the v3.2.7 single map (Esri World Imagery + boundaries overlay, no toggle, no GIBS/NASA/CARTO), Bangla default, language toggle alignment, section gaps and timeline line, video backdrop, emblem, both buttons. No new dependencies; still Leaflet. No page.jsx change was needed: the spacing chain is correct in CSS once the hero is full-height.

## v3.2.8 — 13 Dec 2026 (UI fix round 8: hero alignment, white stat text, premium icons)
### Fixed
- Hero columns aligned: both hero columns now stretch to the same height and each spreads its own content top to bottom, so the emblem top lines up with the headline top and the blood-group chips row ends on the same line as the buttons row. The hero no longer forces an 88vh height, so the dead "Extra Space" band under the buttons is gone; the emblem is a little smaller (340px) and the stat tiles tighter so the right column matches the left column's height. The premium glass language toggle still sits on the same top line as the headline.
- Stat text is white: the four stat numbers and labels (২,০৪৮ সক্রিয় ডোনার / ৬,৯১২ পূরণ হওয়া অনুরোধ / ৩৭ এখন অপেক্ষমাণ অনুরোধ / ১৮ মিনিট প্রথম সাড়ার মধ্যম সময়) are now pure white. The numbers themselves are unchanged.
- Premium icons: the nine feature and impact icons are rebuilt as rich layered inline SVGs with gradient fills, inner detail and accent colours (shield with check and gold sparkle, pin with pulse rings and a blood drop, bank with a drop on the pediment, broadcast waves around a heart, admin rosette with ribbons, padlock with keyhole, bolt with sparkle and motion strokes, handset with signal arcs, verified disc with a deep-amber check), and the icon tiles get a light inner ring, top sheen and soft glow ring. Same meanings, same cards, same copy, same tile sizes. No external images, no emoji.
- Kept: the v3.2.7 single map (Esri World Imagery + boundaries overlay, no toggle, no GIBS/NASA/CARTO), Bangla default, signup proxy and all other v3.2.7 behaviour. No new dependencies; still Leaflet.

## v3.2.7 — 13 Dec 2026 (UI fix round 7: single map, no toggle)
### Fixed
- Single map, no toggle: the Map/Satellite switch is gone from the public mini map and the dashboard live map. On Prince's screen the NASA satellite view rendered black even after the v3.2.6 zoom 9 upscale fix, while the Esri base rendered perfectly, so the two-option map is replaced by one map.
- New single base layer, exactly the BoponX project's base: Esri World Imagery (real satellite photos, sharp to street zoom, free, no key, verified loading at city and street zoom) with the Esri Reference Boundaries and Places overlay on top, so streets and area names stay readable on the satellite view. OpenStreetMap standard stays only as a silent tileerror fallback, never a user-visible option.
- NASA GIBS is gone entirely: the GIBS constant, the satellite layer, the tileerror flip-back logic and the satellite note are removed from both map files, and the toggle labels and satellite note copy keys are removed in both languages. Zero GIBS / NASA / CARTO references remain in frontend/src.
- "Free tiles" line removed: the "বিনামূল্যের টাইল। কোনো API কী লাগে না।" line (copy key miniFreeTiles, both languages) and its use in the mini map legend are deleted.
- Kept: the same 10 pins at their v3.2.6 spread positions, the "লাইভ ডোনার মানচিত্র" widget title bar, the v3.2.6 language-button alignment, section gaps and timeline line, Bangla default, signup proxy and all other v3.2.6 behaviour. No new dependencies; still Leaflet.

## v3.2.6 — 13 Dec 2026 (UI fix round 6: map tiles, satellite toggle, marker spread, toggle alignment, section gaps, timeline line)
### Fixed
- Map base tiles: the CARTO dark tiles rendered blank with an "API KEY REQUIRED" watermark on every tile (CARTO now needs an API key, and the watermark tiles load with HTTP 200 so the old tileerror fallback never fired). The default base layer is now Esri World Dark Gray Base (`https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}`, free, no key, verified loading), in both the public mini map (`MiniMap.jsx`) and the dashboard live map (`LiveBloodMap.jsx`). OpenStreetMap standard stays as the tileerror fallback. All CARTO references and the "CARTO dark" attribution are gone; the "Free tiles. No API key needed." line stays true.
- Satellite toggle was unresponsive (real bug, root-caused): NASA GIBS only publishes tiles up to zoom 9. At zoom 12 the satellite layer requested tiles that do not exist (the server answers 400), the tileerror handler counted 3 failures and flipped the layer straight back to "map", so the toggle looked dead. Both map files now set `maxNativeZoom: 9` on the NASA GIBS layer, so Leaflet fetches zoom 9 tiles and scales them up. Verified in a DOM test: clicking Satellite switches the source label to "NASA Earth satellite", activates the Satellite button, and the tile image requested comes from `gibs.earthdata.nasa.gov`; clicking Map switches back to the Esri base.
- Dhaka markers overlapped: the same 10 sample pins are spread across distinct areas (Dhanmondi, Mohammadpur, Mirpur, Tejgaon, Shahbagh, Lalbagh, Banani, Uttara, Chattogram) with the closest two now 1.94 km apart, so pins no longer sit on top of each other. Same pins, only positions moved; two area labels that did not match the pin names are corrected.
- Language toggle alignment: the premium glass toggle was a row above the headline, top-right but not lined up with the left text. It is now pinned to the same top line as the hero headline (top edge to top edge, both at the 20px content offset), the hero grid is top aligned, and the emblem column gets 56px of top room so the pill never covers the emblem. On screens up to 900px wide it returns to a normal row above the headline.
### Changed
- Section gaps tightened: `.section` padding 76px to 56px, `.section-compact` 56px to 40px, hero bottom padding 56px to 40px, map wrapper margin 32px to 24px, timeline top margin 40px to 28px. Band gradients and the design system are unchanged.
- Timeline progress line is now clearly visible: 3px tall (was 2px) with a stronger red to green gradient (0.95/0.85/0.95 alpha, was 0.75/0.55/0.75) and a soft glow. Node colours are unchanged: node 2 green is the intentional middle-step highlight, nodes 1 and 3 stay red.
### Verified
- `npm run build` passes (11 static pages, home First Load JS 134 kB); `./scripts/check.sh` ALL CHECKS PASSED; production server smoke test HTTP 200 on `/` and `/workspace`, served HTML `lang="bn"` and zero CARTO references; clean Next.js build output contains the Esri template and no CARTO URL.
- React `act()` DOM test 54/54 passed (Bangla default, toggle both ways, Esri default base in source and built bundle, satellite toggle switches layer and back, mini map 10 pins with unique coordinates and 1.94 km minimum separation, language toggle with globe icon, hero alignment by computed style, bento 6 cards and timeline 3 steps with a 3px visible line, no back-to-top, auth modal opens with bare emblem, quick sign-in fills the donor email). No screenshots: sandboxed Chromium produces none; Prince checks on screen.

## v3.2.5 — 12 Dec 2026 (UI redesign round 5: hero lift, no small headers, distinct middle sections, no Back to top, local accounts)
### Changed
- Hero sits higher: the hero is shorter (88vh) and its content is top aligned, so the headline starts near the top of the screen instead of floating in the middle. The language button is now a premium glass pill with a crimson to emerald gradient border and a globe mark, sitting in the top bar directly above the headline so it lines up with where the left text starts.
- Only the hero bottom edge blends now: a soft 140px fade (`.video-hero-fade`) from the hero into the next section's colour. The band gradients below stay exactly as they are — no full page blend, no continuous background.
- The two middle sections are redesigned so each looks different from the other while staying in the same design system. "What BLOODAXIS does" (6 features) is now an editorial bento: a wide lead card with a large icon and index number, four cards sharing a row, and the last card running full width as a closing strip, with index numbers 01 to 06. "How it works" (3 steps) is now a connected timeline: one progress line runs behind three numbered nodes. Same information and copy in both sections, presentation only.
### Removed
- All small section head headers are removed in both languages: the hero "লাইভ নেটওয়ার্ক" pill, and the "লাইভ ডোনার মানচিত্র", "BLOODAXIS কী করে", "কীভাবে কাজ করে" and "বাংলাদেশের জন্য প্রভাব" labels. The Leaflet map widget keeps its own title bar ("লাইভ ডোনার মানচিত্র" / "Live donor map") so the map is not left unlabeled.
- The Back to top button is removed entirely (markup and styles). No button, no text, no arrow.
### Fixed
- Local signup and sign in verified end to end: the same origin `/api` proxy forwards register and login to the live Render API (verified against a mock backend through the real Next.js server, register and login both returned with a token), and the live API itself accepts a new signup and logs the account straight in (verified directly against `https://bloodaxis-api.onrender.com/api/v1`). Signup needs a valid Bangladeshi mobile number and a location picked from the directory — both are part of the form.
- New admin credentials prepared: the admin account is `admin@bloodaxis.org` with a fresh password generated for this round and hashed with the backend's own bcrypt (cost 10). Changing the Render `DEMO_PASSWORD` setting cannot reset it — the seed only runs on an empty database and never updates an existing password — so the password is applied with a one line `UPDATE users SET password_hash = ... WHERE email = 'admin@bloodaxis.org'` in the Neon SQL editor. The new password and hash are handed to Prince directly, never written into any repo file, zip or document.

## v3.2.4 — 12 Dec 2026 (UI redesign round 4: revert to the v3.2.2 design)
### Reverted
- Back to the v3.2.2 design Prince liked: the round-3 continuous-gradient blend is gone, the distinct per-section band gradients (crimson/plum/emerald) are back, and the round-3 hero mask fade is removed.
- The Bangladesh map background behind the middle sections is removed entirely — both the round-3 EPS map backdrop (`bangladesh-map.svg`, `BangladeshBackdrop.jsx`) and the round-2 approximate map (`BangladeshMap.jsx` with its division dots) are deleted. No map background sits behind any middle section. The Leaflet live donor mini map and the Map/Satellite toggle are untouched: they are the live map widget, not a background.
- The white glow sweep is removed: the `bd-map-sweep` element, the `bdSweep` keyframes and the `bdDotPulse` animation are gone. No passing white animation remains anywhere. The soft drifting glow orbs stay — they are slow radial glows, not a passing band.
- The small section-head eyebrow/kicker labels are restored in both languages ("লাইভ নেটওয়ার্ক", "লাইভ ডোনার মানচিত্র", "BLOODAXIS কী করে", "কীভাবে কাজ করে", "বাংলাদেশের জন্য প্রভাব"), and the footer Back to top button has its text back ("উপরে ফিরুন ↑").
### Kept
- The round-3 emblem fix is kept: `logo-emblem.png` is the rebuilt file with the full ring and breathing room (the supplied emblem file was cropped at the canvas edge). Everything else is v3.2.2 exactly: Bangla default language, working language toggle, no demo wording, Safety and Trust section deleted, no ivory network card, transparent logos everywhere, signup via the same-origin `/api` proxy.

## v3.2.2 — 12 Dec 2026 (UI redesign round 2: Bangla first, real language toggle, signup proxy)
### Fixed
- Language toggle was broken (real bug): the only language state lived inside VideoHero as a local `useState("en")`, so switching it changed the hero and nothing else. A shared `LanguageProvider` (`frontend/src/lib/i18n.jsx`) now owns the language for the whole tree, and every string on the public page, footer, auth modal, mini map, live map and dashboard chrome comes from one copy table (`frontend/src/lib/copy.js`, 135 keys, English and Bangla). One toggle switches the whole page. Verified with a React `act()` DOM test that flushes state.
- Signup "unable to fetch" (real bug): the frontend called the Render API directly from the browser, which Render CORS blocks for localhost, and the API base fell back to `localhost:8080` where no backend listens. Added a Next.js rewrite proxying `/api/:path*` to `https://bloodaxis-api.onrender.com/api/:path*` (`frontend/next.config.js`) and made the API base default to same origin `/api/v1` when no env var is set (`frontend/src/lib/api.js`). The env var still wins when set (Vercel). Verified end to end through the local proxy: register, login, and seeded admin login.
- Bangla headline clipping: the middle line of the Bangla headline had its top (matra) cut off by the tight `line-height: 1.04` headline and `background-clip: text` gradient. Headline lines are now block spans with line height 1.55 and top padding, gradient text uses `box-decoration-break: clone` with padding, and Bangla gets generous leading (1.9) everywhere through `.bn-text` plus `[lang="bn"]` CSS hooks.
### Changed
- Bangla is now the default language on first load (`<html lang="bn">`, provider defaults to `bn`). The visitor's choice is remembered in localStorage after that.
- All copy rewritten in natural human tone: correct native Bangla and natural English throughout. The confirmed Bangla headline "রক্তের প্রয়োজনে, প্রতি মিনিট গুরুত্বপূর্ণ।" is kept, only its clipping and spacing are fixed.
- Hero top space closed: hero content padding cut from 56px to 14px, title margin removed, grid margin cut, top bar slimmed to the language toggle only.
- Live network card deleted entirely. The hero right side now shows only the supplied emblem (`logo-emblem.png`, the dark wordmark lockup would vanish on the dark hero), large and transparent with a soft radial glow behind it. Live stats sit directly on the dark hero as dark glass tiles with red accents, and the blood group chips are dark glass too.
- Small emblem removed from the hero top left.
- "Safety and Trust / Built around safety, consent and verification" section deleted from the page and from the footer navigation.
- Footer logo: the white chip is gone. Bare `logo-emblem.png` plus a live text BLOODAXIS wordmark in white. Same rule everywhere a logo sits on a dark surface.
- Auth modal logo: the light chip is gone. Bare emblem, no background, no box.
- Dashboard logos checked (header, sidebar, footer): both use the bare emblem already, no backgrounds anywhere. Dashboard header now also has a language toggle, and the tab labels, notifications, MiniMap titles and footer are localised.
- All demo wording removed from visible UI: no "Demo data" badge, no "Demo figures are labelled demo data", no "Academic demo" block. The quick sign in buttons stay, relabelled "Quick sign in". Numbers are kept as plain live network figures with no fake coverage claims.
### Added
- Bangladesh country map behind the "What BLOODAXIS does" middle section: an inline SVG outline (decorative, approximate) at low opacity with division city dots and a light band that sweeps across it. The sweep and dot pulse stop under `prefers-reduced-motion`.

## v3.2.1 — 12 Dec 2026 (UI redesign: premium medical look, JavaScript frontend, animated live map)
### Changed
- Frontend is now JavaScript + CSS only. Every `.tsx`/`.ts` under `frontend/src` is converted to `.jsx`/`.js`, all types and interfaces are stripped, `frontend/tsconfig.json` is deleted, `typescript` and `@types/*` are removed from devDependencies, and `npm run build` has no typecheck step. Next.js 15 App Router structure and all behaviour are unchanged. The Go backend is untouched.
- Fonts are now Fraunces display + Plus Jakarta Sans body + Noto Sans Bengali (generous line height, so Bengali never touches or overlaps). Key headlines use a red to green gradient. Design tokens are now a premium medical palette: deep crimson `#150404` page background, crimson `#e50810`, emerald `#0d7a5f`, ivory `#fff8f2`.
- Hero alignment fixed: the container is now a 1440px wide container with 48px side padding, so the hero content aligns to one consistent edge with no big dead gutters on desktop or mobile.
- Live network panel rebuilt as a light premium card: ivory gradient background, dark text, a 5px red to green ribbon on top, a slow sheen sweep, white stat tiles with dark crimson numbers, and crimson tinted blood group chips. The supplied logo is now crisp and clearly visible on the light background.
- Lower sections are no longer flat dark solid colour: each section band is a distinct gradient (crimson, plum, emerald) with slowly drifting glow orbs and a dot grid, all disabled under `prefers-reduced-motion`. Every feature card now has a proper SVG icon in a 52px gradient tile.
- Footer rebuilt: multi column (brand, Explore links, Live network demo stats, Blood groups), a looping `hero.mp4` background video under a dark overlay, an animated gradient top line, and a light emblem chip. No dead links; every link scrolls to a real section or opens auth.
- Auth modal logo fixed: the emblem now sits in a light gradient chip at 46px height with `object-fit: contain`, centred, so it is no longer dark, squashed or oversized.
- Dashboard, workspace, donors, requests, organizations and admin pages restyled to the same design system: 1280px container, crimson plus emerald radial gradients, updated header and spacing.
### Added
- Animated live donor map on the front page, directly under the hero: a Leaflet mini map with pulsing donor, blood bank and request markers, an animated conic gradient border, the existing Map/Satellite toggle (NASA GIBS VIIRS true colour), and sign in / create account calls to action. Markers are demo data from the seeded demo network, labelled "Demo data", with no real organization names. Real donor locations stay protected by login.
- New `frontend/src/components/Icon.jsx` (stroke SVG icon set) and `frontend/src/components/PublicLiveMap.jsx` (demo donor, facility and request markers for the public map).
### Removed
- Unnecessary front page copy trimmed throughout: the named organization examples are gone from the hero sub copy, the impact section is 3 cards instead of 5 (the nationwide coverage claim is removed), how it works and trust copy is shortened, and the map gate card is shorter.

## v3.2.0 — 30 Nov 2026 (user feedback: logo, no intro animation, NASA satellite map)
### Changed
- The blood drop intro animation is deleted entirely (component, scroll lock, timer). The public page renders the video hero directly.
- The user's own logo is now the brand: `frontend/public/brand/logo-user.png` (full lockup) and `logo-emblem.png` (cropped emblem: drop, Bangladesh map, hands, orbit ring). The hand made SVG logo files are deleted. Emblem in the hero topbar, auth modal and dashboard header/footer; full lockup in the hero live panel.
- Hero rebuilt as a two column grid (copy left, live network panel right; stacked on mobile): the empty right side now holds the full logo, live stats and all 8 blood group chips. "Sign In to Live Map" button text is now dark crimson on white (was pale pink on white, unreadable).
- The "Eastern University · Software Engineering Laboratory — Dhaka, Bangladesh" line is removed from the hero and footer. The university and course belong in README/docs only, never in UI text.
- All user facing text is scrubbed of "-" (hyphen), "—" (em dash) and "·" (middot): "opt in", "in app", "Safety boundary", "live" and similar rewrites throughout the UI. Blood group codes such as "A-" keep their standard notation (that is the name itself, not wording).
- Bengali typography fixed: new `.bn-text` class (Noto Sans Bengali, line height 1.9) on every Bengali string, including the Bengali headline, so lines no longer touch or overlap.
### Fixed
- Empty middle after scrolling (real bug): `.reveal` sections started at opacity 0 but the scroll observer ran before the sections existed, so they stayed invisible forever. The observer now runs after the sections render, plus a 1.2s safety timer that reveals every section, so content can never stay invisible.
### Added
- "What BLOODAXIS does" section (6 cards) and "How BLOODAXIS helps Bangladesh's medical sector" section (5 cards: faster emergency matching, less phoning blood banks, verified inventory, coverage across all 64 districts, data for hospitals to plan donation drives).
- NASA Earth satellite map: Map/Satellite toggle on the live map and the mini map using NASA GIBS VIIRS true colour tiles, free with no key and no date parameter (the no date template serves the latest available imagery). CARTO dark stays the default layer, OpenStreetMap is the fallback; a failed satellite load falls back to the dark map, never a blank map.

## v3.1.0 — 30 Nov 2026 (unified crimson redesign + coordination features)
### Changed — full UI redesign to the video theme
- The white studio landing is gone. The site now has ONE dark-crimson hero: `hero.mp4` full-bleed behind a deep crimson gradient, white Fraunces headline ("When blood is needed, minutes matter."), supporting line, CTAs and stats. The liquid-drop intro is now only a ~2.5s dark overlay that fades into the video — no skip, no replay.
- Pause/Play, "Skip to how it works", "Skip intro" and "Replay Drop" controls removed everywhere; the background video always plays (muted, loop, playsInline, poster fallback).
- New hand-crafted SVG logo (blood drop + ECG pulse + orbit/nodes): `frontend/public/brand/logo-light.svg` (white wordmark, primary on dark/crimson), `logo-dark.svg` (for light surfaces), `logo-mark.svg`. Replaces the old glossy PNG in the hero, dashboard header/footer and auth screens.
- Whole UI unified to one dark system (`globals.css` + DashboardWorkspace + LiveBloodMap + all route loading screens): deep crimson `#7f0d0d/#a41212` + near-black `#140404`, warm off-white text, glass cards, 1180px container. No API, route or auth behaviour changed.
- Live location MiniMap (`frontend/src/components/MiniMap.tsx`, Leaflet 1.9.4, no API key): CARTO dark-matter tiles with automatic OpenStreetMap fallback and a graceful offline message. Used in the dashboard map, donor and requests tabs.
### Added — backend
- Donor matching: `GET /requests/{id}/matches` — exact blood-group filter, location tiers (same upazila / district / division / elsewhere), reliability tie-break, 56-day coordination interval (donors inside it are withheld and counted, never listed; labelled as a coordination interval, not a medical eligibility decision). Migration-free (uses existing tables).
- Audit log: migration 005 `audit_logs` + `GET /admin/audit-logs` (paginated, action/entity/actor filters). Audit entries on request create/status/moderate/delete, inventory update, org create/update/verify, facility create/update, user status change. Never logs secrets.
- Donor history: `GET /donors/me/history` (member only) — past responses, counters, next suggested donation window (last donation + 56 days, labelled "coordination suggestion only — not medical advice").
- Admin stats: `GET /admin/stats` — donors, open/fulfilled requests, facilities, requests by blood group and by status.
- Notification preferences: migration 006 + `GET`/`PUT /notifications/preferences` (email + in-app toggles).
- All five endpoint groups are wired into the dashboard UI: "Find matching donors" on request cards, "My Donation History" + "Notifications" cards on the donor tab, stats row + audit-log table on the admin tab.
- Tests: `matching_test.go` (tier order, 55/56-day boundary, blood-group exclusion, reliability tie-break) and `features_test.go` (audit write, preferences round-trip, history + matches, admin stats, 401/403 negatives).
### Fixed
- Favicon conflict from the Windows test is resolved in this build (see v3.0.0 notes); `GET /favicon.ico` → 200.

## v3.0.0 — 30 Nov 2026 (national-grade rebuild)
### Added
- Video hero (`frontend/public/hero.mp4`, 10s crimson-drop loop + poster) with EN/বাং toggle, Pause/Play, reduced-motion and error fallbacks; intro capped at 5s and skippable.
- Routes `/workspace`, `/donors`, `/requests`, `/organizations`, `/admin`; Fraunces + Inter + Noto Sans Bengali design system; reveal-on-scroll; left-aligned editorial layout.
- Refresh-token rotation + logout (`POST /auth/refresh`, `POST /auth/logout`, `refresh_tokens` table, migration 003).
- Facility CRUD, organisation update, admin request moderation + delete, pagination (`total/page/page_size`) on donors, facilities, requests, notifications.
- Request expiry sweeper; reliability/donation counters on fulfilment.
- Full Bangladesh locations (migration 004): 8 divisions, 64 districts, 73 upazilas.
- OpenAPI spec, Postman collection, GitHub Actions CI, `scripts/check.sh`, `scripts/demo.sh`, `scripts/generate-secrets.sh`, `.gitignore`, `.env.example`, docs (TEST_REPORT, DEMO_SCRIPT, SECURITY, ARCHITECTURE).
- Embedded migrations in the backend (`backend/internal/db/migrations/`, tracked in `schema_migrations`) with a drift check against `database/migrations/`.
### Fixed
- Inventory authorization bug: any `organization_staff` could update any facility — now owner-or-admin only (also for facility responses and facility creation).
- Register no longer defaults bad blood groups to O+ or missing locations to the first upazila; email/phone/password are validated; duplicate email returns 409.
- `GET /requests` no longer returns every request to every user (scoped: own/open/responded-to, admin sees all).
- `needed_by` must be in the future; units 1–20; details ≤1000 chars.
- Hand-rolled JWT replaced with `golang-jwt/jwt/v5`; hard-coded demo password removed everywhere; secrets fail closed.
- Missing indexes in the Go bootstrap added (the six indexes from migration 001).
### Fixed during final verification
- Next.js upgraded 15.5.4 → 15.5.29 (CVE-2025-66478 patched); `npm run typecheck` and `npm run build` re-verified after the upgrade.
- Favicon conflict fixed (30 Nov 2026, after Windows testing): `src/app/favicon.ico` and `public/favicon.ico` were byte-identical duplicates, so Next.js returned 500 for `/favicon.ico`. Removed the `src/app/` copy; the icon is now served from `public/favicon.ico` only. Verified: `GET /favicon.ico` → 200, `GET /favicon.ico?v=3` → 200.
- Frontend–backend contract aligned: `POST /organizations/{id}/facilities` and `PATCH /facilities/{id}` / `PATCH /organizations/{id}` aliases added; `refreshToken()` now sends `{refresh_token}` in the body; sign-out revokes refresh tokens; demo password removed from the frontend.
### Known issues
- Rate limiter is in-memory per process (see docs/SECURITY.md).
- No frontend unit/e2e suite yet (see docs/TEST_REPORT.md).

## v2.0.0 — 24 Nov 2026
- Full-stack v2: Go API + Next.js workspace, live GPS map, 9-table schema, seeded Dhaka demo data, liquid-drop hero.
