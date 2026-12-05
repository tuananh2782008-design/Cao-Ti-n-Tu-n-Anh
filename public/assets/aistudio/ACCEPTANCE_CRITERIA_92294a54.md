Acceptance criteria — release checklist
Use tests/fixtures/test_cases.json for deterministic behavior, tests/MANUAL_QA.md for application-only checks. No test is marked passed merely because code exists.


AC
	Requirement
	Pass condition / evidence
	AC01
	F01/02
	mobile landing, 3 CTAs work, back preserves form, labels keyboard accessible
	AC02
	BR01–04/16–18
	0–5 unique vendors, correct matched item and caps, no silent relaxation; automated fixtures
	AC03
	BR05/06/23
	all public surfaces exclude blocked, stale, consent revoked; integration and cache test
	AC04
	BR07/19
	exact exposure formula/bands/ties; deterministic fixtures, same eligible sets for counterfactual
	AC05
	BR09/22
	weighted selection, no repeats, limit 3, retries/concurrent requests cannot increment
	AC06
	BR10
	overnight, boundaries, Asia/Ho_Chi_Minh, predicted/confirmed labels
	AC07
	BR08/12
	eligible/generated/impression distinct, refresh dedup, events verified server-side
	AC08
	F06
	map/list sync, time filters, attribution, fallback, approved coordinates; no live GPS claim
	AC09
	F07/BR21
	only approved content, source dates, valid direction link in live only, story optional
	AC10
	BR11/20
	no safety score, report privacy, urgent suspension and human review, controlled restore
	AC11
	BR13
	exclusions unknown fail closed, no allergy guarantee
	AC12
	BR14
	server auth + RLS + storage tests, no private fields or secrets
	AC13
	BR15
	demo marked on all screens, no live directions, no demo production metrics
	AC14
	F10/BR24
	CSV, analytics categories and sample size clear, no fabricated sales or causal claims
	AC15
	all
	loading/error/empty, mobile 360/390/768/1280, focus, contrast, reduced motion
	AC16
	operational
	G1/G2 approved, 10 real consenting screened profiles (or explicitly approved scope change), owner and response plan, retention and shutdown plan
	AC17
	release
	actual build/lint/typecheck/unit/integration/e2e logs; documented remaining issues; human staging review
	

Reference tests passing is NOT AC17. Mark each AC as PASS/FAIL/NOT RUN, link commit, command/output, reviewer and date. Critical safety/auth/data leakage failure blocks release. Report known limitations and actual impact only.