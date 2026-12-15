// Onboarding — the data side of loadOnboarding() in app/carrier/app.js (:9003): the wizard's answers, the server calls
// each "Save & continue" makes, and the progress figure (lbOnboardingPct :8917, also on the dashboard hero).
import { rpc } from '@/lib/carrier';
import { listDocuments } from '@/lib/documents';

export const EQUIP = ['Dry Van', 'Reefer', 'Flatbed', 'Step Deck', 'Hotshot', 'Power Only', 'Box Truck', 'Cargo Van', 'Sprinter Van', 'Conestoga', 'Tanker', 'Car Hauler'];
export const STEPS = ['Company & authority', 'Operation & equipment', 'Factoring & payment', 'Dispatch preferences', 'Documents', 'Review & submit'];
// the web's <datalist id="lb-factors">, offered when the carrier asks us to recommend a factor
export const FACTORS = ['RTS Financial', 'Triumph Business Capital', 'OTR Solutions', 'Apex Capital', 'TAFS (Transport Alliance Funding)', 'eCapital Freight Factoring', 'Riviera Finance', 'TCI Business Capital', 'Porter Freight Funding', 'Thunder Funding', 'Phoenix Capital Group', 'Compass Funding Solutions', 'Great Plains Transportation Services', 'England Carrier Services', 'Love’s Financial', 'WEX Fleet One Factoring', 'Bobtail', 'Denim', 'CoreFund Capital', 'Steelhead Finance', 'Saint John Capital', 'FreightWaves Ratings partner — other'];

export type Prof = {
  company: string; contact_name: string; phone: string; mc: string; dot: string; home_base: string; radius_miles: string; equipment_types: string[];
  truck_count: string; owner_drives: string; hazmat: boolean; weekend_ok: boolean | null; factoring_status: string; factoring_company: string;
  contact_method: string; whatsapp: string; legal_owner_name: string; bank_name: string; account_title: string; account_number: string; routing_number: string;
  fr_title: string; fr_bank: string; fr_account: string; fr_routing: string; fr_email: string; fr_advance: string; fr_fee: string; fr_days: string;
  noa_uploaded?: boolean; noa_path?: string | null;
};
export type Prefs = { min_rpm: string; preferred_equipment: string; preferred_lanes: string; max_deadhead_miles: string; home_base: string; haul_types: string[] };

const str = (v: unknown) => (v == null ? '' : String(v));
export function profOf(p: Record<string, any> | null): Prof {
  p = p || {};
  return {
    company: str(p.company), contact_name: str(p.contact_name), phone: str(p.phone), mc: str(p.mc), dot: str(p.dot), home_base: str(p.home_base), radius_miles: str(p.radius_miles),
    equipment_types: Array.isArray(p.equipment_types) ? p.equipment_types.slice() : [], truck_count: str(p.truck_count), owner_drives: str(p.owner_drives), hazmat: !!p.hazmat,
    weekend_ok: p.weekend_ok === true || p.weekend_ok === false ? p.weekend_ok : null, factoring_status: str(p.factoring_status), factoring_company: str(p.factoring_company),
    contact_method: str(p.contact_method), whatsapp: str(p.whatsapp), legal_owner_name: str(p.legal_owner_name), bank_name: '', account_title: '', account_number: '', routing_number: '',
    fr_title: '', fr_bank: '', fr_account: '', fr_routing: '', fr_email: '', fr_advance: '', fr_fee: '', fr_days: '30',
  };
}
export function prefsOf(dp: Record<string, any> | null): Prefs {
  dp = dp || {};
  return { min_rpm: str(dp.min_rpm || ''), preferred_equipment: (dp.preferred_equipment || []).join(', '), preferred_lanes: (dp.preferred_lanes || []).join(', '), max_deadhead_miles: str(dp.max_deadhead_miles || ''), home_base: str(dp.home_base || ''), haul_types: (dp.haul_types || []).slice() };
}

