import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';

// Landing page for password-reset and invite links. supabase-js picks up a session from the
// link's #access_token; a link with ?token_hash=... is verified here instead.
export const SetPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    (async () => {
      const params = new URLSearchParams(window.location.search);
      const tokenHash = params.get('token_hash');
      if (tokenHash) {
        const { error: err } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: (params.get('type') as any) || 'recovery' });
        window.history.replaceState(null, '', '/set-password');
        if (err) return setError('This link has expired or was already used. Ask for a new one from the sign-in page.');
      }
      const { data } = await supabase.auth.getSession();
      if (!data.session) return setError('Open this page from the link in your password email. The link may have expired.');
      setReady(true);
    })();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return setError('Use at least 8 characters.');
    if (password !== confirm) return setError('The two passwords do not match.');
    setSaving(true);
    setError(null);
    const { error: err } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (err) return setError(err.message);
    await supabase.auth.signOut();
    setDone(true);
  };

  const input = 'w-full h-10 pl-10 pr-3 rounded-xl bg-zinc-900/90 border border-zinc-800 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500';

  return (
    <div className="min-h-screen bg-[#070a0e] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#0d121a] border border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-2xl">
        <h1 className="text-xl font-bold text-white tracking-tight text-center">Set your staff password</h1>
        <p className="text-xs text-zinc-400 font-mono mt-1 mb-5 text-center">ExploreTN Staff Console</p>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-start gap-2">
            <ShieldAlert className="size-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {done ? (
          <div className="space-y-4">
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-start gap-2">
              <CheckCircle2 className="size-4 shrink-0 mt-0.5" />
              <span>Password saved. Sign in with your email and the new password.</span>
            </div>
            <Button className="w-full h-11 text-xs font-bold" onClick={() => navigate('/login')}>Go to sign in</Button>
          </div>
        ) : ready ? (
          <form onSubmit={submit} className="space-y-4">
            <div className="relative">
              <Lock className="absolute left-3.5 top-2.5 size-4 text-zinc-500" />
              <input type="password" required autoComplete="new-password" placeholder="New password (8+ characters)" value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
            </div>
            <div className="relative">
              <Lock className="absolute left-3.5 top-2.5 size-4 text-zinc-500" />
              <input type="password" required autoComplete="new-password" placeholder="Repeat new password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={input} />
            </div>
            <Button type="submit" loading={saving} className="w-full h-11 text-xs font-bold">Save password</Button>
          </form>
        ) : (
          !error && <p className="text-xs text-zinc-400 text-center">Checking your link…</p>
        )}
      </div>
    </div>
  );
};
