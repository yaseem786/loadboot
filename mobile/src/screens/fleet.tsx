// Fleet — a native copy of loadFleet() in app/carrier/app.js (:6542): compliance alerts, the fleet
// plan (assign-optimizer.js), fleet optimization (90 days), ELD & telematics (./fleet/eld.tsx), the
// capacity line, Drivers (./fleet/access.tsx), Trucks & equipment with the driver on each truck,
// "Services you offer" and the service & maintenance log. The two forms are in fleet-forms.tsx.
// Two things differ from the web on purpose (told to the owner):
//  • the FMCSA / maintenance banners stay on screen together with the "Compliance alerts" card — on
//    the web whichever answer arrives last wipes the other (mount(alertHost) at :7167);
//  • the truck and service rows have side padding (on the web their text touches the row's edge).
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { CardHead, CpBtn, CpCard, Icon, money, Pill, RowS, RowT } from '@/components/cp';
import { Field, Row as CpRow, Select, Sheet } from '@/components/cpx';
import { alertToast, toast } from '@/components/toast';
import { rpc, useCarrier } from '@/lib/carrier';
import { DeepScroll, DeepTarget } from '@/lib/deep';
import { hydrate, peekRpc, rpcCached, warm } from '@/lib/rcache';
import { FadeIn, SkelCard } from '@/components/skeleton';
import { onFleetSaved, openDriverForm, openTruckForm } from '@/lib/fleet-forms';
import { ask, DriverAccess } from '@/screens/fleet/access';
import { EldCard } from '@/screens/fleet/eld';
import { Chip2, DateField } from '@/screens/post-truck';
import { useCp, w } from '@/theme/cp';

type Row = Record<string, any>;
const soft = <T,>(q: Promise<T>, fb: T): Promise<T> => q.then((v) => (v == null ? fb : v), () => fb);
const errOf = (e: unknown, fb: string) => String((e && (e as Error).message) || fb);

const Muted = ({ children }: { children: ReactNode }) => {
  const { p } = useCp();
  return <Text style={{ fontFamily: w[400], fontSize: 14.4, lineHeight: 22.3, color: p.ink2, textAlign: 'center', paddingVertical: 14 }}>{children}</Text>;
};

/** .cpx-banner amber / red / blue */
function Banner({ tone, icon, text, onPress }: { tone: 'amber' | 'red' | 'blue'; icon: string; text: string; onPress: () => void }) {
  const { p, dark } = useCp();
  const [bg, fg] = tone === 'blue' ? (dark ? ['rgba(8,131,247,0.16)', '#93c5fd'] : ['#dbeafe', '#1e40af']) : p.banner[tone];
  const t = { fontFamily: w[700], fontSize: 14.72, lineHeight: 20, color: fg };
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, paddingVertical: 13, paddingHorizontal: 16, backgroundColor: bg }}>
      <Icon name={icon} size={15} color={fg} />
      <Text style={[t, { flex: 1 }]}>{text}</Text>
      <Text style={[t, { fontFamily: w[800] }]}>›</Text>
    </Pressable>
  );
}

/** .cp-trip inside a card — one truck / one service record */
function Item({ children }: { children: ReactNode }) {
  const { dark } = useCp();
  return <View style={{ borderWidth: 1, borderColor: dark ? 'rgba(255,255,255,0.07)' : '#eef2f8', borderRadius: dark ? 14 : 16, paddingVertical: 13, paddingHorizontal: 14, marginBottom: 10, backgroundColor: dark ? 'rgba(255,255,255,0.025)' : 'transparent' }}>{children}</View>;
}

// ---------------------------------------------------------------- 🎯 Fleet plan (assign-optimizer.js)

