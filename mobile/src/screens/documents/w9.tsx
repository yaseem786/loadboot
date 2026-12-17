// W-9 tax setup — a native copy of app/carrier/w9-form.js: the 5-step guided interview (who the IRS treats as
// the taxpayer → Line 1 / Line 2 / tax box derived from that → address → TIN → certify & e-sign), saved by
// rpc cc_carrier_submit_w9 (compliance requirement 'w9' → pending → Command Center approves), and the printed
// completed form (printExecutedW9 → the phone's print / save-as-PDF page).
// Web → native: sessionStorage draft → a module-level draft (kept until the app closes, like a browser tab);
// attachAddressSuggest → the suggestion list under the street field; window.open + print → expo-print.
// Differs from the web on purpose: in the dark theme the boxes are drawn dark (the web paints them light).
import * as Print from 'expo-print';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Grad, Icon } from '@/components/cp';
import { Field, Sheet } from '@/components/cpx';
import { toast } from '@/components/toast';
import { rpc } from '@/lib/carrier';
import { addressSuggest, type AddrHit } from '@/lib/us-geo';
import { useCp, w } from '@/theme/cp';

const REF = 'LB-W9';
const CLASSES = ['Individual / sole proprietor', 'C Corporation', 'S Corporation', 'Partnership', 'Trust / estate', 'Limited liability company (LLC)'];
const today = () => new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
const COMPANYISH = /(^|[^a-z])(llc|l\.l\.c|pllc|inc\.?|incorporated|corp\.?|corporation|ltd\.?|limited|company|lp|llp|trucking|transport|transportation|logistics|freight|carriers?|express|hauling|haulers?|enterprises?|holdings|group)([^a-z]|$)/i;
// a standalone USPS state code before the ZIP — mirrors app_private.has_us_state_zip (bl_w9_0236)
const US_STATE_ZIP = /(^|[^A-Za-z])(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC|PR|VI|GU|AS|MP)[ ,]+\d{5}([^0-9]|$)/i;
const HINTS: Record<string, string> = {
  'Limited liability company (LLC)': 'An LLC that elected to be taxed as a corporation or partnership. Pick the letter below — it is on the IRS letter that confirmed the election. If your LLC never made an election, go back a step: you are the taxpayer, not the company.',
  'C Corporation': 'The company files its own Form 1120. Rare for small carriers.',
  'S Corporation': 'The company elected S-corp status on Form 2553 — common once a fleet pays the owner a salary.',
  Partnership: 'Two or more owners share the business and its profits.',
  'Trust / estate': 'Only if the business is owned by a trust or an estate.',
};

type St = { who: string; name: string; business: string; cls: string; llc: string; address: string; csz: string; tin: string };
// the web keeps the unfinished form in sessionStorage ('lb_w9_draft') so a stray tap does not lose 5 steps
const DRAFT: { v: { step: number; state: St } | null } = { v: null };
const EMPTY: St = { who: '', name: '', business: '', cls: '', llc: '', address: '', csz: '', tin: '' };
/** the fields a step shows, from the answers so far (the web re-reads its inputs on "Continue") */
function fieldsFor(n: number, st: St, company: string): Record<string, string> {
  if (n === 2) return { nm: st.who === 'me' ? st.name : st.name || company, bz: st.who === 'me' ? st.business || company : st.business, cls: st.cls, llc: st.llc };
  if (n === 3) return { a: st.address, cz: st.csz };
  if (n === 4) return { t: st.tin };
  return { sig: '' };
}

// ---------------------------------------------------------------- the printed W-9 (printExecutedW9)

