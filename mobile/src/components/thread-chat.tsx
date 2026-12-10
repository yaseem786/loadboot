// The 3-way dispatcher thread (dispatcher · carrier · LoadBoot) — a native copy of threadChat() in
// app/shared/thread-chat.js (bl_ui_0502 / bl_thread_0569), as the carrier sees it on the Dispatcher tab.
// Same server calls (dispatcher_thread_list / _send / _mark_read; a send the conduct guard refuses is filed with
// contact_guard_report like the web), same bubbles, day separators, grouping, ET times + tick, reply-to quotes
// (tap to jump), optimistic send with Retry / Delete, the 4000-character guard, the kept draft, empty-state chips,
// the read-only bar and the 20-second poll while the screen is up.
// Different on purpose: the box follows the app's light/dark theme (the web desk always asks for its dark one).
import * as Linking from 'expo-linking';
import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AppState, Pressable, ScrollView, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { rpc } from '@/lib/carrier';
import { keepLocal, peekLocal } from '@/lib/rcache';
import { useCp, w } from '@/theme/cp';

const MAX = 4000;
const ROLE_COLOR: Record<string, string> = { dispatcher: '#0883F7', carrier: '#0E9F6E', staff: '#FC5305', system: '#64748b' };
const TZ = 'America/New_York';
const TZL = 'ET';

type Msg = { id: string; role: string; body: string; at?: string; by?: string; mine?: boolean | null; reply_to?: { id: string; by?: string; body?: string; role?: string } | null; _state?: 'sending' | 'failed'; _err?: string | null; _replyId?: string | null };

function fmt(d: Date, opts: Intl.DateTimeFormatOptions) {
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: TZ, ...opts }).format(d);
  } catch {
    return d.toLocaleString('en-US', opts);
  }
}
const dayKey = (d: Date) => fmt(d, { year: 'numeric', month: '2-digit', day: '2-digit' });
function dayLabel(d: Date) {
  const k = dayKey(d);
  const now = new Date();
  if (k === dayKey(now)) return 'Today';
  if (k === dayKey(new Date(now.getTime() - 864e5))) return 'Yesterday';
  return fmt(d, { weekday: 'short', month: 'short', day: 'numeric', year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined });
}
const snippet = (t: unknown, n: number) => {
  const s = String(t || '').replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
};

