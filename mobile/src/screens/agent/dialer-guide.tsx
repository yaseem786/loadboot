// The in-phone guide (app/shared/dialer-guide.js, bl_dial_0461): opens by itself the first time the phone opens with a
// line (once per device), and any time from the ? in the header. Six chapters with their "how" steps and do / don't —
// the web's words; only "in the browser" / "when the browser asks" read "in the app" / "when the phone asks" here.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { CpBtn } from '@/components/cp';
import { markGuideSeen, pretty } from '@/lib/agent-dialer';
import { w } from '@/theme/cp';

import { BLUE, DIc } from './dialer-kit';
import { useWx } from './kit';

type Ch = { id: string; icon: string; label: string; title: string; lead: string; how: string[]; rules: [string, string][] };
function chapters(line: any, terms: any): Ch[] {
  const ln = line && line.number ? pretty(line.number) : null;
  const pts: any[] = Array.isArray(terms && terms.points) ? terms.points : [];
  return [
    {
      id: 'line',
      icon: 'phone',
      label: 'Your line',
      title: ln ? 'Your LoadBoot line is ' + ln : 'Your LoadBoot line',
      lead: 'One number for everything — calls, texts and the caller-id carriers and brokers see. It is the only number you ever give out.',
      how: [
        'The green dot in the header means the phone is connected. Grey? Open ⚙ → “Reconnect phone” and allow the microphone when the phone asks.',
        'Tap the copy icon next to your number to paste it into an e-mail or a rate confirmation.',
        'Minimise the phone with the ▾ — calls keep ringing in the dock while you work the board.',
      ],
      rules: [
        ['ok', 'Give brokers and carriers THIS number, and the LoadBoot mailbox.'],
        ['no', 'Never your personal phone, WhatsApp, Telegram or social account — for anyone, ever.'],
        ['no', 'Never move a carrier, a driver or a broker off LoadBoot. A confirmed report = same-day suspension.'],
      ],
    },
    {
      id: 'calls',
      icon: 'pad',
      label: 'Calls',
      title: 'Calls — keypad, click-to-call, wrap-up',
      lead: 'Every call is made and answered here, in the app. Nothing is dialled from a handset.',
      how: [
        'Keypad: type the number, or simply tap any phone number anywhere in the workspace — carrier, driver, broker rep — and it dials with the right name attached.',
        'On the call: mute, speaker, keypad for IVR menus, hang up. A second incoming call shows in the dock.',
        'After EVERY call the wrap-up appears: pick the Outcome (Booked, Quoted, Load gone, Rate too low, No new MC, Left voicemail, Check call, No answer…), a tag and a one-line note. It is not optional — it is how LoadBoot sees your day.',
        'Recent: your history with recordings where allowed, and a tap to call back. Callbacks: missed calls and “call me back” requests — return them the same working session.',
      ],
      rules: [
        ['ok', 'Say “LoadBoot Dispatch for <carrier>” — that is who you are on the phone.'],
        ['ok', 'No answer? Two tries ten minutes apart, then the driver, then a text.'],
        ['no', 'No auto-dialling, no robocalls, no calling the same number over and over. No calls outside reasonable hours in the other side’s time zone.'],
        ['no', 'Never promise a rate below the carrier’s floor before LoadBoot approves it.'],
      ],
    },
    {
      id: 'sms',
      icon: 'msg',
      label: 'Texts',
      title: 'Texts (SMS) — only with consent',
      lead: 'Texts go from the same number. The law (TCPA) and the carriers’ rules mean a number must agree before you text it — the phone enforces this.',
      how: [
        'Texts tab → pick a number (or tap the message icon next to a call). The first time, the phone checks whether that number agreed to texts.',
        'No consent yet? Choose how they agree: “They said yes on a call” — read the consent line out word for word and log which call; or “Their greeting says to text” — quote the greeting. Then you can text.',
        'Threads refresh on their own. A reply to STOP is handled automatically; HELP too. Do not text a number that opted out — the phone will refuse.',
        'Keep it business: load details, pickup times, check calls, RC follow-ups. Never marketing.',
      ],
      rules: [
        ['ok', 'Consent first, every number, once. It is logged with your name.'],
        ['no', 'Never text a personal phone number you found elsewhere, never bulk texts, never after STOP.'],
        ['no', 'Never send bank details, rates from other carriers or anything about another dispatcher’s carrier.'],
      ],
    },
    {
      id: 'wa',
      icon: 'msg',
      label: 'WhatsApp',
      title: 'WhatsApp — the LoadBoot line, Meta’s 24-hour rule',
      lead: 'Texts tab → WhatsApp. LoadBoot has ONE WhatsApp Business line shared by dispatchers; each conversation belongs to the dispatcher of that carrier. No WhatsApp groups — everything is a thread here that LoadBoot can see.',
      how: [
        'A carrier or driver who messaged the LoadBoot number in the last 24 hours: reply freely — text, photo, PDF, voice note. The countdown in the thread shows how long the window stays open.',
        'Window closed, or a carrier who never wrote to us? Only a Meta-approved template can open the conversation. The picker shows the templates you may send (e.g. “dispatcher assigned”, call follow-up, RC follow-up) — read the text, fill the fields, send. Their reply re-opens the 24-hour window.',
        'Need the driver? Open the driver’s own thread and paste — no forwarding between people.',
        'Command Center sees every thread live and can step in. Treat every message as if the owner of LoadBoot is reading it — because they can.',
      ],
      rules: [
        ['ok', 'Carriers: “this is where you reach me about your loads, truck and paperwork.” Keep it in the thread.'],
        ['no', 'Never from your own WhatsApp. Never add a carrier to a private group. Never promotional messages — Meta blocks them and LoadBoot pays.'],
        ['no', 'Media only for the load: RCs, PODs, photos of the truck. Nothing personal.'],
      ],
    },
    {
      id: 'rules',
      icon: 'check',
      label: 'Rules',
      title: 'Phone Terms — what you accepted',
      lead: pts.length
        ? 'This is the live version of the LoadBoot Phone Terms you accepted in this phone. Calls and messages are logged and reviewed.'
        : 'The LoadBoot Phone Terms you accepted when the phone opened. Calls and messages are logged and reviewed.',
      how: pts.length
        ? pts.map((p) => (typeof p === 'string' ? p : (p && (p.text || p.title || p.body)) || '')).filter(Boolean)
        : [
            'Only the LoadBoot line and mailbox, never a personal channel.',
            'No re-brokering, no touching freight money, no bank details by phone or text.',
            'Every call gets a wrap-up; every text and WhatsApp has consent or an approved template.',
            'Reasonable hours, no harassment, no auto-dialling.',
            'Everything is logged; a confirmed report ends the trial.',
          ],
      rules: [
        ['ok', 'When in doubt, put it in the Messages thread and let LoadBoot decide.'],
        ['no', 'The rules do not bend for a “good” load. A violation is a permanent block, no re-application.'],
      ],
    },
    {
      id: 'day',
      icon: 'clock',
      label: 'Your day',
      title: 'A dispatcher’s day, in ET',
      lead: 'All times in the workspace are US Eastern — brokers, rate confirmations and appointments run on it.',
      how: [
        '07–08 ET · Check-in: availability for every truck, callbacks from overnight, yesterday’s open items.',
        '08–11 · Booking: the board, calls to brokers, offers to the carrier. Best hours of the day — protect them.',
        '11–13 · Confirm: rate confirmations in, bookings logged, pickup details to the driver.',
        '13–15 · Exceptions: detention, delays, check calls every 4 hours while loaded.',
        '15–18 · Reloads: tomorrow’s truck, backhauls, post the availability.',
        'After hours: on call for the driver — emergencies only, summary in the thread.',
      ],
      rules: [['ok', 'Trial rule: the carrier judges you by daily, genuine offers and a booking by day 4. Log everything here — it is your evidence.']],
    },
  ];
}

