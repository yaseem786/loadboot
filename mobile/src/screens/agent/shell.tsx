// The Agent Portal's frame: top bar (menu, title, theme, bell), bottom tab bar and side drawer.
// A native copy of the agent shell in app/carrier/app.js (:2342-2492). The carrier shell (components/shell.tsx)
// reads the carrier's data, so this one copies its look and reads useAgent() instead.
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Grad, Icon } from '@/components/cp';
import { Sheet } from '@/components/cpx';
import { Glyph } from '@/components/glyph';
import { fmtWhen, money2, useAgent } from '@/lib/agent';
import { useAuth } from '@/lib/auth';
import { rpc } from '@/lib/carrier';
import { useCp, w } from '@/theme/cp';
import { setThemeMode } from '@/theme/tokens';

const badgeText = (n: number) => (n > 9 ? '9+' : String(n));

function TopBtn({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  const { p, dark } = useCp();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        s.iconBtn,
        {
          backgroundColor: dark ? '#16233B' : '#FFFFFF',
          borderColor: p.line,
          boxShadow: dark ? '0px 6px 14px -8px rgba(0,0,0,0.7)' : '0px 6px 14px -8px rgba(15,23,42,0.28)',
          transform: [{ scale: pressed ? 0.94 : 1 }],
        },
      ]}
    >
      {children}
    </Pressable>
  );
}

/** .cp-top — burger, title, theme toggle, bell (:2468-2478) */
export function AgTopBar({ onMenu }: { onMenu: () => void }) {
  const { p, dark } = useCp();
  const insets = useSafeAreaInsets();
  const { title, unread, loadBell } = useAgent();
  const [bell, setBell] = useState(false);
  return (
    <View style={[s.top, { paddingTop: 12 + insets.top, backgroundColor: p.topBg, borderBottomColor: p.line }]}>
      <View style={s.topLeft}>
        <Pressable onPress={onMenu} accessibilityRole="button" accessibilityLabel="Menu" style={s.burger}>
          <Icon name="menu" size={24} color={p.ink} />
        </Pressable>
        <Text numberOfLines={1} accessibilityRole="header" style={{ flexShrink: 1, fontFamily: w[700], fontSize: 17.6, lineHeight: 20.8, letterSpacing: -0.352, color: p.ink }}>
          {title}
        </Text>
      </View>
      <View style={s.topRight}>
        <TopBtn label={dark ? 'Switch to light mode' : 'Switch to dark mode'} onPress={() => setThemeMode(dark ? 'off' : 'on')}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={dark ? '#FBBF24' : '#F59E0B'} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <Path
              d={
                dark
                  ? 'M12 17a5 5 0 100-10 5 5 0 000 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4'
                  : 'M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z'
              }
              fill={dark ? 'none' : 'rgba(245,158,11,0.18)'}
            />
          </Svg>
        </TopBtn>
        <TopBtn
          label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
          onPress={() => {
            setBell(true);
            loadBell();
          }}
        >
          <Icon name="bell" size={20} color={p.iconBtnInk} sw={2} />
          {unread > 0 ? (
            <View style={[s.bellBadge, { borderColor: p.bellRing }]}>
              <Text style={s.bellBadgeT}>{badgeText(unread)}</Text>
            </View>
          ) : null}
        </TopBtn>
      </View>
      {bell ? <BellSheet onClose={() => setBell(false)} /> : null}
    </View>
  );
}

