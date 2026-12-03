// The carrier portal's frame: top bar, side drawer, bottom bar with the raised Post
// button. A native copy of the shell in app/carrier/app.js (:2641–2812) at phone width.
import * as Haptics from 'expo-haptics';
import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Grad, Icon, money } from '@/components/cp';
import { LiveChatLauncher } from '@/components/live-chat';
import { WaSupport } from '@/components/wa-support';
import { useAuth } from '@/lib/auth';
import { rpc, useCarrier } from '@/lib/carrier';
import { useCp, w } from '@/theme/cp';
import { setThemeMode } from '@/theme/tokens';

type Kpis = { active_trips?: number; delivered_this_week?: number; revenue_this_week?: number };
const badgeText = (n: number) => String(n > 9 ? '9+' : n);

/** .cp-top */
/** `above` = height of the demo/training strip drawn over the bar (it already covers the status-bar inset) */
export function TopBar({ onMenu, above = 0 }: { onMenu: () => void; above?: number }) {
  const { p, dark } = useCp();
  const insets = useSafeAreaInsets();
  const { title, unread, go, ov } = useCarrier();
  const { session, signOut } = useAuth();
  const [menu, setMenu] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const mail = session?.user.email || '';
  const iconBtn = [s.iconBtn, { backgroundColor: p.iconBtn, borderColor: p.line }];

  return (
    <View style={[s.top, { paddingTop: 12 + (above ? 0 : insets.top), backgroundColor: p.topBg, borderBottomColor: p.line }]}>
      <View style={s.topLeft}>
        <Pressable onPress={onMenu} accessibilityRole="button" accessibilityLabel="Menu" style={s.burger}>
          <Icon name="menu" size={24} color={p.ink} />
        </Pressable>
        <Text numberOfLines={1} accessibilityRole="header" style={{ flexShrink: 1, fontFamily: w[700], fontSize: 17.6, lineHeight: 20.8, letterSpacing: -0.352, color: p.ink }}>
          {title}
        </Text>
      </View>
      <View style={s.topRight}>
        <Pressable onPress={() => setThemeMode(dark ? 'off' : 'on')} accessibilityRole="button" accessibilityLabel={dark ? 'Switch to light mode' : 'Switch to dark mode'} style={iconBtn}>
          <Text style={{ fontSize: 16.8 }}>{dark ? '☀️' : '🌙'}</Text>
        </Pressable>
        <Pressable onPress={() => go('notifications')} accessibilityRole="button" accessibilityLabel="Notifications" style={iconBtn}>
          <Icon name="bell" size={20} color={p.iconBtnInk} />
          {unread > 0 ? (
            <View style={[s.bellBadge, { borderColor: p.bellRing }]}>
              <Text style={s.bellBadgeT}>{badgeText(unread)}</Text>
            </View>
          ) : null}
        </Pressable>
        <Pressable onPress={() => setMenu(true)} accessibilityRole="button" accessibilityLabel="Account menu" style={s.avatar}>
          <Grad colors={['#0883F7', '#1D4ED8']} angle={135} />
          <Text style={{ fontFamily: w[800], fontSize: 15, color: '#FFFFFF' }}>{(mail || '?').trim().charAt(0).toUpperCase()}</Text>
        </Pressable>
        <WaSupport />
        <LiveChatLauncher style={dark ? undefined : iconBtn} color={dark ? undefined : p.iconBtnInk} />
      </View>

      {/* avatar dropdown (.cp-menu): identity + Account & settings + Documents + Sign out */}
      <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenu(false)}>
        <Pressable style={{ flex: 1 }} onPress={() => setMenu(false)}>
          <View
            style={[
              s.menu,
              { top: (above || insets.top) + 12 + 46, backgroundColor: dark ? '#111C31' : '#FFFFFF', borderColor: dark ? 'rgba(255,255,255,0.09)' : '#E2E8F0' },
            ]}>
            <View style={[s.menuId, { borderBottomColor: dark ? 'rgba(255,255,255,0.07)' : '#F1F5F9' }]}>
              <Text style={{ fontFamily: w[800], fontSize: 15.2, color: p.ink }}>{ov.carrier || 'Carrier account'}</Text>
              <Text style={{ fontFamily: w[400], fontSize: 12.8, color: dark ? '#8EA2C3' : '#64748B' }}>{mail}</Text>
            </View>
            {(
              [
                ['user', 'Account & settings', () => go('account')],
                ['docs', 'Documents', () => go('documents')],
              ] as [string, string, () => void][]
            ).map(([ic, label, run]) => (
              <Pressable
                key={label}
                onPress={() => {
                  setMenu(false);
                  run();
                }}
                style={s.menuItem}>
                <Icon name={ic} size={16} color={dark ? '#EAF1FB' : '#10223B'} />
                <Text style={{ fontFamily: w[600], fontSize: 16, color: dark ? '#EAF1FB' : '#10223B' }}>{label}</Text>
              </Pressable>
            ))}
            <Pressable
              disabled={leaving}
              onPress={async () => {
                setLeaving(true);
                await signOut();
              }}
              style={s.menuItem}>
              <Icon name="logout" size={16} color={dark ? '#F87171' : '#DC2626'} />
              <Text style={{ fontFamily: w[600], fontSize: 16, color: dark ? '#F87171' : '#DC2626' }}>{leaving ? 'Signing out…' : 'Sign out'}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

/** .cp-tabbar — four shortcuts with the raised centre Post button (owner) or five tabs (driver) */
export function BottomBar({ onPost }: { onPost: () => void }) {
  const { p } = useCp();
  const insets = useSafeAreaInsets();
  const { nav, tabbar, tab, go, drv, unread, offers } = useCarrier();
  const items = tabbar.map((id) => nav.find((n) => n[0] === id)!).filter(Boolean);
  const kids: ReactNode[] = items.map(([id, label, icon]) => {
    const on = id === tab;
    const n = id === 'notifications' ? unread : id === 'loads' && !drv ? offers : 0;
    return (
      <Pressable
        key={id}
        onPress={() => go(id)}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        accessibilityLabel={n > 0 ? `${label}, ${n} ${id === 'loads' ? 'open booking requests' : 'unread'}` : label}
        style={({ pressed }) => [s.tab, on && { backgroundColor: p.tabOnBg }, pressed && { transform: [{ scale: 0.94 }] }]}>
        <View style={on ? { transform: [{ translateY: -1 }] } : null}>
          <Icon name={icon} size={22} color={on ? p.tabOn : p.tabInk} sw={on ? 2.35 : 1.8} />
        </View>
        <Text numberOfLines={1} style={{ fontFamily: on ? w[800] : w[700], fontSize: 10.24, lineHeight: 15.87, letterSpacing: 0.123, color: on ? p.tabOn : p.tabInk }}>
          {label}
        </Text>
        {n > 0 ? (
          <View style={[s.tabBadge, { borderColor: p.tabRing }]}>
            <Text style={s.tabBadgeT}>{badgeText(n)}</Text>
          </View>
        ) : null}
      </Pressable>
    );
  });
  if (!drv) {
    kids.splice(
      Math.ceil(kids.length / 2),
      0,
      <Pressable
        key="fab"
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          onPost();
        }}
        accessibilityRole="button"
        accessibilityLabel="Post your truck availability"
        style={({ pressed }) => [s.tab, pressed && { transform: [{ scale: 0.94 }] }]}>
        <View style={[s.fab, { borderColor: p.tabRing }]}>
          <Grad colors={['#3AA0FF', '#0883F7', '#0568CD']} stops={[0, 0.48, 1]} />
          <View>
            <Icon name="plus" size={24} color="#FFFFFF" />
          </View>
        </View>
        <Text style={{ fontFamily: w[700], fontSize: 10.24, lineHeight: 12.29, letterSpacing: 0.123, color: p.fabLabel, includeFontPadding: false }}>Post</Text>
      </Pressable>,
    );
  }
  return (
    <View accessibilityRole="tablist" style={[s.tabbar, { backgroundColor: p.tabBg, borderTopColor: p.tabEdge, paddingBottom: 7 + insets.bottom }]}>
      {kids}
    </View>
  );
}

