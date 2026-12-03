// What the trip map asks My Loads to open when it closes — the `opts` the web hands to
// openTripMap() (app/carrier/app.js :5860): docs → "Documents & tools", pod → the proof-of-delivery
// panel, emergency → the emergency popup. The map sets it and goes back; the shell switches to
// My Loads and the trip's card opens the right thing.
export type TripIntent = { id: string; k: 'docs' | 'pod' | 'emergency'; n: number };

let cur: TripIntent | null = null;
let n = 0;
const subs = new Set<() => void>();

export function askTrip(id: string, k: TripIntent['k']) {
  cur = { id, k, n: ++n };
  subs.forEach((f) => f());
}
export const tripIntent = () => cur;
export function clearTripIntent(x: TripIntent) {
  if (cur !== x) return;
  cur = null;
  subs.forEach((f) => f());
}
export function onTripIntent(f: () => void) {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
}
