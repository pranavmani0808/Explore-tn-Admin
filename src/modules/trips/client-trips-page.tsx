import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Copy, ExternalLink, GripVertical, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { interestsFirst, movePlace, type Spot } from '@/lib/arrange-days';
import { KNOWN_DESTINATIONS, CANONICAL_PLACES } from '@/lib/canonical-places';
import { groupByCategory, placesForDestination, type Centre } from '@/lib/destination-places';
import { DISTRICT_DETAILS } from '@/lib/districts';
import { findNearbyTown } from '@/lib/nearby-towns';
import { siteTripUrl } from '@/lib/site-url';
import { staffList, staffUpdate } from '@/lib/staff-api';
import type { DbPlace } from '@/modules/districts/district-tables-page';

// A copy of the place, so a client's plan stays the same when the catalogue changes.
type TripPlace = { name: string; category: string | null; description: string | null; latitude: number; longitude: number; image_url: string | null; time?: string | null; fare?: string | null; hours?: string | null; address?: string | null; highlights?: string[] };
type Trip = { id?: string; title: string; client_name: string | null; note: string | null; interests: string[]; days: { places: TripPlace[] }[] };

const EMPTY: Trip = { title: '', client_name: '', note: '', interests: [], days: [{ places: [] }] };
const INPUT = 'w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500';
const ICON_BUTTON = 'shrink-0 p-1 text-zinc-400 hover:text-white cursor-pointer disabled:opacity-25 disabled:cursor-default';

// The catalogue gives this to every place nobody has checked, so it is not a real opening time.
const PLACEHOLDER_HOURS = '6:00 AM – 6:00 PM';
const FIELDS = [
  ['time', 'Visit time', 'Visit time, e.g. 9 AM to 11 AM', 60],
  ['fare', 'Fare', 'Fare, e.g. ₹50 per person', 60],
  ['hours', 'Opening hours', 'Opening hours', 80],
] as const;

const toTripPlace = (p: Omit<DbPlace, 'latitude' | 'longitude'> & { latitude: number; longitude: number }): TripPlace => ({
  name: p.name,
  category: p.category,
  description: p.description,
  latitude: p.latitude,
  longitude: p.longitude,
  image_url: p.image_url,
  hours: p.timings === PLACEHOLDER_HOURS ? null : p.timings,
  address: p.address,
  // Search keywords such as "shola_forest" sit in the same column as real highlights.
  highlights: (p.tags ?? []).filter((t) => !/^[a-z0-9_]+$/.test(t)),
});

function findCentre(q: string): { names: string[]; centre: Centre | null } {
  const n = q.trim().toLowerCase();
  const d = DISTRICT_DETAILS.find((x) => [x.name, x.slug, x.hq].some((a) => a.toLowerCase() === n));
  if (d) return { names: [q, d.name], centre: { lat: d.coords[0], lng: d.coords[1] } };
  const town = findNearbyTown(q);
  if (town) return { names: [q, town.name], centre: town.centre };
  const p = KNOWN_DESTINATIONS[n] ?? CANONICAL_PLACES.find((x) => x.name.toLowerCase() === n || x.canonicalName.toLowerCase() === n);
  return { names: [q], centre: p ? { lat: p.latitude, lng: p.longitude } : null };
}

