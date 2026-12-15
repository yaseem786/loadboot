// Application status (13 Dec 2026) — what the onboarding screen shows once the application is submitted: every document
// with where it stands, and the four answer blocks that went in with it. A document that needs the carrier has its own
// button (it opens the Documents step); nothing else asks for anything. Web twin: statusPage() in loadOnboarding()
// (app/carrier/app.js, .ob2-st-* rules).
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { CpBtn, Grad, Icon, Pill } from '@/components/cp';
import type { Prefs, Prof } from '@/lib/onboarding';
import { useCp, w } from '@/theme/cp';

const sOf = (r: any) => String(r.status || 'missing').toLowerCase();
const isBad = (r: any) => ['rejected', 'expired'].includes(sOf(r));
const day = (v: unknown) => {
  const d = new Date(String(v).slice(0, 10) + 'T12:00:00');
  return isNaN(d.getTime()) ? String(v) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};
const TAG: Record<string, [string, string]> = { valid: ['green', 'Approved'], rejected: ['red', 'Needs correction'], expired: ['red', 'Expired'], missing: ['amber', 'Not uploaded'] };

function Sec({ icon, title, sub, children }: { icon: string; title: string; sub: string; children: ReactNode }) {
  const { p, x, dark } = useCp();
  return (
    <View style={{ borderWidth: 1, borderColor: p.line, borderRadius: 16, padding: 14, backgroundColor: dark ? 'rgba(255,255,255,0.035)' : '#F8FAFC' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 10 }}>
        <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: dark ? 'rgba(59,157,255,0.16)' : 'rgba(8,131,247,0.10)' }}>
          <Icon name={icon} size={16} color={dark ? '#5fb0ff' : '#0883F7'} sw={2} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: w[800], fontSize: 14.72, lineHeight: 19, color: p.ink }}>{title}</Text>
          <Text style={{ fontFamily: w[500], fontSize: 12.16, lineHeight: 17, color: x('ink3', '#64748b') }}>{sub}</Text>
        </View>
      </View>
      {children}
    </View>
  );
}

function Row({ name, small, tag, sub, need, right, children }: { name: string; small?: string; tag: [string, string]; sub: string; need?: boolean; right?: ReactNode; children?: ReactNode }) {
  const { p, x } = useCp();
  return (
    <View style={[{ paddingTop: 10, paddingBottom: 4, borderTopWidth: 1, borderTopColor: p.line, gap: 3 }, need ? { borderLeftWidth: 3, borderLeftColor: '#dc2626', paddingLeft: 10 } : null]}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: w[800], fontSize: 13.76, lineHeight: 18, color: p.ink }}>{name}</Text>
          {small ? <Text style={{ fontFamily: w[700], fontSize: 10.88, color: x('ink3', '#64748b') }}>{small}</Text> : null}
        </View>
        <Pill label={tag[1]} tone={tag[0]} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
        <Text style={{ flex: 1, fontFamily: w[500], fontSize: 12.16, lineHeight: 17, color: x('ink3', '#64748b') }}>{sub}</Text>
        {right}
      </View>
      {children}
    </View>
  );
}

