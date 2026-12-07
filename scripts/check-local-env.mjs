#!/usr/bin/env node
/**
 * Guard script: prevents local seed/reset commands from ever running against a
 * production Supabase URL.
 */
const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';

if (url && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(url)) {
  console.error(
    `[SAFETY ABORT] Refusing to run local DB command against non-local Supabase URL: ${url}`
  );
  process.exit(1);
}

console.log('[OK] Local DB safety check passed (no production Supabase target detected).');
