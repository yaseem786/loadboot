// The phone's Texts tab (dialer.js vTexts :958, bl_dial_0352 → bl_sms_0533): two channels, SMS and WhatsApp. SMS here:
// the list (yours + "your carriers · waiting"), one thread with quoted replies, the consent sheet that stands in for the
// composer until the number agreed (bl_dial_0390), and the branded preview of exactly what goes out.
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { CpBtn } from '@/components/cp';
import { Sheet } from '@/components/cpx';
import {
  ago,
  claimSms,
  closeThread,
  copyText,
  dial,
  digits,
  openThread,
  patch,
  pretty,
  refresh,
  saveConsent,
  sendText,
  SMS_TPL,
  smsFinal,
  smsSegments,
  toast,
  type DState,
} from '@/lib/agent-dialer';
import { waClose, waUnread } from '@/lib/agent-dialer-wa';
import { w } from '@/theme/cp';

import { DialerWa } from './dialer-wa';
import { Badge, BLUE, DChip, DIc, DNote, DRow, Empty, IconBtn, NoteT, ORANGE, RowText, SecLabel, SkelRows, Tile } from './dialer-kit';
import { useWx } from './kit';

/** the SMS / WhatsApp switch (vChan :937) */
function Chan({ s }: { s: DState }) {
  const smsN = (s.sms && s.sms.unread) || 0;
  const waN = waUnread();
  const items: [DState['chan'], string, number][] = [
    ['sms', 'Texts', smsN],
    ['wa', 'WhatsApp', waN],
  ];
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 6, marginBottom: 8 }}>
      {items.map(([id, label, n]) => (
        <Pressable
          key={id}
          accessibilityRole="tab"
          accessibilityState={{ selected: s.chan === id }}
          onPress={() => {
            if (id === 'sms') waClose();
            else closeThread();
            patch({ chan: id });
          }}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            minHeight: 38,
            paddingHorizontal: 14,
            borderRadius: 999,
            borderWidth: 1,
            borderColor: s.chan === id ? BLUE : 'rgba(127,145,170,0.35)',
            backgroundColor: s.chan === id ? 'rgba(8,131,247,0.16)' : 'transparent',
          }}
        >
          <ChanLabel label={label} on={s.chan === id} />
          <Badge n={n} />
        </Pressable>
      ))}
    </View>
  );
}
function ChanLabel({ label, on }: { label: string; on: boolean }) {
  const { p, x } = useWx();
  return <Text style={{ fontFamily: w[700], fontSize: 12.8, color: on ? p.ink : x.ink2 }}>{label}</Text>;
}

export function DialerTexts({ s }: { s: DState }) {
  if (s.chan === 'wa')
    return (
      <View>
        <Chan s={s} />
        <DialerWa s={s} />
      </View>
    );
  const sm = s.sms || { enabled: false, threads: [], unassigned: [] };
  const off = !sm.enabled ? (
    <DNote style={{ marginBottom: 10 }}>
      <NoteT>Text messaging switches on once LoadBoot’s carrier registration (10DLC) is approved. Texts people send you still arrive here.</NoteT>
    </DNote>
  ) : null;
  if (s.smsTo) return <SmsThread s={s} off={off} />;
  return (
    <View>
      <Chan s={s} />
      {off}
      {sm.role === 'staff' ? (
        <StaffStart />
      ) : (
        <DNote style={{ marginBottom: 8 }}>
          <NoteT>Texts from your carriers and their drivers land here. Brokers and unknown numbers go to Command Center, who can hand a conversation to you.</NoteT>
        </DNote>
      )}
      {s.sms == null ? <SkelRows /> : <SmsList sm={sm} />}
    </View>
  );
}
function StaffStart() {
  const [v, setV] = useState('');
  return (
    <Composer
      value={v}
      onChange={setV}
      placeholder="Text a number (Command Center only)…"
      label="Number to text"
      tel
      sendLabel="Start text"
      icon="msg"
      onSend={() => {
        if (digits(v).length >= 10) openThread(v, '');
        else toast('Enter a 10-digit US number.');
      }}
    />
  );
}
function SmsList({ sm }: { sm: any }) {
  const rows: any[] = sm.threads || [],
    pool: any[] = sm.unassigned || [];
  return (
    <View>
      {pool.length ? (
        <View>
          <SecLabel>{'Your carriers · waiting · ' + pool.length}</SecLabel>
          {pool.map((r) => (
            <SmsRow key={'p' + r.id} r={r} waiting />
          ))}
        </View>
      ) : null}
      {rows.length ? (
        <View>
          {pool.length ? <SecLabel>Yours</SecLabel> : null}
          {rows.map((r) => (
            <SmsRow key={r.id || r.number} r={r} />
          ))}
        </View>
      ) : !pool.length ? (
        <Empty>No texts yet. Your carriers and their drivers reach you here, one thread each.</Empty>
      ) : null}
    </View>
  );
}
function SmsRow({ r, waiting }: { r: any; waiting?: boolean }) {
  const { x } = useWx();
  return (
    <DRow onPress={() => openThread(r.number, r.contact_name || '')} label={'Open texts with ' + (r.contact_name || pretty(r.number))}>
      <Tile n="msg" tone={r.last_direction === 'inbound' ? 'in' : undefined} />
      <RowText title={r.contact_name || pretty(r.number)} sub={(r.last_direction === 'outbound' ? 'You: ' : '') + (r.last_body || '[picture]')} />
      <Text style={{ fontFamily: w[400], fontSize: 11, color: x.ink3 }}>{ago(r.last_at)}</Text>
      {waiting ? <CpBtn title="Take it" ghost size="sm" onPress={() => claimSms(r.id)} /> : null}
      <Badge n={Number(r.unread || 0)} />
    </DRow>
  );
}

