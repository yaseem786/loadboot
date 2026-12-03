// The live chat — a native copy of the widget in app/shared/ui/liveChatCore.js as the carrier portal
// shows it at phone width: the launcher docked in the top bar (#lbc-fab.lbc-docked, :36–40), its
// unread badge, the teaser bubble, and the panel, which on phones is a full-screen sheet
// (@media (max-width:520px), :127). The widget has no dark styles on the web, so it looks the same
// in both themes here too. The engine (server calls, polling, wording of every message) is
// lib/live-chat.ts; sizes and colours are the CSS at liveChatCore.js :28–129.
// The web names Inter but the portal only loads Manrope, so its text falls to the system font —
// this file uses the system font with real weights, and Manrope only where the CSS asks for it.
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { memo, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { Grad } from '@/components/cp';
import { useAuth } from '@/lib/auth';
import {
  lcCardBusy, lcChip, lcContactDismiss, lcEmailTranscript, lcEndChat, lcHistLabel, lcHistTitle, lcIdentify, lcNewChat, lcOpenConversation, lcRate, lcRatingSkip,
  lcRequestCall, lcSetDraft, lcShowHistory, lcTalkToPerson, lcTeaserTap, mountLiveChat, sendText, toggleLiveChat, useLiveChat, type LcHistRow, type LcItem, type Seg,
} from '@/lib/live-chat';
import { w } from '@/theme/cp';

type Weight = '400' | '500' | '600' | '700' | '800';
const f = (weight: Weight, size: number, color: string, more?: TextStyle): TextStyle => ({ fontWeight: weight, fontSize: size, color, ...more });
const openUrl = (url: string) => {
  Linking.openURL(url).catch(() => {});
};

/** the speech-bubble icon of the launcher (:754) */
function ChatIcon({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 3C7 3 3 6.6 3 11c0 2.1.9 4 2.4 5.4-.2 1-.7 2.3-1.9 3.2 1.9.3 3.6-.3 4.8-1 1.1.4 2.4.6 3.7.6 5 0 9-3.6 9-8.2S17 3 12 3Z" fill={color} />
      <Circle cx={8.5} cy={11} r={1.2} fill="#10223B" />
      <Circle cx={12} cy={11} r={1.2} fill="#10223B" />
      <Circle cx={15.5} cy={11} r={1.2} fill="#10223B" />
    </Svg>
  );
}

/** #lbc-badge — the orange unread count on the launcher ("9+" above nine); nothing when there is none */
export function LiveChatBadge({ docked = true }: { docked?: boolean }) {
  const { unread } = useLiveChat();
  if (unread <= 0) return null;
  return (
    <View style={[s.badge, docked ? s.badgeDocked : null]}>
      <Text style={f('800', docked ? 10 : 11, '#fff', { lineHeight: docked ? 18 : 20 })}>{unread > 9 ? '9+' : String(unread)}</Text>
    </View>
  );
}

/**
 * The launcher as the portals show it: docked in the top bar's right-hand group, after the avatar
 * (chatWidget.js dockChatInHeader('.cp-top-right') appends it). Also starts the chat engine for the
 * signed-in person and owns the full-screen panel, so placing this one component is enough.
 */
export function LiveChatLauncher({ style, color = '#8ec5ff' }: { style?: StyleProp<ViewStyle>; /** icon colour — the web's pale blue is only readable on the dark bar */ color?: string }) {
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const st = useLiveChat();
  useEffect(() => {
    mountLiveChat(uid);
  }, [uid]);
  if (!st.ready || st.fatal) return null;
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Live chat — LoadBoot support" onPress={() => toggleLiveChat()} style={({ pressed }) => [s.dock, pressed && { backgroundColor: 'rgba(8,131,247,0.22)' }, style]}>
        {({ pressed }) => (
          <>
            <ChatIcon size={20} color={pressed ? '#fff' : color} />
            <LiveChatBadge />
          </>
        )}
      </Pressable>
      <LiveChatPanel />
    </>
  );
}

/** Starts the chat engine and holds the panel, with no button of its own — the chat opens from the "?" help menu. */
export function LiveChatHost() {
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const st = useLiveChat();
  useEffect(() => {
    mountLiveChat(uid);
  }, [uid]);
  if (!st.ready || st.fatal) return null;
  return <LiveChatPanel />;
}

