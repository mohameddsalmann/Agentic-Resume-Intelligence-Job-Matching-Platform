-- Candidate Copilot v1 — Initial Schema, RLS, Storage, Quotas & Private LangGraph Schema
-- Safe to run once against a fresh Supabase PostgreSQL database.

-- 1. Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "vector";

-- 2. Private LangGraph checkpoint schema (isolated from Supabase PostgREST API)
CREATE SCHEMA IF NOT EXISTS langgraph;
REVOKE ALL ON SCHEMA langgraph FROM PUBLIC, anon, authenticated;

-- 3. Utility trigger for updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 4. Master Profiles (single verified source of truth per user)
CREATE TABLE IF NOT EXISTS public.master_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source_file_uri TEXT,
  source_filename TEXT,
  parse_diagnostics_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  profile_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  source_markdown TEXT NOT NULL DEFAULT '',
  hyperlinks_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  completeness_score INTEGER NOT NULL DEFAULT 0 CHECK (completeness_score BETWEEN 0 AND 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id)
);

CREATE TRIGGER trg_master_profiles_updated_at
  BEFORE UPDATE ON public.master_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.master_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "master_profiles_select_own" ON public.master_profiles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "master_profiles_insert_own" ON public.master_profiles FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "master_profiles_update_own" ON public.master_profiles FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "master_profiles_delete_own" ON public.master_profiles FOR DELETE USING (auth.uid() = user_id);

-- 5. Tailor Sessions (maps app user_id -> LangGraph thread_id with ownership & locking)
CREATE TABLE IF NOT EXISTS public.tailor_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  thread_id UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  status TEXT NOT NULL DEFAULT 'ingesting' CHECK (
    status IN (
      'ingesting',
      'awaiting_profile_review',
      'matching',
      'awaiting_clarification',
      'rewriting',
      'completed',
      'failed'
    )
  ),
  processing_lock_until TIMESTAMPTZ,
  last_error TEXT,
  target_role TEXT NOT NULL DEFAULT '',
  company_name TEXT NOT NULL DEFAULT '',
  jd_source_url TEXT,
  jd_raw_text TEXT NOT NULL DEFAULT '',
  source_file_uri TEXT,
  deep_vision_requested BOOLEAN NOT NULL DEFAULT false,
  coverage_before INTEGER CHECK (coverage_before BETWEEN 0 AND 100),
  coverage_after INTEGER CHECK (coverage_after BETWEEN 0 AND 100),
  parse_tier TEXT,
  token_usage_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tailor_sessions_user_created ON public.tailor_sessions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tailor_sessions_thread ON public.tailor_sessions (thread_id);

CREATE TRIGGER trg_tailor_sessions_updated_at
  BEFORE UPDATE ON public.tailor_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.tailor_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tailor_sessions_select_own" ON public.tailor_sessions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "tailor_sessions_insert_own" ON public.tailor_sessions FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "tailor_sessions_update_own" ON public.tailor_sessions FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "tailor_sessions_delete_own" ON public.tailor_sessions FOR DELETE USING (auth.uid() = user_id);

