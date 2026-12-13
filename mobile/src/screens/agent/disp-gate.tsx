// The re-application gate (app/agent/dispatcher-gaps.js reapplyGate, bl_disp_0378): the reasons the last application
// was closed, each one a row the candidate must close before Submit fires. Words are the web's.
import { Text, View } from 'react-native';

import { Field } from '@/components/cpx';
import { gateCodes, type DispProfile } from '@/lib/agent-disp';
import { useCp, w } from '@/theme/cp';

import { Check, Sub } from './kit';

/** the live form the gate reads (the web's `form` getters) */
export type GateForm = {
  board: string;
  english: string;
  years: string;
  trucks: string;
  hours: string;
  overlap: boolean;
  note: string;
  cv: string | null;
  id: string | null;
  channels: string[];
  channelsOk: boolean;
};
/** the gate's own answers (the web's boardWho / proof / englishAck / accurateAck / reply inputs) */
export type GateAns = { boardWho: string; proof: string; englishAck: boolean; accurateAck: boolean; reply: string };
export const NO_ANS: GateAns = { boardWho: '', proof: '', englishAck: false, accurateAck: false, reply: '' };

type Def = { title: string; what: string; extra?: 'src' | 'proof' | 'english' | 'accurate' | 'reply'; key: string; test: () => boolean; fail: () => string };

function defs(f: GateForm, a: GateAns): Record<string, Def> {
  const srcPass = () => f.channelsOk && a.boardWho.trim().length >= 6 && a.proof.trim().length >= 60;
  const srcFail = () =>
    !f.channelsOk
      ? 'Section 2: tick how you find loads yourself — a board, freight groups, brokers you know, direct shippers.'
      : a.boardWho.trim().length < 6
        ? 'Say where exactly — which board, group or brokers, and the login or handle you use there.'
        : 'Describe two loads you sourced and booked yourself — lane, broker, month and rate.';
  const goodEng = ['fluent', 'professional'].includes(f.english);
  const goodHrs = ['40-50', '50+'].includes(f.hours);
  return {
    board_unknown: {
      title: 'How you find loads — and two you booked yourself',
      what: 'When you applied, our form only asked whether you had a load board in your OWN name, so there was no way to tell us how you really source. Tick every route you actually use in section 2, say where exactly, and name two loads you booked.',
      extra: 'src',
      key: 'channels',
      test: srcPass,
      fail: srcFail,
    },
    no_own_board: {
      title: 'How you find loads — and two you booked yourself',
      what: 'It does not have to be a load board in your own name. An employer’s or a carrier’s login, Facebook or WhatsApp freight groups, brokers you already know, direct shippers — any route counts, as long as you find the load and book it yourself.',
      extra: 'src',
      key: 'channels',
      test: srcPass,
      fail: srcFail,
    },
    no_booking_proof: {
      title: 'Loads you booked yourself',
      what: 'Name two real loads you sourced and booked on your own — lane, broker, month and rate.',
      extra: 'proof',
      key: 'proof',
      test: () => a.proof.trim().length >= 60,
      fail: () => 'Describe two loads you booked yourself (at least a couple of lines).',
    },
    experience: {
      title: 'US dispatch experience on the record',
      what: 'Fill years of US dispatch experience and the most trucks you have run, and use “Why should we hire you?” to name the carriers, lanes and results.',
      key: 'years',
      test: () => Number(f.years || 0) >= 1 && Number(f.trucks || 0) >= 1 && f.note.trim().length >= 200,
      fail: () =>
        Number(f.years || 0) < 1
          ? 'Enter your years of US dispatch experience (section 2).'
          : Number(f.trucks || 0) < 1
            ? 'Enter the most trucks you have managed at once (section 2).'
            : 'Section 3: “Why should we hire you?” needs real detail — carriers, lanes, brokers, results.',
    },
    english: {
      title: 'English for broker calls',
      what: 'Your English level must be Professional or Fluent, and a recorded spoken broker role-play is part of the next round.',
      extra: 'english',
      key: 'english',
      test: () => goodEng && a.englishAck,
      fail: () => (goodEng ? 'Tick the spoken role-play agreement above.' : 'Section 2: English level must be Professional or Fluent for this role.'),
    },
    availability: {
      title: 'Hours and US overlap',
      what: 'This seat needs 40+ hours a week and real overlap with US business hours.',
      key: 'hours',
      test: () => goodHrs && f.overlap,
      fail: () => (goodHrs ? 'Section 1: confirm you can overlap with US business hours.' : 'Section 1: hours available per week must be 40–50 or 50+.'),
    },
    no_cv: {
      title: 'A readable CV / résumé',
      what: 'Upload your CV again in section 3 — PDF or DOC, and make sure it opens.',
      key: 'cv',
      test: () => !!f.cv,
      fail: () => 'Section 3: upload your CV / résumé.',
    },
    no_id: {
      title: 'Government photo ID',
      what: 'Upload a passport, national ID or driver’s licence in section 3. It is required this time, not optional.',
      key: 'id',
      test: () => !!f.id,
      fail: () => 'Section 3: upload a government photo ID.',
    },
    inconsistent: {
      title: 'Answers that agree with each other',
      what: 'Your last application contradicted itself. Re-read every answer before you submit.',
      extra: 'accurate',
      key: 'board',
      test: () => a.accurateAck && !!f.board,
      fail: () => (!f.board ? 'Section 2: answer the load-board access question.' : 'Confirm you have re-read your answers.'),
    },
    other: {
      title: 'Answer the team’s note',
      what: 'The note on your closed application is above. Say what has changed since.',
      extra: 'reply',
      key: 'reply',
      test: () => a.reply.trim().length >= 120,
      fail: () => 'Write a proper answer to the team’s note (a few sentences).',
    },
  };
}