/** the shared composer row: a growing box + a 44 px round send button */
export function Composer({
  value,
  onChange,
  onSend,
  placeholder,
  label,
  disabled,
  tel,
  sendLabel,
  icon = 'send',
  max = 1000,
  left,
  inputRef,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  placeholder: string;
  label: string;
  disabled?: boolean;
  tel?: boolean;
  sendLabel: string;
  icon?: string;
  max?: number;
  left?: React.ReactNode;
  inputRef?: React.RefObject<ComponentRef<typeof TextInput> | null>;
}) {
  const { p } = useWx();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 8 }}>
      {left}
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={p.placeholder}
        accessibilityLabel={label}
        multiline={!tel}
        maxLength={max}
        keyboardType={tel ? 'phone-pad' : 'default'}
        selectionColor={BLUE}
        style={{
          flex: 1,
          minHeight: 44,
          maxHeight: 170,
          borderWidth: 1,
          borderColor: p.fieldLine,
          borderRadius: 12,
          paddingHorizontal: 12,
          paddingTop: 11,
          paddingBottom: 11,
          backgroundColor: p.field,
          color: p.fieldInk,
          fontFamily: w[400],
          fontSize: 14.4,
          lineHeight: 20,
        }}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={sendLabel}
        accessibilityState={{ disabled: !!disabled }}
        disabled={disabled}
        onPress={onSend}
        style={({ pressed }) => ({
          width: 44,
          height: 44,
          borderRadius: 12,
          backgroundColor: BLUE,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
        })}
      >
        <DIc n={icon} size={17} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}

// ---------------------------------------------------------------- one SMS thread
function smsWho(s: DState, m: any) {
  const t = s.smsThread;
  const nm = (t && ((t.thread && t.thread.contact_name) || (t.match && t.match.contact_name))) || s.smsName;
  return m.direction === 'outbound' ? 'You' : nm || (s.smsTo ? pretty(s.smsTo) : 'Them');
}
const smsQuoteText = (q: any) => (q.missing ? 'Original message not available' : q.body || '[picture]');

