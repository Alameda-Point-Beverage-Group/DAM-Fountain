// Fountain DAM's login is the hub's login.
//
// Through the gateway (alamedapointbg.com/fountain/…) this page shares an
// origin with the hub, so localStorage.apbg_session — written by the hub's
// sign-in — is already here and is used as-is. No second sign-in.
//
// ⚠ That object belongs to the hub, so it is read and written in the HUB's
// format: { token, refreshToken, expiresAt, user: { email, role, … } }. Writing
// any other shape (this file used to write `refresh_token` and drop `user`)
// would strip the refresh token the hub needs and sign the person out of every
// APBG app. A rotated token is MERGED back, never replaced wholesale, and a
// refresh first checks whether another tab or app already rotated it —
// GoTrue revokes the whole token family when a used refresh token is replayed.
//
// On the bare fountain-dam.netlify.app host the same key is used, but it is
// that origin's own storage, so the password form below still works there.
const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string) || 'https://gfsdpwiqzshhexkofiif.supabase.co';
const ANON = (import.meta.env.VITE_SUPABASE_ANON_KEY as string) || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imdmc2Rwd2lxenNoaGV4a29maWlmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU1OTUyMzcsImV4cCI6MjA5MTE3MTIzN30.AygnPJwQ5NfIeKwPtkO6tgVYmkV3MAxL1lMFwN9HPnY';

const KEY = 'apbg_session';
const LEGACY_KEYS = ['apbg_dashboard_session'];

/** The stored object, in the hub's format (older DAM sessions used refresh_token / email / role). */
interface Stored {
  token?: string;
  refreshToken?: string;
  refresh_token?: string;
  expiresAt?: number;
  email?: string;
  role?: string;
  user?: { email?: string; role?: string; [k: string]: unknown };
  [k: string]: unknown;
}

export interface Session { token: string; refreshToken?: string; email?: string; role?: string }

function readStored(): Stored | null {
  for (const key of [KEY, ...LEGACY_KEYS]) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) { const s = JSON.parse(raw) as Stored; if (s && s.token) return s; }
    } catch { /* ignore */ }
  }
  return null;
}

function toSession(s: Stored): Session {
  return {
    token: s.token as string,
    refreshToken: s.refreshToken || s.refresh_token,
    email: s.user?.email || s.email,
    role: s.user?.role || s.role,
  };
}

export function getSession(): Session | null {
  const s = readStored();
  return s ? toSession(s) : null;
}

export function token(): string | null { return getSession()?.token || null; }

interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in?: number;
  user?: { id?: string; email?: string; user_metadata?: { role?: string; name?: string; avatar_url?: string } };
}

/** Merge a fresh token pair into apbg_session, keeping everything else the hub stored there. */
function writeBack(d: TokenResponse, prev: Stored | null): Session {
  const user = { ...(prev?.user || {}) };
  if (d.user?.email) user.email = d.user.email;
  if (d.user?.user_metadata?.role) user.role = d.user.user_metadata.role;
  if (!user.email && prev?.email) user.email = prev.email;
  if (!user.role && prev?.role) user.role = prev.role;
  const next: Stored = { ...(prev || {}), token: d.access_token, refreshToken: d.refresh_token, expiresAt: Date.now() + (d.expires_in || 3600) * 1000, user };
  delete next.refresh_token; delete next.email; delete next.role; // old DAM-only fields
  localStorage.setItem(KEY, JSON.stringify(next));
  return toSession(next);
}

export async function login(email: string, password: string): Promise<Session> {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: ANON, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const d = await res.json();
  if (!res.ok) throw new Error(d.error_description || d.msg || 'Sign in failed.');
  return writeBack(d as TokenResponse, { user: { email } });
}

/** Signs out. Through the gateway this is the hub's session too, so it signs out of every APBG app. */
export function logout() { localStorage.removeItem(KEY); }

let inFlight: Promise<Session | null> | null = null;

// Supabase access tokens expire (~1h). Exchange the refresh token for a fresh
// one and merge it back. One refresh at a time per page.
export function refreshSession(): Promise<Session | null> {
  if (!inFlight) inFlight = refreshInner().finally(() => { inFlight = null; });
  return inFlight;
}

async function refreshInner(): Promise<Session | null> {
  const prev = readStored();
  const rt = prev?.refreshToken || prev?.refresh_token;
  if (!prev || !rt) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { apikey: ANON, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: rt }),
    });
    if (!res.ok) {
      // Another tab or app may have rotated it while ours was in flight: ride theirs.
      const latest = readStored();
      const lrt = latest?.refreshToken || latest?.refresh_token;
      if (latest && lrt && lrt !== rt) return toSession(latest);
      return null;
    }
    const d = (await res.json()) as TokenResponse;
    if (!d.access_token) return null;
    // Re-read just before writing so a field the hub added meanwhile is kept.
    return writeBack(d, readStored() || prev);
  } catch { return null; }
}

// Validate the stored token; if expired/invalid, try a refresh, else clear it.
// Used on app load so a stale session doesn't wedge the app in a "bad token" loop.
export async function ensureValidSession(): Promise<Session | null> {
  const s = getSession();
  if (!s?.token) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON, Authorization: `Bearer ${s.token}` } });
    if (res.ok) return s;
    if (res.status >= 500) return s; // auth service hiccup — keep the session, the next call retries
  } catch { return s; /* network — keep it; a real failure shows on the first call */ }
  const refreshed = await refreshSession();
  if (refreshed) return refreshed;
  logout();
  return null;
}
