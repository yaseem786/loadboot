// Turn-by-turn for the trip map (web: app/carrier/trip-map.js buildNav / navTick): the road from where the truck is
// to the stop it is heading to, with OSRM's manoeuvres, up to two other roads, and where the truck is on that road.
// No React and no phone modules here, so the sums can be run on their own (tools/nav-check.mjs).
//
// Two things differ from the web on purpose:
//  - the web passes a manoeuvre when a fix lands within 32 m of it; at highway speed fixes are further apart than
//    that, so here the truck is placed ON the road line and every manoeuvre behind it counts as passed;
//  - "off the road" is measured to the line itself, not to 60 sample points of it.

import { osrm, type LngLat, type Route } from './trips';

export type Step = { at: LngLat; type: string; mod: string; name: string; /** metres from the start of the line */ along: number; /** seconds of driving after this manoeuvre */ dur: number };
export type NavRoute = Route & { steps: Step[]; /** metres from the start, per point of the line */ cum: number[] };

const R = Math.PI / 180;
/** metres between two points, flat-earth: exact enough over the few hundred metres it is used for, and cheap */
const flat = (a: LngLat, b: LngLat) => {
  const x = (b[0] - a[0]) * R * Math.cos(((a[1] + b[1]) / 2) * R) * 6371000;
  const y = (b[1] - a[1]) * R * 6371000;
  return Math.sqrt(x * x + y * y);
};

export function parseRoute(rt: any): NavRoute | null {
  const line = rt?.geometry?.coordinates as LngLat[] | undefined;
  if (!line?.length) return null;
  const cum = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + flat(line[i - 1], line[i]));
  const steps: Step[] = [];
  let from = 0; // manoeuvres come in driving order: look for each one from the last one on
  for (const leg of rt.legs ?? [])
    for (const st of leg.steps ?? []) {
      const m = st.maneuver;
      if (!m?.location || m.type === 'depart') continue;
      let best = from, bd = Infinity;
      for (let i = from; i < line.length; i++) {
        const d = flat(line[i], m.location);
        if (d < bd) { bd = d; best = i; }
        if (d < 1) break;
      }
      from = best;
      steps.push({ at: m.location, type: m.type, mod: m.modifier || '', name: st.name || '', along: cum[best], dur: st.duration || 0 });
    }
  return { line, km: rt.distance / 1000, min: Math.round(rt.duration / 60), steps, cum };
}

/** The roads from a to b, best first (up to two others); [] when no server answers. */
export async function navRoutes(a: LngLat, b: LngLat): Promise<NavRoute[]> {
  const j = await osrm(a, b, '&steps=true&alternatives=2');
  return ((j?.routes as any[]) ?? []).map(parseRoute).filter(Boolean) as NavRoute[];
}

/** Where a point sits on the line: metres from the start along it, and metres off it. */
export function place(rt: NavRoute, me: LngLat): { along: number; off: number } {
  const { line, cum } = rt;
  if (line.length === 1) return { along: 0, off: flat(line[0], me) };
  const k = Math.cos(me[1] * R) * R * 6371000, ky = R * 6371000;
  let off = Infinity, along = 0;
  for (let i = 1; i < line.length; i++) {
    const ax = (line[i - 1][0] - me[0]) * k, ay = (line[i - 1][1] - me[1]) * ky;
    const bx = (line[i][0] - me[0]) * k, by = (line[i][1] - me[1]) * ky;
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
    const px = ax + t * dx, py = ay + t * dy, d = Math.sqrt(px * px + py * py);
    if (d < off) { off = d; along = cum[i - 1] + t * (cum[i] - cum[i - 1]); }
  }
  return { along, off };
}

export type NavView = { idx: number; step: Step; next: Step | null; /** metres of road to the manoeuvre */ dist: number; /** metres off the line */ off: number; /** minutes and metres left to the stop */ min: number; left: number };

/** The manoeuvre ahead of the truck; null when the road has none left. */
export function navView(rt: NavRoute, me: LngLat): NavView | null {
  if (!rt.steps.length) return null;
  const { along, off } = place(rt, me);
  let idx = rt.steps.findIndex((s) => s.along > along + 12);
  if (idx < 0) idx = rt.steps.length - 1; // only "arrive" is left
  const step = rt.steps[idx];
  const total = rt.cum[rt.cum.length - 1] || 1;
  const left = Math.max(0, total - along);
  return { idx, step, next: rt.steps[idx + 1] ?? null, dist: Math.max(0, step.along - along), off, min: Math.max(1, Math.round((rt.min * left) / total)), left };
}

/** past this many metres off the line (on two fixes running) the truck took another road */
export const OFF_ROUTE_M = 100;

// ---- the words and arrows (trip-map.js TURN_TXT / TURN_ICON / TURN_SVG) ----
export const turnText = (type: string, mod: string, name: string) => {
  const road = name ? ' onto ' + name : '';
  if (type === 'arrive') return 'Arrive at your stop';
  if (type === 'roundabout' || type === 'rotary') return 'Take the roundabout' + road;
  if (/uturn/.test(mod)) return 'Make a U-turn';
  if (mod) return 'Turn ' + mod + road;
  return 'Continue' + road;
};
export const turnIcon = (type: string, mod: string) => {
  if (type === 'arrive') return '🏁';
  if (type === 'roundabout' || type === 'rotary') return '↻';
  if (/uturn/.test(mod)) return '⮌';
  if (/left/.test(mod)) return /slight/.test(mod) ? '⬉' : '⬅';
  if (/right/.test(mod)) return /slight/.test(mod) ? '⬈' : '➡';
  return '⬆';
};
/** the banner's arrow, as an SVG path in a 36 box (null: the flag / the roundabout are drawn apart) */
export const turnPath = (type: string, mod: string): string | null => {
  if (type === 'arrive' || type === 'roundabout' || type === 'rotary') return null;
  if (/uturn/.test(mod)) return 'M12 30 V14 a6 6 0 0 1 12 0 V26 M18 22 L24 29 L30 22';
  if (/slight left/.test(mod)) return 'M22 30 V18 L12 8 M12 17 V8 H21';
  if (/slight right/.test(mod)) return 'M14 30 V18 L24 8 M24 17 V8 H15';
  if (/left/.test(mod)) return 'M26 30 V18 a4 4 0 0 0 -4 -4 H8 M14 8 L8 14 L14 20';
  if (/right/.test(mod)) return 'M10 30 V18 a4 4 0 0 1 4 -4 H28 M22 8 L28 14 L22 20';
  return 'M18 30 V8 M10 15 L18 7 L26 15';
};
/** a distance as the voice says it — feet and miles, as the rest of this screen */
export const sayDist = (m: number) => {
  const mi = m / 1609.34;
  if (mi >= 0.95) return mi < 1.5 ? '1 mile' : `${Math.round(mi)} miles`;
  if (mi >= 0.4) return 'half a mile';
  if (mi >= 0.2) return 'a quarter mile';
  return `${Math.max(100, Math.round(m / 0.3048 / 100) * 100)} feet`;
};
