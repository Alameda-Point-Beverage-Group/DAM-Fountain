import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import {
  Box, Button, Checkbox, Chip, CircularProgress, FormControlLabel, IconButton, InputAdornment, List, ListItemButton,
  Paper, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import { Check, Copy, Download, FileText, Image as ImageIcon, Mail, Paperclip, Search, Send, X } from 'lucide-react';
import { PageHeader } from '../components/PageHeader';
import {
  sales, type DamFile, type EmailCustomer, type EmailDraft, type EmailOptions, type EmailPreview, type TemplateInfo,
} from '../lib/sales';

// Sales → Customer emails. A rep picks a template, a customer (or types a
// prospect), and fills a few blanks; the server renders the email. Send it from
// here, send a test to yourself, or copy it into Outlook. The preview is the
// real email from the server, footer and all. Moved here from Brix Order's
// /admin/emails (2026-12-04); the server side is netlify/functions/sales-email.ts.

const REP_KEY = 'brix.customerEmail.rep';
const GROUPS: TemplateInfo['group'][] = ['Prospects', 'Products', 'New accounts', 'Customers'];
const DAM_BRANDS = [
  { key: '', label: 'All' },
  { key: 'brix', label: 'Brix' },
  { key: 'alameda', label: 'Alameda Soda' },
  { key: 'shared', label: 'Shared' },
];

function loadRep(): EmailDraft['rep'] {
  try {
    const r = JSON.parse(localStorage.getItem(REP_KEY) ?? 'null');
    if (r && typeof r === 'object') return { name: '', title: '', email: '', phone: '', ...r };
  } catch { /* private window */ }
  return { name: '', title: '', email: '', phone: '' };
}

const money = (n: number | null) => (n == null ? '—' : `$${n.toFixed(2)}`);
function size(b: number | null): string {
  if (!b) return '';
  return b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

function Pick({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Chip
      size="small"
      clickable
      onClick={onClick}
      aria-pressed={on}
      color={on ? 'primary' : 'default'}
      variant={on ? 'filled' : 'outlined'}
      icon={on ? <Check size={12} /> : undefined}
      label={children}
    />
  );
}

function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack spacing={1.5}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{title}</Typography>
          {right}
        </Stack>
        {children}
      </Stack>
    </Paper>
  );
}

const Hint = ({ children }: { children: ReactNode }) => (
  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{children}</Typography>
);

