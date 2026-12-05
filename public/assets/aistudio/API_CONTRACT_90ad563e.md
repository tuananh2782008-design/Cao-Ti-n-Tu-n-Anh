API contract (proposed routes)
Server validates schema, auth, mode, rate limits and session ownership. IDs opaque in production. Never accept client counts, computed rank or current vendor status. JSON error shape {code,message,requestId}; no stack traces or secrets. 400 invalid input, 401 unauthenticated, 403 forbidden, 404 unavailable, 409 conflict/limit, 429 throttled, 503 dependency down. Vietnamese safe UI messages.


Method / endpoint
	Input
	Output
	POST /api/sessions
	mode, filters, idempotency key
	session token via cookie; up to 5 results for food, 1 initial reveal for surprise, eligibility count, expiry
	GET /api/sessions/current
	session cookie
	persisted currently valid results, remaining reveals; no new impressions
	POST /api/sessions/reveal
	expected revealIndex (2 or 3), idempotency key
	one valid new result or empty, remaining; duplicate returns persisted result if valid
	GET /api/vendors/[slug]
	slug
	public profile projection or 404
	GET /api/explore
	validated location/time/filter query
	eligible cards + markers; pagination if needed
	POST /api/events
	session, vendor, event type, unique idempotency key
	accepted/deduplicated; verify eligible and generated for impression
	POST /api/feedback
	vendor, purchased, optional first discovery/accuracy/rating/comment
	private receipt; no public post
	POST /api/reports
	vendor, category, minimal description, optional contact
	private receipt, immediate advice if urgent, urgent queue + suppression
	/api/admin/*
	authenticated authorized role
	CRUD, review, audit, export; protected on every method
	

Filter shape: {category, maxPriceVnd, maxDistanceM, maxMinutes, landmarkId, intendedAt, serviceMode, tastePreferences, excludedIngredients, allergyRelated, vegetarianRequired}. category any/full_meal/light/snack; service any/takeaway/dine_in. Caps positive integers or null for no constraint; no negative/NaN. intendedAt ISO offset time; normalize timezone. Taste preferences list supported tags; unknown values invalid. Location from configured landmark list; do not require precise user GPS. For an unknown location reject or ask select landmark. Public response card includes vendorId, slug, itemId/name/price, distance estimate, time estimate, schedule state, provenance/date, matchedReasons, demo flag. No private fields.
Transaction contract
Start retries use same request key -> same session/results. Revalidate public gate before returning stored selection. Reveal retries scoped by session/index and key; lock row; never repeat or exceed 3. Actual impression can only attach to an existing generated recommendation and current eligible profile; unique session/vendor. Client-visible event is a measurement signal, not proof of human purchase. Do not create N from arbitrary client events. On partial DB failure rollback, not increment phantom counters. All report/suspension updates atomic where severe, notify moderator separately with retry.