/** lbOnboardingPct — signup 2 + wizard 6 + every mandatory requirement approved */
export function onboardingPct(pr: any, comp: any) {
  pr = pr || {};
  const signup = [pr.company, pr.contact_name];
  const wizard = [pr.phone, pr.mc || pr.dot, pr.home_base, (pr.equipment_types || []).length ? '1' : '', pr.truck_count, pr.factoring_status];
  const mand = ((comp && comp.requirements) || []).filter((r: any) => r.mandatory);
  const filled = (a: any[]) => a.filter((v) => v != null && String(v).trim() !== '').length;
  const wizardDone = filled(wizard);
  const docsDone = mand.filter((r: any) => String(r.status || '').toLowerCase() === 'valid').length;
  const steps = signup.length + wizard.length + mand.length;
  return { pct: steps ? Math.round(((filled(signup) + wizardDone + docsDone) / steps) * 100) : 0, started: wizardDone + docsDone > 0 };
}

/** onboarding stages that mean "the application is with us" (dashboard.tsx obSubmitted) */
export const ONB_SUBMITTED = ['submitted', 'in_review', 'review', 'compliance_check', 'changes_requested'];

/** The first step that still has a required answer open (5 = Review) — where the wizard opens when no step was asked for.
 * The bank details are not read back into the wizard, so step 3 counts as answered when a payment profile is on file.
 * Step 1 only counts once an equipment type is chosen: sign-up already fills the company and the MC/DOT, and the FMCSA
 * check on that step must not be skipped. Web twin: resumeStep() in loadOnboarding() (app/carrier/app.js). */
export function resumeStep(f: Prof, dpf: Prefs, comp: any, pay: any): number {
  const paid = !!(pay && pay.exists !== false && (pay.bank_name || pay.account_last4 || pay.factoring_company || (pay.factor_remit && pay.factor_remit.bank_name)));
  let at = 5;
  for (let i = 0; i < 5; i++)
    if (missOf(i, f, dpf, comp).length && !(i === 2 && paid)) {
      at = i;
      break;
    }
  return at === 1 && !f.equipment_types.length ? 0 : at;
}

/** sessionStorage 'lb:onb:jump' — another screen asks the wizard to open on a given step (4 = Documents) */
export const ONB_JUMP: { v: number | null } = { v: null };
export const onbJump = (n: number | null) => {
  ONB_JUMP.v = n;
};

/** pocketSaveProfile → update_my_carrier_profile (every argument sent, as shared/api.js :1199 does) */
export function saveProfile(f: Prof, dpf?: Prefs | null) {
  const num = (v?: string) => (v && !isNaN(Number(v)) && Number(v) > 0 ? Number(v) : null);
  return rpc('update_my_carrier_profile', {
    p_company: f.company, p_contact_name: f.contact_name, p_phone: f.phone, p_mc: f.mc, p_dot: f.dot, p_truck_count: f.truck_count, p_home_base: f.home_base,
    p_radius_miles: f.radius_miles ? Number(f.radius_miles) : null, p_equipment_types: f.equipment_types.length ? f.equipment_types : null, p_min_rpm: num(dpf?.min_rpm), p_max_deadhead: num(dpf?.max_deadhead_miles),
    p_avoid_states: null, p_weekend_ok: f.weekend_ok === true || f.weekend_ok === false ? f.weekend_ok : null, p_hazmat: !!f.hazmat, p_owner_drives: f.owner_drives || null,
    p_contact_method: f.contact_method, p_whatsapp: f.whatsapp, p_factoring_status: f.factoring_status, p_factoring_company: f.factoring_company,
  });
}

