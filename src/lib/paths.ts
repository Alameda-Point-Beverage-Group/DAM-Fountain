// Where the app is being served from.
//
// Fountain DAM is reached two ways, and both must work:
//   1. Through the gateway at alamedapointbg.com/fountain/… (proxied, 200). This
//      is how staff open it: on that origin the hub's login (localStorage
//      .apbg_session) is already there, so nobody signs in twice.
//   2. Directly at fountain-dam.netlify.app/… — old bookmarks, deploy previews,
//      and the PUBLIC pages (share links /s/<token>, brand portals /brand/<b>,
//      live image links /i/<id>, the read-only API) that outsiders open.
//
// The build is made for /fountain/ (vite.config.ts `base`). The gateway strips
// that prefix before forwarding, and netlify.toml rewrites /fountain/* to the
// same files on the bare host, so every asset, public file and function is
// reached at /fountain/… on both hosts. Only the router's basename differs.

/** "/fountain/" — the build base. */
export const APP_BASE: string = import.meta.env.BASE_URL || '/';

/** A path under the app: appUrl('fountain-icon.png') → "/fountain/fountain-icon.png". */
export function appUrl(path: string): string {
  return APP_BASE.replace(/\/$/, '') + '/' + path.replace(/^\//, '');
}

/** Functions, reached through the same prefix so the gateway forwards them here. */
export const FUNCTIONS = appUrl('.netlify/functions');

/** Router basename: "/fountain" when the address starts with it, else the root (bare host). */
export function routerBasename(): string {
  const prefix = APP_BASE.replace(/\/$/, '');
  if (!prefix) return '';
  const p = typeof location !== 'undefined' ? location.pathname : '';
  return p === prefix || p.startsWith(prefix + '/') ? prefix : '';
}

export const GATEWAY_ORIGIN = 'https://alamedapointbg.com';

/** True when the page is served through the gateway (same origin as the hub). */
export function onGateway(): boolean {
  return typeof location !== 'undefined' && location.origin === GATEWAY_ORIGIN;
}

/**
 * Origin for links handed to OUTSIDERS (share links, brand portals). Always the
 * DAM's own host: those pages need no login, and the gateway is for staff.
 */
export const PUBLIC_ORIGIN: string = (
  (import.meta.env.VITE_DAM_PUBLIC_URL as string | undefined) ||
  'https://fountain-dam.netlify.app'
).replace(/\/$/, '');

export function publicOrigin(): string {
  // A deploy preview or local dev shares its own address; production (either
  // host) shares the DAM's public host.
  if (typeof location === 'undefined') return PUBLIC_ORIGIN;
  const h = location.hostname;
  if (h === 'localhost' || h === '127.0.0.1' || /--fountain-dam\.netlify\.app$/.test(h)) return location.origin;
  return PUBLIC_ORIGIN;
}

/** The same page through the gateway, for "use your hub sign-in" links on the bare host. */
export function gatewayUrlForHere(): string {
  if (typeof location === 'undefined') return GATEWAY_ORIGIN + '/fountain/';
  const base = routerBasename();
  const rest = location.pathname.slice(base.length) || '/';
  return GATEWAY_ORIGIN + '/fountain' + rest + location.search + location.hash;
}