/**
 * #lbc-teaser (:639) — the small bubble that appears once per run of the app, 5 s after the engine
 * starts, and leaves after 25 s. Place it once at the root of the shell (it positions itself bottom
 * right). `tabBarHeight` is the bottom bar's full height, so the bubble sits above it like on the web.
 */
export function LiveChatTeaser({ tabBarHeight = 0 }: { tabBarHeight?: number }) {
  const { teaser, open } = useLiveChat();
  if (!teaser || open) return null;
  const off = tabBarHeight > 0 ? Math.max(18, Math.round(tabBarHeight) + 12) : 18;
  return (
    // the close mark is a sibling of the tap area, not inside it (a button inside a button is invalid on the web)
    <View style={[s.teaser, { bottom: off + 68 }]}>
      <Pressable accessibilityRole="button" onPress={() => lcTeaserTap(false)}>
        <Rich segs={teaser} style={f('400', 13, '#0f172a', { lineHeight: 19.5 })} />
      </Pressable>
      <Text accessibilityRole="button" accessibilityLabel="Close" onPress={() => lcTeaserTap(true)} style={[f('400', 14, '#94a3b8'), { position: 'absolute', top: 6, right: 9 }]}>
        ✕
      </Text>
    </View>
  );
}

/** text with <b>/<i> and tappable links, phone numbers and emails (linkify :159) */
function Rich({ segs, style, link }: { segs: Seg[]; style: StyleProp<TextStyle>; link?: TextStyle }) {
  return (
    <Text style={style}>
      {segs.map((g, i) => (
        <Text
          key={i}
          onPress={g.href ? () => openUrl(g.href!) : undefined}
          accessibilityRole={g.href ? 'link' : undefined}
          style={[g.b ? { fontWeight: '700' } : null, g.i ? { fontStyle: 'italic' } : null, g.href ? (link ?? { color: '#0883F7', fontWeight: '600' }) : null]}>
          {g.t}
        </Text>
      ))}
    </Text>
  );
}

// ---------- the panel ----------
const MENU: [act: string, label: string][] = [
  ['person', '🙋 Talk to a person'],
  ['history', '🗂 Previous chats'],
  ['new', '＋ Start a new chat'],
  ['transcript', '📧 Email me this chat'],
  ['end', '✓ End chat'],
];

