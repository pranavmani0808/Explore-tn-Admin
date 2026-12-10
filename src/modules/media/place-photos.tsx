import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, ImageOff, Search, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { sitePlaceUrl } from '@/lib/site-url';
import { Button } from '@/components/ui/button';
import { staffList, staffUpdate } from '@/lib/staff-api';
import MEDIA from '@/lib/media-manifest.json';

// Photos of the places on the public district pages (places_<district>.image_url).
type Place = { id: string; name: string; slug: string; category: string; image_url: string | null; district: string };
type Media = { url: string; subject: string | null; author: string | null };
const LIBRARY = (MEDIA as Media[]).filter((m) => m.subject);

const thumb = (url: string) => url.replace(/\/(\d{3,4})px-/, '/330px-').replace(/([?&])w=\d+/, '$1w=400');
const titleCase = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

export const PlacePhotos: React.FC = () => {
  const [places, setPlaces] = useState<Place[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState(useSearchParams()[0].get('q') ?? '');
  const [filter, setFilter] = useState<'all' | 'missing' | 'shared'>('all');
  const [editing, setEditing] = useState<Place | null>(null);

  useEffect(() => {
    staffList<Place[]>('places')
      .then(setPlaces)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  // A photo used by several places is almost always a generic placeholder, not the real place.
  const uses = useMemo(() => {
    const m = new Map<string, number>();
    places.forEach((p) => p.image_url && m.set(p.image_url, (m.get(p.image_url) ?? 0) + 1));
    return m;
  }, [places]);
  const shared = (p: Place) => (p.image_url ? (uses.get(p.image_url) ?? 0) > 1 : false);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return places.filter(
      (p) =>
        (filter === 'all' || (filter === 'missing' ? !p.image_url : shared(p))) &&
        (!q || `${p.name} ${p.district}`.toLowerCase().includes(q)),
    );
  }, [places, search, filter, uses]);

  const save = async (place: Place, image_url: string | null) => {
    const saved = await staffUpdate<Place>('places', { district: place.district, id: place.id, image_url });
    setPlaces((prev) => prev.map((p) => (p.id === saved.id && p.district === saved.district ? saved : p)));
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-zinc-400">
        These are the {places.length || ''} places in the database that the public district pages show. A photo you set here appears on the
        main site straight away. "Generic photo" lists places sharing one placeholder image with other places.
      </p>

      {error && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">{error}</div>}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-2.5 size-4 text-zinc-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search places or districts..."
            className="w-full h-9 pl-9 pr-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
          />
        </div>
        {([
          ['all', `All (${places.length})`],
          ['shared', `Generic photo (${places.filter(shared).length})`],
          ['missing', `No photo (${places.filter((p) => !p.image_url).length})`],
        ] as const).map(([key, text]) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`h-9 px-3 rounded-xl border text-xs font-mono cursor-pointer ${filter === key ? 'bg-amber-500/15 border-amber-500/40 text-amber-300' : 'bg-zinc-900 border-zinc-800 text-zinc-300'}`}
          >
            {text}
          </button>
        ))}
        <span className="text-[11px] font-mono text-zinc-500 ml-auto">{loading ? 'Loading…' : `${filtered.length} places`}</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
        {filtered.map((p) => (
          <div key={`${p.district}-${p.id}`} className="rounded-2xl bg-[#0d121a] border border-zinc-800/80 overflow-hidden">
            <div className="aspect-[4/3] bg-zinc-900 flex items-center justify-center">
              {p.image_url ? (
                <img src={thumb(p.image_url)} alt={p.name} loading="lazy" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              ) : (
                <div className="flex flex-col items-center gap-1 text-zinc-600 text-[10px] font-mono">
                  <ImageOff className="size-6" />
                  No photo
                </div>
              )}
            </div>
            <div className="p-2.5 space-y-2">
              <div>
                <p className="text-[11px] font-semibold text-white truncate" title={p.name}>{p.name}</p>
                <p className="text-[10px] font-mono text-zinc-500 truncate">{titleCase(p.district)} · {p.category}</p>
                {shared(p) && <p className="text-[10px] font-mono text-amber-400">Same photo as {uses.get(p.image_url!)! - 1} other places</p>}
              </div>
              <div className="flex gap-1.5">
                <button onClick={() => setEditing(p)} className="flex-1 h-7 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-[11px] font-semibold cursor-pointer">
                  {p.image_url ? 'Change' : 'Add photo'}
                </button>
                <a href={sitePlaceUrl(p.slug || p.name)} target="_blank" rel="noreferrer" title="View on the public site" className="h-7 px-2 inline-flex items-center rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300">
                  <ExternalLink className="size-3.5" />
                </a>
                {p.image_url && (
                  <button
                    onClick={() => window.confirm(`Remove the photo from ${p.name}? The site will show a generic image instead.`) && save(p, null).catch((e) => setError(e.message))}
                    className="h-7 px-2 rounded-lg bg-zinc-800 hover:bg-rose-500/20 text-zinc-300 hover:text-rose-300 text-[11px] cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {editing && <PhotoPicker place={editing} onClose={() => setEditing(null)} onSave={(url) => save(editing, url)} />}
    </div>
  );
};

const PhotoPicker: React.FC<{ place: Place; onClose: () => void; onSave: (url: string) => Promise<void> }> = ({ place, onClose, onSave }) => {
  const [url, setUrl] = useState(place.image_url ?? '');
  const [search, setSearch] = useState(place.name.split(/[\s(]/)[0]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const matches = useMemo(() => {
    const q = search.toLowerCase();
    return LIBRARY.filter((m) => !q || m.subject!.toLowerCase().includes(q)).slice(0, 24);
  }, [search]);

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave(url.trim());
      onClose();
    } catch (e: any) {
      setError(e.message);
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={onClose}>
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-[#0d121a] border border-zinc-800 rounded-2xl p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-sm font-bold text-white">Photo for {place.name}</h2>
            <p className="text-[11px] text-zinc-400">Pick a credited photo from the library, or paste any https:// image link.</p>
          </div>
          <button onClick={onClose} className="p-1 text-zinc-400 hover:text-white cursor-pointer">
            <X className="size-4" />
          </button>
        </div>

        <div className="flex gap-3 items-center">
          <div className="size-20 shrink-0 rounded-xl bg-zinc-900 overflow-hidden">
            {url && <img src={thumb(url)} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />}
          </div>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://upload.wikimedia.org/…"
            className="flex-1 h-9 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
          />
        </div>

        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search the photo library..."
          className="w-full h-9 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
        />
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
          {matches.map((m) => (
            <button
              key={m.url}
              onClick={() => setUrl(m.url)}
              className={`rounded-xl overflow-hidden border text-left cursor-pointer ${url === m.url ? 'border-emerald-500' : 'border-zinc-800 hover:border-zinc-600'}`}
            >
              <img src={thumb(m.url)} alt={m.subject!} loading="lazy" referrerPolicy="no-referrer" className="w-full aspect-[4/3] object-cover" />
              <p className="px-1.5 py-1 text-[10px] text-zinc-300 truncate">{m.subject}</p>
            </button>
          ))}
          {!matches.length && <p className="col-span-full text-[11px] text-zinc-500">No library photos match. Paste a link above instead.</p>}
        </div>

        {error && <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">{error}</div>}

        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>Cancel</Button>
          <Button size="sm" loading={saving} disabled={!url.trim() || url === place.image_url} onClick={submit}>Save photo</Button>
        </div>
      </div>
    </div>
  );
};
