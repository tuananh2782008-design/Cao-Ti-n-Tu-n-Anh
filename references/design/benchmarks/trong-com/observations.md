# LIVE VISUAL RESEARCH OBSERVATIONS — TRỐNG CƠM

- **URL inspected:** `https://www.trongcom.vn/`
- **Inspection date:** 2026-11-25
- **Method:** Live Chromium browser rendering via `playwright-cli` (`1440×900` desktop + `390×844` mobile) with direct computed-style inspection and full-page visual review.
- **Captured evidence files:**
  - `references/design/benchmarks/trong-com/desktop-hero.png` (`1440×900` initial viewport)
  - `references/design/benchmarks/trong-com/editorial-section.png` (`1440×900` scrolled ~28%)
  - `references/design/benchmarks/trong-com/food-section.png` (`1440×900` scrolled ~58%)
  - `references/design/benchmarks/trong-com/desktop-full.png` (`1440px` full-page scroll capture)
  - `references/design/benchmarks/trong-com/mobile.png` (`390×844` mobile initial viewport)

---

## 1. Verified Visual & Computed-Style Observations (Facts Only)

1. **Warm Paper Surface & Sharp-Cornered Food Cards (`TC-01`):**
   - Verified in `editorial-section.png` (`MÓN NGON NỔI BẬT`, `y: 1206`, `h: 619px`):
   - Background uses an extremely subtle warm off-white/cream paper tone.
   - Food cards are **sharp-cornered (`0px` radius, pure white/ivory surface `#FFFFFF`, zero outer border line, zero drop-shadow clutter)** arranged in a clean 3-column grid with generous gutters.
   - Each card follows a radically disciplined 4-part anatomy:
     1. Square/4:3 edge-to-edge food photograph at the top.
     2. Concise dish title (`20px`) left-aligned inside generous padding.
     3. A tiny short horizontal rule (`—`, ~24px wide) separating title from price.
     4. Bold warm terracotta/burnt-orange price (`95.000VNĐ+`) — zero pill badges, zero star ratings, zero icon soup.

2. **Warm Ochre Brand Story Band (`TC-02`):**
   - Verified in `desktop-full.png` directly below the hero: a warm mustard-ochre band pairing a clean framed architectural photograph on the left with a concise Vietnamese brand narrative (`Trống Cơm · Vietnamese Casual Food`) and a single crisp rectangular CTA (`XEM THÊM »`) on the right.

3. **Full-Bleed Food Atmosphere Band (`TC-03`):**
   - Verified in `food-section.png`: an edge-to-edge overhead Vietnamese meal photograph darkened subtly behind centered warm-cream typography (`VỊ NGON CƠM NHÀ`) and two sharp-cornered rectangular action buttons (`XEM THỰC ĐƠN`, `ĐẶT HÀNG ONLINE`).

4. **Verified Weaknesses / Elements NOT to Copy:**
   - Top hero carousel displays noisy third-party promotional banners (`Be x Hoàng Yến`, `10% Giảm` on mobile) that undermine cultural cohesion.
   - Heavy decorative tile frieze along the top bar (`h: 181px` header) and repetitive floral asterisk icons (`*`) around headings feel overly ornate/commercial-chain.
   - Display font (`iCielBCCubano-Normal`, `45px`) + deep purple text (`rgb(53, 23, 60)`) + bright chain orange belong to Hoàng Yến Group's commercial brand, not GÓC ĂN NGON.

---

## 2. Design Interpretation & Adaptation Guardrails for GÓC ĂN NGON

- **Translate:**
  - **Sharp-cornered, border-quiet ivory food cards** (`#FFFAF0` on `#F5EEDC`, `rounded-[2px]`) with edge-to-edge top image plate, clean dish/vendor title, tiny short accent rule (`w-6 h-px bg-[#B96D43]`), and clear terracotta price (`#934B2B tabular-nums`) — stripping away boxy rounded borders and visual noise (`TC-01`).
  - Subtle warm cream paper atmosphere that lets food visuals and clean Vietnamese typography breathe without distressed vintage grunge.
  - Clear, approachable everyday Vietnamese casual food warmth (closer to student street food than luxury fine dining).
- **Must NOT copy:**
  - Promotional carousels, discount coupons, delivery/order buttons, corporate group footer logos, floral tile strips, `Cubano` display font, or bright orange/purple colors.
