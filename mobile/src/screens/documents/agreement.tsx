// Dispatch Service Agreement — a native copy of app/carrier/dispatch-agreement.js: the 18 clauses in a scroll box
// with LoadBoot's pre-signature, the typed signature + date + consent box, "Sign & execute" (rpc
// cc_carrier_sign_agreement → compliance requirement 'dispatch_agreement' → pending → Command Center approves),
// and the printed executed agreement (printExecutedAgreement → the phone's print / save-as-PDF page).
// Differs from the web on purpose: in the dark theme the boxes are drawn dark (the web paints them light).
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { Field, Sheet } from '@/components/cpx';
import { toast } from '@/components/toast';
import { rpc } from '@/lib/carrier';
import { BlueBtn, CheckLine, printHtml, useFormInk } from '@/screens/documents/w9';
import { useCp, w } from '@/theme/cp';

const REF = 'LB-DSA';
export const CLAUSES: [string, string][] = [
  ['1. Services', 'Dispatcher (LoadBoot) uses commercial best efforts to source freight, present load options, negotiate rates, communicate with brokers/shippers on Carrier’s behalf, relay Rate Confirmations, and provide booking, paperwork and settlement support through the LoadBoot platform. Dispatcher does not guarantee any number, lane, frequency or rate of loads.'],
  ['2. Independent contractor — not a broker', 'Dispatcher is an independent contractor and is NOT a licensed freight broker, freight forwarder or motor carrier. Dispatcher takes no possession of or title to freight and is not liable for cargo loss, damage or delay. Nothing here creates an employment, agency, partnership or joint-venture relationship. Carrier at all times controls its drivers, equipment, routing and operations.'],
  ['3. Carrier authority & compliance', 'Carrier represents that it holds active USDOT/MC operating authority, employs qualified, properly licensed DOT-compliant drivers, and operates in full compliance with FMCSA/DOT regulations, including hours-of-service, drug & alcohol testing, ELD and vehicle maintenance requirements. Carrier will notify Dispatcher within 24 hours of any authority revocation, out-of-service order or insurance lapse.'],
  ['4. Insurance', 'Carrier maintains, at its own cost: auto liability of at least $1,000,000, cargo insurance of at least $100,000, and any workers’ compensation cover required by law. Hazmat operations require hazmat-level liability cover and active PHMSA registration before any hazmat load is dispatched. Carrier will provide certificates of insurance on request and ensure Dispatcher receives notice of cancellation or material change.'],
  ['5. Limited authorization', 'Carrier authorizes Dispatcher to communicate with brokers and shippers and to book loads consistent with Carrier’s stated dispatch preferences (minimum rate, equipment, lanes, radius). Each booking is either confirmed by Carrier or auto-booked within Carrier’s pre-approved limits, and every booking is recorded in the LoadBoot platform. Carrier may revoke a booking authorization at any time before dispatch.'],
  ['6. Communications & privacy', 'All operational communication between Carrier, Dispatcher and brokers runs through the LoadBoot platform, which protects Carrier’s contact identity from counterparties. Carrier agrees to keep platform contact details current and to respond promptly to dispatch messages regarding active loads.'],
  ['7. Dispatch fee', 'Fee: 5% of gross line-haul revenue per load booked through Dispatcher and delivered (e.g. $2,000 line-haul → $100). Fuel surcharges, lumper, detention, layover and TONU payments are excluded from the fee base. The fee is earned when a load is booked and delivered, and is collected by settlement deduction or invoice as selected at onboarding. No fee applies to loads Carrier sources itself.'],
  ['8. Statements, disputes & late payment', 'Dispatcher provides itemized fee statements in the platform. Carrier has a 15-day window from statement date to dispute any line item; undisputed amounts are payable per the statement terms and late amounts may accrue 1.5% per month or the maximum lawful rate, whichever is lower.'],
  ['9. Cancellations, TONU & accessorials', 'Cancelled loads, TONU, detention and layover follow Dispatcher’s published policies as shown on the platform at booking time. No dispatch fee is charged on a cancelled load unless a TONU or cancellation payment is actually received by Carrier.'],
  ['10. Platform records', 'The LoadBoot platform is the authoritative system of record for loads, rate confirmations, bookings, communications, consents, signatures and fees, and its records govern any dispute absent demonstrable error.'],
  ['11. Platform license & data', 'Dispatcher grants Carrier a limited, revocable, non-transferable license to use the LoadBoot platform for its own dispatch operations. Carrier will keep login credentials secure, will not share accounts, scrape data, or use platform data to build a competing service. Carrier’s operational data is handled per the LoadBoot Privacy Policy.'],
  ['12. Confidentiality', 'Each party keeps the other’s non-public business information confidential — including rates, broker relationships, load history and settlement terms — and uses it only to perform this Agreement. This obligation survives termination for 2 years.'],
  ['13. Non-circumvention', 'This Agreement is non-exclusive. However, during the term and for 180 days after, Carrier will not bypass Dispatcher to book directly with brokers, shippers or facilities first introduced by Dispatcher in order to avoid fees on those relationships.'],
  ['14. Term & termination', 'Effective on Carrier’s electronic acceptance. Either party may terminate with 30 days’ written notice, or immediately upon material breach, loss of operating authority, or lapse of required insurance. Fees earned before termination survive, as do Sections 10–13 and 15.'],
  ['15. Indemnity, liability & disputes', 'Carrier indemnifies and holds Dispatcher harmless from claims arising out of Carrier’s operations, drivers, equipment or cargo. Dispatcher’s total liability is capped at the fees Carrier paid in the 3 months before the claim; neither party is liable for consequential or punitive damages. This Agreement is governed by Texas law; disputes go to binding AAA arbitration in Dallas County, TX, each party bearing its own costs.'],
  ['16. Force majeure', 'Neither party is liable for delay or failure caused by events beyond its reasonable control (weather, road closures, government action, outages), provided it resumes performance promptly.'],
  ['17. General', 'Notices go to the addresses/emails on file in the platform. This Agreement plus platform-published policies form the entire agreement and replace prior discussions; amendments require both parties’ written (including electronic) consent; if any clause is unenforceable the rest stands; Carrier may not assign without Dispatcher’s consent.'],
  ['18. Electronic signature', 'Both parties consent to contract electronically (ESIGN/UETA). Carrier’s typed signature below has the same force as a handwritten signature, and Carrier confirms the signer is authorized to bind the Carrier.'],
];