/** .cpx-drawer — profile, week numbers, the whole menu, sign out, the big availability button */
export function Drawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const W = Math.min(320, width * 0.84);
  const { nav, tab, go, ov, drv, unread, online, toggleOnline } = useCarrier();
  const { session, signOut } = useAuth();
  const [shown, setShown] = useState(false);
  const [t] = useState(() => new Animated.Value(0));
  const [rating, setRating] = useState('New — no ratings yet');
  const [k, setK] = useState<Kpis | null>(null);
  const [busy, setBusy] = useState(false);
  const isDriver = !!drv;

  if (open && !shown) setShown(true); // mount first, then slide in
  useEffect(() => {
    const ease = Easing.bezier(0.2, 0.8, 0.2, 1);
    if (!open) {
      Animated.timing(t, { toValue: 0, duration: 220, easing: ease, useNativeDriver: true }).start(() => setShown(false));
      return;
    }
    Animated.timing(t, { toValue: 1, duration: 220, easing: ease, useNativeDriver: true }).start();
    rpc<{ avg?: number | null; count?: number }>('cc_my_rating')
      .then((r) => {
        if (r && r.avg != null) setRating('★ ' + r.avg + '  (' + (r.count || 0) + ')');
      })
      .catch(() => {});
    if (!isDriver)
      rpc<{ kpis?: Kpis }>('cc_carrier_dashboard')
        .then((d) => setK(d?.kpis || {}))
        .catch(() => {});
  }, [open, t, isDriver]);

  const to = (id: string) => {
    onClose();
    go(id);
  };
  const on = online !== false;
  const item = (key: string, icon: string, label: string, active: boolean, run: () => void, tail?: ReactNode) => (
    <Pressable key={key} onPress={run} accessibilityRole="button" style={({ pressed }) => [s.dItem, (active || pressed) && { backgroundColor: 'rgba(255,255,255,0.07)' }]}>
      <Icon name={icon} size={20} color="#94A3B8" />
      <Text style={s.dItemT}>{label}</Text>
      {tail}
    </Pressable>
  );
  const stat = (label: string, value: string, goto: string) => (
    <Pressable onPress={() => to(goto)} style={[s.dStat, { width: (W - 24 - 7) / 2 }]}>
      <Text style={{ fontFamily: w[800], fontSize: 14, color: '#FFFFFF' }}>{value}</Text>
      <Text style={{ fontFamily: w[700], fontSize: 8.5, lineHeight: 11.05, letterSpacing: 0.17, color: '#94A3B8' }}>{label.toUpperCase()}</Text>
    </Pressable>
  );

  return (
    <Modal visible={shown} transparent statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(2,6,23,0.55)', opacity: t }]}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close menu" />
      </Animated.View>
      <Animated.View
        style={[s.drawer, { width: W, paddingTop: 18 + insets.top, transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [-W * 1.02, 0] }) }] }]}>
        <Pressable onPress={() => to('account')} style={({ pressed }) => [s.dHead, pressed && { backgroundColor: 'rgba(255,255,255,0.04)' }]}>
          <View>
            <View style={s.dAva}>
              <Grad colors={['#0883F7', '#1D4ED8']} angle={135} />
              <Text style={{ fontFamily: w[800], fontSize: 20, color: '#FFFFFF' }}>{(ov.carrier || 'C').trim().charAt(0).toUpperCase()}</Text>
            </View>
            <View style={[s.dDot, { backgroundColor: on ? '#22C55E' : '#64748B' }]} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontFamily: w[800], fontSize: 15, lineHeight: 23.25, color: '#FFFFFF' }}>{ov.carrier || 'Carrier'}</Text>
            <Text style={{ fontFamily: w[800], fontSize: 13.5, lineHeight: 20.9, letterSpacing: 0.135, color: '#FC5305', marginTop: 2 }}>{rating}</Text>
            <Text numberOfLines={1} style={{ fontFamily: w[400], fontSize: 12, lineHeight: 18.6, color: '#94A3B8', marginTop: 2 }}>
              {session?.user.email || ''}
            </Text>
          </View>
          <Text style={{ fontFamily: w[600], fontSize: 28, lineHeight: 28, color: '#64748B', paddingLeft: 4 }}>›</Text>
        </Pressable>

        <View style={s.dStats}>
          {stat('Active trips', k ? String(k.active_trips ?? 0) : '—', 'trips')}
          {stat('Delivered · week', k ? String(k.delivered_this_week ?? 0) : '—', 'trips')}
          {stat('Revenue · week', k ? money(k.revenue_this_week ?? 0) : '—', 'finance')}
        </View>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: 8, paddingHorizontal: 10, gap: 2 }}>
          {nav.map(([id, label, icon]) =>
            item(id, icon, label, tab === id, () => to(id), id === 'documents' && !ov.compliance_ok ? <Text style={s.dPill}>Action needed</Text> : null),
          )}
          {item('_notif', 'bell', 'Notifications', tab === 'notifications', () => to('notifications'), unread > 0 ? <Text style={s.dBadge}>{badgeText(unread)}</Text> : null)}
          {item('_set', 'cog', 'Settings', tab === 'settings', () => to('settings'))}
        </ScrollView>

        <View style={[s.dFoot, { paddingBottom: 6 + insets.bottom }]}>
          {item('_out', 'logout', 'Sign out', false, () => {
            signOut();
          })}
          <Pressable
            disabled={busy}
            onPress={async () => {
              setBusy(true);
              await toggleOnline();
              setBusy(false);
            }}
            accessibilityRole="button"
            style={[s.dCta, on ? { backgroundColor: '#FC5305', boxShadow: '0px 12px 28px -12px rgba(252,83,5,0.65)' } : { borderWidth: 1.5, borderColor: 'rgba(220,38,38,0.5)' }]}>
            <Text style={{ fontFamily: w[800], fontSize: 14.5, letterSpacing: 0.145, color: on ? '#FFFFFF' : '#FCA5A5', textAlign: 'center' }}>
              {busy ? 'Updating…' : on ? '● Online — receiving load offers' : 'Go online — start receiving loads'}
            </Text>
          </Pressable>
          <Text style={{ fontFamily: w[600], fontSize: 10, lineHeight: 15.5, letterSpacing: 0.2, color: '#475569', textAlign: 'center', marginTop: 9 }}>
            loadboot.com · The Operating System for Trucking
          </Text>
        </View>
      </Animated.View>
    </Modal>
  );
}

