import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Pencil, Plus, Trash2, X } from 'lucide-react';
import { DataTable, Column } from '@/components/tables/data-table';
import { Button } from '@/components/ui/button';
import { EXPLORE_TN_EVENTS } from '@/lib/events-data';
import { staffList, staffUpdate } from '@/lib/staff-api';
import { SITE } from '@/lib/site-url';
import { useAuth } from '@/lib/auth/context';
import { hasPermission } from '@/lib/permissions/rbac';
import { EventHostsPanel } from './event-hosts-panel';
import type { EventCategory, ExploreTNEvent } from '@/types/events';

type Registry = { events?: ExploreTNEvent[]; deletedIds?: string[] };

const CATEGORIES: EventCategory[] = [
  'trips', 'music', 'festivals', 'sports', 'awareness', 'environment', 'culture', 'workshops',
  'business', 'photography', 'food', 'wellness', 'auto', 'family', 'seasonal',
];
const BUILT_IN = new Set(EXPLORE_TN_EVENTS.map((e) => e.id));
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Same merge as the public site's getEventsList(): registry events first, then built-ins, minus hidden ids.
const merge = (r: Registry) => {
  const hidden = new Set(r.deletedIds ?? []);
  return [...(r.events ?? []), ...EXPLORE_TN_EVENTS].filter((e) => !hidden.has(e.id));
};

const blankEvent = (): ExploreTNEvent =>
  ({
    id: `evt-${Date.now()}`,
    slug: '',
    title: '',
    shortDescription: '',
    fullDescription: '',
    category: 'festivals',
    categoryLabel: 'Festivals',
    categoryIcon: '🎉',
    accessType: 'FREE',
    status: 'APPROVED',
    startDate: '',
    timeText: '',
    locationName: '',
    district: '',
    latitude: 11.1271,
    longitude: 78.6569,
    address: '',
    isFree: true,
    priceDisplay: 'Free Entry',
    coverImage: '/images/photo-coming-soon.svg',
    organizer: { id: 'exploretn', name: 'ExploreTN', slug: 'exploretn', logo: '', description: 'Curated by ExploreTN', verified: true },
    isExploreTnVerified: true,
    tags: [],
  }) as unknown as ExploreTNEvent;