/** #lbc-panel at phone width: the whole screen. Rendered by the launcher; exported for a screen that opens the chat itself. */
export function LiveChatPanel() {
  const st = useLiveChat();
  const ins = useSafeAreaInsets();
  const [menu, setMenu] = useState(false);
  const [focus, setFocus] = useState(false);
  const body = useRef<ComponentRef<typeof ScrollView>>(null);
  const h = st.header;
  const toEnd = () => body.current?.scrollToEnd({ animated: true });
  const act = (a: string) => {
    setMenu(false);
    if (a === 'history') lcShowHistory();
    else if (a === 'person') lcTalkToPerson();
    else if (a === 'new') lcNewChat();
    else if (a === 'transcript') lcEmailTranscript();
    else if (a === 'end') lcEndChat();
  };
  const close = () => {
    setMenu(false);
    toggleLiveChat(false);
  };

  return (
    <Modal visible={st.open} animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={() => (menu ? setMenu(false) : close())}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: '#fff' }}>
        {/* #lbc-head */}
        <View style={[s.head, { paddingTop: 14 + ins.top, minHeight: 70 + ins.top }]}>
          <Grad colors={['#1b3a63', '#10223B', '#0B1830']} stops={[0, 0.45, 1]} angle={135} />
          <View>
            <View style={s.hav}>
              <Grad colors={h.grad} angle={135} />
              <Text style={f('800', 15, '#fff')}>{h.letter}</Text>
            </View>
            <View style={[s.havDot, { backgroundColor: h.off ? '#94a3b8' : '#22c55e' }]} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
              <Text numberOfLines={1} style={f('800', 15.5, '#fff', { letterSpacing: -0.155, flexShrink: 1 })}>
                {h.title}
              </Text>
              <View style={s.hBadge}>
                <Text style={f('700', 9.5, '#bfe0ff', { lineHeight: 16, letterSpacing: 0.57, textTransform: 'uppercase' })}>{h.badge}</Text>
              </View>
            </View>
            <Text numberOfLines={1} style={f('400', 11.5, '#9fb3cc', { marginTop: 2 })}>
              {h.sub}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="More" onPress={() => setMenu((m) => !m)} style={s.hBtn}>
              <Text style={f('400', 15, '#cbd5e1')}>⋯</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Minimize" onPress={close} style={s.hBtn}>
              <Text style={f('400', 15, '#cbd5e1')}>—</Text>
            </Pressable>
          </View>
          <View style={s.headLine}>
            <Grad colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.14)', 'rgba(255,255,255,0)']} angle={90} />
          </View>
        </View>

        {/* #lbc-net */}
        {st.net ? (
          <View style={{ backgroundColor: '#fef3c7', paddingVertical: 6, paddingHorizontal: 12 }}>
            <Text style={f('600', 11.5, '#92400e', { textAlign: 'center' })}>{st.net}</Text>
          </View>
        ) : null}

        {/* #lbc-body */}
        <View style={{ flex: 1, backgroundColor: '#F6F8FC' }}>
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 60, overflow: 'hidden' }}>
            <Grad colors={['#F1F5FA', '#F6F8FC']} />
          </View>
          <ScrollView ref={body} accessibilityLiveRegion="polite" keyboardShouldPersistTaps="handled" onContentSizeChange={toEnd} contentContainerStyle={{ paddingTop: 18, paddingHorizontal: 14, paddingBottom: 14, gap: 8 }}>
            {st.items.map((it) => (
              <Item key={it.id} it={it} />
            ))}
            {st.typing ? (
              <View style={{ marginLeft: 39, alignItems: 'flex-start' }}>
                <View style={s.typing}>
                  <Dot delay={0} />
                  <Dot delay={180} />
                  <Dot delay={360} />
                </View>
                {st.tlabel ? <Text style={f('600', 11, '#94a3b8', { marginTop: 4, marginLeft: 4 })}>{st.tlabel}</Text> : null}
              </View>
            ) : null}
            {st.staffTyping ? <Text style={f('600', 11, '#94a3b8', { marginTop: 4, marginLeft: 38 })}>{st.stypeLabel}</Text> : null}
          </ScrollView>
        </View>

        {/* #lbc-closedbar */}
        {st.closedBar ? (
          <View style={{ backgroundColor: '#f1f5f9', borderTopWidth: 1, borderTopColor: '#e2e8f0', paddingVertical: 9, paddingHorizontal: 14 }}>
            <Text style={f('400', 12, '#475569', { textAlign: 'center' })}>
              This conversation is closed.{' '}
              <Text accessibilityRole="button" onPress={lcNewChat} style={f('800', 12, '#FC5305')}>
                Start a new chat
              </Text>
            </Text>
          </View>
        ) : null}

        {/* #lbc-foot */}
        <View style={{ paddingTop: 10, paddingHorizontal: 12, paddingBottom: 8 + ins.bottom, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#eef2f7' }}>
          <View style={[s.composer, focus ? { borderColor: '#0883F7', backgroundColor: '#fff', boxShadow: '0px 0px 0px 3px rgba(8,131,247,0.12)' } : null]}>
            <TextInput
              value={st.draft}
              onChangeText={lcSetDraft}
              onFocus={() => {
                setFocus(true);
                toEnd();
              }}
              onBlur={() => setFocus(false)}
              placeholder={st.placeholder}
              placeholderTextColor="#757575"
              multiline
              submitBehavior="submit"
              returnKeyType="send"
              onSubmitEditing={() => sendText(st.draft)}
              style={s.input}
            />
            <Pressable accessibilityRole="button" accessibilityLabel="Send" onPress={() => sendText(st.draft)} style={({ pressed }) => [s.send, pressed && { transform: [{ scale: 1.06 }] }]}>
              <Grad colors={['#FC5305', '#e34a02']} angle={135} />
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                <Path d="M3 11.5 21 3l-8.5 18-2.6-7.4L3 11.5Z" fill="#fff" />
              </Svg>
            </Pressable>
          </View>
          {/* #lbc-pow — the portals' line (:747) */}
          <Text style={f('500', 10.5, '#b6c2d4', { textAlign: 'center', marginTop: 7, letterSpacing: 0.105 })}>
            <Text accessibilityRole="link" onPress={() => openUrl('tel:+18153651168')} style={f('800', 10.5, '#64748b')}>
              📞💬 +1 (815) 365-1168
            </Text>
            {' · Call or WhatsApp · LoadBoot'}
          </Text>
        </View>

        {/* #lbc-menu — a tap anywhere else closes it */}
        {menu ? (
          <Pressable accessibilityLabel="Close menu" onPress={() => setMenu(false)} style={StyleSheet.absoluteFill}>
            <View style={[s.menu, { top: 60 + ins.top }]}>
              {MENU.map(([a, label], i) => (
                <View key={a}>
                  {i === 1 ? <View style={{ borderTopWidth: 1, borderTopColor: '#eef2f7', marginVertical: 4, marginHorizontal: 6 }} /> : null}
                  <Pressable accessibilityRole="button" onPress={() => act(a)} style={({ pressed }) => [{ paddingVertical: 10, paddingHorizontal: 12, borderRadius: 9 }, pressed && { backgroundColor: '#f1f5f9' }]}>
                    <Text style={f('600', 13, '#0f172a')}>{label}</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          </Pressable>
        ) : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** .lbc-td — one of the three thinking dots (lbcBl: 1.2 s, the 2nd and 3rd start .18 s / .36 s later) */
function Dot({ delay }: { delay: number }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const run = Animated.sequence([
      Animated.delay(delay),
      Animated.loop(
        Animated.sequence([
          Animated.timing(t, { toValue: 1, duration: 360, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
          Animated.timing(t, { toValue: 0, duration: 360, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
          Animated.delay(480),
        ]),
      ),
    ]);
    run.start();
    return () => run.stop();
  }, [t, delay]);
  return (
    <Animated.View
      style={{
        width: 7, height: 7, borderRadius: 3.5, backgroundColor: '#94a3b8',
        opacity: t.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }),
        transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }],
      }}
    />
  );
}

// ---------- transcript items ----------
const Item = memo(function Item({ it }: { it: LcItem }) {
  switch (it.k) {
    case 'day':
      return (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6, marginBottom: 2 }}>
          <View style={{ flex: 1, height: 1, backgroundColor: '#e2e8f0' }} />
          <Text style={f('700', 10, '#94a3b8', { letterSpacing: 0.8, textTransform: 'uppercase' })}>{it.text}</Text>
          <View style={{ flex: 1, height: 1, backgroundColor: '#e2e8f0' }} />
        </View>
      );
    case 'sys':
      return (
        <View style={{ alignItems: 'center', marginVertical: 4, paddingHorizontal: 10 }}>
          <View style={{ backgroundColor: '#e8eef6', borderRadius: 999, paddingVertical: 5, paddingHorizontal: 11 }}>
            <Text style={f('600', 11, '#64748b', { textAlign: 'center' })}>{it.text}</Text>
          </View>
        </View>
      );
    case 'msg':
      return <Msg it={it} />;
    case 'chips':
      return (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 2, marginLeft: 39 }}>
          {it.list.map(([label, send], i) => (
            <ChipBtn key={i} label={label} onPress={() => lcChip(it.id, send)} />
          ))}
        </View>
      );
    case 'contact':
      return <ContactCard id={it.id} wantName={it.wantName} wantEmail={it.wantEmail} past={it.past} />;
    case 'call':
      return <CallCard id={it.id} past={it.past} />;
    case 'rating':
      return <RatingCard id={it.id} canEmail={it.canEmail} past={it.past} />;
    case 'hist':
      return <Hist list={it.list} />;
    case 'fdone':
      return <Text style={f('600', 11.5, '#64748b', { marginTop: 2, marginLeft: 39 })}>{it.text}</Text>;
  }
});

