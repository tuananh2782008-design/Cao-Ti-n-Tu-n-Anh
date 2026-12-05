# Acceptance tests — motion and interaction
Use PASS / FAIL / NOT RUN with actual evidence; these are planned tests, not completed results.

| ID | Test | Expected |
|---|---|---|
| MOT01 | Reload homepage and record first second | Headline appears by phrase, body and CTA follow; no forced loading delay, all readable by ~850ms under normal conditions |
| MOT02 | Keyboard Tab immediately after load | CTA usable, visible focus, no moving or hidden focus target |
| MOT03 | Scroll down and back up | Header remains stable; anchor sections not hidden behind header; content does not repeatedly disappear |
| MOT04 | Scroll through story/showcase/interlude | One-time subtle reveal; no scroll hijack or duplicated letters; coherent layout variation |
| MOT05 | Enable reduced motion before load | All content visible immediately; transitions reduced or removed |
| MOT06 | Disable JS enhancement where supported | Core content visible; no stuck opacity-zero sections |
| MOT07 | Select filters, including impossible combination | Correct results and empty state, stable focus, no fake ranking or constraint relaxation |
| MOT08 | Hover and keyboard focus on card | No layout jump; all important information accessible without hover |
| MOT09 | View 360, 390, 768, 1024, 1280, 1440px | No horizontal overflow, cropped diacritics, overlapping text or sticky header obstruction |
| MOT10 | Inspect images against menu/profile data | Images match labels or explicitly labeled generic demo illustrations; no fabricated fieldwork |
| MOT11 | Inspect navigation and all links | Working destinations or honest prototype states; no fake controls |
| MOT12 | Run existing V3.0 tests | No regressions; max 5 distinct Food Session results; Surprise Me constraints preserved |
| MOT13 | Inspect source references and assets | Source extracts reference-only; actual production assets authorized; no copied branding |
| MOT14 | Review font and tagline | Exact wording, verified actual fonts and Vietnamese coverage; no silent fallback |
| MOT15 | Inspect loader if implemented | Real loading only; no artificial percentage or forced wait |
| MOT16 | Inspect performance in browser | No obvious motion jank or excessive layout shifts; record measured results if available |
| MOT17 | Verify demo safeguards | Demo labels visible; no real navigation to fictional points; no claims of certification |
| MOT18 | Capture final desktop/mobile before-and-after | Actual rendered evidence; explicit human approval required before rollout and Phase 2 |
