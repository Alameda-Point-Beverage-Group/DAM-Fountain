/**
 * sales-email — Fountain DAM → Sales (2026-12-04: "put this under a sales
 * card in the gateway… built and integrated into the fountain-dam project…
 * remove it from brix-order… just a menu in fountain dam that says sales").
 * Moved from brix-order's admin-customer-email, same behaviour.
 *
 *   GET  ?action=sheets                  the sales sheets — any signed-in DAM user
 *   GET  ?action=options[&customer_id=]  templates, catalog with prices, the customer
 *   GET  ?action=customers&q=            customer picker
 *   GET  ?action=files&q=&brand=&type=   library search (approved files only)
 *   POST { action: 'preview' | 'test' | 'send', ...draft }
 *
 * Everything but `sheets` is for a DAM admin signed in with a Brix or Alameda
 * Soda address: it reads every customer and their prices and emails customers
 * as the company. Outside contributors and partners never reach it.
 *
 * One renderer for all three POSTs, so what the rep previews, copies, tests
 * and sends is the same email. Prices come from ops.resolve_prices_for_customer,
 * the same function the portal prices with: a customer's own price for an
 * account, BX-1 for a prospect. Sends go through ./_sales/send.ts, which keeps
 * the communications switch, the compliance footer, the office copy from
 * Scheduled Reports and the orders.comm_log record.
 */
import { getAuth } from './_shared/http.mjs';
import { SUPABASE_URL, auditLog, isUuid, srGet, srHeaders, type SalesUser } from './_sales/db';
import { salesSend, type SalesAttachment } from './_sales/send';
import {
  BANNERS,
  EQUIPMENT_TOPICS,
  SERVICES,
  TEMPLATES,
  bannerUrl,
  isTemplateKey,
  renderCustomerComms,
  templateCatalog,
  type CommsInput,
  type FileCard,
  type ProductCard,
  type ServiceKey,
  type TemplateKey,
} from './_sales/email-customer-comms';
import { SALES_SHEETS, SALES_SHEETS_AS_OF, SHEET_ID_PREFIX, sheetById, sheetFilename, sheetPath, sheetThumbPath } from './_sales/sales-sheets';
import { describeSchedule, fmtCutoffTime, parseDeliverySchedule } from './_sales/delivery-schedule';

interface SalesEvent {
  httpMethod: string;
  headers: Record<string, string | undefined>;
  queryStringParameters?: Record<string, string | undefined> | null;
  body?: string | null;
  isBase64Encoded?: boolean;
}

/** Where the portal's links go (apply, sign in, guides). Those pages stay in Brix Order. */
const PUBLIC_SITE_URL = (process.env.BRIX_ORDER_URL ?? 'https://orders.brixbev.com').replace(/\/$/, '');
/** This site, where the sales sheets are served. */
const DAM_URL = (process.env.DAM_PUBLIC_URL ?? 'https://fountain-dam.netlify.app').replace(/\/$/, '');

function res(status: number, body: unknown) {
  return {
    statusCode: status,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
    body: JSON.stringify(body),
  };
}

const DAM_BUCKET = 'brand-assets';
/** Fountain DAM brands a customer email may carry. Partner brands are not ours to send. */
const DAM_BRANDS = ['brix', 'alameda', 'shared'] as const;
/** Bigger files go as a download link only. */
export const ATTACH_MAX_EACH = 5 * 1024 * 1024;
export const ATTACH_MAX_TOTAL = 10 * 1024 * 1024;
const STAFF_DOMAINS = ['brixbev.com', 'alamedasoda.com'];
const DEFAULT_REPLY = 'service@brixbev.com';

interface CustomerRow {
  id: string;
  name: string;
  account_number: string | null;
  billing_email: string | null;
  qbo_customer_id: string | number | null;
  delivery_schedule: unknown;
}

