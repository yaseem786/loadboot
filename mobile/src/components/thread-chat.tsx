// The 3-way dispatcher thread (dispatcher · carrier · LoadBoot) — a native copy of threadChat() in
// app/shared/thread-chat.js (bl_ui_0502 / bl_thread_0569), as the carrier sees it on the Dispatcher tab.
// Same server calls (dispatcher_thread_list / _send / _mark_read; a send the conduct guard refuses is filed with
// contact_guard_report like the web), same bubbles, day separators, grouping, ET times + tick, reply-to quotes
// (tap to jump), optimistic send with Retry / Delete, the 4000-character guard, the kept draft, empty-state chips,
// the read-only bar and the 20-second poll while the screen is up. "Translate" under a message others wrote (bl_ui_0650).
// Different on purpose: the box follows the app's light/dark theme (the web desk always asks for its dark one).
import * as Linking from 'expo-linking';
import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Image } from 'expo-image';
import { Animated, AppState, Easing, Modal, Platform, Pressable, ScrollView, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import Svg, { Path } from 'react-native-svg';

import { Sheet } from '@/components/cpx';
import { Glyph } from '@/components/glyph';
import { rpc } from '@/lib/carrier';
import { pickDoc, snapDoc, type Picked } from '@/lib/documents';
import { joinM4a } from '@/lib/m4a-join';
import { MSG_LANGS, msgLangName, msgLangReady, msgLangSet, threadTranslate } from '@/lib/msg-lang';
import { ATT_MAX, mmss, pickThreadPhotos, threadMediaUrl, uploadThreadFile, VOICE_MAX_S, type Att } from '@/lib/thread-media';
import { keepLocal, peekLocal } from '@/lib/rcache';
import { useCp, w } from '@/theme/cp';

const MAX = 4000;
const ROLE_COLOR: Record<string, string> = { dispatcher: '#0883F7', carrier: '#0E9F6E', staff: '#FC5305', system: '#64748b' };
const TZ = 'America/New_York';
const TZL = 'ET';

type Msg = { id: string; role: string; body: string; attachments?: Att[] | null; guard?: 'pending' | 'removed' | null; _files?: Picked[] | null; _paths?: { path: string; name: string; dur?: number; wave?: string }[] | null; at?: string; by?: string; mine?: boolean | null; reply_to?: { id: string; by?: string; body?: string; role?: string } | null; _state?: 'sending' | 'failed'; _err?: string | null; _replyId?: string | null };
// bl_ui_0650 — one message's translation, as the web's `tr` map
type Tr = { st: 'load' | 'ok' | 'same' | 'err'; text?: string; src?: string; lang?: string; show?: boolean; err?: string };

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

export function ThreadChat({ assignmentId, height = 380, fill, quick, placeholder = 'Type a message', chips, emptyText = 'No messages yet. Everyone in this thread — dispatcher, carrier and LoadBoot — sees what you write.', onLoaded, onSent }: { assignmentId: string; height?: number; /** full-screen use: take all the room the parent gives (no fixed height, no card border) */ fill?: boolean; /** one-tap starters shown above the box you type in */ quick?: string[]; placeholder?: string; chips?: string[]; emptyText?: string; onLoaded?: (r: any) => void; /** optional: called after the server took a message (the dispatcher workspace's realtime hint) */ onSent?: () => void }) {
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
  const [staged, setStaged] = useState<Picked[]>([]); // photos / a PDF waiting to be sent with the next message
  const [menu, setMenu] = useState(false); // the attach choices (Photos / Camera / PDF)
  const [view, setView] = useState<string | null>(null); // a photo opened full screen
  const [attErr, setAttErr] = useState('');
  // voice note (expo-audio): tap the mic, talk, tap send — the same flow as the web's MediaRecorder box
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64000, isMeteringEnabled: true }); // metering: the note's real wave (bl_ui_0649)
  const [recOn, setRecOn] = useState(false);
  const [recS, setRecS] = useState(0);
  // t0 = started (0 = not recording); acc = seconds already recorded before the last pause; since = when the current stretch began (0 = paused)
  // Pause → listen → resume (11 Dec 2026, WhatsApp): on the phone a pause FINISHES the current piece (`segs`, with its
  // length in `lens`) so it can be played back; resume starts a new piece; send joins the pieces into one .m4a (m4a-join).
  // `open` = the recorder holds a piece that is not finished yet.
  const rec = useRef<{ t0: number; acc: number; since: number; iv: ReturnType<typeof setInterval> | null; busy: boolean; db: number[]; segs: string[]; lens: number[]; open: boolean }>({ t0: 0, acc: 0, since: 0, iv: null, busy: false, db: [], segs: [], lens: [], open: false });
  const [recPaused, setRecPaused] = useState(false);
  const [recPrev, setRecPrev] = useState<{ uri: string; dur: number; wave: string | null; key: number } | null>(null); // the paused note, playable
  const [jump, setJump] = useState(false);
  // bl_ui_0650: Translate. canTr = the server has it; lang = my reading language; pick = the message waiting for the language sheet
  const [canTr, setCanTr] = useState(false);
  const [lang, setLang] = useState<string | null>(null);
  const [tr, setTr] = useState<Record<string, Tr>>({});
  const [pick, setPick] = useState<Msg | null>(null);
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
    let on = true;
    msgLangReady().then((r) => {
      if (!on) return;
      setCanTr(r.ok);
      setLang(r.lang);
    });
    return () => {
      on = false;
    };
  }, []);
  const runTr = async (m: Msg, lg: string) => {
    const had = tr[m.id];
    if (had?.st === 'load') return;
    if (had?.st === 'ok' && had.lang === lg) {
      setTr((o) => ({ ...o, [m.id]: { ...had, show: true } }));
      return;
    }
    setTr((o) => ({ ...o, [m.id]: { st: 'load' } }));
    const r = await threadTranslate(m.id, lg);
    if (!alive.current) return;
    const next: Tr = !r.ok ? { st: 'err', err: r.error || 'Could not translate right now. Try again.' } : r.same || String(r.text).trim() === String(m.body).trim() ? { st: 'same', lang: lg } : { st: 'ok', text: r.text, src: r.src, lang: lg, show: true };
    setTr((o) => ({ ...o, [m.id]: next }));
  };
  const translate = (m: Msg, change?: boolean) => {
    if (!lang || change) setPick(m);
    else runTr(m, lang);
  };
  const onLang = (lg: string) => {
    const m = pick;
    setPick(null);
    if (lg !== lang) setTr({});
    setLang(lg);
    if (m) runTr(m, lg);
  };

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
      // upload first (once - a Retry reuses the paths), then the message names the files
      if (m._files && !m._paths) {
        const ps: { path: string; name: string; dur?: number; wave?: string }[] = [];
        for (const f of m._files) ps.push({ path: await uploadThreadFile(assignmentId, f), name: f.name || '', ...((f as any).dur ? { dur: (f as any).dur } : {}), ...((f as any).wave ? { wave: (f as any).wave } : {}) });
        m._paths = ps;
      }
      const p: Record<string, unknown> = { p_assignment: assignmentId, p_body: m.body };
      if (m._paths) p.p_attachments = m._paths;
      if (m._replyId) p.p_reply_to = m._replyId;
      const r = await rpc<any>('dispatcher_thread_send', p).catch((e: any) => {
        // bl_disp_0572: the conduct guard refused the insert — log the attempt for staff review (the server re-checks)
        if (e && typeof e.message === 'string' && e.message.indexOf('BLOCKED —') === 0) rpc('contact_guard_report', { p_channel: 'thread', p_body: m.body, p_target: assignmentId }).catch(() => {});
        throw e;
      });
      if (r && r.error) throw new Error(r.error);
      if (onSent) onSent();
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
    if ((!body.trim() && !staged.length) || body.length > MAX || readOnly) return;
    const files = staged;
    const m: Msg = { id: 'tmp-' + Date.now(), role: role || 'carrier', body, _files: files.length ? files : null, attachments: files.length ? files.map((f) => ({ kind: /^image\//.test(f.type) ? 'image' : 'file', _uri: f.uri, name: f.name, size: f.size }) as Att) : null, at: new Date().toISOString(), mine: true, _state: 'sending', _replyId: reply ? reply.id : null, reply_to: reply ? { id: reply.id, by: sender(reply), body: reply.body, role: reply.role } : null };
    setPending((ps) => [...ps, m]);
    setStaged([]);
    setMenu(false);
    setDraft('');
    setReply(null);
    near.current = true;
    deliver(m);
  };
  // voice note: start / pause / stop. A note under 0.7 s, or a cancelled one, is dropped (as the web). Paused time is not counted.
  const recSecs = () => rec.current.acc + (rec.current.since ? (Date.now() - rec.current.since) / 1000 : 0);
  // finish the piece the recorder holds and keep it under our own name (the next piece must not overwrite it)
  const recCut = async () => {
    const r = rec.current;
    if (!r.open) return;
    r.open = false;
    try {
      await recorder.stop();
    } catch {}
    const uri = recorder.uri;
    if (!uri) return;
    try {
      const keep = new File(Paths.cache, 'vn-part-' + Date.now() + '-' + r.segs.length + '.m4a');
      await new File(uri).copy(keep);
      r.segs.push(keep.uri);
    } catch {
      r.segs.push(uri);
    }
    r.lens.push(r.acc - r.lens.reduce((a, b) => a + b, 0));
  };
  // all pieces → one file (one piece: itself)
  const recJoin = async (): Promise<string> => {
    const r = rec.current;
    if (r.segs.length === 1) return r.segs[0];
    const parts = await Promise.all(r.segs.map((u) => new File(u).bytes()));
    const out = new File(Paths.cache, 'vn-note-' + Date.now() + '.m4a');
    out.create({ overwrite: true });
    await out.write(joinM4a(parts));
    return out.uri;
  };
  const SPLIT = Platform.OS !== 'web'; // the browser preview keeps the plain pause (its recorder writes webm)
  const recPause = async () => {
    const r = rec.current;
    if (!r.t0 || r.busy) return;
    r.busy = true;
    try {
      if (r.since) {
        recorder.pause();
        r.acc += (Date.now() - r.since) / 1000;
        r.since = 0;
        setRecPaused(true);
        if (SPLIT) {
          await recCut();
          await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {}); // play back on the loudspeaker
          try {
            const uri = await recJoin();
            if (rec.current.t0) setRecPrev({ uri, dur: Math.round(r.acc * 10) / 10, wave: waveHexFromDb(r.db), key: Date.now() });
          } catch {}
        }
      } else {
        setRecPrev(null); // stops the playback
        if (SPLIT && !r.open) {
          await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
          await recorder.prepareToRecordAsync();
          r.open = true;
        }
        recorder.record();
        r.since = Date.now();
        setRecPaused(false);
      }
    } catch (e: any) {
      setAttErr((e && e.message) || 'Could not continue the recording.');
    } finally {
      r.busy = false;
    }
  };
  const recStop = async (sendIt: boolean) => {
    const r = rec.current;
    if (!r.t0 || r.busy) return;
    r.busy = true;
    if (r.iv) clearInterval(r.iv);
    r.acc = recSecs();
    r.since = 0;
    const dur = Math.min(VOICE_MAX_S, r.acc);
    r.t0 = 0;
    setRecOn(false);
    setRecPaused(false);
    setRecPrev(null);
    let uri: string | null = null;
    let pieces: { uri: string; dur: number }[] = [];
    if (SPLIT) {
      await recCut();
      if (sendIt && r.segs.length) {
        try {
          uri = await recJoin();
        } catch {
          pieces = r.segs.map((u, i) => ({ uri: u, dur: r.lens[i] || 0 })); // could not join: send every piece, lose nothing
        }
      }
    } else {
      try {
        await recorder.stop();
      } catch {}
      uri = recorder.uri;
    }
    r.open = false;
    r.segs = [];
    r.lens = [];
    setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    r.busy = false;
    if (!sendIt || dur < 0.7) return;
    const wave = waveHexFromDb(r.db); // the loudness measured while recording
    if (uri) pieces = [{ uri, dur }];
    for (const pc of pieces) {
      if (pc.dur < 0.7 && pieces.length > 1) continue;
      await sendVoice(pc.uri, pc.dur, pieces.length > 1 ? null : wave);
    }
  };
  const sendVoice = async (uri: string, sec: number, wave: string | null) => {
    const f: Picked & { dur: number; wave: string | null } = { uri, name: 'voice-' + Date.now() + (Platform.OS === 'web' ? '.webm' : '.m4a'), size: 0, type: Platform.OS === 'web' ? 'audio/webm' : 'audio/mp4', dur: Math.round(sec * 10) / 10, wave };
    if (Platform.OS === 'web') {
      try {
        const b = await (await fetch(uri)).blob();
        f.file = b;
        f.size = b.size;
        f.type = (b.type || 'audio/webm').split(';')[0];
      } catch {}
    }
    const m: Msg = { id: 'tmp-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6), role: role || 'carrier', body: '', _files: [f], attachments: [{ kind: 'audio', _uri: uri, dur: f.dur, wave }], at: new Date().toISOString(), mine: true, _state: 'sending', _replyId: reply ? reply.id : null, reply_to: reply ? { id: reply.id, by: sender(reply), body: reply.body, role: reply.role } : null };
    setPending((ps) => [...ps, m]);
    setReply(null);
    near.current = true;
    deliver(m);
  };
  const recStart = async () => {
    if (rec.current.t0 || rec.current.busy || readOnly) return;
    setMenu(false);
    setAttErr('');
    try {
      const p = await requestRecordingPermissionsAsync();
      if (!p.granted) return setAttErr('Allow the microphone for LoadBoot in your phone settings to record a voice note.');
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      rec.current.t0 = Date.now();
      rec.current.acc = 0;
      rec.current.since = rec.current.t0;
      rec.current.db = [];
      rec.current.segs = [];
      rec.current.lens = [];
      rec.current.open = true;
      setRecPrev(null);
      setRecS(0);
      setRecPaused(false);
      setRecOn(true);
      rec.current.iv = setInterval(() => {
        const sec = recSecs();
        setRecS(sec);
        if (rec.current.since) {
          try {
            const lv = recorder.getStatus().metering; // dB, -160 (silence) … 0
            if (typeof lv === 'number' && isFinite(lv)) rec.current.db.push(lv);
          } catch {}
        }
        if (sec >= VOICE_MAX_S) recStop(true);
      }, 250);
    } catch (e: any) {
      setAttErr((e && e.message) || 'Could not start the microphone.');
    }
  };
  useEffect(() => () => {
    if (rec.current.iv) clearInterval(rec.current.iv);
  }, []);
  const add = async (how: 'photos' | 'camera' | 'pdf') => {
    setMenu(false);
    setAttErr('');
    try {
      const room = ATT_MAX - staged.length;
      if (room <= 0) return setAttErr('At most ' + ATT_MAX + ' files in one message.');
      const got = how === 'photos' ? await pickThreadPhotos(room) : [how === 'camera' ? await snapDoc() : await pickDoc(['pdf'])].filter(Boolean) as Picked[];
      if (got.length) setStaged((st) => [...st, ...got].slice(0, ATT_MAX));
    } catch (e: any) {
      setAttErr((e && e.message) || 'Could not add the file.');
    }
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
    // Translate: text other people wrote (not my own messages, not a voice note or a photo on its own)
    const canT = canTr && !mine && !m._state && !!m.id && !String(m.id).startsWith('tmp-') && !!String(m.body || '').trim();
    const t = canT ? tr[m.id] : undefined;
    const shown = !!t && t.st === 'ok' && !!t.show;
    const trInk = dark ? '#4aa8ff' : '#0883F7';
    const big = !!t && /^(pa|hi|ur)$/.test(t.lang || '');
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
          {m.attachments && m.attachments.length ? <Atts list={m.attachments} ink={ink} mine={mine} onView={setView} initial={(sender(m).trim()[0] || '•').toUpperCase()} color={ROLE_COLOR[m.role] || ROLE_COLOR.system} dark={dark} halo={failed ? '#fee2e2' : mine ? '#0883F7' : c.them} /> : null}
          {shown && t ? (
            <>
              <Text style={{ fontFamily: w[700], fontSize: 11, color: trInk, marginBottom: 3 }}>{'🌐 Translated' + (t.src ? ' from ' + t.src : '')}</Text>
              <Text style={{ fontFamily: w[400], fontSize: big ? 15 : 14, lineHeight: big ? 24.75 : 22.4, color: ink, writingDirection: t.lang === 'ur' ? 'rtl' : 'auto' }}>{rich(t.text || '', ink)}</Text>
              <View style={{ flexDirection: 'row', gap: 12, marginTop: 4 }}>
                <Text accessibilityRole="button" suppressHighlighting onPress={() => setTr((o) => ({ ...o, [m.id]: { ...t, show: false } }))} style={{ fontFamily: w[700], fontSize: 11.5, color: trInk }}>See original</Text>
                <Text accessibilityRole="button" suppressHighlighting onPress={() => translate(m, true)} style={{ fontFamily: w[700], fontSize: 11.5, color: trInk }}>Change language</Text>
              </View>
            </>
          ) : m.body ? (
            <Text style={{ fontFamily: w[400], fontSize: 14, lineHeight: 20.3, color: ink }}>{rich(m.body, ink)}</Text>
          ) : null}
          <Text style={{ alignSelf: 'flex-end', fontFamily: w[400], fontSize: 10.5, color: ink, opacity: 0.72, marginTop: 2 }}>{time + (cont ? '' : ' ' + TZL) + tick}</Text>
        </View>
        {(canT && !shown && t?.st !== 'same') || canReply ? (
          <View style={{ flexDirection: 'row', gap: 4, marginTop: 2, marginHorizontal: 2 }}>
            {canT && !shown && t?.st !== 'same' ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Translate this message" hitSlop={6} disabled={t?.st === 'load'} onPress={() => translate(m)} style={{ paddingVertical: 2, paddingHorizontal: 8, opacity: 0.85 }}>
                <Text style={{ fontFamily: w[700], fontSize: 11.5, color: trInk }}>{t?.st === 'load' ? '🌐 Translating…' : '🌐 Translate'}</Text>
              </Pressable>
            ) : null}
            {canReply ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Reply to this message" hitSlop={6} onPress={() => { setReply(m); input.current?.focus(); }} style={{ paddingVertical: 2, paddingHorizontal: 8, opacity: 0.85 }}>
                <Text style={{ fontFamily: w[700], fontSize: 11.5, color: c.mut }}>↩ Reply</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {t?.st === 'same' ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 3, marginHorizontal: 8 }}>
            <Text style={{ fontFamily: w[400], fontSize: 11.5, color: c.mut }}>{'Already in ' + msgLangName(t.lang || '') + '.'}</Text>
            <Text accessibilityRole="button" suppressHighlighting onPress={() => translate(m, true)} style={{ fontFamily: w[700], fontSize: 11.5, color: trInk }}>Change language</Text>
          </View>
        ) : null}
        {t?.st === 'err' ? <Text style={{ fontFamily: w[400], fontSize: 11.5, color: '#dc2626', marginTop: 3, marginHorizontal: 6 }}>{t.err}</Text> : null}
        {/* bl_disp_0647: a dispatcher's attachment is held until the conduct guard has read it (sender + staff see this) */}
        {m.guard ? (
          <Text style={{ fontFamily: w[400], fontSize: 11.5, color: m.guard === 'pending' ? c.mut : '#dc2626', marginTop: 3, marginHorizontal: 6 }}>
            {m.guard === 'pending' ? "🔎 Checking the attachment — the carrier sees it once it passes LoadBoot's conduct check." : "⛔ Not delivered — this attachment broke LoadBoot's conduct rule (no personal contact details or off-platform deals). Logged for review."}
          </Text>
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
  const canSend = (!!text.trim() || staged.length > 0) && n <= MAX && !readOnly;
  // WhatsApp-style, as the web: the mic shows until there is something to send
  const showMic = !recOn && !readOnly && !text.trim() && staged.length === 0;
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
          {staged.length || attErr ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingTop: 10, paddingHorizontal: 12, backgroundColor: c.inBg }}>
              {staged.map((f, i) => (
                <View key={f.uri + i} style={{ width: 62, height: 62, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: c.line, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
                  {/^image\//.test(f.type) ? <Image source={{ uri: f.uri }} style={{ width: 62, height: 62 }} contentFit="cover" /> : <Text style={{ fontFamily: w[800], fontSize: 11, color: c.inInk }}>PDF</Text>}
                  <Pressable accessibilityRole="button" accessibilityLabel="Remove" hitSlop={6} onPress={() => setStaged((st) => st.filter((x) => x !== f))} style={{ position: 'absolute', top: 2, right: 2, width: 20, height: 20, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center' }}>
                    <Glyph name="x" size={11} color="#fff" sw={2.6} />
                  </Pressable>
                </View>
              ))}
              {attErr ? <Text style={{ flex: 1, fontFamily: w[700], fontSize: 12, color: '#dc2626' }}>{attErr}</Text> : null}
            </View>
          ) : null}
          {menu ? (
            <View style={{ flexDirection: 'row', gap: 8, paddingTop: 10, paddingHorizontal: 12, backgroundColor: c.inBg }}>
              {([['photos', 'Photos', '#7C3AED'], ['camera', 'Camera', '#FC5305'], ['pdf', 'PDF file', '#0883F7']] as const).map(([k, label, tint]) => (
                <Pressable key={k} accessibilityRole="button" onPress={() => add(k)} style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 5, paddingVertical: 10, borderRadius: 14, borderWidth: 1, borderColor: pressed ? tint : c.line, backgroundColor: c.bg })}>
                  <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }}>
                    <Glyph name={k === 'pdf' ? 'doc' : k === 'camera' ? 'expand' : 'grid'} size={17} color="#fff" sw={2} />
                  </View>
                  <Text style={{ fontFamily: w[700], fontSize: 12, color: c.inInk }}>{label}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingVertical: 8, paddingHorizontal: 10, borderTopWidth: reply || (quick && quick.length && !text) ? 0 : 1, borderTopColor: c.line, backgroundColor: c.inBg }}>
            {recOn ? (
              // bl_ui_0648 — the web's recorder strip: bin · blinking dot + clock · moving wave · pause/resume (send = the round button)
              <View style={{ flex: 1, minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 9, paddingLeft: 2, paddingRight: 4, borderRadius: 23, backgroundColor: c.bg }}>
                <Pressable accessibilityRole="button" accessibilityLabel="Delete the recording" hitSlop={6} onPress={() => recStop(false)} style={({ pressed }) => ({ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
                  <Glyph name="trash" size={20} color="#dc2626" sw={2} />
                </Pressable>
                {recPaused && recPrev ? (
                  // paused: what was recorded so far, playable (WhatsApp); the mic on the right carries on recording
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <VoiceNote key={recPrev.key} id={'draft-' + recPrev.key} src={recPrev.uri} dur={recPrev.dur} wave={recPrev.wave} mine={false} bare initial="" color="" dark={dark} halo={c.bg} />
                  </View>
                ) : (
                  <>
                    <RecDot paused={recPaused} />
                    <Text style={{ minWidth: 38, fontFamily: w[800], fontSize: 15, color: c.inInk, fontVariant: ['tabular-nums'] }}>{mmss(recS)}</Text>
                    <RecWave paused={recPaused} />
                  </>
                )}
                <Pressable accessibilityRole="button" accessibilityLabel={recPaused ? 'Resume recording' : 'Pause recording'} hitSlop={6} onPress={recPause} style={({ pressed }) => ({ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
                  {recPaused ? <MicIcon size={19} color={c.mut} /> : <Glyph name="pause" size={18} color={c.mut} sw={2} />}
                </Pressable>
              </View>
            ) : null}
            {recOn ? null : (
            <>
            <Pressable accessibilityRole="button" accessibilityLabel="Attach a photo or a PDF" hitSlop={4} onPress={() => setMenu((v) => !v)} style={({ pressed }) => ({ width: 40, height: 46, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1, transform: [{ rotate: menu ? '45deg' : '0deg' }] })}>
              <Text style={{ fontFamily: w[400], fontSize: 30, lineHeight: 32, color: menu ? '#0883F7' : c.mut }}>+</Text>
            </Pressable>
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
            </>
            )}
            {showMic ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Record a voice note" onPress={recStart} style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 23, backgroundColor: '#16A34A', alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.92 : 1 }] })}>
                <Svg width={19} height={19} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                  <Path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z" />
                  <Path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                  <Path d="M12 19v3" />
                </Svg>
              </Pressable>
            ) : (
            <Pressable accessibilityRole="button" accessibilityLabel={recOn ? 'Send the voice note' : 'Send message'} disabled={!canSend && !recOn} onPress={recOn ? () => recStop(true) : send} style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 23, backgroundColor: canSend || recOn ? '#0883F7' : c.mut, alignItems: 'center', justifyContent: 'center', opacity: canSend || recOn ? 1 : 0.45, transform: [{ scale: pressed && (canSend || recOn) ? 0.92 : 1 }] })}>
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                <Path d="M22 2 11 13" />
                <Path d="M22 2 15 22l-4-9-9-4 20-7z" />
              </Svg>
            </Pressable>
            )}
          </View>
          {n > MAX - 500 ? (
            <View style={{ paddingHorizontal: 14, paddingBottom: 8, backgroundColor: c.inBg, alignItems: 'flex-end' }}>
              <Text style={{ fontFamily: n > MAX ? w[800] : w[400], fontSize: 11, color: n > MAX ? '#dc2626' : c.mut }}>{n > MAX ? n - MAX + ' over the 4000 limit' : MAX - n + ' left'}</Text>
            </View>
          ) : null}
        </>
      )}
      {pick ? <MsgLangSheet current={lang} cta="Translate" onClose={() => setPick(null)} onPicked={onLang} /> : null}
      {/* a photo, full screen. The holder is always mounted (iOS: never mount a Modal as a conditional child) */}
      <View collapsable={false}>
        <Modal visible={!!view} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setView(null)}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close photo" onPress={() => setView(null)} style={{ flex: 1, backgroundColor: 'rgba(3,8,18,0.95)', alignItems: 'center', justifyContent: 'center' }}>
            {view ? <Image source={{ uri: view }} style={{ width: '100%', height: '86%' }} contentFit="contain" /> : null}
            <View style={{ position: 'absolute', top: 52, right: 16, width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}>
              <Glyph name="x" size={20} color="#fff" sw={2.2} />
            </View>
          </Pressable>
        </Modal>
      </View>
    </View>
  );
}

/** the language list — pickMsgLang() in app/shared/thread-chat.js. Saves the pick, then hands it back. (Sheet keeps its own holder view.) */
export function MsgLangSheet({ current, cta = 'Save', onClose, onPicked }: { current: string | null; cta?: string; onClose: () => void; onPicked: (lang: string) => void }) {
  const { dark } = useCp();
  const [sel, setSel] = useState<string | null>(current);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const mut = dark ? '#8ea3c2' : '#64748b';
  const save = async () => {
    if (!sel || busy) return;
    setBusy(true);
    setErr('');
    try {
      await msgLangSet(sel);
      onPicked(sel);
    } catch (e: any) {
      setBusy(false);
      setErr((e && e.message) || 'Could not save. Try again.');
    }
  };
  return (
    <Sheet title="Translate messages into" onClose={onClose}>
      <Text style={{ fontFamily: w[400], fontSize: 12.5, color: mut, marginTop: -8 }}>Picked once, kept for your account. Change it any time.</Text>
      <View accessibilityRole="radiogroup" style={{ marginHorizontal: -20 }}>
        {MSG_LANGS.map(([code, own, en]) => {
          const on = code === sel;
          return (
            <Pressable key={code} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={en || own} onPress={() => setSel(code)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, paddingHorizontal: 20, backgroundColor: on ? (dark ? 'rgba(8,131,247,0.18)' : '#eff6ff') : 'transparent' }}>
              <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: on ? '#0883F7' : dark ? 'rgba(255,255,255,0.28)' : '#cbd5e1', backgroundColor: on ? '#0883F7' : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                {on ? (
                  <Svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
                    <Path d="M5 12.5l4.5 4.5L19 7.5" />
                  </Svg>
                ) : null}
              </View>
              <Text style={{ fontFamily: w[800], fontSize: 15, color: dark ? '#eaf1fb' : '#0f1f33' }}>{own}</Text>
              {en ? <Text style={{ marginLeft: 'auto', fontFamily: w[400], fontSize: 12.5, color: mut }}>{en}</Text> : null}
            </Pressable>
          );
        })}
      </View>
      {err ? <Text style={{ fontFamily: w[400], fontSize: 12.5, color: '#dc2626' }}>{err}</Text> : null}
      <Pressable accessibilityRole="button" disabled={!sel || busy} onPress={save} style={({ pressed }) => ({ height: 46, borderRadius: 12, backgroundColor: '#FC5305', alignItems: 'center', justifyContent: 'center', opacity: !sel || busy ? 0.45 : pressed ? 0.9 : 1 })}>
        <Text style={{ fontFamily: w[800], fontSize: 15, color: '#fff' }}>{cta}</Text>
      </Pressable>
    </Sheet>
  );
}

/** one message's photos (grid, tap = full view), voice notes and files (tap = open) */
function Atts({ list, ink, mine, onView, initial, color, dark, halo }: { list: Att[]; ink: string; mine: boolean; onView: (u: string) => void; initial: string; color: string; dark: boolean; halo: string }) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const need = list.filter((a) => a.path && !a._uri).map((a) => a.path as string).join('|');
  useEffect(() => {
    let on = true;
    need.split('|').filter(Boolean).forEach((p) => threadMediaUrl(p).then((u) => on && setUrls((o) => ({ ...o, [p]: u }))).catch(() => {}));
    return () => { on = false; };
  }, [need]);
  const src = (a: Att) => a._uri || (a.path ? urls[a.path] : undefined);
  const imgs = list.filter((a) => a.kind === 'image');
  const rest = list.filter((a) => a.kind !== 'image');
  const one = imgs.length === 1;
  return (
    <View style={{ marginHorizontal: -4, marginBottom: 5, gap: 5 }}>
      {imgs.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
          {imgs.map((a, i) => {
            const u = src(a);
            return (
              <Pressable key={(a.path || a._uri || '') + i} accessibilityRole="imagebutton" accessibilityLabel="Open photo" disabled={!u} onPress={() => u && onView(u)} style={{ width: one ? 220 : 112, height: one ? 180 : 112, borderRadius: 10, overflow: 'hidden', backgroundColor: 'rgba(148,163,184,0.25)' }}>
                {u ? <Image source={{ uri: u }} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={150} /> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {rest.filter((a) => a.kind === 'audio').map((a, i) => <VoiceNote key={(a.path || a._uri || '') + i} id={a.path || a._uri || 'voice'} src={src(a)} dur={a.dur} wave={a.wave} mine={mine} initial={initial} color={color} dark={dark} halo={halo} />)}
      {rest.filter((a) => a.kind !== 'audio').map((a, i) => (
        <Pressable key={(a.path || '') + i} accessibilityRole="button" onPress={() => { const u = src(a); if (u) Linking.openURL(u); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, backgroundColor: mine ? 'rgba(255,255,255,0.2)' : 'rgba(148,163,184,0.2)', minWidth: 190 }}>
          <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: mine ? 'rgba(255,255,255,0.25)' : '#0883F7', alignItems: 'center', justifyContent: 'center' }}>
            <Glyph name={a.kind === 'audio' ? 'phone' : 'doc'} size={16} color="#fff" sw={2} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontFamily: w[700], fontSize: 13, color: ink }}>{a.kind === 'audio' ? 'Voice message' : a.name || 'Document'}</Text>
            <Text style={{ fontFamily: w[400], fontSize: 11, color: ink, opacity: 0.75 }}>{a.kind === 'audio' ? mmss(a.dur) + ' · tap to play' : 'PDF · tap to open'}</Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

// ---- bl_ui_0648: the WhatsApp-style voice note — the native twin of app/shared/voice-note.js. Change both together.
//   [ ▶ ]  ▂▅▇▃▆█▅▂▃ ●▂▃▅▂   [ avatar + mic ]     (while playing: a 1× / 1.5× / 2× pill instead of the avatar)
// Tap or drag on the wave to jump; one note plays at a time; the mic is green until you have played the note once.
// The wave is the note's REAL loudness (bl_ui_0649): measured while recording and sent with the note as `wave`
// (32 hex, 0 = silence … f = loudest). A note without one (older notes) gets the web's id-seeded wave.
const VN_BARS = 32;
/** dB samples (-160…0) → 32 hex characters; the same formula as waveHexFromDb in app/shared/voice-note.js */
export function waveHexFromDb(db: number[], n = VN_BARS): string | null {
  const xs = (db || []).filter((v) => typeof v === 'number' && isFinite(v)).map((v) => Math.max(0, Math.min(1, (v + 50) / 50)));
  if (!xs.length) return null;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    if (xs.length >= n) {
      const a = Math.floor((i * xs.length) / n);
      const b = Math.max(Math.floor(((i + 1) * xs.length) / n), a + 1);
      let m = 0;
      for (let j = a; j < b; j++) m = Math.max(m, xs[j]);
      out.push(m);
    } else {
      const f = xs.length === 1 ? 0 : (i * (xs.length - 1)) / (n - 1);
      const lo = Math.floor(f);
      const hi = Math.min(xs.length - 1, lo + 1);
      out.push(xs[lo] + (xs[hi] - xs[lo]) * (f - lo));
    }
  }
  const top = Math.max(...out);
  if (top < 0.05) return null;
  return out.map((v) => Math.round((v / top) * 15).toString(16)).join('');
}
/** 32 hex characters → bar heights 0.12…1, or null */
export function waveFromHex(h?: string | null): number[] | null {
  if (typeof h !== 'string' || !/^[0-9a-f]{32}$/.test(h)) return null;
  return [...h].map((c) => 0.12 + 0.88 * (parseInt(c, 16) / 15));
}
export function waveFor(seed: string, n = VN_BARS) {
  let h = 2166136261;
  const str = String(seed || 'voice');
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const rnd = () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const raw: number[] = [];
  for (let i = 0; i < n; i++) raw.push(rnd());
  return raw.map((v, i) => {
    const a = raw[i - 1] ?? v;
    const b = raw[i + 1] ?? v;
    const edge = Math.min(1, (i + 1) / 3, (n - i) / 3);
    return Math.max(0.16, Math.min(1, (0.35 * a + 0.4 * v + 0.25 * b) * 1.25 * (0.55 + 0.45 * edge)));
  });
}
const HEARD_KEY = 'vn-heard';
const heardList = (): string[] => {
  const v = peekLocal(HEARD_KEY);
  return Array.isArray(v) ? (v as string[]) : [];
};
const VN_RATES = [1, 1.5, 2];
let vnRate = 1; // the speed carries over to the next note, like WhatsApp
let vnNow: { token: object; pause: () => void } | null = null; // the note that is playing (one at a time)

const MIC_D = 'M12 15a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v7a3 3 0 0 0 3 3z M19 11a1 1 0 0 0-2 0 5 5 0 0 1-10 0 1 1 0 0 0-2 0 7 7 0 0 0 6 6.92V21h-2a1 1 0 0 0 0 2h6a1 1 0 0 0 0-2h-2v-3.08A7 7 0 0 0 19 11z';
function MicIcon({ size, color, halo }: { size: number; color: string; halo?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {halo ? <Path d={MIC_D} fill={halo} stroke={halo} strokeWidth={3.2} strokeLinejoin="round" /> : null}
      <Path d={MIC_D} fill={color} />
    </Svg>
  );
}

// bare = the recorder's paused preview: no avatar / speed pill, the clock on the right, never marked "heard"
function VoiceNote({ id, src, dur, wave, mine, initial, color, dark, halo, bare }: { id: string; src?: string; dur?: number | null; wave?: string | null; mine: boolean; initial: string; color: string; dark: boolean; halo: string; bare?: boolean }) {
  const player = useAudioPlayer(src ? { uri: src } : null);
  const st = useAudioPlayerStatus(player);
  const [token] = useState(() => ({}));
  const [heard, setHeard] = useState(() => mine || !!bare || heardList().includes(id));
  const [rate, setRate] = useState(vnRate);
  const [drag, setDrag] = useState<number | null>(null); // 0..1 while a finger is on the wave
  const width = useRef(1);
  const [bars] = useState(() => waveFromHex(wave) || waveFor(id));
  const total = st.duration > 0 ? st.duration : dur || 0;
  const live = st.playing || st.currentTime > 0.05;
  const pct = drag != null ? drag : total > 0 ? Math.min(1, st.currentTime / total) : 0;
  const k = Math.round(pct * bars.length);
  const on = mine ? '#fff' : dark ? '#4aa8ff' : '#0883F7';
  const off = mine ? 'rgba(255,255,255,0.42)' : dark ? 'rgba(148,163,184,0.38)' : 'rgba(100,116,139,0.40)';
  const ink = mine ? '#fff' : dark ? '#b9c8de' : '#54657a';
  // the end: back to the start, the avatar comes back (WhatsApp)
  useEffect(() => {
    if (st.didJustFinish) {
      try {
        player.pause();
        player.seekTo(0).catch(() => {});
      } catch {}
      if (vnNow && vnNow.token === token) vnNow = null;
    }
  }, [st.didJustFinish, player, token]);
  const toggle = async () => {
    if (!src) return;
    if (st.playing) return player.pause();
    if (vnNow && vnNow.token !== token) vnNow.pause();
    vnNow = { token, pause: () => { try { player.pause(); } catch {} } };
    await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => {});
    if (total > 0 && st.currentTime >= total - 0.05) await player.seekTo(0);
    try { player.setPlaybackRate(vnRate); } catch {}
    setRate(vnRate);
    player.play();
    if (!mine && !heard) {
      setHeard(true);
      keepLocal(HEARD_KEY, [...heardList().filter((x) => x !== id), id].slice(-400));
    }
  };
  const speed = () => {
    vnRate = VN_RATES[(VN_RATES.indexOf(vnRate) + 1) % VN_RATES.length];
    setRate(vnRate);
    try { player.setPlaybackRate(vnRate); } catch {}
  };
  const at = (x: number) => Math.max(0, Math.min(1, x / width.current));
  const clock = drag != null ? drag * total : live ? st.currentTime : total;
  return (
    <View style={bare ? { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 } : { flexDirection: 'row', alignItems: 'center', gap: 8, width: 262, maxWidth: '100%', paddingTop: 3, paddingBottom: 1 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={st.playing ? 'Pause voice note' : 'Play voice note'} disabled={!src} onPress={toggle} hitSlop={6} style={({ pressed }) => ({ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', opacity: !src ? 0.35 : pressed ? 0.6 : 0.9 })}>
        <Svg width={30} height={30} viewBox="0 0 24 24">
          {st.playing ? <Path d="M7.2 4.5h2.4a1.2 1.2 0 0 1 1.2 1.2v12.6a1.2 1.2 0 0 1-1.2 1.2H7.2A1.2 1.2 0 0 1 6 18.3V5.7a1.2 1.2 0 0 1 1.2-1.2z M15 4.5h2.4a1.2 1.2 0 0 1 1.2 1.2v12.6a1.2 1.2 0 0 1-1.2 1.2H15a1.2 1.2 0 0 1-1.2-1.2V5.7A1.2 1.2 0 0 1 15 4.5z" fill={ink} /> : <Path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l10.6-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14z" fill={ink} />}
        </Svg>
      </Pressable>
      <View style={{ flex: 1, minWidth: 0, gap: 3, paddingTop: bare ? 0 : 14 }}>
        <View onLayout={(e) => (width.current = Math.max(1, e.nativeEvent.layout.width))} style={{ height: 28, flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          {bars.map((v, i) => (
            <View key={i} style={{ flex: 1, maxWidth: 3.5, height: Math.round(4 + v * 22), borderRadius: 3, backgroundColor: i < k ? on : off }} />
          ))}
          <View pointerEvents="none" style={{ position: 'absolute', top: 7.5, left: `${pct * 100}%`, marginLeft: -6.5, width: 13, height: 13, borderRadius: 6.5, backgroundColor: on, transform: [{ scale: drag != null ? 1.25 : 1 }], shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 2 }} />
          <View
            accessibilityLabel="Voice note position"
            style={{ position: 'absolute', left: 0, right: 0, top: -8, bottom: -8 }}
            onStartShouldSetResponder={() => !!src && total > 0}
            onMoveShouldSetResponder={() => !!src && total > 0}
            onResponderTerminationRequest={() => false}
            onResponderGrant={(e) => setDrag(at(e.nativeEvent.locationX))}
            onResponderMove={(e) => setDrag(at(e.nativeEvent.locationX))}
            onResponderRelease={(e) => {
              const f = at(e.nativeEvent.locationX);
              setDrag(null);
              if (total > 0) player.seekTo(f * total).catch(() => {});
            }}
            onResponderTerminate={() => setDrag(null)}
          />
        </View>
        {bare ? null : <Text style={{ fontFamily: w[400], fontSize: 11, lineHeight: 13, color: ink, opacity: 0.72, fontVariant: ['tabular-nums'] }}>{mmss(clock)}</Text>}
      </View>
      {bare ? (
        <Text style={{ minWidth: 36, fontFamily: w[800], fontSize: 14, color: ink, fontVariant: ['tabular-nums'] }}>{mmss(clock)}</Text>
      ) : (
      <View style={{ width: 46, height: 46, alignItems: 'center', justifyContent: 'center' }}>
        {live ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Playback speed" onPress={speed} hitSlop={6} style={({ pressed }) => ({ minWidth: 40, height: 26, paddingHorizontal: 9, borderRadius: 13, backgroundColor: mine ? 'rgba(255,255,255,0.24)' : 'rgba(100,116,139,0.28)', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
            <Text style={{ fontFamily: w[800], fontSize: 12.5, color: ink, fontVariant: ['tabular-nums'] }}>{rate === 1.5 ? '1.5×' : rate + '×'}</Text>
          </Pressable>
        ) : (
          <>
            <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: mine ? 'rgba(255,255,255,0.24)' : color, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: w[800], fontSize: 17, color: '#fff' }}>{initial}</Text>
            </View>
            <View style={{ position: 'absolute', left: -5, bottom: -1 }}>
              <MicIcon size={20} color={mine ? on : heard ? '#53bdeb' : '#25D366'} halo={halo} />
            </View>
          </>
        )}
      </View>
      )}
    </View>
  );
}

/** the recorder's blinking red dot (still while paused) */
function RecDot({ paused }: { paused: boolean }) {
  const [o] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (paused) {
      o.setValue(0.35);
      return;
    }
    const loop = Animated.loop(Animated.sequence([Animated.timing(o, { toValue: 0.25, duration: 500, easing: Easing.step0, useNativeDriver: true }), Animated.timing(o, { toValue: 1, duration: 500, easing: Easing.step0, useNativeDriver: true })]));
    loop.start();
    return () => loop.stop();
  }, [paused, o]);
  return <Animated.View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: '#EF4444', opacity: o }} />;
}

/** the recorder's moving wave (the web's .rw bars), still while paused */
function RecWave({ paused }: { paused: boolean }) {
  const [vals] = useState(() => Array.from({ length: 22 }, () => new Animated.Value(0.25)));
  useEffect(() => {
    if (paused) {
      vals.forEach((v) => v.setValue(0.25));
      return;
    }
    const loops = vals.map((v, i) =>
      Animated.sequence([
        Animated.delay(i * 60),
        Animated.loop(Animated.sequence([Animated.timing(v, { toValue: 1, duration: 450, easing: Easing.inOut(Easing.ease), useNativeDriver: true }), Animated.timing(v, { toValue: 0.25, duration: 450, easing: Easing.inOut(Easing.ease), useNativeDriver: true })])),
      ]),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [paused, vals]);
  return (
    <View style={{ flex: 1, minWidth: 0, height: 26, flexDirection: 'row', alignItems: 'center', gap: 2, overflow: 'hidden' }}>
      {vals.map((v, i) => (
        <Animated.View key={i} style={{ flex: 1, maxWidth: 3, minWidth: 2, height: 24, borderRadius: 2, backgroundColor: '#0883F7', opacity: paused ? 0.45 : 1, transform: [{ scaleY: v }] }} />
      ))}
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