function FleetPlan() {
  const { p, x } = useCp();
  const { go } = useCarrier();
  const [st, setSt] = useState<{ d?: Row; err?: string }>(() => {
    const v = peekRpc<Row>('carrier_fleet_plan', {});
    return v === undefined ? {} : { d: v || {} };
  });
  useEffect(() => {
    let on = true;
    rpcCached<Row>('carrier_fleet_plan', {}).then((d) => on && setSt({ d: d || {} }), (e) => on && setSt({ err: errOf(e, 'Could not build the plan.') }));
    return () => {
      on = false;
    };
  }, []);
  const note = { fontFamily: w[400], fontSize: 13.6, lineHeight: 21, color: p.ink, opacity: 0.7 };
  const ok = x('ok', '#4ade80');
  const k: Row = (st.d && st.d.kpis) || {};
  const plan: Row[] = (st.d && st.d.plan) || [];
  const kpi = (label: string, val: string, sub?: string | null, color?: string) => (
    <View style={{ width: '50%', padding: 4 }}>
      <View style={{ flex: 1, alignItems: 'center', backgroundColor: x('panel', 'rgba(255,255,255,0.04)'), borderWidth: 1, borderColor: 'rgba(148,163,184,0.18)', borderRadius: 11, paddingVertical: 9, paddingHorizontal: 11 }}>
        <Text style={{ fontFamily: w[800], fontSize: 16.8, lineHeight: 26, color: color ?? x('ink', '#fff') }}>{val}</Text>
        <Text style={{ fontFamily: w[400], fontSize: 10.88, lineHeight: 16.9, letterSpacing: 0.65, textTransform: 'uppercase', color: p.ink, opacity: 0.65, marginTop: 2 }}>{label}</Text>
        {sub ? <Text style={{ fontFamily: w[400], fontSize: 10.88, lineHeight: 16.9, color: p.ink, opacity: 0.55 }}>{sub}</Text> : null}
      </View>
    </View>
  );
  return (
    <CpCard>
      <Text style={{ fontFamily: w[800], fontSize: 16.32, lineHeight: 25.3, color: p.ink }}>🎯 Fleet plan — optimized</Text>
      <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19.84, color: p.ink, opacity: 0.75, marginTop: 2 }}>
        One pass over the live board for the WHOLE fleet: each load goes to the one truck it fits best — equipment · $/mile · deadhead from each truck’s own last drop · lane history — plus the reload after it.
      </Text>
      <View style={{ marginTop: 10 }}>
        {st.err ? (
          <Text style={note}>{st.err}</Text>
        ) : !st.d ? (
          <Text style={note}>Optimizing the board across your fleet…</Text>
        ) : (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -4, marginBottom: 8 }}>
              {kpi('Trucks', String(k.trucks || 0), (k.busy || 0) + ' on loads')}
              {kpi('Planned', String(k.planned || 0), (k.idle_after_plan || 0) + ' still idle', ok)}
              {kpi('Plan revenue', '$' + Number(k.planned_revenue || 0).toLocaleString('en-US'), null, ok)}
              {k.deadhead_pct != null ? kpi('Deadhead', k.deadhead_pct + '%', (k.deadhead_miles || 0) + ' of ' + ((k.loaded_miles || 0) + (k.deadhead_miles || 0)) + ' mi') : null}
            </View>
            {!plan.length ? (
              <Text style={note}>No plannable matches on the board right now — post your trucks and matching loads alert you.</Text>
            ) : (
              <>
                {plan.map((a, i) => {
                  const why = ['✓ ' + (a.equipment || 'equipment')];
                  if (a.rpm != null) why.push('$' + a.rpm + '/mi');
                  if (a.deadhead_mi != null) why.push(a.deadhead_mi + ' mi deadhead');
                  if (a.lane_trips > 0) why.push('you ran this lane ' + a.lane_trips + '×');
                  return (
                    <View key={i} style={[{ borderWidth: 1, borderColor: 'rgba(148,163,184,0.22)', borderRadius: 13, paddingVertical: 11, paddingHorizontal: 13, marginBottom: 10 }, i === 0 ? { borderLeftWidth: 4, borderLeftColor: '#0883F7' } : null]}>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                        <Text style={{ flexShrink: 1, fontFamily: w[400], fontSize: 12.8, lineHeight: 24.8, color: p.ink }}>
                          <Text style={{ fontFamily: w[700], fontSize: 16 }}>{'🚛 ' + (a.truck || 'Truck')}</Text>
                          <Text style={{ opacity: 0.7 }}>{' · ' + (a.equipment || '—') + (a.from_city ? ' · from ' + a.from_city : '')}</Text>
                        </Text>
                        <View style={{ borderRadius: 99, paddingVertical: 3, paddingHorizontal: 9, backgroundColor: 'rgba(8,131,247,0.16)' }}>
                          <Text style={{ fontFamily: w[800], fontSize: 11.52, lineHeight: 17.86, color: x('link', '#7dd3fc') }}>PLANNED</Text>
                        </View>
                      </View>
                      <View style={{ paddingTop: 8 }}>
                        <Text style={{ fontFamily: w[700], fontSize: 14.72, lineHeight: 22.8, color: p.ink }}>{'⭐ ' + a.lane}</Text>
                        <Text style={{ fontFamily: w[400], fontSize: 12.48, lineHeight: 19.34, color: p.ink, opacity: 0.72, marginTop: 2 }}>{why.join(' · ') + (a.pickup_date ? ' · PU ' + a.pickup_date : '')}</Text>
                      </View>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 10 }}>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={{ fontFamily: w[800], fontSize: 16, lineHeight: 24.8, color: ok }}>{'$' + Number(a.rate || 0).toLocaleString('en-US')}</Text>
                          {a.miles ? <Text style={{ fontFamily: w[400], fontSize: 12, lineHeight: 18.6, color: p.ink, opacity: 0.65 }}>{a.miles + ' mi'}</Text> : null}
                        </View>
                        <Pressable accessibilityRole="button" onPress={() => go('loads')} style={{ borderRadius: 9, paddingVertical: 7, paddingHorizontal: 12, backgroundColor: '#0883F7' }}>
                          <Text style={{ fontFamily: w[800], fontSize: 12.48, color: '#FFFFFF' }}>Open on board →</Text>
                        </Pressable>
                      </View>
                      {a.reload && a.reload.lane ? (
                        <View style={{ marginTop: 8, paddingVertical: 8, paddingHorizontal: 11, borderRadius: 10, backgroundColor: 'rgba(168,85,247,0.10)', borderWidth: 1, borderColor: 'rgba(168,85,247,0.28)' }}>
                          <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19.84, color: p.ink }}>
                            🔁 <Text style={{ fontFamily: w[700] }}>Then reload:</Text>
                            {' ' + a.reload.lane + ' — '}
                            <Text style={{ fontFamily: w[800], color: ok }}>{'$' + Number(a.reload.rate || 0).toLocaleString('en-US')}</Text>
                            {(a.reload.rpm != null ? ' · $' + a.reload.rpm + '/mi' : '') + (a.reload.deadhead_mi != null ? ' · ' + a.reload.deadhead_mi + ' mi from your delivery' : '')}
                            <Text style={{ opacity: 0.6 }}> — a 2-leg plan before you roll.</Text>
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  );
                })}
                <Text style={{ fontFamily: w[400], fontSize: 11.84, lineHeight: 18.35, color: p.ink, opacity: 0.55, marginTop: 2 }}>Read-only plan — booking happens on the board, first acceptance wins. Re-opens fresh on every visit as the board moves.</Text>
              </>
            )}
          </>
        )}
      </View>
    </CpCard>
  );
}

