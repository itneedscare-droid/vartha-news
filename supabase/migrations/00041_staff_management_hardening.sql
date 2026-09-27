-- Migration 00041: Staff Management & Profile Hardening
-- Adds optional username support, format constraints, and hardens handle_new_user trigger

-- 1. Add username column to profiles
ALTER TABLE public.profiles 
  ADD COLUMN IF NOT EXISTS username TEXT;

-- 2. Case-insensitive unique index on username (ignoring nulls)
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_username_lower 
  ON public.profiles (LOWER(username)) 
  WHERE username IS NOT NULL;

-- 3. Constraint: Valid username format (3-30 chars: alphanumeric, underscores, hyphens, periods)
ALTER TABLE public.profiles 
  DROP CONSTRAINT IF EXISTS chk_profiles_username_format;

ALTER TABLE public.profiles 
  ADD CONSTRAINT chk_profiles_username_format 
  CHECK (username IS NULL OR username ~* '^[a-z0-9_.-]{3,30}$');

-- 4. Update handle_new_user() trigger function with search_path hardening and username/display_name support
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER 
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_username TEXT;
  v_display_name_kn TEXT;
  v_display_name_en TEXT;
BEGIN
  v_username := NULLIF(TRIM(NEW.raw_user_meta_data->>'username'), '');
  v_display_name_kn := NULLIF(TRIM(NEW.raw_user_meta_data->>'display_name_kn'), '');
  v_display_name_en := NULLIF(TRIM(NEW.raw_user_meta_data->>'display_name_en'), '');

  INSERT INTO public.profiles (
    id, 
    email, 
    full_name, 
    username,
    display_name_kn,
    display_name_en,
    role
  )
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''), NEW.email),
    v_username,
    v_display_name_kn,
    v_display_name_en,
    'reporter' -- ALWAYS default to reporter. Never trust raw_user_meta_data for role elevation!
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = EXCLUDED.full_name,
    username = COALESCE(public.profiles.username, EXCLUDED.username),
    display_name_kn = COALESCE(public.profiles.display_name_kn, EXCLUDED.display_name_kn),
    display_name_en = COALESCE(public.profiles.display_name_en, EXCLUDED.display_name_en);

  RETURN NEW;
END;
$$;