const esc = (v: unknown) => String(v == null ? '' : v).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] as string);
const clausesHtml = () => CLAUSES.map((c) => '<div style="margin:11px 0"><div style="color:#0b1b33;font-weight:800;font-size:.8rem;letter-spacing:.01em;margin-bottom:2px">' + c[0] + '</div><div style="color:#3c4c66;text-align:justify">' + c[1] + '</div></div>').join('');

/** printExecutedAgreement — carrier signature + date + LoadBoot pre-signature + stamp */
export function printExecutedAgreement(o: { carrier?: string; signer?: string; date?: string; approved?: boolean; mc?: string; dot?: string; ref?: string }) {
  const stamp = o.approved ? 'EXECUTED · CC APPROVED' : 'EXECUTED';
  const html =
    '<!doctype html><html><head><meta charset="utf-8"><title>Dispatch Service Agreement</title>' +
    '<style>*{font-family:Inter,system-ui,Arial,sans-serif;box-sizing:border-box}body{margin:0;color:#0f1e36;padding:28px;max-width:820px;margin:0 auto}' +
    '.lh{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #0b1b33;padding-bottom:12px}.lh img{height:28px}.meta{text-align:right;font-size:.72rem;color:#51617a;line-height:1.6}' +
    'h1{text-align:center;font-size:1.4rem;margin:16px 0 4px}.ref{text-align:center;font-size:.74rem;color:#94a3b8;margin-bottom:12px}' +
    '.rec{font-size:.8rem;color:#334155;line-height:1.6;border-bottom:1px solid #eaf0f7;padding-bottom:10px;margin-bottom:8px}' +
    '.sb{display:grid;grid-template-columns:1fr 1fr;gap:26px;margin-top:24px;border-top:2px solid #eaf0f7;padding-top:16px}' +
    '.lbl{font-size:.7rem;text-transform:uppercase;color:#94a3b8;font-weight:800}.line{border-bottom:1.5px solid #0f1e36;min-height:32px;font-family:cursive;font-size:1.45rem;color:#0b1b33;padding:2px}' +
    '.m{font-size:.72rem;color:#51617a;margin-top:5px;line-height:1.5}.stamp{border:3px solid #12a150;color:#12a150;font-weight:800;display:inline-block;padding:5px 12px;border-radius:8px;transform:rotate(-8deg);letter-spacing:.08em;margin-top:14px}</style></head><body>' +
    '<div class="lh"><img src="https://loadboot.com/logo-full.png" alt="LoadBoot"><div class="meta">Agreement No. ' + esc(o.ref || REF) + '<br>hello@loadboot.com · dispatch@loadboot.com</div></div>' +
    '<h1>Dispatch Service Agreement</h1><div class="ref">Ref ' + esc(o.ref || REF) + ' · Effective on Carrier acceptance</div>' +
    '<div class="rec">Between <b>LoadBoot</b> (“Dispatcher”) and <b>' + esc(o.carrier || 'Carrier') + '</b>' +
    (o.mc || o.dot ? ', ' + (o.mc ? 'MC ' + esc(o.mc) : '') + (o.dot ? ' / USDOT ' + esc(o.dot) : '') : '') + ' (“Carrier”). The parties agree to the following in full:</div>' +
    clausesHtml() +
    '<div class="sb"><div><div class="lbl">Dispatcher (pre-signed)</div><div class="line" style="color:#0e7490">LoadBoot</div><div class="m">By: Authorized Signatory, LoadBoot<br>Date: January 15, 2026 (config) · Pre-signed</div></div>' +
    '<div><div class="lbl">Carrier</div><div class="line">' + esc(o.signer || '') + '</div><div class="m">By: ' + esc(o.signer || '') + ', Authorized Representative<br>Date: ' + esc(o.date || '') + '<br>e-signed · timestamp recorded</div></div></div>' +
    '<div style="text-align:center"><span class="stamp">' + stamp + '</span></div>' +
    '</body></html>';
  return printHtml(html, 'Could not open your agreement.');
}

