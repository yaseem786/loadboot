// Safety — the native copy of loadSafety() in app/carrier/app.js (:9349) and its "Report a problem — this trip" sheet
// (openIncidentSheet :9291): "Call 911" + "24/7 Dispatch support", the "Emergency on a trip?" card tied to the first
// active trip, "My reports", "My emergency contacts" (call / remove / add) and the "Safety centre" links.
// Same words, same server calls: cc_pocket_trips(30), cc_my_trip_incidents(null), cc_emergency_contacts,
// cc_emergency_contact_add / _delete, cc_report_trip_incident (live location required, proof per kind), proof
// uploaded to the documents bucket under other/ exactly like the web's uploadDocument(f, 'other').
// Different from the web on purpose: the Account card look with one navy icon tile per card (as Support and Market
// Rates); proof is picked with the app's file / camera box; the status pills get lighter text in dark theme (the web
// keeps its light-theme colours there and they barely read); the remove question is the app's Confirm dialog; each
// "What happened?" kind shows its label above its proof note (the web's button CSS squeezes them side by side); a report's
// status pill sits under its date in both themes (the web does that only in dark).
// The three reads go into state, not a bare peekRpc() in the body: the React Compiler (app.json reactCompiler)
// memoises a call whose arguments never change, so the screen kept showing the first, empty answer.
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { Grad } from '@/components/cp';
import { Sheet } from '@/components/cpx';
import { Glyph } from '@/components/glyph';
import { FadeIn, Skel } from '@/components/skeleton';
import { rpc, useCarrier } from '@/lib/carrier';
import { uploadDocument, type Picked } from '@/lib/documents';
import { errMsg, fileProblem } from '@/lib/my-loads';
import { hydrate, peekRpc, rpcCached } from '@/lib/rcache';
import { ABtn, ACard, AInput, ARow, ARs, Confirm, useAx } from '@/screens/account/kit';
import { FileBox } from '@/screens/documents';
import { useCp, w } from '@/theme/cp';

const TRIPS: [string, Record<string, unknown>] = ['cc_pocket_trips', { p_limit: 30 }];
const INC: [string, Record<string, unknown>] = ['cc_my_trip_incidents', { p_trip: null }];
const CON: [string, Record<string, unknown>] = ['cc_emergency_contacts', {}];
// bl_drv_0635: contacts are per person; the owner also reads (never edits) what each of his drivers added
const DCON: [string, Record<string, unknown>] = ['cc_driver_emergency_contacts', {}];
const ACTIVE = ['dispatched', 'in_transit', 'at_pickup', 'loaded'];
const SITE = 'https://loadboot.com';
const RED = '#dc2626';

/** INCIDENT_TYPES (:9283) — key, label, proof note, proof required */
const INCIDENT_TYPES: [string, string, string, boolean][] = [
  ['accident', 'Accident / collision', 'Proof required: scene + vehicle photos.', true],
  ['breakdown', 'Breakdown / tire', 'Proof required: photo of the truck where it sits.', true],
  ['medical', 'Medical emergency', 'Call 911 first. Proof optional.', false],
  ['security', 'Theft / security threat', 'Proof required: photos; add police report # in the note.', true],
  ['unsafe_facility', 'Unsafe facility', 'Proof required: facility/condition photos.', true],
  ['other', 'Other urgent issue', 'Proof recommended.', false],
];
const NEEDS: [string, string][] = [['reschedule', 'Reschedule delivery'], ['help', 'Immediate help'], ['both', 'Both']];

/** stTxt — words, light text, background; the second text colour is for dark theme */
const ST: Record<string, [string, string, string, string]> = {
  open: ['⏳ Sent — Dispatch verifying', '#92400e', 'rgba(217,119,6,.12)', '#fbbf24'],
  acknowledged: ['✓ Dispatch responding', '#1e40af', 'rgba(8,131,247,.1)', '#93c5fd'],
  reschedule_approved: ['✓ Rescheduled — no penalty', '#15803d', 'rgba(22,163,74,.12)', '#4ade80'],
  resolved: ['✓ Resolved', '#475569', 'rgba(100,116,139,.12)', '#cbd5e1'],
};

