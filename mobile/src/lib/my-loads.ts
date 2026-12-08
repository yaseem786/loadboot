// My Loads — the pieces of loadTrips() (app/carrier/app.js :5750) that are not drawing:
// file uploads (shared/storage.js), the live-location watcher (:6367), the printable pages
// (shared/ui/printDoc.js) and a few formatters.
// Web → native: <input type=file> → expo-document-picker / expo-image-picker; navigator.geolocation →
// expo-location; window.open(printable) → expo-print (the phone's own print / save-as-PDF page).
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import * as Print from 'expo-print';

import { toast } from '@/components/toast';
import { rpc } from '@/lib/carrier';
import { supabase } from '@/lib/supabase';
import { getActive, gpsRunning } from '@/lib/trip-task';

export type Trip = Record<string, any>;
export type Picked = { uri: string; name: string; size: number; type: string };

export const isActive = (t: Trip) => t.status === 'planned' || t.status === 'dispatched' || t.status === 'in_transit';
export const fmtT = (x?: string | null) => (x ? new Date(x).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : null);
export const podBytes = (n: number) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
export const errMsg = (e: unknown, fallback: string): string => String((e && (e as Error).message) || fallback);

// ---------- files (shared/storage.js :57, :144) ----------
const POD_OK = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const EXT: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const rand = () => Math.random().toString(36).slice(2, 10);

/** The same checks the web's picker runs; returns the sentence to show, or '' when the file is fine. */
export function fileProblem(f: Picked) {
  if (!POD_OK.includes(f.type)) return 'Unsupported file type. Allowed: PDF, JPG, PNG, WEBP.';
  if (f.size <= 0) return 'That file is empty.';
  if (f.size > 10 * 1024 * 1024) return 'File is too large (' + podBytes(f.size) + '). Maximum is 10 MB.';
  return '';
}

const typeOf = (name: string, mime?: string | null) => {
  if (mime && POD_OK.includes(mime)) return mime;
  const ext = (name.split('.').pop() || '').toLowerCase();
  return ext === 'pdf' ? 'application/pdf' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : mime || '';
};
const sizeOf = (uri: string, given?: number | null) => {
  if (given) return given;
  try {
    return new File(uri).size ?? 0;
  } catch {
    return 0;
  }
};

/** "click to choose" — a PDF or a picture from the phone */
export async function pickFile(): Promise<Picked | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: POD_OK, copyToCacheDirectory: true, multiple: false });
  if (r.canceled || !r.assets || !r.assets[0]) return null;
  const a = r.assets[0];
  return { uri: a.uri, name: a.name, size: sizeOf(a.uri, a.size), type: typeOf(a.name, a.mimeType) };
}

/** <input type=file accept="image/*" capture> — one photo from the camera */
export async function takePhoto(): Promise<Picked | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) throw new Error('Allow the camera for LoadBoot in your phone settings, then try again.');
  const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.6 });
  if (r.canceled || !r.assets || !r.assets[0]) return null;
  const a = r.assets[0];
  const name = a.fileName || 'photo-' + Date.now() + '.jpg';
  return { uri: a.uri, name, size: sizeOf(a.uri, a.fileSize), type: typeOf(name, a.mimeType || 'image/jpeg') };
}

/** imagesToPdf (shared/ux.js) — the photos become the pages of one PDF */
export async function photosToPdf(photos: Picked[]): Promise<Picked> {
  const pages = await Promise.all(photos.map(async (ph) => 'data:' + (ph.type || 'image/jpeg') + ';base64,' + (await new File(ph.uri).base64())));
  const html =
    '<!doctype html><html><head><meta charset="utf-8"><style>@page{margin:0}body{margin:0}div{page-break-after:always;width:100vw;height:100vh;display:flex;align-items:center;justify-content:center}div:last-child{page-break-after:auto}img{max-width:100%;max-height:100%}</style></head><body>' +
    pages.map((src) => '<div><img src="' + src + '"></div>').join('') +
    '</body></html>';
  const { uri } = await Print.printToFileAsync({ html });
  return { uri, name: 'POD-scan-' + Date.now() + '.pdf', size: sizeOf(uri), type: 'application/pdf' };
}

async function put(f: Picked, path: (uid: string, ext: string) => string) {
  if (!f) throw new Error('No file selected.');
  if (!POD_OK.includes(f.type)) throw new Error('Unsupported file type. Allowed: PDF, JPG, PNG, WEBP.');
  if (f.size <= 0) throw new Error('That file is empty.');
  if (f.size > 10 * 1024 * 1024) throw new Error('File is larger than 10 MB.');
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user) throw new Error('Please sign in again.');
  const p = path(user.id, EXT[f.type] || 'bin');
  const body = await new File(f.uri).arrayBuffer();
  const { error } = await supabase.storage.from('documents').upload(p, body, { contentType: f.type, upsert: false });
  if (error) throw new Error(error.message || 'Upload failed.');
  return { path: p, fileName: f.name, contentType: f.type, size: f.size };
}
/** uploadPodDocument — {uid}/pod/{trip}/… (the server re-checks the path) */
export const uploadPodFile = (f: Picked, trip: string) => put(f, (uid, ext) => `${uid}/pod/${trip}/${Date.now()}-${rand()}.${ext}`);
/** uploadTripDoc — {uid}/tripdoc/{trip}/{kind}-… */
export const uploadTripDocFile = (f: Picked, trip: string, kind: string) => put(f, (uid, ext) => `${uid}/tripdoc/${trip}/${kind}-${Date.now()}-${rand()}.${ext}`);