interface CatalogRow {
  id: string;
  qbo_item_id: number | null;
  name: string;
  display_name: string | null;
  sku: string | null;
  category: string | null;
  unit: string | null;
  list_price: number | null;
  pack_size: string | null;
  accent_color: string | null;
  image_url: string | null;
  image_thumb_url: string | null;
}

interface DamRow {
  id: string;
  storage_path: string;
  filename: string;
  title: string | null;
  type: string | null;
  brand: string | null;
  bytes: number | null;
  content_type: string | null;
}

/** A file the email can carry: a Fountain DAM row or one of our sales sheets. */
interface SourceFile {
  id: string;
  filename: string;
  title: string | null;
  bytes: number | null;
  content_type: string | null;
  url: string;
}

function salesSheetList() {
  return SALES_SHEETS.map((s) => ({
    id: `${SHEET_ID_PREFIX}${s.slug}`,
    slug: s.slug,
    brand: s.brand,
    title: s.title,
    description: s.description,
    pages: s.pages,
    priced: s.priced,
    filename: sheetFilename(s),
    bytes: s.bytes,
    content_type: 'application/pdf',
    url: `${DAM_URL}${sheetPath(s)}`,
    thumb: `${DAM_URL}${sheetThumbPath(s)}`,
    attachable: s.bytes <= ATTACH_MAX_EACH,
  }));
}

const CUSTOMER_COLS = 'id,name,account_number,billing_email,qbo_customer_id,delivery_schedule';

function damUrl(path: string): string {
  return `${SUPABASE_URL}/storage/v1/object/public/${DAM_BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`;
}

