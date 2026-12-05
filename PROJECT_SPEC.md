# PROJECT_SPEC — GÓC ĂN NGON V3.0

**Tagline:** Quán nhỏ, cơ hội lớn.  
**Version:** V3.0 (supersedes historical V2.1 on result cap: max 5 vendors instead of 3).  
**Status:** Phase 0 — Project Foundation (Demo Mode Only; no live real-vendor publication until Gate G2).

## 1. Mission & Beneficiaries
GÓC ĂN NGON is a non-profit Vietnamese university social-impact discovery and decision-support platform (Digital Inclusion & Livelihood Support).
- **Primary beneficiaries:** Small independent food vendors, street food carts, and local stalls with limited digital visibility who voluntarily want and can serve additional customers.
- **Secondary beneficiaries:** University students near Foreign Trade University (FTU) Campus II, Ho Chi Minh City seeking convenient, affordable, and transparent food choices.
- **Non-commerce boundary:** Not an e-commerce marketplace, delivery app, payment gateway, or public star-rating leaderboard.

## 2. Product Principles
- Mobile-first Vietnamese user interface.
- Convenience without choice overload (**0–5 distinct eligible vendors** in Food Session; **1 vendor per reveal, max 3 reveals** in Surprise Me).
- Hard constraints are never silently relaxed.
- Fair vendor exposure within comparable relevance bands (`E = (I + 2) / (N + 4)`). No paid ranking or popularity-driven ranking.
- Transparent field provenance (source + last updated timestamp); **never** issue food safety certification or hygiene scores.
- No mandatory public user accounts.
- Strict separation between **demo** and **production** data modes. Every synthetic record carries a visible `DỮ LIỆU MÔ PHỎNG` notice and disables live Google Maps directions.

## 3. Public & Admin Route Map
| Route | Module | Phase Target |
| :--- | :--- | :--- |
| `/` | Editorial Landing Page + Dynamic Discovery Preview | Phase 0 (initial) & Phase 1 |
| `/food-session` | 4-step Food Preference Questionnaire | Phase 2 |
| `/results` | Fair Discovery Results (0–5 unique vendors) | Phase 2 & Phase 3 |
| `/surprise` | Weighted Random Discovery (1 + 2 rerolls) | Phase 3 |
| `/explore` | Interactive Map & Synchronized Filterable List | Phase 4 |
| `/vendors/:slug` | Vendor Profile, Provenance, Story Card, Feedback/Report | Phase 4 |
| `/stories` | Approved Local Vendor Stories | Phase 4 |
| `/trust` | Information Transparency & Food Safety Policy | Phase 4 |
| `/about` | Social Mission & Verified Pilot Scope | Phase 4 |
| `/privacy` | Privacy & Minimal Data Notice | Phase 4 |
| `/admin` | Protected Moderation, Onboarding, Analytics & CSV | Phase 5 & Phase 6 |

## 4. Pilot Scope & Gates
- **Target pilot:** ~10 consenting, screened vendors near FTU Campus II, 40–60 voluntary student testers, 4-week timeline.
- **G1:** Preliminary two-sided demand validation.
- **G2:** Real vendor onboarding, signed consent, legal/food-safety screening, moderation ownership, and passing technical/security gates (AC01–AC17).
- **G3:** Evaluation, digital asset handover, and maintenance or responsible retirement.
