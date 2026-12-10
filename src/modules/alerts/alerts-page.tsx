import React, { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { DataTable, Column } from '@/components/tables/data-table';
import { Button } from '@/components/ui/button';
import { staffList, staffUpdate } from '@/lib/staff-api';

// Rows of safety_alerts. The public site's safety engine shows every active one.
type Alert = {
  id?: string;
  title: string;
  district: string;
  description: string | null;
  alert_type: string;
  severity: string;
  latitude: number | string | null;
  longitude: number | string | null;
  active: boolean;
  expires_at: string | null;
  created_at?: string;
};

// Match the CHECK constraints on safety_alerts.
const TYPES = ['road', 'landslide', 'flood', 'weather', 'fire', 'other'];
const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const SEVERITY_STYLE: Record<string, string> = {
  LOW: 'bg-zinc-800 text-zinc-300 border-zinc-700',
  MEDIUM: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
  HIGH: 'bg-orange-500/10 text-orange-300 border-orange-500/30',
  CRITICAL: 'bg-rose-500/10 text-rose-300 border-rose-500/30',
};
const EMPTY: Alert = { title: '', district: '', description: '', alert_type: 'road', severity: 'MEDIUM', latitude: '', longitude: '', active: true, expires_at: null };

export const AlertsPage: React.FC = () => {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Alert | null>(null);

  useEffect(() => {
    staffList<Alert[]>('alerts')
      .then(setAlerts)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const save = async (a: Alert) => {
    const saved = await staffUpdate<Alert>('alerts', { ...a });
    setAlerts((prev) => (a.id ? prev.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...prev]));
  };

  const remove = async (a: Alert) => {
    if (!window.confirm(`Delete the alert "${a.title}"? To hide it for now, untick Active instead.`)) return;
    try {
      await staffUpdate('alerts', { action: 'delete', id: a.id });
      setAlerts((prev) => prev.filter((x) => x.id !== a.id));
    } catch (e: any) {
      setError(e.message);
    }
  };

  const columns: Column<Alert>[] = [
    {
      key: 'title',
      header: 'Alert',
      render: (a) => (
        <div>
          <p className="font-bold text-white">{a.title}</p>
          <p className="text-[10px] font-mono text-zinc-500">
            {a.district} · {a.alert_type}
          </p>
        </div>
      ),
    },
    {
      key: 'severity',
      header: 'Severity',
      render: (a) => <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${SEVERITY_STYLE[a.severity] ?? ''}`}>{a.severity}</span>,
    },
    {
      key: 'expires',
      header: 'Expires',
      render: (a) => <span className="font-mono text-[11px] text-zinc-400">{a.expires_at ? new Date(a.expires_at).toLocaleString() : 'No end date'}</span>,
    },
    {
      key: 'active',
      header: 'Shown on site',
      render: (a) =>
        a.active ? (
          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">ACTIVE</span>
        ) : (
          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-zinc-800 text-zinc-400 border border-zinc-700">OFF</span>
        ),
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (a) => (
        <div className="flex items-center justify-end gap-1">
          <button onClick={() => setEditing(a)} title="Edit alert" className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer">
            <Pencil className="size-3.5" />
          </button>
          <button onClick={() => remove(a)} title="Delete alert" className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer">
            <Trash2 className="size-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">Road & Safety Alerts</h1>
          <p className="text-xs text-zinc-400 font-mono mt-1">Road closures, ghat cautions, landslides and weather warnings. Active alerts show on the public site.</p>
        </div>
        <Button size="sm" onClick={() => setEditing(EMPTY)} disabled={loading}>
          <Plus className="size-4" /> New alert
        </Button>
      </div>

      <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
        While there are no active alerts here, the public site shows its own built-in sample alerts. As soon as one alert is active, the site shows only
        the alerts from this list.
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">{error}</div>}

      <DataTable
        columns={columns}
        data={alerts}
        totalCount={alerts.length}
        currentPage={1}
        pageSize={Math.max(alerts.length, 1)}
        onPageChange={() => {}}
        emptyMessage={loading ? 'Loading…' : 'No alerts yet.'}
      />

      {editing && <AlertEditor alert={editing} onClose={() => setEditing(null)} onSave={save} />}
    </div>
  );
};

const field = 'w-full h-9 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500';
const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <label className="block space-y-1">
    <span className="text-[10px] font-mono uppercase text-zinc-400">{label}</span>
    {children}
  </label>
);
// datetime-local needs "YYYY-MM-DDTHH:mm" in local time.
const toLocalInput = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');

const AlertEditor: React.FC<{ alert: Alert; onClose: () => void; onSave: (a: Alert) => Promise<void> }> = ({ alert, onClose, onSave }) => {
  const [form, setForm] = useState<Alert>(alert);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<Alert>) => setForm((f) => ({ ...f, ...patch }));
  const str = (v: unknown) => (v == null ? '' : String(v));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSave(form);
      onClose();
    } catch (err: any) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-[#0d121a] border border-zinc-800 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">{alert.id ? 'Edit alert' : 'New alert'}</h2>
          <button type="button" onClick={onClose} className="p-1 text-zinc-400 hover:text-white cursor-pointer">
            <X className="size-4" />
          </button>
        </div>
        <Field label="Title">
          <input required value={form.title} onChange={(e) => set({ title: e.target.value })} className={field} placeholder="Kolli Hills ghat road: one lane open after landslide" />
        </Field>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <Field label="District">
            <input required value={form.district} onChange={(e) => set({ district: e.target.value })} className={field} placeholder="Namakkal" />
          </Field>
          <Field label="Type">
            <select value={form.alert_type} onChange={(e) => set({ alert_type: e.target.value })} className={field}>
              {TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </Field>
          <Field label="Severity">
            <select value={form.severity} onChange={(e) => set({ severity: e.target.value })} className={field}>
              {SEVERITIES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
          <Field label="Latitude">
            <input type="number" step="any" value={str(form.latitude)} onChange={(e) => set({ latitude: e.target.value })} className={field} />
          </Field>
          <Field label="Longitude">
            <input type="number" step="any" value={str(form.longitude)} onChange={(e) => set({ longitude: e.target.value })} className={field} />
          </Field>
          <Field label="Expires">
            <input
              type="datetime-local"
              value={toLocalInput(form.expires_at)}
              onChange={(e) => set({ expires_at: e.target.value ? new Date(e.target.value).toISOString() : null })}
              className={field}
            />
          </Field>
        </div>
        <Field label="What drivers should know">
          <textarea rows={4} value={str(form.description)} onChange={(e) => set({ description: e.target.value })} className={`${field} h-auto py-2`} />
        </Field>
        <label className="flex items-center gap-2 text-xs text-zinc-300">
          <input type="checkbox" checked={form.active} onChange={(e) => set({ active: e.target.checked })} />
          Active (shown on the public site)
        </label>

        {error && <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">{error}</div>}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" loading={saving}>Save alert</Button>
        </div>
      </form>
    </div>
  );
};
