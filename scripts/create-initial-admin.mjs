/**
 * CLI Tool to bootstrap the initial Level 3 Administrator (Chief Editor)
 * 
 * Usage:
 *   node scripts/create-initial-admin.mjs [email] [password]
 * Or via environment variables:
 *   INITIAL_ADMIN_EMAIL=admin@example.com INITIAL_ADMIN_PASSWORD=secret node scripts/create-initial-admin.mjs
 */

import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

// Read environment from .env.local or process.env
function loadEnv() {
  const envFile = path.join(ROOT_DIR, '.env.local');
  if (fs.existsSync(envFile)) {
    const lines = fs.readFileSync(envFile, 'utf8').split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith('#')) {
        const [key, ...valParts] = trimmed.split('=');
        if (key && !process.env[key.trim()]) {
          process.env[key.trim()] = valParts.join('=').trim();
        }
      }
    }
  }
}

loadEnv();

const email = process.argv[2] || process.env.INITIAL_ADMIN_EMAIL;
const password = process.argv[3] || process.env.INITIAL_ADMIN_PASSWORD;
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://localhost:54321';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

console.log('====================================================');
console.log('👑 VARTHA INITIAL LEVEL 3 (CHIEF EDITOR) SETUP TOOL');
console.log('====================================================\n');

if (!email || !password) {
  console.error('❌ Error: Missing email or password.');
  console.log('\nUsage:');
  console.log('  node scripts/create-initial-admin.mjs <email> <password>');
  console.log('Or set INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD in .env.local');
  process.exit(1);
}

if (password.length < 8) {
  console.error('❌ Error: Password must be at least 8 characters long.');
  process.exit(1);
}

if (!serviceRoleKey) {
  console.error('❌ Error: SUPABASE_SERVICE_ROLE_KEY is required to create the administrator.');
  console.log('Set SUPABASE_SERVICE_ROLE_KEY in .env.local');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function main() {
  console.log(`Checking existing administrators at ${supabaseUrl}...`);
  
  // Check if a chief editor already exists
  const { data: existing, error: checkError } = await supabase
    .from('profiles')
    .select('id, email, role')
    .eq('role', 'chief_editor')
    .limit(1);

  if (checkError) {
    console.error('❌ Error checking existing users:', checkError.message);
    process.exit(1);
  }

  if (existing && existing.length > 0) {
    console.error('❌ Conflict: A chief editor already exists in the system.');
    console.error(`Existing administrator email: ${existing[0].email}`);
    console.error('For security reasons, this setup tool only runs when no chief editor exists.');
    process.exit(1);
  }

  console.log(`Creating initial Level 3 Administrator: ${email}...`);

  // Create auth user
  const { data: authData, error: authError } = await supabase.auth.admin.createUser({
    email,
    password,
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
    console.error('❌ Failed to create auth user:', authError.message);
    process.exit(1);
  }

  // Update profile role
  const { error: profileError } = await supabase
    .from('profiles')
    .update({ role: 'chief_editor', full_name: 'Chief Editor' })
    .eq('id', authData.user.id);

  if (profileError) {
    console.error('❌ User created in Auth, but profile update failed:', profileError.message);
    process.exit(1);
  }

  console.log('\n🎉 SUCCESS: Level 3 Administrator established successfully!');
  console.log(`   User ID: ${authData.user.id}`);
  console.log(`   Email:   ${email}`);
  console.log(`   Role:    chief_editor`);
  console.log('\n⚠️ SECURITY REMINDER:');
  console.log('   Clear INITIAL_ADMIN_PASSWORD from your environment or command history.');
  console.log('   Enable 2FA (TOTP) from the Newsroom security settings upon first login.\n');
}

main().catch(err => {
  console.error('❌ Unexpected error:', err);
  process.exit(1);
});
