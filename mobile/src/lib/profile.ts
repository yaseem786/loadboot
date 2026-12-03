// My Profile (app/carrier/profile-view.js): the live FMCSA record read straight from FMCSA's public datasets on
// data.transportation.gov (census, insurance, inspections, crashes, units, violations), the totals the page prints,
// and the equipment_detail sorter from app/shared/ui/carrierDetail.js. Same datasets, same queries, same arithmetic.
import { keepLocal, peekLocal } from '@/lib/rcache';

const FBASE = 'https://data.transportation.gov/resource';
export const PTABS = ['General Information', 'Fleet', 'Insurance', 'Safety', 'Inspections', 'Violations', 'Crashes'];
export const BCATS = ['Unsafe Driving', 'Hours of Service', 'Vehicle Maintenance', 'Controlled Substances', 'Driver Fitness'];
export const LVL: Record<string, string> = { '1': 'Level I - Full', '2': 'Level II - Walk-Around', '3': 'Level III - Driver Only', '4': 'Level IV - Special', '5': 'Level V - Vehicle Only', '6': 'Level VI - Radioactive' };
export const CARGO: Record<string, string> = { crgo_genfreight: 'General Freight', crgo_household: 'Household Goods', crgo_metalsheet: 'Metal: Sheets/Coils', crgo_motorveh: 'Motor Vehicles', crgo_logpole: 'Logs/Poles/Lumber', crgo_bldgmat: 'Building Materials', crgo_machlrg: 'Machinery/Large', crgo_produce: 'Produce', crgo_liqgas: 'Liquids/Gases', crgo_intermodal: 'Intermodal', crgo_livestock: 'Livestock', crgo_grainfeed: 'Grain/Feed/Hay', crgo_chem: 'Chemicals', crgo_drybulk: 'Dry Bulk', crgo_coldfood: 'Refrigerated Food', crgo_beverages: 'Beverages', crgo_construct: 'Construction' };

type Row = Record<string, any>;
export type Fmcsa = { c: Row; ins: Row[]; insp: Row[]; crash: Row[]; units: Row[]; viol: Row[]; dot: string };

export const j = (v: unknown) => {
  const n = Number(v);
  return v != null && v !== '' && isFinite(n) ? n : 0;
};
/** FMCSA's YYYYMMDD → MM/DD/YYYY */
export const fd = (v: unknown) => {
  const s = String(v || '').trim();
  if (s.length < 8) return null;
  return s.slice(4, 6) + '/' + s.slice(6, 8) + '/' + s.slice(0, 4);
};
export const initials = (n: string) =>
  String(n || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => x[0])
    .join('')
    .toUpperCase();
export function basicOf(p: unknown) {
  const s = String(p || '').slice(0, 3);
  if (s === '392' || s === '397') return 'Unsafe Driving';
  if (s === '395' || s === '398') return 'Hours of Service';
  if (s === '391' || s === '383') return 'Driver Fitness';
  if (s === '382') return 'Controlled Substances';
  return 'Vehicle Maintenance';
}
export function vinYear(vin: string): number | '' {
  if (!vin || vin.length < 10) return '';
  const c = vin.charAt(9).toUpperCase();
  const m: Record<string, number> = { A: 2010, B: 2011, C: 2012, D: 2013, E: 2014, F: 2015, G: 2016, H: 2017, J: 2018, K: 2019, L: 2020, M: 2021, N: 2022, P: 2023, R: 2024, S: 2025, T: 2026 };
  if (m[c]) return m[c];
  if (/[1-9]/.test(c)) return 2000 + parseInt(c, 10);
  return '';
}

