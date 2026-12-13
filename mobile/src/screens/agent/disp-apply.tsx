// The dispatcher application form (app/carrier/app.js :1338-1564): three sections, the Pakistan on-site question,
// the WhatsApp code under the phone, the load-board notice, CV / ID uploads, the re-application gate and Submit
// (dispatcher_apply). Words, order, checks and the saved payload are the web's.
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Platform, ScrollView, Text, View } from 'react-native';

import { CpBtn } from '@/components/cp';
import { Field, Select } from '@/components/cpx';
import { toast } from '@/components/toast';
import { useAgent } from '@/lib/agent';
import { dialForCountry, joinDial, splitDial } from '@/lib/agent-dial';
import { dispatcherApply, dispatcherSubmitId, PK_CITIES, type DispProfile } from '@/lib/agent-disp';
import { uploadDocument } from '@/lib/documents';
import { pickFile, takePhoto, type Picked } from '@/lib/my-loads';
import { useCp, w } from '@/theme/cp';

import { DAcademy, DHero, DSalary, DSteps, DWhat } from './disp-edu';
import { gateAnswers, gateRows, NO_ANS, ReapplyGate, type GateAns, type GateForm } from './disp-gate';
import { AgCard, Check, Checks, Collapse, Sub } from './kit';
import { DialSelect, PhoneVerifyBox } from './phone-verify';

const ID_TYPES: [string, string][] = [
  ['', 'Type of ID…'],
  ['national_id', 'National ID card (CNIC / NIN / Aadhaar / PhilSys …)'],
  ['passport', 'Passport'],
  ['driver_licence', 'Driver’s licence'],
];
const HOURS: [string, string][] = [
  ['', 'Hours available / week *'],
  ['20-30', '20–30'],
  ['30-40', '30–40'],
  ['40-50', '40–50'],
  ['50+', '50+'],
];
const ENGLISH: [string, string][] = [
  ['', 'English level *'],
  ['fluent', 'Fluent'],
  ['professional', 'Professional'],
  ['conversational', 'Conversational'],
  ['basic', 'Basic'],
];
const lvl = (first: string): [string, string][] => [
  ['', first],
  ['expert', 'Expert'],
  ['good', 'Good'],
  ['basic', 'Basic'],
];
const CAN_SOURCE: [string, string][] = [
  ['', 'How do you get load-board access today? *'],
  ['own_paid', 'My OWN paid subscription, in my name (DAT / Truckstop / 123Loadboard…)'],
  ['employer', 'Through an employer’s or a carrier’s login — I can log in and book myself'],
  ['none_willing', 'None right now — I will buy my own subscription before a trial starts'],
  ['none', 'None — I would need LoadBoot to provide access'],
  ['learning', 'I have not sourced loads yet — still learning'],
];
const PAYOUT: [string, string][] = [
  ['', 'How to pay your salary *'],
  ['payoneer', 'Payoneer'],
  ['wise', 'Wise'],
  ['bank', 'Local bank'],
  ['other', 'Other'],
];
const ONSITE: [string, string][] = [
  ['', 'Choose one *'],
  ['yes', 'Yes — I can work on-site at the Lahore office'],
  ['relocate', 'Yes — I would relocate to Lahore for it'],
  ['no', 'No — remote only'],
];
const BOARDS = ['DAT', 'Truckstop', 'Amazon Relay', 'Newtrul', '123Loadboard', 'Other'];
const OWN_BOARDS = ['DAT', 'Truckstop', '123Loadboard', 'Other board'];
type VRef = ComponentRef<typeof View>;
const SRC_NONE = 'Not yet — I have not sourced a load myself';
const SOURCES = [
  'Load board (DAT / Truckstop / 123Loadboard / Relay)',
  'Facebook or WhatsApp freight groups',
  'Brokers I already know (my own network)',
  'Direct shipper contacts',
  'Broker e-mail blasts',
  SRC_NONE,
];
const EQUIP = ['Dry Van', 'Reefer', 'Flatbed', 'Step Deck', 'Power Only', 'Hotshot', 'Box Truck', 'Cargo Van', 'Sprinter Van'];
const CITY_OPTS: [string, string][] = [['', 'Choose your city *'], ...PK_CITIES.map((c): [string, string] => [c, c]), ['__other', 'Other city (type it)']];