export function SalesEmailPage() {
  const [params, setParams] = useSearchParams();
  const customerId = params.get('customer');

  const [o, setO] = useState<EmailOptions | null>(null);
  const [loadError, setLoadError] = useState('');
  useEffect(() => {
    let live = true;
    sales.options(customerId).then((r) => live && setO(r)).catch((e: Error) => live && setLoadError(e.message));
    return () => { live = false; };
  }, [customerId]);

  const [template, setTemplate] = useState(params.get('template') ?? 'account_ready');
  const [mode, setMode] = useState<'customer' | 'prospect'>(customerId ? 'customer' : 'prospect');
  const [custQ, setCustQ] = useState('');
  const custQd = useDebounced(custQ, 250);
  const [custResults, setCustResults] = useState<EmailCustomer[] | null>(null);
  const [custBusy, setCustBusy] = useState(false);
  useEffect(() => {
    if (custQd.trim().length < 2) { setCustResults(null); return; }
    let live = true;
    setCustBusy(true);
    sales.customers(custQd).then((r) => live && setCustResults(r.customers)).catch(() => live && setCustResults([])).finally(() => live && setCustBusy(false));
    return () => { live = false; };
  }, [custQd]);

  const [to, setTo] = useState('');
  const [firstName, setFirstName] = useState('');
  const [business, setBusiness] = useState('');
  const [note, setNote] = useState('');
  const [rep, setRep] = useState(loadRep);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [services, setServices] = useState<string[]>(['bib', 'fountain', 'ice', 'co2', 'cans', 'service']);
  const [equipment, setEquipment] = useState<string[]>([]);
  const [productIds, setProductIds] = useState<string[]>([]);
  const [showPrices, setShowPrices] = useState(true);
  const [catFilter, setCatFilter] = useState('');
  const [files, setFiles] = useState<DamFile[]>([]);
  const [attach, setAttach] = useState(true);
  const [damQ, setDamQ] = useState('');
  const [damBrand, setDamBrand] = useState('');
  const [damOpen, setDamOpen] = useState(false);
  /** '' = the template's own banner; a banner key; 'none'; or a library image id. */
  const [banner, setBanner] = useState('');
  const damQd = useDebounced(damQ, 250);
  const [damFiles, setDamFiles] = useState<DamFile[] | null>(null);
  const [damBusy, setDamBusy] = useState(false);
  useEffect(() => {
    if (!damOpen) return;
    let live = true;
    setDamBusy(true);
    sales.files(damQd, damBrand, '').then((r) => live && setDamFiles(r.files)).catch(() => live && setDamFiles([])).finally(() => live && setDamBusy(false));
    return () => { live = false; };
  }, [damOpen, damQd, damBrand]);

  // Sheets picked on Sales → Sales sheets arrive as ?sheets=slug,slug.
  const sheetParam = params.get('sheets');
  const sheetsSeeded = useRef(false);
  useEffect(() => {
    if (sheetsSeeded.current || !o || !sheetParam) return;
    sheetsSeeded.current = true;
    const want = new Set(sheetParam.split(','));
    const picked = o.sales_sheets.filter((x) => want.has(x.slug));
    if (picked.length) setFiles((f) => [...f, ...picked.filter((p) => !f.some((x) => x.id === p.id))]);
  }, [o, sheetParam]);

  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [shown, setShown] = useState<EmailPreview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [sending, setSending] = useState(false);

  const t = o?.templates.find((x) => x.key === template) ?? null;
  const has = (k: string) => !!t?.fields.includes(k as never);

  // A customer was picked (or changed): fill what we know.
  const cust = o?.customer ?? null;
  useEffect(() => {
    if (!cust) return;
    setTo(cust.billing_email ?? '');
    setBusiness(cust.name);
    setFields((f) => ({ ...f, accountNumber: cust.account_number ?? '', deliveryDays: cust.deliveryDays ?? '', cutoff: cust.cutoff ?? '' }));
  }, [cust]);

  // A product template was picked: pre-pick its categories, up to six cards.
  useEffect(() => {
    if (!o || !t?.productCategories) return;
    const cats = t.productCategories;
    setProductIds(o.catalog.filter((c) => cats.includes(c.category ?? '')).slice(0, 6).map((c) => c.id));
    setCatFilter(cats[0] ?? '');
  }, [o, t]);

  useEffect(() => {
    try { localStorage.setItem(REP_KEY, JSON.stringify(rep)); } catch { /* private window */ }
  }, [rep]);

  const draft: EmailDraft = useMemo(
    () => ({
      template,
      customer_id: mode === 'customer' ? customerId : null,
      to: to.trim(),
      first_name: firstName.trim(),
      business_name: business.trim(),
      note,
      rep,
      product_ids: has('products') ? productIds : [],
      show_prices: showPrices,
      file_ids: files.map((f) => f.id),
      attach_files: attach,
      services: has('services') ? services : [],
      equipment: has('equipment') ? equipment : [],
      fields,
      banner: banner || undefined,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [template, mode, customerId, to, firstName, business, note, rep, productIds, showPrices, files, attach, services, equipment, fields, banner, t],
  );

  // Live preview, debounced, from the server's own renderer.
  const debounced = useDebounced(draft, 450);
  useEffect(() => {
    if (!o) return;
    let live = true;
    setPreviewing(true);
    sales.preview(debounced).then((p) => live && setShown(p)).catch(() => undefined).finally(() => live && setPreviewing(false));
    return () => { live = false; };
  }, [debounced, o]);

  function pickCustomer(c: EmailCustomer | null) {
    const next = new URLSearchParams(params);
    if (c) next.set('customer', c.id);
    else next.delete('customer');
    setParams(next, { replace: true });
    setCustQ('');
    if (!c) { setTo(''); setBusiness(''); }
  }

  const toggle = (list: string[], set: (v: string[]) => void, k: string) =>
    set(list.includes(k) ? list.filter((x) => x !== k) : [...list, k]);

  async function copyHtml() {
    if (!shown) return;
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([shown.html], { type: 'text/html' }),
          'text/plain': new Blob([shown.text], { type: 'text/plain' }),
        }),
      ]);
      setMsg({ ok: true, text: 'Copied. Paste it into a new Outlook email; the subject is above the preview.' });
    } catch {
      await navigator.clipboard.writeText(shown.html);
      setMsg({ ok: true, text: 'Copied the HTML source (this browser would not copy formatted email).' });
    }
  }

  function download() {
    if (!shown) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([shown.html], { type: 'text/html' }));
    a.download = `${template}-${(business || 'email').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.html`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function doSend(test: boolean) {
    setMsg(null);
    if (!test && !window.confirm(`Send "${shown?.subject ?? 'this email'}" to ${to || 'the customer'} now?`)) return;
    setSending(true);
    try {
      const r = await sales.send(draft, test);
      setMsg({ ok: true, text: `${test ? 'Test sent' : 'Sent'} to ${r.sent_to}${r.attached ? ` with ${r.attached} attachment${r.attached > 1 ? 's' : ''}` : ''}.` });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      setSending(false);
    }
  }

  const categories = useMemo(() => Array.from(new Set((o?.catalog ?? []).map((c) => c.category ?? 'Other'))), [o]);
  const catalogShown = (o?.catalog ?? []).filter((c) => !catFilter || (c.category ?? 'Other') === catFilter);
  const attachBytes = files.filter((f) => f.attachable).reduce((s, f) => s + (f.bytes ?? 0), 0);

  if (loadError) return <Typography color="error">Could not load: {loadError}</Typography>;
  if (!o) return <Stack direction="row" spacing={1} alignItems="center"><CircularProgress size={16} /><Typography>Loading templates and prices…</Typography></Stack>;

  const setField = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setFields({ ...fields, [k]: e.target.value });
  const scroll = { maxHeight: 256, overflow: 'auto', border: 1, borderColor: 'divider', borderRadius: 1 } as const;

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Customer emails"
        subtitle="Pick a template and who it's to. The preview is the real email."
        actions={<Button component={RouterLink} to="/sales" variant="outlined">Sales sheets</Button>}
      />
      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0,460px) minmax(0,1fr)' } }}>
        {/* ------------------------------ Composer ------------------------------ */}
        <Stack spacing={2}>
          <Section title="1. Template">
            {GROUPS.map((g) => (
              <Box key={g}>
                <Typography variant="overline" color="text.secondary" sx={{ lineHeight: 1.6 }}>{g}</Typography>
                <Stack direction="row" flexWrap="wrap" useFlexGap gap={0.75}>
                  {o.templates.filter((x) => x.group === g).map((x) => (
                    <Pick key={x.key} on={template === x.key} onClick={() => { setTemplate(x.key); setBanner(''); }}>{x.label}</Pick>
                  ))}
                </Stack>
              </Box>
            ))}
            {t && <Hint>{t.description}{t.commercial && ' Sales email: it carries the unsubscribe notice.'}</Hint>}
          </Section>

          <Section
            title="2. Who it's to"
            right={
              <ToggleButtonGroup size="small" exclusive value={mode} onChange={(_, v) => { if (!v) return; setMode(v); if (v === 'prospect') pickCustomer(null); }}>
                <ToggleButton value="customer">Customer</ToggleButton>
                <ToggleButton value="prospect">Prospect</ToggleButton>
              </ToggleButtonGroup>
            }
          >
            {mode === 'customer' && (cust ? (
              <Paper variant="outlined" sx={{ px: 1.5, py: 1, display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', bgcolor: 'action.hover' }}>
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{cust.name}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {cust.account_number ? `Account ${cust.account_number} · ` : ''}
                    {o.price_kind === 'your' ? 'their own prices' : 'no QuickBooks id, standard prices'}
                    {cust.deliveryDays ? ` · ${cust.deliveryDays}` : ''}
                  </Typography>
                </Box>
                <IconButton size="small" onClick={() => pickCustomer(null)} aria-label="Clear customer"><X size={14} /></IconButton>
              </Paper>
            ) : (
              <Box>
                <TextField
                  size="small" fullWidth placeholder="Search customers by name or account #" value={custQ}
                  onChange={(e) => setCustQ(e.target.value)}
                  InputProps={{ startAdornment: <InputAdornment position="start"><Search size={14} /></InputAdornment> }}
                />
                {custQ.trim().length >= 2 && (
                  <Paper variant="outlined" sx={{ mt: 0.5, ...scroll }}>
                    {custBusy && <Box sx={{ px: 1.5, py: 1 }}><Hint>Searching…</Hint></Box>}
                    <List dense disablePadding>
                      {(custResults ?? []).map((c) => (
                        <ListItemButton key={c.id} onClick={() => pickCustomer(c)}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>{c.name}</Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>{c.account_number ?? ''}</Typography>
                        </ListItemButton>
                      ))}
                    </List>
                    {!custBusy && custResults?.length === 0 && <Box sx={{ px: 1.5, py: 1 }}><Hint>No customer matches. Use Prospect for someone new.</Hint></Box>}
                  </Paper>
                )}
              </Box>
            ))}
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <TextField size="small" label="First name" value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="Jordan" />
              <TextField size="small" label="Business" value={business} onChange={(e) => setBusiness(e.target.value)} placeholder="Gold Star Foods" />
            </Box>
            <TextField size="small" type="email" label="Email to" value={to} onChange={(e) => setTo(e.target.value)} placeholder="name@business.com" helperText="A test goes to you instead, with no office copy." />
            <TextField size="small" label="Your note (optional)" multiline minRows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Great talking with you today about the new location." helperText="A line or two in your own words, under the greeting." />
          </Section>

          {t && t.fields.some((k) => !['products', 'services'].includes(k)) && (
            <Section title="3. Details">
              <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
                {has('accountNumber') && <TextField size="small" label="Account #" value={fields.accountNumber ?? ''} onChange={setField('accountNumber')} />}
                {has('deliveryDays') && <TextField size="small" label="Delivery day(s)" value={fields.deliveryDays ?? ''} onChange={setField('deliveryDays')} placeholder="Tuesdays" />}
                {has('cutoff') && <TextField size="small" label="Order cutoff" value={fields.cutoff ?? ''} onChange={setField('cutoff')} placeholder="4:00 PM" />}
                {has('dueDate') && <TextField size="small" type="date" label="Please send by" InputLabelProps={{ shrink: true }} value={fields.dueDate ?? ''} onChange={setField('dueDate')} />}
                {has('installDate') && <TextField size="small" type="date" label="Install date" InputLabelProps={{ shrink: true }} value={fields.installDate ?? ''} onChange={setField('installDate')} />}
                {has('quoteNumber') && <TextField size="small" label="Quote #" value={fields.quoteNumber ?? ''} onChange={setField('quoteNumber')} placeholder="Q-EQ-10234" />}
              </Box>
              {has('equipment') && (
                <Box>
                  <Typography variant="caption" sx={{ fontWeight: 700 }}>Equipment</Typography>
                  <Stack direction="row" flexWrap="wrap" useFlexGap gap={0.75} sx={{ mt: 0.5 }}>
                    {o.equipment_topics.map((e) => <Pick key={e} on={equipment.includes(e)} onClick={() => toggle(equipment, setEquipment, e)}>{e}</Pick>)}
                  </Stack>
                </Box>
              )}
            </Section>
          )}

          <Section title="Banner picture">
            {(() => {
              const current = banner || t?.banner || 'none';
              const pics = files.filter((f) => /^image\/(png|jpe?g|gif|webp)$/i.test(f.content_type ?? ''));
              const tile = (key: string, label: string, url: string | null) => (
                <Box
                  key={key} component="button" type="button" onClick={() => setBanner(key)} title={label}
                  sx={{
                    width: 80, height: 56, p: 0, overflow: 'hidden', borderRadius: 1, cursor: 'pointer', bgcolor: 'background.paper',
                    border: 2, borderColor: current === key ? 'primary.main' : 'divider', transition: 'border-color 150ms',
                    '&:hover': { borderColor: 'primary.main' },
                  }}
                >
                  {url ? <Box component="img" src={url} alt={label} sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : <Typography variant="caption" color="text.secondary">None</Typography>}
                </Box>
              );
              return (
                <>
                  <Stack direction="row" flexWrap="wrap" useFlexGap gap={0.75}>
                    {tile('none', 'No picture', null)}
                    {o.banners.map((b) => tile(b.key, b.label, b.url))}
                    {pics.map((f) => tile(f.id, f.title || f.filename, f.url))}
                  </Stack>
                  <Hint>Pictures from brixbev.com. Any picture you add from the library below can be the banner too.</Hint>
                </>
              );
            })()}
          </Section>

          {has('services') && (
            <Section title="Services to show">
              <Stack direction="row" flexWrap="wrap" useFlexGap gap={0.75}>
                {o.services.map((s) => <Pick key={s.key} on={services.includes(s.key)} onClick={() => toggle(services, setServices, s.key)}>{s.title}</Pick>)}
              </Stack>
            </Section>
          )}

          {has('products') && (
            <Section
              title={`Products (${productIds.length})`}
              right={<FormControlLabel control={<Checkbox size="small" checked={showPrices} onChange={(e) => setShowPrices(e.target.checked)} />} label={<Typography variant="caption">Show {o.price_kind === 'your' ? 'their' : 'standard'} prices</Typography>} />}
            >
              <Stack direction="row" flexWrap="wrap" useFlexGap gap={0.75}>
                <Pick on={!catFilter} onClick={() => setCatFilter('')}>All</Pick>
                {categories.map((c) => <Pick key={c} on={catFilter === c} onClick={() => setCatFilter(c)}>{c}</Pick>)}
              </Stack>
              <List dense disablePadding sx={scroll}>
                {catalogShown.map((c) => (
                  <ListItemButton key={c.id} onClick={() => toggle(productIds, setProductIds, c.id)} sx={{ gap: 1.5 }}>
                    <Checkbox size="small" edge="start" checked={productIds.includes(c.id)} tabIndex={-1} disableRipple />
                    {c.image_thumb_url
                      ? <Box component="img" src={c.image_thumb_url} alt="" sx={{ width: 32, height: 32, objectFit: 'contain' }} />
                      : <Box sx={{ width: 32, height: 32, borderRadius: 0.5, bgcolor: 'action.hover' }} />}
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography variant="body2" noWrap>{c.display_name || c.name}</Typography>
                      <Typography variant="caption" color="text.secondary">{[c.pack_size, c.sku].filter(Boolean).join(' · ')}</Typography>
                    </Box>
                    <Typography variant="caption" sx={{ fontVariantNumeric: 'tabular-nums' }}>{money(c.price)}</Typography>
                  </ListItemButton>
                ))}
              </List>
              <Hint>
                Prices come from the same pricing the order portal uses
                {o.price_kind === 'your' ? ': this customer’s contract, price book or BX-1.' : ': BX-1 standard, since there is no QuickBooks customer yet.'}
              </Hint>
            </Section>
          )}

          {o.sales_sheets.length > 0 && (
            <Section title="Sales sheets" right={<Button size="small" component={RouterLink} to="/sales">See them all</Button>}>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 0.25 }}>
                {o.sales_sheets.map((sh) => {
                  const on = files.some((x) => x.id === sh.id);
                  return (
                    <FormControlLabel
                      key={sh.id}
                      sx={{ mr: 0 }}
                      control={<Checkbox size="small" checked={on} onChange={() => setFiles(on ? files.filter((x) => x.id !== sh.id) : [...files, sh])} />}
                      label={<Typography variant="body2" noWrap>{sh.title} <Typography component="span" variant="caption" color="text.secondary">{size(sh.bytes)}</Typography></Typography>}
                    />
                  );
                })}
              </Box>
              <Hint>Print-ready PDFs. The priced sheets show BX-1 standard prices as of {o.sales_sheets_as_of}; a contract account pays its own price.</Hint>
            </Section>
          )}

          <Section
            title={`Files (${files.length})`}
            right={<Button size="small" variant="outlined" startIcon={<Paperclip size={14} />} onClick={() => setDamOpen((v) => !v)}>{damOpen ? 'Done' : 'Add files'}</Button>}
          >
            {files.length > 0 && (
              <Stack spacing={0.5}>
                {files.map((f) => (
                  <Stack key={f.id} direction="row" alignItems="center" spacing={1}>
                    <FileText size={14} />
                    <Typography variant="body2" noWrap sx={{ flex: 1 }}>{f.title || f.filename}</Typography>
                    <Typography variant="caption" color="text.secondary">{size(f.bytes)}{!f.attachable && ' · link only'}</Typography>
                    <IconButton size="small" aria-label="Remove file" onClick={() => { setFiles(files.filter((x) => x.id !== f.id)); if (banner === f.id) setBanner(''); }}><X size={13} /></IconButton>
                  </Stack>
                ))}
              </Stack>
            )}
            {files.length > 0 && (
              <FormControlLabel
                control={<Checkbox size="small" checked={attach} onChange={(e) => setAttach(e.target.checked)} />}
                label={<Typography variant="caption">Also attach small files (up to {size(o.limits.attach_each)} each, {size(o.limits.attach_total)} total{attachBytes ? `; ${size(attachBytes)} picked` : ''}). Every file gets a download link either way.</Typography>}
              />
            )}
            {damOpen && (
              <Stack spacing={1}>
                <Stack direction="row" flexWrap="wrap" useFlexGap gap={0.75}>
                  {DAM_BRANDS.map((b) => <Pick key={b.key} on={damBrand === b.key} onClick={() => setDamBrand(b.key)}>{b.label}</Pick>)}
                </Stack>
                <TextField size="small" placeholder="Search spec sheets, logos, photos…" value={damQ} onChange={(e) => setDamQ(e.target.value)} />
                <List dense disablePadding sx={scroll}>
                  {damBusy && <Box sx={{ px: 1.5, py: 1 }}><Hint>Searching…</Hint></Box>}
                  {(damFiles ?? []).map((f) => {
                    const on = files.some((x) => x.id === f.id);
                    const img = (f.content_type ?? '').startsWith('image/');
                    return (
                      <ListItemButton key={f.id} selected={on} onClick={() => setFiles(on ? files.filter((x) => x.id !== f.id) : [...files, f])} sx={{ gap: 1.5 }}>
                        {img ? <Box component="img" src={f.url} alt="" loading="lazy" sx={{ width: 32, height: 32, objectFit: 'contain' }} /> : <ImageIcon size={16} />}
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Typography variant="body2" noWrap>{f.title || f.filename}</Typography>
                          <Typography variant="caption" color="text.secondary">{[f.brand, f.type, size(f.bytes)].filter(Boolean).join(' · ')}</Typography>
                        </Box>
                        {on && <Check size={14} />}
                      </ListItemButton>
                    );
                  })}
                  {!damBusy && damFiles?.length === 0 && <Box sx={{ px: 1.5, py: 1 }}><Hint>Nothing matches.</Hint></Box>}
                </List>
              </Stack>
            )}
          </Section>

          <Section title="Signed by">
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <TextField size="small" label="Name" value={rep.name} onChange={(e) => setRep({ ...rep, name: e.target.value })} placeholder="Your name" />
              <TextField size="small" label="Title" value={rep.title} onChange={(e) => setRep({ ...rep, title: e.target.value })} placeholder="Account Manager" />
              <TextField size="small" label="Email" value={rep.email} onChange={(e) => setRep({ ...rep, email: e.target.value })} placeholder="you@brixbev.com" helperText="Replies come here. Brix or Alameda Soda address only." />
              <TextField size="small" label="Phone" value={rep.phone} onChange={(e) => setRep({ ...rep, phone: e.target.value })} placeholder="510-564-2700" />
            </Box>
            <Hint>Remembered on this computer.</Hint>
          </Section>
        </Stack>

        {/* ------------------------------ Preview ------------------------------ */}
        <Stack spacing={1.5} sx={{ position: { lg: 'sticky' }, top: { lg: 16 }, alignSelf: 'start' }}>
          <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
            <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1} sx={{ px: 2, py: 1.5, borderBottom: 1, borderColor: 'divider' }}>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="caption" color="text.secondary">Subject</Typography>
                <Typography variant="body2" noWrap sx={{ fontWeight: 700 }}>{shown?.subject ?? '…'}</Typography>
              </Box>
              {previewing && <CircularProgress size={14} />}
            </Stack>
            <Box component="iframe" title="Email preview" srcDoc={shown?.html ?? ''} sandbox="allow-popups" sx={{ display: 'block', width: '100%', height: '72vh', border: 0, bgcolor: '#fff' }} />
          </Paper>
          <Stack direction="row" flexWrap="wrap" useFlexGap gap={1}>
            <Button variant="contained" onClick={() => doSend(false)} disabled={!shown || sending || !to} startIcon={sending ? <CircularProgress size={14} color="inherit" /> : <Send size={14} />}>
              Send to {to || 'customer'}
            </Button>
            <Button variant="outlined" onClick={() => doSend(true)} disabled={!shown || sending} startIcon={<Mail size={14} />}>Send me a test</Button>
            <Button variant="outlined" onClick={copyHtml} disabled={!shown} startIcon={<Copy size={14} />}>Copy for Outlook</Button>
            <Button onClick={download} disabled={!shown} startIcon={<Download size={14} />}>.html</Button>
          </Stack>
          {shown && shown.attached.length > 0 && <Hint>Attached when sent: {shown.attached.join(', ')}. Copying to Outlook carries the links, not the attachments.</Hint>}
          {msg && <Typography variant="body2" color={msg.ok ? 'success.main' : 'error'}>{msg.text}</Typography>}
          <Hint>Sends go from orders@alamedapointbg.com with replies to you, are logged on the customer's activity, and copy the office per Scheduled Reports.</Hint>
        </Stack>
      </Box>
    </Stack>
  );
}
