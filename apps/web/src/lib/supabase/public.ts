import { createClient } from '@supabase/supabase-js';
import type { Database } from '@vartha/shared';

/**
 * Cookie-Free Anonymous Supabase Public Client.
 *
 * Requirements & Security Boundary:
 * - Uses strictly NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.
 * - MUST NOT import `next/headers` or access cookies.
 * - MUST NOT access auth sessions or call auth.getUser() / getSession().
 * - Strictly intended for public anonymous reads protected by PostgreSQL Row Level Security (RLS).
 * - NEVER use this client for authenticated CMS staff operations, administrative actions, or private writes.
 * - Allows Next.js to cache public data without triggering cookie-based dynamic rendering opt-outs.
 */

let publicClientInstance: ReturnType<typeof createClient<Database>> | null = null;

export function getPublicSupabaseClient() {
  if (publicClientInstance) {
    return publicClientInstance;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !anonKey) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY environment variables.'
    );
  }

  publicClientInstance = createClient<Database>(supabaseUrl, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return publicClientInstance;
}