export async function printExecutedW9(o0: Record<string, any>) {
  const o: Record<string, any> = Object.assign({}, o0 || {});
  if (!o.city_state_zip) o.city_state_zip = o.city || o.csz || '';
  if (!o.signer_name) o.signer_name = o.signer || '';
  if (!o.business_name) o.business_name = o.business || '';
  const esc = (v: unknown) => String(v == null ? '' : v).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] as string);
  ['name', 'business_name', 'address', 'city_state_zip', 'signer_name', 'signed_date', 'date', 'ref', 'llc_class', 'tin_last4'].forEach((k) => {
    if (o[k] != null) o[k] = esc(o[k]);
  });
  const normCls = (s: unknown) => String(s || '').toLowerCase().replace(/[^a-z]/g, '');
  const rawCls = normCls(o.classification);
  const cls = CLASSES.find((c) => normCls(c) === rawCls || (rawCls === 'llc' && c.indexOf('(LLC)') >= 0)) || '';
  const llc = o.llc_class ? ' (' + o.llc_class + ')' : '';
  const tin = String(o.tin || '').replace(/\D/g, '');
  const tinDisp = tin ? tin.replace(/(\d{2})(\d{0,7}).*/, (_m, a, b) => a + (b ? '-' + b : '')) : o.tin_last4 ? '**-***' + o.tin_last4 : '';
  const stamp = o.approved ? 'COMPLETED · CC APPROVED' : 'COMPLETED';
  const box = (label: string, checked: boolean) =>
    '<span style="display:inline-block;margin:2px 10px 2px 0;font-size:.78rem"><span style="display:inline-block;width:13px;height:13px;border:1.5px solid #0f1e36;border-radius:3px;text-align:center;line-height:12px;margin-right:5px;font-weight:800;color:#0b1b33">' + (checked ? '✓' : '') + '</span>' + label + '</span>';
  const html =
    '<!doctype html><html><head><meta charset="utf-8"><title>Form W-9 (Request for Taxpayer ID)</title>' +
    '<style>*{font-family:Inter,system-ui,Arial,sans-serif;box-sizing:border-box}body{margin:0;color:#0f1e36;padding:28px;max-width:820px;margin:0 auto}' +
    '.lh{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #0b1b33;padding-bottom:12px}.lh img{height:26px}.meta{text-align:right;font-size:.7rem;color:#51617a;line-height:1.6}' +
    'h1{text-align:center;font-size:1.3rem;margin:14px 0 2px}.ref{text-align:center;font-size:.72rem;color:#94a3b8;margin-bottom:14px}' +
    '.fld{border:1px solid #dbe4ef;border-radius:9px;padding:9px 12px;margin:7px 0}.k{font-size:.64rem;text-transform:uppercase;letter-spacing:.05em;color:#94a3b8;font-weight:800;display:block;margin-bottom:2px}.v{font-size:.95rem;color:#0b1b33;font-weight:600}' +
    '.two{display:grid;grid-template-columns:1fr 1fr;gap:8px}' +
    '.cert{font-size:.72rem;color:#334155;line-height:1.55;border-top:1px solid #eaf0f7;margin-top:12px;padding-top:10px}' +
    '.sb{display:grid;grid-template-columns:1.4fr 1fr;gap:24px;margin-top:16px;border-top:2px solid #eaf0f7;padding-top:14px}' +
    '.lbl{font-size:.66rem;text-transform:uppercase;color:#94a3b8;font-weight:800}.line{border-bottom:1.5px solid #0f1e36;min-height:30px;font-family:cursive;font-size:1.35rem;color:#0b1b33;padding:2px}' +
    '.m{font-size:.7rem;color:#51617a;margin-top:5px}.stamp{border:3px solid #12a150;color:#12a150;font-weight:800;display:inline-block;padding:5px 12px;border-radius:8px;transform:rotate(-8deg);letter-spacing:.08em;margin-top:14px}</style></head><body>' +
    '<div class="lh"><img src="https://loadboot.com/logo-full.png" alt="LoadBoot"><div class="meta">Form W-9 · Ref ' + (o.ref || REF) + '<br>Request for Taxpayer Identification Number &amp; Certification</div></div>' +
    '<h1>Form W-9</h1><div class="ref">Substitute W-9 · furnished to LoadBoot as payer · retained on file</div>' +
    '<div class="fld"><span class="k">1 · Name (as shown on your income tax return)</span><span class="v">' + (o.name || o.signer_name || '') + '</span></div>' +
    '<div class="fld"><span class="k">2 · Business name / disregarded entity (if different)</span><span class="v">' + (o.business_name || '—') + '</span></div>' +
    '<div class="fld"><span class="k">3 · Federal tax classification</span><div style="margin-top:4px">' +
    CLASSES.map((c) => box(c, cls === c)).join('') + (llc ? '<div style="font-size:.75rem;margin-top:4px;color:#334155">LLC tax classification' + llc + '</div>' : '') + '</div></div>' +
    '<div class="two"><div class="fld"><span class="k">5 · Address</span><span class="v">' + (o.address || '') + '</span></div>' +
    '<div class="fld"><span class="k">6 · City, State, ZIP</span><span class="v">' + (o.city_state_zip || '') + '</span></div></div>' +
    '<div class="fld"><span class="k">Part I · Taxpayer Identification Number (TIN)</span><span class="v" style="letter-spacing:.12em">' + (tinDisp || '—') + '</span></div>' +
    '<div class="cert"><b>Part II — Certification.</b> Under penalties of perjury, I certify that: (1) the number shown on this form is my correct taxpayer identification number; (2) I am not subject to backup withholding; (3) I am a U.S. person; and (4) any FATCA code entered is correct. Consent to electronic signature (ESIGN/UETA) recorded.</div>' +
    '<div class="sb"><div><div class="lbl">Signature of U.S. person</div><div class="line">' + (o.signer_name || '') + '</div><div class="m">e-signed · timestamp recorded</div></div>' +
    '<div><div class="lbl">Date</div><div class="line" style="font-size:.95rem;font-family:Inter">' + (o.signed_date || o.date || today()) + '</div></div></div>' +
    '<div style="text-align:center"><span class="stamp">' + stamp + '</span></div>' +
    '</body></html>';
  await printHtml(html, 'Could not open your W-9.');
}