/** the bell's list (:2352-2373) — the web drops a panel under the bell; here it is a sheet */
function BellSheet({ onClose }: { onClose: () => void }) {
  const { p } = useCp();
  const { notifs, loadBell } = useAgent();
  const ns = notifs || [];
  return (
    <Sheet title="Notifications" onClose={onClose}>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 6 }}>
        <Pressable
          onPress={async () => {
            try {
              await rpc('cc_pocket_mark_all_notifications_read');
            } catch {}
            loadBell();
          }}
          accessibilityRole="button"
          style={({ pressed }) => [s.ghostSm, { borderColor: p.line, opacity: pressed ? 0.7 : 1 }]}
        >
          <Text style={{ fontFamily: w[700], fontSize: 12.5, color: p.x.link }}>Mark all read</Text>
        </Pressable>
      </View>
      {notifs === null ? (
        <View style={{ gap: 10, paddingVertical: 8 }}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={{ height: 54, borderRadius: 10, backgroundColor: p.x.panel }} />
          ))}
        </View>
      ) : ns.length ? (
        ns.map((n) => {
          const pl = n.payload || {};
          return (
            <Pressable
              key={n.id}
              onPress={async () => {
                try {
                  await rpc('cc_pocket_mark_notification_read', { p_id: n.id });
                } catch {}
                loadBell();
              }}
              accessibilityRole="button"
              style={({ pressed }) => [s.nRow, { borderBottomColor: p.line, backgroundColor: n.read_at ? 'transparent' : 'rgba(8,131,247,0.09)', opacity: pressed ? 0.8 : 1 }]}
            >
              <Text style={{ fontFamily: w[800], fontSize: 13.1, color: p.ink }}>{pl.title || n.template_key || 'Update'}</Text>
              {pl.body ? <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19, color: p.x.ink3, marginTop: 2 }}>{String(pl.body).slice(0, 160)}</Text> : null}
              <Text style={{ fontFamily: w[400], fontSize: 11, color: p.x.ink3, opacity: 0.7, marginTop: 3 }}>{fmtWhen(n.created_at)}</Text>
            </Pressable>
          );
        })
      ) : (
        <Text style={{ fontFamily: w[400], fontSize: 13, lineHeight: 20, color: p.x.ink3, textAlign: 'center', paddingVertical: 18, paddingHorizontal: 14 }}>
          Nothing yet — commissions, chain joins, payout and verification updates land here.
        </Text>
      )}
    </Sheet>
  );
}

