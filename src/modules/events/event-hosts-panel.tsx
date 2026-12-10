import React, { useEffect, useState } from 'react';
import { Plus, UserX, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { staffList, staffUpdate } from '@/lib/staff-api';

type Host = { id: string; email: string; name: string; created_at: string; last_sign_in_at: string | null };

const field = 'w-full h-9 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500';
const day = (s: string | null) => (s ? new Date(s).toLocaleDateString() : 'Never');

// Logins for the separate Events host portal. Only ExploreTN staff with manage_users create them.
export const EventHostsPanel: React.FC = () => {
  const [hosts, setHosts] = useState<Host[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    staffList<Host[]>('event-hosts').then(setHosts).catch((e) => setError(e.message));
  }, []);

  const revoke = async (h: Host) => {
    if (!window.confirm(`Remove host access for ${h.email}? They are signed out of the host portal and can no longer save events, straight away.`)) return;
    try {
      await staffUpdate('event-hosts', { action: 'revoke', id: h.id });
      setHosts((list) => (list ?? []).filter((x) => x.id !== h.id));
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <section className="space-y-3 rounded-2xl border border-zinc-800 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-white">Event host logins</h2>
          <p className="text-[11px] text-zinc-400 font-mono mt-0.5">Organisers sign in to the Events host portal with these. Hosts can't sign themselves up.</p>
        </div>
        <Button size="sm" onClick={() => setAdding(true)} disabled={!hosts}>
          <Plus className="size-4" /> New host login
        </Button>
      </div>
      {error && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">{error}</div>}
      {!hosts ? (
        !error && <p className="text-xs text-zinc-500">Loading…</p>
      ) : hosts.length === 0 ? (
        <p className="text-xs text-zinc-500">No event hosts yet.</p>
      ) : (
        <ul className="divide-y divide-zinc-800">
          {hosts.map((h) => (
            <li key={h.id} className="flex flex-wrap items-center gap-3 py-2.5">
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-white truncate">{h.name || h.email}</p>
                <p className="text-[10px] font-mono text-zinc-500 truncate">{h.email} · last sign-in {day(h.last_sign_in_at)}</p>
              </div>
              <button onClick={() => revoke(h)} title="Remove host access" className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer">
                <UserX className="size-3.5" /> Remove access
              </button>
            </li>
          ))}
        </ul>
      )}
      {adding && <NewHostModal onClose={() => setAdding(false)} onCreated={(h) => setHosts((list) => [h, ...(list ?? [])])} />}
    </section>
  );
};

const NewHostModal: React.FC<{ onClose: () => void; onCreated: (h: Host) => void }> = ({ onClose, onCreated }) => {
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      onCreated(await staffUpdate<Host>('event-hosts', form));
      onClose();
    } catch (err: any) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="w-full max-w-sm space-y-3 rounded-2xl border border-zinc-800 bg-zinc-950 p-5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">New event host login</h3>
          <button type="button" onClick={onClose} className="p-1 rounded-lg text-zinc-400 hover:text-white cursor-pointer" aria-label="Close"><X className="size-4" /></button>
        </div>
        {(['name', 'email', 'password'] as const).map((k) => (
          <label key={k} className="block space-y-1">
            <span className="text-[10px] font-mono uppercase text-zinc-400">{k === 'password' ? 'Temporary password (8+ characters)' : k === 'name' ? 'Host / organiser name' : 'Email'}</span>
            <input
              className={field}
              type={k === 'email' ? 'email' : 'text'}
              autoComplete="off"
              required
              minLength={k === 'password' ? 8 : undefined}
              value={form[k]}
              onChange={(e) => setForm({ ...form, [k]: e.target.value })}
            />
          </label>
        ))}
        <p className="text-[10px] text-zinc-500">Share the email and temporary password with the host privately. They sign in at the Events host portal.</p>
        {error && <p className="text-xs text-rose-400">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" size="sm" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" disabled={saving}>{saving ? 'Creating…' : 'Create login'}</Button>
        </div>
      </form>
    </div>
  );
};
