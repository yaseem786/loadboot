// The Fleet forms' switch: any screen opens "Add / Edit driver" or "Add / Edit truck",
// <FleetFormsHost /> (screens/fleet-forms.tsx) draws it over whatever is showing.
import { toast } from '@/components/toast';
import { rpc } from '@/lib/carrier';

/** `then` runs after a NEW driver / truck is saved, with its id (null if it could not be read): the sheet the carrier
 *  came from (Post your availability, the posting form) puts the driver on the truck and opens itself again. */
export type FleetThen = (id: string | null) => void;
export type FleetReq = { n: number; k: 'driver' | 'truck'; row: any | null; then?: FleetThen } | null;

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
export function openDriverForm(d?: any | null, then?: FleetThen) {
  setFleetReq({ n: ++seq, k: 'driver', row: d || null, then });
}
/**
 * A NEW truck is refused by the server until the certificate of insurance is verified (fleet_truck_coi_gate, LB004).
 * So "Add truck" reads the insurance status first and says what stands in the way, instead of letting the carrier
 * fill the whole form and lose it at Save. null = nothing in the way. coiTruckBlock in app/carrier/app.js is the twin.
 */
export function coiTruckBlock(comp: any): { title: string; msg: string } | null {
  const coi = ((comp && comp.requirements) || []).find((r: any) => r.doc_type === 'insurance');
  if (!coi) return null;
  const st = String(coi.status || 'missing').toLowerCase();
  const today = new Date().toISOString().slice(0, 10);
  const lapsed = st === 'expired' || (st === 'valid' && !!coi.expiry_date && String(coi.expiry_date).slice(0, 10) < today);
  if (st === 'valid' && !lapsed) return null;
  if (lapsed) return { title: 'Your insurance has expired', msg: 'Your certificate of insurance has expired. Upload the current one under Documents. You can add a truck as soon as we approve it.' };
  if (st === 'missing') return { title: 'Upload your insurance first', msg: 'We do not have your certificate of insurance yet. Upload it under Documents. We review it usually the same working day, and then you can add your truck.' };
  if (st === 'rejected') return { title: 'Your insurance was not accepted', msg: 'Your certificate of insurance was not accepted' + (coi.note ? ': ' + String(coi.note).replace(/[.\s]+$/, '') : '') + '. Upload a corrected one under Documents. You can add a truck as soon as we approve it.' };
  return { title: 'Your insurance is in review', msg: 'Your certificate of insurance is in review, usually the same working day. You can add your truck as soon as it is approved.' };
}

let coiAsking = false;
/** truckForm(t) :6680 */
export function openTruckForm(t?: any | null, then?: FleetThen) {
  const open = () => setFleetReq({ n: ++seq, k: 'truck', row: t || null, then });
  if (t && t.id) return open(); // editing a truck that is already on file
  if (coiAsking) return;
  coiAsking = true;
  rpc<any>('cc_pocket_compliance')
    .then((c) => c, () => null) // could not read it: open the form, the server still decides at Save
    .then((c) => {
      coiAsking = false;
      const b = coiTruckBlock(c);
      if (b) toast(b.msg, 'action', b.title);
      else open();
    });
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
