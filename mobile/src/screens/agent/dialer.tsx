// The dispatcher's LoadBoot Phone — the native copy of app/shared/dialer.js (mountDialer / createDialer). The closed pill
// sits over the workspace; tapping it opens the phone in a Sheet: header, today's stats, Keypad / Recent / Texts /
// Callbacks, the Phone Terms gate, settings, "Why this call?", the live call, "How did it go?", "From this call" and the
// guide. The voice engine (the same Telnyx web SDK the portal runs) lives in a hidden WebView (dialer-engine.tsx); every
// rule, RPC and toast lives in lib/agent-dialer.ts so dialerCall() works from any screen.
import * as Haptics from 'expo-haptics';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Pressable, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { CpBtn } from '@/components/cp';
import { Select, Sheet } from '@/components/cpx';
import {
  acceptTerms,
  ago,
  answer,
  askGo,
  callbackCall,
  callbackDone,
  canCall,
  closeThread,
  cfApply,
  cfClose,
  cfLoad,
  cfOpen,
  cfRequest,
  copyMyNumber,
  dial,
  dialerSnapshot,
  dialerStart,
  dialerStop,
  dialerSubscribe,
  digits,
  enableAlerts,
  hangup,
  IS_WEB,
  initial,
  introLastText,
  isPlaying,
  loadHistory,
  mmss,
  nowMs,
  openSettings,
  openThread,
  OUTCOMES,
  patch,
  patchWrap,
  playRecording,
  press,
  pretty,
  prettyTyping,
  pushNagOff,
  pushSupported,
  reconnect,
  saveForward,
  saveWaAlert,
  saveWrap,
  setMic,
  setNote,
  setNumber,
  STAT,
  tagRow,
  talk,
  toggleHold,
  toggleMute,
  togglePad,
  toggleSpeaker,
  waAlert,
  waAlertLine,
  whenET,
  type DState,
} from '@/lib/agent-dialer';
import { waClose, waUnread } from '@/lib/agent-dialer-wa';
import { w } from '@/theme/cp';

import { Badge, BLUE, DChip, DIc, DNote, DPill, DRow, Empty, GREEN, IconBtn, Lab, NoteT, ORANGE, RED, RowText, SkelRows, Tile } from './dialer-kit';
import { DialerEngine } from './dialer-engine';
import { DialerGuide } from './dialer-guide';
import { DialerTexts } from './dialer-texts';
import { useWx } from './kit';

const CONN: Record<string, [string, string]> = {
  ready: ['ok', 'Ready'],
  connecting: ['warn', 'Connecting…'],
  offline: ['bad', 'Reconnecting…'],
  error: ['bad', 'Not connected'],
  elsewhere: ['warn', 'Active in another tab'],
  idle: ['', 'Idle'],
  terms: ['warn', 'Accept the Phone Terms to connect'],
};

/**
 * Mount ONCE inside the dispatcher workspace, after it has loaded, only for an active dispatcher
 * (the web: dispatcher-workspace.js :390 `mountDialer()`). It starts the phone on mount and stops it on unmount.
 */
