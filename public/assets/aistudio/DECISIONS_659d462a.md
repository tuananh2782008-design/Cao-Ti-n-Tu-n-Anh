Decisions and assumptions register
Status: APPROVED = user-established scope; DEFAULT = implementation choice proposed for phase 0 review; BLOCKED = human confirmation required before pilot.


ID
	Status
	Decision
	D01
	APPROVED
	Food Session maximum 5 distinct vendors; 3 in V2.1 and checklist screenshot is superseded.
	D02
	APPROVED
	Keep all checked features and 10 consenting vendor profiles before pilot. Surprise Me retained.
	D03
	DEFAULT
	Surprise: initial reveal + 2 rerolls, no repeats. New session only on deliberate restart or filter change; refresh restores state.
	D04
	DEFAULT
	7-day information expiry from last verified update (V2.1), exactly at expiry excluded. Set configurable.
	D05
	DEFAULT
	Fairness E=(I+2)/(N+4), band 10 points, w=0.2+0.8*(1-E), history rolling 28 days, split by mode; approved concept not validated optimum.
	D06
	DEFAULT
	N counts distinct sessions with vendor passing all hard filters; I counts distinct actual card impressions in same mode/window, joined to eligible session. Generated recommendations stored separately.
	D07
	DEFAULT
	Result positions rotate within each selected relevance band via stable session hash; fairness selection sorted by E ascending; ties least recently generated then stable hash. New vendors prior E=0.5, monitored; do not guarantee exposure if no eligible demand.
	D08
	DEFAULT
	User picks campus landmark; straight-line distance shown as such. Estimated travel minutes from distance × 1.3 / 75 m/min one way rounded up; plus service estimate. Not routing or guaranteed time. Unknown service estimate excluded when max time selected.
	D09
	DEFAULT
	Timezone Asia/Ho_Chi_Minh; intended purchase time is explicit local time, default now. Scheduled only if start <= time < end, overnight handled. No live tracking.
	D10
	DEFAULT
	Relevance 100 × matching optional preferences / count of specified optional preferences (equal weight); none specified = 100. Unknown optional value earns no match. Meal category selected (not any) is hard. Dine/takeaway selected as required is hard.
	D11
	DEFAULT
	Actual card impression: ≥50% visible for ≥1 continuous second; dedup (session,vendor). Report by mode; generated vs actual distinct. No count on refresh; render persisted results, recheck eligibility.
	D12
	DEFAULT
	No public user accounts; opaque random session token in same-site cookie, expiry 24h; one session per search intent, not tied to person. No tracking across unrelated sites.
	D13
	DEFAULT
	Severe reports precautionarily suppress listing immediately on validated intake (not a finding of fault), alert moderator; rate limits and private review. Restore only after required review and applicable official clearance.
	D14
	DEFAULT
	Demo environment separate from production; synthetic vendors never link to actual maps/directions. Demo coordinates fictitious and map uses schematic mode.
	D15
	DEFAULT
	Stack Next App Router / TS / Tailwind / Supabase / Leaflet / Vercel; versions resolved and pinned at phase 0.
	D16
	BLOCKED
	Confirm actual pilot boundary, map provider/terms, owner for reports, real data retention, legal/ATTP screening and approval, vendor consent. No launch until resolved.
	D17
	DEFAULT
	Severe allergy requests with unknown or uncertain ingredient/cross-contact information exclude item; never promise allergy safety. No mandatory consumption.
	D18
	DEFAULT
	Feedback remains private/moderated; no public star leaderboard. User can submit without contact; optional contact separately restricted.
	

D05–D11 are explicit technical refinements to the previous blueprint, designed to remove ambiguity. Confirm in Phase 0; do not represent as user-validated findings. If changed, update fixtures and acceptance tests in same commit.