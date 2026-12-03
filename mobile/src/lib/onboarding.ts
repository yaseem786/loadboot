// Onboarding — the data side of loadOnboarding() in app/carrier/app.js (:9003): the wizard's answers, the server calls
// each "Save & continue" makes, and the progress figure (lbOnboardingPct :8917, also on the dashboard hero).
import { rpc } from '@/lib/carrier';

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

/** sessionStorage 'lb:onb:jump' — another screen asks the wizard to open on a given step (4 = Documents) */
export const ONB_JUMP: { v: number | null } = { v: null };
export const onbJump = (n: number | null) => {
  ONB_JUMP.v = n;
};

/** pocketSaveProfile → update_my_carrier_profile (every argument sent, as shared/api.js :1199 does) */
export function saveProfile(f: Prof) {
  return rpc('update_my_carrier_profile', {
    p_company: f.company, p_contact_name: f.contact_name, p_phone: f.phone, p_mc: f.mc, p_dot: f.dot, p_truck_count: f.truck_count, p_home_base: f.home_base,
    p_radius_miles: f.radius_miles ? Number(f.radius_miles) : null, p_equipment_types: f.equipment_types.length ? f.equipment_types : null, p_min_rpm: null, p_max_deadhead: null,
    p_avoid_states: null, p_weekend_ok: f.weekend_ok === true || f.weekend_ok === false ? f.weekend_ok : null, p_hazmat: !!f.hazmat, p_owner_drives: f.owner_drives || null,
    p_contact_method: f.contact_method, p_whatsapp: f.whatsapp, p_factoring_status: f.factoring_status, p_factoring_company: f.factoring_company,
  });
}

/** savePrefsStep — the three required preferences, else an Error naming what is missing */
export async function savePrefs(dpf: Prefs, f: Prof) {
  const missing: string[] = [];
  if (!dpf.min_rpm || isNaN(Number(dpf.min_rpm)) || Number(dpf.min_rpm) <= 0) missing.push('minimum rate ($/mi)');
  const eq = dpf.preferred_equipment.split(',').map((x) => x.trim()).filter(Boolean);
  const ln = dpf.preferred_lanes.split(',').map((x) => x.trim()).filter(Boolean);
  if (!eq.length && f.equipment_types.length) eq.push(...f.equipment_types);
  if (!eq.length) missing.push('preferred equipment');
  if (!ln.length) missing.push('preferred lanes / regions');
  if (missing.length) throw new Error('Required: ' + missing.join(', ') + '.');
  await rpc('cc_set_dispatch_prefs', { p: { min_rpm: dpf.min_rpm, preferred_equipment: eq, preferred_lanes: ln, max_deadhead_miles: dpf.max_deadhead_miles || null, home_base: (dpf.home_base || f.home_base || '').trim() || null, haul_types: dpf.haul_types || [] } });
}

type Say = (msg: string, tone: string, title: string) => void;
/** saveBankStep — factoring remit-to (carrier_factoring_set) and/or the payout bank (cc_set_my_payment_profile) */
export async function saveBank(f: Prof, say: Say) {
  const factoring = f.factoring_status === 'yes';
  if (factoring && !f.factoring_company.trim()) throw new Error('Please enter your factoring company name.');
  const allBank = f.bank_name && f.account_title && f.account_number && f.routing_number;
  const someBank = f.bank_name || f.account_title || f.account_number || f.routing_number;
  if (factoring) {
    if (!f.fr_title.trim() || !f.fr_bank.trim()) throw new Error('Add your factor’s remit-to payee name and bank — that is what every broker pays.');
    try {
      await rpc('carrier_factoring_set', { p: { action: 'activate', factoring_company: f.factoring_company, noa_doc: f.noa_path || null, remit: { account_title: f.fr_title, bank_name: f.fr_bank, account_number: f.fr_account || null, routing_number: f.fr_routing || null, remittance_email: f.fr_email || null, payment_method: 'ACH', advance_pct: f.fr_advance || null, fee_pct: f.fr_fee || null, terms_days_broker: f.fr_days || '30' } } });
      say('Factoring filed — LoadBoot verifies your NOA (upload the letter at the Documents step, type: Notice of assignment). Brokers will pay your factor automatically.', 'action', 'NOA filed');
    } catch (e) {
      say(String((e && (e as Error).message) || '') || 'Factoring setup failed — you can redo it any time in Finance.', 'urgent', 'Factoring');
    }
  }
  if (factoring && !allBank) {
    if (someBank) say('Bank details were incomplete, so they were skipped — factored loads pay via your factor either way. Tip: adding a full bank account lets direct-pay / quick-pay brokers and fee settlement use it. You can add it any time (here or in Account).', 'action', 'Bank skipped — optional for you');
    return;
  }
  if (!factoring && !someBank) throw new Error('Add your bank account for payouts (or select factoring above).');
  if (!allBank) throw new Error('Please complete all bank fields.');
  if (!/^\d{9}$/.test(f.routing_number.trim())) throw new Error('Routing number must be 9 digits.');
  if (!f.legal_owner_name.trim()) throw new Error('Add the legal owner name — the person or entity the IRS has on file. On your W-9 that is Line 1, and it is usually the owner rather than the company. We ask now so your W-9 is not rejected later.');
  try {
    await rpc('cc_set_legal_owner', { p_name: f.legal_owner_name.trim() });
  } catch {}
  await rpc('cc_set_my_payment_profile', { p: { bank_name: f.bank_name.trim(), account_title: f.account_title.trim(), account_number: f.account_number.trim(), routing_number: f.routing_number.trim(), payment_method: 'ach' } });
  say('Bank account added — one more document is now required: Bank Verification (voided check or bank letter). It has been added to your Documents checklist.', 'action', 'Bank verification required');
}

/** the onboarding Documents step's type list (docStep :9099) */
export function onbDocTypes(hazmat: boolean): [string, string][] {
  return ([['w9', 'W-9'], ['authority', 'Operating authority'], ['insurance', 'Insurance / COI'], ['mcs150', 'MCS-150 (Biennial Update)'], ['safety', 'FMCSA Safety Rating'], ['noa', 'Notice of assignment (factoring)'], ['agreement', 'Signed agreement']] as [string, string][])
    .concat(hazmat ? [['hazmat_reg', 'PHMSA Hazmat Registration'], ['hazmat_h', 'CDL Hazmat (H) Endorsement'], ['hazmat_coi', 'Hazmat Insurance COI']] : [])
    .concat([['bank_check', 'Bank verification (voided check / letter)'], ['other', 'Other']]);
}