/** .lbc-chip */
function ChipBtn({ label, onPress, style }: { label: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.chip, pressed && { backgroundColor: '#0883F7', borderColor: '#0883F7' }, style]}>
      {({ pressed }) => <Text style={f('600', 12.5, pressed ? '#fff' : '#0b5cc7')}>{label}</Text>}
    </Pressable>
  );
}

/** .lbc-who + .lbc-row */
function Msg({ it }: { it: Extract<LcItem, { k: 'msg' }> }) {
  const me = it.sender === 'visitor';
  const staff = it.sender === 'staff';
  return (
    <>
      {it.who ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, marginHorizontal: 40 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: it.who.dot }} />
          <Text style={f('600', 11, '#64748b')}>{it.who.name}</Text>
          <Text style={f('500', 11, '#94a3b8', { flexShrink: 1 })}>{it.who.tail}</Text>
        </View>
      ) : null}
      <View style={{ flexDirection: me ? 'row-reverse' : 'row', alignItems: 'flex-end', gap: 9 }}>
        {it.av ? (
          <View style={s.av}>
            <Grad colors={it.av.grad} angle={135} />
            <Text style={f('800', it.av.staff ? 11 : 12, '#fff')}>{it.av.letter}</Text>
          </View>
        ) : null}
        <View style={[s.bubble, me ? s.bubbleMe : s.bubbleThem, staff ? { borderColor: '#fed7aa', backgroundColor: '#fffaf5' } : null]}>
          {me ? <Grad colors={['#1a8ff9', '#0876e0']} angle={135} /> : null}
          <Rich
            segs={it.segs}
            style={f('400', 14, me ? '#fff' : '#0f172a', { lineHeight: 21.7, letterSpacing: -0.07 })}
            link={me ? { color: '#fff', textDecorationLine: 'underline', fontWeight: '600' } : undefined}
          />
        </View>
      </View>
    </>
  );
}