// ---------- location (app.js :189, :6367–6435) ----------
const notDriving = new Set<string>(); // trips where the server said: the assigned driver's phone reports the truck
let watch: Location.LocationSubscription | null = null;
let watchTrip: string | null = null;
const WATCH_EVERY_MS = 15_000;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
export const onLive = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
/** the trip this phone is sending positions for from this screen (null = none) */
export const liveTrip = () => watchTrip;
export const forgetNotDriving = (trip: string) => notDriving.delete(trip);

export async function postLoc(trip: string, lat: number, lng: number, label: string) {
  if (notDriving.has(trip)) return false;
  try {
    await rpc('cc_pocket_post_location', { p_trip: trip, p_lat: lat, p_lng: lng, p_label: label });
    return true;
  } catch (e) {
    const m = errMsg(e, '');
    if (/their phone reports the truck|owner marked this load as driven by them/i.test(m)) {
      notDriving.add(trip);
      stopLive(trip);
      toast(m, 'action', /owner marked/i.test(m) ? 'Owner is driving this load' : 'Tracking is on the driver’s phone');
    }
    return false;
  }
}

export function stopLive(trip?: string | null) {
  if (watch && (trip == null || trip === watchTrip)) {
    try {
      watch.remove();
    } catch {}
    watch = null;
    watchTrip = null;
    emit();
  }
}

async function startWatch(trip: string) {
  stopLive();
  watchTrip = trip;
  // `timeInterval` is Android only (expo-location types): an iPhone hands over a fix about every
  // second, so the 15 seconds are also kept here.
  let sentAt = Date.now(); // the caller has just posted the first position itself
  watch = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: WATCH_EVERY_MS, distanceInterval: 0 }, (p) => {
    const now = Date.now();
    if (now - sentAt < WATCH_EVERY_MS - 1000) return;
    sentAt = now;
    postLoc(trip, p.coords.latitude, p.coords.longitude, 'portal');
  });
  if (watchTrip !== trip) {
    // stopped (or moved to another trip) while the watcher was starting
    try {
      watch.remove();
    } catch {}
    return;
  }
  emit();
}

/** Is the trip map's own background GPS already reporting this trip? Then this screen adds nothing. */
async function mapHasIt(trip: string) {
  try {
    const a = await getActive();
    return !!a && a.id === trip && a.phase !== 'done' && (await gpsRunning());
  } catch {
    return false;
  }
}

/**
 * ensureLiveLoc — tracking starts by itself with an active trip. Unlike the web it never raises the
 * phone's permission question here: it runs only where location is already allowed.
 */
export async function ensureLive(trip: string) {
  if (watch && watchTrip === trip) return;
  try {
    if (await mapHasIt(trip)) return;
    const perm = await Location.getForegroundPermissionsAsync();
    if (!perm.granted) return;
    const pos = (await Location.getLastKnownPositionAsync({ maxAge: 60000 }).catch(() => null)) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    await rpc('cc_pocket_set_consent', { p_trip: trip, p_consent: true }).catch(() => {});
    await postLoc(trip, pos.coords.latitude, pos.coords.longitude, 'portal');
    if (notDriving.has(trip)) return;
    await startWatch(trip);
    toast('Live tracking started automatically — it stays on until delivery (required by the rate confirmation).', 'success', '🛰 Tracking ON');
  } catch {}
}

/** toggleLiveLoc — returns the words for the button when it could not start */
export async function toggleLive(trip: string): Promise<string | null> {
  if (watch && watchTrip === trip) {
    stopLive(trip);
    return null;
  }
  const perm = await Location.requestForegroundPermissionsAsync().catch(() => null);
  if (!perm || !perm.granted) return 'Permission denied';
  try {
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    await rpc('cc_pocket_set_consent', { p_trip: trip, p_consent: true }).catch(() => {});
    await postLoc(trip, pos.coords.latitude, pos.coords.longitude, 'portal');
    await startWatch(trip);
    return null;
  } catch {
    return 'GPS not available';
  }
}

