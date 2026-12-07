import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const supabasePublishableKey = (
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ||
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)
)?.trim();

const explicitLocalMode =
  import.meta.env.DEV &&
  (import.meta.env.VITE_DATA_SOURCE as string | undefined)?.trim() === 'local';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

/**
 * Local mock mode is strictly restricted to Vite development builds (`import.meta.env.DEV`).
 * Production builds always require Supabase Auth + PostgreSQL and never fall back to mock data.
 */
export const isLocalDemoMode =
  import.meta.env.DEV && (explicitLocalMode || !isSupabaseConfigured);

export const supabase: SupabaseClient | null =
  !isLocalDemoMode && isSupabaseConfigured && supabaseUrl && supabasePublishableKey
    ? createClient(supabaseUrl, supabasePublishableKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      })
    : null;
