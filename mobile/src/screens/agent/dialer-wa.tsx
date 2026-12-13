// The WhatsApp channel of the phone's Texts tab — the native copy of app/shared/dialer-wa.js (bl_wa_0367 and its
// follow-ups): the inbox (yours + waiting), one thread with day separators, ticks, photos / voice notes / files, quoted
// replies, the 24-hour window countdown, the composer while the window is open and the approved-template picker after.
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder } from 'expo-audio';
import { File } from 'expo-file-system';
import { Image } from 'expo-image';
import * as Sharing from 'expo-sharing';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Modal, Platform, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { CpBtn } from '@/components/cp';
import { Sheet } from '@/components/cpx';
import { ago, copyText, dial, digits, mmss, patch, pretty, toast, type DState } from '@/lib/agent-dialer';
import {
  clock,
  dayLabel,
  fill,
  fmtLeft,
  labelled,
  quoteText,
  waClaim,
  waClose,
  waLoad,
  waMediaUri,
  waOpenThread,
  waSend,
  waSendFile,
  waStartWith,
  whoOf,
} from '@/lib/agent-dialer-wa';
import { pickDoc, type Picked } from '@/lib/documents';
import { w } from '@/theme/cp';

import { Badge, BLUE, DIc, DNote, DRow, Empty, IconBtn, NoteT, RowText, SecLabel, SkelRows, Tile } from './dialer-kit';
import { Composer } from './dialer-texts';
import { useWx } from './kit';

const WA_GREEN = '#25D366';

export function DialerWa({ s }: { s: DState }) {
  const wa = s.wa || { enabled: false, threads: [], unassigned: [], templates: [] };
  useEffect(() => {
    if (s.wa == null) waLoad(false);
  }, [s.wa]);
  if (s.wa == null) return <SkelRows />;
  const off = !wa.enabled ? (
    <DNote style={{ marginBottom: 10 }}>
      <NoteT>
        {wa.reason === 'no_number'
          ? 'WhatsApp is not connected to a number yet.'
          : 'WhatsApp is not switched on yet. Messages people send to LoadBoot’s WhatsApp number still arrive here.'}
      </NoteT>
    </DNote>
  ) : null;
  if (s.waId)
    return (
      <View>
        {off}
        <WaThread s={s} wa={wa} />
      </View>
    );
  const pool: any[] = wa.unassigned || [];
  const mine: any[] = wa.threads || [];
  return (
    <View>
      {off}
      <FromLine wa={wa} />
      <WaStart />
      {pool.length ? (
        <View>
          <SecLabel>{'Your carriers · waiting · ' + pool.length}</SecLabel>
          {pool.map((t) => (
            <ThreadRow key={'p' + t.id} t={t} />
          ))}
        </View>
      ) : null}
      {mine.length ? (
        <View>
          {pool.length ? <SecLabel>Yours</SecLabel> : null}
          {mine.map((t) => (
            <ThreadRow key={t.id} t={t} />
          ))}
        </View>
      ) : null}
      {!pool.length && !mine.length ? (
        <Empty>No WhatsApp conversations yet. Your carriers and their drivers reach you here; brokers and unknown numbers go to Command Center.</Empty>
      ) : null}
    </View>
  );
}
function FromLine({ wa }: { wa: any }) {
  const { p, x } = useWx();
  if (!wa || !wa.number) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
      <DIc n="msg" size={13} color={x.ink3} />
      <Text style={{ fontFamily: w[400], fontSize: 11.4, color: x.ink3 }}>
        Sending from LoadBoot WhatsApp <Text style={{ fontFamily: w[800], color: p.ink }}>{pretty(wa.number)}</Text>
      </Text>
    </View>
  );
}
function WaStart() {
  const [v, setV] = useState('');
  return (
    <Composer
      tel
      value={v}
      onChange={setV}
      placeholder="Message one of your carriers or drivers…"
      label="Carrier or driver number"
      sendLabel="Open conversation"
      icon="msg"
      onSend={() => {
        if (digits(v).length >= 10) waStartWith(v);
        else toast('Enter the number with its country code.');
      }}
    />
  );
}
function ThreadRow({ t }: { t: any }) {
  const { x } = useWx();
  return (
    <DRow onPress={() => waOpenThread(t.id)} label={'Open WhatsApp with ' + (t.contact_name || pretty(t.number))}>
      <Tile n="msg" tone={t.last_direction === 'inbound' ? 'in' : undefined} />
      <RowText title={t.contact_name || pretty(t.number)} sub={(t.last_direction === 'outbound' ? 'You: ' : '') + (t.last_body || 'No messages yet')} />
      <Text style={{ fontFamily: w[400], fontSize: 11, color: x.ink3, maxWidth: 110, textAlign: 'right' }}>
        {[t.window_open ? '24 h open' : 'Template only', ' · ', ago(t.last_at)].join('')}
      </Text>
      <Badge n={Number(t.unread || 0)} />
    </DRow>
  );
}

