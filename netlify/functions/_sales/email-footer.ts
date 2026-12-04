/**
 * Copied from brix-order netlify/functions/_lib/email-footer.ts (2026-12-04) so a
 * customer email sent from Fountain DAM carries the same notice. Change both.
 *
 * Shared compliance footer appended to EVERY outbound email.
 *
 * Injected centrally in `resend.ts` (resendSend) — not per-template — so any
 * email the system sends, now or in the future, carries it automatically:
 * a short transactional/legal notice, the company identity line, and the
 * "manage your notification settings" portal link (Sky, 2026-07-09).
 */

const SITE = (process.env.BRIX_ORDER_URL ?? 'https://orders.brixbev.com').replace(/\/$/, '');

export const NOTIFICATION_SETTINGS_URL = `${SITE}/settings/notifications`;

const LEGAL_ENTITY = 'Alameda Point Beverage Group Inc.';
const BRAND = 'Brix Beverage';
const ADDRESS = '1951 Monarch St. #200, Alameda CA 94501';
const PHONE = '1-800-372-5098';

const NOTICE =
  `This is a transactional message from ${LEGAL_ENTITY} (${BRAND}) about your ` +
  'account and is not marketing email. It may contain account information ' +
  'intended only for the addressee — if you received it in error, please ' +
  'delete it and let us know.';

/**
 * Which notice an email carries. 'transactional' (the default) is about the
 * customer's own account. 'commercial' is a rep's sales email (a product or
 * services forward from /admin/emails): it must not claim to be "not
 * marketing", and it says how to stop them (CAN-SPAM applies to B2B too).
 */
export type FooterKind = 'transactional' | 'commercial';

const COMMERCIAL_NOTICE =
  `You're receiving this from ${LEGAL_ENTITY} (${BRAND}) because you buy from us ` +
  'or asked about our products and services. To stop sales emails like this one, ' +
  'reply with "unsubscribe" or write to service@brixbev.com and we will take you off.';

function noticeFor(kind: FooterKind): string {
  return kind === 'commercial' ? COMMERCIAL_NOTICE : NOTICE;
}

/** Small-print HTML block. Inline-styled for email-client compatibility. */
export function complianceFooterHtml(kind: FooterKind = 'transactional'): string {
  const year = new Date().getFullYear();
  return `
    <div style="max-width:600px;margin:0 auto;padding:14px 24px 26px;border-top:1px solid #E3E8EF;">
      <p style="margin:0 0 8px;font-size:10px;line-height:1.7;color:#8A94A6;">
        ${noticeFor(kind)}
        To change or update your notification settings, please
        <a href="${NOTIFICATION_SETTINGS_URL}" style="color:#1F4E79;text-decoration:underline;">click here</a>
        to manage them in your portal.
      </p>
      <p style="margin:0;font-size:10px;line-height:1.7;color:#8A94A6;">
        &copy; ${year} ${LEGAL_ENTITY} &middot; ${BRAND} &middot; ${ADDRESS} &middot; ${PHONE}
      </p>
    </div>`;
}

/** Plain-text version, appended to every email's text body. */
export function complianceFooterText(kind: FooterKind = 'transactional'): string {
  const year = new Date().getFullYear();
  return [
    '--',
    noticeFor(kind),
    `To change or update your notification settings, visit ${NOTIFICATION_SETTINGS_URL}`,
    `(c) ${year} ${LEGAL_ENTITY} · ${BRAND} · ${ADDRESS} · ${PHONE}`,
  ].join('\n');
}

/**
 * Insert the compliance footer into an HTML email body — just inside
 * </body> when present, appended otherwise. Idempotent-enough: skips when
 * the settings URL is already in the document.
 */
export function injectComplianceFooterHtml(html: string, kind: FooterKind = 'transactional'): string {
  if (html.includes(NOTIFICATION_SETTINGS_URL)) return html;
  const block = complianceFooterHtml(kind);
  const idx = html.lastIndexOf('</body>');
  if (idx === -1) return html + block;
  return html.slice(0, idx) + block + html.slice(idx);
}
