Database contract (logical, not applied migration)
Use PostgreSQL, UUID production IDs (demo IDs are text fixtures mapped at import), timestamptz UTC, local schedule weekdays ISO 1–7 and HH:mm. Money integer VND. Private schema or deny direct public table access; expose explicit safe projections via server API. No select * on mixed tables. All tables have created_at/updated_at where appropriate. Validate constraints in DB and server.


Table
	Fields (in addition to ID)
	Constraints / access
	vendors
	slug, name, vendor_type, description, story, story_approved, status, is_demo, screening_status, blocking_flag, verified_at, expires_at, service_minutes, takeaway, dine_in, approved_photo_keys
	unique slug; state enum; nonnegative estimate; private base table
	menu_items
	vendor_id, name, price_vnd, category, taste_tags, ingredients, ingredients_complete, cross_contact_known, cross_contact_ingredients, vegetarian, available
	FK vendor; price integer >=0; nullable unknown; private write
	selling_points
	vendor_id, label, lat, lng, is_public_approved, location_reviewed, is_demo
	lat/lng valid range; only approved point in public projection
	selling_schedules
	point_id, weekday_iso, start_local, end_local, active, confirmed_at, confirmed_until, override_status
	FK point; start!=end; overnight allowed; confirmed status expires
	field_surveys
	vendor_id, reviewer_id, survey_at, observations JSONB, legal_review_status, source_by_field JSONB, private_evidence_keys
	admin only, private storage
	vendor_consents
	vendor_id, scope JSONB, granted_at, expires_at nullable, revoked_at nullable, reviewer_id, private_evidence_key
	publish scope explicit, photo/story separately; latest effective consent; private
	food_sessions
	mode, opaque_token_hash, filters JSONB, created_at, expires_at, data_mode, is_staff_test, state
	mode food/surprise; token unique; explicit submit idempotency key unique scoped to actor
	recommendation_events
	session_id, vendor_id, item_id, point_id, eligible_at, relevance, exposure_snapshot_n/i, generated_at nullable, position nullable, reveal_index nullable, impression_at nullable
	unique(session_id,vendor_id); I requires generated + eligible; unique(session_id,reveal_index) for nonnull reveal; not public
	interaction_events
	session_id, vendor_id, event_type, idempotency_key, occurred_at
	types profile_open/directions/skip/reroll etc.; unique event key; validate referenced vendor
	feedback
	session_id nullable, vendor_id, purchased, first_discovery, info_accuracy, rating nullable, comment, moderation_status, submitted_at
	private; optional contact separate restricted table; no auto-publish; unique purchase attribution per session/vendor
	reports
	vendor_id, session_id nullable, category, severity, summary, occurred_at nullable, state, resolution, reviewer_id
	private, urgent flag; no public accusation
	admin_members
	auth_user_id, role, active
	server-validated roles: owner/editor/moderator/analyst; never self-assign
	audit_log
	actor_id, action, entity_type, entity_id, timestamp, sanitized_change
	append-only privileged service, exclude evidence/PII
	

Indexes: vendors(status,expires_at,is_demo); menu_items(vendor_id,category,price_vnd); selling_points(vendor_id); schedules(point_id,weekday_iso); sessions(mode,created_at,data_mode); recommendation_events(vendor_id,session_id), reports(state,severity,created_at). Use cascade only for explicitly approved deletions; preserve de-identified aggregates as permitted. Use transaction/RPC to create session + all eligible rows + selected results; lock session for reveal, unique constraints and idempotency. Server validates expiry, consent and flag for all reads. Store consent/safety evidence privately, use short-lived authorized access, no public bucket for these records.
Mapping demo fixtures
JSON files under data/demo use vendor_id/item_id/point_id text IDs and ISO timestamps. data/demo/context.json provides synthetic landmark and fixed time; exposure_history.json is aggregated historical fixture, not production event ledger. field_surveys.json and vendor_consents.json are mock test records only. Import in development only. Do not seed production. Demo schema validated by scripts/validate_pack.py.
Publication transitions
DRAFT -> PENDING -> PUBLISHED if all gates; PENDING -> REJECTED; PUBLISHED -> PAUSED on expiry, risk, consent withdrawal or manual action. PAUSED -> PENDING for reassessment, only then PUBLISHED. Audit every transition. Read gate checks current facts even if state flag has not been updated by a job.