const boardOk = (v: string) => v === 'own_paid' || v === 'employer';
const isPk = (country: string) => /pakistan/i.test(country);
const str = (v: unknown) => (v === null || v === undefined || v === '' ? '' : String(v));
const arr = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);

type Form = {
  full_name: string;
  code: string;
  num: string;
  country: string;
  city: string;
  citySel: string;
  onsite: string;
  id_type: string;
  id_number: string;
  timezone: string;
  hours: string;
  us_overlap: boolean;
  years: string;
  trucks: string;
  english: string;
  negotiation: string;
  fmcsa: string;
  geography: string;
  tools: string;
  can_source: string;
  own: string[];
  ack: boolean;
  sources: string[];
  boards: string[];
  equip: string[];
  network: string;
  payout: string;
  refs: string;
  note: string;
  linkedin: string;
};

/** prefill9 — the closed or draft application fills the form back in */
function initial(prof: DispProfile | null): Form {
  const ps = (prof && prof.skills) || {};
  const ph = splitDial(str(prof && prof.phone));
  const country = str(prof && prof.country);
  let city = str(prof && prof.city);
  const code = ph.code || (country ? dialForCountry(country) : '');
  let citySel = '';
  if (isPk(country)) {
    const known = PK_CITIES.find((c) => c.toLowerCase() === city.trim().toLowerCase());
    if (known) city = known;
    citySel = known || (city.trim() ? '__other' : '');
  }
  const can = str(ps.board_status);
  return {
    full_name: str(prof && prof.full_name),
    code,
    num: ph.code ? ph.rest : ph.rest,
    country,
    city,
    citySel,
    onsite: str(ps.onsite_lahore),
    id_type: '',
    id_number: '',
    timezone: str(ps.timezone),
    hours: str(ps.availability_hours),
    us_overlap: !!ps.us_hours_overlap,
    years: str(prof && prof.years_exp),
    trucks: str(ps.trucks_handled),
    english: str(prof && prof.english_level),
    negotiation: str(ps.negotiation),
    fmcsa: str(ps.fmcsa_hos),
    geography: str(ps.us_geography),
    tools: str(ps.tools),
    can_source: can,
    own: boardOk(can) ? OWN_BOARDS.filter((b) => arr(ps.own_board_access).some((o) => String(o).replace(' (own login)', '') === b)) : [],
    ack: false,
    sources: SOURCES.filter((s) => arr(ps.sourcing_channels).includes(s)),
    boards: BOARDS.filter((b) => arr(prof && prof.load_boards).includes(b)),
    equip: EQUIP.filter((e) => arr(ps.equipment).includes(e)),
    network: str(ps.network_desc),
    payout: str(ps.payout_pref),
    refs: arr(prof && prof.refs).join('\n'),
    note: str(ps.note),
    linkedin: str(ps.linkedin),
  };
}

type Doc = { path: string | null; name: string | null; line: string; tone: 'ink3' | 'ok' | 'gold' | 'danger' };
const docInit = (path?: string | null, name?: string | null): Doc =>
  name
    ? { path: path || null, name, line: '✓ ' + name + ' — already on file (upload again to replace)', tone: 'ok' }
    : { path: path || null, name: name || null, line: 'PDF, JPG or PNG · up to 15 MB', tone: 'ink3' };

