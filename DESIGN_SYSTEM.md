# DESIGN_SYSTEM — GÓC ĂN NGON V3.2 (PROPOSED FOR GATE 1 APPROVAL — NOT LOCKED YET)

> **Status:** `PROPOSED FOR GATE 1 APPROVAL` (Decisions `D21`, `D22`, `D23`). V3.0 remains authoritative for product scope, business rules, safety, privacy, and security. This V3.2 design system supersedes earlier conflicting visual directives pending explicit Product Owner approval at Gate 1.

- **Locked Brand Concept:** *Contemporary Saigon — Cultural Editorial & Graphic Branding* (warm, local, refined, approachable — grounded in authentic Vietnamese street food culture; not fine dining, corporate SaaS, charity template, delivery marketplace, or vintage poster).
- **Official Tagline (V3.2 — Supersedes "Quán nhỏ, cơ hội lớn."):** **`Hỏi đâu cho xa, quán ngon sát "nhà"`** (preserve exact quotation marks around `"nhà"`; no decorative quotation marks or ornament lines; balanced two-phrase rhythm `Hỏi đâu cho xa,` / `quán ngon sát "nhà"` across all 6 viewports).

---

## 1. Proposed Color Palette & Contrast Discipline (V3.1 / V3.2)

| Role | Token (`src/index.css`) | Proposed HEX | Surface & Accessibility Guidance |
| :--- | :--- | :--- | :--- |
| **Deep Forest (Primary Brand)** | `--color-primary` | `#093B2C` | Asymmetric Hero editorial panel, primary headings, Footer bookend, primary buttons on Ivory Cream (`≥ 11.5:1` on `#F7EFDC`). |
| **Ivory Cream (Page Background)** | `--color-background` | `#F7EFDC` | Primary clean warm canvas (`≥ 60%` visual weight). Flat warm editorial paper tone — **zero artificial dot/grain overlay**. |
| **Golden Ochre (Highlight / Accent)** | `--color-highlight` | `#D89C42` | Primary CTA on Deep Forest Hero (`Tìm món hợp gu` with `#093B2C` dark ink, `≥ 7:1`), restrained brand mark highlight. Never pair with small white text. |
| **Street Green (Secondary Accent)** | `--color-secondary` | `#286044` | Secondary accents, map indicators, calm structural tags, hover states on forest surfaces. |
| **Terracotta (Warm Accent)** | `--color-action-accent` | `#934B2B` | Dish prices (`tabular-nums`), subtle editorial eyebrow markers, active `:focus-visible` outlines (`≥ 5.5:1` on `#F7EFDC` and `#FFFAF0`). |
| **Ink (Primary Body Text)** | `--color-ink` | `#302C25` | Primary reading copy and slim top demo notice bar (`≥ 12:1` on `#F7EFDC` / `#FFFAF0`). |
| **Surface (Card Background)** | `--color-surface` | `#FFFAF0` | Editorial vendor cards, light 9th grid prompt cell, and panels with `1px solid #E2D7C0` hairline border. |
| **Error / Alert** | `--color-danger` | `#9B2929` | Validation errors, allergy fail-closed notices, urgent 115 reporting banner (never hygiene scores). |

**Derived Neutral Support Tokens:**
- `--color-ink-muted`: `#575045` (secondary metadata text, `≥ 6.5:1` on `#FFFAF0` / `#F7EFDC`).
- `--color-border`: `#E2D7C0` (`1px` hairline rules and card borders).
- `--color-surface-muted`: `#EFE6D1` (calm tonal inset for schematic map band and secondary panels).

---

## 2. Typography System & Starife Validation Gate (`D22`)

### 2.1. Functional UI & Reading Font — Authoritative V3.2
- **Font Family:** **`Inter`** (`400`, `500`, `600`, `700` — SIL OFL, verified `vietnamese` Unicode subset).
- **Usage:** Top navigation (`500`, `16px`), card titles (`600`, `20px`), body copy (`400`, `18px` desktop / `17px` mobile, `line-height: 1.65`), metadata (`400/500`, `15px`), prices/distances/schedules (`tabular-nums`), buttons, filters, and legal disclosures.

### 2.2. Display Typography — Blocker & Temporary Preview
- **Starife Validation Gate Result (`FAILED` — Blocked, `D22`):**
  - Verified live at `https://www.1001fonts.com/starife-demo-font.html` (evidence in `references/design/benchmarks/starife/`).
  - **License Blocker:** `Starife Demo` is `PERSONAL USE ONLY / Not free for commercial use` (no webfont embedding rights).
  - **Vietnamese Coverage Blocker:** Only `198 glyphs` across 33 languages — **excludes Vietnamese stacked diacritics**.