// ---------- cards (.lbc-form) ----------
function FormCard({ past, children }: { past: boolean; children: ReactNode }) {
  return (
    <View style={[s.form, past ? { opacity: 0.5 } : null]}>
      <Grad colors={['#ffffff', '#f7faff']} />
      <View style={{ height: 2, borderRadius: 2, marginTop: -4, marginHorizontal: -2, marginBottom: 6, opacity: 0.9, overflow: 'hidden' }}>
        <Grad colors={['#0883F7', '#0883F7', '#FC5305']} stops={[0, 0.55, 1]} angle={90} />
      </View>
      {children}
    </View>
  );
}
const Label = ({ children }: { children: string }) => <Text style={f('700', 10.5, '#64748b', { textTransform: 'uppercase', letterSpacing: 0.63, marginBottom: -4 })}>{children}</Text>;
const Err = ({ text }: { text: string | null }) => (text ? <Text style={f('400', 12, '#dc2626')}>{text}</Text> : null);
function FormBtn({ title, disabled, onPress }: { title: string; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress} style={[s.formBtn, disabled ? { opacity: 0.5 } : null]}>
      <Grad colors={['#FC5305', '#e34a02']} angle={135} />
      <Text style={f('800', 13.5, '#fff', { textAlign: 'center' })}>{title}</Text>
    </Pressable>
  );
}
function Skip({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <View style={{ alignItems: 'center', marginTop: -2 }}>
      <Text accessibilityRole="button" onPress={onPress} style={f('600', 11.5, '#64748b', { textDecorationLine: 'underline', paddingVertical: 4, paddingHorizontal: 6 })}>
        {title}
      </Text>
    </View>
  );
}
function Head({ title, sub }: { title: string; sub: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ fontFamily: w[800], fontSize: 12.5, lineHeight: 16.9, letterSpacing: -0.125, color: '#0f172a' }}>{title}</Text>
      <Text style={f('400', 11.5, '#64748b', { lineHeight: 16.7, marginTop: 3 })}>{sub}</Text>
    </View>
  );
}

