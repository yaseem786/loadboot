// bl_comp_0722 — truck or trailer? One reading of the NHTSA vPIC answer, shared by the CC COI review drawer
// (app/command-center/views/coiReview.js) and anything else that shows a VIN on a certificate.
// The server stores the reviewer's decision (coi_vehicles.unit_kind) and the decode the reviewer saw (coi_vehicles.decoded).
// Owner rule (17 Dec 2026): "Incomplete Vehicle" (a cab-chassis — box trucks are built on these) is NEVER taken as a
// truck on its own. vPIC only pre-picks when it says TRUCK or TRAILER outright; everything else is a hint the reviewer
// confirms with one tap.

const VPIC = 'https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/';
const cache = new Map();

const clean = (v) => {
  const s = String(v == null ? '' : v).trim();
  return !s || /^not applicable$/i.test(s) || s === '0' ? null : s;
};
const title = (s) => (s ? String(s).toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()) : s);

/** The fields we keep (also what goes to the server as coi_vehicles.decoded). null when vPIC could not read the VIN. */
export function pickDecoded(r) {
  if (!r || !clean(r.Make)) return null;
  return {
    make: clean(r.Make), model: clean(r.Model), year: clean(r.ModelYear),
    vehicle_type: clean(r.VehicleType), body_class: clean(r.BodyClass),
    trailer_type: clean(r.TrailerType), trailer_body_type: clean(r.TrailerBodyType),
    trailer_length: clean(r.TrailerLength), gvwr: clean(r.GVWR),
  };
}

/** Live decode, 8 s timeout, cached per page. Resolves to { decoded } or { error }. */
export function decodeVin(vin) {
  const v = String(vin || '').trim().toUpperCase();
  if (cache.has(v)) return cache.get(v);
  const p = (async () => {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const tm = ctl ? setTimeout(() => ctl.abort(), 8000) : null;
    try {
      const r = await fetch(VPIC + encodeURIComponent(v) + '?format=json', ctl ? { signal: ctl.signal } : undefined);
      const j = await r.json();
      const d = pickDecoded(j && j.Results && j.Results[0]);
      return d ? { decoded: d } : { error: 'NHTSA could not identify this VIN' };
    } catch (_) {
      cache.delete(v);
      return { error: 'NHTSA did not answer — decide from the certificate' };
    } finally { if (tm) clearTimeout(tm); }
  })();
  cache.set(v, p);
  return p;
}

/** { kind: 'truck'|'trailer'|null, sure: boolean, why: string } — sure only when vPIC says TRUCK or TRAILER outright. */
export function suggestKind(d) {
  if (!d) return { kind: null, sure: false, why: 'No NHTSA answer — decide from the certificate or an ID card.' };
  const vt = String(d.vehicle_type || '').toUpperCase();
  const body = String(d.body_class || '');
  if (vt === 'TRAILER') return { kind: 'trailer', sure: true, why: 'NHTSA: trailer.' };
  if (vt === 'TRUCK' || vt === 'TRUCK ') return { kind: 'truck', sure: true, why: 'NHTSA: truck.' };
  if (vt === 'INCOMPLETE VEHICLE') {
    if (/trailer/i.test(body)) return { kind: 'trailer', sure: false, why: 'NHTSA: incomplete vehicle on a trailer chassis — most likely a trailer. You decide.' };
    return { kind: 'truck', sure: false, why: 'NHTSA: incomplete vehicle (a cab-chassis — box trucks are built on these). Most likely a truck. You decide.' };
  }
  if (/MULTIPURPOSE|PASSENGER/.test(vt)) return { kind: 'truck', sure: false, why: 'NHTSA: ' + title(vt) + ' — a cargo van or pickup runs as the truck. You decide.' };
  return { kind: null, sure: false, why: vt ? 'NHTSA: ' + title(vt) + '. You decide.' : 'NHTSA did not say what this is. You decide.' };
}

/** "2017 Freightliner M2" */
export function vinName(d) {
  if (!d) return '';
  return [d.year, title(d.make), d.model && String(d.model).toUpperCase() === String(d.make || '').toUpperCase() ? null : d.model].filter(Boolean).join(' ');
}

/** "🚚 2017 Freightliner M2 · Truck"  /  "🔗 Great Dane Trailers · Trailer · Box/Van" */
export function vinLine(d, kind) {
  if (!d) return '';
  const k = kind === undefined ? suggestKind(d).kind : kind;   // null = not decided: no icon
  const tb = d.trailer_body_type ? String(d.trailer_body_type).replace(/^Box or Van Enclosed Trailer$/i, 'Box/Van').replace(/ Trailer$/i, '') : null;
  return (k === 'trailer' ? '🔗 ' : k === 'truck' ? '🚚 ' : '') + [vinName(d), title(d.vehicle_type), k === 'trailer' ? tb : (d.body_class && d.body_class !== 'Truck' ? d.body_class : null)].filter(Boolean).join(' · ');
}
