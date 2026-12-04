// The driver-login pages that replace owner screens (2.19): Me, Earnings, Documents status and Fleet.
// A native copy of renderMe / renderEarnings / renderDocsStatus / renderFleetReadOnly in
// app/carrier/driver-mode.js (:221, :258, :280, :292): same server calls, same cards in the same order,
// same words. Today (the fifth driver page) is src/screens/today.tsx.
// Not like the web, on purpose: the "App" card of Me always shows the installed state (this IS the app — the
// web's `pi.twa`); the upload buttons carry the line camera icon instead of 📷 (owner's ask, no coloured emoji);
// the answers are kept on the phone so a revisit draws at once, and a pull refreshes.
import * as Device from 'expo-device';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Linking, Platform, RefreshControl, ScrollView, Text, View } from 'react-native';

import { CardHead, CpBtn, CpCard, money as money0, RowS, RowT } from '@/components/cp';
import { Field, Sheet } from '@/components/cpx';
import { Item, Muted } from '@/components/cpk';
import { FadeIn, SkelCard } from '@/components/skeleton';
import { toast } from '@/components/toast';
import { DaPill } from '@/screens/fleet/access';
import { DateField } from '@/screens/post-truck';
import { useAuth } from '@/lib/auth';
import { onDriverDocReviewed, rpc, useCarrier } from '@/lib/carrier';
import { bytesOf, pickDoc, snapDoc, type Picked } from '@/lib/documents';
import { hydrate, peekRpc, rpcCached } from '@/lib/rcache';
import { supabase } from '@/lib/supabase';
import { useCp, w } from '@/theme/cp';

type FleetDriver = { name?: string; phone?: string; license_no?: string; license_state?: string; license_exp?: string; medical_exp?: string };
type DrvCtx = { carrier?: string; perms?: string[]; fleet_driver?: FleetDriver | null };
type MyDoc = { id: string; kind?: string; path: string; file_name?: string; expires_on?: string | null; status?: string; note?: string | null };
type Earn = { rates_visible?: boolean; trips?: number; delivered?: number; miles?: number; gross?: number | null; rows?: { id: string; origin?: string; destination?: string; status?: string; miles?: number | null; delivered_at?: string | null; rate?: number | null }[] };
type Sett = { rows?: { id: string; period_start?: string; period_end?: string; pay_type?: string; amount?: number; paid_at?: string | null }[] };

const errOf = (e: unknown, fb: string) => String((e && (e as Error).message) || fb);
// driver-mode.js :127
const fmtWhen = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
};
const docName = (k?: string) => (k === 'cdl' ? 'CDL' : k === 'medical' ? 'Medical card' : 'Document');
const useDrv = () => {
  const { drv } = useCarrier();
  const ctx = (drv || {}) as DrvCtx;
  return { ctx, perms: new Set(ctx.perms || []), carrier: ctx.carrier || '' };
};

/** a read kept in state (the React Compiler memoises a bare peekRpc — see the native-react-compiler note): the kept
 *  answer at once, then the fresh one; `again` re-reads (pull to refresh, after an upload) */