// ---------------------------------------------------------------- 📈 Fleet optimization (:7211)

function IconHead({ icon, title, sub }: { icon: string; title: string; sub?: string }) {
  const { p } = useCp();
  return (
    <View style={{ marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <Icon name={icon} size={15} color={p.ink} />
        <Text style={{ fontFamily: w[700], fontSize: 16, lineHeight: 18.9, letterSpacing: -0.16, color: p.ink }}>{title}</Text>
      </View>
      {sub ? <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19.84, color: p.ink2, marginTop: 5 }}>{sub}</Text> : null}
    </View>
  );
}

function Optimization() {
  const { p, x } = useCp();
  const [st, setSt] = useState<{ d?: Row; gone?: boolean }>(() => {
    const v = peekRpc<Row>('carrier_fleet_optimization', { p_days: 90 });
    return v === undefined ? {} : { d: v || {} };
  });
  useEffect(() => {
    let on = true;
    rpcCached<Row>('carrier_fleet_optimization', { p_days: 90 }).then((d) => on && setSt({ d: d || {} }), () => on && setSt({ gone: true }));
    return () => {
      on = false;
    };
  }, []);
  if (st.gone) return null; // the web leaves an empty card; nothing to show either way
  const tr: Row[] = (st.d && st.d.trucks) || [];
  const ln: Row[] = (st.d && st.d.top_lanes) || [];
  if (!st.d || !tr.length)
    return (
      <CpCard>
        <IconHead icon="chart" title="Fleet optimization" sub="last 90 days" />
        <Muted>{!st.d ? 'Loading…' : 'Analytics appear after your first delivered trips — per-truck utilization, $/mile and your best lanes.'}</Muted>
      </CpCard>
    );
  return (
    <CpCard>
      <IconHead icon="chart" title="Fleet optimization" sub={'last ' + (st.d.window_days || 90) + ' days — real delivered trips'} />
      <RowS style={{ marginTop: 0, marginBottom: 6 }}>Which trucks earn and which sit — and the lanes that pay you best. Assign trucks on every trip to sharpen this.</RowS>
      {tr.map((t, i) => (
        <CpRow key={i}>
          <View style={{ flex: 1, minWidth: 180 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Icon name="truck" size={15} color={p.ink} />
              <RowT>{t.truck}</RowT>
            </View>
            <RowS>{(t.trips || 0) + ' trips · ' + Number(t.miles || 0).toLocaleString('en-US') + ' mi · ' + (t.active_days || 0) + ' active days'}</RowS>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <RowT style={{ color: x('ok', '#4ade80') }}>{money(t.revenue || 0)}</RowT>
            {t.rpm != null ? <RowS>{'$' + t.rpm + '/mi'}</RowS> : null}
          </View>
        </CpRow>
      ))}
      {ln.length ? (
        <View style={{ marginTop: 10 }}>
          <RowT style={{ marginBottom: 4 }}>🗺 Your best lanes</RowT>
          {ln.map((l, i) => (
            <RowS key={i} style={{ marginTop: 0, paddingVertical: 3 }}>{l.lane + ' — ' + (l.trips || 0) + ' trips · ' + money(l.revenue || 0) + (l.rpm != null ? ' · $' + l.rpm + '/mi' : '')}</RowS>
          ))}
        </View>
      ) : null}
    </CpCard>
  );
}

// ---------------------------------------------------------------- alerts (:7144)

function Alerts({ trucks }: { trucks: Row[] }) {
  const [ck, setCk] = useState<Row | null>(() => peekRpc<Row>('cc_fleet_fmcsa_check') ?? null);
  const [mt, setMt] = useState<Row[]>(() => peekRpc<Row[]>('cc_fleet_maintenance') || []);
  const [alerts, setAlerts] = useState<Row[]>(() => peekRpc<Row[]>('cc_pocket_fleet_alerts') || []);
  useEffect(() => {
    let on = true;
    rpcCached<Row>('cc_fleet_fmcsa_check').then((v) => on && setCk(v), () => {});
    rpcCached<Row[]>('cc_fleet_maintenance').then((v) => on && setMt(v || []), () => {});
    rpcCached<Row[]>('cc_pocket_fleet_alerts').then((v) => on && setAlerts(v || []), () => {});
    return () => {
      on = false;
    };
  }, []);
  const f = ((ck && ck.findings) || []).filter((q: Row) => q && q.code !== 'no_fmcsa');
  const out: ReactNode[] = [];
  f.forEach((q: Row, i: number) =>
    out.push(
      <Banner key={'f' + i} tone={q.level === 'block' ? 'red' : q.level === 'warn' ? 'amber' : 'blue'} icon="alert" text={q.title}
        onPress={() => toast(q.detail + (ck && ck.safer_url ? '\n\nYour SAFER snapshot: ' + ck.safer_url : ''), q.level === 'block' ? 'urgent' : 'info', q.title)} />,
    ),
  );
  mt.forEach((q, i) => {
    const edit = () => openTruckForm(trucks.find((t) => t.id === q.id) || null);
    if (q.service_due) out.push(<Banner key={'s' + i} tone="amber" icon="tools" text={'Unit ' + (q.unit_no || '?') + ' — service due ' + String(q.next_service_date)} onPress={edit} />);
    if (q.inspection_due) out.push(<Banner key={'i' + i} tone="red" icon="alert" text={'Unit ' + (q.unit_no || '?') + ' — annual inspection expires ' + String(q.inspection_exp)} onPress={edit} />);
  });
  if (alerts.length)
    out.push(
      <CpCard key="c" style={{ borderLeftWidth: 4, borderLeftColor: '#f59e0b' }}>
        <CardHead title="Compliance alerts" sub={alerts.length + ' item' + (alerts.length === 1 ? '' : 's')} />
        {alerts.map((a, i) => (
          <CpRow key={i} style={[{ flexDirection: 'column', alignItems: 'flex-start', gap: 8 }, i === alerts.length - 1 ? { borderBottomWidth: 0 } : null]}>
            <View style={{ flexShrink: 1 }}>
              <RowT>{a.name + ' · ' + a.kind}</RowT>
              <RowS>{(a.days_left < 0 ? 'Expired ' + Math.abs(a.days_left) + ' days ago' : 'Expires in ' + a.days_left + ' days') + ' (' + a.expires_on + ')'}</RowS>
            </View>
            <Pill label={a.days_left < 0 ? 'expired' : 'soon'} tone={a.days_left < 0 ? 'red' : 'amber'} />
          </CpRow>
        ))}
      </CpCard>,
    );
  return out.length ? <View style={{ gap: 10 }}>{out}</View> : null;
}

// ---------------------------------------------------------------- Services you offer (:7257)

const SERVICES = ['Hazmat', 'Team drivers', 'Liftgate', 'Tarping', 'TWIC', 'Drop and hook', 'Expedited', 'White glove', 'Multi-stop', 'Pallet jack'];

function Services() {
  const [cur, setCur] = useState<string[] | null>(() => {
    const v = peekRpc<Row>('cc_my_services');
    return v === undefined ? null : (v && v.services) || [];
  });
  const [msg, setMsg] = useState('');
  useEffect(() => {
    let on = true;
    soft(rpcCached<Row>('cc_my_services'), {}).then((v) => on && setCur((v && v.services) || []));
    return () => {
      on = false;
    };
  }, []);
  const flip = async (o: string) => {
    const next = cur!.includes(o) ? cur!.filter((q) => q !== o) : [...cur!, o];
    setCur(next);
    try {
      await rpc('cc_set_my_services', { p_services: next });
      setMsg('Saved ✓ (live)');
      setTimeout(() => setMsg(''), 1600);
    } catch (e) {
      setMsg(errOf(e, 'Could not save.'));
    }
  };
  return (
    <CpCard>
      <CardHead title="Services you offer" sub="Live — the matching engine reads this on every run" />
      {!cur ? (
        <Muted>Loading…</Muted>
      ) : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {SERVICES.map((o) => (
              <Chip2 key={o} on={cur.includes(o)} onPress={() => flip(o)}>
                {o}
              </Chip2>
            ))}
          </View>
          {msg ? <RowS style={{ marginTop: 6 }}>{msg}</RowS> : null}
          <RowS style={{ marginTop: 8 }}>List every service your trucks can run — loads that require a service you have not listed are never auto-pushed to you; add one and the very next matching run includes you.</RowS>
        </>
      )}
    </CpCard>
  );
}

// ---------------------------------------------------------------- Service & maintenance (:7178)

const SVC_KINDS: [string, string][] = [['oil_change', 'Oil change'], ['tires', 'Tires'], ['brakes', 'Brakes'], ['inspection', 'Inspection'], ['dot_inspection', 'DOT inspection'], ['pm_service', 'PM service'], ['repair', 'Repair'], ['registration', 'Registration'], ['permit', 'Permit'], ['other', 'Other']];
const cap = (s: string) => s.replace(/(^|\s)\S/g, (c) => c.toUpperCase()); // text-transform: capitalize

function ServiceForm({ trucks, onClose, onSaved }: { trucks: Row[]; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState({ truck: '', kind: 'oil_change', date: '', odo: '', cost: '', vendor: '', notes: '', next: '' });
  const set = (patch: Partial<typeof v>) => setV((c) => ({ ...c, ...patch }));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await rpc('cc_fleet_service_add', { p: { truck_id: v.truck || null, kind: v.kind, service_date: v.date || null, odometer: v.odo || null, cost: v.cost || null, vendor: v.vendor.trim() || null, notes: v.notes.trim() || null, next_due_date: v.next || null } });
      onClose();
      onSaved();
    } catch (e) {
      setBusy(false);
      alertToast(errOf(e, 'Could not save.'));
    }
  };
  return (
    <Sheet title="Log service" onClose={onClose}>
      <View style={{ gap: 10 }}>
        <View style={{ gap: 4 }}>
          <RowS>Truck</RowS>
          <Select title="Truck" value={v.truck} onChange={(t) => set({ truck: t })} options={[['', 'No specific truck'], ...trucks.map((t): [string, string] => [String(t.id), 'Unit ' + t.unit_no])]} />
        </View>
        <View style={{ gap: 4 }}>
          <RowS>Type</RowS>
          <Select title="Type" value={v.kind} onChange={(t) => set({ kind: t })} options={SVC_KINDS} />
        </View>
        <View style={{ gap: 4 }}>
          <RowS>Service date</RowS>
          <DateField past label="Service date" value={v.date} onChange={(t) => set({ date: t })} />
        </View>
        <Field keyboardType="numeric" placeholder="Odometer (optional)" value={v.odo} onChangeText={(t) => set({ odo: t })} />
        <Field keyboardType="decimal-pad" placeholder="Cost (optional)" value={v.cost} onChangeText={(t) => set({ cost: t })} />
        <Field placeholder="Vendor / shop (optional)" value={v.vendor} onChangeText={(t) => set({ vendor: t })} />
        <Field placeholder="Notes (optional)" value={v.notes} onChangeText={(t) => set({ notes: t })} />
        <View style={{ gap: 4 }}>
          <RowS>Next due date</RowS>
          <DateField label="Next due date" value={v.next} onChange={(t) => set({ next: t })} />
        </View>
        <CpBtn title={busy ? 'Saving…' : 'Save'} disabled={busy} onPress={save} style={{ alignSelf: 'stretch' }} />
      </View>
    </Sheet>
  );
}