/** .cp-tabbar — MOBTABS (:1124) */
export function AgBottomBar() {
  const { p } = useCp();
  const insets = useSafeAreaInsets();
  const { tabbar, tab, go } = useAgent();
  return (
    <View accessibilityRole="tablist" style={[s.tabbar, { backgroundColor: p.tabBg, borderTopColor: p.tabEdge, paddingBottom: 7 + insets.bottom }]}>
      {tabbar.map(([id, label, icon]) => {
        const on = id === tab;
        return (
          <Pressable
            key={id}
            onPress={() => go(id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={label}
            style={({ pressed }) => [s.tab, on && { backgroundColor: p.tabOnBg }, pressed && { transform: [{ scale: 0.94 }] }]}
          >
            <View style={on ? { transform: [{ translateY: -1 }] } : null}>
              <Icon name={icon} size={22} color={on ? p.tabOn : p.tabInk} sw={on ? 2.35 : 1.8} />
            </View>
            <Text numberOfLines={1} style={{ fontFamily: on ? w[800] : w[700], fontSize: 10.24, lineHeight: 15.87, letterSpacing: 0.123, color: on ? p.tabOn : p.tabInk }}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** .cpx-drawer — openAgDrawer() (:2426-2457): profile, three numbers, the whole menu, sign out */
export function AgDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const W = Math.min(320, width * 0.84);
  const { nav, tab, go, feed, trackLabel, refOnly, noTrack, isVerified } = useAgent();
  const { session, signOut } = useAuth();
  const [shown, setShown] = useState(false);
  const [t] = useState(() => new Animated.Value(0));
  if (open && !shown) setShown(true);
  useEffect(() => {
    const ease = Easing.bezier(0.2, 0.8, 0.2, 1);
    Animated.timing(t, { toValue: open ? 1 : 0, duration: 220, easing: ease, useNativeDriver: true }).start(() => {
      if (!open) setShown(false);
    });
  }, [open, t]);
  const to = (id: string) => {
    onClose();
    go(id);
  };
  const k = feed.kpis || {};
  const tt = feed.totals || {};
  const sub = refOnly ? (isVerified ? '✓ Verified partner' : 'Verification pending') : noTrack ? 'Pick your track' : isVerified ? '✓ Dispatcher' : 'Application pending';
  const item = (key: string, icon: string, label: string, active: boolean, run: () => void) => (
    <Pressable key={key} onPress={run} accessibilityRole="button" style={({ pressed }) => [s.dItem, (active || pressed) && { backgroundColor: 'rgba(255,255,255,0.07)' }]}>
      <Icon name={icon} size={20} color="#94A3B8" />
      <Text style={s.dItemT}>{label}</Text>
    </Pressable>
  );
  const stat = (label: string, value: string, goto: string) => (
    <Pressable
      key={label}
      onPress={() => to(goto)}
      accessibilityRole="button"
      accessibilityLabel={label + ': ' + value}
      style={({ pressed }) => [s.dStat, pressed && { backgroundColor: 'rgba(255,255,255,0.1)' }]}
    >
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontFamily: w[800], fontSize: 17, lineHeight: 21, letterSpacing: -0.3, color: '#FFFFFF' }}>
        {value}
      </Text>
      <Text numberOfLines={1} style={{ fontFamily: w[600], fontSize: 10.5, lineHeight: 14, color: '#9FB0C8' }}>
        {label}
      </Text>
    </Pressable>
  );
  return (
    <Modal visible={shown} transparent statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(2,6,23,0.55)', opacity: t }]}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close menu" />
      </Animated.View>
      <Animated.View style={[s.drawer, { width: W, paddingTop: 18 + insets.top, transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [-W * 1.02, 0] }) }] }]}>
        <Pressable
          onPress={() => to('settings')}
          accessibilityRole="button"
          accessibilityLabel="Open settings"
          style={({ pressed }) => [s.dHead, pressed && { backgroundColor: 'rgba(255,255,255,0.05)' }]}
        >
          <View style={s.dAva}>
            <Grad colors={['#0883F7', '#1D4ED8']} angle={135} />
            <Text style={{ fontFamily: w[800], fontSize: 20, color: '#FFFFFF' }}>{(feed.name || 'A').trim().charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontFamily: w[800], fontSize: 15, lineHeight: 23.25, color: '#FFFFFF' }}>{feed.name || trackLabel}</Text>
            <Text style={{ fontFamily: w[800], fontSize: 13.5, lineHeight: 20.9, letterSpacing: 0.135, color: '#FC5305', marginTop: 2 }}>{sub}</Text>
            <Text numberOfLines={1} style={{ fontFamily: w[400], fontSize: 12, lineHeight: 18.6, color: '#94A3B8', marginTop: 2 }}>
              {session?.user.email || ''}
            </Text>
          </View>
          <View style={s.dGo}>
            <Glyph name="chevron" size={16} color="#C3D1E6" sw={2.2} />
          </View>
        </Pressable>
        <View style={s.dStats}>
          {stat('Referred', String(k.referred || 0), 'chain')}
          {stat('Carriers', String(k.carriers || 0), 'chain')}
          {stat('Clearing', money2(tt.accrued || 0), 'earnings')}
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: 8, paddingHorizontal: 10, gap: 2 }}>
          {nav.map(([id, label, icon]) => item(id, icon, label, tab === id, () => to(id)))}
        </ScrollView>
        <View style={[s.dFoot, { paddingBottom: 6 + insets.bottom }]}>
          {item('_out', 'logout', 'Sign out', false, () => {
            signOut();
          })}
          <Text style={{ fontFamily: w[600], fontSize: 10, lineHeight: 15.5, letterSpacing: 0.2, color: '#475569', textAlign: 'center', marginTop: 9 }}>
            loadboot.com · The Operating System for Trucking
          </Text>
        </View>
      </Animated.View>
    </Modal>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1 },
  topLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  burger: { width: 44, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginLeft: -4 },
  iconBtn: { width: 44, height: 44, borderRadius: 13, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  bellBadge: {
    position: 'absolute',
    top: -5,
    right: -5,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 3,
    borderRadius: 9,
    borderWidth: 2,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBadgeT: { fontFamily: w[800], fontSize: 10.56, lineHeight: 12, color: '#FFFFFF' },
  ghostSm: { minHeight: 44, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  nRow: { paddingVertical: 10, paddingHorizontal: 14, borderBottomWidth: 1, borderRadius: 8, minHeight: 44 },
  tabbar: { flexDirection: 'row', justifyContent: 'space-around', paddingTop: 7, paddingHorizontal: 4, borderTopWidth: 1, boxShadow: '0px -10px 30px -20px rgba(2,6,23,0.45)' },
  tab: { flex: 1, minWidth: 0, minHeight: 44, alignItems: 'center', gap: 3, paddingVertical: 6, paddingHorizontal: 4, borderRadius: 12 },
  drawer: { position: 'absolute', top: 0, bottom: 0, left: 0, backgroundColor: '#0B1220', paddingBottom: 12, boxShadow: '24px 0px 60px -30px rgba(2,6,23,0.8)' },
  dHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingTop: 12,
    paddingHorizontal: 18,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  dGo: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  dAva: { width: 52, height: 52, borderRadius: 26, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  dStats: { flexDirection: 'row', gap: 8, marginHorizontal: 12, marginTop: 12, marginBottom: 4 },
  dStat: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  dItem: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 12, minHeight: 44 },
  dItemT: { fontFamily: w[700], fontSize: 14, color: '#E2E8F0' },
  dFoot: { paddingTop: 10, paddingHorizontal: 14, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)' },
});