function SmsThread({ s, off }: { s: DState; off: React.ReactNode }) {
  const { p, x } = useWx();
  const { height } = useWindowDimensions();
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const ys = useRef<Record<string, number>>({});
  const box = useRef<ComponentRef<typeof TextInput>>(null);
  const [menu, setMenu] = useState<any>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const t = s.smsThread;
  const th = (t && t.thread) || null;
  const name = (th && th.contact_name) || (t && t.match && t.match.contact_name) || s.smsName || '';
  const out = (t && t.opted_out) || (th && th.opted_out);
  const sm = s.sms || { enabled: false };
  const canSend = sm.enabled && !s.smsBusy && !!(s.smsDraft || '').trim();
  const ms: any[] = (t && t.messages) || [];
  const jump = (q: any) => {
    const y = !q.missing ? ys.current[q.id] : undefined;
    if (y == null) {
      toast('Original message not available');
      return;
    }
    list.current?.scrollTo({ y: Math.max(0, y - 60), animated: true });
    setFlash(q.id);
    setTimeout(() => setFlash(null), 1800);
  };
  const reply = (m: any) => {
    setMenu(null);
    patch({ smsReply: m });
    setTimeout(() => box.current?.focus(), 50);
  };
  const f = smsFinal(s.smsDraft, t);
  const seg = smsSegments(f.pre + f.body + f.suf);
  const quiet = x.ink3;
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
        <IconBtn
          n="back"
          label="Back to all texts"
          onPress={() => {
            closeThread();
            refresh();
          }}
        />
        <RowText title={name || pretty(s.smsTo)} sub={name ? pretty(s.smsTo) : 'Text message'} />
        <IconBtn n="phone" label={'Call ' + pretty(s.smsTo)} color={x.ok} onPress={() => dial(s.smsTo || '', { source: 'texts', contact_name: name })} />
      </View>
      {off}
      {s.smsErr ? (
        <DNote style={{ marginBottom: 8 }}>
          <NoteT>{s.smsErr}</NoteT>
        </DNote>
      ) : null}
      {th && !th.owner_user_id ? (
        <DNote style={{ marginBottom: 8, flexDirection: 'row', alignItems: 'center' }}>
          <NoteT style={{ flex: 1 }}>Nobody has taken this carrier’s conversation yet.</NoteT>
          <CpBtn title="Take it" ghost size="sm" onPress={() => claimSms(th.id)} />
        </DNote>
      ) : null}
      <ScrollView
        ref={list}
        nestedScrollEnabled
        accessibilityRole="list"
        style={{ height: Math.max(180, Math.min(360, height * 0.38)) }}
        contentContainerStyle={{ gap: 6, paddingVertical: 4 }}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
      >
        {!ms.length ? <Empty>{t ? 'No messages yet.' : 'Loading…'}</Empty> : null}
        {ms.map((m) => {
          const mine = m.direction === 'outbound';
          const st = mine
            ? ({ queued: 'Sending…', sent: 'Sent', delivered: 'Delivered', failed: 'Not sent' + (m.error ? ' — ' + m.error : '') } as Record<string, string>)[m.status] || ''
            : '';
          const fail = m.status === 'failed';
          return (
            <Pressable
              key={m.id}
              onLayout={(e) => {
                ys.current[m.id] = e.nativeEvent.layout.y;
              }}
              onLongPress={() => setMenu(m)}
              delayLongPress={350}
              accessibilityHint="Long-press to reply or copy"
              style={{
                alignSelf: mine ? 'flex-end' : 'flex-start',
                maxWidth: '84%',
                paddingVertical: 8,
                paddingHorizontal: 11,
                borderRadius: 14,
                borderBottomRightRadius: mine ? 4 : 14,
                borderBottomLeftRadius: mine ? 14 : 4,
                backgroundColor: fail ? 'rgba(239,68,68,0.22)' : mine ? BLUE : x.panel,
                borderWidth: flash === m.id ? 2 : 0,
                borderColor: '#53BDEB',
              }}
            >
              {m.quote ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={m.quote.missing ? 'Original message not available' : 'Go to the original message'}
                  onPress={() => jump(m.quote)}
                  style={{
                    borderLeftWidth: 3,
                    borderLeftColor: mine ? '#FFFFFF' : BLUE,
                    backgroundColor: 'rgba(127,145,170,0.14)',
                    borderRadius: 6,
                    paddingVertical: 5,
                    paddingHorizontal: 8,
                    marginBottom: 6,
                  }}
                >
                  {m.quote.missing ? null : <Text style={{ fontFamily: w[800], fontSize: 11, color: mine ? '#FFFFFF' : x.link }}>{smsWho(s, m.quote)}</Text>}
                  <Text numberOfLines={1} style={{ fontFamily: w[400], fontStyle: m.quote.missing ? 'italic' : 'normal', fontSize: 12.4, color: mine ? '#E6F0FF' : x.ink2 }}>
                    {smsQuoteText(m.quote)}
                  </Text>
                </Pressable>
              ) : null}
              <Text selectable style={{ fontFamily: w[400], fontSize: 13.4, lineHeight: 19, color: fail ? x.danger : mine ? '#FFFFFF' : p.ink }}>
                {m.body || (m.media ? '[picture]' : '')}
              </Text>
              <Text style={{ fontFamily: w[400], fontSize: 10, marginTop: 3, color: mine ? 'rgba(255,255,255,0.75)' : quiet }}>{[ago(m.at), st ? ' · ' + st : ''].join('')}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {s.smsErr ? null : out ? (
        <DNote style={{ marginTop: 6 }}>
          <NoteT>This number replied STOP. It cannot be texted until it sends START.</NoteT>
        </DNote>
      ) : th && th.broker_blocked ? (
        <DNote style={{ marginTop: 6 }}>
          <NoteT>
            <NoteT bold>Broker texting not enabled yet.</NoteT> Brokers can be texted once LoadBoot’s broker messaging campaign is approved. Call or email them for now.
          </NoteT>
        </DNote>
      ) : !(s.smsConsent && s.smsConsent.consented) ? (
        <Consent s={s} more={more} setMore={setMore} />
      ) : (
        <View>
          {s.smsReply ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                marginTop: 6,
                paddingVertical: 6,
                paddingLeft: 8,
                borderLeftWidth: 3,
                borderLeftColor: BLUE,
                borderRadius: 6,
                backgroundColor: x.panel,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: w[800], fontSize: 11, color: x.link }}>{'Replying to ' + smsWho(s, s.smsReply)}</Text>
                <Text numberOfLines={1} style={{ fontFamily: w[400], fontSize: 12.4, color: x.ink2 }}>
                  {s.smsReply.body || '[picture]'}
                </Text>
              </View>
              <IconBtn n="x" label="Cancel reply" onPress={() => patch({ smsReply: null })} />
            </View>
          ) : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 6, paddingVertical: 6 }}>
            {SMS_TPL.map((q) => (
              <DChip key={q} small label={q.length > 34 ? q.slice(0, 32) + '…' : q} onPress={() => patch({ smsDraft: (s.smsDraft ? s.smsDraft.replace(/\s*$/, ' ') : '') + q })} />
            ))}
          </ScrollView>
          <Composer
            inputRef={box}
            value={s.smsDraft}
            onChange={(v) => patch({ smsDraft: v })}
            placeholder="Write a text…"
            label="Message"
            sendLabel="Send text"
            disabled={!canSend}
            onSend={sendText}
          />
          {/* what actually leaves: the LoadBoot wording greyed around the dispatcher's words, and the segment count */}
          <View
            accessibilityLabel="Text as it will be sent"
            style={{ marginTop: 6, padding: 9, borderRadius: 8, borderWidth: 1, borderStyle: 'dashed', borderColor: p.line, backgroundColor: x.panel }}
          >
            <Text style={{ fontFamily: w[400], fontSize: 12.6, lineHeight: 18, color: p.ink }}>
              <Text style={{ color: quiet }}>{f.pre}</Text>
              {f.body || <Text style={{ color: quiet }}>…</Text>}
              <Text style={{ color: quiet }}>{f.suf}</Text>
            </Text>
          </View>
          <Text style={{ fontFamily: w[400], fontSize: 11, color: quiet, marginTop: 4 }}>
            {(f.body
              ? seg.n + (seg.n === 1 ? ' segment' : ' segments') + ' · ' + seg.len + '/' + seg.cap + ' ' + (seg.gsm ? '(GSM-7, 160/153)' : '(Unicode, 70/67)')
              : 'What goes out, word for word') + (f.first ? ' · first text to this number carries the full disclosure' : '')}
          </Text>
        </View>
      )}
      {menu ? (
        <Sheet title="Message" onClose={() => setMenu(null)}>
          <CpBtn title="↩ Reply" ghost onPress={() => reply(menu)} />
          {menu.body ? (
            <CpBtn
              title="Copy"
              ghost
              onPress={() => {
                const b = menu.body;
                setMenu(null);
                copyText(b);
              }}
            />
          ) : null}
        </Sheet>
      ) : null}
    </View>
  );
}