// Pages that have not been copied into the native app yet. This goes away tab by tab.
export function notYet(what: string) {
  Alert.alert(what, 'This part is still being moved into the new app. For now, please use it at loadboot.com/app in your browser.');
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1 },
  topLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  burger: { width: 36, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  iconBtn: { width: 38, height: 44, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  bellBadge: { position: 'absolute', top: -5, right: -5, minWidth: 17, height: 17, paddingHorizontal: 3, borderRadius: 9, borderWidth: 2, backgroundColor: '#DC2626', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 2px 7px -1px rgba(220,38,38,0.55)' },
  bellBadgeT: { fontFamily: w[800], fontSize: 10.56, lineHeight: 12, color: '#FFFFFF' },
  avatar: { width: 38, height: 38, borderRadius: 19, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  menu: { position: 'absolute', right: 16, minWidth: 240, borderWidth: 1, borderRadius: 14, padding: 8, boxShadow: '0px 24px 60px -20px rgba(15,23,42,0.35)' },
  menuId: { paddingTop: 10, paddingHorizontal: 12, paddingBottom: 12, borderBottomWidth: 1, marginBottom: 6 },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 10 },

  tabbar: { flexDirection: 'row', justifyContent: 'space-around', paddingTop: 7, paddingHorizontal: 4, borderTopWidth: 1, boxShadow: '0px -10px 30px -20px rgba(2,6,23,0.45)' },
  tab: { flex: 1, minWidth: 0, alignItems: 'center', gap: 3, paddingVertical: 6, paddingHorizontal: 4, borderRadius: 12 },
  tabBadge: { position: 'absolute', top: 1, left: '50%', marginLeft: 2, minWidth: 17, height: 17, paddingHorizontal: 3, borderRadius: 99, borderWidth: 2, backgroundColor: '#FC5305', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 2px 6px -2px rgba(252,83,5,0.7)' },
  tabBadgeT: { fontSize: 10, lineHeight: 13, fontWeight: '800', color: '#FFFFFF' },
  fab: { width: 52, height: 52, borderRadius: 26, borderWidth: 3, marginTop: -26, marginBottom: -3, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 10px 20px -8px rgba(8,131,247,0.75), 0px 2px 5px -1px rgba(2,6,23,0.28)' },

  drawer: { position: 'absolute', top: 0, bottom: 0, left: 0, backgroundColor: '#0B1220', paddingBottom: 12, boxShadow: '24px 0px 60px -30px rgba(2,6,23,0.8)' },
  dHead: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingTop: 12, paddingHorizontal: 18, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)' },
  dAva: { width: 52, height: 52, borderRadius: 26, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  dDot: { position: 'absolute', right: -1, bottom: -1, width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: '#0B1220' },
  dStats: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingTop: 12, paddingHorizontal: 12, paddingBottom: 4 },
  dStat: { alignItems: 'center', gap: 2, paddingVertical: 9, paddingHorizontal: 6, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)', backgroundColor: 'rgba(255,255,255,0.06)' },
  dItem: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 12, minHeight: 44 },
  dItemT: { fontFamily: w[700], fontSize: 14, color: '#E2E8F0' },
  dPill: { marginLeft: 'auto', fontFamily: w[800], fontSize: 9.5, color: '#FBBF24', backgroundColor: 'rgba(217,119,6,0.2)', paddingVertical: 3, paddingHorizontal: 8, borderRadius: 99, overflow: 'hidden' },
  dBadge: { marginLeft: 'auto', fontFamily: w[800], fontSize: 11, color: '#FFFFFF', backgroundColor: '#DC2626', paddingVertical: 2, paddingHorizontal: 8, borderRadius: 99, overflow: 'hidden' },
  dFoot: { paddingTop: 10, paddingHorizontal: 14, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)' },
  dCta: { marginTop: 8, paddingVertical: 15, paddingHorizontal: 12, borderRadius: 14 },
});
