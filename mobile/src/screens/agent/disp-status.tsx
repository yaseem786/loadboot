// The dispatcher home's status cards (app/carrier/app.js :1566-1745) and the re-apply card
// (app/agent/dispatcher-reapply.js): the identity-document card, the "on the candidate list" banner, the referral
// upsell, the status card, the rejected panel, the re-apply card, assigned carriers, latest salary and the
// compliance rules. Words are the web's; emoji become line icons.
import { useCallback, useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';

import { CpBtn } from '@/components/cp';
import { Chip } from '@/components/cpx';
import { Glyph } from '@/components/glyph';
import { useAgent } from '@/lib/agent';
import { dispatcherReapply, dispatcherSubmitId, REJ_LABEL, ST_MSG, type DispProfile, type DispStatus } from '@/lib/agent-disp';
import { rpc } from '@/lib/carrier';
import { uploadDocument } from '@/lib/documents';
import { pickFile, takePhoto, type Picked } from '@/lib/my-loads';
import { w } from '@/theme/cp';

import { AgCard, Sub, useAx } from './kit';

const kick = { fontFamily: w[800], fontSize: 11.2, letterSpacing: 1.6 } as const;
const head = (c: string) => ({ fontFamily: w[800], fontSize: 19.5, lineHeight: 23.5, color: c, marginTop: 7, marginBottom: 4 }) as const;

/** idVerifyCard — always shown: orange "action needed" with no ID on file, a calm "on file" card with one */
export function IdVerifyCard({ prof }: { prof: DispProfile }) {
  const { p, dark } = useAx();
  const x = p.x;
  const [sk, setSk] = useState(() => prof.skills || {});
  const onFile = !!sk.id_doc;
  const [wasOnFile] = useState(onFile);
  const [line, setLine] = useState<[string, string] | null>(null);
  const [busy, setBusy] = useState(false);
  const past = ['trial', 'verified', 'active'].includes(prof.status);
  const [fold, setFold] = useState(!onFile && past); // ux-audit A1: on a phone the past-test reminder folds to one line
  let when = '';
  try {
    when = sk.id_uploaded_at ? new Date(sk.id_uploaded_at).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  } catch {
    when = '';
  }
  const warn = dark ? '#FDBA74' : x.warn;
  const pick = async (how: 'file' | 'photo') => {
    let f: Picked | null = null;
    try {
      f = how === 'photo' ? await takePhoto() : await pickFile();
    } catch (e) {
      setLine([x.danger, 'Upload failed — ' + ((e as Error).message || 'please try again') + '.']);
      return;
    }
    if (!f) return;
    setBusy(true);
    setLine([x.ink3, 'Uploading…']);
    try {
      const up = await uploadDocument(f, 'dispatcher_id');
      const r = await dispatcherSubmitId(up.path, up.fileName);
      if (r && r.error) throw new Error(r.error);
      setSk((s) => ({ ...s, id_doc: up.path, id_name: up.fileName, id_uploaded_at: new Date().toISOString() }));
      setLine([x.ok, '✓ ' + up.fileName + (wasOnFile ? ' received — it replaces the previous file.' : ' received.') + ' Verification usually completes within one business day.']);
    } catch (e) {
      setLine([x.danger, 'Upload failed — ' + ((e as Error).message || 'please try again') + '.']);
    } finally {
      setBusy(false);
    }
  };
  if (fold && !onFile)
    return (
      <CpBtnRow
        onPress={() => setFold(false)}
        text="Government ID still needed — tap to upload"
        color={warn}
        bg={dark ? 'rgba(251,146,60,0.14)' : '#FFF4EA'}
        line="rgba(251,146,60,0.5)"
      />
    );
  const calm = wasOnFile;
  return (
    <View
      style={{
        borderRadius: 18,
        padding: 20,
        paddingHorizontal: 22,
        borderWidth: 1.5,
        borderColor: calm ? p.line : 'rgba(251,146,60,0.5)',
        backgroundColor: calm ? x.panel : dark ? 'rgba(251,146,60,0.12)' : '#FFF4EA',
      }}
    >
      <Text style={[kick, { color: calm ? x.ink3 : warn }]}>{calm ? 'IDENTITY DOCUMENT — ON FILE' : 'ACTION NEEDED — IDENTITY VERIFICATION'}</Text>
      <Text style={head(p.ink)}>
        {calm ? 'Your government ID is on file' : past ? 'Upload a government ID before your first carrier hand-over' : 'Upload a government ID to continue'}
      </Text>
      <Sub style={{ lineHeight: 22 }}>
        {calm
          ? 'Wrong file, unreadable, expired, or LoadBoot asked for a new one? Upload a different file below — the new upload replaces the current one.'
          : 'Every LoadBoot dispatcher is verified before a carrier account is handed over — you will hold that carrier’s authority documents and speak to brokers in their name. We check that the name and country on your application match your ID.' +
            (past ? '' : ' Applications without a verified ID are not moved to the skills test.')}
      </Sub>
      {calm ? <Text style={{ marginTop: 10, fontFamily: w[800], fontSize: 13.4, color: x.ink2 }}>Upload a different file</Text> : null}
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
        <CpBtn title="Choose file" icon="upload" ghost={calm} busy={busy} disabled={busy} onPress={() => pick('file')} style={{ flex: 1 }} />
        {Platform.OS !== 'web' ? <CpBtn title="Take photo" icon="camera" ghost disabled={busy} onPress={() => pick('photo')} style={{ flex: 1 }} /> : null}
      </View>
      <Text style={{ marginTop: 8, fontFamily: w[400], fontSize: 13, lineHeight: 20.8, color: line ? line[0] : x.ink3 }}>
        {line
          ? line[1]
          : calm
            ? 'On file: ' + (sk.id_name || 'your ID') + (when ? ', uploaded ' + when : '') + '. Choosing a new file replaces it · PDF or photo · up to 25 MB · stored privately.'
            : 'Passport, national ID or driver’s licence · PDF or photo · up to 25 MB. Stored privately — only LoadBoot staff can open it.'}
      </Text>
    </View>
  );
}

/** the folded <details> summary line */
function CpBtnRow({ onPress, text, color, bg, line }: { onPress: () => void; text: string; color: string; bg: string; line: string }) {
  return (
    <View style={{ borderRadius: 14, borderWidth: 1.5, borderColor: line, backgroundColor: bg }}>
      <Text
        onPress={onPress}
        accessibilityRole="button"
        style={{ minHeight: 44, paddingVertical: 12, paddingHorizontal: 14, fontFamily: w[800], fontSize: 13.4, color, textAlignVertical: 'center' }}
      >
        {'⚠  ' + text}
      </Text>
    </View>
  );
}

/** waitBanner — screening / skills_test */
export function WaitBanner() {
  const { p, dark } = useAx();
  return (
    <View
      style={{
        borderRadius: 18,
        padding: 20,
        paddingHorizontal: 22,
        borderWidth: 1.5,
        borderColor: 'rgba(74,222,128,0.45)',
        backgroundColor: dark ? 'rgba(34,197,94,0.12)' : '#ECFBF1',
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Glyph name="check" size={18} color={p.x.ok} sw={2.4} />
        <Text style={{ flex: 1, fontFamily: w[800], fontSize: 16.8, lineHeight: 22, color: p.x.ok }}>Application received — you’re on the candidate list</Text>
      </View>
      <Sub style={{ marginTop: 6, lineHeight: 22 }}>
        Your dispatcher application is submitted and saved on LoadBoot’s dispatcher candidate list. Whenever LoadBoot hires, we select directly from this list — you don’t need to
        do anything else. If you’re shortlisted, we’ll reach out by email or phone for the next step (skills test → paid trial). Keep your phone reachable.
      </Sub>
    </View>
  );
}

/** referralUpsell — screening / skills_test / trial (kept as on the web until the owner decides; see the checklist) */
export function ReferralUpsell() {
  const { p, dark } = useAx();
  const { optedIn, go, restart } = useAgent();
  const [st, setSt] = useState<'idle' | 'busy' | 'again'>('idle');
  const act = async () => {
    if (optedIn) return go('referral');
    setSt('busy');
    try {
      await rpc('agent_referral_opt_in', {});
      go('referral');
      restart();
    } catch {
      setSt('again');
    }
  };
  return (
    <View style={{ borderRadius: 18, padding: 20, paddingHorizontal: 22, borderWidth: 1.5, borderColor: 'rgba(252,83,5,0.5)', backgroundColor: dark ? '#122A4A' : '#FFF6F0' }}>
      <Text style={[kick, { color: dark ? '#FF9C66' : p.x.warn }]}>WHILE YOU WAIT — START EARNING TODAY</Text>
      <Text style={head(p.ink)}>Your trucking network is worth 1% of every load — forever</Text>
      <Sub style={{ lineHeight: 22 }}>
        You clearly know trucking — that network is money. Refer carriers or brokers with your personal link: every load they run on LoadBoot pays you 1% of gross, for as long as
        they keep running. No cap, no cost to them, paid monthly. Many of our dispatcher candidates earn from referrals before their first shift.
      </Sub>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
        <CpBtn title="See how earnings work" ghost onPress={() => go('earnings')} style={{ flex: 1 }} />
        <CpBtn
          title={st === 'busy' ? 'Activating…' : st === 'again' ? 'Try again' : 'Activate my referral link'}
          icon="zap"
          busy={st === 'busy'}
          disabled={st === 'busy'}
          onPress={act}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
}

/** "Your dispatcher status" — the pill, the team's note and the salary terms */
export function StatusCard({ prof, fold }: { prof: DispProfile; /** above the workspace: folded to its title until tapped (:414) */ fold?: boolean }) {
  const { p } = useAx();
  const [open, setOpen] = useState(false);
  const st = ST_MSG[prof.status] || ST_MSG.applied;
  const cur = prof.currency || 'PKR';
  if (fold && !open)
    return (
      <AgCard
        icon="user"
        title="Your dispatcher status"
        tour="disp-status"
        onPress={() => setOpen(true)}
        right={
          <View style={{ transform: [{ rotate: '90deg' }] }}>
            <Glyph name="chevron" size={16} color={p.x.ink3} sw={2.2} />
          </View>
        }
      />
    );
  return (
    <AgCard
      icon="user"
      title="Your dispatcher status"
      tour="disp-status"
      onPress={fold ? () => setOpen(false) : undefined}
      right={fold ? <View style={{ transform: [{ rotate: '-90deg' }] }}><Glyph name="chevron" size={16} color={p.x.ink3} sw={2.2} /></View> : undefined}
    >
      <View style={{ flexDirection: 'row' }}>
        <View style={{ borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12, backgroundColor: p.x.panel }}>
          <Text style={{ fontFamily: w[800], fontSize: 13, color: p.x[st[0]] }}>{st[1]}</Text>
        </View>
      </View>
      {prof.review_note ? <Sub>{'Note from the team: ' + prof.review_note}</Sub> : null}
      {prof.base_salary ? (
        <Sub>
          {'Salary terms: base ' +
            cur +
            ' ' +
            Number(prof.base_salary).toLocaleString() +
            ' + ' +
            cur +
            ' ' +
            Number(prof.per_truck || 0).toLocaleString() +
            ' per active truck + performance bonus.'}
        </Sub>
      ) : null}
    </AgCard>
  );
}

/** rejPanel9 — the decision, the team's own note and the named points to close */
export function RejPanel({ prof }: { prof: DispProfile }) {
  const { p, dark } = useAx();
  const x = p.x;
  const rr = (Array.isArray(prof.reject_reasons) ? prof.reject_reasons : []).filter(Boolean);
  const danger = dark ? '#FCA5A5' : x.danger;
  const warn = dark ? '#FDBA74' : x.warn;
  return (
    <View style={{ borderRadius: 20, padding: 20, paddingBottom: 18, borderWidth: 1.5, borderColor: 'rgba(248,113,113,0.45)', backgroundColor: dark ? '#1B1A2A' : '#FFF4F4' }}>
      <Text style={[kick, { color: danger }]}>LOADBOOT DISPATCH · APPLICATION STATUS</Text>
      <Text style={[head(p.ink), { fontSize: 21 }]}>Not approved at this time</Text>
      <Sub style={{ lineHeight: 21.5 }}>
        Your account stays open and every answer you gave is saved. This is not the end of the road — close the points below, then apply again.
      </Sub>
      {prof.review_note ? (
        <View
          style={{ marginTop: 12, borderRadius: 12, padding: 12, paddingHorizontal: 14, backgroundColor: x.panel, borderLeftWidth: 3, borderLeftColor: 'rgba(248,113,113,0.8)' }}
        >
          <Text style={[kick, { fontSize: 10.6, color: danger, marginBottom: 5 }]}>NOTE FROM THE TEAM</Text>
          <Text selectable style={{ fontFamily: w[400], fontSize: 13.9, lineHeight: 23.6, color: p.ink }}>
            {prof.review_note}
          </Text>
        </View>
      ) : null}
      {rr.length ? (
        <View style={{ marginTop: 13 }}>
          <Text style={[kick, { fontSize: 10.6, color: warn, marginBottom: 7 }]}>WHAT TO CLOSE BEFORE YOU APPLY AGAIN</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
            {rr.map((c) => (
              <Chip key={c} bg="rgba(252,83,5,0.12)" line="rgba(252,83,5,0.45)" fg={warn}>
                {REJ_LABEL[c] || c}
              </Chip>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const fmtDate = (iso: string) => {
  try {
    return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  } catch {
    return String(iso || '');
  }
};

/** reapplyCard (dispatcher-reapply.js) — the server decides: cooldown, limit or open */
export function ReapplyCard({ onReopened }: { onReopened: () => void }) {
  const { p, dark } = useAx();
  const x = p.x;
  const [r, setR] = useState<any>(undefined);
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    let a: any = null;
    try {
      a = await dispatcherReapply(true);
    } catch (e) {
      a = { error: (e as Error).message || 'error' };
    }
    setNow(Date.now());
    setR(a);
  }, []);
  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);
  const daysUntil = (iso: string) => Math.max(1, Math.ceil((new Date(iso).getTime() - now) / 86400000));
  const link = x.link;
  const panel = (k: string, kc: string, h: string, border: string, kids: React.ReactNode) => (
    <View style={{ borderRadius: 20, padding: 20, paddingBottom: 18, borderWidth: 1.5, borderColor: border, backgroundColor: dark ? '#122A4D' : '#F1F7FF' }}>
      <Text style={[kick, { color: kc }]}>{k}</Text>
      <Text style={head(p.ink)}>{h}</Text>
      <View accessibilityLiveRegion="polite" style={{ gap: 0 }}>
        {kids}
      </View>
    </View>
  );
  const blue = 'rgba(8,131,247,0.45)';
  if (r === undefined) return panel('RE-APPLY', link, 'Apply again', blue, <Sub>Checking when you can re-apply…</Sub>);
  if (!r || r.error)
    return panel(
      'RE-APPLY',
      link,
      'Apply again',
      blue,
      <>
        <Sub style={{ lineHeight: 22, color: x.danger }}>We could not check your re-application status just now. Please refresh in a moment.</Sub>
        <CpBtn title="Try again" size="sm" fit onPress={load} style={{ marginTop: 10 }} />
      </>,
    );
  if (r.reason === 'not_rejected') return null;
  if (r.reason === 'limit')
    return panel(
      'RE-APPLY · CLOSED',
      link,
      'You have used all your re-applications',
      p.line,
      <Sub style={{ lineHeight: 22 }}>
        {'All ' +
          (r.max || 3) +
          ' re-applications for this role have been used. If your situation has changed materially — your own load-board account, US carriers you have dispatched — write to hello@loadboot.com and we will take another look.'}
      </Sub>,
    );
  if (r.reason === 'cooldown') {
    const n = daysUntil(r.available_at);
    const total = 14;
    const done = Math.max(0, Math.min(total, total - n));
    return panel(
      'RE-APPLY · OPENS ' + fmtDate(r.available_at).toUpperCase(),
      link,
      'You can apply again in ' + n + ' day' + (n === 1 ? '' : 's'),
      blue,
      <>
        <Sub style={{ lineHeight: 22 }}>
          {'Your account and every answer you gave are kept. On ' + fmtDate(r.available_at) + ' this card turns into a button and your application reopens pre-filled.'}
        </Sub>
        <View style={{ height: 8, borderRadius: 99, backgroundColor: x.panel, overflow: 'hidden', marginTop: 12 }}>
          <View style={{ height: '100%', width: Math.round((done / total) * 100) + '%', borderRadius: 99, backgroundColor: '#0883F7' }} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
          <Text style={{ fontFamily: w[800], fontSize: 11.8, letterSpacing: 0.6, color: dark ? '#8FB4E0' : x.ink3 }}>{n + ' DAY' + (n === 1 ? '' : 'S') + ' LEFT'}</Text>
          <Text style={{ fontFamily: w[800], fontSize: 11.8, letterSpacing: 0.6, color: dark ? '#8FB4E0' : x.ink3 }}>{fmtDate(r.available_at).toUpperCase()}</Text>
        </View>
        <View style={{ marginTop: 14, borderRadius: 12, padding: 12, paddingHorizontal: 14, backgroundColor: x.panel, borderWidth: 1, borderColor: p.line }}>
          <Text style={[kick, { fontSize: 10.6, color: dark ? '#FDBA74' : x.warn, marginBottom: 6 }]}>USE THE TIME FOR THIS</Text>
          <Sub style={{ lineHeight: 22.8 }}>
            Close the points named above. The load board does not have to be in your own name, and you do not need a board at all — an employer’s or a carrier’s login, Facebook or
            WhatsApp freight groups, brokers you already work with, or direct shippers all count. What we need is two loads you found and booked yourself: the lane, the broker, the
            month and the rate.
          </Sub>
        </View>
      </>,
    );
  }
  const left = Math.max(0, (r.remaining || 1) - 1);
  const reopen = async () => {
    if (busy) return;
    setBusy(true);
    setErr('');
    let res: any = null;
    try {
      res = await dispatcherReapply(false);
    } catch (e) {
      res = { error: (e as Error).message || 'error' };
    }
    if (res && res.ok) return onReopened();
    if (res && res.reason && res.reason !== 'conflict') {
      setBusy(false);
      return setR(res);
    }
    setBusy(false);
    setErr('That did not go through. Please try again.');
  };
  return panel(
    'RE-APPLY · OPEN NOW',
    x.ok,
    'You can apply again',
    'rgba(74,222,128,0.5)',
    <>
      <Sub style={{ lineHeight: 22 }}>
        Your previous answers are saved. We reopen your application as a draft with everything filled in — update what has changed, close the points above, and submit it for a
        fresh review.
      </Sub>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 11 }}>
        <Chip bg="rgba(34,197,94,0.12)" line="rgba(74,222,128,0.4)" fg={x.ok}>
          ✓ Answers kept
        </Chip>
        <Chip bg={x.panel} fg={x.ink2}>
          {left + ' re-application' + (left === 1 ? '' : 's') + ' left after this'}
        </Chip>
      </View>
      <CpBtn title={busy ? 'Opening your application…' : 'Update my application & re-apply'} size="lg" busy={busy} disabled={busy} onPress={reopen} style={{ marginTop: 14 }} />
      {err ? (
        <Text accessibilityRole="alert" style={{ marginTop: 8, fontFamily: w[400], fontSize: 13, color: x.danger }}>
          {err}
        </Text>
      ) : null}
    </>,
  );
}

/** "Your assigned carriers (n)" with each carrier's SOP, and the latest salary line */
export function AsgCards({ d, prof }: { d: DispStatus; prof: DispProfile }) {
  const { p } = useAx();
  const x = p.x;
  const asg = (d.assignments || []).filter((a: any) => a.status !== 'ended');
  if (!asg.length) {
    if (prof.status === 'active' || prof.status === 'verified')
      return (
        <AgCard icon="truck" title="Assigned carriers">
          <Sub>No carrier assigned yet — you’ll be notified the moment the Command Center assigns one.</Sub>
        </AgCard>
      );
    return null;
  }
  return (
    <>
      <AgCard icon="truck" title={'Your assigned carriers (' + asg.length + ')'}>
        {asg.map((a: any, i: number) => {
          const s = a.sop || {};
          return (
            <View key={a.id || i} style={{ paddingVertical: 10, borderBottomWidth: i === asg.length - 1 ? 0 : 1, borderBottomColor: p.line, gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <Text style={{ fontFamily: w[800], fontSize: 14.4, color: p.ink }}>{a.carrier || 'Carrier'}</Text>
                <Chip bg={x.panel} fg={x.ok}>
                  {(a.trucks || 0) + ' trucks · ' + a.status}
                </Chip>
              </View>
              {s.scope_value ? <Sub style={{ color: x.link }}>{'Your scope: ' + s.scope_value + ' — only source loads that fit this scope.'}</Sub> : null}
              {s.lanes ? <Sub>{'Lanes: ' + s.lanes}</Sub> : null}
              {s.min_rate ? <Sub>{'Min rate/mile: ' + s.min_rate}</Sub> : null}
              {s.equipment ? <Sub>{'Equipment: ' + s.equipment}</Sub> : null}
              {s.home_time ? <Sub>{'Home-time: ' + s.home_time}</Sub> : null}
              {s.rules ? <Sub>{'Rules: ' + s.rules}</Sub> : null}
              {!s.lanes && !s.rules && !s.scope_value ? <Sub>SOP will appear here once the Command Center sets it.</Sub> : null}
            </View>
          );
        })}
      </AgCard>
      {d.salary ? (
        <AgCard icon="wallet" title="Latest salary">
          <Sub>{(d.salary.currency || 'PKR') + ' ' + Number(d.salary.total || 0).toLocaleString() + ' · ' + (d.salary.active_trucks || 0) + ' trucks · ' + d.salary.status}</Sub>
        </AgCard>
      ) : null}
    </>
  );
}

const RULES: [boolean, string][] = [
  [true, 'Book every load under the CARRIER’s own authority (rate con names the carrier, not you or LoadBoot).'],
  [true, 'Source loads only within your assigned SCOPE for each carrier — never take a load two of your carriers could both haul.'],
  [true, 'Go through a broker for freight — never solicit shippers directly.'],
  [false, 'Never touch or route freight money — the broker pays the carrier/factor; LoadBoot bills its fee to the carrier.'],
  [false, 'Never re-broker or re-assign a booked load to another carrier.'],
  [false, 'Never accept a load first and then hunt for a truck.'],
];

/** "Compliance rules — never break these" */
export function RulesCard() {
  const { p } = useAx();
  const x = p.x;
  return (
    <AgCard icon="scale" title="Compliance rules — never break these" tour="disp-rules">
      {RULES.map(([ok, t]) => (
        <View key={t} style={{ flexDirection: 'row', gap: 9, alignItems: 'flex-start' }}>
          <View style={{ marginTop: 3 }}>
            <Glyph name={ok ? 'check' : 'x'} size={15} color={ok ? x.ok : x.danger} sw={2.4} />
          </View>
          <Sub style={{ flex: 1, lineHeight: 22 }}>{t}</Sub>
        </View>
      ))}
      <Sub style={{ marginTop: 4 }}>These keep you a bona fide agent of the carrier (FMCSA 88 FR 39368), not an unlicensed broker. Questions: hello@loadboot.com</Sub>
    </AgCard>
  );
}
