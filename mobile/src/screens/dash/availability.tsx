// Daily truck availability card — a native copy of renderAvailabilityCard() in
// app/carrier/availability.js (:37) as the Dashboard mounts it (app/carrier/app.js :4127-4141).
// Same five states, same words, same buttons. "✓ Still available today" is a real server call;
// the buttons that open the web's truck-posting form (not built natively yet) go to `onPost`.
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { CpBtn, RowS, RowT } from '@/components/cp';
import { tourRefFor } from '@/lib/tour-targets';
import { onFleetSaved, openDriverForm, openTruckForm } from '@/lib/fleet-forms';
import { toast } from '@/components/toast';
import { notYet } from '@/components/shell';
import { onPosted } from '@/lib/post-truck';
import { onboardingDone } from '@/lib/account';
import { rpc, useCarrier } from '@/lib/carrier';
import { DeepTarget } from '@/lib/deep';
import { peekRpc, rpcCached } from '@/lib/rcache';
import { useCp, w } from '@/theme/cp';

export const AVAIL_RULE = 'Your dedicated LoadBoot dispatcher works your loads only while an availability post is confirmed within the last 24 hours. Posts expire daily — confirm every morning, or post the backhaul the moment you are booked.';

/** fleetGap() :14 */
export function fleetGap(status: any): string | null {
  const s = status || {};
  if (s.has_truck === false && s.has_driver === false) return 'truck and driver';
  if (s.has_truck === false) return 'truck';
  if (s.has_driver === false) return 'driver';
  return null;
}

/** agoText() :22 */
function agoText(hours: number | null | undefined) {
  if (hours == null) return '';
  if (hours < 1) return 'just now';
  if (hours < 24) return hours + 'h ago';
  const d = Math.floor(hours / 24);
  return d + ' day' + (d === 1 ? '' : 's') + ' ago';
}

export type AvailabilityCardProps = {
  /** 'board' only adds the 12px space under the card (Load Board, app.js :4727) */
  variant?: 'dashboard' | 'board';
  /** the object from cc_my_availability_status(); leave it out and the card reads it itself */
  status?: any;
  /** opens the truck-posting form: mode is 'empty' or 'backhaul'; row is the posting to reopen (reactivate) */
  onPost?: (mode: string, row?: any) => void;
  /** "Available again"; without it the web falls back to onPost('empty') */
  onReactivate?: () => void;
  /** "+ Add truck" / "+ Add driver" (web: #fleet/add-truck, #fleet/add-driver); default opens the Fleet tab */
  onFleet?: (which: 'truck' | 'driver') => void;
  /** after "✓ Still available today" succeeded (web: loadDashboard()) */
  onChanged?: () => void;
};

type Act = { title: string; ghost?: boolean; disabled?: boolean; onPress: () => void };

