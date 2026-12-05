Application QA (not run by source pack)
ID
	Steps
	Expected
	M01
	Open landing at 360/390/768/1280; keyboard navigate, 200% zoom, reduced motion
	no overflow, clear focus, 3 functional CTAs
	M02
	Complete Food Session, back, submit, refresh
	prefs preserved, 0–5, no phantom events
	M03
	Surprise reveal, retry same key, two concurrent rerolls
	persisted result, no repeated vendors/max3
	M04
	Pause/revoke/expire listing; refresh prior results, direct URL, map and story
	excluded immediately, safe unavailable state
	M05
	Map service blocked
	list remains usable, attribution when map works
	M06
	Demo environment
	visible demo label, no live directions or pilot stats
	M07
	Anonymous requests to internal API, storage, admin
	401/403 or denied; no sensitive fields
	M08
	Editor attempts role assignment; inactive admin request
	denied server-side and by DB
	M09
	Submit severe report; refresh public; review then attempt unauthorized restore
	immediate suppression, private urgent queue, audit; restore only after authorized clearance
	M10
	Send forged eligibility, impression for non-generated vendor, duplicate events
	reject/dedup; no corrupted stats
	M11
	Display card below fold then scroll, hold >=1s at >=50%
	count actual view only; refresh not duplicate
	M12
	Submit feedback/purchase and directions
	distinct events, private feedback, no automatic sale claim
	M13
	Inspect bundle and Git diff for secrets; attempt CSV formula injection and XSS
	none exposed, neutralized input
	M14
	Real onboarding with incomplete screening or unknown source
	publication denied; no fake proof
	M15
	Schedule boundary, confirmed expiry, overnight
	accurate local timezone and predicted label
	M16
	Network failure, no matches, invalid filter
	usable recovery; no silent constraint relaxation
	

Run on staging with synthetic data. Record commit, browser/device, time, test output, screenshot and reviewer. Mark PASS/FAIL/NOT RUN. Critical safety/privacy/security fail blocks release. These tests require the real app and are not passed by Python oracle.