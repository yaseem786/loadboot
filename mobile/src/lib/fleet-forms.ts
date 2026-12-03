// The Fleet forms' switch: any screen opens "Add / Edit driver" or "Add / Edit truck",
// <FleetFormsHost /> (screens/fleet-forms.tsx) draws it over whatever is showing.
export type FleetReq = { n: number; k: 'driver' | 'truck'; row: any | null } | null;

let cur: FleetReq = null;
let seq = 0;
const subs = new Set<() => void>();
export const setFleetReq = (r: FleetReq) => {
  cur = r;
  subs.forEach((f) => f());
};
export const subscribeFleet = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
export const currentFleet = () => cur;

/** driverForm(d) in app/carrier/app.js :6626 */
export function openDriverForm(d?: any | null) {
  setFleetReq({ n: ++seq, k: 'driver', row: d || null });
}
/** truckForm(t) :6680 */
export function openTruckForm(t?: any | null) {
  setFleetReq({ n: ++seq, k: 'truck', row: t || null });
}

// the screens that show trucks / drivers redraw after a save
const savedSubs = new Set<() => void>();
export function onFleetSaved(f: () => void) {
  savedSubs.add(f);
  return () => {
    savedSubs.delete(f);
  };
}
export const afterFleetSave = () => savedSubs.forEach((f) => { try { f(); } catch {} });