// ---------------------------------------------------------------- one conversation
function WaThread({ s, wa }: { s: DState; wa: any }) {
  const { p, x } = useWx();
  const { height } = useWindowDimensions();
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const ys = useRef<Record<string, number>>({});
  const lastN = useRef(-1);
  const [menu, setMenu] = useState<any>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [lb, setLb] = useState<string | null>(null);
  const t = s.waThread;
  const th = (t && t.thread) || null;
  const left = th && th.window_ends ? fmtLeft(th.window_ends) : null;
  const ms: any[] = (t && t.messages) || [];
  const jump = (q: any) => {
    if (q.hidden) {
      toast('Message hidden');
      return;
    }
    const y = !q.missing ? ys.current[q.id] : undefined;
    if (y == null) {
      toast('Original message not available');
      return;
    }
    list.current?.scrollTo({ y: Math.max(0, y - 60), animated: true });
    setFlash(q.id);
    setTimeout(() => setFlash(null), 1800);
  };
  let day = '';
  const kids: React.ReactNode[] = [];
  ms.forEach((m) => {
    const d = dayLabel(m.at);
    if (d !== day) {
      day = d;
      kids.push(
        <View key={'d' + d} style={{ alignSelf: 'center', backgroundColor: x.panel, borderRadius: 999, paddingVertical: 3, paddingHorizontal: 10, marginTop: 8, marginBottom: 2 }}>
          <Text style={{ fontFamily: w[700], fontSize: 10.5, color: x.ink2 }}>{d}</Text>
        </View>,
      );
    }
    const mine = m.direction === 'outbound';
    const failed = m.status === 'failed';
    kids.push(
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
          maxWidth: '86%',
          paddingVertical: 8,
          paddingHorizontal: 10,
          borderRadius: 14,
          borderBottomRightRadius: mine ? 4 : 14,
          borderBottomLeftRadius: mine ? 14 : 4,
          backgroundColor: failed ? 'rgba(239,68,68,0.22)' : mine ? BLUE : x.panel,
          borderWidth: flash === m.id ? 2 : 0,
          borderColor: '#53BDEB',
          gap: 5,
        }}
      >
        {m.quote ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => jump(m.quote)}
            style={{ borderLeftWidth: 3, borderLeftColor: WA_GREEN, backgroundColor: 'rgba(127,145,170,0.14)', borderRadius: 6, paddingVertical: 5, paddingHorizontal: 8 }}
          >
            {m.quote.hidden || m.quote.missing ? null : <Text style={{ fontFamily: w[800], fontSize: 11, color: mine ? '#FFFFFF' : WA_GREEN }}>{whoOf(m.quote)}</Text>}
            <Text
              numberOfLines={1}
              style={{ fontFamily: w[400], fontStyle: m.quote.hidden || m.quote.missing ? 'italic' : 'normal', fontSize: 12.4, color: mine ? '#E6F0FF' : x.ink2 }}
            >
              {quoteText(m.quote)}
            </Text>
          </Pressable>
        ) : null}
        {m.has_media ? <Media m={m} mine={mine} onImage={setLb} /> : null}
        {m.body ? (
          <Text selectable style={{ fontFamily: w[400], fontSize: 13.4, lineHeight: 19, color: failed ? x.danger : mine ? '#FFFFFF' : p.ink }}>
            {m.body}
          </Text>
        ) : null}
        <Text style={{ fontFamily: w[400], fontSize: 10, color: mine ? 'rgba(255,255,255,0.78)' : x.ink3 }}>
          {(m.kind === 'template' ? 'Template · ' : '') + clock(m.at) + (failed ? ' · Not sent' + (m.error ? ' — ' + m.error : '') : '')}
          {mine && !failed ? (
            <Text style={{ color: m.status === 'read' ? '#7FD0FF' : undefined }}>
              {m.status === 'queued' ? '  ··' : m.status === 'delivered' || m.status === 'read' ? '  ✓✓' : '  ✓'}
            </Text>
          ) : null}
        </Text>
      </Pressable>,
    );
  });
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
        <IconBtn
          n="back"
          label="Back to conversations"
          onPress={() => {
            waClose();
            patch({});
          }}
        />
        <RowText
          title={(th && (th.contact_name || pretty(th.number))) || 'Conversation'}
          sub={th ? (th.window_open ? 'WhatsApp · replies open ' + (left || 'briefly') : 'WhatsApp · window closed') : 'WhatsApp'}
        />
        {th ? (
          <IconBtn n="phone" label={'Call ' + pretty(th.number)} color={x.ok} onPress={() => dial(th.number, { source: 'whatsapp', contact_name: th.contact_name || '' })} />
        ) : null}
      </View>
      <FromLine wa={wa} />
      {th && !th.owner_user_id ? (
        <DNote style={{ marginBottom: 8, flexDirection: 'row', alignItems: 'center' }}>
          <NoteT style={{ flex: 1 }}>Nobody has taken this carrier’s conversation yet.</NoteT>
          <CpBtn title="Take it" ghost size="sm" onPress={() => waClaim(th.id)} />
        </DNote>
      ) : null}
      <ScrollView
        ref={list}
        nestedScrollEnabled
        style={{ height: Math.max(200, Math.min(420, height * 0.42)) }}
        contentContainerStyle={{ gap: 6, paddingVertical: 4 }}
        onContentSizeChange={() => {
          if (ms.length !== lastN.current) {
            lastN.current = ms.length;
            list.current?.scrollToEnd({ animated: false });
          }
        }}
      >
        {!ms.length ? <Empty>{t ? 'No messages yet.' : 'Loading...'}</Empty> : kids}
      </ScrollView>
      {th && wa.enabled ? (
        <WaComposer s={s} wa={wa} t={t} />
      ) : th ? (
        <DNote style={{ marginTop: 8 }}>
          <NoteT>Sending is switched off.</NoteT>
        </DNote>
      ) : null}
      {menu ? (
        <Sheet title="Message" onClose={() => setMenu(null)}>
          <CpBtn
            title="↩ Reply"
            ghost
            onPress={() => {
              setMenu(null);
              patch({ waReply: menu });
            }}
          />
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
      {lb ? (
        <Modal visible transparent animationType="fade" onRequestClose={() => setLb(null)}>
          <Pressable
            accessibilityLabel="Close"
            onPress={() => setLb(null)}
            style={{ flex: 1, backgroundColor: 'rgba(3,8,20,0.93)', alignItems: 'center', justifyContent: 'center' }}
          >
            <Image source={{ uri: lb }} contentFit="contain" style={{ width: '94%', height: '86%' }} accessibilityLabel="Photo" />
            <View style={{ position: 'absolute', top: 40, right: 14 }}>
              <IconBtn n="x" label="Close" color="#FFFFFF" onPress={() => setLb(null)} />
            </View>
          </Pressable>
        </Modal>
      ) : null}
    </View>
  );
}

