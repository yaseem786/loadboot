// The workspace's Messages tab (vMessages :1261): the 3-way thread (dispatcher · carrier · LoadBoot) with one carrier
// at a time — the app's own ThreadChat (components/thread-chat.tsx, the native copy of app/shared/thread-chat.js that
// the carrier already uses), the dispatcher's quick replies, and the full-screen view with the carrier's name on top.
import { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Grad } from '@/components/cp';
import { Select } from '@/components/cpx';
import { Glyph } from '@/components/glyph';
import { ThreadChat } from '@/components/thread-chat';
import { liveSend } from '@/lib/agent-live';
import { A, type Asg, type Feed } from '@/lib/agent-ws';
import { w } from '@/theme/cp';

import { useWx } from './kit';
import type { Target } from './ws';
import { Ic, T, WCard } from './ws-kit';

const QUICK = [
  'Where is the truck empty, and when?',
  'I have a load for you — details coming',
  'Please send the signed POD',
  'Rate con is with LoadBoot for approval',
  'Call me when you can',
];
const EMPTY = 'No messages yet. Introduce yourself — the carrier and LoadBoot both see this.';
/** a link is acted on once (openThreadId is nulled after use) */
const used = new WeakSet<Target>();
const nameOf = (a: Asg) => (a.carrier && a.carrier.name) || '';

export function WsMessages({ feed, tgt, setFocusOrg }: { feed: Feed; tgt: Target; setFocusOrg: (org: string | null) => void }) {
  const { x, dark } = useWx();
  const { height } = useWindowDimensions();
  const ins = useSafeAreaInsets();
  const as = A(feed);
  // the thread shown first: the linked one → the first with unread messages → the first (:1263)
  const [cur, setCur] = useState<string | null>(() => {
    const fresh = !used.has(tgt);
    const a = (fresh && tgt.thread && as.find((y) => y.id === tgt.thread)) || as.find((y) => Number(y.unread || 0) > 0) || as[0];
    return a ? a.id : null;
  });
  const [full, setFull] = useState(false);
  const [chatKey, setChatKey] = useState(0);
  const [seen, setSeen] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (used.has(tgt)) return;
    used.add(tgt);
    const id = tgt.thread;
    if (!id || !A(feed).some((y) => y.id === id)) return;
    const tm = setTimeout(() => setCur(id), 0);
    return () => clearTimeout(tm);
  }, [tgt, feed]);
  const a = as.find((y) => y.id === cur) || as[0];
  const org = a ? a.carrier_org_id : null;
  const aId = a ? a.id : '';
  useEffect(() => {
    setFocusOrg(org);
  }, [org, setFocusOrg]);
  // the open thread counts as read once it has loaded (onLoaded: cur.unread = 0)
  const loaded = useCallback(() => setSeen((s) => (s[aId] ? s : { ...s, [aId]: true })), [aId]);
  if (!a)
    return (
      <WCard title="Messages">
        <T tone={x.ink3}>No carrier assigned yet.</T>
      </WCard>
    );
  const nm = nameOf(a) || 'Carrier';
  const ini = nm
    .split(/\s+/)
    .slice(0, 2)
    .map((s: string) => s.charAt(0))
    .join('')
    .toUpperCase();
  const unread = (y: Asg) => (seen[y.id] ? 0 : Number(y.unread || 0));
  const opts: [string, string][] = as.map((y) => [y.id, (nameOf(y) || 'Carrier') + (unread(y) ? ' (' + unread(y) + ')' : '')]);
  const closeFull = () => {
    setFull(false);
    setChatKey((k) => k + 1);
  };
  return (
    <>
      <WCard icon="chat" title={'Thread with ' + (nameOf(a) || 'carrier') + ' + LoadBoot'}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {as.length > 1 ? (
            <View style={{ flex: 1 }}>
              <Select title="Carrier thread" value={a.id} options={opts} onChange={setCur} />
            </View>
          ) : (
            <View style={{ flex: 1 }} />
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open the thread full screen"
            hitSlop={6}
            onPress={() => setFull(true)}
            style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', borderRadius: 999, overflow: 'hidden', transform: [{ scale: pressed ? 0.96 : 1 }] })}
          >
            <Grad colors={['#0883F7', '#1257C9']} angle={135} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 14 }}>
              <Glyph name="expand" size={14} color="#fff" sw={2.2} />
              <Text style={{ fontFamily: w[800], fontSize: 12.2, color: '#fff' }}>Full screen</Text>
            </View>
          </Pressable>
        </View>
        <ThreadChat
          key={a.id + ':' + chatKey}
          assignmentId={a.id}
          onSent={() => liveSend('message', { assignment: a.id })}
          height={Math.round(height * 0.52)}
          placeholder="Message the carrier…"
          quick={QUICK}
          emptyText={EMPTY}
          onLoaded={loaded}
        />
      </WCard>
      {/* iOS: a Modal lives in a holder that is always mounted (never a conditional child of a card) */}
      <View collapsable={false} style={{ position: 'absolute', width: 0, height: 0 }}>
        <Modal visible={full} animationType="slide" presentationStyle="fullScreen" statusBarTranslucent onRequestClose={closeFull}>
          <View style={{ flex: 1, backgroundColor: dark ? '#0b1728' : '#eef2f7' }}>
            <View style={{ paddingTop: ins.top + 10, paddingBottom: 10, paddingHorizontal: 12, overflow: 'hidden' }}>
              <Grad colors={['#07162F', '#0B2A62', '#1257C9']} angle={150} stops={[0, 0.58, 1]} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close full screen"
                  hitSlop={6}
                  onPress={closeFull}
                  style={({ pressed }) => ({
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: 1,
                    borderColor: 'rgba(255,255,255,0.16)',
                    backgroundColor: pressed ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.1)',
                  })}
                >
                  <Ic name="x" size={18} color="#fff" />
                </Pressable>
                <View style={{ width: 40, height: 40, borderRadius: 20, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
                  <Grad colors={['#0883F7', '#FC5305']} angle={135} />
                  <Text style={{ fontFamily: w[800], fontSize: 14, color: '#fff' }}>{ini}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={{ fontFamily: w[800], fontSize: 15.5, color: '#fff' }}>
                    {nm}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#34D399' }} />
                    <Text numberOfLines={1} style={{ fontFamily: w[400], fontSize: 11.5, color: '#C4D4EE' }}>
                      You · the carrier · LoadBoot
                    </Text>
                  </View>
                </View>
              </View>
            </View>
            {/* the box you type in rides above the keyboard */}
            <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
              {full ? (
                <ThreadChat
                  fill
                  assignmentId={a.id}
                  placeholder="Message the carrier…"
                  quick={QUICK}
                  emptyText={EMPTY}
                  onLoaded={loaded}
                  onSent={() => liveSend('message', { assignment: a.id })}
                />
              ) : null}
              <View style={{ height: ins.bottom, backgroundColor: dark ? '#0f1f35' : '#ffffff' }} />
            </KeyboardAvoidingView>
          </View>
        </Modal>
      </View>
    </>
  );
}
