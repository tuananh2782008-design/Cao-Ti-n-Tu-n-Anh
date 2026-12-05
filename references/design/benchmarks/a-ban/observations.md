# LIVE VISUAL RESEARCH OBSERVATIONS — A BẢN MOUNTAIN DEW

- **URL inspected:** `https://aban.com.vn/`
- **Inspection date:** 2026-11-25
- **Method:** Live Chromium browser rendering via `playwright-cli` (`1440×900` desktop + `390×844` mobile) with direct computed-style inspection and full-page visual review.
- **Captured evidence files:**
  - `references/design/benchmarks/a-ban/desktop-hero.png` (`1440×900` initial viewport)
  - `references/design/benchmarks/a-ban/editorial-section.png` (`1440×900` scrolled ~25%)
  - `references/design/benchmarks/a-ban/food-section.png` (`1440×900` scrolled ~55%)
  - `references/design/benchmarks/a-ban/desktop-full.png` (`1440px` full-page scroll capture)
  - `references/design/benchmarks/a-ban/mobile.png` (`390×844` mobile initial viewport)

---

## 1. Verified Visual & Computed-Style Observations (Facts Only)

1. **Navigation (`AB-01`):**
   - Rendered height: `65px`, transparent background (`rgba(0, 0, 0, 0)`) layered directly over the full-bleed hero photograph.
   - Left: compact geometric brand mark (`A BẢN`). Right: 6 crisp uppercase single-line links (`VỀ A BẢN`, `THỰC ĐƠN`, `TIN TỨC VỀ BẢN`, `NHỊP SỐNG Ở BẢN`, `ĐẶT BÀN`, `VIE`), no boxed pill buttons.
   - Mobile (`390×844`): brand mark left + minimal 3-line white hamburger icon right, floating over the full-bleed hero photo.

2. **Full-Bleed Atmospheric Hero (`AB-01`):**
   - Section height: `918px` (filling the entire `900px` desktop viewport and `844px` mobile viewport).
   - Visual: Deep nocturnal foliage framing a warm golden-lit vernacular stone-and-plaster facade.
   - Copy: Single centered poetic quote `“Đưa bản làng xa xuống lòng thành phố”` in clean medium-weight light typography — no left-aligned SaaS marketing paragraph, no feature bullets, no boxed card.

3. **Rhythmic Band Alternation (`AB-02`):**
   - Verified computed section backgrounds alternate deliberately without repeating container boxes:
     - Hero: full-bleed dark-lit photograph (`y: 0`, `h: 918px`)
     - Credibility / Feature Split: warm cream `rgb(246, 239, 230)` (`y: 900`, `h: 749px`) — portrait poster left, quiet typography + 2 sharp rectangular buttons right.
     - Cultural Welcome Split: deep earthy terracotta-brown `rgb(133, 61, 22)` (`y: 1649`, `h: 650px`) — quiet light text left, interior photograph framed with delicate extended hairline corner ticks right.
     - Design Inspiration Strip: clean white/light canvas (`y: 2412`, `h: 650px`) — centered medium-weight heading (`38px`, `weight: 600`), 3-image edge-to-edge panoramic strip with zero borders/cards, concise centered narrative below, single delicate outlined button.
     - Food Feature & Overlapping Proposal Panel (`AB-03`): full-bleed food table photograph (`y: 3973`, `h: 648px`) with a tall vertical deep-earth panel (`Thực đơn đề xuất`) overlapping the right side, listing hairline-separated rows (`Title · Price →`).
     - Testimonial Quote Band: full-bleed atmospheric backdrop with centered translucent deep-earth quote panel and subtle oversized quotation marks (`y: 4821`, `h: 630px`).
     - Panoramic Map Band (`AB-04`): edge-to-edge full-width interactive map (`y: 5451`, `h: 450px`) leading directly into a compact earthy footer (`rgb(133, 61, 22)`).

4. **Typography Restraint (`AB-05`):**
   - Verified computed headings: `fontFamily: SVN-Hydrella, sans-serif`, `fontSize: 38px`, `fontWeight: 600` (medium/semibold — never oversized `900` black marketing headlines).
   - Generous vertical whitespace (`80px–110px` breathing zones) between sections lets every image and heading command calm attention.

---

## 2. Design Interpretation & Adaptation Guardrails for GÓC ĂN NGON

- **Translate:**
  - Transparent floating navigation integrated into an atmospheric full-bleed hero (transitioning to cream on scroll / inner pages).
  - Restrained `font-semibold` (`600`) display hierarchy paired selectively with `Lora` italic instead of screaming `900` display weights.
  - Rhythmic alternation of warm cream (`#F5EEDC`), deep olive (`#35482E`), and warm terracotta (`#934B2B`) bands — never repeating boxed cards across consecutive sections.
  - The overlapping vertical index panel (`AB-03`) adapted for GÓC ĂN NGON's **3 Discovery Pathways** (`Tìm món hợp gu`, `Surprise Me!`, `Khám phá bản đồ`).
  - The clean hairline extended corner-tick image frame (`AB-02`) for the featured Local Story.
  - Edge-to-edge full-width Map Band (`AB-04`) instead of a cramped sidebar widget.
- **Must NOT copy:**
  - Floating social/phone/Zalo button stack on the right edge (clutters utility discovery).
  - Fine-dining / Michelin restaurant luxury positioning, set-menu pricing (`$20/khách`), or table-reservation forms.
  - Mountain-village brocade motifs, stone interiors, or any A Bản photography/logo/copy.