/** contactCard() :278 */
function ContactCard({ id, wantName, wantEmail, past }: { id: number; wantName: boolean; wantEmail: boolean; past: boolean }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const focused = useRef(false);
  const mark = (n: string, e: string) => lcCardBusy(id, focused.current || !!(n.trim() || e.trim()));
  const focus = (on: boolean) => {
    focused.current = on;
    mark(name, email);
  };
  const save = async () => {
    setErr(null);
    setSaving(true);
    const e = await lcIdentify(id, wantEmail, name, email);
    if (e) {
      setErr(e);
      setSaving(false);
    }
  };
  return (
    <FormCard past={past}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 2 }}>
        <Head title="Where should the reply go?" sub="Optional — you can keep chatting either way." />
        <Pressable accessibilityRole="button" accessibilityLabel="Not now" onPress={() => lcContactDismiss(id)} style={{ width: 26, height: 26, alignItems: 'center', justifyContent: 'center', borderRadius: 8 }}>
          <Text style={f('700', 17, '#94a3b8', { lineHeight: 17 })}>×</Text>
        </Pressable>
      </View>
      {wantName ? (
        <>
          <Label>Your name</Label>
          <TextInput
            value={name}
            onChangeText={(v) => {
              setName(v);
              mark(v, email);
            }}
            onFocus={() => focus(true)}
            onBlur={() => focus(false)}
            onSubmitEditing={save}
            placeholder="e.g. John Carter"
            placeholderTextColor="#757575"
            autoComplete="name"
            style={s.field}
          />
        </>
      ) : null}
      {wantEmail ? (
        <>
          <Label>Email</Label>
          <TextInput
            value={email}
            onChangeText={(v) => {
              setEmail(v);
              mark(name, v);
            }}
            onFocus={() => focus(true)}
            onBlur={() => focus(false)}
            onSubmitEditing={save}
            placeholder="you@company.com"
            placeholderTextColor="#757575"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            style={s.field}
          />
        </>
      ) : null}
      <Err text={err} />
      <FormBtn title={saving ? 'Saving…' : '✓ Save'} disabled={saving} onPress={save} />
      <Skip title="Not now" onPress={() => lcContactDismiss(id)} />
      <Text style={f('400', 10.5, '#94a3b8', { textAlign: 'center' })}>🔒 Private — only our team sees this. No spam, and no calls unless you ask.</Text>
    </FormCard>
  );
}

/** a <select> inside a card: the closed box, and its choices listed under it while open */
function Pick({ value, options, onChange }: { value: string; options: [value: string, label: string][]; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const cur = options.find((o) => o[0] === value) ?? options[0];
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((o) => !o)} style={[s.field, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }]}>
        <Text numberOfLines={1} style={f('400', 16, '#0f172a', { flexShrink: 1 })}>
          {cur[1]}
        </Text>
        <Text style={f('700', 11, '#0f172a')}>▾</Text>
      </Pressable>
      {open
        ? options.map(([v, label]) => (
            <Pressable
              key={v}
              accessibilityRole="button"
              accessibilityState={{ selected: v === value }}
              onPress={() => {
                setOpen(false);
                onChange(v);
              }}
              style={{ paddingVertical: 10, paddingHorizontal: 12, backgroundColor: v === value ? '#eef5ff' : '#fff', borderWidth: 1, borderTopWidth: 0, borderColor: '#dbe4ef' }}>
              <Text style={f(v === value ? '700' : '400', 14, '#0f172a')}>{label}</Text>
            </Pressable>
          ))
        : null}
    </View>
  );
}

const ROLES: [string, string][] = [['carrier', '🚚 Carrier / Owner-operator'], ['broker', '🏢 Broker'], ['shipper', '📦 Shipper']];
const WHENS: [string, string][] = [['now', '📞 Call me right now'], ['later', '📅 Pick a date & time']];

