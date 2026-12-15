import type { IncomingMessage } from 'node:http';
import { createClient } from '@supabase/supabase-js';

export type MemberCheck =
  | { ok: true; memberId: 'kari' | 'emi' }
  | { ok: false; status: number; body: Record<string, unknown> };

/**
 * Verifies the request's Supabase session belongs to Kari or Emi.
 * Files starting with "_" inside api/ are not deployed as routes by Vercel.
 */
export async function verifyMember(req: IncomingMessage, signInMessage: string): Promise<MemberCheck> {
  const token = req.headers.authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return { ok: false, status: 401, body: { error: signInMessage } };

  const supabaseUrl = process.env.VITE_SUPABASE_URL?.trim();
  const supabaseKey =
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || process.env.VITE_SUPABASE_ANON_KEY?.trim();
  const unavailable: MemberCheck = {
    ok: false,
    status: 503,
    body: { unavailable: true, error: 'Membership verification is unavailable.' },
  };
  if (!supabaseUrl || !supabaseKey) return unavailable;

  try {
    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) return { ok: false, status: 401, body: { error: signInMessage } };

    const { data: member, error: memberError } = await supabase
      .from('members')
      .select('id')
      .eq('auth_user_id', user.id)
      .in('id', ['kari', 'emi'])
      .maybeSingle();
    if (memberError) return unavailable;
    if (!member) {
      return { ok: false, status: 403, body: { error: 'This is only available to Kari and Emi.' } };
    }
    return { ok: true, memberId: member.id as 'kari' | 'emi' };
  } catch {
    return unavailable;
  }
}