export function DialerDock({ bottom = 18, right = 16 }: { bottom?: number; right?: number }) {
  useEffect(() => {
    dialerStart();
    return () => dialerStop();
  }, []);
  const s = useSyncExternalStore(dialerSubscribe, dialerSnapshot, dialerSnapshot);
  const b = s.boot;
  const hidden = !b || b.reason === 'off' || b.reason === 'not_active';
  return (
    <>
      <DialerEngine />
      {hidden ? null : <Pill s={s} bottom={bottom} right={right} />}
      {!hidden && s.open ? (
        <Sheet title={b.line ? pretty(b.line.number) : 'LoadBoot Phone'} onClose={() => patch({ open: false })}>
          <Phone s={s} />
        </Sheet>
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------- the closed pill (.lbd-fab)
function Pill({ s, bottom, right }: { s: DState; bottom: number; right: number }) {
  const { p, x, dark } = useWx();
  const { width } = useWindowDimensions();
  const b = s.boot;
  const c = s.call;
  const ringing = !!(c && c.dir === 'in' && c.state === 'ringing');
  const orb = ringing ? ORANGE : c ? GREEN : s.conn === 'ready' ? BLUE : '#475569';
  const cbN = (b.callbacks || []).length;
  const smsN = ((s.sms && s.sms.unread) || 0) + waUnread();
  const wide = width >= 561;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Open phone"
      onPress={() => patch({ open: true })}
      style={({ pressed }) => ({
        position: 'absolute',
        right,
        bottom,
        zIndex: 50,
        height: 52,
        minWidth: 52,
        borderRadius: 26,
        paddingLeft: 9,
        paddingRight: wide ? 16 : 9,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: dark ? '#0B1626' : '#FFFFFF',
        borderWidth: 1,
        borderColor: p.line,
        boxShadow: '0px 10px 28px rgba(3,10,24,0.28)',
        transform: [{ scale: pressed ? 0.97 : 1 }],
      })}
    >
      <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: orb, alignItems: 'center', justifyContent: 'center' }}>
        <DIc n="phone" size={17} color="#FFFFFF" />
      </View>
      {wide ? (
        <View>
          <Text numberOfLines={1} style={{ fontFamily: w[700], fontSize: 13, color: p.ink }}>
            {c ? c.name || pretty(c.number) : b.line ? pretty(b.line.number) : 'Phone'}
          </Text>
          <Text numberOfLines={1} style={{ fontFamily: w[400], fontSize: 11, color: x.ink3 }}>
            {c ? (ringing ? 'Incoming call' : c.since ? 'On call' : 'Calling…') : b.line ? (CONN[s.conn] || ['', ''])[1] : 'No line yet'}
          </Text>
        </View>
      ) : null}
      {cbN + smsN && !c ? (
        <View style={{ position: wide ? 'relative' : 'absolute', top: wide ? 0 : -3, right: wide ? 0 : -3 }}>
          <Badge n={cbN + smsN} label={cbN + ' callbacks, ' + smsN + ' unread texts'} />
        </View>
      ) : null}
    </Pressable>
  );
}

// ---------------------------------------------------------------- the open phone (.lbd-panel)
function Phone({ s }: { s: DState }) {
  const { p, x } = useWx();
  const b = s.boot;
  const c = s.call;
  const t = b.today || {};
  const cbN = (b.callbacks || []).length;
  const gate = s.conn === 'terms' && !c;
  const chrome = !gate && !c && !s.wrap && !s.cf && !s.showSettings && !s.showGuide && !!b.line;
  const [dot, label] = CONN[s.conn] || ['', ''];
  const dotC = dot === 'ok' ? GREEN : dot === 'warn' ? '#F59E0B' : dot === 'bad' ? RED : '#64748B';

  let note: React.ReactNode = null;
  if (!b.line)
    note = (
      <DNote>
        <NoteT>Your dedicated LoadBoot number has not been assigned yet. LoadBoot staff assign it from the Command Center — you will be able to call as soon as it is set.</NoteT>
      </DNote>
    );
  else if (s.pushOn === false && pushSupported() && !pushNagOff())
    note = (
      <DNote style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <NoteT style={{ flex: 1 }}>Turn on call alerts so a call reaches you when LoadBoot is in the background.</NoteT>
        <CpBtn title="Turn on" size="sm" fit onPress={() => enableAlerts(true)} />
      </DNote>
    );
  else if ((s.conn === 'error' || s.conn === 'offline') && s.connMsg)
    note = (
      <DNote tone="bad">
        <NoteT tone="bad">{s.connMsg}</NoteT>
      </DNote>
    );
  else if (s.connMsg && /icrophone/.test(s.connMsg))
    note = (
      <DNote tone="bad">
        <NoteT tone="bad">{s.connMsg}</NoteT>
      </DNote>
    );

  const body = gate ? (
    <Terms s={s} />
  ) : s.showSettings ? (
    <Settings s={s} />
  ) : s.ask && !c ? (
    <Ask s={s} />
  ) : c ? (
    <Live s={s} />
  ) : s.cf ? (
    <CallFields s={s} />
  ) : s.wrap ? (
    <Wrap s={s} />
  ) : s.showGuide && b.line ? (
    <DialerGuide line={b.line} terms={s.terms} onClose={() => patch({ showGuide: false, tab: 'keypad' })} />
  ) : !b.line ? (
    <Empty>No phone line yet.</Empty>
  ) : s.tab === 'recent' ? (
    <Recent s={s} />
  ) : s.tab === 'texts' ? (
    <DialerTexts s={s} />
  ) : s.tab === 'callbacks' ? (
    <Callbacks s={s} />
  ) : (
    <Keypad s={s} />
  );

  const tabs: [string, string, string, number][] = [
    ['keypad', 'Keypad', 'pad', 0],
    ['recent', 'Recent', 'clock', 0],
    ['texts', 'Texts', 'msg', (s.sms && s.sms.unread) || 0],
    ['callbacks', 'Callbacks', 'miss', cbN],
  ];
  return (
    <View style={{ gap: 10 }}>
      {/* header (.lbd-hd) — the Sheet title carries the number; this row carries the state and the tools */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7 }} accessibilityLiveRegion="polite">
          {b.line ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dotC }} /> : null}
          <Text numberOfLines={1} style={{ fontFamily: w[600], fontSize: 12.5, color: x.ink2, flexShrink: 1 }}>
            {b.line ? label : 'No line assigned'}
          </Text>
        </View>
        {b.line ? <IconBtn n="copy" label="Copy my number" size={17} onPress={copyMyNumber} /> : null}
        {b.line ? (
          <IconBtn label="How to use the phone" on={s.showGuide} onPress={() => patch({ showGuide: !s.showGuide, showSettings: false })}>
            <Text style={{ fontFamily: w[800], fontSize: 16, color: s.showGuide ? '#FFFFFF' : x.ink2 }}>?</Text>
          </IconBtn>
        ) : null}
        <IconBtn n="cog" label="Phone settings" size={17} on={s.showSettings} onPress={openSettings} />
        <IconBtn n="min" label="Minimise phone" size={19} onPress={() => patch({ open: false })} />
      </View>
      {IS_WEB ? (
        <DNote tone="quiet">
          <NoteT tone="quiet">Calls work in the LoadBoot app on your phone. This preview shows your calls, callbacks and texts.</NoteT>
        </DNote>
      ) : null}
      {note}
      {chrome ? (
        <View style={{ flexDirection: 'row', borderRadius: 12, overflow: 'hidden', gap: 1, backgroundColor: p.line }}>
          {(
            [
              ['calls', 'Calls'],
              ['connected', 'Connected'],
              ['talk_sec', 'Talk'],
              ['missed', 'Missed'],
            ] as const
          ).map(([k, l]) => (
            <View key={k} style={{ flex: 1, paddingVertical: 7, alignItems: 'center', backgroundColor: x.panel }}>
              <Text style={{ fontFamily: w[800], fontSize: 14, color: p.ink }}>{k === 'talk_sec' ? talk(t[k]) : String(t[k] || 0)}</Text>
              <Text style={{ fontFamily: w[600], fontSize: 10, letterSpacing: 0.6, textTransform: 'uppercase', color: x.ink3 }}>{l}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {chrome ? (
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 4 }}>
          {tabs.map(([id, l, ic, n]) => {
            const on = s.tab === id;
            return (
              <Pressable
                key={id}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  if (id !== 'texts') {
                    closeThread();
                    waClose();
                  }
                  patch(id === 'recent' ? { tab: id, history: null } : { tab: id });
                }}
                style={{
                  flex: 1,
                  height: 44,
                  borderRadius: 11,
                  borderWidth: 1,
                  borderColor: on ? 'rgba(8,131,247,0.35)' : 'transparent',
                  backgroundColor: on ? 'rgba(8,131,247,0.14)' : 'transparent',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                }}
              >
                <DIc n={ic} size={14} color={on ? p.ink : x.ink3} />
                <Text numberOfLines={1} style={{ fontFamily: w[600], fontSize: 12, color: on ? p.ink : x.ink3 }}>
                  {l}
                </Text>
                <Badge n={n} />
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <View>{body}</View>
    </View>
  );
}

// ---------------------------------------------------------------- bl_dial_0362 — the Phone Terms gate (vTerms)
function Terms({ s }: { s: DState }) {
  const { p, x } = useWx();
  const T = s.terms || {};
  return (
    <View style={{ gap: 10 }}>
      <View>
        <Text style={{ fontFamily: w[800], fontSize: 17, color: p.ink }}>{T.title || 'LoadBoot Phone Terms'}</Text>
        <Text style={{ fontFamily: w[400], fontSize: 12.5, color: x.ink3, marginTop: 2 }}>{'Version ' + (T.version || 1) + ' · read once, then your line connects'}</Text>
      </View>
      <View style={{ borderWidth: 1, borderColor: p.line, borderRadius: 14, padding: 13, backgroundColor: x.panel, gap: 10 }}>
        {(T.points || []).map((pt: any, i: number) => (
          <Text key={i} style={{ fontFamily: w[400], fontSize: 13.5, lineHeight: 21, color: x.ink2 }}>
            <Text style={{ fontFamily: w[800], color: p.ink }}>{i + 1 + '. ' + pt.t + ' '}</Text>
            {pt.b}
          </Text>
        ))}
      </View>
      <Check on={s.termsTick} onPress={() => patch({ termsTick: !s.termsTick })} label={T.consent || 'I have read and accept the LoadBoot Phone Terms.'} />
      <CpBtn title={s.termsBusy ? 'Saving…' : 'Accept and connect my phone'} disabled={!s.termsTick || s.termsBusy} busy={s.termsBusy} onPress={acceptTerms} />
    </View>
  );
}
function Check({ on, onPress, label }: { on: boolean; onPress: () => void; label: string }) {
  const { p, x } = useWx();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', minHeight: 44, paddingVertical: 6 }}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 6,
          borderWidth: 1.5,
          borderColor: on ? BLUE : p.fieldLine,
          backgroundColor: on ? BLUE : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: 1,
        }}
      >
        {on ? <DIc n="check" size={14} color="#FFFFFF" /> : null}
      </View>
      <Text style={{ flex: 1, fontFamily: w[400], fontSize: 13, lineHeight: 19, color: x.ink2 }}>{label}</Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------- settings (vSettings)
function Settings({ s }: { s: DState }) {
  const { x } = useWx();
  const line = (s.boot && s.boot.line) || {};
  const wa = waAlert(s);
  const [fwd, setFwd] = useState<string>(line.forward_number || '');
  const [waN, setWaN] = useState<string>((wa && wa.own && wa.number) || '');
  const [busy, setBusy] = useState('');
  const run = async (k: string, f: () => Promise<void>) => {
    setBusy(k);
    await f();
    setBusy('');
  };
  return (
    <View style={{ gap: 8 }}>
      <CpBtn title="← Back to dialer" ghost onPress={() => patch({ showSettings: false })} />
      {s.micsOk && s.mics.length ? (
        <View style={{ gap: 6 }}>
          <Lab>Microphone</Lab>
          <Select
            title="Microphone"
            value={s.micId}
            options={[['', 'System default'] as [string, string]].concat(s.mics.map((m, i) => [m.deviceId, m.label || 'Microphone ' + (i + 1)] as [string, string]))}
            onChange={setMic}
          />
        </View>
      ) : null}
      <DNote tone="quiet">
        <NoteT tone="quiet">Use a headset. The phone’s loudspeaker echoes and brokers hear it.</NoteT>
      </DNote>
      {pushSupported() ? (
        s.pushOn ? (
          <DNote tone="quiet" style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
            <DIc n="check" size={15} color={x.ok} />
            <NoteT tone="quiet" style={{ flex: 1 }}>
              Call alerts are ON for this device — you get a notification for incoming and missed calls even when LoadBoot is closed.
            </NoteT>
          </DNote>
        ) : (
          <CpBtn title="Turn on call alerts on this device" busy={busy === 'push'} onPress={() => run('push', () => enableAlerts(false))} fill={[ORANGE, '#E04800']} />
        )
      ) : (
        <DNote tone="quiet">
          <NoteT tone="quiet">{IS_WEB ? 'This browser cannot show call alerts. Call alerts come to the LoadBoot app on your phone.' : 'This phone cannot show call alerts.'}</NoteT>
        </DNote>
      )}
      <Lab style={{ marginTop: 12 }}>Ring my mobile when I do not answer here</Lab>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Input value={fwd} onChange={setFwd} tel placeholder="US mobile, e.g. (214) 555-0123" label="Ring my mobile when I do not answer here" />
        <CpBtn title="Save" fit busy={busy === 'fwd'} disabled={!!busy} onPress={() => run('fwd', () => saveForward(fwd))} />
      </View>
      <DNote tone="quiet">
        <NoteT tone="quiet">US or Canada numbers only. Leave empty to turn it off — calls then go straight to the backup line / voicemail.</NoteT>
      </DNote>
      <Lab style={{ marginTop: 12 }}>WhatsApp call alerts</Lab>
      <DNote tone="quiet">
        <NoteT tone="quiet">{waAlertLine(s)}</NoteT>
      </DNote>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Input value={waN} onChange={setWaN} tel placeholder="WhatsApp with country code, e.g. +91 98765 43210" label="WhatsApp call alerts" />
        <CpBtn title="Save" fit busy={busy === 'wa'} disabled={!!busy} onPress={() => run('wa', () => saveWaAlert(waN, true))} />
      </View>
      <DNote tone="quiet" style={{ gap: 8 }}>
        <NoteT tone="quiet">Leave empty to use the phone on your profile.</NoteT>
        {wa && wa.off ? (
          <CpBtn title="Turn alerts back on" ghost size="sm" disabled={!!busy} onPress={() => run('wa', () => saveWaAlert('', true))} />
        ) : (
          <CpBtn title="Turn WhatsApp alerts off" ghost size="sm" disabled={!!busy} onPress={() => run('wa', () => saveWaAlert('', false))} />
        )}
      </DNote>
      {IS_WEB ? null : <CpBtn title="Reconnect phone" ghost onPress={reconnect} style={{ marginTop: 6 }} />}
      <CpBtn title="Done" onPress={() => patch({ showSettings: false })} />
    </View>
  );
}
function Input({
  value,
  onChange,
  placeholder,
  label,
  tel,
  multiline,
  max,
  style,
}: {
  value?: string;
  onChange: (v: string) => void;
  placeholder: string;
  label: string;
  tel?: boolean;
  multiline?: boolean;
  max?: number;
  style?: object;
}) {
  const { p } = useWx();
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={p.placeholder}
      accessibilityLabel={label}
      keyboardType={tel ? 'phone-pad' : 'default'}
      autoComplete={tel ? 'tel' : 'off'}
      multiline={multiline}
      maxLength={max}
      selectionColor={BLUE}
      style={[
        {
          flex: 1,
          minWidth: 0,
          minHeight: 46,
          borderWidth: 1,
          borderColor: p.fieldLine,
          borderRadius: 12,
          paddingHorizontal: 12,
          paddingVertical: multiline ? 10 : 0,
          backgroundColor: p.field,
          color: p.fieldInk,
          fontFamily: w[400],
          fontSize: 14.4,
          textAlignVertical: multiline ? 'top' : 'center',
        },
        style,
      ]}
    />
  );
}

// ---------------------------------------------------------------- bl_disp_0555 — "Why this call?" (vAsk)
function Ask({ s }: { s: DState }) {
  const { p, x } = useWx();
  const a = s.ask;
  const cc = a.cc || {};
  const reasons: any[] = Array.isArray(cc.reasons) ? cc.reasons : [];
  const cur = reasons.find((r) => r.code === a.reason);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <Text style={{ fontFamily: w[800], fontSize: 15, color: p.ink }}>Why this call?</Text>
        <Text style={{ fontFamily: w[400], fontSize: 12, color: x.ink3 }}>{(cc.carrier || 'Carrier') + ' · ' + pretty(a.number)}</Text>
      </View>
      {cc.rule ? (
        <DNote>
          <NoteT>{cc.rule}</NoteT>
        </DNote>
      ) : null}
      <View accessibilityRole="radiogroup" style={{ gap: 6 }}>
        {reasons.map((r) => {
          const on = a.reason === r.code;
          const off = r.allowed === false;
          const sub =
            r.code === 'intro' && cc.intro_done
              ? 'Done ' + (cc.intro_call_at ? new Date(cc.intro_call_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '')
              : r.offpolicy
                ? off
                  ? 'Refused after the intro — use the thread'
                  : 'Outside the rule — allowed, but counted'
                : r.urgent
                  ? 'Urgent'
                  : r.hint || '';
          return (
            <Pressable
              key={r.code}
              accessibilityRole="radio"
              accessibilityState={{ checked: on, disabled: off }}
              accessibilityHint={r.hint || undefined}
              disabled={off}
              onPress={() => patch({ ask: { ...a, reason: r.code } })}
              style={{
                paddingVertical: 9,
                paddingHorizontal: 12,
                minHeight: 44,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: on ? '#4EA6F9' : p.line,
                backgroundColor: on ? 'rgba(8,131,247,0.18)' : x.panel,
                opacity: off ? 0.45 : 1,
                gap: 2,
              }}
            >
              <Text style={{ fontFamily: w[700], fontSize: 13.6, color: p.ink }}>{r.label}</Text>
              {sub ? <Text style={{ fontFamily: w[400], fontSize: 11.5, color: r.offpolicy ? x.gold : x.ink3 }}>{sub}</Text> : null}
            </Pressable>
          );
        })}
      </View>
      <Input
        value={a.note || ''}
        onChange={(v) => patch({ ask: { ...a, note: v } })}
        max={300}
        placeholder={cur && cur.urgent ? 'What is urgent? (the carrier sees this in the thread)' : 'Note (optional)'}
        label="Note"
      />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <BigBtn label={cur && cur.urgent ? 'Call — urgent' : 'Call'} icon="phone" color={GREEN} disabled={!a.reason || (cur && cur.allowed === false)} onPress={askGo} />
        </View>
        <CpBtn title="Cancel" ghost fit onPress={() => patch({ ask: null })} style={{ height: 54 }} />
      </View>
    </View>
  );
}
/** .lbd-call / .lbd-ans — the big round-cornered action (Call, End call, Answer, Decline) */
function BigBtn({ label, icon, color, onPress, disabled }: { label: string; icon: string; color: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        height: 54,
        borderRadius: 18,
        backgroundColor: color,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        opacity: disabled ? 0.45 : pressed ? 0.88 : 1,
        transform: [{ scale: pressed ? 0.98 : 1 }],
      })}
    >
      <DIc n={icon} size={20} color="#FFFFFF" />
      <Text numberOfLines={1} style={{ fontFamily: w[800], fontSize: 15, color: '#FFFFFF' }}>
        {label}
      </Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------- keypad (vKeypad + paintMatch)
const KEYS: [string, string][] = [
  ['1', ''],
  ['2', 'ABC'],
  ['3', 'DEF'],
  ['4', 'GHI'],
  ['5', 'JKL'],
  ['6', 'MNO'],
  ['7', 'PQRS'],
  ['8', 'TUV'],
  ['9', 'WXYZ'],
  ['*', ''],
  ['0', '+'],
  ['#', ''],
];
function Keys({ letters, onKey }: { letters: boolean; onKey: (k: string) => void }) {
  const { p, x } = useWx();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginTop: 6 }}>
      {KEYS.map(([k, sub]) => (
        <Pressable
          key={k}
          accessibilityRole="button"
          accessibilityLabel={letters ? k : 'Send ' + k}
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            onKey(k);
          }}
          style={({ pressed }) => ({
            width: '31.5%',
            flexGrow: 1,
            height: 58,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: p.line,
            backgroundColor: pressed ? 'rgba(8,131,247,0.25)' : x.panel,
            alignItems: 'center',
            justifyContent: 'center',
            transform: [{ scale: pressed ? 0.96 : 1 }],
          })}
        >
          <Text style={{ fontFamily: w[600], fontSize: 21, color: p.ink, lineHeight: 24 }}>{k}</Text>
          {letters ? <Text style={{ fontFamily: w[600], fontSize: 9, letterSpacing: 1.6, color: x.ink3, minHeight: 11 }}>{sub}</Text> : null}
        </Pressable>
      ))}
    </View>
  );
}
function Match({ s }: { s: DState }) {
  const { p, x } = useWx();
  const l = s.look;
  const txt = { fontFamily: w[400], fontSize: 12.6, lineHeight: 18, color: x.ink2 };
  if (!l)
    return (
      <Text style={[txt, { color: x.ink3 }]}>
        {digits(s.number).length ? 'Keep typing — 10 digits for a US number.' : 'Type or paste any number from DAT, 123Loadboard, an email…'}
      </Text>
    );
  if (l.blocked) return <Text style={[txt, { color: x.danger }]}>{l.blocked}</Text>;
  const m = l.match || {};
  const cc = l.carrier_call;
  return (
    <View style={{ gap: 3 }}>
      {m.contact_name ? (
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
          <DIc n="check" size={15} color={x.ok} />
          <Text style={[txt, { flex: 1 }]}>
            <Text style={{ fontFamily: w[800], color: p.ink }}>{m.contact_name}</Text>
            {(m.mc ? ' · MC ' + m.mc : '') +
              (l.count ? ' · ' + l.count + ' call' + (l.count > 1 ? 's' : '') : '') +
              (l.last && l.last.outcome ? ' · last: ' + l.last.outcome : '') +
              (m.new_authority_ok === false ? ' · no new MCs' : '')}
          </Text>
        </View>
      ) : (
        <Text style={txt}>
          {l.count
            ? 'Called ' + l.count + '× before' + (l.last && l.last.outcome ? ' · last: ' + l.last.outcome : '')
            : 'New number — you can save it to your broker book after the call.'}
        </Text>
      )}
      {cc ? (
        <Text style={{ fontFamily: w[600], fontSize: 11.5, color: x.gold }}>
          {cc.callback_ok
            ? 'Callback — no reason needed'
            : cc.intro_done
              ? 'Intro done · urgent reasons only'
              : 'Your intro call' + (cc.intro_last ? ' · ' + introLastText(cc.intro_last) : '')}
        </Text>
      ) : null}
    </View>
  );
}
function Keypad({ s }: { s: DState }) {
  const { p } = useWx();
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <TextInput
          value={prettyTyping(s.number)}
          onChangeText={setNumber}
          onSubmitEditing={() => {
            if (digits(s.number).length >= 10) dial(s.number, { source: 'keypad' });
          }}
          placeholder="Enter or paste a number"
          placeholderTextColor={p.placeholder}
          accessibilityLabel="Phone number"
          keyboardType="phone-pad"
          autoComplete="off"
          selectionColor={BLUE}
          style={{ flex: 1, height: 52, textAlign: 'center', fontFamily: w[600], fontSize: 22, letterSpacing: 0.5, color: p.ink }}
        />
        {s.number ? <IconBtn n="del" size={20} label="Delete last digit" onPress={() => setNumber(s.number.slice(0, -1))} /> : null}
      </View>
      <View style={{ minHeight: 36, justifyContent: 'center', paddingHorizontal: 4 }}>
        <Match s={s} />
      </View>
      <Keys letters onKey={press} />
      <View style={{ marginTop: 6 }}>
        <BigBtn label="Call" icon="phone" color={GREEN} disabled={!canCall(s)} onPress={() => dial(s.number, { source: 'keypad' })} />
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- the live call (vCall)
function Ticker({ since }: { since: number }) {
  const [now, setNow] = useState(() => nowMs());
  useEffect(() => {
    const iv = setInterval(() => setNow(nowMs()), 1000);
    return () => clearInterval(iv);
  }, []);
  return <>{mmss(Math.max(0, (now - since) / 1000))}</>;
}
function Live({ s }: { s: DState }) {
  const { p, x } = useWx();
  const c = s.call!;
  const ringingIn = c.dir === 'in' && c.state === 'ringing';
  const label = ringingIn ? 'Incoming call' : c.state === 'active' ? null : c.state === 'held' ? 'On hold' : c.state === 'early' || c.state === 'ringing' ? 'Ringing…' : 'Calling…';
  const m = c.match || {};
  const ctrl = (key: string, ic: string, text: string, on: boolean, onPress: () => void, disabled?: boolean) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      accessibilityLabel={text}
      accessibilityState={{ selected: on, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        flex: 1,
        height: 64,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: on ? 'rgba(8,131,247,0.5)' : p.line,
        backgroundColor: on ? 'rgba(8,131,247,0.22)' : x.panel,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <DIc n={ic} size={20} color={p.ink} />
      <Text numberOfLines={1} style={{ fontFamily: w[600], fontSize: 11.5, color: p.ink }}>
        {text}
      </Text>
    </Pressable>
  );
  return (
    <View>
      <View style={{ alignItems: 'center', paddingTop: 14, paddingBottom: 8 }}>
        <View
          style={{
            width: 84,
            height: 84,
            borderRadius: 42,
            marginBottom: 12,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: ringingIn ? ORANGE : BLUE,
            boxShadow: ringingIn ? '0px 0px 0px 8px rgba(252,83,5,0.14)' : '0px 0px 0px 8px rgba(8,131,247,0.12)',
          }}
        >
          <Text style={{ fontFamily: w[700], fontSize: 30, color: '#FFFFFF' }}>{initial(c.name, c.number)}</Text>
        </View>
        <Text style={{ fontFamily: w[700], fontSize: 19, color: p.ink, textAlign: 'center' }}>{c.name || pretty(c.number) || 'Unknown caller'}</Text>
        {c.name ? <Text style={{ fontFamily: w[400], fontSize: 13.5, color: x.ink3, marginTop: 2 }}>{pretty(c.number)}</Text> : null}
        <Text accessibilityLiveRegion="polite" style={{ marginTop: 10, fontFamily: w[600], fontSize: 15, color: x.link, fontVariant: ['tabular-nums'] }}>
          {label || (c.since ? <Ticker since={c.since} /> : '00:00')}
        </Text>
        {c.since && s.boot && s.boot.record_calls ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              marginTop: 8,
              paddingVertical: 3,
              paddingHorizontal: 9,
              borderRadius: 999,
              backgroundColor: 'rgba(239,68,68,0.14)',
            }}
          >
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: RED }} />
            <Text style={{ fontFamily: w[700], fontSize: 10.5, letterSpacing: 1, color: x.danger }}>REC</Text>
          </View>
        ) : null}
        {m.lane || m.last_outcome || m.mc ? (
          <Text style={{ marginTop: 8, fontFamily: w[400], fontSize: 12.5, color: x.ink2, textAlign: 'center' }}>
            {m.mc ? 'MC ' : ''}
            {m.mc ? <Text style={{ fontFamily: w[800], color: p.ink }}>{m.mc + ' '}</Text> : null}
            {m.lane ? '· last load ' : ''}
            {m.lane ? <Text style={{ fontFamily: w[800], color: p.ink }}>{m.lane + ' '}</Text> : null}
            {m.last_outcome ? '· last outcome ' : ''}
            {m.last_outcome ? <Text style={{ fontFamily: w[800], color: p.ink }}>{m.last_outcome}</Text> : null}
          </Text>
        ) : null}
      </View>
      {ringingIn ? (
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
          <View style={{ flex: 1 }}>
            <BigBtn label="Decline" icon="hang" color={RED} onPress={hangup} />
          </View>
          <View style={{ flex: 1 }}>
            <BigBtn label="Answer" icon="phone" color={GREEN} onPress={answer} />
          </View>
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            {ctrl('mute', c.muted ? 'micoff' : 'mic', c.muted ? 'Unmute' : 'Mute', c.muted, toggleMute, !c.since)}
            {ctrl('pad', 'pad', 'Keypad', c.pad, togglePad, !c.since)}
            {ctrl('hold', c.held ? 'play' : 'pause', c.held ? 'Resume' : 'Hold', c.held, toggleHold, !c.since)}
            {ctrl('spk', 'spk', 'Speaker', false, toggleSpeaker)}
          </View>
          {c.pad ? (
            <Keys letters={false} onKey={press} />
          ) : (
            <View style={{ gap: 6 }}>
              <Lab>Call notes (saved with the call)</Lab>
              <NoteBox initial={c.note} />
            </View>
          )}
          <View style={{ marginTop: 6 }}>
            <BigBtn label="End call" icon="hang" color={RED} onPress={hangup} />
          </View>
        </View>
      )}
    </View>
  );
}
/** the live note — uncontrolled, as the web's textarea: setNote() keeps it on the call without a repaint per key */
function NoteBox({ initial: first }: { initial: string }) {
  const { p } = useWx();
  return (
    <TextInput
      defaultValue={first}
      onChangeText={setNote}
      multiline
      placeholder="Rate, pickup, reference #, who you spoke to…"
      placeholderTextColor={p.placeholder}
      accessibilityLabel="Call notes (saved with the call)"
      selectionColor={BLUE}
      style={{
        minHeight: 84,
        maxHeight: 170,
        borderWidth: 1,
        borderColor: p.fieldLine,
        borderRadius: 12,
        padding: 12,
        backgroundColor: p.field,
        color: p.fieldInk,
        fontFamily: w[400],
        fontSize: 14.4,
        textAlignVertical: 'top',
      }}
    />
  );
}

