// Moved from brix-order (2026-12-04: the email creator belongs in Fountain
// DAM's Sales menu). This is now the only copy.
/**
 * Customer emails a rep sends by hand from /admin/emails (2026-12-03:
 * "give me interactive templates we can send to customers so these aren't so
 * horrible"). The rep picks a template and fills a few blanks; everything else
 * — layout, links, services, product cards and prices, files from Fountain DAM,
 * the rep's card — comes from here, so every email reads the same.
 *
 * Pure render function. No fetches: the function that calls it resolves the
 * customer, the prices and the files, and hands them in.
 *
 * Same look as the portal's own emails (navy #1F4E79, the Brix logo on white).
 * Table layout on purpose: these are also copied into Outlook by hand, and
 * Outlook's Word engine ignores flex and most div styling.
 */

import { complianceFooterText, injectComplianceFooterHtml, type FooterKind } from './email-footer';

const NAVY = '#1F4E79';
const INK = '#0F172A';
const BODY = '#334155';
const MUTED = '#64748B';
const BORDER = '#E2E8F0';
const SURFACE_ALT = '#F8FAFC';
const TINT = '#EEF4FA';
/** Alameda Soda's cream, from its brand rules. Its red is banned here. */
const SODA_CREAM = '#F4EFE3';
const SODA_INK = '#3A3F45';

const MAIN_PHONE = '510-564-2700';
const MAIN_PHONE_TEL = '+15105642700';
const TEXT_LINE = '1-888-326-2158';

// ---------------------------------------------------------------------------
// Vocabulary
// ---------------------------------------------------------------------------

/**
 * Our public site (brixfoodservice repo). Pictures and "Learn more" links point
 * here, never at somebody else's site: the images are ours, they are already
 * published with a long cache, and a hotlinked picture from elsewhere can vanish
 * or be someone else's work.
 */
export const SITE = 'https://www.brixbev.com';
const SODA_SITE = 'https://alamedasoda.com';

/**
 * Each service: a picture on brixbev.com (site/img in brixfoodservice), the page
 * that explains it, and, where one exists, a how-to guide (site/resources).
 */
export const SERVICES = [
  { key: 'bib', title: 'Fountain soda & syrups', line: 'Bag-in-box soda and mixers, delivered on your route day.', image: '/img/c_delivery.jpg', page: `${SITE}/beverage/`, guide: { title: 'Handling bag-in-box syrup', href: `${SITE}/resources/bib-syrup-handling/` } },
  { key: 'fountain', title: 'Fountain systems', line: 'Installed, cleaned and serviced by our own technicians.', image: '/img/c_fountain.jpg', page: `${SITE}/soda-dispensers-sf-bay-area/`, guide: { title: 'Fountain start-up and shut-down', href: `${SITE}/resources/fountain-startup-shutdown/` } },
  { key: 'ice', title: 'Ice machines', line: 'Buy or lease, with preventive maintenance included on a lease.', image: '/img/p_ice.jpg', page: `${SITE}/ice-machines-sf-bay-area/`, guide: { title: 'Ice machine troubleshooting', href: `${SITE}/resources/ice-machine-troubleshooting/` } },
  { key: 'co2', title: 'CO₂ & gas', line: 'Cylinders swapped and refilled on a schedule.', image: '/img/c_gas.jpg', page: `${SITE}/co2-refill-sf-bay-area/`, guide: { title: 'CO₂ troubleshooting and safety', href: `${SITE}/resources/co2-troubleshooting-and-safety/` } },
  { key: 'equipment', title: 'Kitchen equipment', line: 'Sourced, delivered and installed.', image: '/img/c_equip.jpg', page: `${SITE}/equipment/`, guide: null },
  { key: 'refrigeration', title: 'Refrigeration', line: 'Reach-ins, walk-ins and coolers, sold and serviced.', image: '/img/h_refrig.jpg', page: `${SITE}/refrigeration/`, guide: null },
  { key: 'leasing', title: 'Equipment leasing', line: 'Lease instead of buying, with install and service included.', image: '/img/h_lease.jpg', page: `${SITE}/leasing/`, guide: null },
  { key: 'planning', title: 'Kitchen design & planning', line: 'Layouts and equipment lists for a new or remodeled kitchen.', image: '/img/c_planning.jpg', page: `${SITE}/planning/`, guide: null },
  { key: 'cans', title: 'Alameda Soda cans', line: 'Our own craft soda, made in Alameda with pure cane sugar.', image: '/img/cans.jpg', page: SODA_SITE, guide: null },
  { key: 'service', title: 'Repairs & maintenance', line: 'Service calls in 24–48 hours, with a same-day callback.', image: '/img/c_service.jpg', page: `${SITE}/support/`, guide: { title: 'Preventive maintenance and cleaning', href: `${SITE}/resources/preventive-maintenance-cleaning/` } },
] as const;
export type ServiceKey = (typeof SERVICES)[number]['key'];

export const EQUIPMENT_TOPICS = [
  'Fountain / soda system',
  'Ice machine',
  'Reach-in cooler',
  'Bar gun',
  'Cooking equipment',
  'Water filtration',
] as const;