- **Active Temporary Display Preview for Gate 1:** **`Fraunces`** (`opsz,SOFT,wght@9..144,50..100,500..700` — SIL OFL, verified 100% Vietnamese coverage including `Hỏi đâu cho xa, quán ngon sát "nhà"`, `.font-display-preview` with `font-variation-settings: "SOFT" 80, "opsz" 72`).
  - Explicitly disclosed on `/typography-specimen` and in Gate 1 handoff as a **temporary preview pending Product Owner typography lock** (never misrepresented as Starife).

### 2.3. V3.2 Section 10 Responsive Type Scale (Verified Across All 6 Viewports)
| Element | Desktop (`1280px–1440px`) | Tablet / Small Desktop (`768px–1024px`) | Mobile (`360px–390px`) | Font / Weight |
| :--- | :--- | :--- | :--- | :--- |
| Hero `<h1>` (exact 2 phrases) | `54px` (`line-height: 1.1`, `-0.025em`) | `48px` (`768px`) / `44px` (`1024px`) | `36px` (`360px`) / `40px` (`390px`) | Display Preview (`600`) |
| Section `<h2>` | `36px–40px` (`line-height: 1.16`) | `32px–36px` | `30px` (`line-height: 1.18`) | Display Preview (`600`) |
| Vendor Name `<h3>` | `20px` (`line-height: 1.3`) | `20px` | `20px` | `Inter` (`600`) |
| Dish Price | `18px` (`tabular-nums`) | `18px` | `18px` | `Inter` (`600`) |
| Body Copy | `18px` (`line-height: 1.65`) | `17px–18px` | `17px` (`line-height: 1.65`) | `Inter` (`400`) |
| Navigation Links | `16px` | `16px` | `16px` (Drawer) | `Inter` (`500`) |
| Metadata / Schedule / Caption | `15px` (`line-height: 1.5`) | `15px` | `15px` | `Inter` (`400/500`) |

---

## 3. Mandatory Visual Subtraction & Photography Discipline

Removed permanently in V3.1/V3.2 (must **not** return):
- Developer-facing placeholder boxes (`HUMAN-HERO-PHOTO-01`, `HUMAN-STORY-PHOTOS`) on user-facing UI.
- Repetitive green-circle vendor SVGs on Homepage cards and Story spread.
- Artificial hanging lights, light circles, dark architectural outline SVG backdrops (`SaigonEditorialBackdrop.tsx` deleted), and paper-grain dot overlays.
- 3-diamond flourishes, golden corner-tick frames, decorative short dashes, redundant card pills, all-caps Vietnamese eyebrow spam, decorative `&` swashes, and generic 3-column feature-card Mission rows.

**Temporary Private-Preview Photography Governance (`src/lib/preview-media.ts`):**
- 10 natural-light 35mm documentary-style preview photographs (`src/assets/images/*.jpg`) render the Homepage Hero, Story portrait, and 8 distinct Saigon street-food dishes (`v01`–`v08`) without altering `data/demo/*.json`.
- Strictly classified as **temporary private-preview visuals — NOT fieldwork evidence**. Must be replaced by real consenting vendor survey photographs before publication.

---

## 4. Layout Grid, Spacing, Radius & Accessibility

- **True Content Container:** `1280px` (`max-w-[1344px] mx-auto px-5 sm:px-6 lg:px-8` → exact `80px` horizontal margins at `1440px`).
- **Hero Architecture:** Asymmetric `46fr / 54fr` full-bleed-right Desktop Hero (`620px` height at `1440px`, zero dark scrim on photography); Mobile stacks image-first (`4:3` street cart photo on top) followed by Deep Forest headline & 2 CTAs.
- **Vendor Grid:** 3 columns desktop (`gap-6` = `24px`), 2 columns tablet, 1 column mobile; light `#FFFAF0` 9th desktop cell (`border-t-2 border-t-[#093B2C]`) balances the 8 eligible demo vendors into a clean 3×3 grid.
- **Corner Radius:** Restrained `4px–8px` (`rounded-[6px]`).
- **Header:** Solid `#F7EFDC` (`73px` measured), hairline `#E2D7C0` bottom border, `BrandWordmark` (`TMP-LOGO-02`) left, exact 4 links (`Khám phá`, `Bản đồ`, `Câu chuyện`, `Về dự án`), 1 CTA (`Tìm món hợp gu`) right.
- **Accessibility:** WCAG 2.2 AA contrast verified, `>= 44px` mobile touch targets, clear `:focus-visible`, semantic landmarks, `0px` horizontal overflow across `360/390/768/1024/1280/1440px`, `prefers-reduced-motion` supported.