function ServiceLog({ trucks }: { trucks: Row[] }) {
  const [recs, setRecs] = useState<Row[] | null>(() => peekRpc<Row[]>('cc_fleet_service_list', { p_truck: null, p_limit: 100 }) ?? null);
  const [form, setForm] = useState(false);
  const load = useCallback(() => {
    soft(rpcCached<Row[]>('cc_fleet_service_list', { p_truck: null, p_limit: 100 }), []).then(setRecs);
  }, []);
  useEffect(() => {
    queueMicrotask(load);
  }, [load]);
  const del = (r: Row) =>
    ask('Delete this service record?', 'Delete', async () => {
      try {
        await rpc('cc_fleet_service_delete', { p_id: r.id });
        load();
      } catch (e) {
        alertToast(errOf(e, 'Could not delete.'));
      }
    });
  return (
    <CpCard>
      <CardHead title="Service & maintenance" sub="Log & track upkeep" />
      <CpBtn size="sm" title="+ Log service" onPress={() => setForm(true)} style={{ marginBottom: 12 }} />
      {!recs ? null : recs.length ? (
        recs.map((r) => (
          <Item key={r.id}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <RowT>{cap(String(r.kind || '').replace(/_/g, ' ')) + (r.truck_unit ? ' · Unit ' + r.truck_unit : '')}</RowT>
                <RowS>{[r.service_date, r.cost != null ? money(r.cost) : null, r.vendor].filter(Boolean).join(' · ')}</RowS>
              </View>
              <CpBtn size="sm" ghost title="Delete" onPress={() => del(r)} />
            </View>
            {r.next_due_date ? <RowS style={r.due_soon ? { color: '#d97706' } : undefined}>{(r.due_soon ? '⏰ ' : '') + 'Next due ' + r.next_due_date}</RowS> : null}
          </Item>
        ))
      ) : (
        <Muted>No service records yet. Log your first service.</Muted>
      )}
      {form ? <ServiceForm trucks={trucks} onClose={() => setForm(false)} onSaved={load} /> : null}
    </CpCard>
  );
}

