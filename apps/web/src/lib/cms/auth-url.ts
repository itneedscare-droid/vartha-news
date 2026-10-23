/**
 * Phase 16A.4 — Authoritative Authentication URL Guard & Resolution
 *
 * This module is a dedicated, server-only utility for computing and validating
 * public-facing authentication callback URLs and email action links.
 *
 * Explicit Security Policy:
 * 1. Prefer the canonical, explicitly configured production URL via `NEXT_PUBLIC_SITE_URL`.
 * 2. Unintended preview or deployment hostnames (such as ephemeral `VERCEL_URL` branches)
 *    are NEVER silently used for authentication emails. Only explicitly approved production
 *    domains are permitted.
 * 3. In production (`NODE_ENV === 'production'`):
 *    - An explicitly configured URL is strictly required.
 *    - Must be an absolute URL with valid `https:` protocol.
 *    - Hostname must be in `APPROVED_PRODUCTION_HOSTS`.
 *    - Credentials (username/password), query parameters, hash fragments, and sub-paths are rejected.
 *    - Localhost and loopback addresses (127.0.0.1, ::1, [::1], *.localhost, *.local) are strictly rejected.
 *    - Fails safely with generic, non-secret configuration errors without exposing environment variables.
 * 4. In non-production environments (`NODE_ENV !== 'production'`):
 *    - If `NEXT_PUBLIC_SITE_URL` is omitted, safely defaults to `http://localhost:3000`.
 *    - If configured, validates and returns the normalized origin.
 */

export const APPROVED_PRODUCTION_HOSTS: readonly string[] = [
  'vartha-kappa.vercel.app',
] as const;

/**
 * Resolves and validates the authoritative public site URL for authentication emails and callbacks.
 */
export function getAuthSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  const isProd = process.env.NODE_ENV === 'production';

  if (!configured) {
    if (isProd) {
      throw new Error(
        'Server configuration error: Authentication site URL must be configured in production.'
      );
    }
    return 'http://localhost:3000';
  }

  let parsed: URL;
  try {
    parsed = new URL(configured);
  } catch {
    throw new Error(
      'Server configuration error: Authentication site URL is malformed.'
    );
  }

  if (isProd) {
    if (parsed.protocol !== 'https:') {
      throw new Error(
        'Server configuration error: Authentication site URL must use HTTPS in production.'
      );
    }

    if (parsed.port) {
      throw new Error(
        'Server configuration error: Authentication site URL cannot specify a custom port in production.'
      );
    }

    if (parsed.username || parsed.password) {
      throw new Error(
        'Server configuration error: Authentication site URL cannot contain credentials.'
      );
    }

    if (parsed.search || parsed.hash) {
      throw new Error(
        'Server configuration error: Authentication site URL cannot contain query parameters or fragments.'
      );
    }

    if (parsed.pathname && parsed.pathname !== '/' && parsed.pathname !== '') {
      throw new Error(
        'Server configuration error: Authentication site URL cannot contain a sub-path.'
      );
    }

    const hostname = parsed.hostname.toLowerCase();

    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '::1' ||
      hostname === '[::1]' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.local')
    ) {
      throw new Error(
        'Server configuration error: Authentication site URL cannot use localhost or loopback in production.'
      );
    }

    if (!APPROVED_PRODUCTION_HOSTS.includes(hostname)) {
      throw new Error(
        'Server configuration error: Authentication site URL host is not in the approved production allow-list.'
      );
    }
  }

  return parsed.origin;
}
