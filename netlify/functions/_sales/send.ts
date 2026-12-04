/**
 * Send one customer email through Resend, with the same rules as every
 * brix-order email (ported from its _lib/resend.ts, 2026-12-04):
 *
 *   - the communications switch (orders.company_settings.comms_pause or the
 *     COMMS_PAUSED env) holds it;
 *   - the compliance footer goes on centrally;
 *   - the office copy is the 'customer_email_bcc' row in ops.alert_settings
 *     (Refractor → Settings → Scheduled Reports: switch + list), RESEND_BCC only
 *     while that row is missing;
 *   - every send, failure and hold is logged to orders.comm_log.
 *
 * From address: SALES_EMAIL_FROM, defaulting to the portal's own sender
 * (Brix Beverage <orders@alamedapointbg.com>), never the DAM's alerts sender.
 */
import { complianceFooterText, injectComplianceFooterHtml, type FooterKind } from './email-footer';
import { CommsPausedError, getCommsPause, shouldHold } from './comms-pause';
import { srGet, srInsert } from './db';

const RESEND_API_KEY = process.env.RESEND_API_KEY ?? '';
export const SALES_FROM = process.env.SALES_EMAIL_FROM ?? 'Brix Beverage <orders@alamedapointbg.com>';
const BCC_FALLBACK = (process.env.RESEND_BCC ?? 'service@brixbev.com').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

const isEmail = (s: unknown): s is string => typeof s === 'string' && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s);

let bccCache: { at: number; list: string[] } | null = null;
async function officeCopy(): Promise<string[]> {
  if (bccCache && Date.now() - bccCache.at < 60_000) return bccCache.list;
  let list = BCC_FALLBACK;
  try {
    const rows = await srGet<Array<{ enabled: boolean | null; recipients: unknown }>>(
      'ops', 'alert_settings?alert_type=eq.customer_email_bcc&select=enabled,recipients&limit=1');
    const row = rows[0];
    if (row) {
      list = row.enabled === false ? [] : Array.isArray(row.recipients)
        ? Array.from(new Set(row.recipients.filter(isEmail).map((e) => e.trim().toLowerCase()))) : [];
    }
  } catch (e) {
    console.warn('[sales] could not read customer_email_bcc; using the fallback', e);
  }
  bccCache = { at: Date.now(), list };
  return list;
}

export interface SalesAttachment { filename: string; content: string }

export interface SalesSendPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
  reply_to: string;
  footer: FooterKind;
  /** false = a test: no office copy. */
  officeCopy: boolean;
  attachments?: SalesAttachment[];
  kind: string;
  customer_id: string | null;
  sent_by: string;
  meta: Record<string, unknown>;
}

async function logComm(p: SalesSendPayload, status: 'sent' | 'failed' | 'held', resendId: string | null, error: string | null) {
  try {
    await srInsert('orders', 'comm_log', {
      channel: 'email',
      kind: p.kind,
      subject: p.subject.slice(0, 300),
      recipients: [p.to],
      customer_id: p.customer_id,
      order_id: null,
      sent_by: p.sent_by,
      resend_id: resendId,
      status,
      error: error ? error.slice(0, 500) : null,
      meta: { ...p.meta, from: 'fountain-dam' },
    });
  } catch (err) {
    console.warn('[sales] comm_log write failed:', err instanceof Error ? err.message : err);
  }
}

export async function salesSend(p: SalesSendPayload): Promise<{ id: string | null }> {
  if (!RESEND_API_KEY) throw new Error('Email is not set up on Fountain DAM yet (RESEND_API_KEY).');

  const pause = await getCommsPause();
  if (shouldHold({ paused: pause.paused, kind: p.kind, recipients: [p.to] })) {
    await logComm(p, 'held', null, `held: communications paused${pause.reason ? ` (${pause.reason})` : ''}`);
    throw new CommsPausedError('Customer emails are paused (Brix Order → Admin → communications switch). Nothing was sent.');
  }

  const html = injectComplianceFooterHtml(p.html, p.footer);
  const footerText = complianceFooterText(p.footer);
  const text = p.text.includes(footerText.split('\n')[1]) ? p.text : `${p.text}\n\n${footerText}`;
  const to = p.to.trim().toLowerCase();
  const bcc = p.officeCopy ? (await officeCopy()).filter((a) => a !== to) : [];

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 10_000);
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: SALES_FROM,
        to: [p.to],
        ...(bcc.length ? { bcc } : {}),
        subject: p.subject,
        html,
        text,
        reply_to: p.reply_to,
        tags: [{ name: 'kind', value: p.kind }],
        ...(p.attachments?.length ? { attachments: p.attachments } : {}),
      }),
      signal: ctl.signal,
    });
    const body = await res.text();
    if (!res.ok) throw new Error(`Resend HTTP ${res.status}: ${body.slice(0, 400)}`);
    const id = body.trim() ? ((JSON.parse(body) as { id?: string }).id ?? null) : null;
    await logComm(p, 'sent', id, null);
    return { id };
  } catch (err) {
    const msg = err instanceof Error && err.name === 'AbortError' ? 'Resend timed out after 10s' : err instanceof Error ? err.message : String(err);
    await logComm(p, 'failed', null, msg);
    throw new Error(msg);
  } finally {
    clearTimeout(timer);
  }
}