export function StatusPage({ f, dpf, comp, toStep, home }: { f: Prof; dpf: Prefs; comp: any; /** open the wizard on this step */ toStep: (n: number) => void; home: () => void }) {
  const { x } = useCp();
  const rs: any[] = (comp && comp.requirements) || [];
  const mand = rs.filter((r) => r.mandatory);
  const docs = rs.filter((r) => r.mandatory || sOf(r) !== 'missing');
  const ok = mand.filter((r) => sOf(r) === 'valid').length;
  const badN = mand.filter(isBad).length;
  const missN = mand.filter((r) => sOf(r) === 'missing').length;
  const head = badN
    ? [badN === 1 ? 'One document needs a correction' : badN + ' documents need a correction', 'Upload the corrected file below and it goes straight back into review.']
    : missN
      ? [missN === 1 ? 'One document is still to upload' : missN + ' documents are still to upload', 'Add what is marked below so we can finish your review.']
      : mand.length && ok === mand.length
        ? ['Every document is approved', 'The final account check is with us now. You will get a notification the moment your account is approved.']
        : ['Your application is in review', 'Nothing is needed from you right now. We usually review documents the same working day and notify you on each decision.'];
  const fs = String(f.factoring_status || '');
  const parts: [string, string][] = [
    ['Company & authority', [f.company, f.mc ? 'MC ' + f.mc : '', f.dot ? 'DOT ' + f.dot : ''].filter(Boolean).join(' · ')],
    ['Operation & equipment', [f.home_base, f.equipment_types.join(', ')].filter(Boolean).join(' · ')],
    ['Factoring & payment', fs === 'yes' ? 'Factoring' + (f.factoring_company ? ' · ' + f.factoring_company : '') : fs === 'mixed' ? 'Some brokers factor, some direct' + (f.factoring_company ? ' · ' + f.factoring_company : '') : fs === 'interested' ? 'Direct pay · factoring recommendation asked' : 'Direct pay'],
    ['Dispatch preferences', [dpf.min_rpm ? '$' + dpf.min_rpm + ' / mile' : '', dpf.preferred_lanes].filter(Boolean).join(' · ')],
  ];
  return (
    <View>
      <View style={{ borderRadius: 22, overflow: 'hidden', padding: 18, marginBottom: 12 }}>
        <Grad colors={['#07162F', '#0B2A62', '#1257C9']} angle={150} stops={[0, 0.58, 1]} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <Text style={{ fontFamily: w[800], fontSize: 11.2, letterSpacing: 1.3, color: 'rgba(255,255,255,0.72)' }}>APPLICATION STATUS</Text>
          {mand.length ? (
            <View style={{ borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' }}>
              <Text style={{ fontFamily: w[800], fontSize: 11.84, color: '#FFFFFF' }}>{ok + ' of ' + mand.length + ' approved'}</Text>
            </View>
          ) : null}
        </View>
        <Text accessibilityRole="header" style={{ fontFamily: w[800], fontSize: 21.6, lineHeight: 27, color: '#FFFFFF', marginTop: 8 }}>{head[0]}</Text>
        <Text style={{ fontFamily: w[500], fontSize: 13.44, lineHeight: 19.5, color: 'rgba(255,255,255,0.80)', marginTop: 4 }}>{head[1]}</Text>
      </View>
      <View style={{ gap: 12 }}>
        <Sec icon="clipboard" title="Documents" sub="Each one is reviewed on its own.">
          {docs.length ? (
            docs.map((r, i) => {
              const s = sOf(r);
              const need = isBad(r) || s === 'missing';
              const sub = s === 'rejected' ? (r.note ? String(r.note) : 'Please upload a corrected version.') : s === 'expired' ? 'This one has expired. Upload the current one.' : s === 'missing' ? 'Not uploaded yet.' : s === 'valid' ? (r.expiry_date ? 'Valid to ' + day(r.expiry_date) : 'Verified') : 'With our reviewers. Nothing needed from you.';
              return (
                <Row key={(r.doc_type || r.name) + i} name={r.name} small={r.mandatory ? undefined : 'Optional'} tag={TAG[s] || ['blue', 'In review']} sub={sub} need={need}>
                  {need ? <CpBtn size="sm" title={s === 'missing' ? 'Upload' : 'Upload the corrected one'} fill={isBad(r) ? ['#dc2626', '#f87171'] : undefined} onPress={() => toStep(4)} style={{ alignSelf: 'flex-start', marginTop: 8, marginBottom: 4 }} /> : null}
                </Row>
              );
            })
          ) : (
            <Text style={{ fontFamily: w[500], fontSize: 12.16, color: x('ink3', '#64748b') }}>No documents on file yet.</Text>
          )}
        </Sec>
        <Sec icon="check" title="Your answers" sub="Submitted with your application.">
          {parts.map(([name, sub], i) => (
            <Row key={name} name={name} tag={['blue', 'Submitted']} sub={sub || 'On file'}
              right={
                <Pressable accessibilityRole="button" accessibilityLabel={'View or edit ' + name} onPress={() => toStep(i)} hitSlop={10}>
                  <Text style={{ fontFamily: w[800], fontSize: 13.12, color: x('link', '#0883F7') }}>View</Text>
                </Pressable>
              }
            />
          ))}
        </Sec>
      </View>
      <CpBtn title="Back to dashboard" onPress={home} style={{ alignSelf: 'stretch', marginTop: 16 }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 12 }}>
        <Icon name="lock" size={12} color="#94a3b8" sw={2} />
        <Text style={{ flexShrink: 1, fontFamily: w[500], fontSize: 11.84, color: '#94a3b8' }}>We notify you on every decision. You do not need to keep this page open.</Text>
      </View>
    </View>
  );
}
