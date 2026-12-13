// The dispatcher skills test (app/agent/skills-test.js, bl_disp_0306 / 0317): briefing → live test (one question at
// a time, navigator, server-owned clock, save as you type, flag for review, paste counted) → receipt, or the
// expired / not-assigned card. The server owns the clock, the attempt and the questions; this only paints them.
// Words are the web's.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform, Pressable, ScrollView, Text, View } from 'react-native';

import { CpBtn } from '@/components/cp';
import { Field, Sheet } from '@/components/cpx';
import { Glyph } from '@/components/glyph';
import { SkelCard } from '@/components/skeleton';
import Svg, { Circle } from 'react-native-svg';
import { rpc } from '@/lib/carrier';
import { peekRpc, rpcCached } from '@/lib/rcache';
import { useCp, w } from '@/theme/cp';

import { Sub } from './kit';

type Q = {
  id: string;
  kind: string;
  prompt: string;
  context?: string;
  hint?: string;
  options?: { k: string; text: string }[];
  answer?: string;
  max_points?: number;
  suggested_minutes?: number;
  section?: string;
  domain?: string;
};
type TestState = Record<string, any> & { state?: string; error?: string; questions?: Q[]; remaining?: number };

const mmss = (s: number) => {
  s = Math.max(0, s | 0);
  const m = Math.floor(s / 60);
  return String(m).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
};
const whenET = (iso: string) => {
  try {
    return new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET';
  } catch {
    return '';
  }
};
const timeLeft = (iso: string, now: number) => {
  const hh = Math.max(0, Math.round((new Date(iso).getTime() - now) / 3600000));
  return hh >= 48 ? Math.floor(hh / 24) + ' days' : hh + ' hours';
};

/** the page: `top` (the ID card, the chooser's tabs) sits above whatever the test state draws */
export function DispTest({ top }: { top?: ReactNode }) {
  const [d, setD] = useState<TestState | undefined>(() => peekRpc<TestState>('dispatcher_test_my', {}));
  const load = useCallback(async () => {
    let r: TestState;
    try {
      r = await rpcCached<TestState>('dispatcher_test_my', {});
    } catch (e) {
      r = { error: (e as Error).message || 'could not load the test' };
    }
    setD(r);
  }, []);
  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);
  if (d && !d.error && d.state === 'in_progress') return <Live key={String(d.started_at || 'live')} d={d} reload={load} top={top} />;
  return (
    <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 110, gap: 14 }}>
      {top}
      {!d ? (
        <SkelCard />
      ) : d.error ? (
        <Card>
          <Sub>{'Could not open the test (' + (d.error || 'unknown error') + '). Pull to refresh and try again.'}</Sub>
          <CpBtn title="Try again" size="sm" fit onPress={load} />
        </Card>
      ) : d.state === 'invited' ? (
        <Briefing d={d} reload={load} />
      ) : d.state === 'submitted' || d.state === 'scored' ? (
        <Receipt d={d} />
      ) : (
        <Dead d={d} />
      )}
    </ScrollView>
  );
}

function Card({ children, style }: { children: ReactNode; style?: object }) {
  const { p } = useCp();
  return <View style={[{ borderRadius: 18, padding: 20, gap: 10, backgroundColor: p.x.panel, borderWidth: 1, borderColor: p.line }, style]}>{children}</View>;
}

export function Hero({ title, kicker, sub, accent }: { title: string; kicker: string; sub?: string; accent?: string }) {
  const { p, dark } = useCp();
  return (
    <View style={{ borderRadius: 18, padding: 22, backgroundColor: dark ? '#0D2A4D' : '#EAF3FE', borderWidth: 1, borderColor: accent || 'rgba(8,131,247,0.35)' }}>
      <Text style={{ fontFamily: w[800], fontSize: 11.5, letterSpacing: 1.4, color: p.x.link }}>{kicker}</Text>
      <Text style={{ fontFamily: w[800], fontSize: 23, lineHeight: 27.6, color: p.ink, marginTop: 6, marginBottom: 4 }}>{title}</Text>
      {sub ? <Sub style={{ lineHeight: 21.5 }}>{sub}</Sub> : null}
    </View>
  );
}