// ---------------------------------------------------------------- after the call: "How did it go?" (vWrap)
const CBS: [string, string][] = [
  ['', 'No'],
  ['15', '15 min'],
  ['60', '1 hour'],
  ['180', '3 hours'],
  ['1440', 'Tomorrow'],
];
function Wrap({ s }: { s: DState }) {
  const { p, x } = useWx();
  const wr = s.wrap;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ alignItems: 'center', paddingTop: 4, paddingBottom: 4 }}>
        <Text style={{ fontFamily: w[700], fontSize: 19, color: p.ink, textAlign: 'center' }}>{wr.name || pretty(wr.number)}</Text>
        <Text style={{ fontFamily: w[400], fontSize: 13.5, color: x.ink3, marginTop: 2 }}>
          {(wr.name ? pretty(wr.number) + ' · ' : '') + (wr.answered ? 'Talked ' + mmss(wr.dur) : 'Not connected')}
        </Text>
      </View>
      <Lab>How did it go?</Lab>
      <View accessibilityLabel="Outcome" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {OUTCOMES.map(([v, l]) => (
          <DChip key={v} label={l} on={wr.outcome === v} onPress={() => patchWrap({ outcome: wr.outcome === v ? '' : v })} />
        ))}
      </View>
      <Lab>Notes</Lab>
      <Input
        value={wr.note}
        onChange={(v) => patchWrap({ note: v })}
        multiline
        placeholder="Rate quoted, load details, next step…"
        label="Notes"
        style={{ minHeight: 84, maxHeight: 170 }}
      />
      <Lab>Remind me to call back</Lab>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {CBS.map(([v, l]) => (
          <DChip key={v || 'no'} label={l} on={wr.cb === v} onPress={() => patchWrap({ cb: v })} />
        ))}
      </View>
      {wr.known ? null : (
        <View style={{ gap: 8 }}>
          <Check on={!!wr.save} onPress={() => patchWrap({ save: !wr.save })} label="Save this number to my broker book" />
          {wr.save ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Input value={wr.broker} onChange={(v) => patchWrap({ broker: v })} placeholder="Broker company *" label="Broker company" />
              <Input value={wr.rep} onChange={(v) => patchWrap({ rep: v })} placeholder="Rep name" label="Rep name" />
            </View>
          ) : null}
        </View>
      )}
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
        <View style={{ flex: 1 }}>
          <CpBtn title="Skip" ghost onPress={() => saveWrap(true)} />
        </View>
        <View style={{ flex: 2 }}>
          <CpBtn title="Save call" onPress={() => saveWrap(false)} />
        </View>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- bl_fill_0535 — "From this call" (vCallFields)
