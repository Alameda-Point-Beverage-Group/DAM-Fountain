#!/usr/bin/env node
// Checks every sales sheet listed in netlify/functions/_sales/sales-sheets.ts:
// the PDF and its thumbnail exist in public/sales-sheets/, and the byte count
// on the list is the file's real size (the email creator plans attachments
// from it). Run after replacing a PDF: `node scripts/check-sales-sheets.mjs`.
import { readFileSync, statSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'netlify/functions/_sales/sales-sheets.ts'), 'utf8');
const entries = [...src.matchAll(/slug:\s*'([^']+)'[\s\S]*?bytes:\s*(\d+)/g)].map((m) => ({ slug: m[1], bytes: Number(m[2]) }));
if (!entries.length) { console.error('No sheets found in sales-sheets.ts'); process.exit(1); }

let bad = 0;
for (const { slug, bytes } of entries) {
  const pdf = join(root, 'public/sales-sheets', `${slug}.pdf`);
  const thumb = join(root, 'public/sales-sheets/thumbs', `${slug}.jpg`);
  if (!existsSync(pdf)) { console.error(`✗ ${slug}: PDF missing`); bad++; continue; }
  if (!existsSync(thumb)) { console.error(`✗ ${slug}: thumbnail missing`); bad++; }
  const real = statSync(pdf).size;
  if (real !== bytes) { console.error(`✗ ${slug}: list says ${bytes} bytes, file is ${real}`); bad++; }
  else console.log(`✓ ${slug} (${real} bytes)`);
}
process.exit(bad ? 1 : 0);