/** one fresh position, asking the phone for permission if needed (share location, arrive check-ins) */
export async function hereNow(): Promise<{ lat: number; lng: number } | 'denied' | 'none'> {
  const perm = await Location.requestForegroundPermissionsAsync().catch(() => null);
  if (!perm || !perm.granted) return 'denied';
  try {
    const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    return { lat: p.coords.latitude, lng: p.coords.longitude };
  } catch {
    return 'none';
  }
}

// ---------- printable pages (shared/ui/printDoc.js :67, :168) ----------
export type Section = { h?: string; rows?: [string, unknown][]; note?: string };
const esc = (v: unknown) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const moneyDoc = (v: unknown) => '$' + (Number(v) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });

export async function openPrintable(title: string, sub: string, sections: Section[]) {
  const row = (k: unknown, v: unknown) => `<tr><td class="k">${esc(k)}</td><td class="v">${v == null || v === '' ? '—' : esc(v)}</td></tr>`;
  const body = (sections || [])
    .map((s) => (s.h ? '<h1>' + esc(s.h) + '</h1>' : '') + (s.rows && s.rows.length ? '<table>' + s.rows.map((r) => row(r[0], r[1])).join('') + '</table>' : '') + (s.note ? '<div class="terms">' + esc(s.note) + '</div>' : ''))
    .join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
    *{box-sizing:border-box} body{font-family:Arial,Helvetica,sans-serif;color:#10223B;margin:0;padding:40px;max-width:760px}
    .head{display:flex;justify-content:space-between;align-items:center;background:#10223B;color:#fff;padding:20px 24px;border-radius:14px;margin-bottom:20px;-webkit-print-color-adjust:exact}
    .brand{font-size:24px;font-weight:800;letter-spacing:-.5px}.brand b{color:#4ea6f9}
    h1{font-size:18px;margin:18px 0 2px} table{width:100%;border-collapse:collapse;margin:8px 0 18px}
    td{padding:9px 4px;border-bottom:1px solid #eef2f7;font-size:14px}.k{color:#64748b;width:38%}.v{font-weight:600}
    .terms{color:#475569;font-size:12px;border-top:1px solid #eef2f7;padding-top:12px;margin-top:8px}
    .pill{display:inline-block;background:rgba(255,255,255,.16);color:#fff;border-radius:20px;padding:5px 13px;font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase}
  </style></head><body><div class="head"><div class="brand">Load<b>Boot</b></div><div class="pill">${esc(sub)}</div></div>${body}</body></html>`;
  try {
    await Print.printAsync({ html });
  } catch (e) {
    // closing the phone's print page is not an error worth a message
    if (!/cancel|dismiss|did not complete/i.test(errMsg(e, ''))) toast(errMsg(e, 'Could not open the PDF.'), 'urgent');
  }
}

export function printDispatchSheet(d0: any) {
  const d = d0 || {};
  const pk = d.pickup || {}, dl = d.delivery || {}, dr = d.driver || {}, det = d.detention || {};
  return openPrintable('Dispatch Sheet', 'DISPATCH SHEET', [
    { h: 'Load ' + (d.load_ref || d.load_id || d.reference || ''), rows: [['Rate', moneyDoc(d.agreed_rate != null ? d.agreed_rate : d.rate || 0)], ['Loaded miles', d.miles != null ? d.miles : '—'], ['RPM', d.loaded_rpm != null ? '$' + d.loaded_rpm + '/mi' : '—'], ['Equipment', d.equipment || '—'], ['Commodity', d.commodity || '—']] },
    { h: 'Pickup', rows: [['Location', pk.address || pk.city || '—'], ['Window', pk.window || pk.date || '—'], ['Number / ref', pk.number || pk.ref || '—']] },
    { h: 'Delivery', rows: [['Location', dl.address || dl.city || '—'], ['Window', dl.window || dl.date || '—'], ['Number / ref', dl.number || dl.ref || '—']] },
    { h: 'Driver & equipment', rows: [['Driver', dr.name || '—'], ['Phone', dr.phone || '—'], ['Truck #', d.truck_no || '—'], ['Trailer #', d.trailer_no || '—']] },
    { h: 'Terms', rows: [['Detention', det.rate_per_hr != null ? '$' + det.rate_per_hr + '/hr after ' + (det.free_hours || 0) + 'h' : '—'], ['Lumper', d.lumper_process || '—'], ['POD', d.pod_instructions || '—']] },
    { note: d.notes || d.instructions || 'Drive safe. Contact dispatch with any issues or delays.' },
  ]);
}

/** jr() :6050 — any jsonb value as one readable line (objects / arrays flattened one level) */
export function jr(v: any): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v !== 'object') return String(v);
  if (Array.isArray(v)) return v.map((x) => (typeof x === 'object' && x ? Object.entries(x).map(([k2, v2]) => k2 + ': ' + jr(v2)).join(' · ') : String(x))).join('  |  ') || '—';
  return Object.entries(v).map(([k2, v2]) => k2.replace(/_/g, ' ') + ': ' + jr(v2)).join(' · ');
}