/** window.open(html) + print() → the phone's own print / save-as-PDF page */
export async function printHtml(html: string, fail: string) {
  try {
    await Print.printAsync({ html });
  } catch (e) {
    const m = String((e && (e as Error).message) || '');
    if (!/cancel|dismiss|did not complete/i.test(m)) toast(m || fail, 'urgent');
  }
}

// ---------------------------------------------------------------- shared look of the two signing sheets

/** the colours the web writes inline (w9-form.js / dispatch-agreement.js) — light as the web; dark drawn dark */
export function useFormInk() {
  const { dark, x } = useCp();
  return dark
    ? { ink: '#EAF1FB', sub: '#9FB2CC', lbl: '#9FB2CC', faint: '#7F92B3', field: '#0C1628', fieldLine: 'rgba(255,255,255,0.14)', choice: 'rgba(255,255,255,0.03)', choiceLine: 'rgba(255,255,255,0.10)', choiceOn: 'rgba(8,131,247,0.16)', back: 'rgba(255,255,255,0.08)', backInk: '#EAF1FB', note: ['rgba(8,131,247,0.10)', 'rgba(8,131,247,0.30)', '#93C5FD'], ok: ['rgba(34,197,94,0.10)', 'rgba(34,197,94,0.30)', '#86EFAC'], rev: ['rgba(8,131,247,0.08)', 'rgba(8,131,247,0.25)'], bar: 'rgba(255,255,255,0.12)', err: '#FB7185', link: x('link', '#3b9dff'), green: '#4ADE80', ink3: x('ink3', '#94a3b8') }
    : { ink: '#0B1B33', sub: '#51617A', lbl: '#51617A', faint: '#94A3B8', field: '#FAFCFF', fieldLine: '#EAF0F7', choice: '#FAFCFF', choiceLine: '#EAF0F7', choiceOn: '#EEF6FF', back: '#EEF3FB', backInk: '#0B1B33', note: ['#F0F7FF', '#D6E8FF', '#2B5F93'], ok: ['#EFFAF3', '#B7E4C7', '#166534'], rev: ['#F7FBFF', '#D6E8FF'], bar: '#E2E8F0', err: '#E0304A', link: x('link', '#0883F7'), green: '#12A150', ink3: x('ink3', '#94a3b8') };
}