function CallFields({ s }: { s: DState }) {
  const { p, x } = useWx();
  const c = s.cf;
  const d = c.data;
  const j = d && d.job;
  const rows: any[] = (d && d.candidates) || [];
  const open = rows.filter((k) => k.status === 'new');
  const status = c.busy
    ? 'Asking the brain to read the call…'
    : !d
      ? c.err || 'Loading…'
      : j
        ? j.status === 'queued' || j.status === 'running'
          ? 'Reading the note + transcript…'
          : j.status === 'done'
            ? rows.length
              ? rows.length + ' candidate' + (rows.length > 1 ? 's' : '') + ' — nothing is saved until you click'
              : 'Nothing was said clearly enough — no candidates'
            : 'Could not read the call (' + j.status + (j.error ? ': ' + j.error : '') + ')'
        : 'Not read yet.';
  const bump = () => patch({});
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <CpBtn title="‹ Back" ghost size="sm" fit onPress={cfClose} />
        <CpBtn
          title={j ? 'Read again' : 'Suggest fields from this call'}
          ghost
          size="sm"
          fit
          disabled={c.busy}
          onPress={async () => {
            await cfRequest();
            cfLoad();
          }}
        />
      </View>
      <View style={{ alignItems: 'center', paddingVertical: 4 }}>
        <Text style={{ fontFamily: w[700], fontSize: 19, color: p.ink }}>From this call</Text>
        <Text accessibilityLiveRegion="polite" style={{ fontFamily: w[400], fontSize: 13.5, color: x.ink3, marginTop: 2, textAlign: 'center' }}>
          {status}
        </Text>
      </View>
      {!d && !c.err ? <SkelRows n={2} /> : null}
      {c.err && d ? (
        <DNote tone="bad">
          <NoteT tone="bad">{c.err}</NoteT>
        </DNote>
      ) : null}
      {d && !d.has_note && !d.has_transcript ? (
        <DNote tone="bad">
          <NoteT tone="bad">No note and no transcript on this call yet — add a note (Save call) first.</NoteT>
        </DNote>
      ) : null}
      {rows.map((k) => {
        const isNew = k.status === 'new';
        const ed = c.edit[k.id];
        const where = k.empty
          ? 'Empty on file → Save fills it in as you.'
          : k.locked
            ? 'On file: ' +
              k.current_text +
              ' (set by the ' +
              (k.source_role === 'carrier' || !k.source_role ? 'carrier' : 'LoadBoot team') +
              ') → Save sends a suggestion; the carrier confirms it.'
            : 'On file: ' + k.current_text + ' (yours) → Save overwrites your entry.';
        return (
          <View key={k.id} style={{ gap: 4, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: p.line }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {isNew ? (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityLabel="Include in Save all"
                  accessibilityState={{ checked: c.chk[k.id] !== false }}
                  hitSlop={10}
                  onPress={() => {
                    c.chk[k.id] = c.chk[k.id] === false;
                    bump();
                  }}
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 6,
                    borderWidth: 1.5,
                    borderColor: c.chk[k.id] !== false ? BLUE : p.fieldLine,
                    backgroundColor: c.chk[k.id] !== false ? BLUE : 'transparent',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {c.chk[k.id] !== false ? <DIc n="check" size={14} color="#FFFFFF" /> : null}
                </Pressable>
              ) : null}
              <Text style={{ flex: 1, fontFamily: w[800], fontSize: 13.6, color: p.ink }}>{k.label + (k.unit_no ? ' (unit ' + k.unit_no + ')' : '')}</Text>
              <DPill label={isNew ? (k.empty ? 'empty' : k.locked ? 'locked' : 'yours') : k.status} />
            </View>
            {ed != null ? (
              <Input
                value={ed}
                onChange={(v) => {
                  c.edit[k.id] = v;
                  bump();
                }}
                placeholder=""
                label="Edit value"
              />
            ) : (
              <Text style={{ fontFamily: w[700], fontSize: 14, color: p.ink }}>{k.value_text}</Text>
            )}
            <Text style={{ fontFamily: w[400], fontSize: 12, color: x.ink2 }}>{'“' + k.quote + '”' + (k.note ? ' — ' + k.note : '')}</Text>
            {isNew ? <Text style={{ fontFamily: w[400], fontSize: 11.5, color: x.ink3 }}>{where}</Text> : null}
            {isNew ? (
              <View style={{ flexDirection: 'row', gap: 6, marginTop: 2, flexWrap: 'wrap' }}>
                <CpBtn title="Save" size="sm" fit onPress={() => cfApply(k, 'save', ed != null ? ed : null)} />
                <CpBtn
                  title={ed == null ? 'Edit' : 'Undo'}
                  ghost
                  size="sm"
                  fit
                  onPress={() => {
                    if (ed == null) c.edit[k.id] = k.value_text;
                    else delete c.edit[k.id];
                    bump();
                  }}
                />
                <CpBtn title="Skip" ghost size="sm" fit onPress={() => cfApply(k, 'skip')} />
              </View>
            ) : null}
          </View>
        );
      })}
      {open.length > 1 ? (
        <CpBtn
          title="Save all checked"
          onPress={async () => {
            for (const k of open.filter((y) => c.chk[y.id] !== false)) await cfApply(k, 'save', c.edit[k.id] != null ? c.edit[k.id] : null);
          }}
          style={{ marginTop: 10 }}
        />
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------- Recent (vRecent + callRow)
let searchT: ReturnType<typeof setTimeout> | null = null;
function Recent({ s }: { s: DState }) {
  const { p } = useWx();
  const rows: any[] = s.history || (s.boot && s.boot.calls) || [];
  useEffect(() => {
    if (s.history == null) loadHistory();
  }, [s.history]);
  return (
    <View>
      <TextInput
        value={s.histQ}
        onChangeText={(v) => {
          patch({ histQ: v });
          if (searchT) clearTimeout(searchT);
          searchT = setTimeout(() => loadHistory(), 350);
        }}
        placeholder="Search name, number or note"
        placeholderTextColor={p.placeholder}
        accessibilityLabel="Search calls"
        returnKeyType="search"
        selectionColor={BLUE}
        style={{
          height: 46,
          borderWidth: 1,
          borderColor: p.fieldLine,
          borderRadius: 12,
          paddingHorizontal: 12,
          backgroundColor: p.field,
          color: p.fieldInk,
          fontFamily: w[400],
          fontSize: 14.4,
        }}
      />
      {s.history == null && !rows.length ? (
        <SkelRows />
      ) : rows.length ? (
        <View style={{ marginTop: 6 }}>
          {rows.map((c) => (
            <CallRow key={c.id} c={c} s={s} />
          ))}
        </View>
      ) : (
        <Empty>{s.histQ ? 'No calls match that search.' : 'No calls yet. Your call log builds itself as you dial.'}</Empty>
      )}
    </View>
  );
}
function CallRow({ c, s }: { c: any; s: DState }) {
  const { x } = useWx();
  const missed = ['missed', 'voicemail', 'forwarded'].includes(c.status);
  const sub = [c.contact_name ? pretty(c.number) : null, ago(c.started_at), c.duration_sec ? mmss(c.duration_sec) : STAT[c.status] || null, c.note ? '“' + c.note + '”' : null]
    .filter(Boolean)
    .join(' · ');
  const play = isPlaying(s, c.id);
  return (
    <DRow>
      <Tile n={missed ? 'miss' : c.direction === 'inbound' ? 'inc' : 'out'} tone={missed ? 'miss' : c.direction === 'inbound' ? 'in' : undefined} />
      <RowText title={c.contact_name || pretty(c.number)} sub={sub} />
      {c.outcome ? <DPill label={c.outcome} /> : c.answered_at ? <CpBtn title="Tag" ghost size="sm" fit onPress={() => tagRow(c)} /> : null}
      {c.carrier_org_id && c.answered_at ? <CpBtn title="Fields" ghost size="sm" fit onPress={() => cfOpen(c.id, false)} /> : null}
      {c.has_recording ? <IconBtn n={play ? 'pause' : 'play'} size={16} on={play} label={play ? 'Pause recording' : 'Play recording'} onPress={() => playRecording(c.id)} /> : null}
      <IconBtn n="msg" size={16} label={'Text ' + pretty(c.number)} onPress={() => openThread(c.number, c.contact_name || '')} />
      <IconBtn n="phone" size={17} color={x.ok} label={'Call ' + pretty(c.number)} onPress={() => dial(c.number, { source: 'history', contact_name: c.contact_name || '' })} />
    </DRow>
  );
}

// ---------------------------------------------------------------- Callbacks (vCallbacks)
const CB_WHY: Record<string, string> = { missed: 'Missed call', voicemail: 'Left a voicemail', forwarded: 'Riley took the call', riley: 'Riley promised a call back' };
function Callbacks({ s }: { s: DState }) {
  const { x } = useWx();
  const rows: any[] = (s.boot && s.boot.callbacks) || [];
  const [now] = useState(() => nowMs());
  if (!rows.length) return <Empty>Nothing waiting. Missed calls, voicemails and the reminders you set land here.</Empty>;
  return (
    <View>
      {rows.map((b) => {
        const due = new Date(b.due_at).getTime() <= now;
        const play = !!b.call_id && isPlaying(s, b.call_id);
        return (
          <DRow key={b.id}>
            <Tile n={b.reason === 'voicemail' ? 'vm' : b.reason === 'scheduled' ? 'clock' : 'miss'} tone={b.reason === 'scheduled' ? undefined : 'miss'} />
            <RowText
              title={b.contact_name || pretty(b.number)}
              sub={(b.reason === 'scheduled' ? (due ? 'Due now' : 'Due ' + whenET(b.due_at)) : CB_WHY[b.reason] + ' · ' + ago(b.due_at)) + (b.note ? ' · ' + b.note : '')}
            />
            {b.reason === 'voicemail' && b.call_id ? (
              <IconBtn n={play ? 'pause' : 'play'} size={16} on={play} label={play ? 'Pause voicemail' : 'Play voicemail'} onPress={() => playRecording(b.call_id)} />
            ) : null}
            <IconBtn n="check" size={17} color={x.ok} label="Mark done" onPress={() => callbackDone(b.id)} />
            <CpBtn title="Call back" size="sm" fit onPress={() => callbackCall(b)} fill={[ORANGE, '#E04800']} />
          </DRow>
        );
      })}
    </View>
  );
}
