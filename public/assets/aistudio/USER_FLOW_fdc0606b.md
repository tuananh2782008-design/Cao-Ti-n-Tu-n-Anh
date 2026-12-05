User journeys
flowchart TD
 A[Trang chu] --> B[Food Session]
 A --> C[Surprise Me]
 A --> D[Explore map/list]
 B --> E[Hard filters + relevance + fair exposure]
 C --> E
 E --> F[0-5 results or 1 reveal]
 F --> G[Vendor profile]
 F --> H[Edit filters or skip]
 D --> G
 G --> I[Directions / voluntary feedback / report]

Food Session: select category → budget → time → landmark/radius → optional tastes and exclusions → review/submit → results. Back retains values. Explicit filter change creates new session. Results shows actual count; no infinite refresh to browse; Explore separate. Surprise: select limits → reveal → view detail or reroll (2 additional) → after limit use Explore or restart. A server-issued session stores selected IDs; repeat requests with same reveal index return same selection if still eligible. If none, no result (not a random invalid vendor). Use short accessible reveal, no pressure to buy. Explore: pick landmark and time → filters → map/list → select marker/card → profile. On small screens toggle map/list; map provider failure never blocks list. Demo schematic only. Admin: login → create draft → fieldwork/consent → pending review → publish if all gates → update weekly → pause on expiry/risk → review restore. Every change logged. Public report intake -> urgent or standard queue -> owner review -> resolution; no publication of sensitive report text.