/** bl_dial_0390 — shown INSTEAD of the composer when a number has no consent on file (vConsent :792) */
function Consent({ s, more, setMore }: { s: DState; more: boolean; setMore: (v: boolean) => void }) {
  const { p, x } = useWx();
  const c = s.smsConsent;
  if (!c)
    return (
      <DNote style={{ marginTop: 6 }}>
        <NoteT>Checking whether this number agreed to texts…</NoteT>
      </DNote>
    );
  const verbal = s.smsConsentMethod === 'verbal';
  const quote = (txt: string, color: string) => (
    <View
      style={{
        borderLeftWidth: 3,
        borderLeftColor: color,
        backgroundColor: color === BLUE ? 'rgba(8,131,247,0.07)' : 'rgba(252,83,5,0.08)',
        borderRadius: 6,
        paddingVertical: 8,
        paddingHorizontal: 10,
      }}
    >
      <Text selectable style={{ fontFamily: w[400], fontStyle: 'italic', fontSize: 12.6, lineHeight: 19, color: p.ink }}>
        {txt}
      </Text>
    </View>
  );
  return (
    <View style={{ marginTop: 6, gap: 8 }}>
      <DNote>
        <NoteT>
          <NoteT bold>You cannot text this number yet.</NoteT> There is no record that they agreed to receive texts from LoadBoot. A number taken from a load board, a rate
          confirmation or an email signature is not permission — texting it can get the LoadBoot number blocked and the messaging campaign shut down.
        </NoteT>
      </DNote>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <DChip label="They said yes on a call" on={verbal} onPress={() => patch({ smsConsentMethod: 'verbal', smsEvidence: '' })} />
        <DChip label="Their greeting says to text" on={!verbal} onPress={() => patch({ smsConsentMethod: 'published_cta', smsEvidence: '' })} />
      </View>
      {verbal ? (
        <View style={{ gap: 6 }}>
          <DNote>
            <NoteT>Read this out, word for word, and only continue if they say yes:</NoteT>
          </DNote>
          {quote(c.script || '', BLUE)}
        </View>
      ) : (
        <DNote>
          <NoteT>Only if their own recorded greeting, IVR or website tells people to text this number. Quote it exactly — &quot;I think they said so&quot; is not evidence.</NoteT>
        </DNote>
      )}
      <TextInput
        value={s.smsEvidence}
        onChangeText={(v) => patch({ smsEvidence: v })}
        maxLength={500}
        placeholder={verbal ? 'Which call? e.g. call with Dan, 21 Sep 3:10pm' : 'Quote it, e.g. "or text us at this number"'}
        placeholderTextColor={p.placeholder}
        accessibilityLabel={verbal ? 'Which call they agreed on' : 'What their greeting says'}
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
      <CpBtn
        title={s.smsConsentBusy ? 'Saving…' : verbal ? 'They said yes — let me text them' : 'Log this and let me text them'}
        disabled={s.smsConsentBusy}
        onPress={saveConsent}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: more }}
        onPress={() => setMore(!more)}
        style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 }}
      >
        <DIc n={more ? 'min' : 'back'} size={14} color={x.ink2} />
        <Text style={{ fontFamily: w[700], fontSize: 12.8, color: p.ink }}>They did not pick up — what now?</Text>
      </Pressable>
      {more ? (
        <View style={{ gap: 6 }}>
          <DNote>
            <NoteT>
              A call is not a text, so there is nothing stopping you calling again or leaving a voicemail. Ask them to text YOU back on this line — the moment they do, that is
              their permission and this thread opens by itself.
            </NoteT>
          </DNote>
          {quote(
            'Hi, this is LoadBoot dispatch calling about your load. You can call me back on this number, or if it is easier just text this same number and I will send you the details straight away. Thanks.',
            ORANGE,
          )}
          <DNote>
            <NoteT>Email works too — email is not covered by these rules. Texting a broker needs its own approved opt-in first.</NoteT>
          </DNote>
        </View>
      ) : null}
    </View>
  );
}