/** savePrefsStep — the three required preferences, else an Error naming what is missing */
export async function savePrefs(dpf: Prefs, f: Prof) {
  const missing: string[] = [];
  if (!dpf.min_rpm || isNaN(Number(dpf.min_rpm)) || Number(dpf.min_rpm) <= 0) missing.push('minimum rate ($/mi)');
  // equipment is asked once, in step 2; dispatch prefs take the same list
  const eq = f.equipment_types.length ? f.equipment_types.slice() : dpf.preferred_equipment.split(',').map((x) => x.trim()).filter(Boolean);
  // the old "Texas" chip saved the word; the matcher reads TX
  const ln = Array.from(new Set(dpf.preferred_lanes.split(',').map((x) => x.trim()).filter(Boolean).map((x) => (x === 'Texas' ? 'TX' : x))));
  if (!eq.length) missing.push('preferred equipment');
  if (!ln.length) missing.push('preferred lanes / regions');
  if (missing.length) throw new Error('Required: ' + missing.join(', ') + '.');
  await rpc('cc_set_dispatch_prefs', { p: { min_rpm: dpf.min_rpm, preferred_equipment: eq, preferred_lanes: ln, max_deadhead_miles: dpf.max_deadhead_miles || null, home_base: (f.home_base || dpf.home_base || '').trim() || null, haul_types: dpf.haul_types || [] } });
}

/**
 * The required answers of a step that are still empty (web twin: missOf() in loadOnboarding(), app/carrier/app.js).
 * A refused Continue paints these red. Keys are field names; a missing required document is "doc:<type>".
 */
export function missOf(st: number, f: Prof, dpf: Prefs, comp: any): string[] {
  const s = (v: unknown) => String(v == null ? '' : v).trim();
  const m: string[] = [];
  if (st === 0) {
    if (!s(f.mc) && !s(f.dot)) m.push('mc', 'dot');
    else if (!s(f.company)) m.push('company');
    if (!s(f.contact_name)) m.push('contact_name');
  }
  if (st === 1) {
    if (!s(f.home_base)) m.push('home_base');
    if (!s(f.truck_count) || Number(f.truck_count) < 1) m.push('truck_count');
    if (!f.equipment_types.length) m.push('equipment_types');
  }
  if (st === 2) {
    const need = (ks: (keyof Prof)[]) => ks.forEach((k) => { if (!s(f[k])) m.push(k); });
    if (isFactoring(f.factoring_status)) {
      need(['factoring_company', 'fr_title', 'fr_bank', 'fr_account']);
      if (!f.noa_uploaded) m.push('noa');
    }
    if (!isFactoring(f.factoring_status) || f.factoring_status === 'mixed') {
      need(['bank_name', 'account_title', 'account_number', 'routing_number']);
      if (s(f.routing_number) && !/^\d{9}$/.test(s(f.routing_number).replace(/[\s-]/g, ''))) m.push('routing_number');
      if (!s(f.legal_owner_name)) m.push('legal_owner_name');
    }
  }
  if (st === 3) {
    if (!dpf.min_rpm || isNaN(Number(dpf.min_rpm)) || Number(dpf.min_rpm) <= 0) m.push('min_rpm');
    if (!s(dpf.preferred_lanes).replace(/[,\s]/g, '')) m.push('preferred_lanes');
  }
  if (st === 4) {
    for (const r of (comp && comp.requirements) || []) if (r.mandatory && r.doc_type && ['missing', 'expired', 'rejected'].includes(String(r.status || 'missing').toLowerCase())) m.push('doc:' + r.doc_type);
    if (isFactoring(f.factoring_status) && !f.noa_uploaded) m.push('doc:noa');
  }
  return m;
}