/** the attachment itself (mediaEl :148): a photo to open, a voice note to play, a file to open */
function Media({ m, mine, onImage }: { m: any; mine: boolean; onImage: (u: string) => void }) {
  const { x } = useWx();
  const [uri, setUri] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const kind = m.media_kind || '';
  const mime = m.mime || '';
  const isImg = kind === 'image' || kind === 'sticker' || mime.startsWith('image/');
  const isAudio = kind === 'audio' || kind === 'voice' || mime.startsWith('audio/');
  const isVideo = kind === 'video' || mime.startsWith('video/');
  useEffect(() => {
    if (kind === 'reaction' || !(isImg || isAudio)) return;
    let on = true;
    waMediaUri(m.id, m.file_name, mime)
      .then((u) => on && setUri(u))
      .catch((e) => on && setErr((e && e.message) || 'Photo unavailable'));
    return () => {
      on = false;
    };
  }, [m.id, m.file_name, mime, kind, isImg, isAudio]);
  const ink = mine ? '#FFFFFF' : x.ink2;
  // bl_wa_0507 — a reaction is not a file
  if (kind === 'reaction')
    return (
      <Text style={{ fontFamily: w[400], fontSize: 13, color: ink }}>
        {m.reaction_emoji ? m.reaction_emoji + '  Reacted to: ' : 'Removed a reaction'}
        {m.reaction_to ? <Text style={{ fontStyle: 'italic' }}>{'“' + m.reaction_to + '”'}</Text> : null}
      </Text>
    );
  if (isImg) {
    if (err)
      return (
        <View style={{ width: 200, height: 110, borderRadius: 12, backgroundColor: x.panel, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: w[400], fontSize: 11.5, color: x.ink3 }}>{err}</Text>
        </View>
      );
    return (
      <Pressable accessibilityRole="imagebutton" accessibilityLabel="Photo" onPress={() => uri && onImage(uri)}>
        {uri ? (
          <Image source={{ uri }} contentFit="cover" style={{ width: 220, height: 200, borderRadius: 12 }} />
        ) : (
          <View style={{ width: 200, height: 150, borderRadius: 12, backgroundColor: x.panel }} />
        )}
      </Pressable>
    );
  }
  if (isAudio) return <Voice uri={uri} mine={mine} err={err} />;
  const name = m.file_name || (kind === 'document' ? 'Document' : isVideo ? 'Video' : 'Attachment');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={'Open ' + name}
      onPress={async () => {
        try {
          const u = await waMediaUri(m.id, m.file_name, mime);
          if (Platform.OS === 'web') window.open(u, '_blank');
          else await Sharing.shareAsync(u, { mimeType: mime || undefined, dialogTitle: name });
        } catch (e: any) {
          toast((e && e.message) || (isVideo ? 'Video unavailable' : 'Could not open that file.'));
        }
      }}
      style={{ flexDirection: 'row', gap: 9, alignItems: 'center', minWidth: 170, minHeight: 44, padding: 9, borderRadius: 10, backgroundColor: 'rgba(127,145,170,0.18)' }}
    >
      <DIc n={isVideo ? 'play' : 'doc'} size={16} color={ink} />
      <View style={{ flexShrink: 1 }}>
        <Text numberOfLines={1} style={{ fontFamily: w[700], fontSize: 12.5, color: ink }}>
          {name}
        </Text>
        <Text style={{ fontFamily: w[400], fontSize: 10.5, color: ink, opacity: 0.75 }}>{(mime || 'file').split(';')[0]}</Text>
      </View>
    </Pressable>
  );
}
function Voice({ uri, mine, err }: { uri: string | null; mine: boolean; err: string }) {
  const player = useAudioPlayer(uri ? { uri } : null);
  const st = useAudioPlayerStatus(player);
  const ink = mine ? '#FFFFFF' : WA_GREEN;
  if (err) return <Text style={{ fontFamily: w[400], fontSize: 12, color: ink }}>{err}</Text>;
  const dur = st.duration || 0;
  const pos = st.currentTime || 0;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 190 }}>
      <IconBtn
        n={st.playing ? 'pause' : 'play'}
        label={st.playing ? 'Pause voice note' : 'Play voice note'}
        color={ink}
        disabled={!uri}
        onPress={() => {
          if (st.playing) player.pause();
          else {
            if (dur && pos >= dur - 0.2) player.seekTo(0);
            setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
            player.play();
          }
        }}
      />
      <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: mine ? 'rgba(255,255,255,0.35)' : 'rgba(159,179,214,0.38)' }}>
        <View style={{ width: (dur ? Math.min(100, (pos / dur) * 100) : 0) + '%', height: 4, borderRadius: 2, backgroundColor: ink }} />
      </View>
      <Text style={{ fontFamily: w[700], fontSize: 11, color: ink }}>{mmss(st.playing || pos ? pos : dur)}</Text>
    </View>
  );
}

