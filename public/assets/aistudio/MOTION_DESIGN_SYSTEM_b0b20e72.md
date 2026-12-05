# Motion & Interaction Design System — GÓC ĂN NGON

## 1. Source observations (video time, approximate)

| ID | Range | What can be seen | What is not proven |
|---|---|---|---|
| M01 | 0.00–0.40 | Completed dark café hero, large central two-tone serif headline, isolated food imagery around it, CTA | Whether imagery continuously floats or responds to pointer |
| M02 | 0.50–1.50 | Branded loading screen with progress line/percentage; background hero starts showing near 1.50 | Actual resource loading versus timed intro, exact duration/easing |
| M03 | 1.50–2.60 | Hero headline/food imagery visible first, support text and CTA become visible later | Exact element sequence and animation curves; apparent double text may be filming artifacts |
| M04 | 2.70–3.50 | Vertical scrolling into a horizontal row of food category names; header remains near top | Automatic marquee or horizontal animation; scroll-linked parallax |
| M05 | 3.50–5.20 | Story section: venue photo left, editorial heading/body right; statistics below; content becomes visible during scroll | Specific masking, stagger timing or counter animation |
| M06 | 5.30–7.50 | Menu title, segmented tabs and two-column horizontal image/text menu cards | Actual filter click, filtering transition or hover; none clearly demonstrated |
| M07 | 7.60–12.40 | Featured dishes: large images and alternating text sides, headings appear as scrolling continues | Sticky/pinned sections or exact reveal mechanics. Some images visibly mismatch their titles (burger with Eggs Benedict, banana with muffins, pancakes with cappuccino). Do not replicate these mismatches |
| M08 | 12.50–13.90 | Immersive photo-backed statement, large centered typographic composition; small tags below | Parallax or exact masking; no claim of confirmed effect |
| M09 | 14.00–15.50 | Three adjacent gallery images with captions, then scroll continues | Drag, carousel controls, autoplay, hover, horizontal scrolling not demonstrated |
| M10 | 15.60–18.10 | Visit section with location, hours/contact, CTA and interior photo; footer with large wordmark and grouped links | Actual CTA click or page transition |
| M11 | ~18.2–22.04 | TikTok outro | Not part of website; exclude |

Global: nav appears fixed/sticky through the scrolling sequence. Source is a filmed desktop site, not evidence of mobile behavior. The camera moves; never animate the entire viewport to mimic it. Dark café palette is NOT a replacement for GÓC ĂN NGON colors.

## 2. Adaptation priorities

**P0**: sticky header with proper scroll offset; hero entrance, stable interactive CTAs; editorial section reveal; clear filters and cards; readable typography and reduced motion.
**P1**: compact featured-food editorial composition (one or two rows, if useful), immersive street-photo interlude, gallery with captioned images, subtle state transitions.
**P2 / optional**: real-loading branded mark if needed; horizontal food-category strip only if categories are actionable; never autoplay a marquee that impedes readability. Do not add sections solely for motion. Preserve one coherent homepage, avoid multiple long 50/50 sections. No fake loader, scroll hijacking, forced scroll snapping, cursor trails, continuous floating ornaments, arbitrary shine/glow or artificial image effects.

## 3. Proposed technical system (not measured source CSS)

Use CSS transforms/opacity and IntersectionObserver where sufficient; reuse existing animation library only if justified. Use CSS custom properties for tokens. No new library unless clear need. Base easing cubic-bezier(0.22, 1, 0.36, 1); micro interaction 180 ms; reveal 600 ms; stagger 90–120 ms; translation 16–24 px max. Keep UI available from first paint. Use no animations on hidden content by default unless JS enhancement initializes correctly. Do not hide content forever if JS fails. Stop animations when user enables reduced motion; show final states immediately. Use no animation to fake data, progress, loading or safety.

### Hero entrance (M03)
- Trigger: first homepage render, not every re-render or back navigation. Header/notice visible immediately. Image can fade in if already decoded; headline reveal by phrase/line with opacity + translateY(16px). Keep full Vietnamese text as accessible semantic h1; do not split characters or detach diacritics. Body follows +180ms, CTA +320ms, all visible within ~850ms. CTA remains keyboard accessible and usable from start; do not animate hit target away from focus.
- Composition: Starife for editorial display only if licensed and supports Vietnamese, Inter body 17–18px and controls 16px; metadata 14–15px. Preserve approved logo; use exactly `Hỏi đâu cho xa, quán ngon sát "nhà"`. Use one dominant authorized street image or a carefully curated limited food composition. Avoid unapproved cutouts, artificial lighting, excess ornaments. Keep demo notice.

