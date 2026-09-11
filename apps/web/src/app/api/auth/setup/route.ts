import { createAdminClient } from '@/lib/supabase/admin';
import { NextResponse } from 'next/server';

/**
 * POST /api/auth/setup
 * 
 * One-time setup endpoint to create the initial Level 3 administrator.
 * 
 * Requires INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD environment variables.
 * 
 * This endpoint:
 * 1. Checks if any chief_editor exists
 * 2. If not, creates one using the env var credentials
 * 3. Returns success or appropriate error
 * 
 * Security: Only works when no chief_editor exists yet.
 * After the first admin is created, this endpoint returns 409 Conflict.
 */
export async function POST() {
  const adminEmail = process.env.INITIAL_ADMIN_EMAIL;
  const adminPassword = process.env.INITIAL_ADMIN_PASSWORD;

  if (!adminEmail || !adminPassword) {
    return NextResponse.json(
      { error: 'INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD must be set in environment variables.' },
      { status: 400 }
    );
  }

  if (adminPassword.length < 8) {
    return NextResponse.json(
      { error: 'Password must be at least 8 characters.' },
      { status: 400 }
    );
  }

  const supabase = createAdminClient();

  // Check if a chief_editor already exists
  const { data: existing } = await supabase
    .from('profiles')
    .select('id')
    .eq('role', 'chief_editor')
    .limit(1);

  if (existing && existing.length > 0) {
    return NextResponse.json(
      { error: 'A chief editor already exists. This endpoint is for initial setup only.' },
      { status: 409 }
    );
  }

  // Create the auth user with the chief_editor role in metadata
  const { data: authData, error: authError } = await supabase.auth.admin.createUser({
    email: adminEmail,
    password: adminPassword,
    email_confirm: true,
    user_metadata: {
      full_name: 'Chief Editor',
      role: 'chief_editor',
    },
    app_metadata: {
      role: 'chief_editor',
    },
  });

  if (authError) {
    return NextResponse.json(
      { error: `Failed to create user: ${authError.message}` },
      { status: 500 }
    );
  }

  // Update the profile role (the trigger creates the profile with 'reporter' default,
  // so we need to update it to chief_editor)
  const { error: profileError } = await supabase
    .from('profiles')
    .update({ role: 'chief_editor' as const, full_name: 'Chief Editor' })
    .eq('id', authData.user.id);

  if (profileError) {
    return NextResponse.json(
      { error: `User created but profile update failed: ${profileError.message}` },
      { status: 500 }
    );
  }

  return NextResponse.json({
    success: true,
    message: 'Initial chief editor created successfully.',
    user_id: authData.user.id,
    email: adminEmail,
    note: 'Remove INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD from environment variables after setup.',
  });
}