export function DialerGuide({ line, terms, onClose }: { line: any; terms: any; onClose: () => void }) {
  const { p, x } = useWx();
  const CH = chapters(line, terms);
  const [i, setI] = useState(0);
  const [seen, setSeen] = useState<Record<string, boolean>>({ [CH[0].id]: true });
  const c = CH[i];
  const go = (k: number) => {
    setI(k);
    setSeen((s) => ({ ...s, [CH[k].id]: true }));
  };
  const close = () => {
    markGuideSeen();
    onClose();
  };
  const sec = { borderWidth: 1, borderColor: p.line, borderRadius: 12, padding: 12, gap: 8, backgroundColor: x.panel };
  return (
    <View accessibilityLabel="How to use the phone" style={{ gap: 10 }}>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {CH.map((ch, k) => (
          <Pressable
            key={ch.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: k === i }}
            onPress={() => go(k)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              minHeight: 36,
              paddingHorizontal: 11,
              borderRadius: 99,
              borderWidth: 1,
              borderColor: k === i ? 'rgba(8,131,247,0.5)' : p.line,
              backgroundColor: k === i ? 'rgba(8,131,247,0.16)' : 'transparent',
            }}
          >
            <DIc n={ch.icon} size={13} color={k === i ? BLUE : seen[ch.id] ? x.ok : x.ink3} />
            <Text style={{ fontFamily: w[700], fontSize: 12, color: k === i ? p.ink : seen[ch.id] ? x.ok : x.ink3 }}>{ch.label}</Text>
          </Pressable>
        ))}
      </View>
      <View
        style={{
          flexDirection: 'row',
          gap: 12,
          alignItems: 'center',
          padding: 12,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: 'rgba(124,192,255,0.3)',
          backgroundColor: 'rgba(8,131,247,0.12)',
        }}
      >
        <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: BLUE, alignItems: 'center', justifyContent: 'center' }}>
          <DIc n={c.icon} size={22} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: w[800], fontSize: 15, color: p.ink }}>{c.title}</Text>
          <Text style={{ fontFamily: w[400], fontSize: 12.4, lineHeight: 18, color: x.ink2, marginTop: 2 }}>{c.lead}</Text>
        </View>
      </View>
      <View style={sec}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          <DIc n="check" size={13} color={p.ink} />
          <Text style={{ fontFamily: w[800], fontSize: 12.6, color: p.ink }}>{c.id === 'rules' ? 'The terms' : c.id === 'day' ? 'The rhythm' : 'How it works'}</Text>
        </View>
        {c.how.map((s, n) => (
          <View key={n} style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(8,131,247,0.25)', alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
              <Text style={{ fontFamily: w[800], fontSize: 11, color: p.ink }}>{String(n + 1)}</Text>
            </View>
            <Text style={{ flex: 1, fontFamily: w[400], fontSize: 12.8, lineHeight: 19, color: x.ink2 }}>{s}</Text>
          </View>
        ))}
      </View>
      {c.rules.length ? (
        <View style={sec}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            <DIc n="x" size={13} color={p.ink} />
            <Text style={{ fontFamily: w[800], fontSize: 12.6, color: p.ink }}>Do / don’t</Text>
          </View>
          {c.rules.map(([k, t], n) => (
            <View key={n} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
              <DIc n={k === 'ok' ? 'check' : 'x'} size={14} color={k === 'ok' ? x.ok : x.danger} />
              <Text style={{ flex: 1, fontFamily: w[400], fontSize: 12.6, lineHeight: 18.5, color: x.ink2 }}>{t}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {c.id === 'calls' || c.id === 'wa' ? (
        <View style={{ borderRadius: 10, borderWidth: 1, borderColor: 'rgba(251,191,36,0.35)', backgroundColor: 'rgba(251,191,36,0.08)', padding: 10 }}>
          <Text style={{ fontFamily: w[400], fontSize: 12.4, lineHeight: 18, color: x.ink2 }}>
            {c.id === 'calls'
              ? 'Tip: on a carrier’s page the owner’s and driver’s numbers each have Call and Copy right next to them — use those, never retype a number.'
              : 'Tip: the fastest way to open a window is to have the owner message the LoadBoot number first — the assignment e-mail and the carrier app both carry the “WhatsApp me” link.'}
          </Text>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <CpBtn title="‹ Back" ghost size="sm" disabled={i === 0} onPress={() => go(Math.max(0, i - 1))} />
        <View style={{ flex: 1, flexDirection: 'row', gap: 5, justifyContent: 'center' }}>
          {CH.map((_, k) => (
            <View key={k} style={{ width: k === i ? 16 : 6, height: 6, borderRadius: 99, backgroundColor: k === i ? BLUE : p.line }} />
          ))}
        </View>
        {i < CH.length - 1 ? (
          <CpBtn title="Next ›" size="sm" onPress={() => go(Math.min(CH.length - 1, i + 1))} />
        ) : (
          <CpBtn title="Got it — open the keypad" size="sm" onPress={close} />
        )}
      </View>
      <CpBtn title="Close guide — I can reopen it from the ? in the header" ghost size="sm" onPress={close} />
    </View>
  );
}
