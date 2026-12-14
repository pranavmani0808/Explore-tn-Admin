type Day<T> = { places: T[] };
export type Spot = { day: number; index: number };

/** Moves one place so that it sits before the place now at `to` (or last, when `to.index` is the list's length). */
export function movePlace<T>(days: Day<T>[], from: Spot, to: Spot): Day<T>[] {
  const place = days[from.day].places[from.index];
  const index = from.day === to.day && from.index < to.index ? to.index - 1 : to.index;
  const without = days.map((d, i) => (i === from.day ? { places: d.places.filter((_, n) => n !== from.index) } : d));
  return without.map((d, i) => (i === to.day ? { places: [...d.places.slice(0, index), place, ...d.places.slice(index)] } : d));
}

/** Within each day, the categories the client likes come first; the order is otherwise kept. */
export function interestsFirst<T extends { category: string | null }>(days: Day<T>[], interests: string[]): Day<T>[] {
  const rank = (p: T) => (interests.includes(p.category ?? 'other') ? 0 : 1);
  return days.map((d) => ({ places: [...d.places].sort((a, b) => rank(a) - rank(b)) }));
}