/** PostgREST `ilike` value: strip the characters that change its meaning. */
function likeTerm(q: string): string {
  return q.replace(/[%*,()."\\]/g, ' ').trim().slice(0, 60);
}

export function isStaffEmail(e: string): boolean {
  const m = /^[^\s@]+@([^\s@]+)$/.exec(e.trim().toLowerCase());
  return !!m && STAFF_DOMAINS.includes(m[1]!);
}

export function isEmail(e: string): boolean {
  return /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(e.trim());
}

async function resolvePrices(qbo: string): Promise<Map<string, number>> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/resolve_prices_for_customer`, {
    method: 'POST',
    headers: { ...srHeaders(), 'Content-Profile': 'ops' },
    body: JSON.stringify({ p_qbo_customer_id: qbo }),
  });
  if (!res.ok) throw new Error(`resolve prices: ${res.status} ${await res.text()}`);
  const rows = (await res.json()) as Array<{ qbo_item_id: string; unit_price: number | string }>;
  return new Map(rows.map((r) => [String(r.qbo_item_id), Number(r.unit_price)] as const));
}

async function loadCustomer(id: string): Promise<CustomerRow | null> {
  const rows = await srGet<CustomerRow[]>('orders', `customers?id=eq.${id}&select=${CUSTOMER_COLS}&limit=1`);
  return rows[0] ?? null;
}

async function loadCatalog(): Promise<CatalogRow[]> {
  return srGet<CatalogRow[]>(
    'orders',
    'catalog?select=id,qbo_item_id,name,display_name,sku,category,unit,list_price,pack_size,accent_color,image_url,image_thumb_url' +
      '&orderable=eq.true&active=eq.true&order=category.asc,name.asc',
  );
}

/** Catalog rows with the price this customer (or a prospect) would pay. */
async function pricedCatalog(customer: CustomerRow | null) {
  const [catalog, prices] = await Promise.all([
    loadCatalog(),
    // '0' is an id the resolver does not know, so it answers with BX-1.
    resolvePrices(customer?.qbo_customer_id != null ? String(customer.qbo_customer_id) : '0'),
  ]);
  return catalog.map((c) => ({
    ...c,
    price: c.qbo_item_id != null && prices.has(String(c.qbo_item_id)) ? prices.get(String(c.qbo_item_id))! : null,
  }));
}

function scheduleFacts(c: CustomerRow | null): { deliveryDays: string; cutoff: string } {
  const s = c ? parseDeliverySchedule(c.delivery_schedule) : null;
  if (!s || !s.enabled) return { deliveryDays: '', cutoff: '' };
  return { deliveryDays: describeSchedule(s), cutoff: fmtCutoffTime(s) };
}

/* ------------------------------ GET ------------------------------ */

async function handleGet(qs: Record<string, string | undefined>) {
  const action = qs.action ?? 'options';

  if (action === 'customers') {
    const q = likeTerm(qs.q ?? '');
    const filter = q ? `&or=(name.ilike.*${encodeURIComponent(q)}*,account_number.ilike.*${encodeURIComponent(q)}*)` : '';
    const rows = await srGet<CustomerRow[]>(
      'orders',
      `customers?select=id,name,account_number,billing_email${filter}&order=name.asc&limit=25`,
    );
    return res(200, { ok: true, customers: rows });
  }

  if (action === 'files') {
    const q = likeTerm(qs.q ?? '');
    const brand = DAM_BRANDS.includes(qs.brand as (typeof DAM_BRANDS)[number]) ? qs.brand! : null;
    const type = /^[a-z-]{2,30}$/.test(qs.type ?? '') ? qs.type! : null;
    let path =
      'assets?select=id,storage_path,filename,title,type,brand,bytes,content_type' +
      `&deleted_at=is.null&status=eq.approved&brand=in.(${DAM_BRANDS.join(',')})&order=title.asc&limit=60`;
    if (brand) path += `&brand=eq.${brand}`;
    if (type) path += `&type=eq.${type}`;
    if (q) path += `&or=(title.ilike.*${encodeURIComponent(q)}*,filename.ilike.*${encodeURIComponent(q)}*)`;
    const rows = await srGet<DamRow[]>('dam', path);
    return res(200, {
      ok: true,
      files: rows.map((r) => ({
        ...r,
        url: damUrl(r.storage_path),
        attachable: (r.bytes ?? Infinity) <= ATTACH_MAX_EACH,
      })),
    });
  }

  if (action === 'options') {
    const id = qs.customer_id ?? '';
    const customer = isUuid(id) ? await loadCustomer(id) : null;
    if (id && !customer) return res(404, { ok: false, error: 'customer not found' });
    const catalog = await pricedCatalog(customer);
    return res(200, {
      ok: true,
      templates: templateCatalog(),
      services: SERVICES,
      banners: BANNERS.map((b) => ({ ...b, url: bannerUrl(b.key) })),
      equipment_topics: EQUIPMENT_TOPICS,
      catalog,
      price_kind: customer?.qbo_customer_id != null ? 'your' : 'standard',
      customer: customer
        ? {
            id: customer.id,
            name: customer.name,
            account_number: customer.account_number,
            billing_email: customer.billing_email,
            has_qbo: customer.qbo_customer_id != null,
            ...scheduleFacts(customer),
          }
        : null,
      links: links(),
      sales_sheets: salesSheetList(),
      sales_sheets_as_of: SALES_SHEETS_AS_OF,
      limits: { attach_each: ATTACH_MAX_EACH, attach_total: ATTACH_MAX_TOTAL },
    });
  }

  return res(400, { ok: false, error: 'unknown action' });
}

/* ------------------------------ POST ------------------------------ */

interface DraftBody {
  action?: string;
  template?: string;
  customer_id?: string | null;
  to?: string;
  first_name?: string;
  business_name?: string;
  note?: string;
  rep?: { name?: string; title?: string; email?: string; phone?: string };
  product_ids?: string[];
  show_prices?: boolean;
  file_ids?: string[];
  attach_files?: boolean;
  services?: string[];
  equipment?: string[];
  fields?: Record<string, string>;
  /** A banner key, 'none', or a Fountain DAM image id. Missing = the template's own. */
  banner?: string;
}

function links() {
  return {
    apply: `${PUBLIC_SITE_URL}/apply`,
    claim: `${PUBLIC_SITE_URL}/welcome-back`,
    portal: `${PUBLIC_SITE_URL}/login`,
    guide: `${PUBLIC_SITE_URL}/guide`,
    service: `${PUBLIC_SITE_URL}/service-requests`,
  };
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const strList = (v: unknown, max: number, each = 80) =>
  (Array.isArray(v) ? v : []).map((x) => str(x, each)).filter(Boolean).slice(0, max);

/**
 * The picture across the top. Our brixbev.com banners by key; a Fountain DAM
 * picture by id (approved, our brands, an image a mail client can show); 'none'
 * for no picture. Missing = the template's own banner.
 */
async function resolveHero(choice: unknown, template: TemplateKey): Promise<CommsInput['hero']> {
  const pick = typeof choice === 'string' ? choice.trim() : '';
  if (pick === 'none') return null;
  if (isUuid(pick)) {
    const rows = await srGet<DamRow[]>(
      'dam',
      `assets?select=id,storage_path,filename,title,type,brand,bytes,content_type&id=eq.${pick}` +
        `&deleted_at=is.null&status=eq.approved&brand=in.(${DAM_BRANDS.join(',')})`,
    );
    const d = rows[0];
    if (!d || !/^image\/(png|jpe?g|gif|webp)$/i.test(d.content_type ?? '')) throw new HttpError(400, 'that file cannot be a banner');
    return { url: damUrl(d.storage_path), alt: d.title || 'Brix Beverage' };
  }
  const key = pick || TEMPLATES[template].banner;
  const url = bannerUrl(key);
  const b = BANNERS.find((x) => x.key === key);
  return url && b ? { url, alt: b.label } : null;
}

/** Build the renderer's input. Everything the body says is clipped and checked here. */
async function buildInput(body: DraftBody, user: SalesUser) {
  if (!isTemplateKey(body.template)) throw new HttpError(400, 'pick a template');
  const customer = body.customer_id ? (isUuid(body.customer_id) ? await loadCustomer(body.customer_id) : null) : null;
  if (body.customer_id && !customer) throw new HttpError(404, 'customer not found');

  const f = body.fields ?? {};
  const sched = scheduleFacts(customer);

  // Products: only ids from the live catalog, in the order the rep picked.
  const ids = strList(body.product_ids, 24, 40).filter(isUuid);
  let products: ProductCard[] = [];
  if (ids.length) {
    const catalog = await pricedCatalog(customer);
    const byId = new Map(catalog.map((c) => [c.id, c] as const));
    products = ids
      .map((id) => byId.get(id))
      .filter((c): c is NonNullable<typeof c> => !!c)
      .map((c) => ({
        name: c.display_name || c.name,
        sku: c.sku,
        pack: c.pack_size,
        unit: c.unit,
        price: body.show_prices === false ? null : c.price,
        imageUrl: c.image_thumb_url || c.image_url,
        accent: c.accent_color,
      }));
  }

  // Files: approved DAM rows of our own brands, and our sales sheets
  // (`sheet:<slug>`), in the order the rep picked them.
  const fileIds = strList(body.file_ids, 16, 60);
  const damIds = fileIds.filter(isUuid);
  let found: SourceFile[] = [];
  if (damIds.length) {
    const rows = await srGet<DamRow[]>(
      'dam',
      `assets?select=id,storage_path,filename,title,type,brand,bytes,content_type&id=in.(${damIds.join(',')})` +
        `&deleted_at=is.null&status=eq.approved&brand=in.(${DAM_BRANDS.join(',')})`,
    );
    found = rows.map((d) => ({ ...d, url: damUrl(d.storage_path) }));
  }
  for (const id of fileIds) {
    const s = sheetById(id);
    if (s) found.push({ id, filename: sheetFilename(s), title: s.title, bytes: s.bytes, content_type: 'application/pdf', url: `${DAM_URL}${sheetPath(s)}` });
  }
  const order = new Map(fileIds.map((id, i) => [id, i] as const));
  const dam = found.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  const attachPlan = planAttachments(dam, body.attach_files === true);
  const files: FileCard[] = dam.map((d) => ({
    title: d.title || d.filename,
    filename: d.filename,
    url: d.url,
    bytes: d.bytes,
    attached: attachPlan.has(d.id),
    imageUrl: /^image\/(png|jpe?g|gif|webp)$/i.test(d.content_type ?? '') ? d.url : null,
  }));

  const hero = await resolveHero(body.banner, body.template);

  const repEmail = str(body.rep?.email, 120);
  const rep = {
    name: str(body.rep?.name, 80) || user.fullName || 'Brix Service Team',
    title: str(body.rep?.title, 80),
    email: isStaffEmail(repEmail) ? repEmail.toLowerCase() : user.email && isStaffEmail(user.email) ? user.email : DEFAULT_REPLY,
    phone: str(body.rep?.phone, 30) || null,
  };

  const serviceKeys = new Set<string>(SERVICES.map((s) => s.key));
  const input: CommsInput = {
    template: body.template,
    firstName: str(body.first_name, 60) || 'there',
    businessName: str(body.business_name, 120) || customer?.name || 'your business',
    note: str(body.note, 1500),
    rep,
    links: links(),
    isCustomer: !!customer,
    accountNumber: str(f.accountNumber, 30) || customer?.account_number || '',
    deliveryDays: str(f.deliveryDays, 80) || sched.deliveryDays,
    cutoff: str(f.cutoff, 20) || sched.cutoff,
    equipment: strList(body.equipment, 8),
    services: strList(body.services, 10, 20).filter((k) => serviceKeys.has(k)) as ServiceKey[],
    products,
    priceKind: customer?.qbo_customer_id != null ? 'your' : 'standard',
    hero,
    files,
    dueDate: /^\d{4}-\d{2}-\d{2}$/.test(f.dueDate ?? '') ? f.dueDate! : '',
    installDate: /^\d{4}-\d{2}-\d{2}$/.test(f.installDate ?? '') ? f.installDate! : '',
    quoteNumber: str(f.quoteNumber, 30),
  };
  return { input, customer, dam, attachPlan };
}

/** Which files ride as attachments: small ones, in order, under the total cap. */
export function planAttachments(
  files: Array<{ id: string; bytes: number | null }>,
  wanted: boolean,
): Set<string> {
  const out = new Set<string>();
  if (!wanted) return out;
  let total = 0;
  for (const f of files) {
    const b = f.bytes ?? Infinity;
    if (b > ATTACH_MAX_EACH || total + b > ATTACH_MAX_TOTAL) continue;
    total += b;
    out.add(f.id);
  }
  return out;
}

async function fetchAttachments(dam: SourceFile[], plan: Set<string>): Promise<SalesAttachment[]> {
  const out: SalesAttachment[] = [];
  for (const d of dam) {
    if (!plan.has(d.id)) continue;
    const res = await fetch(d.url);
    const where = d.id.startsWith(SHEET_ID_PREFIX) ? 'the sales sheets' : 'the library';
    if (!res.ok) throw new HttpError(502, `could not fetch "${d.title || d.filename}" from ${where} (${res.status})`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > ATTACH_MAX_EACH) continue; // the row's size was stale; it still goes as a link
    out.push({ filename: d.filename, content: buf.toString('base64') });
  }
  return out;
}

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function handlePost(event: SalesEvent, user: SalesUser) {
  let body: DraftBody;
  try {
    body = JSON.parse((event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString('utf8') : event.body) || '{}');
  } catch {
    return res(400, { ok: false, error: 'bad json' });
  }
  const action = body.action;
  if (action !== 'preview' && action !== 'test' && action !== 'send') {
    return res(400, { ok: false, error: "action must be 'preview', 'test' or 'send'" });
  }

  const { input, customer, dam, attachPlan } = await buildInput(body, user);
  const email = renderCustomerComms(input);

  if (action === 'preview') {
    return res(200, {
      ok: true,
      subject: email.subject,
      html: email.html,
      text: email.text,
      attached: dam.filter((d) => attachPlan.has(d.id)).map((d) => d.filename),
    });
  }

  let to: string;
  if (action === 'test') {
    if (!user.email) return res(400, { ok: false, error: 'your login has no email to send a test to' });
    to = user.email;
  } else {
    to = str(body.to, 200) || customer?.billing_email || '';
    if (!isEmail(to)) return res(400, { ok: false, error: 'a valid To address is required' });
  }

  const attachments = await fetchAttachments(dam, attachPlan);
  const template = input.template;
  const kind = action === 'test' ? 'customer_email_test' : email.footer === 'commercial' ? 'sales_email' : 'customer_email';
  const resend = await salesSend({
    to,
    subject: action === 'test' ? `[Test] ${email.subject}` : email.subject,
    html: email.html,
    text: email.text,
    reply_to: input.rep.email,
    // A test is for the person pressing it; the office copy follows the
    // Scheduled Reports switch for a real send.
    officeCopy: action !== 'test',
    footer: email.footer,
    attachments: attachments.length ? attachments : undefined,
    kind,
    customer_id: customer?.id ?? null,
    sent_by: user.email ?? user.id,
    meta: {
      template,
      products: input.products.length,
      files: input.files.map((f) => f.filename),
      attached: attachments.map((a) => a.filename),
      prospect: customer ? undefined : input.businessName,
    },
  });

  if (action === 'send') {
    await auditLog({
      actor: user,
      action: 'customer_email.send',
      targetType: customer ? 'orders.customers' : 'prospect',
      targetId: customer?.id ?? input.businessName,
      payload: { template, to, subject: email.subject, resend_id: resend.id },
    });
  }

  return res(200, { ok: true, sent_to: to, resend_id: resend.id, attached: attachments.length });
}


/** Who may email customers: a DAM admin on a Brix or Alameda Soda login. */
export function canEmailCustomers(role: string, email: string | null | undefined): boolean {
  return role === 'admin' && !!email && isStaffEmail(email);
}

export async function handler(event: SalesEvent) {
  if (event.httpMethod === 'OPTIONS') return res(200, {});
  try {
    const auth = await getAuth(event);
    if (!auth.ok) return res(auth.status ?? 401, { ok: false, error: auth.error ?? 'Not signed in' });
    const qs = event.queryStringParameters ?? {};
    const canEmail = canEmailCustomers(auth.role ?? 'viewer', auth.email);

    if (event.httpMethod === 'GET' && qs.action === 'sheets') {
      return res(200, { ok: true, sheets: salesSheetList(), as_of: SALES_SHEETS_AS_OF, can_email: canEmail });
    }
    if (!canEmail) {
      return res(403, { ok: false, error: 'Customer emails are for Brix staff admins. Ask a Super Admin for access.' });
    }
    const meta = auth.user?.user_metadata ?? {};
    const user: SalesUser = { id: auth.user.id, email: auth.email ?? null, fullName: meta.full_name ?? meta.name ?? null };
    if (event.httpMethod === 'GET') return await handleGet(qs);
    if (event.httpMethod === 'POST') return await handlePost(event, user);
    return res(405, { ok: false, error: 'GET or POST only' });
  } catch (err) {
    if (err instanceof HttpError) return res(err.status, { ok: false, error: err.message });
    const msg = err instanceof Error ? err.message : String(err);
    // The communications switch and Resend refusals land here in their own words.
    console.error('[sales-email]', msg);
    return res(500, { ok: false, error: msg });
  }
}