/** factoring chosen: 'yes' = every broker pays the factor, 'mixed' = some brokers factor, some pay direct (bl_pay_0669) */
export const isFactoring = (fs: string) => fs === 'yes' || fs === 'mixed';
/** the carrier's newest live NOA letter (the same rule as app_private.org_noa_document: pending or approved) */
export async function hasNoa(): Promise<boolean> {
  const d = await listDocuments().catch(() => [] as Awaited<ReturnType<typeof listDocuments>>);
  return (d || []).some((x) => x.type === 'noa' && ['pending', 'approved'].includes(String(x.status || '')));
}
/** the NOA as a Documents-checklist row, for a carrier who chose factoring (it is not a compliance requirement on the server) */
export function noaReq(docs: { type: string; status: string }[] | null) {
  const d = (docs || []).find((x) => x.type === 'noa' && String(x.status || '') !== 'superseded');
  const s = String((d && d.status) || '');
  return { name: 'Factoring NOA (Notice of assignment)', doc_type: 'noa', mandatory: true, status: s === 'approved' ? 'valid' : s === 'pending' ? 'pending' : s === 'rejected' ? 'rejected' : 'missing' };
}

type Say = (msg: string, tone: string, title: string) => void;
/**
 * saveBankStep — the payout bank (cc_set_my_payment_profile), then the factoring filing (carrier_factoring_set).
 * bl_pay_0669: factoring needs the NOA letter; "mixed" needs the carrier's own bank saved FIRST (direct brokers pay there);
 * a refused factoring filing stops onboarding (it used to be a warning). Bank and remit-to are not read back into the
 * wizard, so a step whose filing / bank is already on file and was left blank is not filed again.
 * Web twin: saveBankStep() in loadOnboarding() (app/carrier/app.js).
 */
export async function saveBank(f: Prof, say: Say) {
  const fs = f.factoring_status;
  const factoring = isFactoring(fs);
  const mode = fs === 'mixed' ? 'mixed' : 'all';
  const pay = await rpc<any>('cc_my_payment_profile').catch(() => null);
  const filed = !!(pay && pay.exists !== false && pay.factoring_noa && ['pending', 'verified'].includes(String(pay.noa_status || '')));
  const bankOnFile = !!(pay && pay.has_own_bank);
  const typedRemit = !!(f.fr_title.trim() || f.fr_bank.trim() || f.fr_account.trim());
  const allBank = f.bank_name && f.account_title && f.account_number && f.routing_number;
  const someBank = f.bank_name || f.account_title || f.account_number || f.routing_number;
  if (factoring) {
    if (!f.factoring_company.trim() && !filed) throw new Error('Please enter your factoring company name.');
    if (!filed || typedRemit) {
      if (!f.fr_title.trim() || !f.fr_bank.trim()) throw new Error('Add your factor’s remit-to payee name and bank — that is what brokers pay once LoadBoot verifies your NOA.');
      if (!f.fr_account.trim()) throw new Error('Add your factor’s full account number — brokers pay the factor directly and the bank rejects a partial number.');
    }
    if (!f.noa_uploaded) throw new Error('Upload your factoring company’s NOA letter — LoadBoot checks it with your factor before any broker is told to pay them.');
  }
  // the carrier's own bank: required unless every broker pays the factor
  const needBank = !factoring || mode === 'mixed';
  if (allBank || (needBank && !(bankOnFile && !someBank))) {
    if (!factoring && !someBank) throw new Error('Add your bank account for payouts (or select factoring above).');
    if (mode === 'mixed' && !someBank) throw new Error('Add your own bank account — brokers you set to “direct” pay there.');
    if (!allBank) throw new Error('Please complete all bank fields.');
    const aba = f.routing_number.replace(/[\s-]/g, ''); // a typed "110 000 000" or "110-000-000" is still 9 digits
    if (!/^\d{9}$/.test(aba)) throw new Error('Routing number must be 9 digits (you typed ' + aba.replace(/\D/g, '').length + ').');
    if (!f.legal_owner_name.trim()) throw new Error('Add the legal owner name — the person or entity the IRS has on file. On your W-9 that is Line 1, and it is usually the owner rather than the company. We ask now so your W-9 is not rejected later.');
    try {
      await rpc('cc_set_legal_owner', { p_name: f.legal_owner_name.trim() });
    } catch {}
    await rpc('cc_set_my_payment_profile', { p: { bank_name: f.bank_name.trim(), account_title: f.account_title.trim(), account_number: f.account_number.trim(), routing_number: aba, payment_method: 'ach' } });
    say('Bank account added — one more document is now required: Bank Verification (voided check or bank letter). It has been added to your Documents checklist.', 'action', 'Bank verification required');
  } else if (factoring && someBank) {
    say('Bank details were incomplete, so they were skipped — with factoring on every load they are optional. Adding a full bank account lets quick-pay brokers and fee settlement use it. You can add it any time (here or in Account).', 'action', 'Bank skipped — optional for you');
  }
  if (!factoring) return;
  // an error here stops onboarding: the carrier must see why the factoring was not filed
  if (filed && !typedRemit) {
    if (String(pay.factoring_mode || 'all') !== mode) await rpc('carrier_factoring_set', { p: { action: 'mode', mode } });
    return;
  }
  await rpc('carrier_factoring_set', { p: { action: 'activate', mode, factoring_company: f.factoring_company, noa_doc: f.noa_path || null, remit: { account_title: f.fr_title, bank_name: f.fr_bank, account_number: f.fr_account || null, routing_number: f.fr_routing || null, remittance_email: f.fr_email || null, payment_method: 'ACH', advance_pct: f.fr_advance || null, fee_pct: f.fr_fee || null, terms_days_broker: f.fr_days || '30' } } });
  say('Factoring filed — LoadBoot now verifies your NOA with ' + (f.factoring_company.trim() || 'your factor') + '. No broker is told anything until it is verified; until then brokers pay your own bank.', 'action', 'NOA sent for review');
}

