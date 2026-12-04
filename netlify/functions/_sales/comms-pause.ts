// Copied from brix-order netlify/functions/_lib/comms-pause.ts (2026-12-04): the
// one communications switch (orders.company_settings.comms_pause) holds a
// customer email sent from Fountain DAM too. Change both.
/**
 * Communications kill switch (CLAUDE.md 1.187).
 *
 * One flag stops every CUSTOMER-FACING email the portal sends. It is enforced
 * centrally in resendSend() — so a sender cannot forget it — and the bulk
 * crons also check it BEFORE claiming their once-only dedupe slots, so a
 * paused hour does not burn an email that should go out after resuming.
 *
 * Sources, either one pauses:
 *   - COMMS_PAUSED env (1/true/yes/on) — the hard stop that needs no database
 *   - orders.company_settings.comms_pause.paused — the switch in /admin
 *
 * ⚠ FAILS OPEN on a failed read: if we cannot see the flag, email flows. The
 * env var is the backstop for the day the database is the problem.
 *
 * Deliberately NOT held:
 *   - sign-in / verification mail (password reset, claim codes, voice codes) —
 *     pausing those locks people out and says nothing to customers
 *   - mail addressed only to our own domains (staff alerts, previews, the
 *     "emails held back" notices) — you need those most while paused
 */

export class CommsPausedError extends Error {
  constructor(message = 'Communications are paused') {
    super(message);
    this.name = 'CommsPausedError';
  }
}

export interface CommsPauseState {
  paused: boolean;
  reason: string | null;
  by: string | null;
  at: string | null;
  source: 'env' | 'db' | 'none';
}

/** Sign-in and verification mail — never held. */
export const EXEMPT_KINDS = new Set([
  'password_reset',
  'staff-password-reset',
  'staff-welcome',
  'account_claim_code',
  'voice_verification_code',
]);

/** Our own mailboxes. Mail whose recipients are ALL here is never held. */
export const INTERNAL_DOMAINS = ['brixbev.com', 'alamedapointbg.com', 'freeflowbev.com'];

export function isInternalAddress(addr: string): boolean {
  const m = /@([^@\s>]+)>?\s*$/.exec(addr.trim().toLowerCase());
  return !!m && INTERNAL_DOMAINS.includes(m[1]!);
}

/** Pure decision: should this send be held while paused? */
export function shouldHold(input: {
  paused: boolean;
  kind?: string | null;
  recipients: string[];
}): boolean {
  if (!input.paused) return false;
  if (input.kind && EXEMPT_KINDS.has(input.kind)) return false;
  if (input.recipients.length > 0 && input.recipients.every(isInternalAddress)) return false;
  return true;
}

export function envPaused(env: Record<string, string | undefined> = process.env): boolean {
  return /^(1|true|yes|on)$/i.test((env.COMMS_PAUSED ?? '').trim());
}

export function parsePauseRow(raw: unknown): Omit<CommsPauseState, 'source'> {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  return { paused: o.paused === true, reason: str(o.reason), by: str(o.by), at: str(o.at) };
}

let cache: { at: number; state: CommsPauseState } | null = null;
const TTL_MS = 10_000;

/** Test hook. */
export function _resetCommsPauseCache(): void {
  cache = null;
}

export async function getCommsPause(opts: { fresh?: boolean } = {}): Promise<CommsPauseState> {
  if (envPaused()) {
    return { paused: true, reason: 'COMMS_PAUSED is set in the environment', by: null, at: null, source: 'env' };
  }
  if (!opts.fresh && cache && Date.now() - cache.at < TTL_MS) return cache.state;

  let state: CommsPauseState = { paused: false, reason: null, by: null, at: null, source: 'none' };
  try {
    const url =
      process.env.SUPABASE_URL ??
      process.env.VITE_SUPABASE_URL ??
      'https://gfsdpwiqzshhexkofiif.supabase.co';
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
    if (key) {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 3_000);
      try {
        const res = await fetch(`${url}/rest/v1/company_settings?id=eq.true&select=comms_pause`, {
          headers: { apikey: key, Authorization: `Bearer ${key}`, 'Accept-Profile': 'orders' },
          signal: ctl.signal,
        });
        if (res.ok) {
          const rows = (await res.json()) as Array<{ comms_pause: unknown }>;
          const row = parsePauseRow(rows[0]?.comms_pause);
          state = { ...row, source: row.paused ? 'db' : 'none' };
        } else {
          // eslint-disable-next-line no-console
          console.warn('[comms-pause] read failed, failing open: HTTP', res.status);
        }
      } finally {
        clearTimeout(timer);
      }
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn('[comms-pause] read failed, failing open:', err instanceof Error ? err.message : err);
  }
  cache = { at: Date.now(), state };
  return state;
}

/** For the bulk crons: skip the whole pass before claiming anything. */
export async function commsPaused(): Promise<boolean> {
  return (await getCommsPause()).paused;
}