/** the gate's rows, null when there is nothing to close (the web returns no gate then) */
export function gateRows(prof: DispProfile | null | undefined, f: GateForm, a: GateAns) {
  const { codes, explicit } = gateCodes(prof);
  if (!codes.length) return null;
  const D = defs(f, a);
  const rows = codes
    .map((c) => {
      const g = D[c];
      if (!g) return null;
      let ok = false;
      try {
        ok = !!g.test();
      } catch {
        ok = false;
      }
      return { code: c, ok, ...g };
    })
    .filter((r): r is NonNullable<typeof r> => !!r);
  return { rows, explicit, codes };
}
export type GateRows = NonNullable<ReturnType<typeof gateRows>>;

/** gate.answers() — stored on the application as skills.reapply_gap */
export const gateAnswers = (g: GateRows, f: GateForm, a: GateAns) => ({
  codes: g.codes,
  explicit: g.explicit,
  board_access: a.boardWho.trim() || null,
  channels: f.channels,
  booking_proof: a.proof.trim() || null,
  english_ack: !!a.englishAck,
  accurate_ack: !!a.accurateAck,
  reply: a.reply.trim() || null,
  closed_at: new Date().toISOString(),
});

const WARN_LINE = 'rgba(252,83,5,0.55)';

export function ReapplyGate({ g, prof, ans, setAns }: { g: GateRows; prof: DispProfile; ans: GateAns; setAns: (a: GateAns) => void }) {
  const { p, dark } = useCp();
  const x = p.x;
  const done = g.rows.filter((r) => r.ok).length;
  const all = done === g.rows.length;
  const warn = dark ? '#FF9C66' : x.warn;
  const okc = x.ok;
  const area = { height: undefined, minHeight: 74, paddingVertical: 10, marginTop: 8, textAlignVertical: 'top' as const };
  return (
    <View
      style={{
        borderRadius: 20,
        padding: 20,
        paddingBottom: 18,
        marginBottom: 14,
        backgroundColor: dark ? '#14223C' : '#FFF6F0',
        borderWidth: 1.5,
        borderColor: 'rgba(252,83,5,0.5)',
      }}
    >
      <Text style={{ fontFamily: w[800], fontSize: 11.2, letterSpacing: 1.6, color: warn }}>RE-APPLICATION · CLOSE THESE BEFORE YOU SUBMIT</Text>
      <Text style={{ fontFamily: w[800], fontSize: 19.2, lineHeight: 23, color: p.ink, marginTop: 7, marginBottom: 4 }}>
        {g.explicit ? 'Why your last application was closed' : 'What is most likely holding your application back'}
      </Text>
      <Sub style={{ lineHeight: 21.5 }}>
        {g.explicit
          ? 'These are the exact reasons the team closed your last application. Submit stays locked until each one is closed — the same answers as last time will not be reviewed again.'
          : 'Your file does not carry a coded reason, so this is read from the answers on your closed application. Close each one before you submit — the same answers as last time will not be reviewed again.'}
      </Sub>
      {prof.review_note ? (
        <Text
          selectable
          style={{
            marginTop: 10,
            borderRadius: 12,
            padding: 11,
            paddingHorizontal: 13,
            backgroundColor: x.panel,
            borderLeftWidth: 3,
            borderLeftColor: 'rgba(252,83,5,0.75)',
            fontFamily: w[400],
            fontSize: 13.8,
            lineHeight: 22.7,
            color: p.ink,
          }}
        >
          {'Note from the team: ' + prof.review_note}
        </Text>
      ) : null}
      {g.rows.map((r) => {
        const showSrc = r.extra === 'src'; // gateCodes() leaves at most one sourcing row
        return (
          <View
            key={r.code}
            style={{
              borderRadius: 14,
              padding: 13,
              paddingHorizontal: 14,
              marginTop: 9,
              backgroundColor: x.panel,
              borderWidth: 1,
              borderColor: r.ok ? 'rgba(74,222,128,0.32)' : p.line,
            }}
          >
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
              <View
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 11,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: 1.5,
                  borderColor: r.ok ? 'rgba(74,222,128,0.6)' : WARN_LINE,
                  backgroundColor: r.ok ? 'rgba(34,197,94,0.14)' : 'rgba(252,83,5,0.12)',
                }}
              >
                <Text style={{ fontFamily: w[800], fontSize: 12.5, color: r.ok ? okc : warn }}>{r.ok ? '✓' : '!'}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontFamily: w[800], fontSize: 15, lineHeight: 20, color: p.ink }}>{r.title}</Text>
                <Sub style={{ marginTop: 3, lineHeight: 20.8 }}>{r.what}</Sub>
              </View>
            </View>
            {showSrc ? (
              <>
                <Field
                  value={ans.boardWho}
                  onChangeText={(t) => setAns({ ...ans, boardWho: t })}
                  placeholder="Where exactly — the board, group or brokers, and the login or handle you use there"
                  style={{ marginTop: 8 }}
                />
                <Field
                  multiline
                  value={ans.proof}
                  onChangeText={(t) => setAns({ ...ans, proof: t })}
                  placeholder="Two loads you booked yourself — lane, broker, month and the rate for each."
                  style={area}
                />
              </>
            ) : null}
            {r.extra === 'proof' ? (
              <Field
                multiline
                value={ans.proof}
                onChangeText={(t) => setAns({ ...ans, proof: t })}
                placeholder="Two loads you booked yourself — lane, broker, month and the rate for each."
                style={area}
              />
            ) : null}
            {r.extra === 'english' ? (
              <Check on={ans.englishAck} onChange={(v) => setAns({ ...ans, englishAck: v })} label="I agree to a recorded spoken broker role-play before any trial." />
            ) : null}
            {r.extra === 'accurate' ? (
              <Check on={ans.accurateAck} onChange={(v) => setAns({ ...ans, accurateAck: v })} label="I have re-read every answer and each one is accurate and current." />
            ) : null}
            {r.extra === 'reply' ? (
              <Field
                multiline
                value={ans.reply}
                onChangeText={(t) => setAns({ ...ans, reply: t })}
                placeholder="What has changed since your last application? Answer the note above directly."
                style={{ ...area, minHeight: 74 }}
              />
            ) : null}
          </View>
        );
      })}
      <Text style={{ marginTop: 10, fontFamily: w[800], fontSize: 12.5, letterSpacing: 0.75, color: all ? okc : warn }}>
        {all ? '✓ ALL CLEAR — YOU CAN SUBMIT' : done + ' OF ' + g.rows.length + ' CLOSED'}
      </Text>
    </View>
  );
}