export function AvailabilityCard({ variant = 'dashboard', status, onPost, onReactivate, onFleet, onChanged }: AvailabilityCardProps) {
  const { p, x } = useCp();
  const { go, ov } = useCarrier();
  const [own, setOwn] = useState<any>(() => peekRpc('cc_my_availability_status') ?? null);
  const [busy, setBusy] = useState(false);

  const read = useCallback(() => {
    rpcCached('cc_my_availability_status').then((v) => setOwn(v || null), () => setOwn(null));
  }, []);
  useEffect(() => {
    if (status === undefined) read();
  }, [status, read]);
  // a post made from the form (which opens over this screen) redraws the card
  useEffect(() => (status === undefined ? onPosted(read) : undefined), [status, read]);
  useEffect(() => (status === undefined ? onFleetSaved(read) : undefined), [status, read]);

  const s = status === undefined ? own : status;
  if (!s) return null; // app.js :4130 — no status, no card

  const post = (mode: string, label: string) => (onPost ? onPost(mode) : notYet(label));
  // goFleet(which) in availability.js → #fleet/add-truck: the form itself opens (the Fleet page is not built yet)
  const fleet = (which: 'truck' | 'driver') => (onFleet ? onFleet(which) : which === 'truck' ? openTruckForm(null) : openDriverForm(null));

  // onConfirm in app.js :4134
  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const ps = await rpc<any>('cc_my_truck_postings');
      const liveRows = (ps || []).filter((r: any) => r.is_live && r.status !== 'paused');
      if (!liveRows.length) {
        go('loads');
        return;
      }
      for (const r of liveRows) await rpc('cc_confirm_truck_posting', { p_id: r.id });
      toast('Confirmed for today — your dispatcher is working it.', 'success', '✓ Still available');
      if (status === undefined) read();
      onChanged?.();
    } catch (e) {
      toast((e as Error)?.message || 'Could not confirm.', 'urgent', 'Not confirmed');
    } finally {
      setBusy(false);
    }
  };

  const gap = fleetGap(s);
  const live = Number(s.live || 0);
  const fresh = Number(s.fresh || 0);
  const hrs: number | null | undefined = s.hours_since_confirm;

  let tone: { c: string; bg: string; label: string };
  let title: string;
  let body: string;
  let actions: (Act | null)[];
  if (gap) {
    tone = { c: '#FC5305', bg: 'rgba(252,83,5,0.08)', label: 'Setup needed' };
    title = 'Post your availability — add your ' + gap + ' first';
    body = 'We post trucks, not accounts. Add at least one truck and one driver under Fleet, then post where the truck is today.';
    actions = [
      s.has_truck === false ? { title: '+ Add truck', onPress: () => fleet('truck') } : null,
      s.has_driver === false ? { title: '+ Add driver', ghost: s.has_truck === false, onPress: () => fleet('driver') } : null,
    ];
  } else if (fresh > 0) {
    tone = { c: x('ok', '#4ade80'), bg: 'rgba(74,222,128,0.07)', label: 'Dispatcher working your loads' };
    title = fresh + ' truck' + (fresh === 1 ? '' : 's') + ' posted · confirmed ' + agoText(hrs);
    body = 'Your dispatcher is sourcing against this post right now. It expires ' + (hrs != null ? 'in ' + Math.max(0, 24 - hrs) + 'h' : 'in 24h') + ' — confirm again tomorrow morning, or post the backhaul as soon as you are booked.';
    if (Number(s.paused || 0) > 0) body += ' ' + s.paused + ' other truck' + (Number(s.paused) === 1 ? ' is' : 's are') + ' switched off.';
    actions = [
      { title: '+ Post another truck', onPress: () => post('empty', '+ Post another truck') },
      { title: 'Booked — post backhaul', ghost: true, onPress: () => post('backhaul', 'Booked — post backhaul') },
    ];
  } else if (Number(s.paused || 0) > 0 && live === 0) {
    // The carrier switched the truck off themselves — say that, not "you forgot to post".
    const np = Number(s.paused || 0);
    tone = { c: x('ink3', '#94a3b8'), bg: 'rgba(148,163,184,0.08)', label: 'You marked it not available' };
    title = np + ' truck' + (np === 1 ? '' : 's') + ' switched off — dispatcher stopped';
    body = 'Nothing is being sourced for you right now, by your own choice. When the truck frees up, tap Available: everything you posted last time comes back, and you only enter today’s dates.';
    actions = [
      { title: 'Available again', onPress: () => (onReactivate ? onReactivate() : post('empty', 'Available again')) },
      { title: 'Booked — post backhaul', ghost: true, onPress: () => post('backhaul', 'Booked — post backhaul') },
    ];
  } else if (live > 0) {
    tone = { c: x('gold', '#fbbf24'), bg: 'rgba(251,191,36,0.08)', label: 'Confirm today' };
    title = 'Your post is ' + (hrs != null ? hrs + ' hours' : 'a day') + ' old — still right?';
    body = 'Until you confirm, your dedicated dispatcher is paused on your loads. One tap if the truck is still there; update it if it moved.';
    actions = [
      { title: '✓ Still available today', disabled: busy, onPress: confirm },
      { title: 'Truck moved — update', ghost: true, onPress: () => post('empty', 'Truck moved — update') },
    ];
  } else {
    tone = { c: '#FC5305', bg: 'rgba(252,83,5,0.08)', label: 'Dispatcher paused' };
    title = 'No availability posted today';
    body = 'Your dedicated dispatcher is not working your loads right now — we only source for trucks we know are free. Tell us where the truck is (30 seconds), or where it delivers if you are booked and need a backhaul.';
    actions = [
      { title: '+ Post availability', onPress: () => post('empty', '+ Post availability') },
      { title: 'Booked — need a backhaul', ghost: true, onPress: () => post('backhaul', 'Booked — need a backhaul') },
    ];
  }

  // "Setup needed" (no truck / no driver yet) waits until the onboarding steps are done: one thing at a time.
  if (gap && !onboardingDone(ov)) return null;

  // LB_DEEP dashboard/loads 'availability' (bl_disp_0409: the Dispatcher tab's blockers land here)
  return (
    <DeepTarget tab={variant === 'board' ? 'loads' : 'dashboard'} ids={variant === 'board' ? ['availability'] : ['availability', 'avail', 'post-availability']} open={['post-availability']} onOpen={() => post('empty', '+ Post availability')} style={variant === 'board' ? { marginBottom: 12 } : null}>
    <View
      ref={tourRefFor('avail')}
      collapsable={false}
      style={[
        { borderRadius: 18, borderWidth: 1, borderColor: p.line, borderLeftWidth: 4, borderLeftColor: tone.c, backgroundColor: tone.bg, padding: 18, overflow: 'hidden' },
      ]}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 260 }}>
          <RowS style={{ marginTop: 0, color: tone.c, fontFamily: w[800], letterSpacing: 0.23, textTransform: 'uppercase', fontSize: 11.52, lineHeight: 17.86 }}>{tone.label}</RowS>
          <RowT style={{ marginTop: 2 }}>{title}</RowT>
          <RowS style={{ marginTop: 4, lineHeight: 18.72 }}>{body}</RowS>
        </View>
        {/* native-only polish (owner, 3 Dec 2026): two equal full-width buttons, the main one in the card's own colour */}
        <View style={{ alignSelf: 'stretch', width: '100%', gap: 8, marginTop: 2 }}>
          {actions.map((a) =>
            a ? (
              <CpBtn
                key={a.title}
                title={a.title}
                ghost={a.ghost}
                disabled={a.disabled}
                onPress={a.onPress}
                fill={a.ghost ? undefined : ['#0883F7', '#0A6FD6']}
                shadow="0px 12px 24px -12px rgba(8,131,247,0.8)"
                style={{ alignSelf: 'stretch', minHeight: 48, borderRadius: 14 }}
              />
            ) : null,
          )}
        </View>
      </View>
      <RowS style={{ marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: 'rgba(148,163,184,0.18)', color: x('ink3', '#94a3b8'), lineHeight: 18.72 }}>
        <Text style={{ fontFamily: w[800], color: x('ink2', '#cbd5e1') }}>The rule: </Text>
        {AVAIL_RULE}
      </RowS>
    </View>
    </DeepTarget>
  );
}

export default AvailabilityCard;