/** callCard() :322 */
function CallCard({ id, past }: { id: number; past: boolean }) {
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState('carrier');
  const [when, setWhen] = useState('now');
  const [at, setAt] = useState<Date | null>(null);
  const [min, setMin] = useState<Date | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const pickWhen = (v: string) => {
    setWhen(v);
    if (v === 'later' && !at) {
      const d = new Date(Date.now() + 30 * 60000);
      d.setSeconds(0, 0);
      setAt(d);
      setMin(d);
    }
  };
  // <input type="datetime-local">: Android asks for the day, then the time; iOS shows its own compact picker inline
  const openAndroid = () => {
    const cur = at ?? new Date();
    DateTimePickerAndroid.open({
      value: cur,
      mode: 'date',
      minimumDate: min ?? undefined,
      onValueChange: (_e, day) => {
        DateTimePickerAndroid.open({
          value: cur,
          mode: 'time',
          onValueChange: (_e2, time) => {
            const d = new Date(day);
            d.setHours(time.getHours(), time.getMinutes(), 0, 0);
            setAt(d);
          },
        });
      },
    });
  };
  const send = async () => {
    setErr(null);
    setSending(true);
    const e = await lcRequestCall(id, phone, role, when === 'later', at);
    if (e) {
      setErr(e);
      setSending(false);
    }
  };
  return (
    <FormCard past={past}>
      <Label>Your US phone number</Label>
      <TextInput value={phone} onChangeText={setPhone} placeholder="(555) 555-5555" placeholderTextColor="#757575" keyboardType="phone-pad" autoComplete="tel" style={s.field} />
      <Label>You are a…</Label>
      <Pick value={role} options={ROLES} onChange={setRole} />
      <Label>When?</Label>
      <Pick value={when} options={WHENS} onChange={pickWhen} />
      {when === 'later' && at ? (
        Platform.OS === 'ios' ? (
          <DateTimePicker value={at} mode="datetime" display="compact" minimumDate={min ?? undefined} onValueChange={(_e, d) => setAt(d)} />
        ) : (
          <Pressable accessibilityRole="button" onPress={openAndroid} style={s.field}>
            <Text style={f('400', 16, '#0f172a')}>{at.toLocaleString(undefined, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</Text>
          </Pressable>
        )
      ) : null}
      <Err text={err} />
      <FormBtn title={sending ? 'Requesting…' : '📞 Call me'} disabled={sending} onPress={send} />
      <Text style={f('400', 10.5, '#94a3b8', { textAlign: 'center' })}>By requesting a call you agree to receive one call at this number</Text>
    </FormCard>
  );
}

/** ratingCard() :364 */
function RatingCard({ id, canEmail, past }: { id: number; canEmail: boolean; past: boolean }) {
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState('');
  const [copy, setCopy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const focused = useRef(false);
  const mark = (c: string) => lcCardBusy(id, focused.current || !!c.trim());
  const send = async () => {
    if (!score) {
      setErr('Tap a star first');
      return;
    }
    setSending(true);
    const e = await lcRate(id, score, comment, copy);
    if (e) {
      setErr(e);
      setSending(false);
    }
  };
  return (
    <FormCard past={past}>
      <Head title="How did we do?" sub="One tap helps us fix what went wrong." />
      <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center', marginVertical: 2 }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Text key={n} accessibilityRole="button" accessibilityLabel={n + ' star'} onPress={() => setScore(n)} style={{ fontSize: 26, lineHeight: 30, padding: 2, color: n <= score ? '#f59e0b' : '#cbd5e1' }}>
            ★
          </Text>
        ))}
      </View>
      <TextInput
        value={comment}
        onChangeText={(v) => {
          setComment(v);
          mark(v);
        }}
        onFocus={() => {
          focused.current = true;
          mark(comment);
        }}
        onBlur={() => {
          focused.current = false;
          mark(comment);
        }}
        multiline
        numberOfLines={2}
        placeholder="Anything we should know? (optional)"
        placeholderTextColor="#757575"
        style={[s.field, { minHeight: 62, textAlignVertical: 'top' }]}
      />
      {canEmail ? (
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: copy }} onPress={() => setCopy((c) => !c)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ width: 14, height: 14, borderRadius: 3, borderWidth: 1.5, borderColor: copy ? '#0883F7' : '#767676', backgroundColor: copy ? '#0883F7' : '#fff', alignItems: 'center', justifyContent: 'center' }}>
            {copy ? <Text style={f('800', 10, '#fff', { lineHeight: 12 })}>✓</Text> : null}
          </View>
          <Text style={f('500', 12, '#334155')}>Email me a copy of this chat</Text>
        </Pressable>
      ) : null}
      <Err text={err} />
      <FormBtn title={sending ? 'Sending…' : 'Send rating'} disabled={sending} onPress={send} />
      <Skip title="Skip" onPress={() => lcRatingSkip(id)} />
    </FormCard>
  );
}

/** showHistory() :564 — "Your previous chats" */
function Hist({ list }: { list: LcHistRow[] }) {
  return (
    <View style={s.hist}>
      <Text style={{ fontFamily: w[800], fontSize: 12.5, lineHeight: 16.9, letterSpacing: -0.125, color: '#0f172a' }}>{lcHistTitle(list)}</Text>
      {list.map((c) => (
        <Pressable key={c.id} accessibilityRole="button" onPress={() => lcOpenConversation(c.id)} style={({ pressed }) => [s.histRow, pressed && { backgroundColor: '#f4f8fd', borderColor: '#cfe3fb' }]}>
          <Text numberOfLines={1} style={f('500', 12, '#0f172a', { flex: 1 })}>
            {c.preview || 'Chat'}
          </Text>
          <Text style={f('600', 10, '#94a3b8')}>{lcHistLabel(c)}</Text>
        </Pressable>
      ))}
      <ChipBtn label="＋ Start a new chat" onPress={lcNewChat} style={{ alignSelf: 'center' }} />
    </View>
  );
}