const LINKS: [string, string, string][] = [
  ['Emergency & Rescheduling Policy', 'Verified emergency = reschedule with zero penalty — the full process', '/emergency-rescheduling-policy.html'],
  ['Detention, TONU & Layover pay', 'Your accessorial rights — enforced from the signed rate con', '/detention-pay-policy.html'],
  ['How to read a rate confirmation', 'Every clause explained in plain language', '/how-to-read-a-rate-confirmation.html'],
  ['Carrier guides & resources', 'Practical guides for running safe and getting paid', '/resources.html'],
];

const open = (url: string) => Linking.openURL(url).catch(() => {});

export default function Safety() {
  const [round, setRound] = useState(0);
  const [pulling, setPulling] = useState(false);
  const [sheet, setSheet] = useState<any | null>(null);
  const { drv } = useCarrier();
  // the kept answers go into state: a bare peekRpc() in the body would be memoised once by the React Compiler
  const peek = () => ({ trips: peekRpc<any[]>(TRIPS[0], TRIPS[1]), incidents: peekRpc<any[]>(INC[0], INC[1]), contacts: peekRpc<any[]>(CON[0], CON[1]), drvContacts: drv ? [] : peekRpc<any[]>(DCON[0], DCON[1]) });
  const [d, setD] = useState(peek);
  const load = async () => {
    setD(peek()); // kept answers draw at once
    // the web swallows each read's failure and draws what it has (try/catch per read)
    await Promise.all((drv ? [TRIPS, INC, CON] : [TRIPS, INC, CON, DCON]).map(([n, a]) => rpcCached(n, a).catch(() => null)));
    setD(peek());
    setRound((n) => n + 1);
    setPulling(false);
  };
  useEffect(() => {
    hydrate().then(load);
    // one read when the screen opens; pull-to-refresh reads again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { trips, incidents, contacts, drvContacts } = d;
  const trip = (trips || []).find((t) => ACTIVE.includes(String(t.status || '').toLowerCase())) || null;
  return (
    <ScrollView
      contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 3, paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={pulling}
          onRefresh={() => {
            setPulling(true);
            hydrate().then(load);
          }}
        />
      }>
      <CallRow />
      <SosCard trip={trip} loading={trips === undefined} onReport={() => setSheet(trip)} />
      {incidents && incidents.length ? <Reports rows={incidents} round={round} /> : null}
      <Contacts rows={contacts} round={round} onChanged={load} />
      {drvContacts && drvContacts.length ? <DriverContacts rows={drvContacts} /> : null}
      <Centre />
      {sheet ? <IncidentSheet trip={sheet} onClose={() => setSheet(null)} onDone={load} /> : null}
    </ScrollView>
  );
}

/** callRow — "Call 911" (red) + "24/7 Dispatch support" (ghost → /contact.html) */
function CallRow() {
  const a = useAx();
  const btn = (label: string, onPress: () => void, red?: boolean) => (
    <Pressable
      accessibilityRole="link"
      onPress={onPress}
      style={({ pressed }) => ({ flex: 1, minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12, paddingHorizontal: 10, borderWidth: red ? 0 : 1, borderColor: a.line, backgroundColor: red ? RED : 'transparent', opacity: pressed ? 0.85 : 1 })}>
      {red ? <Glyph name="phone" size={15} color="#FFFFFF" /> : null}
      <Text style={{ fontFamily: w[700], fontSize: 14, color: red ? '#FFFFFF' : a.ink }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
      {btn('Call 911', () => open('tel:911'), true)}
      {btn('24/7 Dispatch support', () => open(SITE + '/contact.html'))}
    </View>
  );
}

/** sosCard — "Emergency on a trip?" on the hero background */
function SosCard({ trip, loading, onReport }: { trip: any | null; loading: boolean; onReport: () => void }) {
  const { p, dark, x } = useCp();
  const ink = dark ? '#FFFFFF' : x('ink', '#fff');
  const ink3 = dark ? '#94a3b8' : x('ink3', '#94a3b8');
  return (
    <View style={{ marginTop: 13, padding: 17, borderRadius: 20, overflow: 'hidden', boxShadow: dark ? undefined : '0px 10px 30px -18px rgba(15,23,42,0.35)' }}>
      <Grad colors={dark ? ['#101d3a', '#0b1220', '#0b1220'] : p.hero} angle={dark ? 150 : 160} stops={dark ? [0, 0.7, 1] : undefined} />
      <Text style={{ fontFamily: w[800], fontSize: 15, color: ink }}>Emergency on a trip?</Text>
      <Text style={{ marginTop: 4, fontFamily: w[400], fontSize: 12.5, lineHeight: 20, color: ink3 }}>Report with proof — 24/7 Dispatch support is notified the same second, with your live GPS pin. Live location is required.</Text>
      {loading ? (
        <View style={{ marginTop: 12 }}>
          <Skel h={34} w="100%" />
        </View>
      ) : trip ? (
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, paddingVertical: 9, paddingHorizontal: 11, borderRadius: 11, backgroundColor: dark ? 'rgba(255,255,255,.07)' : x('panel', '#EEF2F7') }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#22c55e' }} />
            <Text style={{ flex: 1, fontFamily: w[700], fontSize: 12, color: ink }}>{'ACTIVE TRIP — ' + (trip.origin || '—') + ' → ' + (trip.destination || '—')}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={onReport}
            style={({ pressed }) => ({ marginTop: 10, minHeight: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: RED, opacity: pressed ? 0.85 : 1 })}>
            <Text style={{ fontFamily: w[700], fontSize: 14.4, color: '#FFFFFF' }}>Report a problem on this trip</Text>
          </Pressable>
        </View>
      ) : (
        <Text style={{ marginTop: 10, fontFamily: w[400], fontSize: 12, lineHeight: 18, color: ink3 }}>No active trip right now — emergency reporting is tied to a live trip so proof and rescheduling attach to the right delivery.</Text>
      )}
    </View>
  );
}

/** repCard — "My reports", the newest six */
function Reports({ rows, round }: { rows: any[]; round: number }) {
  const { dark } = useCp();
  return (
    <ACard icon="clipboard" title="My reports">
      <FadeIn key={round > 0 ? 'r' : 'k'}>
        {rows.slice(0, 6).map((i, n) => {
          const t = ST[i.status] || ST.open;
          return (
            <ARow
              key={i.id || n}
              first={n === 0}
              title={String(i.itype || '').replace('_', ' ') + ' · needs ' + i.need}
              sub={new Date(i.created_at).toLocaleString() + (i.resolution_note ? ' · ' + i.resolution_note : '')}>
              <View style={{ alignSelf: 'flex-start', marginTop: 6, borderRadius: 20, paddingVertical: 4, paddingHorizontal: 10, backgroundColor: t[2] }}>
                <Text numberOfLines={1} style={{ fontFamily: w[700], fontSize: 11.5, color: dark ? t[3] : t[1], textTransform: 'capitalize' }}>{t[0]}</Text>
              </View>
            </ARow>
          );
        })}
      </FadeIn>
    </ACard>
  );
}

/** contactsCard — "My emergency contacts": Call / ✕ per row, then Name + Relation, Phone, "+ Add contact" */
function Contacts({ rows, round, onChanged }: { rows: any[] | undefined; round: number; onChanged: () => void }) {
  const { x } = useCp();
  const [name, setName] = useState('');
  const [rel, setRel] = useState('');
  const [phone, setPhone] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<any | null>(null);
  const add = async () => {
    setErr('');
    setBusy(true);
    try {
      await rpc('cc_emergency_contact_add', { p_name: name, p_relation: rel, p_phone: phone });
      setName('');
      setRel('');
      setPhone('');
      onChanged();
    } catch (e) {
      setErr(errMsg(e, 'Could not save.'));
    }
    setBusy(false);
  };
  const remove = async (yes: boolean) => {
    const c = ask;
    setAsk(null);
    if (!yes || !c) return;
    try {
      await rpc('cc_emergency_contact_delete', { p_id: c.id });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      onChanged();
    } catch {}
  };
  return (
    <ACard icon="users" title="My emergency contacts">
      {rows === undefined ? (
        <View style={{ gap: 10, paddingVertical: 6 }}>
          <Skel h={14} w="60%" />
          <Skel h={12} w="40%" />
        </View>
      ) : (
        <FadeIn key={round > 0 ? 'r' : 'k'}>
          {(rows || []).map((c, n) => (
            <ARow
              key={c.id || n}
              first={n === 0}
              title={c.name}
              sub={(c.relation ? c.relation + ' · ' : '') + c.phone}
              right={
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <ABtn title="Call" onPress={() => open('tel:' + c.phone)} />
                  <ABtn kind="ghost" title="✕" onPress={() => setAsk(c)} />
                </View>
              }
            />
          ))}
        </FadeIn>
      )}
      {/* .cp-formrow2 — two columns on a wide screen, one under the other on a phone */}
      <AInput value={name} onChangeText={setName} placeholder="Name" accessibilityLabel="Name" style={{ marginTop: 8 }} />
      <AInput value={rel} onChangeText={setRel} placeholder="Relation (optional)" accessibilityLabel="Relation (optional)" style={{ marginTop: 8 }} />
      <AInput value={phone} onChangeText={setPhone} placeholder="Phone" accessibilityLabel="Phone" keyboardType="phone-pad" autoComplete="tel" style={{ marginTop: 8 }} />
      {err ? <Text style={{ marginTop: 6, fontFamily: w[600], fontSize: 12.8, color: x('danger', '#f87171') }}>{err}</Text> : null}
      <ABtn title={busy ? 'Saving…' : '+ Add contact'} busy={busy} onPress={add} style={{ marginTop: 8, alignSelf: 'flex-start' }} />
      {ask ? <Confirm title="Remove contact?" body={'Remove ' + ask.name + ' from your emergency contacts?'} ok="Remove" onAnswer={remove} /> : null}
    </ACard>
  );
}

/** drvContactsCard (bl_drv_0635) — owner only: each active driver's own emergency contacts, Call only, no edit */
function DriverContacts({ rows }: { rows: any[] }) {
  const a = useAx();
  return (
    <ACard icon="users" title="Your drivers' emergency contacts" sub="added by each driver · read only">
      {rows.map((d) => (
        <View key={d.user_id}>
          <Text style={{ marginTop: 8, fontFamily: w[700], fontSize: 12.8, color: a.sub }}>{d.driver}</Text>
          {(d.contacts || []).map((c: any, n: number) => (
            <ARow key={c.id || n} first={n === 0} title={c.name} sub={(c.relation ? c.relation + ' · ' : '') + c.phone} right={<ABtn title="Call" onPress={() => open('tel:' + c.phone)} />} />
          ))}
        </View>
      ))}
    </ACard>
  );
}

/** centre — "Safety centre · policies & guides", four pages on loadboot.com */
function Centre() {
  const a = useAx();
  return (
    <ACard icon="shield" title="Safety centre" sub="policies & guides">
      {LINKS.map(([t, sub, url], i) => (
        <Pressable key={url} accessibilityRole="link" onPress={() => open(SITE + url)}>
          <ARow first={i === 0} title={t} sub={sub} right={<Text style={{ fontFamily: w[600], fontSize: 19, color: a.sub }}>›</Text>} />
        </Pressable>
      ))}
    </ACard>
  );
}

/** openIncidentSheet — live location (required), what happened, what you need, note, proof, send */
function IncidentSheet({ trip, onClose, onDone }: { trip: any; onClose: () => void; onDone: () => void }) {
  const { x, dark } = useCp();
  const a = useAx();
  const [type, setType] = useState<string | null>(null);
  const [need, setNeed] = useState<string | null>(null);
  const [loc, setLoc] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [locBusy, setLocBusy] = useState(false);
  const [locMsg, setLocMsg] = useState('');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<Picked | null>(null);
  const [proof, setProof] = useState<{ path: string; name: string } | null>(null);
  const [upBusy, setUpBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const proofReq = !!INCIDENT_TYPES.find((k) => k[0] === type)?.[3];
  const ready = !!(type && need && loc && (proofReq ? proof : true));
  const ink3 = x('ink3', '#94a3b8');

  const getLoc = async () => {
    setLocBusy(true);
    setLocMsg('');
    const perm = await Location.requestForegroundPermissionsAsync().catch(() => null);
    if (!perm || !perm.granted) {
      setLocBusy(false);
      return setLocMsg('Live location is required to report an emergency — please allow location access.');
    }
    try {
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setLoc({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy || 0) });
    } catch {
      setLocMsg('Location is not available on this device.');
    }
    setLocBusy(false);
  };

  // the web uploads the moment a file is chosen (proofIn.onchange)
  const pick = async (f: Picked | null) => {
    setFile(f);
    if (!f) return setProof(null);
    const bad = fileProblem(f);
    if (bad) {
      setFile(null);
      return setMsg({ t: bad });
    }
    setMsg(null);
    setUpBusy(true);
    try {
      const m = await uploadDocument(f, 'other');
      setProof({ path: m.path, name: m.fileName || 'proof attached' });
    } catch (e) {
      setFile(null);
      setProof(null);
      setMsg({ t: errMsg(e, 'Upload failed.') });
    }
    setUpBusy(false);
  };

  const send = async () => {
    if (!ready || !loc) return;
    setBusy(true);
    setMsg(null);
    try {
      await rpc('cc_report_trip_incident', { p_trip: trip.id, p_type: type, p_need: need, p_note: note || null, p_lat: loc.lat, p_lng: loc.lng, p_accuracy: loc.accuracy, p_location: null, p_proofs: proof ? [proof.path] : [] });
      setMsg({ t: '✓ Sent — 24/7 Dispatch support has your live location and is verifying now. You will get a notification the moment they respond.', ok: true });
      setTimeout(() => {
        onClose();
        onDone();
      }, 1400);
    } catch (e) {
      setBusy(false);
      setMsg({ t: errMsg(e, 'Could not send.') });
    }
  };

  const label = (t: string) => <Text style={{ marginTop: 4, fontFamily: w[800], fontSize: 12, color: '#64748b' }}>{t}</Text>;
  const choice = (on: boolean, tint: string, bg: string) => ({ borderWidth: 1, borderRadius: 11, borderColor: on ? tint : a.line, backgroundColor: on ? bg : 'transparent' });

  return (
    <Sheet title="Report a problem — this trip" onClose={onClose}>
      <ARs style={{ marginTop: 0 }}>{(trip.origin || '—') + ' → ' + (trip.destination || '—') + ' · your report goes straight to 24/7 Dispatch support with proof and live GPS.'}</ARs>
      {loc ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 9, paddingHorizontal: 11, borderRadius: 10, borderWidth: 1, borderColor: dark ? 'rgba(74,222,128,0.35)' : '#bbe7c9', backgroundColor: dark ? 'rgba(22,163,74,0.14)' : '#e8f8ee' }}>
          <Text style={{ flex: 1, fontFamily: w[700], fontSize: 12, color: dark ? '#4ade80' : '#15803d' }}>{'✓ Live location ON — ' + loc.lat.toFixed(4) + ', ' + loc.lng.toFixed(4) + ' · accuracy ' + loc.accuracy + ' m'}</Text>
        </View>
      ) : (
        <View>
          <Pressable
            accessibilityRole="button"
            disabled={locBusy}
            onPress={getLoc}
            style={({ pressed }) => ({ minHeight: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F97316', opacity: locBusy ? 0.7 : pressed ? 0.85 : 1 })}>
            <Text style={{ fontFamily: w[700], fontSize: 14.4, color: '#FFFFFF' }}>{locBusy ? 'Getting live location…' : locMsg ? 'Enable live location' : 'Enable live location (required)'}</Text>
          </Pressable>
          {locMsg ? <Text style={{ marginTop: 6, fontFamily: w[600], fontSize: 12.5, color: x('danger', '#f87171') }}>{locMsg}</Text> : null}
        </View>
      )}

      {label('WHAT HAPPENED?')}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
        {INCIDENT_TYPES.map(([key, l, pn]) => (
          <Pressable key={key} accessibilityRole="radio" accessibilityState={{ selected: type === key }} onPress={() => setType(key)} style={[{ width: '48.5%', padding: 9 }, choice(type === key, RED, 'rgba(220,38,38,.08)')]}>
            <Text style={{ fontFamily: w[800], fontSize: 12, lineHeight: 16, color: a.ink }}>{l}</Text>
            <Text style={{ marginTop: 3, fontFamily: w[400], fontSize: 10, lineHeight: 13.5, color: '#64748b' }}>{pn}</Text>
          </Pressable>
        ))}
      </View>

      {label('WHAT DO YOU NEED?')}
      <View style={{ flexDirection: 'row', gap: 7 }}>
        {NEEDS.map(([v, l]) => (
          <Pressable key={v} accessibilityRole="radio" accessibilityState={{ selected: need === v }} onPress={() => setNeed(v)} style={[{ flex: 1, minHeight: 44, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' }, choice(need === v, '#0883F7', 'rgba(8,131,247,.08)')]}>
            <Text style={{ textAlign: 'center', fontFamily: w[700], fontSize: 12.5, color: a.ink }}>{l}</Text>
          </Pressable>
        ))}
      </View>

      <AInput multiline value={note} onChangeText={setNote} placeholder="Short note — e.g. blown tire, on shoulder, no injuries" accessibilityLabel="Short note" style={{ minHeight: 64, textAlignVertical: 'top', paddingTop: 10 }} />
      <FileBox file={file} onPick={pick} exts={['jpg', 'jpeg', 'png', 'webp', 'pdf']} busy={upBusy} />
      {upBusy ? <ARs style={{ marginTop: 0 }}>Uploading proof…</ARs> : proof ? <Text style={{ fontFamily: w[700], fontSize: 12.5, color: dark ? '#4ade80' : '#15803d' }}>{'✓ ' + proof.name}</Text> : null}

      {msg ? <Text style={{ fontFamily: w[600], fontSize: 12.8, lineHeight: 19, color: msg.ok ? x('ok', '#4ade80') : x('danger', '#f87171') }}>{msg.t}</Text> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !ready || busy }}
        disabled={!ready || busy}
        onPress={send}
        style={{ minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: RED, opacity: !ready || busy ? 0.5 : 1 }}>
        <Text style={{ fontFamily: w[700], fontSize: 14.4, color: '#FFFFFF' }}>{busy ? 'Sending to Dispatch…' : 'Send to 24/7 Dispatch support'}</Text>
      </Pressable>
      <Text style={{ fontFamily: w[400], fontSize: 12, lineHeight: 18, color: ink3 }}>Genuine emergencies are protected: verified reports never hurt your on-time score and carry no penalty under the Emergency Rescheduling Policy. False reports are detected (GPS trail, photo checks) and damage your account.</Text>
    </Sheet>
  );
}