// links, e-mails and phone numbers open like the web's richText()
const URLRE = /(https?:\/\/[^\s<>"]+|www\.[^\s<>"]+|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4})/gi;
function rich(text: string, link: string): ReactNode[] {
  const out: ReactNode[] = [];
  const s = String(text ?? '');
  let last = 0;
  let m: RegExpExecArray | null;
  URLRE.lastIndex = 0;
  while ((m = URLRE.exec(s))) {
    let tok = m[0];
    let trail = '';
    while (/[).,;:!?]$/.test(tok)) {
      trail = tok.slice(-1) + trail;
      tok = tok.slice(0, -1);
    }
    if (m.index > last) out.push(s.slice(last, m.index));
    const href = /@/.test(tok) && !/^https?:/i.test(tok) ? 'mailto:' + tok : /^[+\d(]/.test(tok.trim()) && !/^https?:/i.test(tok) ? 'tel:' + tok.replace(/[^\d+]/g, '') : /^https?:/i.test(tok) ? tok : 'https://' + tok;
    out.push(
      <Text key={'u' + m.index} onPress={() => Linking.openURL(href).catch(() => {})} style={{ color: link, textDecorationLine: 'underline' }}>
        {tok}
      </Text>,
    );
    if (trail) out.push(trail);
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

export function ThreadChat({ assignmentId, height = 380, fill, quick, placeholder = 'Type a message', chips, emptyText = 'No messages yet. Everyone in this thread — dispatcher, carrier and LoadBoot — sees what you write.', onLoaded }: { assignmentId: string; height?: number; /** full-screen use: take all the room the parent gives (no fixed height, no card border) */ fill?: boolean; /** one-tap starters shown above the box you type in */ quick?: string[]; placeholder?: string; chips?: string[]; emptyText?: string; onLoaded?: (r: any) => void }) {
  const { dark } = useCp();
  const c = dark
    ? { bg: '#0b1728', them: '#14263f', themInk: '#eaf1fb', line: 'rgba(255,255,255,0.1)', mut: '#8ea3c2', inBg: '#0f1f35', inInk: '#eaf1fb', sys: 'rgba(255,255,255,0.07)', q: 'rgba(255,255,255,0.08)' }
    : { bg: '#eef2f7', them: '#ffffff', themInk: '#0f1f33', line: '#dfe6ef', mut: '#64748b', inBg: '#ffffff', inInk: '#0f1f33', sys: '#e2e8f0', q: 'rgba(15,31,51,0.06)' };
  const dkey = 'tc-draft:' + assignmentId;

  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [pending, setPending] = useState<Msg[]>([]);
  const [role, setRole] = useState<string | null>(null);
  const [status, setStatus] = useState('active');
  const [who, setWho] = useState<Record<string, string>>({});
  const [first, setFirst] = useState<'loading' | 'ok' | string>('loading');
  const [text, setText] = useState(() => String(peekLocal(dkey) || ''));
  const [reply, setReply] = useState<Msg | null>(null);
  const [jump, setJump] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);

  const list = useRef<ScrollViewInstance>(null);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const lastId = useRef<string | null>(null);
  const busy = useRef(false);
  const near = useRef(true);
  const rows = useRef<Record<string, number>>({});
  const alive = useRef(true);

  const readOnly = status !== 'active' && role !== 'staff' && role !== null;
  const sender = (m: Msg) => m.by || (m.role === 'carrier' ? 'Carrier' : m.role === 'dispatcher' ? 'Dispatcher' : 'LoadBoot');
  const isMine = (m: Msg) => !!m.mine || (role === 'staff' && m.role === 'staff');

  const load = useCallback(
    async (initial: boolean) => {
      if (busy.current) return;
      busy.current = true;
      try {
        const r = await rpc<any>('dispatcher_thread_list', { p_assignment: assignmentId, p_limit: 200 });
        if (r && r.error) throw new Error(r.error);
        if (!alive.current) return;
        if (r?.role) setRole(r.role);
        setStatus(r?.status || 'active');
        setWho(r?.participants || {});
        const ms: Msg[] = r?.messages || [];
        const newest = ms.length ? ms[ms.length - 1].id : null;
        if (initial || newest !== lastId.current) {
          const grew = !initial && lastId.current && newest !== lastId.current;
          if (grew && !near.current) setJump(true);
          lastId.current = newest;
          setMsgs(ms);
          rpc('dispatcher_thread_mark_read', { p_assignment: assignmentId }).catch(() => {});
          onLoaded?.(r);
        }
        setFirst('ok');
      } catch (e: any) {
        if (initial && alive.current) setFirst((e && e.message) || 'Could not load messages.');
      } finally {
        busy.current = false;
      }
    },
    [assignmentId, onLoaded],
  );

  useEffect(() => {
    alive.current = true;
    load(true);
    const t = setInterval(() => {
      if (AppState.currentState === 'active') load(false);
    }, 20000);
    return () => {
      alive.current = false;
      clearInterval(t);
    };
  }, [load]);

  const setDraft = (v: string) => {
    setText(v);
    keepLocal(dkey, v);
  };

  const deliver = async (m: Msg) => {
    try {
      const p: Record<string, unknown> = { p_assignment: assignmentId, p_body: m.body };
      if (m._replyId) p.p_reply_to = m._replyId;
      const r = await rpc<any>('dispatcher_thread_send', p).catch((e: any) => {
        // bl_disp_0572: the conduct guard refused the insert — log the attempt for staff review (the server re-checks)
        if (e && typeof e.message === 'string' && e.message.indexOf('BLOCKED —') === 0) rpc('contact_guard_report', { p_channel: 'thread', p_body: m.body, p_target: assignmentId }).catch(() => {});
        throw e;
      });
      if (r && r.error) throw new Error(r.error);
      setPending((ps) => ps.filter((x) => x !== m));
      lastId.current = null;
      near.current = true;
      await load(false);
    } catch (e: any) {
      m._state = 'failed';
      m._err = (e && e.message) || 'Not sent.';
      setPending((ps) => [...ps]);
    }
  };
  const send = () => {
    const body = text.replace(/\s+$/, '');
    if (!body.trim() || body.length > MAX || readOnly) return;
    const m: Msg = { id: 'tmp-' + Date.now(), role: role || 'carrier', body, at: new Date().toISOString(), mine: true, _state: 'sending', _replyId: reply ? reply.id : null, reply_to: reply ? { id: reply.id, by: sender(reply), body: reply.body, role: reply.role } : null };
    setPending((ps) => [...ps, m]);
    setDraft('');
    setReply(null);
    near.current = true;
    deliver(m);
  };
  const retry = (m: Msg) => {
    m._state = 'sending';
    m._err = null;
    setPending((ps) => [...ps]);
    deliver(m);
  };
  const jumpTo = (id: string) => {
    const y = rows.current[id];
    if (y == null) return;
    list.current?.scrollTo({ y: Math.max(0, y - height / 2 + 30), animated: true });
    setFlash(id);
    setTimeout(() => alive.current && setFlash(null), 1400);
  };

  // ---- the list ----
  const all = msgs.concat(pending);
  const kids: ReactNode[] = [];
  if (first !== 'ok' && first !== 'loading') kids.push(<Empty key="err" c={c}>{first}</Empty>);
  else if (first === 'loading') kids.push(<Empty key="ld" c={c}>Loading messages…</Empty>);
  else if (!all.length)
    kids.push(
      <Empty key="empty" c={c}>
        {emptyText}
        {chips && chips.length && !readOnly ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 10 }}>
            {chips.map((t) => (
              <Pressable key={t} accessibilityRole="button" onPress={() => { setDraft(t); input.current?.focus(); }} style={{ borderWidth: 1, borderColor: c.line, backgroundColor: c.inBg, borderRadius: 999, paddingVertical: 5, paddingHorizontal: 11 }}>
                <Text style={{ fontFamily: w[400], fontSize: 12, color: c.inInk }}>{t}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </Empty>,
    );
  let prevDay: string | null = null;
  let prev: Msg | null = null;
  all.forEach((m, i) => {
    const d = new Date(m.at || 0);
    const dk = dayKey(d);
    if (dk !== prevDay) {
      kids.push(
        <View key={'d' + i} style={{ alignSelf: 'center', marginTop: 10, marginBottom: 8, backgroundColor: c.sys, paddingVertical: 3, paddingHorizontal: 10, borderRadius: 999 }}>
          <Text style={{ fontFamily: w[700], fontSize: 11, color: c.mut }}>{dayLabel(d)}</Text>
        </View>,
      );
      prevDay = dk;
      prev = null;
    }
    const time = fmt(d, { hour: 'numeric', minute: '2-digit' });
    if (m.role === 'system') {
      kids.push(
        <View key={m.id} style={{ alignSelf: 'center', maxWidth: '88%', backgroundColor: c.sys, paddingVertical: 5, paddingHorizontal: 12, borderRadius: 10, marginVertical: 8 }}>
          <Text style={{ fontFamily: w[400], fontSize: 12, lineHeight: 17, color: c.mut, textAlign: 'center' }}>{rich(m.body, c.mut)}</Text>
          <Text style={{ fontFamily: w[400], fontSize: 10.5, color: c.mut, opacity: 0.72, textAlign: 'center', marginTop: 2 }}>{time}</Text>
        </View>,
      );
      prev = null;
      return;
    }
    const mine = isMine(m);
    const p0 = prev as Msg | null;
    const cont = !!p0 && p0.role === m.role && sender(p0) === sender(m) && isMine(p0) === mine && d.getTime() - new Date(p0.at || 0).getTime() < 5 * 60e3;
    const tick = m._state === 'sending' ? ' 🕓' : m._state === 'failed' ? ' ⚠' : mine ? ' ✓' : '';
    const failed = m._state === 'failed';
    const ink = failed ? '#7f1d1d' : mine ? '#fff' : c.themInk;
    const q = m.reply_to;
    const showName = !cont && (!mine || m.role === 'staff');
    const canReply = !m._state && !readOnly && m.id && !String(m.id).startsWith('tmp-');
    kids.push(
      <View key={m.id} onLayout={(e) => (rows.current[m.id] = e.nativeEvent.layout.y)} style={{ maxWidth: '88%', alignSelf: mine ? 'flex-end' : 'flex-start', alignItems: mine ? 'flex-end' : 'flex-start', marginTop: cont ? 2 : 8 }}>
        {showName ? (
          <Text style={{ fontFamily: w[800], fontSize: 11.5, color: ROLE_COLOR[m.role] || ROLE_COLOR.system, marginHorizontal: 10, marginBottom: 2 }}>
            {sender(m) + (m.role === 'dispatcher' ? ' · dispatcher' : m.role === 'carrier' ? ' · carrier' : '')}
          </Text>
        ) : null}
        <View
          style={{
            backgroundColor: failed ? '#fee2e2' : mine ? '#0883F7' : c.them, paddingTop: 7, paddingBottom: 5, paddingHorizontal: 11, borderRadius: 14,
            borderTopLeftRadius: !mine && !cont ? 4 : 14, borderTopRightRadius: mine && !cont ? 4 : 14,
            boxShadow: flash === m.id ? '0px 0px 0px 3px rgba(252,83,5,0.55)' : '0px 1px 1px rgba(15,31,51,0.08)',
          }}>
          {q ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Show the original message" onPress={() => jumpTo(q.id)} style={{ borderLeftWidth: 3, borderLeftColor: mine ? '#fff' : ROLE_COLOR[q.role || 'system'] || ROLE_COLOR.system, backgroundColor: mine ? 'rgba(255,255,255,0.18)' : c.q, borderRadius: 8, paddingVertical: 5, paddingHorizontal: 9, marginTop: 1, marginBottom: 6 }}>
              <Text style={{ fontFamily: w[800], fontSize: 11.5, color: mine ? '#fff' : ROLE_COLOR[q.role || 'system'] || ROLE_COLOR.system, marginBottom: 1 }}>{q.by || 'Message'}</Text>
              <Text numberOfLines={3} style={{ fontFamily: w[400], fontSize: 12.5, lineHeight: 17, color: ink }}>{snippet(q.body, 160)}</Text>
            </Pressable>
          ) : null}
          <Text style={{ fontFamily: w[400], fontSize: 14, lineHeight: 20.3, color: ink }}>{rich(m.body, ink)}</Text>
          <Text style={{ alignSelf: 'flex-end', fontFamily: w[400], fontSize: 10.5, color: ink, opacity: 0.72, marginTop: 2 }}>{time + (cont ? '' : ' ' + TZL) + tick}</Text>
        </View>
        {canReply ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Reply to this message" hitSlop={6} onPress={() => { setReply(m); input.current?.focus(); }} style={{ paddingVertical: 2, paddingHorizontal: 8, opacity: 0.85 }}>
            <Text style={{ fontFamily: w[700], fontSize: 11.5, color: c.mut }}>↩ Reply</Text>
          </Pressable>
        ) : null}
        {failed ? (
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 3, marginHorizontal: 6 }}>
            <Text style={{ fontFamily: w[400], fontSize: 11.5, color: '#dc2626', flexShrink: 1 }}>{m._err || 'Not sent.'}</Text>
            <Text onPress={() => retry(m)} style={{ fontFamily: w[800], fontSize: 11.5, color: '#dc2626', textDecorationLine: 'underline' }}>Retry</Text>
            <Text onPress={() => setPending((ps) => ps.filter((x) => x !== m))} style={{ fontFamily: w[800], fontSize: 11.5, color: '#dc2626', textDecorationLine: 'underline' }}>Delete</Text>
          </View>
        ) : null}
      </View>,
    );
    prev = m;
  });

  const n = text.length;
  const canSend = !!text.trim() && n <= MAX && !readOnly;
  const dots: [string, string][] = [['dispatcher', who.dispatcher || 'Dispatcher'], ['carrier', who.carrier || 'Carrier'], ['staff', 'LoadBoot']];

  return (
    <View style={fill ? { flex: 1, backgroundColor: c.bg } : { borderWidth: 1, borderColor: c.line, borderRadius: 16, overflow: 'hidden', backgroundColor: c.bg }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, rowGap: 2, paddingVertical: 8, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: c.line, backgroundColor: c.inBg }}>
        <Text style={{ fontFamily: w[700], fontSize: 11.5, color: c.mut }}>In this thread:</Text>
        {dots.map(([r, nm]) => (
          <View key={r} style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: ROLE_COLOR[r] }} />
            <Text style={{ fontFamily: w[400], fontSize: 11.5, color: c.mut }}>{nm}</Text>
          </View>
        ))}
        <Text style={{ marginLeft: 'auto', fontFamily: w[400], fontSize: 11.5, color: c.mut }}>Everyone sees every message</Text>
      </View>
      <View style={fill ? { flex: 1 } : { height }}>
        <ScrollView
          ref={list}
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingTop: 14, paddingHorizontal: 12, paddingBottom: 10, flexGrow: 1 }}
          onScroll={(e) => {
            const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
            near.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 80;
            if (near.current && jump) setJump(false);
          }}
          scrollEventThrottle={100}
          onContentSizeChange={() => {
            if (near.current) list.current?.scrollToEnd({ animated: false });
          }}>
          {kids}
        </ScrollView>
        {jump ? (
          <Pressable accessibilityRole="button" onPress={() => { list.current?.scrollToEnd({ animated: true }); setJump(false); }} style={{ position: 'absolute', right: 16, bottom: 12, backgroundColor: '#0883F7', borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12, boxShadow: '0px 4px 14px rgba(8,131,247,0.35)' }}>
            <Text style={{ fontFamily: w[800], fontSize: 12, color: '#fff' }}>↓ New messages</Text>
          </Pressable>
        ) : null}
      </View>
      {readOnly ? (
        <View style={{ paddingVertical: 10, paddingHorizontal: 14, backgroundColor: c.inBg, borderTopWidth: 1, borderTopColor: c.line }}>
          <Text style={{ fontFamily: w[400], fontSize: 12.5, color: c.mut, textAlign: 'center' }}>{'This assignment is ' + status + ' — the thread is read-only.'}</Text>
        </View>
      ) : (
        <>
          {quick && quick.length && !text ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, backgroundColor: c.inBg, borderTopWidth: 1, borderTopColor: c.line }} contentContainerStyle={{ gap: 7, paddingTop: 9, paddingHorizontal: 12 }}>
              {quick.map((t) => (
                <Pressable key={t} accessibilityRole="button" onPress={() => { setDraft(t); input.current?.focus(); }} style={({ pressed }) => ({ paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: pressed ? '#0883F7' : c.line, backgroundColor: c.bg })}>
                  <Text style={{ fontFamily: w[700], fontSize: 12.5, color: c.inInk }}>{t}</Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
          {reply ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 8, paddingHorizontal: 12, backgroundColor: c.inBg }}>
              <View style={{ flex: 1, minWidth: 0, borderLeftWidth: 3, borderLeftColor: '#0883F7', paddingVertical: 3, paddingHorizontal: 9, backgroundColor: c.bg, borderRadius: 8 }}>
                <Text numberOfLines={1} style={{ fontFamily: w[400], fontSize: 12.5, color: c.inInk }}>
                  <Text style={{ fontFamily: w[800], color: ROLE_COLOR[reply.role] || ROLE_COLOR.system }}>{'Replying to ' + sender(reply) + ': '}</Text>
                  {snippet(reply.body, 120)}
                </Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Cancel reply" hitSlop={8} onPress={() => setReply(null)}>
                <Text style={{ fontSize: 18, lineHeight: 20, color: c.mut }}>×</Text>
              </Pressable>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingVertical: 8, paddingHorizontal: 10, borderTopWidth: reply || (quick && quick.length && !text) ? 0 : 1, borderTopColor: c.line, backgroundColor: c.inBg }}>
            <TextInput
              ref={input}
              multiline
              value={text}
              onChangeText={setDraft}
              maxLength={MAX + 500}
              placeholder={placeholder}
              placeholderTextColor={c.mut}
              accessibilityLabel="Message"
              style={{ flex: 1, minHeight: 46, maxHeight: 134, borderWidth: 1, borderColor: c.line, borderRadius: 23, paddingTop: 11, paddingBottom: 11, paddingHorizontal: 16, backgroundColor: c.bg, color: c.inInk, fontFamily: w[400], fontSize: 16, lineHeight: 22, textAlignVertical: 'center' }}
            />
            <Pressable accessibilityRole="button" accessibilityLabel="Send message" disabled={!canSend} onPress={send} style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 23, backgroundColor: canSend ? '#0883F7' : c.mut, alignItems: 'center', justifyContent: 'center', opacity: canSend ? 1 : 0.45, transform: [{ scale: pressed && canSend ? 0.92 : 1 }] })}>
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                <Path d="M22 2 11 13" />
                <Path d="M22 2 15 22l-4-9-9-4 20-7z" />
              </Svg>
            </Pressable>
          </View>
          {n > MAX - 500 ? (
            <View style={{ paddingHorizontal: 14, paddingBottom: 8, backgroundColor: c.inBg, alignItems: 'flex-end' }}>
              <Text style={{ fontFamily: n > MAX ? w[800] : w[400], fontSize: 11, color: n > MAX ? '#dc2626' : c.mut }}>{n > MAX ? n - MAX + ' over the 4000 limit' : MAX - n + ' left'}</Text>
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

function Empty({ c, children }: { c: { mut: string }; children: ReactNode }) {
  return (
    <View style={{ marginVertical: 'auto', alignSelf: 'center', paddingVertical: 24, paddingHorizontal: 10, maxWidth: 420 }}>
      {(Array.isArray(children) ? children : [children]).map((k, i) =>
        typeof k === 'string' ? (
          <Text key={i} style={{ fontFamily: w[400], fontSize: 13, lineHeight: 19, color: c.mut, textAlign: 'center' }}>
            {k}
          </Text>
        ) : (
          <View key={i}>{k}</View>
        ),
      )}
    </View>
  );
}