/** openSignModal — "Dispatch Service Agreement" */
export function AgreementSheet({ onClose, onSigned }: { onClose: () => void; onSigned: () => void }) {
  const { dark } = useCp();
  const k = useFormInk();
  const [sig, setSig] = useState<{ signer_name?: string; signed_date?: string } | null>(null);
  const [nm, setNm] = useState('');
  const [dt, setDt] = useState(() => new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }));
  const [chk, setChk] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let on = true;
    rpc<any>('cc_carrier_agreement_signature', { p_org: null }).then(
      (s) => {
        if (!on || !s || !s.signer_name) return;
        setSig(s);
        setNm((v) => v || s.signer_name);
      },
      () => {},
    );
    return () => {
      on = false;
    };
  }, []);
  const sign = async () => {
    setMsg('');
    if (nm.trim().length < 3 || !chk) return setMsg('Enter your full name and check the box.');
    setBusy(true);
    try {
      await rpc('cc_carrier_sign_agreement', { p_name: nm.trim(), p_date: dt.trim() || null, p_ref: REF });
      onClose();
      toast('Agreement executed ✓ — download any time from Account → Legal & policies', 'success', 'Agreement');
      onSigned();
    } catch (e) {
      setBusy(false);
      setMsg((e as Error)?.message || 'Could not sign.');
    }
  };
  // the scroll box is a paper document: white in light, a deep card in dark
  const paper = dark ? { bg: '#0C1628', line: 'rgba(255,255,255,0.10)', h: '#EAF1FB', body: '#B9C6DB' } : { bg: '#FFFFFF', line: '#EAF0F7', h: '#0B1B33', body: '#3C4C66' };
  const cap = { fontFamily: w[800], fontSize: 9.6, letterSpacing: 0.77, color: k.faint, textTransform: 'uppercase' as const };
  return (
    <Sheet title="Dispatch Service Agreement" onClose={onClose}>
      <View>
        <View style={{ height: 300, borderWidth: 1, borderColor: paper.line, borderRadius: 12, backgroundColor: paper.bg, overflow: 'hidden', marginBottom: 8 }}>
          <ScrollView nestedScrollEnabled contentContainerStyle={{ paddingVertical: 16, paddingHorizontal: 18 }}>
            <View style={{ alignItems: 'center', borderBottomWidth: 2.5, borderBottomColor: paper.h, paddingBottom: 10, marginBottom: 10 }}>
              <Text style={{ fontFamily: w[800], fontSize: 16.3, letterSpacing: 0.33, color: paper.h }}>DISPATCH SERVICE AGREEMENT</Text>
              <Text style={{ fontFamily: w[400], fontSize: 10.9, letterSpacing: 0.65, color: k.faint, marginTop: 3 }}>{REF + ' · v2 · ' + new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
              <View style={{ flex: 1, backgroundColor: dark ? 'rgba(8,131,247,0.08)' : '#F7FBFF', borderWidth: 1, borderColor: dark ? 'rgba(8,131,247,0.25)' : '#E3EEFC', borderRadius: 9, paddingVertical: 8, paddingHorizontal: 10 }}>
                <Text style={cap}>Dispatcher</Text>
                <Text style={{ fontFamily: w[700], fontSize: 12.8, color: paper.h }}>LoadBoot</Text>
                <Text style={{ fontFamily: w[700], fontSize: 10.56, color: '#12A150' }}>✓ Pre-signed</Text>
              </View>
              <View style={{ flex: 1, backgroundColor: dark ? 'rgba(245,158,11,0.08)' : '#FFFDF5', borderWidth: 1, borderColor: dark ? 'rgba(245,158,11,0.28)' : '#F5E9C8', borderRadius: 9, paddingVertical: 8, paddingHorizontal: 10 }}>
                <Text style={cap}>Carrier</Text>
                <Text style={{ fontFamily: w[700], fontSize: 12.8, color: paper.h }}>You</Text>
                <Text style={{ fontFamily: w[700], fontSize: 10.56, color: dark ? '#FBBF24' : '#B45309' }}>✎ Countersign below</Text>
              </View>
            </View>
            {CLAUSES.map(([t, b]) => (
              <View key={t} style={{ marginVertical: 11 }}>
                <Text style={{ fontFamily: w[800], fontSize: 12.8, letterSpacing: 0.13, color: paper.h, marginBottom: 2 }}>{t}</Text>
                <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19.8, color: paper.body, textAlign: 'justify' }}>{b}</Text>
              </View>
            ))}
            <View style={{ flexDirection: 'row', gap: 14, marginTop: 14, paddingTop: 12, borderTopWidth: 1.5, borderTopColor: paper.line }}>
              <View style={{ flex: 1 }}>
                <Text style={cap}>Dispatcher (pre-signed)</Text>
                <Text style={{ fontFamily: w[400], fontStyle: 'italic', fontSize: 20, color: '#0E7490', borderBottomWidth: 1.5, borderBottomColor: paper.h, paddingVertical: 2 }}>LoadBoot</Text>
                <Text style={{ fontFamily: w[400], fontSize: 10.24, color: k.faint, marginTop: 3 }}>Authorized Signatory, LoadBoot</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={cap}>Carrier</Text>
                {sig && sig.signer_name ? (
                  <Text style={{ fontFamily: w[400], fontStyle: 'italic', fontSize: 20.8, minHeight: 28, color: paper.h, borderBottomWidth: 1.5, borderBottomColor: paper.h, paddingVertical: 2 }}>{sig.signer_name}</Text>
                ) : (
                  <Text style={{ fontFamily: w[400], fontSize: 11.52, minHeight: 28, paddingTop: 8, color: dark ? '#FBBF24' : '#B45309', borderBottomWidth: 1.5, borderStyle: 'dashed', borderBottomColor: dark ? '#FBBF24' : '#B45309' }}>countersign in the field below ↓</Text>
                )}
                <Text style={{ fontFamily: w[400], fontSize: 10.24, color: k.faint, marginTop: 3 }}>{sig && sig.signer_name ? 'Signed' + (sig.signed_date ? ' · ' + sig.signed_date : '') + ' · e-signature on record' : ''}</Text>
              </View>
            </View>
            <Text style={{ fontFamily: w[400], fontSize: 10.88, lineHeight: 16, color: k.faint, marginTop: 10, textAlign: 'center' }}>Executes immediately on your signature — LoadBoot has already signed. A copy stays in Account → Legal & policies.</Text>
          </ScrollView>
        </View>
        <Field value={nm} onChangeText={setNm} placeholder="Type your full legal name" style={{ marginTop: 6, borderColor: k.fieldLine, backgroundColor: dark ? k.field : '#FFFFFF', color: k.ink, fontSize: 16.8, fontStyle: 'italic' }} />
        <Text style={{ fontFamily: w[700], fontSize: 11.52, color: dark ? k.lbl : '#64748B', marginTop: 8, marginBottom: 3 }}>Date (editable)</Text>
        <Field value={dt} onChangeText={setDt} style={{ borderColor: k.fieldLine, backgroundColor: dark ? k.field : '#FFFFFF', color: k.ink, fontSize: 14.4 }} />
        <View style={{ marginVertical: 4 }}>
          <CheckLine on={chk} onToggle={() => setChk(!chk)}>
            I am authorized to bind the Carrier, I agree to this Agreement, and I consent to sign electronically (ESIGN/UETA).
          </CheckLine>
        </View>
        <Text style={{ fontFamily: w[400], fontSize: 12.8, minHeight: 16, color: k.err, marginBottom: 6 }}>{msg}</Text>
        <BlueBtn title={busy ? 'Signing…' : 'Sign & execute'} disabled={busy} onPress={sign} />
      </View>
    </Sheet>
  );
}
