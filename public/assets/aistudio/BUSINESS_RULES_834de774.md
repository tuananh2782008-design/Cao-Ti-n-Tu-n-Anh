Business rules (normative)
ID
	Rule
	Expected
	BR01
	More than 5 eligible vendors
	Food Session <=5 unique vendor IDs
	BR02
	Fewer than 5
	Return all eligible, no filler
	BR03
	No match
	Empty state; never silently relax
	BR04
	Price cap
	Matched item actual price <= cap, not vendor minimum unrelated to matched item
	BR05
	Visibility gate
	Published + valid consent + screening clear + current + valid public point + no block, all required
	BR06
	Revoked consent or stale
	Remove from every public surface, invalidate cache
	BR07
	Fairness
	Rank within comparable relevance bands only
	BR08
	Refresh/retry
	Same session, idempotent stats; no duplicate events
	BR09
	Surprise
	1 result per reveal; 3 max; no repeat vendor; explicit restart
	BR10
	Schedule
	Half-open local interval; overnight supported; predicted ≠ confirmed
	BR11
	Safety
	No certification/score; serious report suppresses, urgent review
	BR12
	Analytics
	Directions != visit != purchase != revenue
	BR13
	Dietary constraints
	Unknown relevant ingredients/cross-contact not represented as compliant
	BR14
	Authorization
	Admin server-side role check; anonymous cannot access internal records
	BR15
	Demo
	Separate data, obvious label, no real-world directions or pilot metrics
	BR16
	Distance/time
	Inclusive caps; unknown estimate fails selected hard cap; disclose heuristic
	BR17
	Soft preferences
	Do not exclude on soft mismatch; equal-weight relevance per D10
	BR18
	Same vendor multiple items
	Select highest relevance item then cheaper, then stable item ID
	BR19
	Data consistency
	Non-negative prices/estimates; I<=N; no client-supplied stats
	BR20
	Reports
	Private, no public accusations, no automatic restoration; moderator audit
	BR21
	Consent scope
	Approved photos/stories only; no private contact or evidence public
	BR22
	Session filters changed
	New intent, old stats unchanged, explicit submit; reroll preserves filters
	BR23
	Publication state changed
	Revalidate before all reads/reveals; never return blocked vendor on refresh
	BR24
	Purchase tracking
	Voluntary self-report separate from vendor-confirmed; dedup same anonymous session/vendor, not proof of incremental sales
	

Edge: If an originally eligible vendor becomes invalid during session, remove; reroll may select only initially eligible and currently valid remaining vendors. Do not generate a replacement automatically on refresh. User can explicitly restart. Do not record exposure for cards never viewed.