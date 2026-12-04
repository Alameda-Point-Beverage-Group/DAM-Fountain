import { useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Button, Card, CardActions, CardContent, CircularProgress, Stack, Typography } from '@mui/material';
import { Check, Download, ExternalLink, Mail } from 'lucide-react';
import { PageHeader } from '../components/PageHeader';
import { sales, type SalesSheetInfo, type SheetsResponse } from '../lib/sales';

// Sales → Sales sheets. The print-ready PDFs for Brix Beverage and Alameda Soda
// (public/sales/). Open or download one, or pick some and press Email to start
// a customer email with them attached. Moved here from Brix Order (2026-12-04).

const BRANDS: Array<{ key: SalesSheetInfo['brand']; label: string }> = [
  { key: 'brix', label: 'Brix Beverage' },
  { key: 'alameda', label: 'Alameda Soda' },
];

function size(b: number | null): string {
  if (!b) return '';
  return b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

export function SalesPage() {
  const [data, setData] = useState<SheetsResponse | null>(null);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState<string[]>([]);

  useEffect(() => {
    sales.sheets().then(setData).catch((e: Error) => setError(e.message));
  }, []);

  const toggle = (slug: string) => setPicked((p) => (p.includes(slug) ? p.filter((x) => x !== slug) : [...p, slug]));

  if (error) return <Typography color="error">Could not load the sales sheets: {error}</Typography>;
  if (!data) return <Stack direction="row" spacing={1} alignItems="center"><CircularProgress size={16} /><Typography>Loading the sales sheets…</Typography></Stack>;

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Sales sheets"
        subtitle={<>Print-ready sheets for Brix Beverage and Alameda Soda. Print at 100% on Letter paper. Priced sheets show BX-1 standard prices as of {data.as_of}; a contract account pays its own price.</>}
        actions={data.can_email ? (
          <>
            <Button component={RouterLink} to="/sales/email" variant="outlined" startIcon={<Mail size={16} />}>Customer emails</Button>
            <Button
              component={RouterLink}
              to={picked.length ? `/sales/email?template=services_overview&sheets=${picked.join(',')}` : '#'}
              variant="contained"
              disabled={!picked.length}
              startIcon={<Mail size={16} />}
            >
              Email {picked.length ? `${picked.length} sheet${picked.length > 1 ? 's' : ''}` : 'picked sheets'}
            </Button>
          </>
        ) : undefined}
      />

      {BRANDS.map((b) => {
        const list = data.sheets.filter((s) => s.brand === b.key);
        if (!list.length) return null;
        return (
          <Box key={b.key}>
            <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>{b.label}</Typography>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4, 1fr)' } }}>
              {list.map((s) => {
                const on = picked.includes(s.slug);
                return (
                  <Card key={s.slug} variant="outlined" sx={{ display: 'flex', flexDirection: 'column', borderColor: on ? 'primary.main' : 'divider', borderWidth: on ? 2 : 1 }}>
                    <Box component="a" href={s.url} target="_blank" rel="noreferrer" sx={{ display: 'block', bgcolor: 'action.hover', cursor: 'pointer' }}>
                      <Box component="img" src={s.thumb} alt={`${s.title}, first page`} loading="lazy" sx={{ width: '100%', aspectRatio: '8.5 / 11', objectFit: 'cover', objectPosition: 'top', display: 'block' }} />
                    </Box>
                    <CardContent sx={{ flex: 1 }}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{s.title}</Typography>
                      <Typography variant="body2" color="text.secondary">{s.description}</Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                        {s.pages} page{s.pages > 1 ? 's' : ''} · PDF · {size(s.bytes)}{s.priced ? ' · standard prices' : ''}
                      </Typography>
                    </CardContent>
                    <CardActions sx={{ flexWrap: 'wrap', gap: 0.5 }}>
                      <Button size="small" href={s.url} target="_blank" rel="noreferrer" startIcon={<ExternalLink size={14} />}>Open</Button>
                      <Button size="small" href={s.url} download={s.filename} startIcon={<Download size={14} />}>Download</Button>
                      {data.can_email && (
                        <Button size="small" variant={on ? 'contained' : 'text'} onClick={() => toggle(s.slug)} aria-pressed={on} startIcon={on ? <Check size={14} /> : <Mail size={14} />}>
                          {on ? 'Picked' : 'Pick to email'}
                        </Button>
                      )}
                    </CardActions>
                  </Card>
                );
              })}
            </Box>
          </Box>
        );
      })}
    </Stack>
  );
}
