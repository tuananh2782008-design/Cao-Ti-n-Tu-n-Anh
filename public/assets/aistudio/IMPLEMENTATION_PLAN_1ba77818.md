Implementation and release gates
Phase
	Target
	Output and acceptance gate
	00
	day 1
	audit repo, confirm DECISIONS, install pinned stack, docs, fixtures, route skeleton; initial landing; no full backend
	01
	day 1–2
	public layout, responsive components, accessibility states, visual review
	02
	day 3–4
	Food Session + 0–5 results; hard filter tests; mock adapter
	03
	day 5–6
	shared ranking and Surprise Me; port oracle fixtures to Vitest; deterministic RNG injection
	04
	day 7–8
	profiles, story, map/list, directions, reports/feedback UI; demo map fallback
	05
	day 9–11
	Supabase migrations, auth/RLS, protected admin, replace mock with real adapter; transaction tests
	06
	day 12–13
	validated analytics, severity queue, audit, CSV; concurrency and privacy tests
	07
	day 14
	full QA, accessibility, real data gate review, staging only with approval
	

Parallel social project (4 weeks): W1 G1/Empathize/Define; W2 ideate and V1 + fieldwork; W3 Test V1/iterate V2, screening and G2; W4 pilot/evaluation/G3. Schedule is an estimate not promise. If blocked, demo-only and report limitation.


Team 9: PL 1; Research & Impact 2; Fieldwork & Vendor 2; Product & Technology 2 (share design role); Comms & Documentation 2. If 8, reduce Comms to 1. PL is Product Owner; field team handles consent, source and moderation; dev cannot invent facts. Budget proposal 700k (domain optional 200k, print/QR 150k, fieldwork/help 250k, reserve 100k).


Each phase: inspect repo, read relevant sources, list conflicts, plan, implement small changes, run checks, actual results, known blockers, human acceptance, update CHANGELOG. Do not deploy production or destructive migrations without approval. Record dependencies in STACK_VERSIONS and user-approved decisions.