/** the onboarding Documents step's type list (docStep :9099) */
export function onbDocTypes(hazmat: boolean): [string, string][] {
  return ([['w9', 'W-9'], ['authority', 'Operating authority'], ['insurance', 'Insurance / COI'], ['mcs150', 'MCS-150 (Biennial Update)'], ['safety', 'FMCSA Safety Rating'], ['noa', 'Notice of assignment (factoring)'], ['agreement', 'Signed agreement']] as [string, string][])
    .concat(hazmat ? [['hazmat_reg', 'PHMSA Hazmat Registration'], ['hazmat_h', 'CDL Hazmat (H) Endorsement'], ['hazmat_coi', 'Hazmat Insurance COI']] : [])
    .concat([['bank_check', 'Bank verification (voided check / letter)'], ['other', 'Other']]);
}

// ---------------------------------------------------------------- onboarding v2 (10 Dec 2026, owner's ask)
// "Ask once": every answer is written to each place that needs it, so no later screen asks for it again.

/** the line under each step's title — what the answers are used for */
export const STEP_SUB = [
  'Type your MC or DOT — we pull your company details from FMCSA.',
  'Tell us once. It fills your profile, your load matching and your truck posts.',
  'Where the money goes after every delivered load.',
  'Your dispatcher and the AI Pilot only send loads that fit these.',
  'Upload once — reused in every broker packet.',
  'One last look. Everything here is already saved.',
];
export const STEP_ICON = ['shield', 'truck', 'wallet', 'nav', 'file', 'check'];
/** "How far do you run?" — one question for how they run AND the search radius (10 Dec 2026; web twin in app/carrier/app.js) */
export const HAUL: [string, string, string][] = [['local', 'Local', 'up to 250 mi'], ['regional', 'Regional', '250–800 mi'], ['otr', 'OTR', '800+ mi']];
export const haulRadius = (ht: string[]) => (ht.includes('otr') ? '' : ht.includes('regional') ? '800' : ht.includes('local') ? '250' : '');
export const DEADHEAD = ['50', '100', '150', '250'];

