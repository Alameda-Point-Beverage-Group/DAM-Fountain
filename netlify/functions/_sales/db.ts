/**
 * Service-role PostgREST helpers for the Sales functions. The DAM's own
 * `_shared/supabase.mjs` is pinned to the `dam` schema; customer emails also
 * read `orders` (customers, catalog) and `ops` (prices, email settings) and
 * write `orders.comm_log` / `orders.admin_audit_log`, the logs brix-order and
 * the office already read.
 */

export const SUPABASE_URL = (process.env.SUPABASE_URL ?? 'https://gfsdpwiqzshhexkofiif.supabase.co').replace(/\/$/, '');
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

export type Profile = 'orders' | 'ops' | 'dam';

export function srHeaders(profile?: Profile): Record<string, string> {
  const h: Record<string, string> = {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (profile) {
    h['Accept-Profile'] = profile;
    h['Content-Profile'] = profile;
  }
  return h;
}

export async function srGet<T = unknown>(profile: Profile, path: string): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: srHeaders(profile) });
  if (!res.ok) throw new Error(`read ${profile}/${path.split('?')[0]}: HTTP ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

export async function srInsert(profile: Profile, table: string, row: unknown): Promise<void> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
    method: 'POST',
    headers: { ...srHeaders(profile), Prefer: 'return=minimal' },
    body: JSON.stringify(row),
  });
  if (!res.ok) throw new Error(`write ${profile}/${table}: HTTP ${res.status} ${await res.text()}`);
}

export function isUuid(v: unknown): v is string {
  return typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}

export interface SalesUser {
  id: string;
  email: string | null;
  fullName: string | null;
}

/** Same table brix-order writes, so a send from here shows in the same audit trail. Never throws. */
export async function auditLog(input: { actor: SalesUser; action: string; targetType?: string; targetId?: string | null; payload?: unknown }): Promise<void> {
  try {
    await srInsert('orders', 'admin_audit_log', [{
      actor_id: input.actor.id,
      actor_email: input.actor.email,
      action: input.action,
      target_type: input.targetType ?? null,
      target_id: input.targetId ?? null,
      payload: { ...(input.payload as object ?? {}), from: 'fountain-dam' },
    }]);
  } catch (err) {
    console.warn('[sales] audit log write failed:', err instanceof Error ? err.message : err);
  }
}
