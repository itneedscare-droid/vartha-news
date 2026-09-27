import { createClient } from '@supabase/supabase-js';
import type { Database } from '@vartha/shared';

/**
 * Creates a Supabase admin client for Phase 7 social worker operations.
 * Uses SUPABASE_SECRET_KEY only — no fallback to SUPABASE_SERVICE_ROLE_KEY.
 * Throws immediately if the key is absent (fail-closed).
 */
export function createSocialAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !secretKey) {
    throw new Error(
      'SUPABASE_SECRET_KEY or SUPABASE_SERVICE_ROLE_KEY is required and must not be empty. ' +
      'Cannot create social admin client.'
    );
  }
  return createClient<Database>(supabaseUrl, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