// ---------------------------------------------------------------- Trucks & equipment (:6584)

/** loadingChip(profile) in economics.js :137 */
function LoadingChip({ prof }: { prof: Row }) {
  const { x } = useCp();
  const [fg, bg] =
    prof.code === 'ground_capable' ? [x('ok', '#34d399'), 'rgba(52,211,153,0.14)']
    : prof.code === 'dock_or_forklift' ? [x('link', '#7cc0ff'), 'rgba(8,131,247,0.14)']
    : prof.code === 'forklift_or_leveler' ? [x('gold', '#fbbf24'), 'rgba(251,191,36,0.14)']
    : [x('ink3', '#8ea2c3'), 'rgba(255,255,255,0.07)'];
  return (
    <View style={{ alignSelf: 'flex-start', backgroundColor: bg, borderWidth: 1, borderColor: fg + '55', borderRadius: 999, paddingVertical: 3, paddingHorizontal: 10 }}>
      <Text style={{ fontFamily: w[800], fontSize: 11.84, lineHeight: 18.35, color: fg }}>{(prof.code === 'unknown' ? '? ' : '') + prof.label}</Text>
    </View>
  );
}

function profilesOf(rows: Row[] | null | undefined) {
  const o: Record<string, Row> = {};
  (rows || []).forEach((r) => {
    if (r && r.id) o[r.id] = r.profile;
  });
  return o;
}