/** Which service card answers each equipment topic (inquiry reply, install prep). */
const TOPIC_SERVICE: Record<(typeof EQUIPMENT_TOPICS)[number], ServiceKey> = {
  'Fountain / soda system': 'fountain',
  'Ice machine': 'ice',
  'Reach-in cooler': 'refrigeration',
  'Bar gun': 'fountain',
  'Cooking equipment': 'equipment',
  'Water filtration': 'service',
};

/** Banner pictures a rep can choose from (all on brixbev.com). */
export const BANNERS = [
  { key: 'team', label: 'Our team in a kitchen', image: '/img/hero.jpg' },
  { key: 'delivery', label: 'Delivery', image: '/img/c_delivery.jpg' },
  { key: 'service', label: 'Technician', image: '/img/c_service.jpg' },
  { key: 'fountain', label: 'Fountain station', image: '/img/c_fountain.jpg' },
  { key: 'kitchen', label: 'Kitchen equipment', image: '/img/h_equip.jpg' },
  { key: 'cans', label: 'Alameda Soda cans', image: '/img/cans.jpg' },
] as const;
export type BannerKey = (typeof BANNERS)[number]['key'];

const GUARANTEES = ['24–48 hour service', 'Same-day callback', 'New equipment leases', '100% satisfaction'];

export const INSTALL_CHECKLIST = [
  ['Clear the space', 'Measure the spot and clear it, with a few inches around the unit for air.'],
  ['Power', 'A dedicated outlet within 6 feet of where the unit goes.'],
  ['Water', 'A cold water line with a shutoff valve nearby (fountain and ice).'],
  ['Drain', 'A floor drain or sink drain the unit can reach (ice machines).'],
  ['Someone on site', 'Somebody who can let us in and sign when we finish.'],
] as const;

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

export interface ProductCard {
  name: string;
  sku: string | null;
  /** "24 × 12 oz", "3 gal" … whatever the catalog says. */
  pack: string | null;
  unit: string | null;
  /** Null hides the price (the rep switched prices off, or none resolved). */
  price: number | null;
  imageUrl: string | null;
  accent: string | null;
}

export interface FileCard {
  title: string;
  filename: string;
  url: string;
  bytes: number | null;
  /** True when the file also rides as an attachment. */
  attached: boolean;
  /** Set for pictures: shown as a small preview beside the link. */
  imageUrl?: string | null;
}

export interface Rep {
  name: string;
  title: string;
  email: string;
  phone: string | null;
}

export interface CommsLinks {
  apply: string;
  claim: string;
  portal: string;
  guide: string;
  service: string;
}

export interface CommsInput {
  template: TemplateKey;
  firstName: string;
  businessName: string;
  /** A sentence or two the rep writes themselves. Shown under the greeting. */
  note: string;
  rep: Rep;
  links: CommsLinks;
  /** True when this is an account we already bill (changes the CTAs). */
  isCustomer: boolean;
  accountNumber: string;
  deliveryDays: string;
  cutoff: string;
  equipment: string[];
  services: ServiceKey[];
  products: ProductCard[];
  /** 'your' = this customer's own price; 'standard' = the BX-1 house price. */
  priceKind: 'your' | 'standard';
  files: FileCard[];
  dueDate: string;
  installDate: string;
  quoteNumber: string;
  /** The picture across the top: a brixbev.com banner or a Fountain DAM image. Null = none. */
  hero: { url: string; alt: string } | null;
}

// ---------------------------------------------------------------------------
// Templates
// ---------------------------------------------------------------------------

export type Block = 'equipment' | 'services' | 'topics' | 'products' | 'soda' | 'checklist' | 'guides' | 'guarantees';

export type FieldKey =
  | 'accountNumber'
  | 'deliveryDays'
  | 'cutoff'
  | 'equipment'
  | 'services'
  | 'products'
  | 'dueDate'
  | 'installDate'
  | 'quoteNumber';

interface Cta {
  label: string;
  href: string;
}

interface TemplateDef {
  key: string;
  label: string;
  group: 'Prospects' | 'Products' | 'New accounts' | 'Customers';
  description: string;
  footer: FooterKind;
  fields: FieldKey[];
  /** The banner the composer starts with (the rep can change or remove it). */
  banner: BannerKey | null;
  /** Which catalog categories the composer pre-picks for the product block. */
  productCategories?: string[];
  blocks: Block[];
  subject: (v: CommsInput) => string;
  heading: (v: CommsInput) => string;
  intro: (v: CommsInput) => string[];
  steps?: (v: CommsInput) => Array<[string, string]>;
  cta: (v: CommsInput) => Cta;
  cta2?: (v: CommsInput) => Cta | null;
  outro?: (v: CommsInput) => string[];
}

const call = (): Cta => ({ label: `Call ${MAIN_PHONE}`, href: `tel:${MAIN_PHONE_TEL}` });
const replyTo = (v: CommsInput, label: string, subject: string): Cta => ({
  label,
  href: `mailto:${v.rep.email}?subject=${encodeURIComponent(subject)}`,
});
const orderOrApply = (v: CommsInput): Cta =>
  v.isCustomer
    ? { label: 'Order in Brix Order', href: v.links.portal }
    : { label: 'Open an account', href: v.links.apply };

