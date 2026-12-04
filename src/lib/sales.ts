import { call } from './api';

/** Sales: the sales sheets and the customer email creator (netlify/functions/sales-email.ts).
 *  Moved here from Brix Order (2026-12-04). */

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

export interface TemplateInfo {
  key: string;
  label: string;
  group: 'Prospects' | 'Products' | 'New accounts' | 'Customers';
  description: string;
  fields: FieldKey[];
  productCategories: string[] | null;
  commercial: boolean;
  banner: string | null;
}

export interface BannerInfo {
  key: string;
  label: string;
  image: string;
  url: string;
}

export interface ServiceInfo {
  key: string;
  title: string;
  line: string;
}

export interface CatalogItem {
  id: string;
  name: string;
  display_name: string | null;
  sku: string | null;
  category: string | null;
  unit: string | null;
  pack_size: string | null;
  image_thumb_url: string | null;
  image_url: string | null;
  price: number | null;
}

export interface EmailCustomer {
  id: string;
  name: string;
  account_number: string | null;
  billing_email: string | null;
  has_qbo?: boolean;
  deliveryDays?: string;
  cutoff?: string;
}

export interface EmailOptions {
  ok: true;
  templates: TemplateInfo[];
  services: ServiceInfo[];
  banners: BannerInfo[];
  equipment_topics: string[];
  catalog: CatalogItem[];
  price_kind: 'your' | 'standard';
  customer: EmailCustomer | null;
  sales_sheets: SalesSheetInfo[];
  sales_sheets_as_of: string;
  limits: { attach_each: number; attach_total: number };
}

/** A print-ready sales sheet (public/sales-tools). Attaches like a DAM file, id `sheet:<slug>`. */
export interface SalesSheetInfo extends DamFile {
  slug: string;
  brand: 'brix' | 'alameda';
  title: string;
  description: string;
  pages: number;
  priced: boolean;
  thumb: string;
}

export interface DamFile {
  id: string;
  filename: string;
  title: string | null;
  type: string | null;
  brand: string | null;
  bytes: number | null;
  content_type: string | null;
  url: string;
  attachable: boolean;
}

export interface EmailDraft {
  template: string;
  customer_id: string | null;
  to: string;
  first_name: string;
  business_name: string;
  note: string;
  rep: { name: string; title: string; email: string; phone: string };
  product_ids: string[];
  show_prices: boolean;
  file_ids: string[];
  attach_files: boolean;
  services: string[];
  equipment: string[];
  fields: Record<string, string>;
  banner?: string;
}

export interface EmailPreview {
  ok: true;
  subject: string;
  html: string;
  text: string;
  attached: string[];
}


export interface SheetsResponse { ok: true; sheets: SalesSheetInfo[]; as_of: string; can_email: boolean }

const FN = '/sales-email';

export const sales = {
  sheets: () => call<SheetsResponse>(`${FN}?action=sheets`),
  options: (customerId: string | null) =>
    call<EmailOptions>(`${FN}?action=options${customerId ? `&customer_id=${customerId}` : ''}`),
  customers: (q: string) =>
    call<{ ok: true; customers: EmailCustomer[] }>(`${FN}?action=customers&q=${encodeURIComponent(q)}`),
  files: (q: string, brand: string, type: string) =>
    call<{ ok: true; files: DamFile[] }>(
      `${FN}?action=files&q=${encodeURIComponent(q)}&brand=${encodeURIComponent(brand)}&type=${encodeURIComponent(type)}`,
    ),
  preview: (d: EmailDraft) => call<EmailPreview>(FN, { method: 'POST', body: JSON.stringify({ action: 'preview', ...d }) }),
  send: (d: EmailDraft, test: boolean) =>
    call<{ ok: true; sent_to: string; attached: number }>(FN, {
      method: 'POST',
      body: JSON.stringify({ action: test ? 'test' : 'send', ...d }),
    }),
};
