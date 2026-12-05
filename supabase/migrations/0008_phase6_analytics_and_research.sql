-- GÓC ĂN NGON — Phase 6 Additive Migration (PostgreSQL Portability Mirror)
-- Note: Local SQLite is the active runtime database for Functional MVP Demo (D38/D40).
-- This migration preserves 1:1 schema portability for future PostgreSQL/Supabase environments
-- without activating Real Pilot or claiming live Remote Supabase verification (Gate 5.1 remains unapproved).

CREATE TABLE IF NOT EXISTS public.analytics_sessions (
  session_id TEXT PRIMARY KEY,
  journey_id TEXT NOT NULL,
  catalog_mode TEXT NOT NULL CHECK (catalog_mode IN ('public_demo', 'internal_preview', 'real_pilot')),
  event_origin TEXT NOT NULL CHECK (
    event_origin IN ('automated_test', 'synthetic_simulation', 'staff_test', 'human_demo_test', 'human_usage', 'unknown')
  ),
  discovery_method TEXT NOT NULL CHECK (discovery_method IN ('food_session', 'surprise_me', 'explore_map', 'direct')),
  environment TEXT NOT NULL DEFAULT 'demo_local',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'ok', 'empty', 'failed', 'expired')),
  eligible_vendor_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  generated_vendor_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  eligible_count INTEGER NOT NULL DEFAULT 0 CHECK (eligible_count >= 0),
  generated_count INTEGER NOT NULL DEFAULT 0 CHECK (generated_count >= 0),
  filters_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  processing_ms DOUBLE PRECISION CHECK (processing_ms IS NULL OR processing_ms >= 0),
  search_to_result_ms DOUBLE PRECISION CHECK (search_to_result_ms IS NULL OR search_to_result_ms >= 0),
  research_cohort TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_analytics_sessions_mode_origin_time
  ON public.analytics_sessions (catalog_mode, event_origin, created_at DESC);

CREATE TABLE IF NOT EXISTS public.analytics_events (
  event_id TEXT PRIMARY KEY,
  schema_version TEXT NOT NULL DEFAULT '6.0.0',
  event_type TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  journey_id TEXT,
  session_id TEXT REFERENCES public.analytics_sessions(session_id) ON DELETE RESTRICT,
  recommendation_id TEXT,
  catalog_mode TEXT NOT NULL CHECK (catalog_mode IN ('public_demo', 'internal_preview', 'real_pilot')),
  event_origin TEXT NOT NULL CHECK (
    event_origin IN ('automated_test', 'synthetic_simulation', 'staff_test', 'human_demo_test', 'human_usage', 'unknown')
  ),
  discovery_method TEXT NOT NULL CHECK (
    discovery_method IN ('food_session', 'surprise_me', 'explore_map', 'direct', 'operations')
  ),
  environment TEXT NOT NULL DEFAULT 'demo_local',
  vendor_id TEXT,
  candidate_vendor_id TEXT,
  location_id TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  CHECK (NOT (vendor_id IS NOT NULL AND candidate_vendor_id IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_analytics_events_mode_origin_type_time
  ON public.analytics_events (catalog_mode, event_origin, event_type, received_at DESC);

CREATE INDEX IF NOT EXISTS idx_analytics_events_session
  ON public.analytics_events (session_id, event_type);

CREATE TABLE IF NOT EXISTS public.analytics_voluntary_feedback (
  feedback_id TEXT PRIMARY KEY,
  session_id TEXT REFERENCES public.analytics_sessions(session_id) ON DELETE SET NULL,
  catalog_mode TEXT NOT NULL CHECK (catalog_mode IN ('public_demo', 'internal_preview', 'real_pilot')),
  event_origin TEXT NOT NULL CHECK (
    event_origin IN ('automated_test', 'synthetic_simulation', 'staff_test', 'human_demo_test', 'human_usage', 'unknown')
  ),
  vendor_id TEXT,
  candidate_vendor_id TEXT,
  found_suitable TEXT CHECK (found_suitable IN ('yes', 'no', 'skip')),
  decision_seconds INTEGER CHECK (decision_seconds IS NULL OR (decision_seconds >= 0 AND decision_seconds <= 7200)),
  first_discovery TEXT NOT NULL CHECK (first_discovery IN ('yes', 'no', 'unknown', 'skip')),
  info_helpful TEXT NOT NULL CHECK (info_helpful IN ('accurate', 'minor_diff', 'inaccurate', 'skip')),
  opened_maps TEXT CHECK (opened_maps IN ('yes', 'no', 'skip')),
  self_reported_visit TEXT NOT NULL DEFAULT 'skip' CHECK (self_reported_visit IN ('yes', 'no', 'skip')),
  self_reported_purchase TEXT NOT NULL DEFAULT 'skip' CHECK (self_reported_purchase IN ('yes', 'no', 'skip')),
  satisfaction_score INTEGER CHECK (satisfaction_score IS NULL OR (satisfaction_score BETWEEN 1 AND 5)),
  comment_sanitized TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.ux_research_records (
  record_id TEXT PRIMARY KEY,
  participant_code TEXT NOT NULL,
  cohort TEXT NOT NULL DEFAULT 'demo_ux_cohort_1',
  task_id TEXT NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('current_behavior', 'goc_an_ngon')),
  task_order TEXT NOT NULL CHECK (task_order IN ('AB', 'BA')),
  duration_seconds DOUBLE PRECISION CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  completion_status TEXT NOT NULL CHECK (completion_status IN ('completed', 'failed', 'timeout')),
  constraint_satisfied BOOLEAN NOT NULL DEFAULT FALSE,
  ease_of_use INTEGER CHECK (ease_of_use IS NULL OR (ease_of_use BETWEEN 1 AND 5)),
  confidence_score INTEGER CHECK (confidence_score IS NULL OR (confidence_score BETWEEN 1 AND 5)),
  satisfaction_score INTEGER CHECK (satisfaction_score IS NULL OR (satisfaction_score BETWEEN 1 AND 5)),
  first_discovery TEXT NOT NULL DEFAULT 'unknown' CHECK (first_discovery IN ('yes', 'no', 'unknown')),
  notes TEXT NOT NULL DEFAULT '',
  actor_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (participant_code, task_id, method)
);

CREATE TABLE IF NOT EXISTS public.fair_discovery_experiments (
  experiment_id TEXT PRIMARY KEY,
  dataset_id TEXT NOT NULL,
  dataset_hash TEXT NOT NULL,
  algorithm_version TEXT NOT NULL,
  business_rule_version TEXT NOT NULL,
  random_seed INTEGER NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('food_session', 'surprise_me')),
  session_count INTEGER NOT NULL CHECK (session_count > 0),
  parameters_json JSONB NOT NULL,
  assumptions_json JSONB NOT NULL,
  result_summary_json JSONB NOT NULL,
  runtime_ms DOUBLE PRECISION NOT NULL CHECK (runtime_ms >= 0),
  environment TEXT NOT NULL DEFAULT 'demo_local',
  actor_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
