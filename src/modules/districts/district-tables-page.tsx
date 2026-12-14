import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, ImageIcon, Pencil, Plus, Trash2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DataTable, Column } from '@/components/tables/data-table';
import { Button } from '@/components/ui/button';
import { staffList, staffUpdate } from '@/lib/staff-api';
import { siteDistrictUrl, sitePlaceUrl } from '@/lib/site-url';

// One row of a places_<district> table: what the public district pages show.
export type DbPlace = {
  id?: string;
  district: string;
  name: string;
  slug: string | null;
  category: string;
  sub_category: string | null;
  description: string | null;
  address: string | null;
  latitude: number | string | null;
  longitude: number | string | null;
  rating: number | string | null;
  entry_fee: string | null;
  timings: string | null;
  best_season: string | null;
  tags?: string[] | null;
  image_url: string | null;
  is_verified: boolean;
};

// Matches the CHECK constraint on every places_<district> table.
const CATEGORIES = ['temple', 'fort', 'museum', 'park', 'lake', 'falls', 'beach', 'hill', 'cave', 'wildlife', 'heritage', 'market', 'viewpoint', 'adventure', 'other'];
// Table names that differ from the public site's district slug.
const SITE_SLUG: Record<string, string> = { nilgiris: 'the-nilgiris', tirupattur: 'tirupathur' };
const titleCase = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

