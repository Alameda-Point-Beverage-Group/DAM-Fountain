import { useEffect, useState, type ReactNode } from 'react';
import { Box, Button, CircularProgress, Paper, Stack, TextField, Typography } from '@mui/material';
import { ensureValidSession, login } from '../lib/auth';
import { appUrl, gatewayUrlForHere, onGateway } from '../lib/paths';

export function AuthGate({ children }: { children: ReactNode }) {
  const [authed, setAuthed] = useState<boolean | null>(null); // null = still checking
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Validate (and refresh) any stored session on load so an expired token
  // falls back to the sign-in form instead of wedging the app in a token error.
  useEffect(() => { ensureValidSession().then((s) => setAuthed(!!s)); }, []);

  if (authed === null) return <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>;
  if (authed) return <>{children}</>;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try { await login(email.trim(), password); setAuthed(true); }
    catch (err) { setError(err instanceof Error ? err.message : String(err)); }
    finally { setBusy(false); }
  }

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: 2 }}>
      <Paper variant="outlined" sx={{ p: 4, width: '100%', maxWidth: 400, borderRadius: 1 }}>
        <Stack spacing={1.25} sx={{ mb: 2 }} alignItems="center" textAlign="center">
          <Box component="img" src={appUrl('fountain-icon.png')} alt="Fountain DAM" sx={{ width: 64, height: 64, borderRadius: 1 }} />
          <Typography variant="h6">Fountain DAM</Typography>
          <Typography variant="body2" color="text.secondary">
            Sign in with your Alameda Point BG account to manage the brand library.
          </Typography>
        </Stack>
        {onGateway() ? (
          // Through the gateway the hub's sign-in is the only one: a second
          // sign-in here would replace the hub's session with one that never
          // passed the staff sign-in code. Send them to the hub, and back.
          <Stack spacing={1.5}>
            <Typography variant="body2" color="text.secondary" textAlign="center">
              You're not signed in to the hub. Sign in there and Fountain DAM opens with the same login.
            </Typography>
            <Button variant="contained" href="/">Sign in on the hub</Button>
            <Button variant="outlined" href={`/?sso=microsoft&next=${encodeURIComponent(location.pathname + location.search)}`}>Sign in with Microsoft</Button>
          </Stack>
        ) : (
        <>
        <Button variant="contained" fullWidth href={gatewayUrlForHere()} sx={{ mb: 1 }}>Open with my hub sign-in</Button>
        <Typography variant="caption" color="text.secondary" component="p" textAlign="center" sx={{ mb: 1.5 }}>
          Or sign in on this page:
        </Typography>
        <form onSubmit={submit}>
          <Stack spacing={1.5}>
            <TextField size="small" label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
            <TextField size="small" label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            {error && <Typography variant="body2" color="error">{error}</Typography>}
            <Button type="submit" variant="outlined" disabled={busy} startIcon={busy ? <CircularProgress size={16} /> : undefined}>
              Sign in
            </Button>
          </Stack>
        </form>
        </>
        )}
      </Paper>
    </Box>
  );
}