const s = StyleSheet.create({
  // #lbc-fab.lbc-docked
  dock: { width: 38, height: 38, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -3, right: -3, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: '#FC5305', paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', boxShadow: '0px 0px 0px 2px #fff' },
  badgeDocked: { top: -6, right: -6, minWidth: 18, height: 18 },
  teaser: { position: 'absolute', right: 18, maxWidth: 260, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e6edf5', borderRadius: 16, borderBottomRightRadius: 6, paddingVertical: 13, paddingHorizontal: 15, boxShadow: '0px 16px 50px rgba(2,6,23,0.25)' },

  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 14, overflow: 'hidden', backgroundColor: '#10223B' },
  headLine: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 1, overflow: 'hidden' },
  hav: { width: 42, height: 42, borderRadius: 21, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 0px 0px 2px rgba(255,255,255,0.14), 0px 6px 16px rgba(0,0,0,0.25)' },
  havDot: { position: 'absolute', right: -1, bottom: -1, width: 11, height: 11, borderRadius: 5.5, borderWidth: 2, borderColor: '#10223B' },
  hBadge: { backgroundColor: 'rgba(8,131,247,0.28)', borderWidth: 1, borderColor: 'rgba(142,197,255,0.35)', borderRadius: 6, paddingHorizontal: 6 },
  hBtn: { width: 32, height: 32, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' },
  menu: { position: 'absolute', right: 12, minWidth: 210, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e6edf5', borderRadius: 14, padding: 6, boxShadow: '0px 18px 50px rgba(2,6,23,0.28)' },

  av: { width: 30, height: 30, borderRadius: 15, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 2px 6px rgba(2,6,23,0.15)' },
  bubble: { maxWidth: '84%', flexShrink: 1, paddingVertical: 11, paddingHorizontal: 14, borderRadius: 18, overflow: 'hidden' },
  bubbleMe: { borderBottomRightRadius: 6, backgroundColor: '#1a8ff9', boxShadow: '0px 6px 16px rgba(8,131,247,0.25)' },
  bubbleThem: { borderBottomLeftRadius: 6, backgroundColor: '#fff', borderWidth: 1, borderColor: '#E7EDF5', boxShadow: '0px 2px 8px rgba(15,23,42,0.05)' },
  chip: { backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#cfe0f7', paddingVertical: 8, paddingHorizontal: 13, borderRadius: 999, boxShadow: '0px 1px 2px rgba(2,6,23,0.04)' },
  typing: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#fff', borderWidth: 1, borderColor: '#E7EDF5', paddingVertical: 12, paddingHorizontal: 15, borderRadius: 18, borderBottomLeftRadius: 6, boxShadow: '0px 2px 8px rgba(15,23,42,0.05)' },

  form: { marginTop: 2, marginLeft: 39, maxWidth: '82%', alignSelf: 'stretch', borderWidth: 1.5, borderColor: '#dbe9fb', borderRadius: 18, borderBottomLeftRadius: 6, padding: 14, gap: 8, overflow: 'hidden', backgroundColor: '#fff', boxShadow: '0px 8px 24px rgba(8,131,247,0.10)' },
  field: { borderWidth: 1.5, borderColor: '#dbe4ef', borderRadius: 11, paddingVertical: 10, paddingHorizontal: 12, fontSize: 16, color: '#0f172a', backgroundColor: '#fff' },
  formBtn: { marginTop: 2, borderRadius: 11, padding: 11, overflow: 'hidden', backgroundColor: '#FC5305', boxShadow: '0px 8px 20px rgba(252,83,5,0.35)' },
  hist: { marginTop: 2, marginLeft: 39, maxWidth: '86%', alignSelf: 'stretch', backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#dbe9fb', borderRadius: 18, borderBottomLeftRadius: 6, padding: 10, gap: 6 },
  histRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: '#eef2f7' },

  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, backgroundColor: '#F4F7FB', borderWidth: 1.5, borderColor: '#E1E8F0', borderRadius: 24, paddingVertical: 5, paddingRight: 5, paddingLeft: 8 },
  input: { flex: 1, paddingVertical: 10, paddingHorizontal: 10, fontSize: 16, maxHeight: 90, color: '#0f172a' },
  send: { width: 40, height: 40, borderRadius: 20, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#FC5305', boxShadow: '0px 6px 14px rgba(252,83,5,0.3)' },
});