### Loading (M02) — optional
- Only if a real loading boundary requires it. Use true progress only if measurable; otherwise compact indeterminate status, never fabricated percentage. Avoid full-screen overlay for ordinary homepage navigation; do not enforce minimum dwell time. Prefer content-first loading. No delays to main actions.

### Sticky navigation (M04–M10)
- CSS sticky or existing equivalent. Reserve header height; use scroll-margin-top / scroll-padding-top based on actual sticky header height including notice where applicable. Scrollspy optional based on actual sections; no false active links. Mobile accessible menu, Escape closes, focus returns. No layout jump.

### Editorial reveal (M05, M07, M08, M10)
- IntersectionObserver threshold ~0.15, reveal once per mount; content already above fold visible promptly. Heading opacity + translateY(18px), 600ms; image subtle fade/translate (max 16px), 650ms; support +100ms. Optional image mask only if tested, doesn't crop crucial subject or produce jank. Avoid hard scroll locking, character-by-character duplication and motion blur. Use CSS fallback if observer unavailable. On mobile reduce distances; do not delay reading.
- Featured foods: maximum 1–2 editorial examples on homepage; not rankings. Source images/labels must match; no invented vendor profiles. If selecting real vendors for exposure, follow V3.0 eligibility/exposure accounting; no independent popularity ranking. Do not change max FIVE distinct Food Session results.

### Menu/list and filters (M06) — proposed adaptation, not observed click
- Clean filter groups and accessible selected states. On change, results update correctly, optional 150–200ms opacity on new cards, no long stagger across all results. Keep focus and scroll position unless user initiates navigation. Respect stable card keys and no duplicated vendor. Show zero-result state clearly. Hover: optional image scale <=1.03 inside crop, 180–220ms, only pointer:fine; focus equivalent, no hover-only information.

### Immersive interlude and gallery (M08–M09)
- A single full-width or wide authorized street photo and one concise editorial statement; contrast overlay only as needed for legibility, no heavy filters. Reveal once, ~600ms. Place after discovery so main functionality remains accessible. Gallery: responsive 3 columns on desktop, stacked or user-driven horizontal scroll with accessible controls on mobile only if needed; no auto-play. Gallery photos should not imply actual vendors without consent. No need to copy source labels.

### Other interactions (not demonstrated in source; retain existing V3.0 rules)
- Food Session: question transition 180–250ms, focus heading and announce step, preserve answers on back. No content hidden behind transitions. Results max 5 distinct vendors; no constraint relaxation.
- Surprise Me: 350–500ms subtle reveal, 1 vendor per reveal, maximum 2 rerolls after initial, no repeat within session; no roulette/confetti. Keep actual engine behavior authoritative.
- Explore Map: selected marker/list preview state 150–200ms; no pretend GPS or real directions for mock locations. No new location logic.

## 4. Design and data guardrails
Keep Contemporary Saigon — Cultural Editorial & Graphic Branding. Retain V3.2 preview palette #093B2C #F7EFDC #D89C42 #286044 #934B2B #302C25 #FFFAF0 #9B2929, pending visual approval. Do not import the café's black/brown palette or brand. Keep Starife × Inter, subject to Starife license/Vietnamese glyph validation, no permanent fallback without approval. Use authorized photos and distinguish demo imagery, no claims of fieldwork from synthetic images. Keep all V3.0 rules: fair matching before exposure fairness; source and date transparency, vendor consent, no food safety certification, issue reporting, privacy and security; `APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false`. Maintain prior benchmark roles: A Bản/Trống Cơm/Dishoom cultural atmosphere; Noma restraint; Airbnb/Typeform/Maps functional UX. Motion complements these, not replacement.

## 5. Testing
See ACCEPTANCE_TESTS.md. Validate browser rendering at 1440 and 390 px and other supported widths. Capture short recording or timestamped frames for hero and scrolling, evidence of reduced motion and keyboard use. Do not mark visual quality passed on build alone. No Phase 2 until final Phase 1 design lock after human approval of all screens.
