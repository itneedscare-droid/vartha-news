import { createClient } from '@supabase/supabase-js';
import type { Database } from '@vartha/shared';

/**
 * Creates a Supabase client with the service role key.
 * 
 * WARNING: This client bypasses RLS. Only use in:
 * - Server-side API routes
 * - Server actions
 * - Edge functions
 * 
 * NEVER import this file in client components.
 * NEVER expose the service role key to the browser.
 */
export function createAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables. ' +
      'The admin client can only be used server-side.'
    );
  }

  return createClient<Database>(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