async function get(path: string): Promise<Row[] | null> {
  try {
    const r = await fetch(FBASE + '/' + encodeURI(path), { headers: { Accept: 'application/json' } });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

/** loadFmcsa(dot) — census first (no census row = no record), then the other four in parallel, then the violations */
export async function loadFmcsa(dotIn: string): Promise<Fmcsa | null> {
  const dot = String(dotIn).replace(/\D/g, '');
  if (!dot) return null;
  const pad = dot.padStart(8, '0');
  const census = await get('az4n-8mr2.json?dot_number=' + dot + '&$limit=1');
  const c = (census && census[0]) || null;
  if (!c) return null;
  const R = await Promise.all([
    get('qh9u-swkp.json?dot_number=' + pad + '&$order=effective_date DESC&$limit=6'),
    get('fx4q-ay7w.json?dot_number=' + dot + '&$order=insp_date DESC&$limit=120'),
    get('aayw-vxb3.json?dot_number=' + dot + '&$order=report_date DESC&$limit=40'),
    get('rbkj-cgst.json?dot_number=' + dot + '&$limit=120'),
  ]);
  const insp = R[1] || [];
  let viol: Row[] = [];
  if (insp.length) {
    const ids = insp.map((x) => "'" + x.inspection_id + "'").join(',');
    viol = (await get('876r-jsdb.json?$where=inspection_id in (' + ids + ')&$limit=300')) || [];
  }
  // kept on the phone in a trimmed shape (only the fields the page prints), so a revisit opens filled
  const pick = (rows: Row[], keys: string[]) => rows.map((r) => Object.fromEntries(keys.map((k) => [k, r[k]])));
  return {
    c,
    ins: pick(R[0] || [], ['name_company', 'max_cov_amount', 'policy_no', 'effective_date', 'mod_col_3']),
    insp: pick(insp, ['inspection_id', 'insp_date', 'insp_level_id', 'report_state', 'viol_total', 'oos_total', 'vehicle_oos_total', 'driver_oos_total']),
    crash: pick(R[2] || [], ['report_date', 'report_state', 'fatalities', 'injuries', 'tow_away']),
    units: pick(R[3] || [], ['vin', 'unit_type_desc', 'unit_make']),
    viol: pick(viol, ['inspection_id', 'part_no', 'out_of_service_indicator']),
    dot,
  };
}
const FKEY = (dot: string) => 'fmcsa:' + dot;
export const peekFmcsa = (dot: string) => (dot ? peekLocal<Fmcsa | null>(FKEY(dot)) : undefined);
export async function fmcsaCached(dot: string) {
  const D = await loadFmcsa(dot);
  if (D) keepLocal(FKEY(dot), D);
  return D;
}

export type Agg = { vehI: number; drvI: number; states: number; byCat: Record<string, { total: number; oos: number }>; vehRate: number; drvRate: number; totalViol: number; count: number };
export function agg(D: Fmcsa): Agg {
  const insp = D.insp || [];
  const viol = D.viol || [];
  let vehI = 0,
    drvI = 0,
    vehO = 0,
    drvO = 0;
  const st: Record<string, 1> = {};
  insp.forEach((x) => {
    const L = String(x.insp_level_id);
    if (L === '1' || L === '2' || L === '5') vehI++;
    if (L === '1' || L === '2' || L === '3') drvI++;
    if (j(x.vehicle_oos_total) > 0) vehO++;
    if (j(x.driver_oos_total) > 0) drvO++;
    if (x.report_state) st[x.report_state] = 1;
  });
  const byCat: Record<string, { total: number; oos: number }> = {};
  BCATS.forEach((b) => (byCat[b] = { total: 0, oos: 0 }));
  viol.forEach((v) => {
    const b = basicOf(v.part_no);
    if (!byCat[b]) byCat[b] = { total: 0, oos: 0 };
    byCat[b].total++;
    if (String(v.out_of_service_indicator || '').toUpperCase() === 'Y') byCat[b].oos++;
  });
  return { vehI, drvI, states: Object.keys(st).length, byCat, vehRate: vehI ? (100 * vehO) / vehI : 0, drvRate: drvI ? (100 * drvO) / drvI : 0, totalViol: viol.length, count: insp.length };
}

/** FMCSA li-public stores max_cov_amount in THOUSANDS of dollars: 1000 => $1,000,000 */
export const covTxt = (v: unknown) => {
  const n = Number(v);
  if (!n) return '—';
  return '$' + (n * 1000).toLocaleString() + (n >= 750 ? ' ✓' : ' ⚠ below federal minimum');
};
export const effTxt = (v: unknown) => {
  if (!v) return '—';
  const dt = new Date(String(v));
  return isNaN(dt.getTime()) ? String(v) : dt.toLocaleDateString();
};

// ---- the page's own derivations (renderMyProfile)
export type Badge = { tone: 'red' | 'gold' | 'ok' | 'gray'; label: string };
export function statusBadge(ov: Row): Badge {
  const stage = String(ov.onboarding_stage || '').toLowerCase();
  const approved = ['approved', 'active', 'completed'].includes(stage);
  if (String(ov.account_status || '') === 'paused') return { tone: 'red', label: '⏸ Account paused' };
  if (ov.poa_required) return { tone: 'gold', label: '📋 Plan of action required' };
  if (ov.compliance_ok && approved) return { tone: 'ok', label: '✓ VERIFIED' };
  if (ov.compliance_ok) return { tone: 'gold', label: 'Docs verified — approval pending' };
  if (['', 'not_started'].includes(stage)) return { tone: 'gray', label: 'Not submitted' };
  return { tone: 'gold', label: 'Under review' };
}
/** the Compliance chips: [ok, label] — or 'pending' for the banking "in review" pill */
export function complianceChips(comp: Row | null, prof: Row, pay: Row | null): [boolean | 'pending', string][] {
  const reqs: Row[] = (comp && comp.requirements) || [];
  const has = (re: RegExp) => reqs.some((r) => re.test(String(r.name || '')) && /valid|verified|approv|on file|active/i.test(String(r.status || '')));
  const isFactoring = String(prof.factoring_status || '') === 'yes';
  const cBank = !!(pay && pay.exists !== false && pay.bank_name && pay.verified === true);
  const cBankPending = !!(pay && pay.exists !== false && pay.bank_name && pay.verified !== true);
  const out: [boolean | 'pending', string][] = [
    [has(/insur|coi/i), 'COI'],
    [has(/w-?9/i), 'W-9'],
    [has(/agreement/i), 'Signed Agreement'],
    [has(/authorit|mc\/dot|operating/i), 'FMCSA Authority'],
  ];
  if (isFactoring) out.push([true, 'Factoring']);
  if (cBankPending) out.push(['pending', 'Banking — in review']);
  else if (cBank || !isFactoring) out.push([cBank, 'Banking']);
  return out;
}

// ---- equipmentDetailCard (shared/ui/carrierDetail.js), audience 'carrier'
const EQ_LABELS: Record<string, [string, string | null]> = {
  unit: ['Truck', null], vin: ['VIN', null], gvwr: ['GVWR', null], ownership: ['Ownership', null], driver: ['Driver', null], driver_licence: ['Driver licence', null],
  payload_lbs: ['Max payload', 'lb'], interior_length: ['Interior length', null], interior_length_in: ['Interior length', 'in'], interior_width_in: ['Interior width', 'in'],
  interior_height_in: ['Interior height', 'in'], liftgate: ['Liftgate', null], dock_high: ['Dock high', null], pallet_jack: ['Pallet jack', null], ramp: ['Ramp', null],
  pickup_zip: ['Pickup ZIP', null], rental_term: ['Rental term', null], rental_return: ['Rental return', null], note: ['Note', null],
};
const OPEN_RE = /\b(unanswered|unconfirmed|unknown|tbd|to confirm|not confirmed|still to|pending)\b/i;
const labelFor = (k: string) => {
  if (EQ_LABELS[k]) return EQ_LABELS[k][0];
  const s = String(k).replace(/_/g, ' ').replace(/\bin\b$/, '').replace(/\blbs\b/, 'lb').trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const unitFor = (k: string) => (EQ_LABELS[k] ? EQ_LABELS[k][1] : /_in$/.test(k) ? 'in' : /_lbs$/.test(k) ? 'lb' : /_miles$/.test(k) ? 'mi' : null);
export type EqFact = { label: string; text?: string; yes?: boolean };
/** null when there is nothing to show; facts (short values / Yes-No pills), blocks (long prose), open (still needed) */
export function eqDetail(detail: unknown): { facts: EqFact[]; blocks: { label: string; text: string }[]; open: string[] } | null {
  if (!detail || typeof detail !== 'object' || Array.isArray(detail)) return null;
  const d = detail as Row;
  const keys = Object.keys(d).filter((k) => d[k] != null && d[k] !== '');
  if (!keys.length) return null;
  const facts: EqFact[] = [];
  const blocks: { label: string; text: string }[] = [];
  const open: string[] = [];
  keys.forEach((k) => {
    const raw = d[k];
    const label = labelFor(k);
    if (typeof raw === 'boolean') return facts.push({ label, yes: raw });
    if (typeof raw === 'number') {
      const u = unitFor(k);
      return facts.push({ label, text: Number(raw).toLocaleString() + (u ? ' ' + u : '') });
    }
    const s = String(raw).trim();
    if (OPEN_RE.test(s)) return open.push(label);
    if (s.length > 110 || s.includes('\n')) return blocks.push({ label, text: s });
    const u = unitFor(k);
    facts.push({ label, text: s + (u && /^[\d.,]+$/.test(s) ? ' ' + u : '') });
  });
  return { facts, blocks, open };
}