export function DispApply({ prof, onDone }: { prof: DispProfile | null; onDone: () => void }) {
  const { p, dark } = useCp();
  const x = p.x;
  const { go } = useAgent();
  const reapplying = !!(prof && prof.status === 'applied' && Number(prof.reapply_count || 0) > 0);
  const [f, setF] = useState<Form>(() => initial(prof));
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((o) => ({ ...o, [k]: v }));
  const [cv, setCv] = useState<Doc>(() => docInit(prof?.skills?.cv_doc, prof?.skills?.cv_name));
  const [idd, setIdd] = useState<Doc>(() => docInit(prof?.skills?.id_doc, prof?.skills?.id_name));
  const [upBusy, setUpBusy] = useState<'' | 'cv' | 'id'>('');
  const [ans, setAns] = useState<GateAns>(NO_ANS);
  const [pv, setPv] = useState({ required: false, verified: false });
  const [check, setCheck] = useState(0);
  const [open, setOpen] = useState([true, false, false]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const content = useRef<VRef>(null);
  const anchors = useRef<Record<string, VRef | null>>({});
  const anchor = (k: string) => (r: VRef | null) => {
    anchors.current[k] = r;
  };

  const pk = isPk(f.country);
  const phone = joinDial(f.code, f.num);
  const hasCode = /^\+[1-9]/.test(phone);
  const showOwn = boardOk(f.can_source);
  const showWarn = !!f.can_source && !boardOk(f.can_source);
  const srcOk = f.sources.length > 0 && !f.sources.includes(SRC_NONE);
  const gf: GateForm = {
    board: f.can_source,
    english: f.english,
    years: f.years,
    trucks: f.trucks,
    hours: f.hours,
    overlap: f.us_overlap,
    note: f.note,
    cv: cv.path,
    id: idd.path,
    channels: f.sources,
    channelsOk: srcOk,
  };
  const gate = reapplying ? gateRows(prof, gf, ans) : null;

  /** focus9 — say what is missing, open its section and bring it into view */
  const focus = (key: string, sec: number | null, text: string) => {
    setMsg(text);
    toast(text, 'warning');
    if (sec != null && !open[sec]) setOpen((o) => o.map((v, i) => (i === sec ? true : v)));
    setTimeout(() => {
      const a = anchors.current[key];
      const c = content.current;
      if (!a || !c) return;
      a.measureLayout(
        c,
        (_x: number, y: number) => scroll.current?.scrollTo({ y: Math.max(0, y - 90), animated: true }),
        () => {},
      );
    }, 60);
  };

  // board change: boardSync() clears the own-board ticks when the answer is not a working login
  const setBoard = (v: string) => setF((o) => ({ ...o, can_source: v, own: boardOk(v) ? o.own : [] }));
  const setCountry = (v: string) => {
    setF((o) => {
      const n = { ...o, country: v };
      if (isPk(v) && !isPk(o.country)) {
        const known = PK_CITIES.find((c) => c.toLowerCase() === o.city.trim().toLowerCase());
        n.city = known || o.city;
        n.citySel = known || (o.city.trim() ? '__other' : '');
      }
      return n;
    });
  };
  const countryDone = () => {
    if (!f.code) {
      const c = dialForCountry(f.country);
      if (c) {
        set('code', c);
        setCheck((n) => n + 1);
      }
    }
  };
  const setCity = (v: string) => setF((o) => (v === '__other' ? { ...o, citySel: v, city: '' } : { ...o, citySel: v, city: v }));

  const upload = async (which: 'cv' | 'id', how: 'file' | 'photo') => {
    const setDoc = which === 'cv' ? setCv : setIdd;
    let file: Picked | null = null;
    try {
      file = how === 'photo' ? await takePhoto() : await pickFile();
    } catch (e) {
      setDoc((d) => ({ ...d, line: 'Upload failed — ' + ((e as Error).message || 'try again'), tone: 'danger' }));
      return;
    }
    if (!file) return;
    setUpBusy(which);
    setDoc((d) => ({ ...d, line: 'Uploading…', tone: 'ink3' }));
    try {
      if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) throw new Error('Choose a PDF, JPG or PNG file. Save Word documents as PDF first.');
      if (!file.size || file.size > 15 * 1024 * 1024) throw new Error('Choose a file between 1 byte and 15 MB.');
      const m = await uploadDocument(file, which === 'cv' ? 'dispatcher_cv' : 'dispatcher_id');
      if (which === 'id' && prof) {
        const r = await dispatcherSubmitId(m.path, m.fileName);
        if (r && r.error) throw new Error(r.error);
        setDoc({ path: m.path, name: m.fileName, line: '✓ ' + m.fileName + ' — saved to your profile.', tone: 'ok' });
      } else setDoc({ path: m.path, name: m.fileName, line: '✓ ' + m.fileName + ' — attached, not yet saved. Submit the form to store it.', tone: 'gold' });
    } catch (e) {
      setDoc((d) => ({ ...d, line: 'Upload failed — ' + ((e as Error).message || 'try again'), tone: 'danger' }));
    } finally {
      setUpBusy('');
    }
  };

  const submit = async () => {
    if (busy) return;
    const req: [string, number, boolean, string][] = [
      ['full_name', 0, !f.full_name.trim(), 'your full name'],
      ['country', 0, !f.country.trim(), 'your country'],
      ['city', 0, pk && !f.city.trim(), 'your city (required for applicants in Pakistan)'],
      ['onsite', 0, pk && !f.onsite, 'whether you can work on-site at our Lahore office'],
      ['phone', 0, f.num.replace(/\D/g, '').length < 6, 'your phone / WhatsApp number'],
      ['phone', 0, !hasCode, 'your country code (choose it from the list next to your number)'],
      ['phone', 0, pv.required && !pv.verified, 'the WhatsApp code for your number (tap “Verify on WhatsApp” under the phone field)'],
      ['id_type', 0, !f.id_type, 'the type of your government ID'],
      ['id_number', 0, f.id_number.replace(/[^A-Za-z0-9]/g, '').length < 5, 'your government ID number'],
      ['hours', 0, !f.hours, 'hours available per week'],
      ['english', 1, !f.english, 'your English level'],
      ['can_source', 1, !f.can_source, 'how you get load-board access today'],
      ['payout', 2, !f.payout, 'how you want to be paid'],
    ];
    const miss = req.find((r) => r[2]);
    if (miss) return focus(miss[0], miss[1], 'Required (*): ' + miss[3] + '.');
    if (gate) {
      const bad = gate.rows.find((r) => !r.ok);
      if (bad) return focus('gate', null, bad.fail());
    }
    if (showOwn && !f.own.length) return focus('can_source', 1, 'Please tick which load board(s) you can log into.');
    if (!f.sources.length) return focus('sources', 1, 'Section 2: tick how you find loads yourself.');
    if (showWarn && !f.ack) return focus('can_source', 1, 'Please confirm the load-board notice (section 2) before submitting.');
    if (!cv.path) {
      setMsg('Please upload your CV / résumé before submitting.');
      toast('Please upload your CV / résumé before submitting.', 'warning');
      return;
    }
    setBusy(true);
    setMsg('');
    const legacy = {
      can: boardOk(f.can_source) ? 'yes_independent' : f.can_source === 'learning' ? 'learning' : 'yes_with_board',
      own: boardOk(f.can_source) ? f.own.map((b) => b + (f.can_source === 'own_paid' ? ' (own login)' : ' (employer login)')) : ['No own access'],
    };
    const skills: Record<string, unknown> = {
      onsite_lahore: pk ? f.onsite || null : null,
      availability_hours: f.hours,
      timezone: f.timezone.trim(),
      us_hours_overlap: f.us_overlap,
      trucks_handled: f.trucks || null,
      equipment: f.equip,
      negotiation: f.negotiation,
      fmcsa_hos: f.fmcsa,
      us_geography: f.geography,
      tools: f.tools.trim(),
      can_source_loads: legacy.can,
      own_board_access: legacy.own,
      board_status: f.can_source,
      board_ack: f.ack,
      sourcing_channels: f.sources,
      network_desc: f.network.trim(),
      payout_pref: f.payout,
      note: f.note.trim(),
      linkedin: f.linkedin.trim(),
      cv_doc: cv.path,
      cv_name: cv.name,
      id_doc: idd.path,
      id_name: idd.name,
    };
    if (gate) skills.reapply_gap = gateAnswers(gate, gf, ans);
    const refs = f.refs
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const payload = {
      full_name: f.full_name.trim(),
      phone,
      country: f.country.trim(),
      city: f.city.trim(),
      english_level: f.english,
      years_exp: f.years || null,
      load_boards: f.boards,
      skills,
      refs,
      id_type: f.id_type,
      id_number: f.id_number.trim(),
    };
    let r: any;
    try {
      r = await dispatcherApply(payload, true);
    } catch (e) {
      r = { error: (e as Error).message || 'error' };
    }
    if (r && r.error) {
      setMsg(String(r.error));
      toast(String(r.error), 'urgent');
      setBusy(false);
      return;
    }
    setBusy(false);
    onDone();
    go('dashboard');
  };

  const area = { height: undefined, minHeight: 60, paddingVertical: 10, textAlignVertical: 'top' as const };
  const tone = (t: Doc['tone']) => x[t];

  const up = (which: 'cv' | 'id', d: Doc) => (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <CpBtn title="Choose file" icon="upload" ghost disabled={!!upBusy} busy={upBusy === which} onPress={() => upload(which, 'file')} style={{ flex: 1 }} />
        {Platform.OS !== 'web' ? <CpBtn title="Take photo" icon="camera" ghost disabled={!!upBusy} onPress={() => upload(which, 'photo')} style={{ flex: 1 }} /> : null}
      </View>
      <Text style={{ fontFamily: w[400], fontSize: 13, lineHeight: 19, color: tone(d.tone) }}>{d.line}</Text>
    </View>
  );

  return (
    <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={{ padding: 14, paddingBottom: 110 }}>
      <View ref={content} collapsable={false} style={{ gap: 14 }}>
        <View ref={anchor('gate')} collapsable={false}>
          {gate ? <ReapplyGate g={gate} prof={prof!} ans={ans} setAns={setAns} /> : <DHero />}
        </View>
        <AgCard icon="user" title={reapplying ? 'Your re-application' : 'Apply to become a LoadBoot Dispatcher'} tour="disp-apply">
          <Sub style={{ lineHeight: 23.4 }}>
            {reapplying
              ? 'Your previous answers are already filled in below — update what has changed, close the points at the top, then submit. Re-application ' +
                Number(prof?.reapply_count || 1) +
                ' of 3.'
              : 'This is a SALARIED role dispatching for assigned US carriers — base + per-active-truck + performance bonus, starting when a carrier is assigned. Strict screening (skills test + paid trial) before hiring. Fill each section below.'}
          </Sub>

          <Collapse title="1 · About you" open={open[0]} onToggle={(v) => setOpen((o) => [v, o[1], o[2]])}>
            <Grp k="full_name" label="Full name *" anchor={anchor}>
              <Field value={f.full_name} onChangeText={(t) => set('full_name', t)} placeholder="Full name" autoComplete="name" />
            </Grp>
            <Grp k="country" label="Country *" anchor={anchor}>
              <Field value={f.country} onChangeText={setCountry} onEndEditing={countryDone} placeholder="Country" autoComplete="country" />
            </Grp>
            <Grp k="city" label={pk ? 'City *' : 'City'} anchor={anchor}>
              {pk ? <Select title="City" value={f.citySel} options={CITY_OPTS} onChange={setCity} /> : null}
              {!pk || f.citySel === '__other' ? (
                <Field value={f.city} onChangeText={(t) => set('city', t)} placeholder={pk ? 'Type your city' : 'City'} style={pk ? { marginTop: 8 } : undefined} />
              ) : null}
            </Grp>
            {pk ? (
              <View
                ref={anchor('onsite')}
                collapsable={false}
                style={{
                  marginTop: 12,
                  marginBottom: 6,
                  padding: 16,
                  paddingHorizontal: 18,
                  borderRadius: 16,
                  borderWidth: 1.5,
                  borderColor: 'rgba(8,131,247,0.35)',
                  backgroundColor: dark ? 'rgba(8,131,247,0.10)' : '#EEF6FF',
                }}
              >
                <Text style={{ fontFamily: w[800], fontSize: 15.5, lineHeight: 21, color: p.ink }}>LoadBoot Lahore office — on-site dispatcher roles</Text>
                <Sub style={{ marginTop: 5, marginBottom: 10, lineHeight: 21.5 }}>
                  We are building an on-site dispatch team in Lahore: you work from our office, with the team lead beside you. Would you be available to work on-site? Your answer
                  does not affect a remote application.
                </Sub>
                <Select title="On-site at the Lahore office" value={f.onsite} options={ONSITE} onChange={(v) => set('onsite', v)} />
              </View>
            ) : null}
            <Grp k="phone" label="Phone / WhatsApp * (choose your country code, then type the number)" anchor={anchor}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <DialSelect
                  value={f.code}
                  onChange={(c) => {
                    set('code', c);
                    setCheck((n) => n + 1);
                  }}
                  textColor={p.fieldInk}
                  style={{ width: 128, height: 46, borderWidth: 1, borderColor: p.fieldLine, borderRadius: 12, backgroundColor: p.field, paddingHorizontal: 11 }}
                />
                <Field
                  value={f.num}
                  onChangeText={(t) => set('num', t)}
                  onEndEditing={() => setCheck((n) => n + 1)}
                  placeholder="Number without the country code"
                  keyboardType="phone-pad"
                  autoComplete="tel"
                  style={{ flex: 1, minWidth: 0 }}
                />
              </View>
            </Grp>
            <View style={{ marginTop: 8 }}>
              <PhoneVerifyBox phone={phone || null} check={check} onStatus={(required, verified) => setPv({ required, verified })} ink={p.ink} mut={x.ink3} />
            </View>
            <Grp k="id_type" label="Government ID *" anchor={anchor}>
              <Select title="Government ID" value={f.id_type} options={ID_TYPES} onChange={(v) => set('id_type', v)} />
            </Grp>
            <Grp k="id_number" label="ID number *" anchor={anchor}>
              <Field value={f.id_number} onChangeText={(t) => set('id_number', t)} placeholder="ID number, exactly as printed" autoCapitalize="characters" autoCorrect={false} />
            </Grp>
            <Sub style={{ marginTop: 4, marginBottom: 6, lineHeight: 20.8 }}>
              One application per person. Your ID number and phone are checked against earlier applications — a new e-mail address does not start a new record. The number is kept
              private and never shown to carriers.
            </Sub>
            <Grp k="timezone" label="Timezone" anchor={anchor}>
              <Field value={f.timezone} onChangeText={(t) => set('timezone', t)} placeholder="Your timezone (e.g. PKT / GMT+5)" />
            </Grp>
            <Grp k="hours" label="Hours available per week *" anchor={anchor}>
              <Select title="Hours available per week" value={f.hours} options={HOURS} onChange={(v) => set('hours', v)} />
            </Grp>
            <Check on={f.us_overlap} onChange={(v) => set('us_overlap', v)} label="I can overlap with US business hours" style={{ marginTop: 4 }} />
          </Collapse>

          <Collapse title="2 · Experience & skills" open={open[1]} onToggle={(v) => setOpen((o) => [o[0], v, o[2]])}>
            <Grp k="years" label="Years of US dispatch experience" anchor={anchor}>
              <Field value={f.years} onChangeText={(t) => set('years', t.replace(/[^\d.]/g, ''))} placeholder="Years of US dispatch experience" keyboardType="decimal-pad" />
            </Grp>
            <Grp k="trucks" label="Most trucks managed at once" anchor={anchor}>
              <Field value={f.trucks} onChangeText={(t) => set('trucks', t.replace(/\D/g, ''))} placeholder="Trucks you’ve managed (most at once)" keyboardType="number-pad" />
            </Grp>
            <Grp k="can_source" label="Your load-board access *" anchor={anchor}>
              <Select title="Your load-board access" value={f.can_source} options={CAN_SOURCE} onChange={setBoard} />
              {showOwn ? (
                <>
                  <Sub style={{ marginTop: 6, marginBottom: 2 }}>Which board(s) can you log into and book on? *</Sub>
                  <Checks options={OWN_BOARDS} value={f.own} onChange={(v) => set('own', v)} cols={2} />
                </>
              ) : null}
              {showWarn ? (
                <View
                  accessibilityRole="alert"
                  style={{
                    marginTop: 8,
                    padding: 10,
                    paddingHorizontal: 12,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: 'rgba(252,83,5,0.5)',
                    backgroundColor: 'rgba(252,83,5,0.08)',
                  }}
                >
                  <Text style={{ fontFamily: w[400], fontSize: 13.6, lineHeight: 21.8, color: dark ? '#FDBA74' : x.warn }}>
                    This role requires working load-board access from week one and loads you find and book yourself. The subscription does not have to be in your name — an
                    employer’s or a carrier’s login is fine — but you must be able to log in today. Applications with no board access are not being moved forward right now. If that
                    changes, pick one of the first two options — otherwise you can still submit and we will keep your details.
                  </Text>
                  <Check on={f.ack} onChange={(v) => set('ack', v)} label="I understand and want to submit anyway" style={{ marginTop: 4 }} />
                </View>
              ) : null}
            </Grp>
            <Grp k="sources" label="How do you find loads yourself? Tick every route you actually use *" anchor={anchor}>
              <Checks options={SOURCES} value={f.sources} onChange={(v) => set('sources', v)} exclusive={SRC_NONE} />
            </Grp>
            <Grp k="boards" label="Load boards you can operate" anchor={anchor}>
              <Checks options={BOARDS} value={f.boards} onChange={(v) => set('boards', v)} cols={2} />
            </Grp>
            <Grp k="network" label="Existing freight network (brokers/shippers)" anchor={anchor}>
              <Field
                multiline
                value={f.network}
                onChangeText={(t) => set('network', t)}
                placeholder="Existing freight network — brokers/shippers you already work with (names or “none”)"
                style={{ ...area, minHeight: 56 }}
              />
            </Grp>
            <Grp k="equip" label="Equipment you know" anchor={anchor}>
              <Checks options={EQUIP} value={f.equip} onChange={(v) => set('equip', v)} cols={2} />
            </Grp>
            <Grp k="english" label="English level *" anchor={anchor}>
              <Select title="English level" value={f.english} options={ENGLISH} onChange={(v) => set('english', v)} />
            </Grp>
            <Grp k="negotiation" label="Rate negotiation" anchor={anchor}>
              <Select title="Rate negotiation" value={f.negotiation} options={lvl('Rate negotiation')} onChange={(v) => set('negotiation', v)} />
            </Grp>
            <Grp k="fmcsa" label="FMCSA / HOS knowledge" anchor={anchor}>
              <Select title="FMCSA / HOS knowledge" value={f.fmcsa} options={lvl('FMCSA / HOS rules')} onChange={(v) => set('fmcsa', v)} />
            </Grp>
            <Grp k="geography" label="US geography / lanes" anchor={anchor}>
              <Select title="US geography / lanes" value={f.geography} options={lvl('US geography / lanes')} onChange={(v) => set('geography', v)} />
            </Grp>
            <Grp k="tools" label="Tools you know" anchor={anchor}>
              <Field value={f.tools} onChangeText={(t) => set('tools', t)} placeholder="Tools you know (TMS, ELD, etc.)" />
            </Grp>
          </Collapse>

          <Collapse title="3 · References, pay & documents" open={open[2]} onToggle={(v) => setOpen((o) => [o[0], o[1], v])}>
            <Grp k="refs" label="References" anchor={anchor}>
              <Field multiline value={f.refs} onChangeText={(t) => set('refs', t)} placeholder="References — name + contact (one per line)" style={area} />
            </Grp>
            <Grp k="payout" label="How should we pay your salary? *" anchor={anchor}>
              <Select title="How should we pay your salary?" value={f.payout} options={PAYOUT} onChange={(v) => set('payout', v)} />
            </Grp>
            <Grp k="note" label="Why should we hire you?" anchor={anchor}>
              <Field
                multiline
                value={f.note}
                onChangeText={(t) => set('note', t)}
                placeholder="Why should we hire you? Carriers/lanes you’ve run, brokers you know, results."
                style={{ ...area, minHeight: 80 }}
              />
            </Grp>
            <Grp k="linkedin" label="LinkedIn / résumé link" anchor={anchor}>
              <Field value={f.linkedin} onChangeText={(t) => set('linkedin', t)} placeholder="LinkedIn or résumé link" autoCapitalize="none" keyboardType="url" />
            </Grp>
            <Grp k="cv" label="Upload your CV / résumé *" anchor={anchor}>
              {up('cv', cv)}
            </Grp>
            <Grp k="idd" label="Government ID (optional — speeds up hiring)" anchor={anchor}>
              {up('id', idd)}
            </Grp>
          </Collapse>

          {msg ? (
            <Text accessibilityRole="alert" style={{ fontFamily: w[600], fontSize: 13.6, lineHeight: 20, color: x.danger }}>
              {msg}
            </Text>
          ) : null}
          <CpBtn title={busy ? 'Submitting…' : reapplying ? 'Submit my re-application' : 'Submit application'} size="lg" busy={busy} disabled={busy} onPress={submit} />
        </AgCard>
        <DSteps status={null} />
        <DSalary />
        <DWhat />
        <DAcademy />
      </View>
    </ScrollView>
  );
}

/** grp(label, node) — a labelled field with an anchor the form can scroll to */
function Grp({ k, label, anchor, children }: { k: string; label: string; anchor: (k: string) => (r: VRef | null) => void; children: ReactNode }) {
  return (
    <View ref={anchor(k)} collapsable={false} style={{ marginTop: 8 }}>
      <Sub style={{ marginBottom: 4 }}>{label}</Sub>
      {children}
    </View>
  );
}
