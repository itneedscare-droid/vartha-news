-- Migration 00043: Make advertisement destination_url optional
-- Advertisers without dedicated websites may have no destination URL.
-- Drops NOT NULL constraint and sets default to empty string.

ALTER TABLE public.advertisements ALTER COLUMN destination_url DROP NOT NULL;
ALTER TABLE public.advertisements ALTER COLUMN destination_url SET DEFAULT '';