function list(xs: string[]): string {
  if (xs.length === 0) return '';
  if (xs.length === 1) return xs[0];
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

export function fmtDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  return dt.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
}

export const TEMPLATES = {
  inquiry_reply: {
    key: 'inquiry_reply',
    banner: 'team',
    label: 'Inquiry reply',
    group: 'Prospects',
    description: 'Someone asked about equipment or service and is not a customer yet.',
    footer: 'commercial',
    fields: ['equipment'],
    blocks: ['topics', 'guarantees'],
    subject: (v) => `${v.businessName}: your equipment request with Brix Beverage`,
    heading: (v) => `Thanks for reaching out, ${v.firstName}`,
    intro: (v) => [
      `We'd be glad to help ${v.businessName} with ${v.equipment.length ? list(v.equipment.map((e) => e.toLowerCase())) : 'the equipment you need'}. To give you an accurate quote, we need three quick answers:`,
    ],
    steps: () => [
      ['What equipment, and how many', 'Model numbers or a photo of what you have now help.'],
      ['Where it is going', 'The address, and anything about access or space.'],
      ['Buy, lease or rent', 'A lease includes install and service.'],
    ],
    cta: (v) => replyTo(v, 'Reply with your answers', `Re: ${v.businessName} equipment request`),
    cta2: call,
    outro: () => ['Most quotes go out the same day we hear back.'],
  },
  services_overview: {
    key: 'services_overview',
    banner: 'team',
    label: 'Services overview',
    group: 'Prospects',
    description: 'Everything we can take care of, so they have one call to make.',
    footer: 'commercial',
    fields: ['services'],
    blocks: ['services', 'guarantees'],
    subject: (v) => `What Brix Beverage can take care of for ${v.businessName}`,
    heading: () => 'One partner for your whole drink program',
    intro: (v) => [
      `Here is a quick look at what we handle for kitchens and bars around the Bay Area, so ${v.businessName} has one call to make instead of four.`,
    ],
    cta: orderOrApply,
    cta2: call,
  },
  beverage_forward: {
    key: 'beverage_forward',
    banner: 'delivery',
    label: 'Fountain & mixers',
    group: 'Products',
    description: 'Bag-in-box soda, mixers and gas, with pricing.',
    footer: 'commercial',
    fields: ['products'],
    productCategories: ['3-gal BIB', '5-gal BIB', 'Mixer', 'Gas'],
    blocks: ['products', 'guarantees'],
    subject: (v) => `Fountain soda and mixers for ${v.businessName}`,
    heading: () => 'Craft fountain soda, delivered on your route',
    intro: (v) => [
      `Here are the fountain and mixer products we think fit ${v.businessName}. Every one is made with pure cane sugar, and we deliver, hook up and service the system that pours it.`,
    ],
    cta: orderOrApply,
    cta2: call,
  },
  soda_forward: {
    key: 'soda_forward',
    banner: null,
    label: 'Alameda Soda cans',
    group: 'Products',
    description: 'Our own canned craft soda, with pricing.',
    footer: 'commercial',
    fields: ['products'],
    productCategories: ['24-Pack', 'Sugar Free'],
    blocks: ['soda'],
    subject: (v) => `Alameda Soda for ${v.businessName}`,
    heading: () => 'Bay Area craft soda, in a can',
    intro: (v) => [
      `Alameda Soda is our own: made in Alameda with pure cane sugar, and a local story your guests notice. Here are the flavors we'd start ${v.businessName} with.`,
    ],
    cta: orderOrApply,
    cta2: call,
  },
  full_program: {
    key: 'full_program',
    banner: 'team',
    label: 'Full program',
    group: 'Products',
    description: 'Fountain, cans and service in one email.',
    footer: 'commercial',
    fields: ['products', 'services'],
    productCategories: ['3-gal BIB', '24-Pack'],
    blocks: ['products', 'services', 'guarantees'],
    subject: (v) => `A full beverage program for ${v.businessName}`,
    heading: (v) => `Everything ${v.businessName} pours, from one partner`,
    intro: () => [
      'Fountain soda and mixers, Alameda Soda cans, CO₂, ice and the equipment behind them, delivered and serviced by our own team.',
    ],
    cta: orderOrApply,
    cta2: call,
  },
  account_ready: {
    key: 'account_ready',
    banner: 'team',
    label: 'Account set up',
    group: 'New accounts',
    description: 'Their account is open: delivery day, how to order, who to call.',
    footer: 'transactional',
    fields: ['accountNumber', 'deliveryDays', 'cutoff'],
    blocks: [],
    subject: (v) => `Your Brix Beverage account is set up, ${v.businessName}`,
    heading: (v) => `You're all set, ${v.firstName}`,
    intro: (v) => [
      `${v.businessName} is now a Brix Beverage account${v.accountNumber ? ` (account ${v.accountNumber})` : ''}.` +
        (v.deliveryDays
          ? ` We deliver to you on ${v.deliveryDays}. Order by ${v.cutoff || '4 PM'} the day before and it goes on that truck.`
          : ' We will confirm your delivery day with you shortly.'),
    ],
    steps: () => [
      ['Claim your portal login', 'Use the button below and set your own password.'],
      ['Add your regulars to My Collection', 'Then reorder in one tap.'],
      ['Check out', "You'll get a confirmation, and a heads-up when the truck is on its way."],
    ],
    cta: (v) => ({ label: 'Set up my portal login', href: v.links.claim }),
    cta2: (v) => ({ label: 'Getting started guide', href: v.links.guide }),
    outro: () => [
      `Need a repair? Use Request service in the portal, or call ${MAIN_PHONE}. Invoices, payments and autopay are all in the portal too.`,
    ],
  },
  resale_cert: {
    key: 'resale_cert',
    banner: null,
    label: 'Resale certificate',
    group: 'New accounts',
    description: 'They resell what they buy, so we need their resale certificate.',
    footer: 'transactional',
    fields: ['dueDate'],
    blocks: [],
    subject: (v) => `Action needed: resale certificate for ${v.businessName}`,
    heading: () => 'One form and you stop paying tax on resale items',
    intro: (v) => [
      `If ${v.businessName} resells the products you buy from us, California lets us leave sales tax off them once your resale certificate is on file.`,
    ],
    steps: () => [
      ['Fill in CDTFA form 230', 'Your seller’s permit number goes on it.'],
      ['Reply to this email with it attached', 'A photo or a PDF is fine.'],
      ['We update your account', 'Invoices after that leave tax off resale items.'],
    ],
    cta: (v) => replyTo(v, 'Reply with my certificate', `Resale certificate for ${v.businessName}`),
    outro: (v) => [
      `${fmtDate(v.dueDate) ? `Please send it by ${fmtDate(v.dueDate)}. ` : ''}Until we have it, invoices include sales tax as the law requires.`,
    ],
  },
  delivery_schedule: {
    key: 'delivery_schedule',
    banner: 'delivery',
    label: 'Delivery schedule',
    group: 'Customers',
    description: 'Confirms or changes their delivery day and order cutoff.',
    footer: 'transactional',
    fields: ['deliveryDays', 'cutoff'],
    blocks: [],
    subject: (v) => (v.deliveryDays ? `Your delivery days: ${v.deliveryDays}` : 'Your delivery schedule'),
    heading: (v) => (v.deliveryDays ? `We deliver to you on ${v.deliveryDays}` : 'Your delivery schedule'),
    intro: (v) => [
      `This is to confirm the delivery schedule for ${v.businessName}. Orders placed by ${v.cutoff || '4 PM'} the day before go on that truck; later orders go on the next one.`,
    ],
    cta: (v) => ({ label: 'Place an order', href: v.links.portal }),
    cta2: call,
  },
  quote_followup: {
    key: 'quote_followup',
    banner: null,
    label: 'Quote follow-up',
    group: 'Customers',
    description: 'After we sent an equipment quote: what happens next.',
    footer: 'transactional',
    fields: ['quoteNumber', 'equipment'],
    blocks: ['guarantees'],
    subject: (v) => `${v.quoteNumber ? `Quote ${v.quoteNumber}` : 'Your quote'}: next steps for ${v.businessName}`,
    heading: (v) => `Following up on your quote, ${v.firstName}`,
    intro: (v) => [
      `Checking in on the quote${v.quoteNumber ? ` ${v.quoteNumber}` : ''} we sent ${v.businessName}${v.equipment.length ? ` for ${list(v.equipment.map((e) => e.toLowerCase()))}` : ''}. Here is what happens once you say go:`,
    ],
    steps: () => [
      ['Approve the quote', 'Sign it or reply to this email. Happy to adjust anything first.'],
      ['We schedule the install', 'Usually within a week, at a time that suits your service.'],
      ['We install and train your team', 'And we stay on call for service afterwards.'],
    ],
    cta: (v) => replyTo(v, 'Reply with questions or a go', `Re: ${v.quoteNumber || 'quote'} for ${v.businessName}`),
    cta2: call,
  },
  install_prep: {
    key: 'install_prep',
    banner: 'service',
    label: 'Install prep',
    group: 'Customers',
    description: 'What to have ready before our technician arrives.',
    footer: 'transactional',
    fields: ['installDate', 'equipment'],
    blocks: ['checklist', 'guides'],
    subject: (v) => `Getting ready for your install${fmtDate(v.installDate) ? ` on ${fmtDate(v.installDate)}` : ''}`,
    heading: (v) => (fmtDate(v.installDate) ? `Your install is ${fmtDate(v.installDate)}` : 'Getting ready for your install'),
    intro: (v) => [
      `To make sure we finish in one visit${v.equipment.length ? ` (${list(v.equipment.map((e) => e.toLowerCase()))})` : ''}, please have these ready at ${v.businessName} before we arrive:`,
    ],
    cta: call,
    cta2: (v) => replyTo(v, 'Change the date', `Install date for ${v.businessName}`),
    outro: () => ['Not sure about one of these? Send us a photo of the space and we will tell you.'],
  },
  checkin: {
    key: 'checkin',
    banner: null,
    label: 'Check-in',
    group: 'Customers',
    description: "A customer we haven't heard from in a while.",
    footer: 'commercial',
    fields: ['products', 'services'],
    productCategories: [],
    blocks: ['products', 'guides'],
    subject: (v) => `Checking in, ${v.businessName}`,
    heading: (v) => `How is everything going, ${v.firstName}?`,
    intro: (v) => [
      `It has been a little while since ${v.businessName} ordered, so I wanted to check that your drinks and equipment are running the way they should. If anything needs attention, just reply.`,
    ],
    cta: (v) => ({ label: 'Reorder in Brix Order', href: v.links.portal }),
    cta2: (v) => ({ label: 'Request service', href: v.links.service }),
  },
} satisfies Record<string, TemplateDef>;