function Fact({ h, s }: { h: string; s: string }) {
  const { p } = useCp();
  return (
    <View style={{ borderRadius: 12, padding: 12, paddingHorizontal: 14, backgroundColor: 'rgba(8,131,247,0.06)', borderWidth: 1, borderColor: 'rgba(8,131,247,0.2)' }}>
      <Text style={{ fontFamily: w[800], fontSize: 14.4, color: p.x.link }}>{h}</Text>
      <Sub style={{ marginTop: 3 }}>{s}</Sub>
    </View>
  );
}

function Briefing({ d, reload }: { d: TestState; reload: () => void }) {
  const { p, dark } = useCp();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [now] = useState(() => Date.now());
  const n = d.question_count || '—';
  const secs =
    Array.isArray(d.sections) && d.sections.length
      ? d.sections.map((x: any) => x.label || x).join(' · ')
      : 'rate maths, broker vetting, hours of service, paperwork, negotiation, market, equipment';
  const start = async () => {
    setBusy(true);
    setMsg('');
    let r: any;
    try {
      r = await rpc('dispatcher_test_start', {});
    } catch (e) {
      r = { error: (e as Error).message || 'could not start' };
    }
    if (r && r.error) {
      setBusy(false);
      setMsg(String(r.error));
      return;
    }
    reload();
  };
  const rule = (icon: string, title: string, body: string) => (
    <View key={title} style={{ flexDirection: 'row', gap: 12, paddingVertical: 9, borderTopWidth: 1, borderTopColor: p.line }}>
      <View style={{ width: 32, height: 32, borderRadius: 9, backgroundColor: 'rgba(8,131,247,0.14)', alignItems: 'center', justifyContent: 'center' }}>
        <Glyph name={icon} size={16} color={p.x.link} sw={2} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: w[800], fontSize: 13.6, lineHeight: 20, color: p.ink }}>{title}</Text>
        <Sub>{body}</Sub>
      </View>
    </View>
  );
  return (
    <>
      <Hero
        title="Your dispatcher skills test"
        kicker="LOADBOOT DISPATCH"
        sub={n + ' questions about real dispatch situations — the last step before a paid trial on a live carrier account.'}
      />
      <Card>
        <Fact h={d.minutes + ' minutes'} s="The clock starts when you press Start and runs on our server — closing this tab does not pause it." />
        <Fact h={n + ' questions'} s={secs + '.'} />
        <Fact h="One attempt" s="Answers save as you type. Move between questions freely until you submit." />
        <Text style={{ marginTop: 6, fontFamily: w[800], fontSize: 14.4, color: p.ink }}>What this test is</Text>
        <View>
          {rule('clock', d.minutes + ' minutes, one sitting.', 'There is no pause button. Give yourself a clear block of time.')}
          {rule('chart', 'Some questions are arithmetic.', 'Use a calculator — we expect you to. Show the numbers you used, not just the answer.')}
          {rule('route', 'Your questions are drawn from a larger bank.', 'Two candidates do not get the same test, so comparing notes does not help.')}
          {rule(
            'doc',
            'Your own words.',
            'Pasting is off on the written questions and we can see it. Everyone who passes also does a short live broker-call role-play — an answer you cannot defend out loud counts for nothing.',
          )}
          {rule(
            'check',
            'There is no trick.',
            'This is the work: read a rate con, run the math, spot the risk, write the e-mail. If you do this job well you will do well here. If you do not know something, write “I don’t know” — an honest gap costs far less than an answer you cannot defend.',
          )}
        </View>
        {d.start_by ? (
          <Text
            style={{
              marginTop: 4,
              padding: 11,
              paddingHorizontal: 14,
              borderRadius: 10,
              backgroundColor: 'rgba(251,146,60,0.1)',
              borderWidth: 1,
              borderColor: 'rgba(251,146,60,0.35)',
              color: dark ? '#FDBA74' : p.x.warn,
              fontFamily: w[400],
              fontSize: 13.6,
              lineHeight: 21.8,
            }}
          >
            {'You can take the test any time in the next ' +
              timeLeft(d.start_by, now) +
              ' — the invitation closes ' +
              whenET(d.start_by) +
              '. You do not have to wait: start today if you are ready. If it lapses, ask us for a new one.'}
          </Text>
        ) : null}
        <CpBtn title={busy ? 'Starting…' : 'Start the test'} size="lg" busy={busy} disabled={busy} onPress={start} style={{ marginTop: 6 }} />
        {msg ? <Text style={{ fontFamily: w[600], fontSize: 13.6, color: p.x.danger }}>{msg}</Text> : null}
      </Card>
    </>
  );
}