/** the full-width blue gradient button of the two sheets */
export function BlueBtn({ title, onPress, disabled, flex }: { title: string; onPress: () => void; disabled?: boolean; flex?: number }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => ({ flex, overflow: 'hidden', borderRadius: 12, paddingVertical: 12, alignItems: 'center', opacity: disabled ? 0.6 : pressed ? 0.9 : 1 })}>
      <Grad colors={['#0883F7', '#0a6fd6']} angle={135} />
      <Text style={{ fontFamily: w[800], fontSize: 14.4, color: '#FFFFFF' }}>{title}</Text>
    </Pressable>
  );
}

/** <label><input type=checkbox> text</label> */
export function CheckLine({ on, onToggle, children }: { on: boolean; onToggle: () => void; children: ReactNode }) {
  const k = useFormInk();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={onToggle} style={{ flexDirection: 'row', gap: 9, alignItems: 'flex-start', marginVertical: 6 }}>
      <View style={{ width: 18, height: 18, marginTop: 1, borderRadius: 4, borderWidth: 1.5, borderColor: on ? '#0883F7' : k.faint, backgroundColor: on ? '#0883F7' : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {on ? <Icon name="check" size={13} color="#FFFFFF" sw={3} /> : null}
      </View>
      <Text style={{ flex: 1, fontFamily: w[400], fontSize: 12.8, lineHeight: 19, color: k.ink }}>{children}</Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------- the wizard (openW9Wizard)

export function W9Wizard({ carrier, onClose, onDone }: { carrier: string; onClose: () => void; onDone: () => void }) {
  const k = useFormInk();
  const [st, setSt] = useState<St>(() => DRAFT.v?.state ?? EMPTY);
  const [step, setStep] = useState(() => (DRAFT.v && DRAFT.v.step >= 1 && DRAFT.v.step <= 5 ? DRAFT.v.step : 1));
  const [msg, setMsg] = useState('');
  const [co, setCo] = useState({ company: String(carrier || '').trim(), owner: '' });
  // step-local fields (the web re-reads its inputs when "Continue" is pressed)
  const [f, setF] = useState<Record<string, string>>(() => fieldsFor(step, st, co.company));
  const [c1, setC1] = useState(false);
  const [c2, setC2] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hits, setHits] = useState<AddrHit[]>([]);
  const q = useRef(0);
  const COMPANY = co.company;
  const OWNER = co.owner;

  // render(): save the draft, clear the message, load the step's fields
  const go = (n: number, next?: Partial<St>, keepMsg?: string) => {
    const s2 = next ? { ...st, ...next } : st;
    if (next) setSt(s2);
    setStep(n);
    setMsg(keepMsg || '');
    setHits([]);
    setF(fieldsFor(n, s2, COMPANY));
  };

  // the web saves the unfinished form on every redraw
  useEffect(() => {
    DRAFT.v = { step, state: st };
  }, [step, st]);

  // the legal owner name collected at onboarding (bl_ob_0224) is who Line 1 is for "me"
  useEffect(() => {
    let on = true;
    rpc<any>('cc_pocket_get_profile').then(
      (pr) => {
        if (!on || !pr) return;
        const company = String(carrier || '').trim() || String(pr.company || '').trim();
        setCo({ company, owner: String(pr.legal_owner_name || '').trim() });
      },
      () => {},
    );
    return () => {
      on = false;
    };
  }, [carrier]);
  const set = (key: string) => (v: string) => setF((o) => ({ ...o, [key]: v }));

  const lbl = (t: string) => <Text style={{ fontFamily: w[700], fontSize: 11.52, lineHeight: 17, color: k.lbl, marginTop: 11, marginBottom: 3 }}>{t}</Text>;
  const field = (key: string, placeholder: string, extra?: object) => (
    <Field value={f[key] ?? ''} onChangeText={set(key)} placeholder={placeholder} style={[{ borderColor: k.fieldLine, backgroundColor: k.field, color: k.ink, fontSize: 15.04 }, extra]} />
  );
  const head = (t: string, s: string) => (
    <View>
      <Text style={{ fontFamily: w[800], fontSize: 18.4, lineHeight: 24, color: k.ink }}>{t}</Text>
      <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 18.5, color: k.ink3, marginTop: 2, marginBottom: 4 }}>{s}</Text>
    </View>
  );
  const note = (t: string, tone: string[] = k.note, mt = 10) => (
    <View style={{ backgroundColor: tone[0], borderWidth: 1, borderColor: tone[1], borderRadius: 11, paddingVertical: 10, paddingHorizontal: 12, marginTop: mt }}>
      <Text style={{ fontFamily: w[400], fontSize: 12.48, lineHeight: 19.3, color: tone[2] }}>{t}</Text>
    </View>
  );
  const btnRow = (back: number, next: () => void, label = 'Continue') => (
    <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
      {back ? (
        <Pressable accessibilityRole="button" onPress={() => go(back)} style={({ pressed }) => ({ flex: 1, borderRadius: 12, paddingVertical: 12, alignItems: 'center', backgroundColor: k.back, opacity: pressed ? 0.85 : 1 })}>
          <Text style={{ fontFamily: w[800], fontSize: 14.4, color: k.backInk }}>Back</Text>
        </Pressable>
      ) : null}
      <BlueBtn title={label} onPress={next} flex={2} />
    </View>
  );
  const picker = (key: string, title: string, opts: string[], onPick?: (v: string) => void) => (
    <View style={{ gap: 6 }}>
      {opts.map((o) => {
        const on = f[key] === o;
        return (
          <Pressable key={o} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={title + ': ' + o} onPress={() => (set(key)(o), onPick && onPick(o))} style={{ flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: 11, borderWidth: on ? 2 : 1, borderColor: on ? '#0883F7' : k.fieldLine, backgroundColor: on ? k.choiceOn : k.field, paddingVertical: on ? 10 : 11, paddingHorizontal: on ? 11 : 12 }}>
            <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 1.5, borderColor: on ? '#0883F7' : k.faint, alignItems: 'center', justifyContent: 'center' }}>{on ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#0883F7' }} /> : null}</View>
            <Text style={{ flex: 1, fontFamily: on ? w[700] : w[400], fontSize: 14.4, color: k.ink }}>{o}</Text>
          </Pressable>
        );
      })}
    </View>
  );

  let body: ReactNode = null;
  if (step === 1) {
    const CHOICES: [string, string, string, string][] = [
      ['me', 'Me, personally', 'I am a sole proprietor, or a single-member LLC that has not elected corporate tax. My business income lands on my own tax return.', 'Almost every single-truck owner-operator is this one.'],
      ['company', 'The company itself', 'The company files its own tax return — an LLC taxed as a C or S corporation, a corporation, or a partnership.', 'You would have an IRS election letter for this.'],
    ];
    body = (
      <>
        {head('Who does the IRS treat as the taxpayer?', 'Step 1 of 5 — get this right and the rest of the form fills itself in.')}
        <View style={{ gap: 9, marginTop: 6 }}>
          {CHOICES.map(([key, t, d, hint]) => {
            const on = st.who === key;
            return (
              <Pressable key={key} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setSt((s) => ({ ...s, who: key }))} style={{ borderRadius: 13, paddingVertical: 13, paddingHorizontal: 15, borderWidth: 2, borderColor: on ? '#0883F7' : k.choiceLine, backgroundColor: on ? k.choiceOn : k.choice }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {on ? <Icon name="check" size={15} color="#0883F7" sw={2.6} /> : null}
                  <Text style={{ fontFamily: w[800], fontSize: 15.36, lineHeight: 22, color: k.ink }}>{t}</Text>
                </View>
                <Text style={{ fontFamily: w[400], fontSize: 12.64, lineHeight: 19.6, color: k.sub, marginTop: 3 }}>{d}</Text>
                <Text style={{ fontFamily: w[700], fontSize: 11.84, lineHeight: 17, color: k.link, marginTop: 4 }}>{hint}</Text>
              </Pressable>
            );
          })}
        </View>
        {note('Not sure? Having an LLC does not by itself put the company on this form. What matters is whether the company files its own tax return. If your business income shows up on your personal return, pick the first one.')}
        {btnRow(0, () => {
          if (!st.who) return setMsg('Pick one so we can fill the form in correctly.');
          // derive the classification now; step 2 only confirms the names
          if (st.who === 'me') go(2, { cls: 'Individual / sole proprietor', llc: '', name: !st.name || st.name === COMPANY ? OWNER || '' : st.name, business: st.business || COMPANY });
          else go(2, { cls: st.cls === 'Individual / sole proprietor' ? '' : st.cls, name: !st.name || st.name === OWNER ? COMPANY : st.name });
        })}
      </>
    );
  } else if (step === 2 && st.who === 'me') {
    body = (
      <>
        {head('Your name goes on Line 1', 'Step 2 of 5 — this is the line that gets it rejected.')}
        {note('Because your business income goes on your own tax return, the IRS wants YOU on Line 1' + (COMPANY ? ' and ' + COMPANY + ' on Line 2' : '') + '. Putting the company on Line 1 with “Individual / sole proprietor” ticked is the single most common reason a W-9 comes back.', k.ok, 4)}
        {lbl('Line 1 — your legal name, exactly as on your tax return')}
        {field('nm', OWNER || 'Your full legal name')}
        {lbl('Line 2 — business name / DBA')}
        {field('bz', COMPANY || 'Optional')}
        <Text style={{ fontFamily: w[400], fontSize: 12, lineHeight: 18, color: k.ink3, marginTop: 8 }}>Tax classification: Individual / sole proprietor — set for you from your last answer.</Text>
        {btnRow(1, () => {
          const v = String(f.nm || '').trim();
          if (v.length < 3) return setMsg('Enter your own legal name.');
          if (COMPANYISH.test(v) || (COMPANY && v.toLowerCase() === COMPANY.toLowerCase())) return setMsg('That looks like the company name. Line 1 has to be the person — put ' + (COMPANY || 'the company') + ' on Line 2 instead.');
          go(3, { name: v, business: String(f.bz || '').trim(), cls: 'Individual / sole proprietor', llc: '' });
        })}
      </>
    );
  } else if (step === 2) {
    const llcShown = String(f.cls || '').indexOf('LLC') >= 0;
    body = (
      <>
        {head('The company goes on Line 1', 'Step 2 of 5 — name and how the IRS taxes it.')}
        {lbl('Line 1 — the company’s legal name')}
        {field('nm', COMPANY || 'Company legal name')}
        {lbl('Line 2 — DBA (only if you trade under a different name)')}
        {field('bz', 'Optional')}
        {lbl('How does the IRS tax the company?')}
        {/* deliberately no "Individual / sole proprietor" here — that answer belongs to the other path */}
        {picker('cls', 'How does the IRS tax the company?', ['Limited liability company (LLC)', 'C Corporation', 'S Corporation', 'Partnership', 'Trust / estate'])}
        {note(HINTS[f.cls] || 'Pick the one your accountant filed. It is on your last business tax return.', k.note, 8)}
        {llcShown ? (
          <>
            {lbl('LLC tax classification — the letter on your IRS election letter')}
            {picker('llc', 'LLC tax classification', ['C = C corporation', 'S = S corporation', 'P = Partnership'])}
          </>
        ) : null}
        {btnRow(1, () => {
          if (String(f.nm || '').trim().length < 2) return setMsg('Enter the company’s legal name.');
          if (!f.cls) return setMsg('Pick how the IRS taxes the company.');
          if (f.cls.indexOf('LLC') >= 0 && !f.llc) return setMsg('Pick the LLC tax letter — C, S or P.');
          go(3, { name: String(f.nm).trim(), business: String(f.bz || '').trim(), cls: f.cls, llc: f.cls.indexOf('LLC') >= 0 ? f.llc : '' });
        })}
      </>
    );
  } else if (step === 3) {
    body = (
      <>
        {head('Address', 'Step 3 of 5 — Where the IRS should mail correspondence.')}
        {lbl('Street address')}
        <Field
          value={f.a ?? ''}
          onChangeText={(v) => {
            set('a')(v);
            const n = ++q.current;
            setTimeout(async () => {
              if (n !== q.current) return;
              const r = await addressSuggest(v);
              if (n === q.current) setHits(r);
            }, 300);
          }}
          onBlur={() => setTimeout(() => setHits([]), 150)}
          placeholder="1200 Trucker Way"
          style={{ borderColor: k.fieldLine, backgroundColor: k.field, color: k.ink, fontSize: 15.04 }}
        />
        {hits.length ? (
          <View style={{ marginTop: 4, borderWidth: 1, borderColor: k.fieldLine, borderRadius: 12, overflow: 'hidden', backgroundColor: k.field }}>
            {hits.map((h, i) => (
              <Pressable
                key={h.full}
                accessibilityRole="button"
                onPress={() => {
                  q.current++;
                  setF((o) => ({ ...o, a: h.street, cz: h.tail || o.cz }));
                  setHits([]);
                }}
                style={{ paddingVertical: 10, paddingHorizontal: 13, borderTopWidth: i ? 1 : 0, borderTopColor: k.fieldLine }}>
                <Text style={{ fontFamily: w[700], fontSize: 14, lineHeight: 19, color: k.ink }}>
                  {h.street}
                  {h.tail ? <Text style={{ fontFamily: w[400], color: k.sub }}>{' — ' + h.tail}</Text> : null}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {lbl('City, State, ZIP')}
        {field('cz', 'Dallas, TX 75201')}
        {btnRow(2, () => {
          if (String(f.a || '').trim().length < 3) return setMsg('Enter your street address.');
          // the state is the part people drop, so name it rather than just refusing the form
          if (!US_STATE_ZIP.test(String(f.cz || '').trim())) return setMsg('City, state and ZIP — e.g. "Hazel Green, AL 35750". The two-letter state is the bit that usually gets missed.');
          go(4, { address: String(f.a).trim(), csz: String(f.cz).trim() });
        })}
      </>
    );
  } else if (step === 4) {
    const personal = st.who === 'me';
    body = (
      <>
        {head('Taxpayer ID (TIN)', 'Step 4 of 5 — ' + (personal ? 'the number this income is reported under — yours.' : 'the company’s own federal tax ID.'))}
        {lbl(personal ? 'Your SSN — or your EIN if you hold one as a sole proprietor' : 'The company’s EIN')}
        <Field value={f.t ?? ''} onChangeText={set('t')} placeholder={personal ? '123-45-6789' : '12-3456789'} keyboardType="number-pad" style={{ borderColor: k.fieldLine, backgroundColor: k.field, color: k.ink, fontSize: 15.04 }} />
        <Text style={{ fontFamily: w[400], fontSize: 12.48, lineHeight: 19.3, color: k.sub, marginTop: 6 }}>
          {personal ? 'It has to be the number this income is reported under. If you hold an EIN as a sole proprietor either works — the IRS prefers your SSN.' : 'Nine digits, from the IRS letter that issued it — not your personal SSN, since you told us the company is the taxpayer.'}
        </Text>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start', marginTop: 8 }}>
          <View style={{ marginTop: 1 }}>
            <Icon name="lock" size={13} color={k.green} sw={2.2} />
          </View>
          <Text style={{ flex: 1, fontFamily: w[700], fontSize: 11.52, lineHeight: 17, color: k.green }}>Stored securely & masked — only the last 4 digits appear in review; the full number is used solely for your W-9.</Text>
        </View>
        {btnRow(3, () => {
          if (String(f.t || '').replace(/\D/g, '').length !== 9) return setMsg('Enter a valid 9-digit EIN or SSN.');
          go(5, { tin: String(f.t).trim() });
        })}
      </>
    );
  } else {
    const digits = st.tin.replace(/\D/g, '');
    const rv = (k0: string, v: string) => (
      <Text style={{ fontFamily: w[400], fontSize: 13.12, lineHeight: 23.6, color: k.ink }}>
        <Text style={{ fontFamily: w[800] }}>{k0}</Text> {v}
      </Text>
    );
    const sign = async () => {
      if (!c1 || !c2) return setMsg('Please certify both boxes.');
      const sig = String(f.sig || '').trim();
      if (sig.length < 3) return setMsg('Type your full name to sign.');
      setBusy(true);
      setMsg('');
      try {
        const res9 = await rpc('cc_carrier_submit_w9', { p: { name: st.name, business_name: st.business, classification: st.cls, llc_class: st.cls.indexOf('LLC') >= 0 && st.llc !== 'Select…' ? st.llc : '', address: st.address, city_state_zip: st.csz, tin: st.tin, signer_name: sig, signed_date: today(), ref: REF } });
        onClose();
        setTimeout(() => (DRAFT.v = null), 0); // after the last redraw has saved it
        toast(res9 === 'valid' ? 'W-9 sent for review — your approved W-9 stays in force, nothing is on hold' : 'W-9 completed — sent to the Command Center for review', 'success', 'W-9');
        onDone();
      } catch (e) {
        setBusy(false);
        // bl_w9_0235 refuses a self-contradicting W-9 server-side — send them back to the step that owns the problem
        const code = (e as any)?.code;
        const m = (e as Error)?.message || 'Could not submit your W-9.';
        setMsg(m);
        const back = code === 'LB010' || code === 'LB013' ? 1 : code === 'LB011' ? 3 : code === 'LB012' ? 4 : 0;
        if (back) setTimeout(() => go(back, undefined, m), 1600);
      }
    };
    body = (
      <>
        {head('Certify & sign', 'Step 5 of 5 — Review, certify, and e-sign (IRS W-9 certification).')}
        <View style={{ backgroundColor: k.rev[0], borderWidth: 1, borderColor: k.rev[1], borderRadius: 12, padding: 11, marginTop: 4 }}>
          {rv('Line 1 (taxpayer):', st.name)}
          {st.business ? rv('Line 2 (business name):', st.business) : null}
          {rv('Classification:', st.cls + (st.llc ? ' (' + st.llc + ')' : ''))}
          {rv('Address:', st.address + ', ' + st.csz)}
          {rv('TIN:', digits ? '••••••' + digits.slice(-4) : '—')}
        </View>
        <Text style={{ fontFamily: w[400], fontSize: 12.48, lineHeight: 20, color: k.sub, marginTop: 8 }}>
          {st.who === 'me' ? 'Line 1 is you because your business income goes on your own tax return. That is what makes this W-9 acceptable.' : 'Line 1 is the company because the company files its own return under its own EIN.'}
        </Text>
        <View style={{ marginTop: 5 }}>
          <CheckLine on={c1} onToggle={() => setC1(!c1)}>
            Under penalties of perjury, the TIN shown is correct, I am a U.S. person, and I am not subject to backup withholding.
          </CheckLine>
          <CheckLine on={c2} onToggle={() => setC2(!c2)}>
            I consent to sign this W-9 electronically (ESIGN/UETA).
          </CheckLine>
        </View>
        {lbl('Type your full legal name to sign')}
        {field('sig', 'Your full name', { fontSize: 17.6, fontStyle: 'italic' })}
        <View style={{ marginTop: 14 }}>
          <BlueBtn title={busy ? 'Submitting…' : 'Sign & submit W-9'} disabled={busy} onPress={sign} />
        </View>
        <Pressable accessibilityRole="button" onPress={() => go(4)} style={({ pressed }) => ({ marginTop: 8, borderRadius: 12, paddingVertical: 11, alignItems: 'center', backgroundColor: k.back, opacity: pressed ? 0.85 : 1 })}>
          <Text style={{ fontFamily: w[800], fontSize: 14.4, color: k.backInk }}>Back</Text>
        </Pressable>
      </>
    );
  }

  return (
    <Sheet title="W-9 tax setup" onClose={onClose}>
      <View>
        <View style={{ flexDirection: 'row', gap: 6, marginBottom: 14 }}>
          {[1, 2, 3, 4, 5].map((i) => (
            <View key={i} style={{ height: 5, flex: 1, borderRadius: 99, backgroundColor: i <= step ? '#0883F7' : k.bar }} />
          ))}
        </View>
        {body}
        <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 18, minHeight: 18, color: k.err, marginTop: 8 }}>{msg}</Text>
      </View>
    </Sheet>
  );
}