function Trucks({ trucks, drivers }: { trucks: Row[]; drivers: Row[] }) {
  const { p } = useCp();
  const [profiles, setProfiles] = useState<Record<string, Row>>(() => profilesOf(peekRpc<Row[]>('cc_truck_loading_profiles')));
  const [map, setMap] = useState<Record<string, string>>(() => peekRpc<Record<string, string>>('cc_pocket_truck_drivers') || {});
  const [saving, setSaving] = useState('');
  useEffect(() => {
    let on = true;
    rpcCached<Row[]>('cc_truck_loading_profiles').then((rows) => {
      if (!on) return;
      setProfiles(profilesOf(rows));
    }, () => {});
    rpcCached<Record<string, string>>('cc_pocket_truck_drivers').then((v) => on && setMap(v || {}), () => {});
    return () => {
      on = false;
    };
  }, [trucks]);
  const usable = drivers.filter((d) => (d.status || 'active') === 'active');
  // one driver per truck; choosing a driver already on another truck moves them (bl_fleet_0592)
  const setDriver = async (t: Row, now: string) => {
    setSaving(t.id);
    try {
      const r = await rpc<Row>('cc_pocket_set_truck_driver', { p_truck: t.id, p_driver: now || null });
      setMap((m) => {
        const o = { ...m };
        Object.keys(o).forEach((k) => { if (now && o[k] === now) delete o[k]; });
        if (now) o[t.id] = now;
        else delete o[t.id];
        return o;
      });
      toast(now ? ((r && r.driver_name) || 'Driver') + ' is now on Unit ' + t.unit_no + '.' : 'Unit ' + t.unit_no + ' has no driver set.', 'success', 'Fleet updated');
    } catch (e) {
      toast(errOf(e, 'Could not save the driver.'), 'urgent', 'Not saved');
    }
    setSaving('');
  };
  if (!trucks.length) return <Muted>No trucks yet. Add your first truck.</Muted>;
  return (
    <View>
      {trucks.map((t) => {
        const prof = profiles[t.id];
        return (
          <Item key={t.id}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <RowT>{'Unit ' + t.unit_no}</RowT>
                <RowS>{[t.equipment, t.plate ? 'Plate ' + t.plate : null].filter(Boolean).join(' · ') || '—'}</RowS>
                {prof ? <View style={{ marginTop: 6 }}><LoadingChip prof={prof} /></View> : null}
              </View>
              <CpBtn size="sm" ghost title="Edit" onPress={() => openTruckForm(t)} />
            </View>
            {usable.length ? (
              <View style={{ marginTop: 8 }}>
                <RowS>Driver on this truck</RowS>
                <View style={{ marginTop: 4, maxWidth: 320, opacity: saving === t.id ? 0.6 : 1 }} pointerEvents={saving === t.id ? 'none' : 'auto'}>
                  <Select title={'Driver on Unit ' + t.unit_no} value={map[t.id] || ''} onChange={(v) => setDriver(t, v)} options={[['', 'No driver set'], ...usable.map((d): [string, string] => [String(d.id), d.name || 'Driver'])]} />
                </View>
              </View>
            ) : (
              <RowS style={{ marginTop: 8 }}>
                No driver on this truck yet.{' '}
                <Text accessibilityRole="button" onPress={() => openDriverForm(null)} style={{ textDecorationLine: 'underline', color: p.ink2 }}>
                  Add a driver
                </Text>
              </RowS>
            )}
            {prof && prof.code === 'unknown' ? (
              <View style={{ marginTop: 8 }}>
                <Banner tone="amber" icon="alert" text={'Tell us about the ' + prof.ask + ' — until we know, we cannot promise a shipper how this truck loads'} onPress={() => openTruckForm(t)} />
              </View>
            ) : null}
          </Item>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------- the page

// every read the Fleet page's cards make — fetched together on the first visit so the page arrives whole
const FLEET_CARD_READS: [string, Record<string, unknown>?][] = [
  ['carrier_fleet_plan', {}], ['carrier_fleet_optimization', { p_days: 90 }], ['cc_fleet_fmcsa_check'], ['cc_fleet_maintenance'], ['cc_pocket_fleet_alerts'],
  ['cc_my_services'], ['cc_fleet_service_list', { p_truck: null, p_limit: 100 }], ['cc_truck_loading_profiles'], ['cc_pocket_truck_drivers'],
];
function shapeFleet(drivers: Row[] | null, trucks: Row[] | null, sd: Record<string, boolean> | null) {
  const tr = (trucks || []).map((r) => (r && sd && sd[r.id] !== undefined ? { ...r, has_side_door: sd[r.id] } : r));
  return { drivers: drivers || [], trucks: tr };
}
/** the page from the kept answers (lib/rcache); null until drivers and trucks have one */
function keptFleet() {
  const d = peekRpc<Row[]>('cc_pocket_drivers'), t = peekRpc<Row[]>('cc_pocket_trucks');
  if (d === undefined || t === undefined) return null;
  return shapeFleet(d, t, peekRpc<Record<string, boolean>>('cc_pocket_truck_side_doors') ?? null);
}

export default function Fleet() {
  const { p } = useCp();
  const { ov } = useCarrier();
  const [data, setData] = useState<{ drivers: Row[]; trucks: Row[] } | null>(() => keptFleet());
  const [failed, setFailed] = useState('');
  const [pulling, setPulling] = useState(false);
  const [round, setRound] = useState(0);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const load = useCallback(async () => {
    try {
      // the cards' reads go out with the main ones; the first reveal waits for them (at most 2.5 s) so it lands whole
      const first = !keptFleet();
      const [[drivers, trucks]] = await Promise.all([
        Promise.all([rpcCached<Row[]>('cc_pocket_drivers'), rpcCached<Row[]>('cc_pocket_trucks')]),
        first ? Promise.race([warm(FLEET_CARD_READS), new Promise((r) => setTimeout(r, 2500))]) : null,
      ]);
      // has_side_door comes from its own small call and is merged in (bl_fleet_0511)
      const sd = await rpcCached<Record<string, boolean>>('cc_pocket_truck_side_doors').catch(() => null);
      if (!alive.current) return;
      setFailed('');
      setData(shapeFleet(drivers, trucks, sd));
    } catch (e) {
      if (alive.current) setFailed(errOf(e, 'Failed to load.'));
    }
  }, []);
  useEffect(() => {
    hydrate().then(() => alive.current && setData((cur) => cur ?? keptFleet()));
    queueMicrotask(load);
  }, [load]);
  useEffect(() => onFleetSaved(load), [load]);

  const pull = async () => {
    setPulling(true);
    await load();
    setRound((n) => n + 1); // every card reads again
    setPulling(false);
  };

  if (failed && !data)
    return (
      <ScrollView contentContainerStyle={{ padding: 14 }} refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} />}>
        <CpCard>
          <Muted>{failed}</Muted>
        </CpCard>
      </ScrollView>
    );
  if (!data)
    return (
      <View style={{ flex: 1, backgroundColor: p.bg, padding: 14, gap: 14 }}>
        <SkelCard lines={2} />
        <SkelCard lines={2} tall={70} />
        <SkelCard lines={3} />
      </View>
    );
  const { drivers, trucks } = data;
  const n = Math.max(trucks.length, 1);
  return (
    <DeepScroll key={round} contentContainerStyle={{ padding: 14, paddingBottom: 28, gap: 14 }} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} />}>
      <FadeIn style={{ gap: 14 }}>
      <Alerts trucks={trucks} />
      <FleetPlan />
      <Optimization />
      <EldCard />
      <CpCard style={{ borderLeftWidth: 4, borderLeftColor: '#0883F7' }}>
        <RowT>{'🚚 Capacity: ' + n + ' load' + (n === 1 ? '' : 's') + ' at a time'}</RowT>
        <RowS style={{ marginTop: 4 }}>
          {trucks.length <= 1
            ? 'You can run ONE load at a time. Add another truck so a second load can be booked while the first is still rolling — each truck runs its own load, with its own driver. Add the truck below, add its driver, then tap “Invite & set permissions” so their phone tracks that load.'
            : 'Each of your ' + trucks.length + ' trucks can carry its own load at the same time (' + trucks.length + ' concurrent loads). Invite each driver to the app so every truck is tracked separately.'}
        </RowS>
      </CpCard>
      <DeepTarget tab="fleet" ids={['driver', 'drivers']}>
        <CpCard tour="fleet-list">
          <CardHead title="Drivers" sub={drivers.length + ' total'} />
          <DeepTarget tab="fleet" ids={['add-driver']} open={['add-driver']} onOpen={() => openDriverForm(null)} radius={12} style={{ alignSelf: 'flex-start', marginBottom: 12 }}>
            <CpBtn size="sm" title="+ Add driver" onPress={() => openDriverForm(null)} />
          </DeepTarget>
          <DriverAccess drivers={drivers} carrier={ov.carrier || 'Your carrier'} orgId={ov.org_id || null} />
        </CpCard>
      </DeepTarget>
      <DeepTarget tab="fleet" ids={['truck', 'trucks']}>
        <CpCard>
          <CardHead title="Trucks & equipment" sub={trucks.length + ' total'} />
          <DeepTarget tab="fleet" ids={['add-truck']} open={['add-truck']} onOpen={() => openTruckForm(null)} radius={12} style={{ alignSelf: 'flex-start', marginBottom: 12 }}>
            <CpBtn size="sm" title="+ Add truck" onPress={() => openTruckForm(null)} />
          </DeepTarget>
          <Trucks trucks={trucks} drivers={drivers} />
        </CpCard>
      </DeepTarget>
      <Services />
      <ServiceLog trucks={trucks} />
      </FadeIn>
    </DeepScroll>
  );
}
