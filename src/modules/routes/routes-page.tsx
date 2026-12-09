import React, { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { DataTable, Column } from '@/components/tables/data-table';
import { Button } from '@/components/ui/button';
import { staffList, staffUpdate } from '@/lib/staff-api';

type Route = {
  id?: string;
  title: string;
  origin: string;
  destination: string;
  distance_km: number | string | null;
  duration: string | null;
  description: string | null;
  stops: string[];
  status: 'draft' | 'published';
};

const EMPTY: Route = { title: '', origin: '', destination: '', distance_km: '', duration: '', description: '', stops: [], status: 'draft' };

export const RoutesPage: React.FC = () => {
  const [routes, setRoutes] = useState<Route[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Route | null>(null);

  useEffect(() => {
    staffList<Route[]>('routes')
      .then(setRoutes)
      .catch((e) =>
        setError(
          /road_routes/.test(e.message)
            ? 'Routes are not stored in the database yet: the road_routes table has not been created (supabase/migrations/20261209_road_routes.sql).'
            : e.message,
        ),
      )
      .finally(() => setLoading(false));
  }, []);

  const save = async (route: Route) => {
    const saved = await staffUpdate<Route>('routes', { ...route });
    setRoutes((prev) => (route.id ? prev.map((r) => (r.id === saved.id ? saved : r)) : [...prev, saved]));
  };

  const remove = async (route: Route) => {
    if (!window.confirm(`Delete "${route.title}"? This cannot be undone.`)) return;
    try {
      await staffUpdate('routes', { action: 'delete', id: route.id });
      setRoutes((prev) => prev.filter((r) => r.id !== route.id));
    } catch (e: any) {
      setError(e.message);
    }
  };

  const columns: Column<Route>[] = [
    {
      key: 'title',
      header: 'Route Itinerary',
      render: (r) => (
        <div>
          <p className="font-bold text-white">{r.title}</p>
          <p className="text-[10px] font-mono text-zinc-500">
            {r.origin} ➔ {r.destination}
          </p>
        </div>
      ),
    },
    {
      key: 'distance',
      header: 'Distance & Duration',
      render: (r) => (
        <span className="font-mono text-xs text-zinc-300">
          {r.distance_km ? `${r.distance_km} km` : '—'} · {r.duration || '—'}
        </span>
      ),
    },
    {
      key: 'stops',
      header: 'Stops',
      render: (r) => <span className="font-mono text-xs text-emerald-400 font-bold">{r.stops.length} stops</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <span
          className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
            r.status === 'published' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-zinc-800 text-zinc-400 border-zinc-700'
          }`}
        >
          {r.status.toUpperCase()}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1">
          <button onClick={() => setEditing(r)} title="Edit route" className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer">
            <Pencil className="size-3.5" />
          </button>
          <button onClick={() => remove(r)} title="Delete route" className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer">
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
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">Road Trips & Scenic Routes</h1>
          <p className="text-xs text-zinc-400 font-mono mt-1">Create, edit and publish curated road trips. Drafts stay hidden from the public.</p>
        </div>
        <Button size="sm" onClick={() => setEditing(EMPTY)} disabled={!!error && !routes.length}>
          <Plus className="size-4" /> New route
        </Button>
      </div>

      {error && <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">{error}</div>}

      <DataTable columns={columns} data={routes} totalCount={routes.length} currentPage={1} pageSize={Math.max(routes.length, 1)} onPageChange={() => {}} emptyMessage={loading ? 'Loading…' : 'No routes yet. Create the first one.'} />

      {editing && <RouteEditor route={editing} onClose={() => setEditing(null)} onSave={save} />}
    </div>
  );
};

const field = 'w-full h-9 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500';

const RouteEditor: React.FC<{ route: Route; onClose: () => void; onSave: (r: Route) => Promise<void> }> = ({ route, onClose, onSave }) => {
  const [form, setForm] = useState<Route>({ ...route, stops: route.stops.length ? route.stops : [''] });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<Route>) => setForm((f) => ({ ...f, ...patch }));
  const setStop = (i: number, v: string) => set({ stops: form.stops.map((s, j) => (j === i ? v : s)) });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSave({ ...form, stops: form.stops.filter((s) => s.trim()) });
      onClose();
    } catch (err: any) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={onClose}>
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-[#0d121a] border border-zinc-800 rounded-2xl p-5 space-y-3"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">{route.id ? 'Edit route' : 'New route'}</h2>
          <button type="button" onClick={onClose} className="p-1 text-zinc-400 hover:text-white cursor-pointer">
            <X className="size-4" />
          </button>
        </div>

        <label className="block space-y-1">
          <span className="text-[10px] font-mono uppercase text-zinc-400">Title</span>
          <input required value={form.title} onChange={(e) => set({ title: e.target.value })} className={field} placeholder="Kolli Hills 70 Hairpin Drive" />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-[10px] font-mono uppercase text-zinc-400">Start</span>
            <input required value={form.origin} onChange={(e) => set({ origin: e.target.value })} className={field} placeholder="Namakkal" />
          </label>
          <label className="block space-y-1">
            <span className="text-[10px] font-mono uppercase text-zinc-400">End</span>
            <input required value={form.destination} onChange={(e) => set({ destination: e.target.value })} className={field} placeholder="Semmedu" />
          </label>
          <label className="block space-y-1">
            <span className="text-[10px] font-mono uppercase text-zinc-400">Distance (km)</span>
            <input type="number" min="1" step="any" value={form.distance_km ?? ''} onChange={(e) => set({ distance_km: e.target.value })} className={field} />
          </label>
          <label className="block space-y-1">
            <span className="text-[10px] font-mono uppercase text-zinc-400">Duration</span>
            <input value={form.duration ?? ''} onChange={(e) => set({ duration: e.target.value })} className={field} placeholder="3.5 hours" />
          </label>
        </div>
        <label className="block space-y-1">
          <span className="text-[10px] font-mono uppercase text-zinc-400">Description</span>
          <textarea
            value={form.description ?? ''}
            onChange={(e) => set({ description: e.target.value })}
            rows={3}
            className={`${field} h-auto py-2`}
            placeholder="What makes this drive worth it, road conditions, best season…"
          />
        </label>

        <div className="space-y-1.5">
          <span className="text-[10px] font-mono uppercase text-zinc-400">Stops, in order</span>
          {form.stops.map((stop, i) => (
            <div key={i} className="flex gap-2">
              <span className="w-5 pt-2 text-[11px] font-mono text-zinc-500">{i + 1}.</span>
              <input value={stop} onChange={(e) => setStop(i, e.target.value)} className={field} placeholder="Stop name" />
              <button
                type="button"
                onClick={() => set({ stops: form.stops.filter((_, j) => j !== i) })}
                className="px-2 text-zinc-500 hover:text-rose-400 cursor-pointer"
                aria-label={`Remove stop ${i + 1}`}
              >
                <X className="size-3.5" />
              </button>
            </div>
          ))}
          <button type="button" onClick={() => set({ stops: [...form.stops, ''] })} className="text-[11px] text-emerald-400 hover:text-emerald-300 cursor-pointer">
            + Add stop
          </button>
        </div>

        <label className="flex items-center gap-2 text-xs text-zinc-300">
          <input type="checkbox" checked={form.status === 'published'} onChange={(e) => set({ status: e.target.checked ? 'published' : 'draft' })} />
          Published (visible to the public)
        </label>

        {error && <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">{error}</div>}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" loading={saving}>Save route</Button>
        </div>
      </form>
    </div>
  );
};