export const DistrictTablesPage: React.FC = () => {
  const [places, setPlaces] = useState<DbPlace[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [district, setDistrict] = useState('ariyalur');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<DbPlace | null>(null);
  const pageSize = 10;

  useEffect(() => {
    staffList<DbPlace[]>('places')
      .then(setPlaces)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    places.forEach((p) => m.set(p.district, (m.get(p.district) ?? 0) + 1));
    return m;
  }, [places]);
  const districts = useMemo(() => [...counts.keys()].sort(), [counts]);

  const filtered = places.filter((p) => p.district === district && `${p.name} ${p.category}`.toLowerCase().includes(search.toLowerCase()));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const save = async (p: DbPlace) => {
    const saved = await staffUpdate<DbPlace>('places', { ...p, action: 'save' });
    setPlaces((prev) => (p.id ? prev.map((x) => (x.id === saved.id ? saved : x)) : [...prev, saved]));
  };

  const remove = async (p: DbPlace) => {
    if (!window.confirm(`Delete "${p.name}" from ${titleCase(p.district)}? It disappears from the public site and cannot be undone.`)) return;
    try {
      await staffUpdate('places', { action: 'delete', district: p.district, id: p.id });
      setPlaces((prev) => prev.filter((x) => x.id !== p.id));
    } catch (e: any) {
      setError(e.message);
    }
  };

  const columns: Column<DbPlace>[] = [
    {
      key: 'name',
      header: 'Place',
      render: (p) => (
        <div>
          <p className="font-bold text-white">{p.name}</p>
          <p className="text-[10px] font-mono text-zinc-500">{p.sub_category || p.address || '—'}</p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (p) => <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">{p.category}</span>,
    },
    {
      key: 'rating',
      header: 'Rating',
      render: (p) => <span className="font-mono font-bold text-amber-400">★ {Number(p.rating ?? 0).toFixed(1)}</span>,
    },
    {
      key: 'timings',
      header: 'Hours',
      render: (p) => <span className="font-mono text-[11px] text-zinc-400">{p.timings || '—'}</span>,
    },
    {
      key: 'verified',
      header: 'Verified',
      render: (p) =>
        p.is_verified ? (
          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">VERIFIED</span>
        ) : (
          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-zinc-800 text-zinc-400 border border-zinc-700">UNVERIFIED</span>
        ),
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (p) => (
        <div className="flex items-center justify-end gap-1">
          <a href={sitePlaceUrl(p.slug || p.name)} target="_blank" rel="noreferrer" title="View on the public site" className="p-1.5 rounded-lg text-zinc-400 hover:text-emerald-300 hover:bg-zinc-800">
            <ExternalLink className="size-3.5" />
          </a>
          <Link to={`/media?q=${encodeURIComponent(p.name)}`} title="Change photo" className="p-1.5 rounded-lg text-zinc-400 hover:text-emerald-300 hover:bg-zinc-800">
            <ImageIcon className="size-3.5" />
          </Link>
          <button onClick={() => setEditing(p)} title="Edit place" className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer">
            <Pencil className="size-3.5" />
          </button>
          <button onClick={() => remove(p)} title="Delete place" className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer">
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
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">District-Wise Place Tables</h1>
          <p className="text-xs text-zinc-400 font-mono mt-1">
            The {places.length || ''} places the public district pages show, straight from the database. Changes are live immediately.
          </p>
        </div>
        <Button
          size="sm"
          disabled={loading}
          onClick={() =>
            setEditing({ district, name: '', slug: null, category: 'other', sub_category: null, description: null, address: null, latitude: '', longitude: '', rating: '', entry_fee: 'Free', timings: '', best_season: '', image_url: null, is_verified: false })
          }
        >
          <Plus className="size-4" /> Add place to {titleCase(district)}
        </Button>
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">{error}</div>}

      <div className="p-3 rounded-2xl bg-[#0d121a] border border-zinc-800/80">
        <label className="block text-[10px] font-mono uppercase text-zinc-400 font-bold mb-2">Select district ({districts.length}):</label>
        <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto pr-1">
          {districts.map((d) => (
            <button
              key={d}
              onClick={() => {
                setDistrict(d);
                setPage(1);
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-mono transition-all cursor-pointer ${
                district === d ? 'bg-emerald-500 text-black font-bold shadow-sm' : 'bg-zinc-900 text-zinc-400 hover:text-white hover:bg-zinc-800 border border-zinc-800'
              }`}
            >
              {titleCase(d)} ({counts.get(d)})
            </button>
          ))}
        </div>
      </div>

      <a
        href={siteDistrictUrl(SITE_SLUG[district] ?? district)}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-xs font-semibold"
      >
        <ExternalLink className="size-3.5" /> View {titleCase(district)} on the public site
      </a>

      <DataTable
        columns={columns}
        data={paged}
        totalCount={filtered.length}
        currentPage={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onSearch={(q) => {
          setSearch(q);
          setPage(1);
        }}
        searchPlaceholder={`Search places in ${titleCase(district)}...`}
        emptyMessage={loading ? 'Loading…' : `No places in ${titleCase(district)} yet.`}
      />

      {editing && <PlaceEditor place={editing} onClose={() => setEditing(null)} onSave={save} />}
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

const PlaceEditor: React.FC<{ place: DbPlace; onClose: () => void; onSave: (p: DbPlace) => Promise<void> }> = ({ place, onClose, onSave }) => {
  const [form, setForm] = useState<DbPlace>(place);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<DbPlace>) => setForm((f) => ({ ...f, ...patch }));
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
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#0d121a] border border-zinc-800 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">
            {place.id ? 'Edit place' : 'New place'} · {titleCase(place.district)}
          </h2>
          <button type="button" onClick={onClose} className="p-1 text-zinc-400 hover:text-white cursor-pointer">
            <X className="size-4" />
          </button>
        </div>

        <Field label="Name">
          <input required value={form.name} onChange={(e) => set({ name: e.target.value })} className={field} />
        </Field>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <Field label="Category">
            <select value={form.category} onChange={(e) => set({ category: e.target.value })} className={field}>
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="Label shown on site">
            <input value={str(form.sub_category)} onChange={(e) => set({ sub_category: e.target.value })} className={field} placeholder="UNESCO World Heritage Temple" />
          </Field>
          <Field label="Rating (0–5)">
            <input type="number" min="0" max="5" step="0.1" value={str(form.rating)} onChange={(e) => set({ rating: e.target.value })} className={field} />
          </Field>
          <Field label="Hours">
            <input value={str(form.timings)} onChange={(e) => set({ timings: e.target.value })} className={field} />
          </Field>
          <Field label="Entry fee">
            <input value={str(form.entry_fee)} onChange={(e) => set({ entry_fee: e.target.value })} className={field} />
          </Field>
          <Field label="Best season">
            <input value={str(form.best_season)} onChange={(e) => set({ best_season: e.target.value })} className={field} />
          </Field>
          <Field label="Latitude">
            <input type="number" step="any" value={str(form.latitude)} onChange={(e) => set({ latitude: e.target.value })} className={field} />
          </Field>
          <Field label="Longitude">
            <input type="number" step="any" value={str(form.longitude)} onChange={(e) => set({ longitude: e.target.value })} className={field} />
          </Field>
          <Field label="URL slug">
            <input value={str(form.slug)} onChange={(e) => set({ slug: e.target.value })} className={field} placeholder="from the name" />
          </Field>
        </div>
        <Field label="Address">
          <input value={str(form.address)} onChange={(e) => set({ address: e.target.value })} className={field} />
        </Field>
        <Field label="Photo link">
          <input value={str(form.image_url)} onChange={(e) => set({ image_url: e.target.value })} className={field} placeholder="https://… (or use Media → Place photos)" />
        </Field>
        <Field label="Description">
          <textarea rows={4} value={str(form.description)} onChange={(e) => set({ description: e.target.value })} className={`${field} h-auto py-2`} />
        </Field>
        <label className="flex items-center gap-2 text-xs text-zinc-300">
          <input type="checkbox" checked={form.is_verified} onChange={(e) => set({ is_verified: e.target.checked })} />
          Verified
        </label>

        {error && <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">{error}</div>}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" loading={saving}>Save place</Button>
        </div>
      </form>
    </div>
  );
};
