// The dispatcher track's reads and writes (app/shared/api.js :516-665) and the pure rules the web keeps beside the
// dispatcher home: the status lines (app/carrier/app.js :1278), the reject labels (:1290) and the re-application
// reasons (app/agent/dispatcher-gaps.js REASONS / deriveReasons). Keep in step with those files.
import { rpc } from './carrier';
import { peekRpc, rpcCached } from './rcache';

export type DispSkills = Record<string, any> & {
  cv_doc?: string | null;
  cv_name?: string | null;
  id_doc?: string | null;
  id_name?: string | null;
  own_board_access?: string[];
  sourcing_channels?: string[];
  board_status?: string;
  can_source_loads?: string;
  availability_hours?: string;
  us_hours_overlap?: boolean;
};
export type DispProfile = Record<string, any> & {
  status: string;
  full_name?: string | null;
  phone?: string | null;
  country?: string | null;
  city?: string | null;
  english_level?: string | null;
  years_exp?: number | string | null;
  load_boards?: string[] | null;
  refs?: string[] | null;
  skills?: DispSkills | null;
  reapply_count?: number | null;
  reject_reasons?: string[] | null;
  review_note?: string | null;
};
export type DispStatus = Record<string, any> & { profile?: DispProfile | null; assignments?: any[]; salary?: any };

export const peekDispStatus = () => peekRpc<DispStatus>('dispatcher_my_status', {});
export const dispatcherMyStatus = () => rpcCached<DispStatus>('dispatcher_my_status', {});
export const dispatcherApply = (p: Record<string, unknown>, submit: boolean) => rpc<any>('dispatcher_apply', { p, p_submit: !!submit });
export const dispatcherSubmitId = (path: string, name?: string | null) => rpc<any>('dispatcher_submit_id', { p_path: path, p_name: name || null });
export const dispatcherReapply = (check: boolean) => rpc<any>('dispatcher_reapply', { p_check: !!check });
export const dispatcherChooseCarrier = (org: string, note?: string | null) => rpc<any>('dispatcher_choose_carrier', { p_org: org, p_note: note ?? null });

/** stMsg — [tone, line]; the web's emoji lead is left off (the pill carries the colour) */
export const ST_MSG: Record<string, [tone: 'ink3' | 'gold' | 'ok' | 'danger', text: string]> = {
  applied: ['ink3', 'Draft — finish and submit to apply'],
  screening: ['gold', 'In screening — the team is reviewing your application'],
  skills_test: ['gold', 'Skills test — check your email / messages'],
  trial: ['ok', 'Working trial in progress — your workspace is open below'],
  verified: ['ok', 'Verified — you’ll be assigned a carrier soon'],
  active: ['ok', 'Active dispatcher'],
  suspended: ['danger', 'Suspended — contact the team'],
  rejected: ['danger', 'Not approved at this time'],
};

export const REJ_LABEL: Record<string, string> = {
  no_own_board: 'How you find loads + loads booked yourself',
  board_unknown: 'How you find loads yourself',
  no_booking_proof: 'Loads booked independently',
  experience: 'US dispatch experience',
  english: 'English for broker calls',
  availability: 'Hours / US overlap',
  no_cv: 'CV / résumé',
  no_id: 'Government photo ID',
  inconsistent: 'Contradictory answers',
  other: 'See the note above',
};

export const REASONS: [string, string][] = [
  ['no_own_board', 'Cannot find and book loads independently'],
  ['board_unknown', 'How they find loads is unclear — ask (legacy application)'],
  ['no_booking_proof', 'Cannot show loads booked independently'],
  ['experience', 'Not enough US dispatch experience'],
  ['english', 'English not strong enough for broker calls'],
  ['availability', 'Hours / US overlap too thin'],
  ['no_cv', 'CV / résumé missing or unreadable'],
  ['no_id', 'Government ID not provided'],
  ['inconsistent', 'Answers contradicted each other'],
  ['other', 'Other — see the note'],
];
export const REASON_LABEL: Record<string, string> = Object.fromEntries(REASONS);