function useRead<T>(load: () => Promise<T>, peek: () => T | undefined, key: string) {
  const [d, setD] = useState<T | undefined>(peek);
  const [err, setErr] = useState<string | null>(null);
  const again = useCallback(async () => {
    try {
      setD(await load());
      setErr(null);
    } catch (e) {
      setErr(errOf(e, 'Not available.'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    let alive = true;
    (async () => {
      await hydrate();
      const k = peek();
      if (k !== undefined && alive) setD((c) => c ?? k);
      try {
        const v = await load();
        if (alive) {
          setD(v);
          setErr(null);
        }
      } catch (e) {
        if (alive) setErr(errOf(e, 'Not available.'));
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { d, err, again };
}

/** the scrolling page with pull-to-refresh, like Today */
function Page({ onRefresh, children }: { onRefresh: () => Promise<unknown>; children: ReactNode }) {
  const { refreshUnread } = useCarrier();
  const [pulling, setPulling] = useState(false);
  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingTop: 16, paddingHorizontal: 14, paddingBottom: 24 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={pulling}
          tintColor="#0883F7"
          colors={['#0883F7']}
          onRefresh={async () => {
            setPulling(true);
            await onRefresh();
            refreshUnread();
            setPulling(false);
          }}
        />
      }>
      {children}
    </ScrollView>
  );
}
const Skel = () => (
  <View style={{ gap: 14 }}>
    <SkelCard lines={2} tall={50} />
    <SkelCard lines={3} />
  </View>
);

/** .cp-trip-head: a left block and a right part on one line */
function Head({ left, right }: { left: ReactNode; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
      <View style={{ flexShrink: 1 }}>{left}</View>
      {right}
    </View>
  );
}

// ---------------------------------------------------------------- Me (renderMe :221)

export function DriverMe() {
  const { perms } = useDrv();
  const own = perms.has('docs.upload_own');
  const docs = useRead<MyDoc[]>(() => (own ? rpc<MyDoc[]>('cc_driver_my_docs').then((r) => r || []) : Promise.resolve([])), () => undefined, own ? 'docs' : 'none');
  const reread = docs.again;
  useEffect(() => (own ? onDriverDocReviewed(reread) : undefined), [own, reread]);
  return (
    <Page onRefresh={() => (own ? docs.again() : Promise.resolve())}>
      <FadeIn style={{ gap: 14 }}>
        <MeCard />
        {own ? (
          <CpCard>
            <CardHead title="My documents" sub="CDL and medical card — your carrier approves" />
            {docs.err ? <Muted>{docs.err}</Muted> : !docs.d ? <Muted>Loading…</Muted> : !docs.d.length ? <RowS>Nothing uploaded yet.</RowS> : null}
            {(docs.d || []).map((r) => (
              <DocRow key={r.id} r={r} />
            ))}
            <UploadRow kind="cdl" label="CDL" done={docs.again} />
            <UploadRow kind="medical" label="medical card" done={docs.again} />
          </CpCard>
        ) : null}
        <AppCard />
        <AccountCard />
      </FadeIn>
    </Page>
  );
}

function MeCard() {
  const { x } = useCp();
  const { ctx, carrier } = useDrv();
  const fd = ctx.fleet_driver || {};
  const [phone, setPhone] = useState(fd.phone || '');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await rpc('cc_driver_update_my_profile', { p_phone: phone.trim(), p_avatar_path: null });
      toast('Phone updated.', 'success');
    } catch (e) {
      toast(errOf(e, 'Failed'), 'urgent');
    }
    setBusy(false);
  };
  const lic = [fd.license_no ? 'License ' + fd.license_no + (fd.license_state ? ' (' + fd.license_state + ')' : '') : 'License: not on file', fd.license_exp ? ' · expires ' + fd.license_exp : '', fd.medical_exp ? ' · medical ' + fd.medical_exp : ''].join('');
  return (
    <CpCard>
      <CardHead title={fd.name || 'Driver'} sub={'Driver at ' + carrier} />
      <RowS>{lic}</RowS>
      <RowS style={{ marginTop: 4, color: x('ink3', '#94a3b8') }}>Name and license are managed by your carrier. You can update your phone and emergency contacts (Safety).</RowS>
      {/* .cp-formrow2 — one column at phone width */}
      <View style={{ gap: 10, marginTop: 10 }}>
        <Field value={phone} onChangeText={setPhone} placeholder="Phone" keyboardType="phone-pad" textContentType="telephoneNumber" autoComplete="tel" accessibilityLabel="Phone" />
        <CpBtn size="sm" title="Save phone" busy={busy} onPress={save} style={{ alignSelf: 'stretch' }} />
      </View>
    </CpCard>
  );
}

function DocRow({ r }: { r: MyDoc }) {
  const open = async () => {
    try {
      const { data, error } = await supabase.storage.from('documents').createSignedUrl(r.path, 300);
      if (error || !data?.signedUrl) throw new Error(error?.message || 'Could not create a link.');
      await Linking.openURL(data.signedUrl);
    } catch {} // the web's Open also stays quiet when the link fails
  };
  const st = String(r.status || '');
  return (
    <Item>
      <Head
        left={
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
              <RowT>{docName(r.kind)}</RowT>
              <DaPill tone={st === 'approved' ? 'ok' : st === 'rejected' ? 'bad' : 'warn'} dot>
                {st}
              </DaPill>
            </View>
            <RowS>{[r.expires_on ? 'expires ' + r.expires_on : null, r.note ? '“' + r.note + '”' : null].filter(Boolean).join(' · ')}</RowS>
          </>
        }
        right={<CpBtn size="sm" ghost title="Open" onPress={open} />}
      />
    </Item>
  );
}

// uploadDriverOwnDoc (shared/storage.js :81): PDF / JPG / PNG / WEBP up to 10 MB, path {uid}/driver-docs/{kind}-{ms}-{rand}.{ext}
const OWN_EXT: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
async function uploadOwnDoc(f: Picked, kind: string) {
  if (!f) throw new Error('No file selected.');
  if (!OWN_EXT[f.type]) throw new Error('Unsupported file type. Allowed: PDF, JPG, PNG, WEBP.');
  if (f.size <= 0) throw new Error('That file is empty.');
  if (f.size > 10 * 1024 * 1024) throw new Error('File is larger than 10 MB.');
  const { data: { session } } = await supabase.auth.getSession();
  const user = session?.user;
  if (!user) throw new Error('Please sign in again.');
  const path = `${user.id}/driver-docs/${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${OWN_EXT[f.type]}`;
  const { error } = await supabase.storage.from('documents').upload(path, await bytesOf(f), { contentType: f.type, upsert: false });
  if (error) throw new Error(error.message || 'Upload failed.');
  return { path, fileName: f.name, contentType: f.type, size: f.size };
}

/** uploadRow(kind, label) :240 — the button, then "Expiry" with its date; picking the file sends it */
function UploadRow({ kind, label, done }: { kind: 'cdl' | 'medical'; label: string; done: () => void }) {
  const [exp, setExp] = useState('');
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const go = async (how: 'file' | 'camera') => {
    setAsk(false);
    let f: Picked | null = null;
    try {
      f = how === 'file' ? await pickDoc(['pdf', 'jpg', 'jpeg', 'png', 'webp']) : await snapDoc();
    } catch (e) {
      return toast(errOf(e, 'Could not open the file.'), 'urgent');
    }
    if (!f) return;
    setBusy(true);
    try {
      const m = await uploadOwnDoc(f, kind);
      await rpc('cc_driver_doc_upload', { p_kind: kind, p_path: m.path, p_file_name: m.fileName, p_content_type: m.contentType, p_size: m.size, p_expires_on: exp || null });
      toast((label === 'CDL' ? 'CDL' : label) + ' sent to your carrier for approval.', 'success', 'Uploaded');
      done();
    } catch (e) {
      toast(errOf(e, 'Upload failed.'), 'urgent');
    }
    setBusy(false);
  };
  return (
    <View style={{ gap: 8, marginTop: 8 }}>
      <CpBtn size="sm" ghost icon="camera" title={'Upload ' + label} busy={busy} onPress={() => setAsk(true)} style={{ alignSelf: 'stretch' }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <RowS style={{ marginTop: 0 }}>Expiry</RowS>
        <DateField label={'Expiry of ' + label} value={exp} onChange={setExp} style={{ width: 170 }} />
      </View>
      {ask ? (
        // what a phone's file box offers: the camera or a stored file
        <Sheet title={'Upload ' + label} onClose={() => setAsk(false)}>
          <View style={{ gap: 10 }}>
            <CpBtn size="lg" icon="camera" title="Take a photo" onPress={() => go('camera')} />
            <CpBtn size="lg" ghost icon="file" title="Choose a file (PDF or photo)" onPress={() => go('file')} />
          </View>
        </Sheet>
      ) : null}
    </View>
  );
}

/** installCard() :193 — the installed-app branch, because this is the installed app */
function AppCard() {
  const { x } = useCp();
  const sub = Platform.OS === 'android' ? 'Android · installed' : Platform.OS === 'ios' ? 'iPhone · installed' : 'Installed';
  return (
    <CpCard>
      <CardHead title="App" sub={sub} />
      <RowS style={{ color: x('ok', '#86efac') }}>✓ Installed — background tracking, GPS check-in and alerts work.</RowS>
      {Device.modelName ? <RowS>{'Device: ' + Device.modelName}</RowS> : null}
    </CpCard>
  );
}

function AccountCard() {
  const { signOut } = useAuth();
  return (
    <CpCard>
      <CardHead title="Account" sub="Your driver login" />
      <CpBtn size="sm" ghost title="Sign out" onPress={() => signOut()} style={{ marginTop: 4 }} />
    </CpCard>
  );
}

// ---------------------------------------------------------------- Earnings (renderEarnings :258)

const money = (v: unknown) => (v == null ? '—' : money0(v));
const soft = <T,>(pr: Promise<T>) => pr.then((v) => v ?? null, () => null);

export function DriverEarnings() {
  const { perms } = useDrv();
  const pe = perms.has('finance.view_earnings'), ps = perms.has('finance.view_settlements'), px = perms.has('finance.add_expenses');
  const EARN: [string, Record<string, unknown>] = ['cc_driver_my_earnings', { p_days: 30 }];
  const read = useRead<{ e: Earn | null; s: Sett | null }>(
    async () => ({ e: pe ? await soft(rpcCached<Earn>(...EARN)) : null, s: ps ? await soft(rpcCached<Sett>('cc_driver_my_settlements')) : null }),
    () => {
      const e = pe ? peekRpc<Earn>(...EARN) : null, s = ps ? peekRpc<Sett>('cc_driver_my_settlements') : null;
      return e === undefined || s === undefined ? undefined : { e, s };
    },
    [pe, ps].join(),
  );
  const v = read.d;
  return (
    <Page onRefresh={read.again}>
      {!v ? (
        <Skel />
      ) : (
        <FadeIn style={{ gap: 14 }}>
          {v.e ? <EarnCard e={v.e} /> : null}
          {px ? (
            <CpCard>
              <CardHead title="Fuel & road expenses" sub="receipts land in the carrier’s P&L and IFTA" />
              <RowS>Add expenses from the load screen (My loads → open the load → Expenses).</RowS>
            </CpCard>
          ) : null}
          {v.s ? (
            <CpCard>
              <CardHead title="Settlements" sub="paid payroll rows matched to your name" />
              {(v.s.rows || []).length ? (
                (v.s.rows || []).map((r) => (
                  <Item key={r.id}>
                    <Head left={<><RowT>{(r.period_start || '') + ' – ' + (r.period_end || '')}</RowT><RowS>{(r.pay_type || '') + (r.paid_at ? ' · paid ' + fmtWhen(r.paid_at) : '')}</RowS></>} right={<Money v={r.amount} />} />
                  </Item>
                ))
              ) : (
                <RowS>No paid settlements yet.</RowS>
              )}
            </CpCard>
          ) : null}
          {!v.e && !v.s && !px ? <Muted>Your carrier has not turned on earnings for you.</Muted> : null}
        </FadeIn>
      )}
    </Page>
  );
}

function Money({ v }: { v?: number | null }) {
  const { p } = useCp();
  return <Text style={{ fontFamily: w[800], fontSize: 14.4, lineHeight: 22.3, color: p.ink }}>{v != null ? money(v) : ''}</Text>;
}

function EarnCard({ e }: { e: Earn }) {
  const { p, x } = useCp();
  // .da-kpis: two columns at phone width
  const kpi = (b: string, s: string) => (
    <View key={s} style={{ flexBasis: '47%', flexGrow: 1, backgroundColor: x('panel', 'rgba(255,255,255,0.04)'), borderWidth: 1, borderColor: 'rgba(148,163,184,0.18)', borderRadius: 12, paddingVertical: 9, paddingHorizontal: 12 }}>
      <Text style={{ fontFamily: w[800], fontSize: 20.8, lineHeight: 22.9, color: p.ink, fontVariant: ['tabular-nums'] }}>{b}</Text>
      <Text style={{ fontFamily: w[400], fontSize: 11.52, lineHeight: 17.9, color: x('ink3', '#93a4bd') }}>{s}</Text>
    </View>
  );
  return (
    <CpCard>
      <CardHead title="Last 30 days" sub={e.rates_visible ? 'gross load rates — your pay follows your agreement with the carrier' : 'rates hidden by your carrier'} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        {[kpi(String(e.trips || 0), 'Loads'), kpi(String(e.delivered || 0), 'Delivered'), kpi(Number(e.miles || 0).toLocaleString(), 'Miles'), kpi(e.rates_visible ? money(e.gross) : '—', 'Gross')]}
      </View>
      {(e.rows || []).slice(0, 20).map((r) => (
        <Item key={r.id}>
          <Head
            left={<><RowT>{(r.origin || '—') + ' → ' + (r.destination || '—')}</RowT><RowS>{[r.status, r.miles ? r.miles + ' mi' : null, r.delivered_at ? fmtWhen(r.delivered_at) : null].filter(Boolean).join(' · ')}</RowS></>}
            right={<Money v={r.rate} />}
          />
        </Item>
      ))}
    </CpCard>
  );
}

// ---------------------------------------------------------------- Documents status (renderDocsStatus :280)

type Comp = { mandatory_ok?: boolean; requirements?: { name?: string; doc_type?: string; status?: string }[] };

export function DriverDocs() {
  const { carrier } = useDrv();
  const read = useRead<Comp>(() => rpcCached<Comp>('cc_pocket_compliance'), () => peekRpc<Comp>('cc_pocket_compliance'), 'comp');
  const c = read.d;
  return (
    <Page onRefresh={read.again}>
      {!c && read.err ? (
        <Muted>{read.err}</Muted>
      ) : !c ? (
        <Skel />
      ) : (
        <FadeIn>
          <CpCard>
            <CardHead title={(carrier || 'Carrier') + ' — documents'} sub={c.mandatory_ok ? 'all required documents valid' : 'the owner is completing these'} />
            <RowS style={{ marginBottom: 8 }}>Read-only. Your carrier uploads and LoadBoot verifies; when something changes you see it here live.</RowS>
            {(c.requirements || []).map((r, i) => {
              const st = String(r.status || 'missing').toLowerCase();
              return (
                <Item key={i}>
                  <Head left={<RowT>{r.name || r.doc_type || 'Document'}</RowT>} right={<DaPill tone={st === 'valid' ? 'ok' : st === 'pending' || st === 'review' ? 'warn' : 'bad'} dot>{st}</DaPill>} />
                </Item>
              );
            })}
          </CpCard>
        </FadeIn>
      )}
    </Page>
  );
}

// ---------------------------------------------------------------- Fleet, read-only (renderFleetReadOnly :292)

type Truck = { id: string; unit_no?: string; equipment?: string; plate?: string; next_service_date?: string };
type Drv = { id: string; name?: string; phone?: string };

export function DriverFleet() {
  const { perms } = useDrv();
  const team = perms.has('team.view_drivers');
  const read = useRead<{ trucks: Truck[]; drivers: Drv[] }>(
    async () => {
      const [trucks, drivers] = await Promise.all([rpcCached<Truck[]>('cc_pocket_trucks'), team ? rpcCached<Drv[]>('cc_pocket_drivers') : Promise.resolve([] as Drv[])]);
      return { trucks: trucks || [], drivers: drivers || [] };
    },
    () => {
      const t = peekRpc<Truck[]>('cc_pocket_trucks'), d = team ? peekRpc<Drv[]>('cc_pocket_drivers') : [];
      return t === undefined || d === undefined ? undefined : { trucks: t || [], drivers: d || [] };
    },
    team ? 'team' : 'solo',
  );
  const v = read.d;
  return (
    <Page onRefresh={read.again}>
      {!v && read.err ? (
        <Muted>{read.err}</Muted>
      ) : !v ? (
        <Skel />
      ) : (
        <FadeIn style={{ gap: 14 }}>
          <CpCard>
            <CardHead title="Trucks" sub={v.trucks.length + ' total'} />
            {v.trucks.map((t) => (
              <Item key={t.id}>
                <RowT>{'Unit ' + t.unit_no}</RowT>
                <RowS>{[t.equipment, t.plate ? 'Plate ' + t.plate : null, t.next_service_date ? 'Service ' + t.next_service_date : null].filter(Boolean).join(' · ')}</RowS>
              </Item>
            ))}
          </CpCard>
          {v.drivers.length ? (
            <CpCard>
              <CardHead title="Drivers" sub={v.drivers.length + ' total'} />
              {v.drivers.map((d) => (
                <Item key={d.id}>
                  <RowT>{d.name}</RowT>
                  <RowS>{d.phone || ''}</RowS>
                </Item>
              ))}
            </CpCard>
          ) : null}
        </FadeIn>
      )}
    </Page>
  );
}