function Receipt({ d }: { d: TestState }) {
  const { p } = useCp();
  const passed = d.result === 'pass';
  const hasScore = d.score != null;
  const max = Number(d.max_score) || 100;
  const pct = hasScore ? Math.round((Number(d.score) / max) * 100) : 0;
  const next = passed
    ? [
        '1. Open the Choose your carrier tab — every carrier open for a dedicated dispatcher is there with its full fleet book: equipment, trucks, floor, radius, the age of the authority. Names and contacts come after LoadBoot confirms.',
        '2. Read and accept the contact rules, then choose. LoadBoot confirms it and your paid trial begins on that live account: 10 working days, commission on every load you deliver.',
      ]
    : [
        '1. We read every answer ourselves — this is not machine-marked.',
        '2. If it looks right, you negotiate one real load with us — we play the broker.',
        '3. After that comes the paid trial on a live carrier account.',
      ];
  const tail = passed
    ? 'Nothing else is needed from you — the tab is one tap away, at the top of this page.'
    : 'You will hear from us by e-mail. Nothing else is needed from you right now.';
  return (
    <>
      {passed ? (
        <Hero
          title="You passed the skills test"
          kicker="LOADBOOT DISPATCH · RESULT"
          sub={'Your written test is approved' + (d.result_at ? ' on ' + whenET(d.result_at) : '') + '. Welcome to the next step.'}
          accent="rgba(74,222,128,0.55)"
        />
      ) : (
        <Hero title="Test submitted" kicker="LOADBOOT DISPATCH" sub="Thank you — your answers are with us." accent="rgba(74,222,128,0.45)" />
      )}
      <Card>
        <View style={{ flexDirection: 'row', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
          {hasScore ? (
            <View style={{ width: 118, height: 118, alignItems: 'center', justifyContent: 'center' }}>
              <Svg width={118} height={118} style={{ position: 'absolute' }}>
                <Circle cx={59} cy={59} r={53} stroke={p.x.panel} strokeWidth={12} fill="none" />
                <Circle
                  cx={59}
                  cy={59}
                  r={53}
                  stroke="#4ade80"
                  strokeWidth={12}
                  fill="none"
                  strokeLinecap="round"
                  strokeDasharray={`${(2 * Math.PI * 53 * pct) / 100} ${2 * Math.PI * 53}`}
                  transform="rotate(-90 59 59)"
                />
              </Svg>
              <Text style={{ fontFamily: w[800], fontSize: 27, color: p.ink }}>{String(d.score)}</Text>
              <Text style={{ fontFamily: w[800], fontSize: 11, letterSpacing: 1.1, color: p.x.link, marginTop: 3 }}>{'/ ' + max}</Text>
            </View>
          ) : null}
          <View style={{ flex: 1, minWidth: 200, gap: 8 }}>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <View style={{ borderRadius: 999, paddingVertical: 5, paddingHorizontal: 11, backgroundColor: p.x.panel }}>
                <Text style={{ fontFamily: w[800], fontSize: 13, color: p.x.ok }}>{passed ? '✓ Passed' : '✓ Submitted'}</Text>
              </View>
              {d.submitted_at ? <Sub>{'submitted ' + whenET(d.submitted_at)}</Sub> : null}
            </View>
            {hasScore ? (
              <Sub>{'Your score: ' + d.score + ' of ' + max + ' points (' + pct + '%). Every answer was read by a person, not a machine.'}</Sub>
            ) : passed ? (
              <Sub>Your score will appear here once it is released.</Sub>
            ) : null}
          </View>
        </View>
        <Text style={{ marginTop: 6, fontFamily: w[800], fontSize: 14.4, color: p.ink }}>What happens next</Text>
        {next.map((t) => (
          <Sub key={t} style={{ lineHeight: 23.4 }}>
            {t}
          </Sub>
        ))}
        <Sub style={{ marginTop: 4, opacity: 0.85 }}>{tail}</Sub>
      </Card>
    </>
  );
}

function Dead({ d }: { d: TestState }) {
  const expired = d.state === 'expired';
  return (
    <>
      <Hero
        title={expired ? 'This test has expired' : 'No test assigned yet'}
        kicker="LOADBOOT DISPATCH"
        sub={
          expired
            ? 'The time ran out, or the invitation lapsed before it was started.'
            : 'Your application is with us. When it moves to the skills test, the test appears here and we e-mail you.'
        }
        accent={expired ? 'rgba(248,113,113,0.45)' : undefined}
      />
      {expired ? (
        <Card>
          <Sub style={{ lineHeight: 23.4 }}>
            If something went wrong — power cut, connection dropped — reply to the e-mail we sent you and ask for another attempt. We can issue one. Tests are not re-opened simply
            because the time ran out.
          </Sub>
        </Card>
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------- the live test
type Per = { seconds: number; paste: number; dirty: boolean; saving: boolean; focusedAt: number };
const PASTE_JUMP = 25; // a single change that adds this many characters is counted as a paste (the app has no paste event)

function Live({ d, reload, top }: { d: TestState; reload: () => void; top?: ReactNode }) {
  const { p, dark } = useCp();
  const x = p.x;
  const [qs] = useState<Q[]>(() => d.questions || []);
  const [ans, setAns] = useState<Record<string, string>>(() => Object.fromEntries(qs.map((q) => [q.id, q.answer || ''])));
  const [status, setStatus] = useState<Record<string, [string, string]>>({});
  const [flagged, setFlagged] = useState<string[]>([]);
  const [cur, setCur] = useState(() =>
    Math.max(
      0,
      qs.findIndex((q) => !(q.answer || '').trim()),
    ),
  );
  const [deadline, setDeadline] = useState(() => Date.now() + (d.remaining || 0) * 1000);
  const [now, setNow] = useState(() => Date.now());
  const [saving, setSaving] = useState(false);
  const [spentNow, setSpentNow] = useState(0);
  const [pasteNote, setPasteNote] = useState<Record<string, boolean>>({});
  const [confirm, setConfirm] = useState(false);
  const per = useRef<Record<string, Per>>(Object.fromEntries(qs.map((q) => [q.id, { seconds: 0, paste: 0, dirty: false, saving: false, focusedAt: 0 }])));
  const tele = useRef({ blur: 0, away: 0, awaySince: 0, submitted: false, submitting: false });
  const live = useRef({ ans, cur, deadline });
  useEffect(() => {
    live.current = { ans, cur, deadline };
  });
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const spent = (pp: Per) => Math.round(pp.seconds + (pp.focusedAt ? (Date.now() - pp.focusedAt) / 1000 : 0));
  const refreshSave = useCallback(() => setSaving(Object.values(per.current).some((v) => v.dirty || v.saving)), []);
  const markStatus = (qid: string, t: string, c: string) => setStatus((s) => ({ ...s, [qid]: [t, c] }));

  const flush = useCallback(
    async (qid: string) => {
      const pp = per.current[qid];
      if (!pp || !pp.dirty || pp.saving || tele.current.submitted) return;
      pp.saving = true;
      pp.dirty = false;
      refreshSave();
      let r: any;
      try {
        r = await rpc('dispatcher_test_save', { p_question: qid, p_answer: live.current.ans[qid] || '', p_seconds: spent(pp) || 0, p_paste: pp.paste || 0 });
      } catch (e) {
        r = { error: (e as Error).message || 'save failed' };
      }
      pp.saving = false;
      if (r && r.error) {
        if (r.state === 'expired' || r.state === 'submitted') return reload();
        pp.dirty = true;
        markStatus(qid, 'Not saved — retrying', 'danger');
      } else {
        if (typeof r?.remaining === 'number') setDeadline(Date.now() + r.remaining * 1000); // the server owns the clock
        markStatus(qid, 'Saved', 'ok');
      }
      refreshSave();
    },
    [refreshSave, reload],
  );
  const flushAll = useCallback(() => Promise.all(Object.keys(per.current).map(flush)), [flush]);

  const submitNow = useCallback(
    async (auto: boolean) => {
      const t = tele.current;
      if (t.submitted || t.submitting) return;
      t.submitting = true;
      t.submitted = true;
      if (t.awaySince) {
        t.away += (Date.now() - t.awaySince) / 1000;
        t.awaySince = 0;
      }
      await flushAll();
      let tz = '';
      try {
        tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
      } catch {
        tz = '';
      }
      await rpc('dispatcher_test_submit', {
        p_integrity: {
          blur: t.blur,
          away_seconds: Math.round(t.away),
          auto_submitted: !!auto,
          pastes: Object.values(per.current).reduce((a, v) => a + v.paste, 0),
          ua: ('LoadBoot app · ' + Platform.OS + ' ' + String(Platform.Version)).slice(0, 180),
          tz,
        },
      }).catch(() => null);
      reload();
    },
    [flushAll, reload],
  );

  // the clock: painted here, owned by the server; a periodic save so a dropped connection loses seconds, not answers
  useEffect(() => {
    const tick = setInterval(() => {
      const t = Date.now();
      setNow(t);
      const q = qs[live.current.cur];
      if (q) setSpentNow(spent(per.current[q.id]));
      if (!tele.current.submitted && live.current.deadline - t <= 0) submitNow(true);
    }, 1000);
    const saver = setInterval(() => {
      if (!tele.current.submitted) flushAll();
    }, 20000);
    return () => {
      clearInterval(tick);
      clearInterval(saver);
    };
  }, [qs, flushAll, submitNow]);

  // integrity telemetry (counted, reported, never used to block) + re-anchor the clock on return
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (s) => {
      const t = tele.current;
      if (s !== 'active') {
        if (!t.awaySince) {
          t.blur += 1;
          t.awaySince = Date.now();
        }
        flushAll();
        return;
      }
      if (t.awaySince) {
        t.away += (Date.now() - t.awaySince) / 1000;
        t.awaySince = 0;
      }
      if (t.submitted) return;
      await flushAll();
      let fresh: any = null;
      try {
        fresh = await rpc('dispatcher_test_my', {});
      } catch {
        fresh = null;
      }
      if (!fresh || fresh.error) return;
      if (fresh.state !== 'in_progress') return reload();
      if (typeof fresh.remaining === 'number') setDeadline(Date.now() + fresh.remaining * 1000);
    });
    return () => {
      sub.remove();
      flushAll();
    };
  }, [flushAll, reload]);

  const answered = (q: Q) => (ans[q.id] || '').trim() !== '';
  const left = Math.max(0, Math.round((deadline - now) / 1000));
  const lowTime = left <= 300;

  const type = (q: Q, text: string) => {
    const pp = per.current[q.id];
    const before = ans[q.id] || '';
    if (text.length - before.length >= PASTE_JUMP) {
      pp.paste += 1;
      if (q.kind === 'short' || q.kind === 'long') {
        setPasteNote((n) => ({ ...n, [q.id]: true }));
        return; // written items: the paste is refused, like the web's preventDefault
      }
    }
    if (!pp.focusedAt) pp.focusedAt = Date.now();
    pp.dirty = true;
    setAns((a) => ({ ...a, [q.id]: text }));
    markStatus(q.id, 'Unsaved', 'gold');
    refreshSave();
  };
  const pick = (q: Q, k: string) => {
    const pp = per.current[q.id];
    pp.dirty = true;
    pp.seconds += 1;
    live.current.ans = { ...live.current.ans, [q.id]: k };
    setAns((a) => ({ ...a, [q.id]: k }));
    flush(q.id);
  };
  const show = (i: number) => {
    if (i < 0 || i >= qs.length) return;
    const prev = qs[cur];
    if (prev) {
      const pp = per.current[prev.id];
      if (pp.focusedAt) {
        pp.seconds += (Date.now() - pp.focusedAt) / 1000;
        pp.focusedAt = 0;
      }
      flush(prev.id);
    }
    setCur(i);
    setSpentNow(spent(per.current[qs[i].id]));
    scroll.current?.scrollTo({ y: 0, animated: true });
  };
  const toggleFlag = (id: string) => setFlagged((f) => (f.includes(id) ? f.filter((v) => v !== id) : [...f, id]));

  // section strip: one segment per question, coloured by answered / current
  const bySec: { k: string; label: string; idx: number[] }[] = [];
  qs.forEach((q, i) => {
    const k = q.domain || q.section || '';
    let s = bySec.find((v) => v.k === k);
    if (!s) {
      s = { k, label: q.section || '', idx: [] };
      bySec.push(s);
    }
    s.idx.push(i);
  });

  const q = qs[cur];
  const done = qs.filter(answered).length;
  const kindLabel = !q
    ? ''
    : q.kind === 'mcq'
      ? 'Multiple choice'
      : q.kind === 'number'
        ? 'Arithmetic — show your numbers'
        : q.kind === 'short'
          ? 'Short answer'
          : 'Written answer';
  const pill = (t: string, extra?: object) => (
    <View key={t} style={[{ borderRadius: 999, paddingVertical: 3, paddingHorizontal: 9, backgroundColor: x.panel, borderWidth: 1, borderColor: p.line }, extra]}>
      <Text style={{ fontFamily: w[800], fontSize: 11.5, color: x.ink2 }}>{t}</Text>
    </View>
  );
  const stColor = (c: string) => x[c] || x.ink3;
  const last = cur === qs.length - 1;

  return (
    <>
      <ScrollView ref={scroll} stickyHeaderIndices={[1]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={{ paddingBottom: 110 }}>
        <View style={{ padding: 14, paddingBottom: 0, gap: 14 }}>{top}</View>
        {/* the sticky bar: title, save state, section progress, time left */}
        <View style={{ paddingHorizontal: 14, paddingTop: 10 }}>
          <View
            style={{
              borderRadius: 16,
              padding: 12,
              paddingHorizontal: 14,
              backgroundColor: dark ? 'rgba(11,21,38,0.97)' : 'rgba(255,255,255,0.97)',
              borderWidth: 1,
              borderColor: p.line,
              gap: 8,
              boxShadow: '0px 8px 24px rgba(15,23,42,0.12)',
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontFamily: w[800], fontSize: 14.4, color: p.ink }}>Dispatcher skills test</Text>
                <Text style={{ fontFamily: w[400], fontSize: 12.5, color: saving ? x.gold : x.ink3 }}>{saving ? 'Saving…' : Object.keys(status).length ? '✓ All answers saved' : 'All answers saved'}</Text>
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 9,
                  paddingVertical: 9,
                  paddingHorizontal: 14,
                  borderRadius: 12,
                  backgroundColor: lowTime ? 'rgba(248,113,113,0.16)' : 'rgba(8,131,247,0.14)',
                  borderWidth: 1,
                  borderColor: lowTime ? 'rgba(248,113,113,0.5)' : 'rgba(8,131,247,0.4)',
                }}
              >
                <Text style={{ fontFamily: w[800], fontSize: 11, letterSpacing: 1.1, color: x.link }}>TIME LEFT</Text>
                <Text style={{ fontFamily: w[800], fontSize: 18.4, color: p.ink, fontVariant: ['tabular-nums'] }}>{mmss(left)}</Text>
              </View>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
              {bySec.map((s) => (
                <View key={s.k} style={{ gap: 5, minWidth: 120 }}>
                  <Text numberOfLines={1} style={{ fontFamily: w[800], fontSize: 11, color: s.idx.includes(cur) ? p.ink : x.ink3 }}>
                    {s.label}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 3 }}>
                    {s.idx.map((i) => (
                      <View key={i} style={{ height: 5, flex: 1, minWidth: 8, borderRadius: 4, backgroundColor: i === cur ? '#0883F7' : answered(qs[i]) ? '#22c55e' : x.panel }} />
                    ))}
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>

        <View style={{ padding: 14, gap: 14 }}>
          {q ? (
            <View style={{ borderRadius: 18, backgroundColor: x.panel, borderWidth: 1, borderColor: p.line, overflow: 'hidden' }}>
              <View style={{ padding: 18, paddingBottom: 0, flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                {pill('Question ' + (cur + 1) + ' of ' + qs.length, { backgroundColor: 'rgba(252,83,5,0.14)', borderColor: 'rgba(252,83,5,0.4)' })}
                {pill(kindLabel)}
                {pill((q.max_points ?? '') + ' pts')}
                {q.suggested_minutes ? pill('~' + q.suggested_minutes + ' min') : null}
                {pill(mmss(spentNow) + ' on this question')}
              </View>
              <Text selectable style={{ paddingHorizontal: 18, paddingTop: 12, fontFamily: w[700], fontSize: 16.8, lineHeight: 26, color: p.ink }}>
                {q.prompt}
              </Text>
              {q.context ? (
                <View
                  style={{ marginHorizontal: 18, marginTop: 14, borderRadius: 13, backgroundColor: '#07131f', borderWidth: 1, borderColor: p.line, padding: 16, paddingTop: 42 }}
                >
                  <View style={{ position: 'absolute', top: 10, left: 14, backgroundColor: '#FC5305', borderRadius: 6, paddingVertical: 5, paddingHorizontal: 8 }}>
                    <Text style={{ fontFamily: w[800], fontSize: 10, letterSpacing: 0.9, color: '#fff' }}>READ THIS FIRST</Text>
                  </View>
                  <Text selectable style={{ fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontSize: 13.3, lineHeight: 23.3, color: '#cfe0f2' }}>
                    {q.context}
                  </Text>
                </View>
              ) : null}
              {q.hint && q.kind !== 'mcq' ? <Sub style={{ paddingHorizontal: 18, paddingTop: 8 }}>{q.hint}</Sub> : null}
              <View style={{ paddingHorizontal: 18, paddingTop: 14 }}>
                {q.kind === 'mcq' && Array.isArray(q.options) ? (
                  q.options.map((o) => {
                    const on = String(ans[q.id] || '').toUpperCase() === String(o.k).toUpperCase();
                    return (
                      <Pressable
                        key={o.k}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on }}
                        onPress={() => pick(q, o.k)}
                        style={{
                          flexDirection: 'row',
                          gap: 11,
                          alignItems: 'flex-start',
                          borderRadius: 12,
                          padding: 12,
                          paddingHorizontal: 14,
                          marginTop: 9,
                          minHeight: 44,
                          backgroundColor: on ? 'rgba(8,131,247,0.14)' : p.bg,
                          borderWidth: 1.5,
                          borderColor: on ? '#0883F7' : p.line,
                        }}
                      >
                        <View style={{ width: 24, height: 24, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? '#0883F7' : x.panel }}>
                          <Text style={{ fontFamily: w[800], fontSize: 12.5, color: on ? '#fff' : p.ink }}>{o.k}</Text>
                        </View>
                        <Text style={{ flex: 1, fontFamily: w[400], fontSize: 14.9, lineHeight: 23, color: p.ink }}>{o.text}</Text>
                      </Pressable>
                    );
                  })
                ) : (
                  <>
                    <Field
                      multiline
                      value={ans[q.id] || ''}
                      onChangeText={(t) => type(q, t)}
                      onFocus={() => {
                        per.current[q.id].focusedAt = Date.now();
                      }}
                      onBlur={() => {
                        const pp = per.current[q.id];
                        if (pp.focusedAt) {
                          pp.seconds += (Date.now() - pp.focusedAt) / 1000;
                          pp.focusedAt = 0;
                        }
                        flush(q.id);
                      }}
                      contextMenuHidden={q.kind === 'short' || q.kind === 'long'}
                      placeholder={q.kind === 'number' ? 'Give the numbers and show your working…' : 'Your answer, in your own words…'}
                      style={{
                        height: undefined,
                        minHeight: q.kind === 'long' ? 190 : q.kind === 'short' ? 110 : 80,
                        paddingVertical: 10,
                        lineHeight: 24,
                        fontSize: 15.2,
                        textAlignVertical: 'top',
                      }}
                    />
                    {pasteNote[q.id] ? (
                      <Text
                        style={{
                          marginTop: 8,
                          padding: 9,
                          paddingHorizontal: 12,
                          borderRadius: 10,
                          backgroundColor: 'rgba(251,146,60,0.1)',
                          borderWidth: 1,
                          borderColor: 'rgba(251,146,60,0.35)',
                          color: dark ? '#FDBA74' : x.warn,
                          fontFamily: w[400],
                          fontSize: 13,
                          lineHeight: 20.8,
                        }}
                      >
                        Pasting is off on written questions — we want your words, not a search result. The paste was counted.
                      </Text>
                    ) : null}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, marginTop: 5 }}>
                      <Sub style={{ flex: 1 }}>
                        {q.kind === 'number'
                          ? 'Numbers are scored automatically with a tolerance — write the values clearly (e.g. $2.13/mi, $752.23).'
                          : q.kind === 'long'
                            ? 'A strong answer here is usually 120–250 words. Specific beats long.'
                            : 'Two or three precise sentences are enough.'}
                      </Sub>
                      {status[q.id] ? <Text style={{ fontFamily: w[400], fontSize: 13, color: stColor(status[q.id][1]) }}>{status[q.id][0]}</Text> : null}
                    </View>
                  </>
                )}
              </View>
              <View style={{ flexDirection: 'row', gap: 8, padding: 14, paddingHorizontal: 18, marginTop: 14, borderTopWidth: 1, borderTopColor: p.line }}>
                <CpBtn title="Back" icon="chevL" ghost size="sm" disabled={cur === 0} onPress={() => show(cur - 1)} style={{ flex: 1 }} />
                <CpBtn title={flagged.includes(q.id) ? 'Flagged' : 'Flag for review'} ghost size="sm" onPress={() => toggleFlag(q.id)} style={{ flex: 1 }} />
                {last ? (
                  <CpBtn title="Review & submit" size="sm" onPress={() => setConfirm(true)} style={{ flex: 1 }} />
                ) : (
                  <CpBtn title="Next question" size="sm" onPress={() => show(cur + 1)} style={{ flex: 1 }} />
                )}
              </View>
            </View>
          ) : null}

          <View style={{ borderRadius: 18, padding: 18, backgroundColor: x.panel, borderWidth: 1, borderColor: p.line, gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontFamily: w[800], fontSize: 11.5, letterSpacing: 1.4, color: x.link }}>QUESTIONS</Text>
              <Sub>green = answered · orange = flagged</Sub>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {qs.map((qq, i) => {
                const on = i === cur;
                const fl = flagged.includes(qq.id);
                const an = answered(qq);
                return (
                  <Pressable
                    key={qq.id}
                    accessibilityRole="button"
                    accessibilityLabel={'Question ' + (i + 1) + (qq.section ? ', ' + qq.section : '')}
                    onPress={() => show(i)}
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 9,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderWidth: 1.5,
                      borderColor: on ? '#0883F7' : fl ? '#FC5305' : an ? 'rgba(34,197,94,0.5)' : p.line,
                      backgroundColor: on ? '#0883F7' : an ? 'rgba(34,197,94,0.12)' : p.bg,
                    }}
                  >
                    <Text style={{ fontFamily: w[800], fontSize: 12.5, color: on ? '#fff' : fl ? '#FC5305' : an ? x.ok : x.ink3 }}>{String(i + 1)}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Sub>Move between questions freely. Everything saves as you type — if your connection drops, you come back to exactly where you were.</Sub>
          </View>

          <View style={{ borderRadius: 18, padding: 18, backgroundColor: x.panel, borderWidth: 1, borderColor: p.line, gap: 10 }}>
            <Sub style={{ textAlign: 'center' }}>Check your answers before you submit. Once submitted the test is closed and cannot be reopened.</Sub>
            <CpBtn title="Submit my test" size="lg" onPress={() => setConfirm(true)} />
          </View>
        </View>
      </ScrollView>
      {confirm ? (
        <Sheet title="Are you sure you want to submit your test?" onClose={() => setConfirm(false)}>
          <Sub style={{ lineHeight: 22 }}>
            {(done < qs.length
              ? 'You have answered ' + done + ' of ' + qs.length + ' questions. Unanswered questions score zero. '
              : 'All ' + qs.length + ' questions are answered. ') +
              'Once you submit, the test is closed: nothing can be changed and it cannot be reopened. If you pressed Submit by mistake, go back — your answers are saved and the clock keeps running.'}
          </Sub>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
            <CpBtn title="No, go back" ghost onPress={() => setConfirm(false)} style={{ flex: 1 }} />
            <CpBtn
              title="Yes, submit my test"
              onPress={() => {
                setConfirm(false);
                submitNow(false);
              }}
              style={{ flex: 1 }}
            />
          </View>
        </Sheet>
      ) : null}
    </>
  );
}