/** deriveReasons(prof) — a best-effort read of the closed application, capped at 3 (dispatcher-gaps.js :43) */
export function deriveReasons(prof: DispProfile | null | undefined) {
  const s: DispSkills = (prof && prof.skills) || {};
  const own = Array.isArray(s.own_board_access) ? s.own_board_access : [];
  const ch = Array.isArray(s.sourcing_channels) ? s.sourcing_channels : null;
  const hasBoard = ch
    ? ch.length > 0 && !ch.some((x) => /^not yet/i.test(String(x)))
    : ['own_paid', 'employer'].includes(String(s.board_status)) || own.some((x) => /(own|employer) login/i.test(String(x)));
  const out: string[] = [];
  const legacy = !ch && !s.board_status;
  if (!hasBoard) out.push(legacy && s.can_source_loads !== 'learning' ? 'board_unknown' : 'no_own_board');
  if (['basic', 'conversational'].includes(String((prof && prof.english_level) || ''))) out.push('english');
  if (Number((prof && prof.years_exp) || 0) < 1) out.push('experience');
  if (!s.id_doc) out.push('no_id');
  if (!s.cv_doc) out.push('no_cv');
  if (s.availability_hours === '20-30' || !s.us_hours_overlap) out.push('availability');
  return out.slice(0, 3);
}

/** The gate's codes as the web builds them (reapplyGate :74-84, with its two dedupes) */
export function gateCodes(prof: DispProfile | null | undefined) {
  const explicit = (Array.isArray(prof && prof.reject_reasons) ? (prof!.reject_reasons as string[]) : []).filter((c) => REASON_LABEL[c]);
  const codes = explicit.length ? [...explicit] : deriveReasons(prof);
  if (codes.includes('no_own_board') && codes.includes('board_unknown')) codes.splice(codes.indexOf('board_unknown'), 1);
  if (codes.includes('no_own_board') || codes.includes('board_unknown')) {
    const i = codes.indexOf('no_booking_proof');
    if (i >= 0) codes.splice(i, 1);
  }
  return { codes, explicit: explicit.length > 0 };
}

export const PK_CITIES = [
  'Lahore',
  'Karachi',
  'Islamabad',
  'Rawalpindi',
  'Faisalabad',
  'Multan',
  'Gujranwala',
  'Sialkot',
  'Peshawar',
  'Quetta',
  'Hyderabad',
  'Bahawalpur',
  'Sargodha',
  'Sukkur',
  'Abbottabad',
  'Gujrat',
  'Sheikhupura',
  'Kasur',
  'Sahiwal',
  'Okara',
  'Jhang',
  'Rahim Yar Khan',
  'Mardan',
  'Larkana',
  'Mirpur (AJK)',
  'Muzaffarabad',
  'Dera Ghazi Khan',
  'Mingora (Swat)',
  'Wah Cantt',
  'Jhelum',
  'Chiniot',
  'Nawabshah',
  'Kohat',
  'Dera Ismail Khan',
  'Attock',
  'Mianwali',
  'Hafizabad',
  'Mandi Bahauddin',
  'Vehari',
  'Burewala',
  'Khanewal',
  'Muzaffargarh',
  'Bahawalnagar',
  'Pakpattan',
  'Toba Tek Singh',
  'Narowal',
  'Chakwal',
  'Khushab',
  'Layyah',
  'Lodhran',
  'Gilgit',
  'Skardu',
  'Turbat',
  'Gwadar',
  'Mirpur Khas',
  'Jacobabad',
  'Shikarpur',
  'Khairpur',
  'Nowshera',
  'Swabi',
  'Charsadda',
  'Mansehra',
  'Haripur',
  'Bannu',
];

// the carrier fleet book (app/agent/choose-carrier.js): what the server lets a candidate see, and the choice itself
export const dispatcherCarrierOptions = () => rpc<any>('dispatcher_carrier_options', {});
export const dispatcherCapacity = () => rpc<any>('dispatcher_capacity', {});
export const dispatcherWithdrawChoice = () => rpc<any>('dispatcher_withdraw_choice', {});
export const dispatcherAcceptConductTerms = () => rpc<any>('dispatcher_accept_conduct_terms', {});
