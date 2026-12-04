// Alerts — the native copy of loadNotifications() in app/carrier/app.js (:9465) with its helpers lbNotifGlyph,
// lbRelTime, lbNotifBucket, lbNotifSubject, lbNotifNeeds (:9427-9463) and lbNotifDest (:307).
// Same words, same server calls: cc_pocket_notifications(60), cc_pocket_mark_notification_read(p_id),
// cc_pocket_mark_all_notifications_read. Filter chips "Needs you" / "Unread" / "All", "✓ Mark all read", repeats of
// the same template + subject collapsed into one row with "×n", Today / Yesterday / Earlier, the tone ring around the
// app icon with its corner glyph, "Fix it →" / "Open →" (or the notification's own cta) on unread urgent / warning /
// action rows, swipe a row left past 80 px to mark it read (attachSwipeAction, app/shared/ux.js :128).
// A notification whose url carries a deep target ("#documents/insurance") lands on that card (lib/deep.tsx).
// Different from the web on purpose: the last answer is kept (rcache) so a revisit
// draws at once and a failed refresh keeps it on screen (the web has no cache and shows its error card); pull to refresh.
// The read goes into state, not a bare peekRpc() in the body (React Compiler memo — see Safety).
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { Animated, PanResponder, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { CardHead, CpBtn, CpCard, Pill, RowS, RowT } from '@/components/cp';
import { Row } from '@/components/cpx';
import { SkelCard } from '@/components/skeleton';
import { alertToast } from '@/components/toast';
import { rpc, useCarrier } from '@/lib/carrier';
import { deepLinkOf, openDeepLink } from '@/lib/deep';
import { hydrate, peekRpc, rpcCached } from '@/lib/rcache';
import { tones, useCp, w } from '@/theme/cp';

const READ: [string, Record<string, unknown>] = ['cc_pocket_notifications', { p_limit: 60 }];
const ICON = require('@/assets/images/icon.png');

// _lbNotifFilter: one value for the whole signed-in visit, like the web's module variable
let keptFilter: 'all' | 'unread' | 'needs' = 'all';
const keepFilter = (f: typeof keptFilter) => {
  keptFilter = f;
};

export type N = {
  id: string;
  template_key?: string | null;
  payload?: Record<string, any> | null;
  read_at?: string | null;
  created_at?: string;
  _dup?: number;
};

/** lbNotifGlyph — the corner glyph: document, truck, payment … */
function glyph(k?: string | null) {
  const s = String(k || '').toLowerCase();
  if (/pay|invoice|settle|payout|factoring|bank|fee|remit/.test(s)) return '💰';
  if (/trip|tracking|pod|detention|pickup|delivery/.test(s)) return '🗺';
  if (/posting|fleet|truck|driver/.test(s)) return '🚛';
  if (/offer|load|book|match/.test(s)) return '📦';
  if (/document|compliance|onboarding|packet|w9|coi|insurance|authority/.test(s)) return '📄';
  if (/health|violation|strike|rating|safety/.test(s)) return '🛡';
  if (/account|profile|email|deletion/.test(s)) return '👤';
  return '🔔';
}

/** lbRelTime */
function relTime(iso?: string) {
  try {
    const d = new Date(iso || ''),
      ms = Date.now() - d.getTime();
    if (!isFinite(ms)) return '';
    const m = Math.round(ms / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return m + ' min ago';
    const hrs = Math.round(m / 60);
    if (hrs < 24) return hrs + ' h ago';
    const days = Math.round(hrs / 24);
    if (days === 1) return 'Yesterday ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    if (days < 7) return days + ' days ago';
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

/** lbNotifBucket */
function bucketOf(iso?: string) {
  try {
    const d = new Date(iso || ''),
      n = new Date();
    if (d.toDateString() === n.toDateString()) return 'Today';
    const y = new Date(n);
    y.setDate(y.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return 'Yesterday';
    return 'Earlier';
  } catch {
    return 'Earlier';
  }
}

const subjectOf = (n: N) => {
  const p = n.payload || {};
  return String(p.subject || p.doc || n.template_key || '');
};
const ACT = ['urgent', 'warning', 'action'];
const needs = (n: N) => !n.read_at && ACT.includes((n.payload || {}).tone || 'info');

/** lbNotifDest (:307) — which tab a notification is about */
export function notifDest(n: N, p: Record<string, any>) {
  const TABS = ['dashboard', 'health', 'loads', 'trips', 'profile', 'fleet', 'finance', 'documents', 'rates', 'notifications', 'account', 'reinstate', 'onboarding', 'support'];
  const key = String(n?.template_key || '').toLowerCase();
  if (/^trip\.|^tracking/.test(key)) return 'trips';
  if (/^dispatcher\.load\./.test(key)) return 'loads';
  if (p?.url && p.url.indexOf('#') >= 0) {
    const t0 = (p.url.split('#')[1] || '').replace(/^\//, '').split('/')[0];
    if (TABS.includes(t0)) return t0;
  }
  const txt = ((p?.title || '') + ' ' + (n?.template_key || '')).toLowerCase();
  if (/reinstat|plan of action|poa|paused|more information/.test(txt)) return 'reinstate';
  if (/document|coi|insurance|w-?9|agreement|authority|upload/.test(txt)) return 'documents';
  if (/offer|load board|request to book/.test(txt)) return 'loads';
  if (/trip|pickup|delivery|detention|pod/.test(txt)) return 'trips';
  if (/invoice|payment|settle|payout|bank/.test(txt)) return 'finance';
  if (/health|warning|violation|strike|score/.test(txt)) return 'health';
  if (/approved|welcome|booking/.test(txt)) return 'dashboard';
  return 'notifications';
}

/** lbNotifCollapse — repeats of the same template + subject become one row with "×n" (eight receipts are one fact) */
export function collapseNotifs(rows: N[]): N[] {
  const seen: Record<string, number> = {};
  const list: N[] = [];
  rows.forEach((n) => {
    const k = (n.template_key || '') + '|' + subjectOf(n);
    if (seen[k] !== undefined) {
      const first = list[seen[k]];
      list[seen[k]] = { ...first, _dup: (first._dup || 1) + 1 };
      return;
    }
    seen[k] = list.length;
    list.push(n);
  });
  return list;
}

/** after a tap (the caller marks it read): a deep target ("#documents/insurance") lands on that card (lib/deep.tsx); a plain tab just navigates */
export function goNotif(n: N, dest: string, go: (tab: string) => void) {
  const deep = deepLinkOf((n.payload || {}).url);
  if (deep && deep.tab === dest) openDeepLink(deep.tab, deep.id);
  if (dest !== 'notifications') go(dest);
}

export const markOne = (id: string) => rpc('cc_pocket_mark_notification_read', { p_id: id });

export default function Alerts() {
  const { go, refreshUnread } = useCarrier();
  const { p, x } = useCp();
  // undefined = not read yet; the kept answer draws at once
  const [rows, setRows] = useState<N[] | undefined>(() => peekRpc<N[]>(READ[0], READ[1]));
  const [failed, setFailed] = useState(false);
  const [filter, setFilterS] = useState(keptFilter);
  const [pulling, setPulling] = useState(false);
  const [busyAll, setBusyAll] = useState(false);
  const setFilter = (f: typeof keptFilter) => {
    keepFilter(f);
    setFilterS(f);
  };
  const load = async () => {
    try {
      const r = await rpcCached<N[]>(READ[0], READ[1]);
      setRows(r || []);
      setFailed(false);
    } catch {
      setFailed(true);
    }
    refreshUnread();
    setPulling(false);
  };
  useEffect(() => {
    hydrate().then(() => {
      setRows((v) => v ?? peekRpc<N[]>(READ[0], READ[1]));
      load();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // read now on this phone (the server write follows); the web re-reads the list after a swipe
  const readLocal = (id: string) => setRows((v) => (v || []).map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n)));

  const wrap = (kids: ReactNode) => (
    <ScrollView
      contentContainerStyle={{
        paddingHorizontal: 14,
        paddingTop: 3,
        paddingBottom: 40,
      }}
      refreshControl={
        <RefreshControl
          refreshing={pulling}
          onRefresh={() => {
            setPulling(true);
            load();
          }}
        />
      }>
      {kids}
    </ScrollView>
  );
  const muted = (t: string, pad = 26) => (
    <Text
      style={{
        fontFamily: w[400],
        fontSize: 14.4,
        lineHeight: 22.3,
        color: p.sub,
        textAlign: 'center',
        paddingVertical: pad,
        paddingHorizontal: pad === 26 ? 26 : 0,
      }}>
      {t}
    </Text>
  );

  if (rows === undefined && !failed)
    return wrap(
      <View style={{ gap: 14 }}>
        <SkelCard lines={2} />
        <SkelCard lines={2} />
        <SkelCard lines={2} />
      </View>,
    );
  if (rows === undefined)
    return wrap(
      <CpCard>
        {muted('Could not load notifications — check your connection.')}
        <CpBtn size="sm" title="Retry" onPress={() => load()} style={{ marginTop: 8 }} />
      </CpCard>,
    );
  if (!rows.length) return wrap(<CpCard>{muted('No notifications yet. Alerts about your loads, payments and onboarding will appear here.')}</CpCard>);

  const unread = rows.filter((n) => !n.read_at).length;
  const needsN = rows.filter(needs).length;
  // Collapse repeats of the same subject into one row with a count. Eight "Document received" receipts are one fact.
  const list = collapseNotifs(rows);
  const shown = list.filter((n) => (filter === 'all' ? true : filter === 'unread' ? !n.read_at : needs(n)));

  const chip = (id: typeof keptFilter, label: string, count: number) => <CpBtn key={id} size="sm" ghost={filter !== id} title={label + ' · ' + count} onPress={() => setFilter(id)} style={{ marginRight: 7, marginBottom: 8 }} />;

  const open = async (n: N, dest: string) => {
    if (!n.read_at) {
      try {
        await markOne(n.id);
        readLocal(n.id);
        refreshUnread();
      } catch {}
    }
    goNotif(n, dest, go);
  };

  let bucket: string | null = null;
  const body: ReactNode[] = [];
  shown.forEach((n) => {
    const b = bucketOf(n.created_at);
    if (b !== bucket) {
      bucket = b;
      body.push(
        <Text
          key={'b-' + b}
          style={{
            fontFamily: w[800],
            fontSize: 10.08,
            letterSpacing: 1.31,
            textTransform: 'uppercase',
            color: x('ink3', '#94a3b8'),
            marginTop: 15,
            marginBottom: 3,
          }}>
          {b}
        </Text>,
      );
    }
    body.push(
      <NotifRow
        key={n.id}
        n={n}
        onOpen={(dest) => open(n, dest)}
        onSwipeRead={async () => {
          try {
            await markOne(n.id);
            readLocal(n.id);
            refreshUnread();
            load();
          } catch {}
        }}
      />,
    );
  });

  return wrap(
    <CpCard>
      <CardHead title="Notifications" sub={unread ? unread + ' unread' : 'All caught up'} />
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          marginTop: 2,
          marginBottom: 6,
        }}>
        {chip('needs', 'Needs you', needsN)}
        {chip('unread', 'Unread', unread)}
        {chip('all', 'All', list.length)}
        {unread ? (
          <CpBtn
            size="sm"
            ghost
            title="✓ Mark all read"
            busy={busyAll}
            style={{ marginBottom: 8 }}
            onPress={async () => {
              setBusyAll(true);
              try {
                await rpc('cc_pocket_mark_all_notifications_read');
                setRows((v) => (v || []).map((n) => (n.read_at ? n : { ...n, read_at: new Date().toISOString() })));
              } catch (e) {
                alertToast((e as Error)?.message || 'Could not mark all read — check your connection.');
              }
              setBusyAll(false);
              load();
            }}
          />
        ) : null}
      </View>
      {shown.length ? body : muted(filter === 'needs' ? 'Nothing needs you right now.' : 'Nothing unread — you are up to date.', 10)}
    </CpCard>,
  );
}

/**
 * One notification row — Alerts and the Dashboard card draw the same row (owner, 4 Dec 2026; web lbNotifRow): the app icon
 * with its tone ring and corner glyph, tone label, ×n, time, title, body, the coloured action button on unread urgent /
 * warning / action rows, "new" pill, swipe left to mark read. `onOpen(dest)` = tapped (row or button), `onSwipeRead` = swiped.
 */
export function NotifRow({ n, onOpen, onSwipeRead }: { n: N; onOpen: (dest: string) => void; onSwipeRead: () => void }) {
  const { nav } = useCarrier();
  const { p, x, dark } = useCp();
  const TONE = tones(x);
  const pl = n.payload || {};
  const tone = TONE[pl.tone] || TONE.info;
  const dest = notifDest(n, pl);
  const navItem = nav.find((v) => v[0] === dest);
  const act =
    ACT.includes(pl.tone) && !n.read_at ? (
      <View
        style={{
          marginTop: 9,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 11,
          flexWrap: 'wrap',
        }}>
        <Pressable
          accessibilityRole="button"
          onPress={() => onOpen(dest)}
          style={({ pressed }) => ({
            minHeight: 44,
            borderRadius: 12,
            paddingVertical: 8,
            paddingHorizontal: 13,
            justifyContent: 'center',
            backgroundColor: tone.c,
            boxShadow: '0px 8px 18px -10px rgba(8,131,247,0.55)',
            opacity: pressed ? 0.9 : 1,
            transform: [{ scale: pressed ? 0.98 : 1 }],
          })}>
          <Text
            style={{
              fontFamily: w[800],
              fontSize: 13.44,
              color: x('onfill', '#07101d'),
            }}>
            {(pl.cta || (pl.tone === 'urgent' ? 'Fix it' : 'Open')) + ' →'}
          </Text>
        </Pressable>
        {navItem ? (
          <Text
            style={{
              fontFamily: w[400],
              fontSize: 10.88,
              color: x('ink3', '#94a3b8'),
            }}>
            {navItem[1]}
          </Text>
        ) : null}
      </View>
    ) : null;
  return (
    <SwipeRead enabled={!n.read_at} onAction={onSwipeRead}>
      <Pressable accessibilityHint="Opens the page this notification is about" onPress={() => onOpen(dest)}>
        <Row
          style={{
            flexWrap: 'nowrap',
            alignItems: 'flex-start',
            gap: 12,
            borderLeftWidth: 3,
            borderLeftColor: tone.c,
            paddingLeft: 11,
            borderTopLeftRadius: 0,
            borderBottomLeftRadius: 0,
            borderTopRightRadius: 12,
            borderBottomRightRadius: 12,
            ...(n.read_at ? { opacity: 0.72 } : { backgroundColor: tone.bg }),
            // .cp-notif.unread (light): reaches 8 px past the card's padding on both sides; dark keeps the row box
            ...(!n.read_at && !dark ? { marginHorizontal: -8, paddingRight: 8 } : null),
          }}>
          <View style={{ marginTop: 2 }}>
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 11,
                boxShadow: `0px 0px 0px 2px ${tone.c}`,
              }}>
              <Image source={ICON} style={{ width: 36, height: 36, borderRadius: 11 }} accessibilityLabel="LoadBoot" />
            </View>
            <View
              style={{
                position: 'absolute',
                right: -6,
                bottom: -6,
                width: 19,
                height: 19,
                borderRadius: 7,
                backgroundColor: x('field', '#0e1726'),
                borderWidth: 1.5,
                borderColor: tone.c,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Text style={{ fontSize: 10, lineHeight: 14, color: p.ink }}>{glyph(n.template_key)}</Text>
            </View>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
              }}>
              <Text
                style={{
                  fontFamily: w[800],
                  fontSize: 9.6,
                  letterSpacing: 0.96,
                  textTransform: 'uppercase',
                  color: tone.c,
                }}>
                {tone.label}
              </Text>
              {n._dup ? (
                <View
                  style={{
                    backgroundColor: 'rgba(148,163,184,0.16)',
                    borderRadius: 999,
                    paddingHorizontal: 7,
                    paddingVertical: 1,
                  }}>
                  <Text
                    style={{
                      fontFamily: w[800],
                      fontSize: 9.92,
                      color: x('ink3', '#94a3b8'),
                    }}>
                    {'×' + n._dup}
                  </Text>
                </View>
              ) : null}
              <Text
                style={{
                  marginLeft: 'auto',
                  fontFamily: w[400],
                  fontSize: 10.56,
                  color: x('ink3', '#94a3b8'),
                }}
                numberOfLines={1}>
                {relTime(n.created_at)}
              </Text>
            </View>
            <RowT style={{ marginTop: 1 }}>{pl.title || n.template_key || 'Notification'}</RowT>
            {pl.body ? <RowS>{pl.body}</RowS> : null}
            {act}
          </View>
          {n.read_at ? null : <Pill label="new" tone="blue" />}
        </Row>
      </Pressable>
    </SwipeRead>
  );
}

/** attachSwipeAction — drag a row left (up to 110 px); let go past 80 px and the action runs */
function SwipeRead({ enabled, onAction, children }: { enabled: boolean; onAction: () => void; children: ReactNode }) {
  const [dx] = useState(() => new Animated.Value(0));
  // made again only when the row changes (a parent render) — never mid-drag: a drag changes no React state
  const pr = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => enabled && g.dx < -12 && Math.abs(g.dy) < 30 && Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_e, g) => dx.setValue(Math.max(Math.min(g.dx, 0), -110)),
        onPanResponderRelease: (_e, g) => {
          if (g.dx < -80) {
            Haptics.selectionAsync().catch(() => {});
            Animated.timing(dx, {
              toValue: -110,
              duration: 180,
              useNativeDriver: true,
            }).start(() => {
              setTimeout(() => {
                try {
                  onAction();
                } catch {}
                dx.setValue(0);
              }, 120);
            });
          } else
            Animated.timing(dx, {
              toValue: 0,
              duration: 180,
              useNativeDriver: true,
            }).start();
        },
        onPanResponderTerminate: () =>
          Animated.timing(dx, {
            toValue: 0,
            duration: 180,
            useNativeDriver: true,
          }).start(),
      }),
    [enabled, onAction, dx],
  );
  return (
    <Animated.View style={{ transform: [{ translateX: dx }] }} {...pr.panHandlers}>
      {children}
    </Animated.View>
  );
}