const title = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
/** "123 MAIN ST, DALLAS, TX 75201" → "Dallas, TX" (FMCSA's physical address) */
export function cityFromAddress(addr: unknown): string {
  const m = String(addr || '').match(/([A-Za-z .'-]+),\s*([A-Za-z]{2})\s*\d{5}(-\d{4})?\s*$/);
  if (!m) return '';
  const city = m[1].split(',').pop()!.trim();
  return city ? title(city) + ', ' + m[2].toUpperCase() : '';
}
/** what an FMCSA answer fills in: the patch and the keys it filled (shown as "From FMCSA") */
export function fmcsaPatch(r: any, f: Prof): { patch: Partial<Prof>; keys: string[] } {
  const cr = (r && (r.carrier || r.result)) || r || {};
  const patch: Partial<Prof> = {};
  const keys: string[] = [];
  const nm = cr.legalName || cr.legal_name || cr.dbaName || cr.name;
  if (nm) (patch.company = String(nm)), keys.push('company');
  if (cr.phone && !f.phone.trim()) (patch.phone = String(cr.phone)), keys.push('phone');
  if (cr.mcNumber) patch.mc = String(cr.mcNumber).replace(/\D/g, '');
  if (cr.dotNumber) patch.dot = String(cr.dotNumber);
  const city = cityFromAddress(cr.physicalAddress);
  if (city && !f.home_base.trim()) (patch.home_base = city), keys.push('home_base');
  const pu = Number(cr.powerUnits);
  if (pu > 0 && !f.truck_count.trim()) (patch.truck_count = String(pu)), keys.push('truck_count');
  return { patch, keys };
}
/** answers one step gives the next: WhatsApp = phone, account title = company, dispatch equipment = your equipment */
export function carryForward(f: Prof, dpf: Prefs): { f: Partial<Prof>; dpf: Partial<Prefs>; keys: string[] } {
  const pf: Partial<Prof> = {}, pd: Partial<Prefs> = {}, keys: string[] = [];
  if (!f.whatsapp.trim() && f.phone.trim()) (pf.whatsapp = f.phone.trim()), keys.push('whatsapp');
  if (!f.account_title.trim() && f.company.trim()) (pf.account_title = f.company.trim()), keys.push('account_title');
  if (!dpf.preferred_equipment.trim() && f.equipment_types.length) (pd.preferred_equipment = f.equipment_types.join(', ')), keys.push('preferred_equipment');
  return { f: pf, dpf: pd, keys };
}
/** step 2's answers → the dispatch match profile, so the dashboard's "match strength" card does not ask them again */
export async function syncMatching(f: Prof) {
  const soft = (pr: Promise<unknown>) => pr.catch(() => {});
  const hb: Record<string, unknown> = { home_base: f.home_base.trim() };
  if (f.radius_miles && Number(f.radius_miles) > 0) hb.operating_radius_miles = Number(f.radius_miles);
  await soft(rpc('cc_prefs_save_section', { p_section: 'home_base', p: hb }));
  if (f.equipment_types.length) await soft(rpc('cc_prefs_save_section', { p_section: 'equipment', p: { preferred_equipment: f.equipment_types } }));
  if (f.weekend_ok === true || f.weekend_ok === false) await soft(rpc('cc_prefs_save_section', { p_section: 'weekends', p: { weekend_ok: f.weekend_ok } }));
}
/** the first truck / driver forms open already filled from the wizard's answers (no id = a new row) */
export function truckPrefill(f: Prof, dpf: Prefs) {
  const [city, st] = f.home_base.split(',').map((s) => s.trim());
  return { unit_no: '', equipment: f.equipment_types[0] || '', domicile_city: city || '', domicile_state: (st || '').slice(0, 2).toUpperCase(), max_radius_miles: f.radius_miles || '', min_rpm: dpf.min_rpm || '', hazmat_placarded: !!f.hazmat };
}
export function driverPrefill(f: Prof) {
  return f.owner_drives === 'employed' ? null : { name: f.contact_name, phone: f.phone };
}
