# GÓC ĂN NGON — MOTION DESIGN SYSTEM & BÌNH THẠNH CATALOG INTEGRATION

**Status:** Implemented on Homepage Preview (`/`) — Awaiting Gate 1 Visual Approval  
**Scope Preserved:** Existing dark editorial homepage format (`#0D0B09` canvas, Playfair Display + Plus Jakarta Sans, user-supplied street-food collage hero background, V3.0 Fair Discovery demo rules).

---

## 1. Motion Architecture & Tokens (`src/index.css`)

All motion follows the attached `ANIMATION_SPEC.json` and `MOTION_DESIGN_SYSTEM.md` rules using pure CSS transforms/opacity and a single lightweight `IntersectionObserver` wrapper (`src/components/RevealOnScroll.tsx`):

| Token | Value | Usage |
| --- | --- | --- |
| `--motion-ease` | `cubic-bezier(0.22, 1, 0.36, 1)` | Primary editorial deceleration curve |
| `--motion-ease-soft` | `cubic-bezier(0.25, 0.46, 0.45, 0.94)` | Subtle media hover & transitions |
| `--motion-micro` | `180ms` | M06 filter/list settle, button/pill hover |
| `--motion-reveal` | `600ms` | M05 heading & editorial text reveals |
| `--motion-reveal-media` | `650ms` | M05/M07/M09 image frame reveals |
| `--motion-stagger` | `100ms` | Adjacent card stagger (M09 3-card gallery) |
| `--motion-distance` | `18px` (`12px` on mobile) | Vertical reveal travel distance |
| `scroll-padding-top` | `88px` | M04 sticky header anchor clearance |

### Implemented Modules (M03–M10)
- **M02 Fake Preloader:** Explicitly **OMITTED** (`MOT01`, `MOT02`). Hero renders immediately on first paint.
- **M03 Hero Entrance (`src/components/EditorialHero.tsx`):** Phrase-level staggered reveal (never splits Vietnamese characters/diacritics), plays once per browser session, settles within ~850ms; CTAs remain immediately focusable and clickable.
- **M04 Sticky Header & Accessible Drawer (`src/components/Layout.tsx`):** Scroll elevation state with zero height jump, `scroll-padding-top: 88px`, and `Escape` key closing + focus return to the mobile menu button.
- **M05 One-Time Scroll Reveals (`src/components/RevealOnScroll.tsx`):** Progressive-enhancement `IntersectionObserver` (`threshold: 0.15`, `once: true`) gated by `html.motion-js-ready` so no-JS environments remain 100% visible. Elements never un-reveal on upward scroll.
- **M06 Filter & Catalog Settle (`src/pages/LandingPage.tsx`):** `180ms` opacity/translate settle (`motion-filter-settle`) on category, quick-filter, search, deep-filter, and sort updates with zero silent constraint relaxation.
- **M07 Editorial Featured Showcase:** Capped to **2** curated daypart examples per `ANIMATION_SPEC.json` (`Xôi mẫu A` and `Cơm mẫu C`).
- **M08 Manifesto Interlude & M09 3-Card Gallery:** One-time reveal + `+100ms` stagger across 3 feature cards with zero autoplay and desktop-only subtle media hover (`@media (hover: hover) and (pointer: fine)`).
- **Reduced Motion (`@media (prefers-reduced-motion: reduce)`):** Disables keyframe animations, marquee scroll, and reveal offsets; all content renders immediately at `opacity: 1`.

---

## 2. Bình Thạnh Database & 2-Tier Filter Integration

- **Dataset (`data/demo/binh_thanh_places.json`):** Normalized from `DATABASE: ĂN NGON BÌNH THẠNH` into **127 unique eateries** across Bình Thạnh (`Phở Gốm` exact duplicate deduplicated; `Quán Tí Đô` merged across categories; distinct branches preserved).
- **Filter Logic (`src/lib/binh-thanh-catalog.ts` & `src/lib/binh-thanh-catalog.test.ts`):**
  - **Baseline Criteria Banner:** Local/family/sidewalk eateries in Bình Thạnh with explicit V3.0 non-certification food-safety transparency note.
  - **2-Level Category Tree:** All 6 Level-1 parent categories (`Cơm`, `Bún, Phở & Món nước`, `Chay`, `Lẩu & Nướng`, `Đồ ăn vặt`, `Nước uống`) and all 17 Level-2 subcategories.
  - **4 Quick Filters:** `Ngon / Must-try`, `Dễ tiếp cận (Mặt tiền)`, `Có chỗ đỗ xe rộng`, `Giá siêu rẻ (< 35.000đ)`.
  - **Deep Filters & Sorting:** Keyword search, 4 Price Segments (`< 30k`, `30k–50k`, `50k–100k`, `> 100k`), Location (`Mặt tiền` / `Trong hẻm`), Parking (`Rộng` / `Hẹp` / `Không có`), Taste (`Hài hòa` / `Thiên ngọt` / `Thiên mặn`), and Sorting (`Mặc định`, `Giá: Thấp đến Cao`, `Vị trí: Mặt tiền / Gần trung tâm`).
  - **Author Margin Note `[c][d]` Compliance:** No pet-friendly filter included.
  - **Detail Modal (`src/components/BinhThanhPlaceDialog.tsx`):** Accessible `role="dialog"` with `Escape` close & focus restoration, full address/must-try/price/parking/taste metadata, explicit category-illustration disclaimer (`MOT10`), and V3.0 safety transparency note (`MOT17`).

---

## 3. Measured Verification Results (Post-Final-Edit)

| Check / Acceptance ID | Status | Measured Evidence |
| --- | --- | --- |
| TypeScript Unit Tests (`npx --yes tsx --test`) | **PASS** | `16/16` passing (`eligibility.test.ts`, `fair-discovery.test.ts`, `binh-thanh-catalog.test.ts`) |
| Production Build (`vite build`) | **PASS** | Clean Vite bundle build |
| TypeScript Check (`tsc --noEmit`) | **PASS** | 0 type errors |
| Console & Asset Integrity | **PASS** | `0` console errors, `0` warnings, `0` broken `<img>` tags |
| `MOT01` / `MOT02` Instant Hero & Keyboard Focus | **PASS** | No fake loader; `Tab` immediately focuses navigation/CTAs |
| `MOT03` / `MOT04` One-Time Scroll Reveal | **PASS** | `14/14` `.motion-reveal` nodes remain `opacity: 1` after scrolling down and back up |
| `MOT05` `prefers-reduced-motion: reduce` | **PASS** | `14/14` `.motion-reveal` nodes render immediately at `opacity: 1` |
| `MOT06` No-JS Visibility | **PASS (By Design)** | CSS hides `.motion-reveal` only when `html.motion-js-ready` is applied by JS |
| `MOT07` Strict Filtering / Impossible Combo | **PASS** | `127` → `Chay (15)` → `Bánh mì chay (1)` → `> 100k (0)` → Reset (`127`); `Đỗ xe rộng (23)` |
| `MOT10` / `MOT17` Modal & Transparency | **PASS** | `BinhThanhPlaceDialog` opens cleanly, displays address, illustration & safety notice, closes via `Escape` |
| Responsive Overflow (`360–1440px`) | **PASS** | `0px` horizontal overflow at `360, 390, 768, 1024, 1280, 1440px` |
| Live Multi-Page Rollout (Secondary Routes) | **DEFERRED** | Paused at Gate 1 pending homepage approval |