-- 6. Saved CV Versions (finalized domain entity — fast reads without checkpoint blobs)
CREATE TABLE IF NOT EXISTS public.cv_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id UUID NOT NULL REFERENCES public.tailor_sessions(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL DEFAULT 1,
  template_id TEXT NOT NULL DEFAULT 'classic_harvard' CHECK (template_id IN ('classic_harvard', 'modern_minimal')),
  layout_settings_json JSONB NOT NULL DEFAULT '{"density":"normal","fontScale":1.0,"margins":"normal"}'::jsonb,
  tailored_cv_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  bullet_decisions_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  coverage_report_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (session_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_cv_versions_user_session ON public.cv_versions (user_id, session_id);

CREATE TRIGGER trg_cv_versions_updated_at
  BEFORE UPDATE ON public.cv_versions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.cv_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cv_versions_select_own" ON public.cv_versions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "cv_versions_insert_own" ON public.cv_versions FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "cv_versions_update_own" ON public.cv_versions FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "cv_versions_delete_own" ON public.cv_versions FOR DELETE USING (auth.uid() = user_id);

-- 7. Daily Usage Quotas (Postgres-backed rate limiting without Redis in v1)
CREATE TABLE IF NOT EXISTS public.usage_quotas (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  quota_date DATE NOT NULL DEFAULT CURRENT_DATE,
  runs_used INTEGER NOT NULL DEFAULT 0 CHECK (runs_used >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, quota_date)
);

ALTER TABLE public.usage_quotas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usage_quotas_select_own" ON public.usage_quotas FOR SELECT USING (auth.uid() = user_id);
-- Writes go strictly through backend service role / atomic RPC below.
CREATE OR REPLACE FUNCTION public.try_consume_daily_quota(
  p_user_id UUID,
  p_limit INTEGER
)
RETURNS TABLE (allowed BOOLEAN, runs_used INTEGER, quota_limit INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.usage_quotas%ROWTYPE;
BEGIN
  INSERT INTO public.usage_quotas (user_id, quota_date, runs_used)
  VALUES (p_user_id, CURRENT_DATE, 0)
  ON CONFLICT (user_id, quota_date) DO NOTHING;

  UPDATE public.usage_quotas
  SET runs_used = public.usage_quotas.runs_used + 1,
      updated_at = now()
  WHERE user_id = p_user_id
    AND quota_date = CURRENT_DATE
    AND public.usage_quotas.runs_used < p_limit
  RETURNING * INTO v_row;

  IF FOUND THEN
    RETURN QUERY SELECT true, v_row.runs_used, p_limit;
    RETURN;
  END IF;

  SELECT * INTO v_row
  FROM public.usage_quotas
  WHERE user_id = p_user_id AND quota_date = CURRENT_DATE;

  RETURN QUERY SELECT false, COALESCE(v_row.runs_used, p_limit), p_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.try_consume_daily_quota(UUID, INTEGER) FROM PUBLIC, anon, authenticated;

-- 8. Achievement Bank (scaffolded for Phase 3 / v3 hybrid pgvector + BM25 search)
CREATE TABLE IF NOT EXISTS public.achievement_bank (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source_session_id UUID REFERENCES public.tailor_sessions(id) ON DELETE SET NULL,
  company TEXT NOT NULL DEFAULT '',
  role_title TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  source_quote TEXT NOT NULL DEFAULT '',
  metrics_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  verified BOOLEAN NOT NULL DEFAULT true,
  fts tsvector GENERATED ALWAYS AS (to_tsvector('english', coalesce(content, '') || ' ' || coalesce(role_title, '') || ' ' || coalesce(company, ''))) STORED,
  embedding vector(768),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_achievement_bank_user ON public.achievement_bank (user_id);
CREATE INDEX IF NOT EXISTS idx_achievement_bank_fts ON public.achievement_bank USING GIN (fts);

ALTER TABLE public.achievement_bank ENABLE ROW LEVEL SECURITY;
CREATE POLICY "achievement_bank_select_own" ON public.achievement_bank FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "achievement_bank_insert_own" ON public.achievement_bank FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "achievement_bank_update_own" ON public.achievement_bank FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "achievement_bank_delete_own" ON public.achievement_bank FOR DELETE USING (auth.uid() = user_id);

-- 9. Private Storage Bucket for CVs & ephemeral VLM page PNGs (5 MB cap)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'resumes',
  'resumes',
  false,
  5242880,
  ARRAY[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/png'
  ]
)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "resumes_select_own_folder" ON storage.objects
  FOR SELECT USING (bucket_id = 'resumes' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "resumes_insert_own_folder" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'resumes' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "resumes_delete_own_folder" ON storage.objects
  FOR DELETE USING (bucket_id = 'resumes' AND (storage.foldername(name))[1] = auth.uid()::text);

-- 10. Cleanup helper for expired anonymous users (7 days default)
CREATE OR REPLACE FUNCTION public.cleanup_expired_anonymous_users(p_days INTEGER DEFAULT 7)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_deleted INTEGER := 0;
  v_thread_ids TEXT[];
BEGIN
  SELECT array_agg(ts.thread_id::text)
  INTO v_thread_ids
  FROM public.tailor_sessions ts
  JOIN auth.users u ON u.id = ts.user_id
  WHERE u.is_anonymous = true
    AND u.created_at < now() - make_interval(days => p_days);

  IF v_thread_ids IS NOT NULL AND array_length(v_thread_ids, 1) > 0 THEN
    -- Delete LangGraph checkpoints if tables exist
    IF to_regclass('langgraph.checkpoints') IS NOT NULL THEN
      EXECUTE 'DELETE FROM langgraph.checkpoints WHERE thread_id = ANY($1)' USING v_thread_ids;
    END IF;
    IF to_regclass('langgraph.checkpoint_blobs') IS NOT NULL THEN
      EXECUTE 'DELETE FROM langgraph.checkpoint_blobs WHERE thread_id = ANY($1)' USING v_thread_ids;
    END IF;
    IF to_regclass('langgraph.checkpoint_writes') IS NOT NULL THEN
      EXECUTE 'DELETE FROM langgraph.checkpoint_writes WHERE thread_id = ANY($1)' USING v_thread_ids;
    END IF;
  END IF;

  DELETE FROM storage.objects
  WHERE bucket_id = 'resumes'
    AND (storage.foldername(name))[1] IN (
      SELECT id::text FROM auth.users
      WHERE is_anonymous = true
        AND created_at < now() - make_interval(days => p_days)
    );

  DELETE FROM auth.users
  WHERE is_anonymous = true
    AND created_at < now() - make_interval(days => p_days);

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_expired_anonymous_users(INTEGER) FROM PUBLIC, anon, authenticated;
