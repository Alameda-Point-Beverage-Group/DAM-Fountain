/**
 * The sales sheets: print-ready Letter PDFs served from public/sales-sheets/.
 *
 * One list for Sales → Sales sheets and Sales → Customer emails (they attach
 * like Fountain DAM files, with ids `sheet:<slug>`). Moved here from brix-order
 * on 2026-12-04: sales tools go hand in hand with the brand library.
 * scripts/check-sales-sheets.mjs checks each file exists and its byte count
 * is current — run it after replacing a PDF.
 *
 * Prices on the price sheets are the BX-1 standard prices; a sheet says so on
 * its face. Rebuild a sheet when prices change (source: project files
 * sales-sheets/src, `python3 build2.py && node render2.js`).
 */

export interface SalesSheet {
  slug: string;
  brand: 'brix' | 'alameda';
  title: string;
  description: string;
  pages: number;
  bytes: number;
  /** Shows standard prices, so the date matters. */
  priced: boolean;
}

export const SALES_SHEETS_AS_OF = '2026-12-04';

export const SALES_SHEETS: SalesSheet[] = [
  {
    slug: 'brix-gas-rentals-service-rates',
    brand: 'brix',
    title: 'Gas, rentals and service rates',
    description: 'CO₂ and gas fills, cylinder rentals, delivery fees, equipment rentals, service calls and installs on one page.',
    pages: 1,
    bytes: 688080,
    priced: true,
  },
  {
    slug: 'brix-standard-price-sheet',
    brand: 'brix',
    title: 'Standard price sheet',
    description: 'Bag-in-box syrup, cans, mixers and gas at BX-1 standard prices, with each flavor crest.',
    pages: 1,
    bytes: 984588,
    priced: true,
  },
  {
    slug: 'brix-line-card',
    brand: 'brix',
    title: 'Line card',
    description: 'Everything we carry with item numbers and no prices. Safe to leave with anyone.',
    pages: 1,
    bytes: 978215,
    priced: false,
  },
  {
    slug: 'brix-services-overview',
    brand: 'brix',
    title: 'Services overview',
    description: 'Fountain, ice, CO₂, service and foodservice programs, with the customers we serve.',
    pages: 2,
    bytes: 1527901,
    priced: false,
  },
  {
    slug: 'alameda-soda-fountain',
    brand: 'alameda',
    title: 'Alameda Soda on tap',
    description: 'All ten fountain flavors by crest, bag-in-box prices and the Alameda Soda dispenser.',
    pages: 1,
    bytes: 886591,
    priced: true,
  },
  {
    slug: 'alameda-soda-cans',
    brand: 'alameda',
    title: 'Alameda Soda cans',
    description: 'The seven 12 oz cans, natural flavors and colors with pure cane sugar, the Hangar 25 story and the $32 case price.',
    pages: 1,
    bytes: 1612128,
    priced: true,
  },
  {
    slug: 'alameda-soda-for-business',
    brand: 'alameda',
    title: 'Alameda Soda for business',
    description: 'Flyer for bars and restaurants: the lineup, why carry it and every flavor.',
    pages: 1,
    bytes: 2430376,
    priced: false,
  },
];

export const SHEET_ID_PREFIX = 'sheet:';

export function sheetFilename(s: SalesSheet): string {
  return `${s.slug}.pdf`;
}

export function sheetPath(s: SalesSheet): string {
  return `/sales-sheets/${sheetFilename(s)}`;
}

export function sheetThumbPath(s: SalesSheet): string {
  return `/sales-sheets/thumbs/${s.slug}.jpg`;
}

/** `sheet:<slug>` → the sheet, or null for anything else. */
export function sheetById(id: string): SalesSheet | null {
  if (!id.startsWith(SHEET_ID_PREFIX)) return null;
  const slug = id.slice(SHEET_ID_PREFIX.length);
  return SALES_SHEETS.find((s) => s.slug === slug) ?? null;
}
