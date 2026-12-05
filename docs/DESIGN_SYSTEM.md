# DESIGN_SYSTEM — GÓC ĂN NGON V3.2 (PROPOSED FOR GATE 1 APPROVAL — NOT LOCKED YET)

> **Status:** `PROPOSED FOR GATE 1 APPROVAL` (Decisions `D21`, `D22`, `D23`). Synchronized mirror of `/DESIGN_SYSTEM.md` per Section 27 documentation requirements. V3.0 remains authoritative for product scope, business rules, safety, privacy, and security.

- **Locked Brand Concept:** *Contemporary Saigon — Cultural Editorial & Graphic Branding*.
- **Official Tagline (V3.2 — Supersedes "Quán nhỏ, cơ hội lớn."):** **`Hỏi đâu cho xa, quán ngon sát "nhà"`** (exact quotation marks around `"nhà"`, zero decorative quotation ornaments, exact 2 balanced phrases across all 6 viewports `360/390/768/1024/1280/1440px`).

---

## 1. Proposed Color Palette (V3.1 / V3.2 — Pending Gate 1 Lock)

| Role | Token (`src/index.css`) | Proposed HEX | Surface & Accessibility Guidance |
| :--- | :--- | :--- | :--- |
| **Deep Forest (Primary Brand)** | `--color-primary` | `#093B2C` | Hero editorial panel, primary brand headings, Footer bookend, primary buttons on Ivory Cream (`≥ 11.5:1` on `#F7EFDC`). |
| **Ivory Cream (Page Background)** | `--color-background` | `#F7EFDC` | Flat warm editorial canvas (`≥ 60%` visual weight) — zero artificial paper-grain overlay. |
| **Golden Ochre (Highlight / Accent)** | `--color-highlight` | `#D89C42` | Primary CTA on Deep Forest Hero (`Tìm món hợp gu` paired with `#093B2C` dark ink), subtle brand mark highlight. |
| **Street Green (Secondary Accent)** | `--color-secondary` | `#286044` | Secondary accents, map indicators, calm structural tags. |
| **Terracotta (Warm Accent)** | `--color-action-accent` | `#934B2B` | Dish prices (`tabular-nums`), editorial eyebrows, `:focus-visible` outlines (`≥ 5.5:1`). |
| **Ink (Primary Body Text)** | `--color-ink` | `#302C25` | Primary reading copy and compact top demo bar (`≥ 12:1` on `#F7EFDC` / `#FFFAF0`). |
| **Surface (Card Background)** | `--color-surface` | `#FFFAF0` | Vendor cards, light 9th desktop grid cell, editorial panels with `1px solid #E2D7C0` border. |
| **Error / Alert** | `--color-danger` | `#9B2929` | Validation errors, allergy fail-closed warnings, urgent 115 reporting notice. |

*(Derived neutral tokens: `--color-ink-muted: #575045`, `--color-border: #E2D7C0`, `--color-surface-muted: #EFE6D1`.)*

---

## 2. Typography System & Starife Blocker (`D22`)

- **Functional UI & Reading Font (Authoritative):** **`Inter`** (`400`, `500`, `600`, `700` — SIL OFL, verified Vietnamese Unicode coverage).
- **Starife Validation Gate (`FAILED` — Blocked):** Live inspection of `https://www.1001fonts.com/starife-demo-font.html` confirmed `PERSONAL USE ONLY` license and only `198 glyphs` (**excludes Vietnamese**). Not embedded.
- **Temporary Display Preview (Gate 1 Only):** **`Fraunces`** (`opsz 72`, `SOFT 80`, `500–700` — SIL OFL, verified 100% Vietnamese coverage on `/typography-specimen`). Awaiting Product Owner font decision at Gate 1.

| Element | Desktop (`1280px–1440px`) | Tablet / Small Desktop (`768px–1024px`) | Mobile (`360px–390px`) | Font / Weight |
| :--- | :--- | :--- | :--- | :--- |
| Hero `<h1>` (2 phrases) | `54px` (`1.1`, `-0.025em`) | `48px` (`768px`) / `44px` (`1024px`) | `36px` (`360px`) / `40px` (`390px`) | Display Preview (`600`) |
| Section `<h2>` | `36px–40px` (`1.16`) | `32px–36px` | `30px` (`1.18`) | Display Preview (`600`) |
| Vendor Name `<h3>` | `20px` (`1.3`) | `20px` | `20px` | `Inter` (`600`) |
| Dish Price | `18px` (`tabular-nums`) | `18px` | `18px` | `Inter` (`600`) |
| Body Copy | `18px` (`1.65`) | `17px–18px` | `17px` (`1.65`) | `Inter` (`400`) |
| Navigation Links | `16px` | `16px` | `16px` (Drawer) | `Inter` (`500`) |
| Metadata / Schedule / Caption | `15px` (`1.5`) | `15px` | `15px` | `Inter` (`400/500`) |

---

## 3. Grid, Spacing, Radius & Governance

- **True Content Container:** `1280px` (`max-w-[1344px] mx-auto px-5 sm:px-6 lg:px-8` → exact `80px` side margins at `1440px`).
- **Hero:** `46%` Deep Forest `#093B2C` left column aligned to `1280px` grid / `54%` full-bleed-right unbordered documentary Saigon street-food photo (`620px` desktop height, zero scrim); mobile recomposes image-first (`4:3` on top).
- **Card Grid:** 3 columns desktop (`gap-6` = `24px`), `rounded-[6px]`, clean single-line schedule alignment (`justify-between`), single `Xem hồ sơ →` action on Homepage, light `#FFFAF0` 9th desktop cell (`border-t-2 border-t-[#093B2C]`).
- **Visual Subtraction:** Zero developer placeholders (`HUMAN-*`), zero green-circle SVG monotony on Homepage, zero hanging lights/paper-grain/3-diamond flourishes/corner ticks/generic 3-column feature-box Mission block.
- **Scope Boundary:** Gate 1 covers `/` and `/typography-specimen` only. Secondary routes remain intact until Gate 1 approval.