// ---------------------------------------------------------------- composer / recorder / template picker (composer :599-685)
function WaComposer({ s, wa, t }: { s: DState; wa: any; t: any }) {
  const { p, x } = useWx();
  const tpls: any[] = wa.templates || [];
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64000 });
  const [rec, setRec] = useState<{ on: boolean; paused: boolean; secs: number } | null>(null);
  const iv = useRef<ReturnType<typeof setInterval> | null>(null);
  const cancelled = useRef(false);
  const box = useRef<ComponentRef<typeof TextInput>>(null);
  useEffect(
    () => () => {
      if (iv.current) clearInterval(iv.current);
    },
    [],
  );
  const th = t.thread;
  const reply = s.waReply ? (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginTop: 6,
        paddingLeft: 8,
        borderLeftWidth: 3,
        borderLeftColor: WA_GREEN,
        borderRadius: 6,
        backgroundColor: x.panel,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: w[800], fontSize: 11, color: WA_GREEN }}>{'Replying to ' + whoOf(s.waReply)}</Text>
        <Text numberOfLines={1} style={{ fontFamily: w[400], fontSize: 12.4, color: x.ink2 }}>
          {quoteText({ body: s.waReply.body, media_kind: s.waReply.media_kind, kind: s.waReply.kind })}
        </Text>
      </View>
      <IconBtn n="x" label="Cancel reply" onPress={() => patch({ waReply: null })} />
    </View>
  ) : null;

  if (th.window_open) {
    // bl_wa_0385 — the recorder strip replaces the composer while a voice note is being made
    const stopRec = async (send: boolean) => {
      if (iv.current) clearInterval(iv.current);
      iv.current = null;
      cancelled.current = !send;
      try {
        await recorder.stop();
      } catch {}
      setRec(null);
      const u = recorder.uri;
      if (!send || !u) return;
      let size = 0;
      try {
        size = Platform.OS === 'web' ? (await (await fetch(u)).blob()).size : new File(u).size || 0;
      } catch {}
      if (size < 1200) {
        toast('That recording was too short.');
        return;
      }
      // bl_wa_0384 — WhatsApp voice messages must be Ogg/Opus; the phone records AAC, so it goes as an audio file and says so
      toast('This phone cannot record a WhatsApp voice note, so it went as an audio file.');
      const f: Picked = { uri: u, name: 'voice-note.m4a', size, type: 'audio/mp4' };
      if (Platform.OS === 'web') {
        try {
          const b = await (await fetch(u)).blob();
          f.file = b;
          f.type = (b.type || 'audio/webm').split(';')[0];
          f.name = 'voice-note.' + (f.type.includes('ogg') ? 'ogg' : f.type.includes('mp4') ? 'm4a' : 'webm');
        } catch {}
      }
      await waSendFile(th.id, f, false);
    };
    const startRec = async () => {
      try {
        const pm = await requestRecordingPermissionsAsync();
        if (!pm.granted) {
          toast('Microphone permission is needed to record.');
          return;
        }
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        recorder.record();
        setRec({ on: true, paused: false, secs: 0 });
        iv.current = setInterval(() => setRec((r) => (r && !r.paused ? { ...r, secs: r.secs + 1 } : r)), 1000);
      } catch {
        toast('Microphone permission is needed to record.');
      }
    };
    if (rec)
      return (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            marginTop: 8,
            paddingVertical: 4,
            paddingHorizontal: 6,
            borderRadius: 26,
            borderWidth: 1,
            borderColor: p.line,
            backgroundColor: x.panel,
          }}
        >
          <IconBtn n="trash" label="Delete recording" onPress={() => stopRec(false)} />
          <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: '#EF4444', opacity: rec.paused ? 0.35 : 1 }} />
          <Text style={{ fontFamily: w[700], fontSize: 13, color: p.ink, minWidth: 36 }}>{mmss(rec.secs)}</Text>
          <View style={{ flex: 1 }} />
          <IconBtn
            n={rec.paused ? 'mic' : 'pause'}
            label={rec.paused ? 'Resume recording' : 'Pause recording'}
            onPress={() => {
              if (rec.paused) recorder.record();
              else recorder.pause();
              setRec({ ...rec, paused: !rec.paused });
            }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send voice note"
            onPress={() => stopRec(true)}
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: BLUE, alignItems: 'center', justifyContent: 'center' }}
          >
            <DIc n="send" size={17} color="#FFFFFF" />
          </Pressable>
        </View>
      );
    const pend = s.waPend;
    const goSend = () => {
      if (s.waBusy) return;
      if (pend) waSendFile(th.id, pend, false);
      else if ((s.waDraft || '').trim()) waSend({ thread_id: th.id, body: s.waDraft });
    };
    const pick = async () => {
      try {
        const f = await pickDoc([]);
        if (!f) return;
        if (f.size > 16 * 1024 * 1024) {
          toast('That file is larger than 16 MB.');
          return;
        }
        patch({ waPend: f });
        setTimeout(() => box.current?.focus(), 50);
      } catch (e: any) {
        toast((e && e.message) || 'Could not open the file.');
      }
    };
    const isImg = pend && /^image\//.test(pend.type || '');
    return (
      <View>
        {pend ? (
          <View
            style={{
              flexDirection: 'row',
              gap: 10,
              alignItems: 'center',
              marginTop: 8,
              padding: 8,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: p.line,
              backgroundColor: x.panel,
            }}
          >
            {isImg ? (
              <Image source={{ uri: pend.uri }} style={{ width: 52, height: 52, borderRadius: 8 }} contentFit="cover" />
            ) : (
              <View style={{ width: 52, height: 52, borderRadius: 8, backgroundColor: 'rgba(127,145,170,0.18)', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: w[800], fontSize: 11, color: p.ink }}>{(pend.name.split('.').pop() || 'file').slice(0, 4).toUpperCase()}</Text>
              </View>
            )}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ fontFamily: w[700], fontSize: 13, color: p.ink }}>
                {pend.name}
              </Text>
              <Text style={{ fontFamily: w[400], fontSize: 11, color: x.ink3 }}>
                {(pend.size >= 1048576 ? (pend.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(pend.size / 1024)) + ' KB') + ' · add a caption, then Send'}
              </Text>
            </View>
            <IconBtn n="x" label="Remove attachment" disabled={s.waBusy} onPress={() => patch({ waPend: null })} />
          </View>
        ) : null}
        {reply}
        <Composer
          inputRef={box}
          value={s.waDraft}
          onChange={(v) => patch({ waDraft: v })}
          max={3000}
          placeholder={pend ? 'Add a caption… (optional)' : 'Write a WhatsApp message…'}
          label={pend ? 'Caption' : 'Message'}
          sendLabel={pend ? 'Send attachment' : 'Send WhatsApp message'}
          disabled={s.waBusy || (!pend && !(s.waDraft || '').trim())}
          onSend={goSend}
          left={
            <View style={{ flexDirection: 'row' }}>
              <IconBtn n="clip" label={pend ? 'Replace the attachment' : 'Attach a file'} onPress={pick} />
              {pend ? null : <IconBtn n="mic" label="Record a voice note" onPress={startRec} />}
            </View>
          }
        />
      </View>
    );
  }
  // window closed → template only
  if (!tpls.length)
    return (
      <DNote style={{ marginTop: 8 }}>
        <NoteT>
          {wa.templates_pending
            ? 'The 24-hour window is closed and LoadBoot’s templates are still in review at Meta, so nothing can be sent until they are approved or this person messages first. Call them, or send an SMS.'
            : 'The 24-hour window is closed and there is no approved template yet. Call them, or send an SMS.'}
        </NoteT>
      </DNote>
    );
  const chosen = tpls.find((y) => y.name === s.waTpl) || null;
  return (
    <View style={{ gap: 6, marginTop: 6 }}>
      {reply}
      <DNote>
        <NoteT>The 24-hour window is closed — only an approved template can go out.</NoteT>
      </DNote>
      {tpls.map((y) => {
        const on = s.waTpl === y.name;
        return (
          <Pressable
            key={y.name}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => patch({ waTpl: y.name, waVars: new Array(Number(y.variables) || 0).fill('') })}
            style={{ borderWidth: 1, borderColor: on ? BLUE : p.line, backgroundColor: on ? 'rgba(8,131,247,0.14)' : x.panel, borderRadius: 12, padding: 10 }}
          >
            <Text style={{ fontFamily: w[800], fontSize: 12.4, color: p.ink, textTransform: 'capitalize', marginBottom: 2 }}>{y.name.replace(/_/g, ' ')}</Text>
            <Text style={{ fontFamily: w[400], fontSize: 11.8, lineHeight: 17, color: on ? p.ink : x.ink2 }}>{labelled(y)}</Text>
          </Pressable>
        );
      })}
      {chosen ? (
        <View style={{ gap: 6, marginTop: 4 }}>
          {(chosen.var_labels || []).map((lab: string, i: number) => (
            <TextInput
              key={i}
              value={s.waVars[i] || ''}
              onChangeText={(v) => {
                const vs = s.waVars.slice();
                vs[i] = v;
                patch({ waVars: vs });
              }}
              placeholder={lab}
              placeholderTextColor={p.placeholder}
              accessibilityLabel={lab}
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
          ))}
          <View style={{ alignSelf: 'flex-end', maxWidth: '86%', backgroundColor: BLUE, borderRadius: 14, borderBottomRightRadius: 4, paddingVertical: 8, paddingHorizontal: 11 }}>
            <Text style={{ fontFamily: w[400], fontSize: 13.2, lineHeight: 19, color: '#FFFFFF' }}>{fill(chosen.body, s.waVars)}</Text>
          </View>
          <CpBtn title="Send template" disabled={s.waBusy} onPress={() => waSend({ thread_id: th.id, template: { name: chosen.name, vars: s.waVars } })} />
        </View>
      ) : null}
    </View>
  );
}