export const ClientTripsPage: React.FC = () => {
  const [places, setPlaces] = useState<DbPlace[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [trip, setTrip] = useState<Trip>(EMPTY);
  const [day, setDay] = useState(0);
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [dragged, setDragged] = useState<Spot | null>(null);
  const [over, setOver] = useState<Spot | null>(null);

  useEffect(() => {
    Promise.all([staffList<DbPlace[]>('places').then(setPlaces), staffList<Trip[]>('trips').then(setTrips)])
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const groups = useMemo(() => {
    if (query.trim().length < 3) return [];
    const { names, centre } = findCentre(query);
    const all = places.map((p) => ({ ...p, address: p.address ?? '', latitude: Number(p.latitude), longitude: Number(p.longitude), dbCategory: p.category }));
    return groupByCategory(placesForDestination(all, names, centre));
  }, [query, places]);
  // With no interest picked, every category shows.
  const picked = groups.filter((g) => trip.interests.includes(g.key));
  const shown = picked.length ? picked : groups;

  const setPlacesOfDay = (i: number, change: (p: TripPlace[]) => TripPlace[]) =>
    setTrip((t) => ({ ...t, days: t.days.map((d, n) => (n === i ? { places: change(d.places) } : d)) }));
  const isAdded = (p: { name: string; latitude: number }) => trip.days.some((d) => d.places.some((x) => x.name === p.name && x.latitude === p.latitude));

  const move = (from: Spot, to: Spot) => setTrip((t) => ({ ...t, days: movePlace(t.days, from, to) }));
  const endDrag = () => {
    setDragged(null);
    setOver(null);
  };
  /** Drop handlers for one position in a day. Text or files dragged in from elsewhere are ignored. */
  const dropAt = (to: Spot) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!dragged) return;
      e.preventDefault();
      e.stopPropagation();
      if (over?.day !== to.day || over.index !== to.index) setOver(to);
    },
    onDrop: (e: React.DragEvent) => {
      if (!dragged) return;
      e.preventDefault();
      e.stopPropagation();
      move(dragged, to);
      endDrag();
    },
  });

  const open = (t: Trip) => {
    setTrip(t);
    setDay(0);
    setError(null);
  };

  const removeDay = (i: number) => {
    const n = trip.days[i].places.length;
    if (n && !window.confirm(`Delete day ${i + 1} and its ${n} ${n === 1 ? 'place' : 'places'}?`)) return;
    setTrip((t) => ({ ...t, days: t.days.filter((_, n) => n !== i) }));
    setDay((d) => Math.max(0, d >= i ? d - 1 : d));
  };

  const copyLink = async (id: string) => {
    try {
      await navigator.clipboard.writeText(siteTripUrl(id));
      setCopied(id);
    } catch {
      setError(`Could not copy. The link is ${siteTripUrl(id)}`);
    }
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const saved = await staffUpdate<Trip>('trips', { ...trip });
      setTrips((prev) => [saved, ...prev.filter((x) => x.id !== saved.id)]);
      setTrip(saved);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (t: Trip) => {
    if (!window.confirm(`Delete "${t.title}"? The client's link stops working and this cannot be undone.`)) return;
    try {
      await staffUpdate('trips', { action: 'delete', id: t.id });
      setTrips((prev) => prev.filter((x) => x.id !== t.id));
      if (trip.id === t.id) open(EMPTY);
    } catch (e: any) {
      setError(e.message);
    }
  };

  const total = trip.days.reduce((n, d) => n + d.places.length, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">Client Trip Plans</h1>
          <p className="text-xs text-zinc-400 mt-1">Search a destination, pick what the client likes, build the plan day by day, then send them the link.</p>
        </div>
        <Button size="sm" variant="secondary" onClick={() => open(EMPTY)}>
          <Plus className="size-4" /> New plan
        </Button>
      </div>

      {error && <div role="alert" className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">{error}</div>}

      <div className="grid gap-5 lg:grid-cols-2 items-start">
        <section aria-label="Places" className="p-4 rounded-2xl bg-[#0d121a] border border-zinc-800/80 space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-zinc-500" aria-hidden />
            <input value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Destination" placeholder="Munnar, Ooty, Kodaikanal..." className={`${INPUT} pl-9`} />
          </div>

          {groups.length > 0 && (
            <div role="group" aria-label="Client interests" className="flex flex-wrap gap-1.5">
              {groups.map((g) => {
                const on = trip.interests.includes(g.key);
                return (
                  <button
                    key={g.key}
                    aria-pressed={on}
                    onClick={() => setTrip((t) => ({ ...t, interests: on ? t.interests.filter((x) => x !== g.key) : [...t.interests, g.key] }))}
                    className={`px-2.5 py-1 rounded-lg text-xs cursor-pointer ${on ? 'bg-emerald-500 text-black font-bold' : 'bg-zinc-900 text-zinc-300 border border-zinc-800 hover:bg-zinc-800'}`}
                  >
                    {g.label} ({g.places.length})
                  </button>
                );
              })}
            </div>
          )}

          <div className="max-h-[60vh] overflow-y-auto pr-1 space-y-4">
            {shown.map((g) => (
              <div key={g.key}>
                <h2 className="text-sm font-bold text-white">{g.label}</h2>
                <ul className="mt-2 space-y-2">
                  {g.places.map((p) => (
                    <li key={`${p.district}-${p.id}`} className="flex items-center gap-3 p-2 rounded-xl bg-zinc-900/60 border border-zinc-800">
                      {p.image_url ? <img src={p.image_url} alt="" loading="lazy" className="size-12 rounded-lg object-cover shrink-0" /> : <span className="size-12 rounded-lg bg-zinc-800 shrink-0" />}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-white truncate">{p.name}</p>
                        <p className="text-xs text-zinc-400 line-clamp-2">{p.description}</p>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={isAdded(p)}
                        aria-label={`Add ${p.name} to day ${day + 1}`}
                        onClick={() =>
                          setPlacesOfDay(day, (list) => [...list, toTripPlace(p)])
                        }
                      >
                        {isAdded(p) ? 'Added' : `Add to day ${day + 1}`}
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {!groups.length && (
              <p className="py-8 text-center text-sm text-zinc-500">
                {loading ? 'Loading places...' : query.trim().length < 3 ? 'Type a destination to see its places by category.' : `No places listed for "${query.trim()}" yet.`}
              </p>
            )}
          </div>
        </section>

        <section aria-label="Trip plan" className="p-4 rounded-2xl bg-[#0d121a] border border-zinc-800/80 space-y-4">
          <label className="block text-xs text-zinc-400">
            Place (the client sees "Here is your Munnar trip map")
            <input value={trip.title} maxLength={120} onChange={(e) => setTrip({ ...trip, title: e.target.value })} placeholder="Munnar" className={`${INPUT} mt-1`} />
          </label>
          <label className="block text-xs text-zinc-400">
            Client name (shown on the shared page)
            <input value={trip.client_name ?? ''} maxLength={120} onChange={(e) => setTrip({ ...trip, client_name: e.target.value })} className={`${INPUT} mt-1`} />
          </label>
          <label className="block text-xs text-zinc-400">
            Note to the client
            <textarea value={trip.note ?? ''} maxLength={2000} rows={2} onChange={(e) => setTrip({ ...trip, note: e.target.value })} className={`${INPUT} mt-1`} />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-zinc-400">Drag a place to reorder it or move it to another day.</p>
            <Button
              size="sm"
              variant="secondary"
              disabled={!trip.interests.length || !total}
              title={trip.interests.length ? undefined : 'Pick what the client likes on the left first'}
              onClick={() => setTrip((t) => ({ ...t, days: interestsFirst(t.days, t.interests) }))}
            >
              Client's interests first
            </Button>
          </div>

          {trip.days.map((d, i) => (
            <div
              key={i}
              {...dropAt({ day: i, index: d.places.length })}
              className={`p-3 rounded-xl border ${dragged && over?.day === i ? 'border-emerald-400 bg-emerald-500/5' : i === day ? 'border-emerald-500/60' : 'border-zinc-800'}`}
            >
              <div className="flex items-center justify-between">
                <button onClick={() => setDay(i)} aria-pressed={i === day} className="text-sm font-bold text-white cursor-pointer">
                  Day {i + 1} {i === day && <span className="text-xs font-normal text-emerald-400">adding here</span>}
                </button>
                {trip.days.length > 1 && (
                  <button onClick={() => removeDay(i)} aria-label={`Delete day ${i + 1}`} className="p-1 text-zinc-500 hover:text-rose-400 cursor-pointer">
                    <Trash2 className="size-4" />
                  </button>
                )}
              </div>
              <ol className="mt-2 space-y-1">
                {d.places.map((p, n) => (
                  <li
                    key={`${p.name}-${p.latitude}`}
                    {...dropAt({ day: i, index: n })}
                    className={`rounded-lg border-t-2 text-sm text-zinc-300 ${dragged && over?.day === i && over.index === n ? 'border-emerald-400' : 'border-transparent'} ${dragged?.day === i && dragged.index === n ? 'opacity-40' : ''}`}
                  >
                    <div
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', p.name);
                        setDragged({ day: i, index: n });
                      }}
                      onDragEnd={endDrag}
                      className="flex items-center gap-1 rounded-lg hover:bg-zinc-900 cursor-grab active:cursor-grabbing"
                    >
                      <GripVertical className="size-4 shrink-0 text-zinc-600" aria-hidden />
                      <span className="min-w-0 flex-1 truncate" title={p.name}>{n + 1}. {p.name}</span>
                      <button disabled={n === 0} onClick={() => move({ day: i, index: n }, { day: i, index: n - 1 })} aria-label={`Move ${p.name} up`} className={ICON_BUTTON}>
                        <ChevronUp className="size-4" />
                      </button>
                      <button disabled={n === d.places.length - 1} onClick={() => move({ day: i, index: n }, { day: i, index: n + 2 })} aria-label={`Move ${p.name} down`} className={ICON_BUTTON}>
                        <ChevronDown className="size-4" />
                      </button>
                      {trip.days.length > 1 && (
                        <select
                          value={i}
                          onChange={(e) => {
                            const to = Number(e.target.value);
                            move({ day: i, index: n }, { day: to, index: trip.days[to].places.length });
                          }}
                          aria-label={`Day for ${p.name}`}
                          className="rounded-lg bg-zinc-900 border border-zinc-800 px-1.5 py-1 text-xs text-zinc-300 cursor-pointer"
                        >
                          {trip.days.map((_, x) => (
                            <option key={x} value={x}>Day {x + 1}</option>
                          ))}
                        </select>
                      )}
                      <button onClick={() => setPlacesOfDay(i, (list) => list.filter((_, x) => x !== n))} aria-label={`Delete ${p.name}`} className={`${ICON_BUTTON} hover:text-rose-400`}>
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                    <details className="pl-5">
                      <summary className="w-fit cursor-pointer py-1 text-xs text-zinc-400 hover:text-white">
                        {[p.time, p.fare].filter(Boolean).join(', ') || 'Add time, fare and details'}
                      </summary>
                    <div className="mt-1 mb-3 grid grid-cols-2 gap-2">
                      {FIELDS.map(([key, label, hint, max]) => (
                        <input
                          key={key}
                          value={p[key] ?? ''}
                          maxLength={max}
                          onChange={(e) => setPlacesOfDay(i, (list) => list.map((x, k) => (k === n ? { ...x, [key]: e.target.value } : x)))}
                          aria-label={`${label} for ${p.name} (optional)`}
                          placeholder={hint}
                          className={`${INPUT} ${key === 'hours' ? 'col-span-2' : ''}`}
                        />
                      ))}
                      <textarea
                        value={p.description ?? ''}
                        maxLength={1000}
                        rows={2}
                        onChange={(e) => setPlacesOfDay(i, (list) => list.map((x, k) => (k === n ? { ...x, description: e.target.value } : x)))}
                        aria-label={`Details of ${p.name}`}
                        placeholder="Details the client should know"
                        className={`${INPUT} col-span-2`}
                      />
                    </div>
                    </details>
                  </li>
                ))}
              </ol>
              {!d.places.length && <p className="mt-2 text-xs text-zinc-500">No places yet.</p>}
            </div>
          ))}

          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={trip.days.length >= 30}
              onClick={() => {
                setTrip((t) => ({ ...t, days: [...t.days, { places: [] }] }));
                setDay(trip.days.length);
              }}
            >
              <Plus className="size-4" /> Add day
            </Button>
            <Button onClick={save} loading={saving} disabled={!trip.title.trim() || !total}>
              {trip.id ? 'Save changes' : 'Save plan'}
            </Button>
            {trip.id && (
              <Button variant="secondary" onClick={() => copyLink(trip.id!)}>
                <Copy className="size-4" /> {copied === trip.id ? 'Link copied' : 'Copy client link'}
              </Button>
            )}
          </div>
        </section>
      </div>

      <section aria-label="Saved plans" className="p-4 rounded-2xl bg-[#0d121a] border border-zinc-800/80">
        <h2 className="text-sm font-bold text-white">Saved plans ({trips.length})</h2>
        <ul className="mt-2 divide-y divide-zinc-800">
          {trips.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">{t.title}</p>
                <p className="text-xs text-zinc-400">
                  {t.client_name ? `${t.client_name}, ` : ''}
                  {t.days.length} {t.days.length === 1 ? 'day' : 'days'}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Button size="sm" variant="secondary" onClick={() => copyLink(t.id!)}>
                  <Copy className="size-3.5" /> {copied === t.id ? 'Link copied' : 'Copy link'}
                </Button>
                <a href={siteTripUrl(t.id!)} target="_blank" rel="noreferrer" aria-label={`Open ${t.title} as the client sees it`} className="p-1.5 text-zinc-400 hover:text-emerald-300">
                  <ExternalLink className="size-4" />
                </a>
                <button onClick={() => open(t)} aria-label={`Edit ${t.title}`} className="p-1.5 text-zinc-400 hover:text-white cursor-pointer">
                  <Pencil className="size-4" />
                </button>
                <button onClick={() => remove(t)} aria-label={`Delete ${t.title}`} className="p-1.5 text-zinc-400 hover:text-rose-400 cursor-pointer">
                  <Trash2 className="size-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
        {!trips.length && !loading && <p className="mt-2 text-xs text-zinc-500">No plans saved yet.</p>}
      </section>
    </div>
  );
};