export const EventsPage: React.FC = () => {
  const [registry, setRegistry] = useState<Registry | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<ExploreTNEvent | null>(null);
  const [page, setPage] = useState(1);
  const { user: me } = useAuth();
  const canManageHosts = me ? hasPermission(me.role, 'manage_users') : false;

  useEffect(() => {
    staffList<Registry>('events').then(setRegistry).catch((e) => setError(e.message));
  }, []);

  const events = useMemo(() => (registry ? merge(registry) : []), [registry]);

  const save = async (ev: ExploreTNEvent, original: ExploreTNEvent) => {
    const isBuiltIn = BUILT_IN.has(original.id) && original.title !== '';
    // A built-in event can't be changed in place, so its edited copy gets its own id and the original is hidden.
    const event = isBuiltIn ? { ...ev, id: `${original.id}-edit-${Date.now()}` } : ev;
    setRegistry(await staffUpdate<Registry>('events', { event, replacesId: isBuiltIn ? original.id : undefined }));
  };

  const remove = async (ev: ExploreTNEvent) => {
    if (!window.confirm(`Delete "${ev.title}"? It disappears from the public events page straight away.`)) return;
    try {
      setRegistry(await staffUpdate<Registry>('events', { action: 'delete', id: ev.id, title: ev.title }));
    } catch (e: any) {
      setError(e.message);
    }
  };

  const columns: Column<ExploreTNEvent>[] = [
    {
      key: 'title',
      header: 'Event / Trip / Festival',
      render: (e) => (
        <div>
          <p className="font-bold text-white">{e.title}</p>
          <p className="text-[10px] font-mono text-zinc-500">{[e.locationName, e.district].filter(Boolean).join(' · ')}</p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (e) => <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">{e.category}</span>,
    },
    {
      key: 'organizer',
      header: 'Host / Organizer',
      render: (e) => <span className="font-mono text-xs text-zinc-300">{e.organizer?.name || 'ExploreTN'}</span>,
    },
    {
      key: 'date',
      header: 'Date',
      render: (e) => <span className="font-mono text-xs text-emerald-400">{e.startDate}</span>,
    },
    {
      key: 'price',
      header: 'Price',
      render: (e) => <span className="font-mono text-[11px] text-zinc-400">{e.priceDisplay}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (e) => (
        <div className="flex items-center justify-end gap-1">
          <a href={`${SITE}/events/${e.slug}`} target="_blank" rel="noreferrer" title="View on the public site" className="p-1.5 rounded-lg text-zinc-400 hover:text-emerald-300 hover:bg-zinc-800">
            <ExternalLink className="size-3.5" />
          </a>
          <button onClick={() => setEditing(e)} title="Edit event" className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer">
            <Pencil className="size-3.5" />
          </button>
          <button onClick={() => remove(e)} title="Delete event" className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer">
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
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">Events & Festivals</h1>
          <p className="text-xs text-zinc-400 font-mono mt-1">Add, edit or remove events. Changes show on the public events page straight away.</p>
        </div>
        <Button size="sm" onClick={() => setEditing(blankEvent())} disabled={!registry}>
          <Plus className="size-4" /> New event
        </Button>
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">{error}</div>}

      <DataTable
        columns={columns}
        data={events.slice((page - 1) * 10, page * 10)}
        totalCount={events.length}
        currentPage={page}
        pageSize={10}
        onPageChange={setPage}
        emptyMessage={registry ? 'No events.' : 'Loading…'}
      />

      {canManageHosts && <EventHostsPanel />}

      {editing && <EventEditor event={editing} onClose={() => setEditing(null)} onSave={(ev) => save(ev, editing)} />}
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

const EventEditor: React.FC<{ event: ExploreTNEvent; onClose: () => void; onSave: (e: ExploreTNEvent) => Promise<void> }> = ({ event, onClose, onSave }) => {
  const [form, setForm] = useState<any>({ ...event });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Record<string, unknown>) => setForm((f: any) => ({ ...f, ...patch }));
  const isNew = !event.title;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const category = form.category as string;
      await onSave({
        ...form,
        slug: form.slug || slugify(form.title),
        categoryLabel: category === event.category ? form.categoryLabel : category[0].toUpperCase() + category.slice(1),
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        endDate: form.endDate || undefined,
      });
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
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#0d121a] border border-zinc-800 rounded-2xl p-5 space-y-3"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">{isNew ? 'New event' : 'Edit event'}</h2>
          <button type="button" onClick={onClose} className="p-1 text-zinc-400 hover:text-white cursor-pointer">
            <X className="size-4" />
          </button>
        </div>

        <Field label="Title">
          <input required value={form.title} onChange={(e) => set({ title: e.target.value })} className={field} />
        </Field>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <Field label="Category">
            <select value={form.category} onChange={(e) => set({ category: e.target.value })} className={field}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="Start date">
            <input required type="date" value={form.startDate?.slice(0, 10) ?? ''} onChange={(e) => set({ startDate: e.target.value })} className={field} />
          </Field>
          <Field label="End date">
            <input type="date" value={form.endDate?.slice(0, 10) ?? ''} onChange={(e) => set({ endDate: e.target.value })} className={field} />
          </Field>
          <Field label="Time">
            <input value={form.timeText} onChange={(e) => set({ timeText: e.target.value })} className={field} placeholder="6:00 PM onwards" />
          </Field>
          <Field label="Venue">
            <input value={form.locationName} onChange={(e) => set({ locationName: e.target.value })} className={field} />
          </Field>
          <Field label="District">
            <input required value={form.district} onChange={(e) => set({ district: e.target.value })} className={field} placeholder="Madurai" />
          </Field>
          <Field label="Price">
            <input value={form.priceDisplay} onChange={(e) => set({ priceDisplay: e.target.value })} className={field} placeholder="Free Entry / From ₹499" />
          </Field>
          <Field label="Latitude">
            <input required type="number" step="any" value={form.latitude} onChange={(e) => set({ latitude: e.target.value })} className={field} />
          </Field>
          <Field label="Longitude">
            <input required type="number" step="any" value={form.longitude} onChange={(e) => set({ longitude: e.target.value })} className={field} />
          </Field>
        </div>
        <Field label="Address">
          <input value={form.address} onChange={(e) => set({ address: e.target.value })} className={field} />
        </Field>
        <Field label="Cover image link">
          <input value={form.coverImage} onChange={(e) => set({ coverImage: e.target.value })} className={field} placeholder="https://…" />
        </Field>
        <Field label="Short description">
          <input value={form.shortDescription} onChange={(e) => set({ shortDescription: e.target.value })} className={field} />
        </Field>
        <Field label="Full description">
          <textarea rows={4} value={form.fullDescription} onChange={(e) => set({ fullDescription: e.target.value })} className={`${field} h-auto py-2`} />
        </Field>
        <label className="flex items-center gap-2 text-xs text-zinc-300">
          <input type="checkbox" checked={form.isFree} onChange={(e) => set({ isFree: e.target.checked })} />
          Free event
        </label>

        {error && <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">{error}</div>}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" loading={saving}>Save event</Button>
        </div>
      </form>
    </div>
  );
};