export type TemplateKey = keyof typeof TEMPLATES;

export function isTemplateKey(k: unknown): k is TemplateKey {
  return typeof k === 'string' && Object.prototype.hasOwnProperty.call(TEMPLATES, k);
}

/** What the composer needs to draw its fields (no render functions). */
export function templateCatalog() {
  return (Object.values(TEMPLATES) as TemplateDef[]).map((t) => ({
    key: t.key,
    label: t.label,
    group: t.group,
    description: t.description,
    fields: t.fields,
    banner: t.banner,
    productCategories: t.productCategories ?? null,
    commercial: t.footer === 'commercial',
  }));
}

// ---------------------------------------------------------------------------
// Render
// ---------------------------------------------------------------------------

export function esc(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/** Only http(s), mailto and tel links ever reach an href. */
export function safeHref(u: string): string {
  const s = String(u ?? '').trim();
  return /^(https?:|mailto:|tel:)/i.test(s) ? s : '#';
}

export function money(n: number): string {
  return `$${n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

export function fileSize(b: number | null): string {
  if (b == null || !Number.isFinite(b) || b <= 0) return '';
  if (b < 1024 * 1024) return `${Math.max(1, Math.round(b / 1024))} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

function p(text: string): string {
  return `<p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:${BODY};">${text}</p>`;
}

function ctaButtons(primary: Cta, secondary: Cta | null | undefined): string {
  const btn = `<a href="${esc(safeHref(primary.href))}" style="display:inline-block;background:${NAVY};color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;padding:13px 24px;border-radius:8px;">${esc(primary.label)}</a>`;
  const btn2 = secondary
    ? `<a href="${esc(safeHref(secondary.href))}" style="display:inline-block;color:${NAVY};text-decoration:none;font-weight:600;font-size:14px;padding:12px 18px;border:1px solid #CBD5E1;border-radius:8px;">${esc(secondary.label)}</a>`
    : '';
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 20px;"><tr>
    <td style="padding:0 8px 8px 0;">${btn}</td>${btn2 ? `<td style="padding:0 0 8px 0;">${btn2}</td>` : ''}
  </tr></table>`;
}

function stepsBlock(steps: Array<[string, string]>): string {
  const rows = steps
    .map(
      ([t, s], i) => `<tr>
      <td style="padding:11px 12px 11px 16px;vertical-align:top;width:24px;${i < steps.length - 1 ? `border-bottom:1px solid ${BORDER};` : ''}">
        <div style="width:24px;height:24px;border-radius:12px;background:${NAVY};color:#FFFFFF;font-size:12px;font-weight:700;line-height:24px;text-align:center;">${i + 1}</div>
      </td>
      <td style="padding:11px 16px 11px 0;vertical-align:top;${i < steps.length - 1 ? `border-bottom:1px solid ${BORDER};` : ''}">
        <div style="font-size:14px;font-weight:600;color:${INK};">${esc(t)}</div>
        <div style="font-size:12px;color:${MUTED};margin-top:2px;">${esc(s)}</div>
      </td></tr>`,
    )
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${SURFACE_ALT};border:1px solid ${BORDER};border-radius:10px;margin:0 0 18px;">${rows}</table>`;
}

/** Two-up grid of simple cards. */
function grid(cells: string[], bg = '#FFFFFF', border = BORDER): string {
  const rows: string[] = [];
  for (let i = 0; i < cells.length; i += 2) {
    const a = cells[i];
    const b = cells[i + 1];
    rows.push(`<tr>
      <td width="50%" style="padding:0 4px 8px 0;vertical-align:top;"><div style="background:${bg};border:1px solid ${border};border-radius:10px;padding:12px;">${a}</div></td>
      <td width="50%" style="padding:0 0 8px 4px;vertical-align:top;">${b ? `<div style="background:${bg};border:1px solid ${border};border-radius:10px;padding:12px;">${b}</div>` : ''}</td>
    </tr>`);
  }
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 12px;">${rows.join('')}</table>`;
}

function sectionTitle(t: string, color = INK): string {
  return `<div style="font-size:15px;font-weight:700;color:${color};margin:6px 0 10px;">${esc(t)}</div>`;
}

/** The services a template shows: the rep's picks, else the ones the equipment topics point to. */
export function servicesFor(v: Pick<CommsInput, 'services' | 'equipment'>): ServiceKey[] {
  if (v.services.length) return v.services;
  const out: ServiceKey[] = [];
  for (const e of v.equipment) {
    const k = TOPIC_SERVICE[e as keyof typeof TOPIC_SERVICE];
    if (k && !out.includes(k)) out.push(k);
  }
  return out;
}

/** Card with our own picture on top and a "Learn more" link to our page. */
function serviceCell(s: (typeof SERVICES)[number]): string {
  const href = esc(safeHref(s.page));
  return `<a href="${href}" style="text-decoration:none;"><img src="${esc(SITE + s.image)}" width="256" alt="${esc(s.title)}" style="display:block;width:100%;max-width:256px;height:130px;object-fit:cover;border:0;border-radius:8px;margin:0 0 10px;background:${SURFACE_ALT};" /></a>
    <div style="font-size:13px;font-weight:700;color:${INK};">${esc(s.title)}</div>
    <div style="font-size:12px;line-height:1.45;color:${BODY};margin-top:3px;">${esc(s.line)}</div>
    <a href="${href}" style="display:inline-block;margin-top:6px;font-size:12px;font-weight:600;color:${NAVY};text-decoration:none;">Learn more &rarr;</a>`;
}

function servicesBlock(keys: ServiceKey[], title = 'What we take care of'): string {
  const chosen = SERVICES.filter((s) => keys.includes(s.key));
  if (chosen.length === 0) return '';
  return sectionTitle(title) + grid(chosen.map(serviceCell));
}

/** How-to guides on brixbev.com for the services in play. */
function guidesFor(v: CommsInput): Array<{ title: string; href: string }> {
  const keys = servicesFor(v);
  const out: Array<{ title: string; href: string }> = [];
  for (const s of SERVICES) if (keys.includes(s.key) && s.guide) out.push(s.guide);
  return out.length ? out : [{ title: 'All our how-to guides', href: `${SITE}/resources/` }];
}

function guidesBlock(v: CommsInput): string {
  const rows = guidesFor(v)
    .map(
      (g) =>
        `<tr><td style="padding:6px 0;font-size:13px;"><a href="${esc(safeHref(g.href))}" style="color:${NAVY};font-weight:600;text-decoration:none;">${esc(g.title)} &rarr;</a></td></tr>`,
    )
    .join('');
  return sectionTitle('Good to know') + `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px;">${rows}</table>`;
}

function heroBlock(h: CommsInput['hero']): string {
  if (!h) return '';
  return `<img src="${esc(safeHref(h.url))}" width="552" alt="${esc(h.alt)}" style="display:block;width:100%;max-width:552px;height:auto;max-height:260px;object-fit:cover;border:0;border-radius:10px;margin:0 0 18px;" />`;
}

/** URL of a brixbev.com banner. */
export function bannerUrl(key: string | null | undefined): string | null {
  const b = BANNERS.find((x) => x.key === key);
  return b ? SITE + b.image : null;
}

function priceLine(c: ProductCard): string {
  if (c.price == null) return '';
  const unit = c.unit ? ` / ${esc(c.unit)}` : '';
  return `<div style="font-size:15px;font-weight:700;color:${NAVY};margin-top:6px;">${money(c.price)}<span style="font-size:12px;font-weight:500;color:${MUTED};">${unit}</span></div>`;
}

function productCell(c: ProductCard): string {
  const img = c.imageUrl
    ? `<img src="${esc(safeHref(c.imageUrl))}" width="64" height="64" alt="" style="display:block;width:64px;height:64px;object-fit:contain;border:0;margin:0 0 8px;" />`
    : `<div style="width:64px;height:6px;border-radius:3px;background:${esc(/^#[0-9a-f]{6}$/i.test(c.accent ?? '') ? (c.accent as string) : NAVY)};margin:0 0 10px;"></div>`;
  const meta = [c.pack, c.sku].filter(Boolean).map((x) => esc(String(x))).join(' · ');
  return `${img}<div style="font-size:13px;font-weight:700;color:${INK};line-height:1.3;">${esc(c.name)}</div>${meta ? `<div style="font-size:11px;color:${MUTED};margin-top:2px;">${meta}</div>` : ''}${priceLine(c)}`;
}

function priceNote(v: CommsInput): string {
  if (!v.products.some((c) => c.price != null)) return '';
  const what =
    v.priceKind === 'your'
      ? `Prices shown are ${esc(v.businessName)}'s current prices`
      : 'Prices shown are our standard prices';
  return `<p style="margin:0 0 16px;font-size:12px;color:${MUTED};">${what}, before tax, CRV and delivery. Ask us about volume pricing.</p>`;
}

function productsBlock(v: CommsInput, title: string): string {
  if (v.products.length === 0) return '';
  return sectionTitle(title) + grid(v.products.map(productCell)) + priceNote(v);
}

function sodaBlock(v: CommsInput): string {
  if (v.products.length === 0) return '';
  const logo = `${v.links.portal.replace(/\/login\/?$/, '')}/brand/alameda-soda-logo-navy.png`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${SODA_CREAM};border-radius:12px;margin:0 0 16px;"><tr><td style="padding:18px 16px 8px;">
    <img src="${esc(logo)}" width="200" alt="Alameda Soda" style="display:block;width:200px;max-width:100%;height:auto;border:0;margin:0 0 6px;" />
    <div style="font-size:12px;color:${SODA_INK};margin:0 0 12px;">Made in Alameda, CA · Pure cane sugar · 12 oz cans</div>
    ${grid(v.products.map(productCell), '#FFFFFF', '#E7DFCC')}
  </td></tr></table>${priceNote(v)}`;
}

function equipmentBlock(v: CommsInput): string {
  if (v.equipment.length === 0) return '';
  return `<p style="margin:0 0 14px;font-size:13px;color:${BODY};"><b style="color:${INK};">About:</b> ${esc(list(v.equipment))}</p>`;
}

function checklistBlock(): string {
  return stepsBlock(INSTALL_CHECKLIST.map(([a, b]) => [a, b]));
}

function guaranteesBlock(): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px;"><tr>${GUARANTEES.map(
    (g) =>
      `<td style="padding:0 6px 6px 0;"><span style="display:inline-block;font-size:12px;font-weight:600;color:${NAVY};background:${TINT};border-radius:6px;padding:5px 8px;white-space:nowrap;">${esc(g)}</span></td>`,
  ).join('')}</tr></table>`;
}

function filesBlock(files: FileCard[]): string {
  if (files.length === 0) return '';
  const rows = files
    .map(
      (f, i) => `<tr>${f.imageUrl ? `<td width="60" style="padding:10px 0 10px 14px;vertical-align:middle;${i < files.length - 1 ? `border-bottom:1px solid ${BORDER};` : ''}"><a href="${esc(safeHref(f.url))}"><img src="${esc(safeHref(f.imageUrl))}" width="48" height="48" alt="" style="display:block;width:48px;height:48px;object-fit:cover;border:0;border-radius:6px;" /></a></td>` : ''}<td style="padding:10px 14px;vertical-align:middle;${i < files.length - 1 ? `border-bottom:1px solid ${BORDER};` : ''}">
        <a href="${esc(safeHref(f.url))}" style="font-size:13px;font-weight:600;color:${NAVY};text-decoration:none;">${esc(f.title || f.filename)}</a>
        <div style="font-size:11px;color:${MUTED};margin-top:2px;">${esc([fileSize(f.bytes), f.attached ? 'attached, and a download link' : 'download link'].filter(Boolean).join(' · '))}</div>
      </td></tr>`,
    )
    .join('');
  return sectionTitle('Files') + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${BORDER};border-radius:10px;margin:0 0 18px;">${rows}</table>`;
}

function repCard(r: Rep): string {
  const initials = r.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || 'BX';
  const phone = r.phone?.trim() || MAIN_PHONE;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${BORDER};margin-top:6px;"><tr>
    <td style="padding:16px 12px 0 0;width:42px;vertical-align:top;"><div style="width:42px;height:42px;border-radius:21px;background:${NAVY};color:#FFFFFF;font-size:15px;font-weight:700;line-height:42px;text-align:center;">${esc(initials)}</div></td>
    <td style="padding:16px 0 0;vertical-align:top;font-size:13px;line-height:1.5;color:${BODY};">
      <b style="color:${INK};">${esc(r.name)}</b>${r.title ? `, ${esc(r.title)}` : ''}<br>
      <a href="mailto:${esc(r.email)}" style="color:${NAVY};text-decoration:none;">${esc(r.email)}</a> · ${esc(phone)}<br>
      <span style="color:${MUTED};">Text line ${TEXT_LINE}</span>
    </td></tr></table>`;
}

const PRODUCT_TITLE: Partial<Record<TemplateKey, string>> = {
  beverage_forward: 'Picked for you',
  full_program: 'Products',
  checkin: 'Your usual, and a few new ones',
};

export interface RenderedComms {
  subject: string;
  html: string;
  text: string;
  footer: FooterKind;
}

export function renderCustomerComms(v: CommsInput): RenderedComms {
  const t = TEMPLATES[v.template] as TemplateDef;
  const subject = t.subject(v).replace(/\s+/g, ' ').trim();
  const steps = t.steps?.(v) ?? [];
  const primary = t.cta(v);
  const secondary = t.cta2?.(v) ?? null;
  const note = v.note.trim();

  const blocks = t.blocks
    .map((b) => {
      switch (b) {
        case 'equipment':
          return equipmentBlock(v);
        case 'services':
          return servicesBlock(v.services);
        case 'topics':
          return servicesBlock(servicesFor(v), 'How we can help');
        case 'guides':
          return guidesBlock(v);
        case 'products':
          return productsBlock(v, PRODUCT_TITLE[v.template] ?? 'Products');
        case 'soda':
          return sodaBlock(v);
        case 'checklist':
          return checklistBlock();
        case 'guarantees':
          return guaranteesBlock();
      }
    })
    .join('');

  const site = v.links.portal.replace(/\/login\/?$/, '');
  const body = `
    ${heroBlock(v.hero)}
    <h1 style="margin:0 0 12px;font-size:22px;line-height:1.25;font-weight:700;color:${INK};">${esc(t.heading(v))}</h1>
    ${p(`Hi ${esc(v.firstName)},`)}
    ${note ? p(esc(note).replace(/\n/g, '<br>')) : ''}
    ${t.intro(v).map((x) => p(esc(x))).join('')}
    ${steps.length ? stepsBlock(steps) : ''}
    ${blocks}
    ${filesBlock(v.files)}
    ${ctaButtons(primary, secondary)}
    ${(t.outro?.(v) ?? []).map((x) => p(esc(x))).join('')}
    ${repCard(v.rep)}`;

  const raw = `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:${SURFACE_ALT};font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:${INK};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${SURFACE_ALT};"><tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:#FFFFFF;border:1px solid ${BORDER};border-radius:14px;">
      <tr><td style="background:${NAVY};height:6px;line-height:6px;font-size:0;border-radius:14px 14px 0 0;">&nbsp;</td></tr>
      <tr><td style="padding:20px 24px 16px;border-bottom:1px solid ${BORDER};">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
          <td><img src="${esc(site)}/brand/brix-logo-full.png" width="150" alt="Brix Beverage" style="display:block;width:150px;height:auto;border:0;" /></td>
          <td align="right" style="font-size:12px;color:${MUTED};line-height:1.5;">${v.accountNumber && t.fields.includes('accountNumber') ? `Account ${esc(v.accountNumber)}<br>` : ''}<a href="tel:${MAIN_PHONE_TEL}" style="color:${MUTED};text-decoration:none;">${MAIN_PHONE}</a></td>
        </tr></table>
      </td></tr>
      <tr><td style="padding:24px;">${body}</td></tr>
      <tr><td style="padding:14px 24px 18px;border-top:1px solid ${BORDER};font-size:11px;line-height:1.6;color:#8A94A6;">
        Brix Beverage · 1951 Monarch St #200, Alameda, CA 94501 · <a href="https://brixbev.com" style="color:#8A94A6;">brixbev.com</a>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;

  const html = injectComplianceFooterHtml(raw, t.footer);
  return { subject, html, text: renderText(v, t, steps, primary, secondary), footer: t.footer };
}

function renderText(
  v: CommsInput,
  t: TemplateDef,
  steps: Array<[string, string]>,
  primary: Cta,
  secondary: Cta | null,
): string {
  const lines: string[] = [t.heading(v), '', `Hi ${v.firstName},`, ''];
  if (v.note.trim()) lines.push(v.note.trim(), '');
  for (const x of t.intro(v)) lines.push(x, '');
  steps.forEach(([a, b], i) => lines.push(`${i + 1}. ${a} — ${b}`));
  if (steps.length) lines.push('');
  if (t.blocks.includes('checklist')) {
    INSTALL_CHECKLIST.forEach(([a, b], i) => lines.push(`${i + 1}. ${a} — ${b}`));
    lines.push('');
  }
  const shown = t.blocks.includes('services') ? v.services : t.blocks.includes('topics') ? servicesFor(v) : [];
  if (shown.length) {
    for (const s of SERVICES.filter((s) => shown.includes(s.key))) lines.push(`- ${s.title}: ${s.line} ${s.page}`);
    lines.push('');
  }
  if ((t.blocks.includes('products') || t.blocks.includes('soda')) && v.products.length) {
    for (const c of v.products)
      lines.push(`- ${c.name}${c.pack ? ` (${c.pack})` : ''}${c.price != null ? ` — ${money(c.price)}${c.unit ? ` / ${c.unit}` : ''}` : ''}`);
    lines.push('');
  }
  if (t.blocks.includes('guides')) {
    lines.push('Good to know:');
    for (const g of guidesFor(v)) lines.push(`- ${g.title}: ${g.href}`);
    lines.push('');
  }
  if (v.files.length) {
    lines.push('Files:');
    for (const f of v.files) lines.push(`- ${f.title || f.filename}: ${f.url}`);
    lines.push('');
  }
  const link = (c: Cta) => `${c.label}: ${c.href.replace(/^tel:/, '').replace(/^mailto:([^?]+).*/, '$1')}`;
  lines.push(link(primary));
  if (secondary) lines.push(link(secondary));
  lines.push('');
  for (const x of t.outro?.(v) ?? []) lines.push(x, '');
  lines.push(`${v.rep.name}${v.rep.title ? `, ${v.rep.title}` : ''}`, `${v.rep.email} · ${v.rep.phone?.trim() || MAIN_PHONE}`, `Brix Beverage · 1951 Monarch St #200, Alameda, CA 94501`);
  lines.push('', complianceFooterText(t.footer));
  return lines.join('\n');
}
