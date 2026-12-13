// Building blocks of the dispatcher workspace (app/agent/dispatcher-workspace.js CSS :137-384 and the small builders
// :551-596, :899-900): the card, the field grid that folds its empty fields, the notice boxes, the outlined pill, the
// phone number, the line icons and the ask() sheet. Phone-first: everything is the web's ≤900 px layout.
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import * as Clipboard from 'expo-clipboard';
import { useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { CpBtn, CpCard, Icon } from '@/components/cp';
import { Field, Select, Sheet } from '@/components/cpx';
import { Glyph, GlyphTile } from '@/components/glyph';
import { toast } from '@/components/toast';
import { dialerAvailable, dialerCall } from '@/lib/agent-dialer';
import { STATUS } from '@/lib/agent-ws';
import { pickDoc, snapDoc, type Picked } from '@/lib/documents';
import { w } from '@/theme/cp';

import { useAx } from './kit';

// ---------------------------------------------------------------- icons: the web's names → the app's two line sets
const G: Record<string, string> = {
  clipboard: 'clipboard',
  truck: 'truck',
  phone: 'phone',
  chat: 'chat',
  mail: 'mail',
  chart: 'chart',
  pin: 'pin',
  clock: 'clock',
  alert: 'alert',
  building: 'building',
  user: 'user',
  dollar: 'wallet',
  doc: 'doc',
  globe: 'globe',
  scale: 'scale',
  filter: 'sliders',
  x: 'x',
  check: 'check',
  shield: 'shield',
  logout: 'logout',
  lock: 'lock',
  route: 'route',
  rocket: 'flask',
};
const I: Record<string, string> = {
  search: 'search',
  package: 'box',
  plus: 'plus',
  refresh: 'refresh',
  more: 'menu',
  paperclip: 'file',
  copy: 'copy',
  cog: 'cog',
  pen: 'pen',
  home: 'dash',
};
/** ic(name, size) — one call for every icon the workspace draws */
export function Ic({ name, size = 18, color, sw = 2 }: { name: string; size?: number; color: string; sw?: number }) {
  if (I[name]) return <Icon name={I[name]} size={size} color={color} sw={sw} />;
  return <Glyph name={G[name] || name} size={size} color={color} sw={sw} />;
}

/** the status → colour roles of STATUS (:125) */
export function useTone() {
  const { p, dark } = useAx();
  return (t: string) =>
    ({ gold: p.x.gold, link: p.x.link, ok: p.x.ok, pale: dark ? '#A7F3D0' : p.x.ok, ink3: p.x.ink3, ink2: p.x.ink2, danger: p.x.danger, orange: '#FC5305' })[t] || p.x.ink2;
}

// ---------------------------------------------------------------- .dw-card
export function WCard({
  icon,
  title,
  right,
  children,
  style,
  hero,
  tour,
}: {
  icon?: string;
  title?: ReactNode;
  right?: ReactNode;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  hero?: boolean;
  tour?: string;
}) {
  const { p, dark } = useAx();
  return (
    <CpCard tour={tour} hero={hero} style={[{ padding: 16, gap: 10 }, style]}>
      {title != null ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {icon ? <GlyphTile name={G[icon] || icon} dark={dark} size={32} /> : null}
          <Text accessibilityRole="header" style={{ flex: 1, fontFamily: w[800], fontSize: 15.5, lineHeight: 21, color: p.ink }}>
            {title}
          </Text>
          {right}
        </View>
      ) : null}
      {children}
    </CpCard>
  );
}

/** .dw-pill — outlined capsule in one colour */
export function OPill({ label, color, bg }: { label: string; color: string; bg?: string }) {
  return (
    <View style={{ borderWidth: 1, borderColor: color, borderRadius: 999, paddingVertical: 3, paddingHorizontal: 9, backgroundColor: bg }}>
      <Text numberOfLines={1} style={{ fontFamily: w[800], fontSize: 11, lineHeight: 14, letterSpacing: 0.3, color }}>
        {label}
      </Text>
    </View>
  );
}

/** pill(status) (:135) */
export function StatusPill({ s }: { s: string }) {
  const tone = useTone();
  const m = STATUS[s] || [s, 'ink2'];
  return <OPill label={m[0]} color={tone(m[1])} />;
}

// ---------------------------------------------------------------- notice boxes (.dw-warn / .dw-ok / .dw-info / .dw-avail / red)
export type NoteTone = 'warn' | 'ok' | 'info' | 'avail' | 'red';
export function Note({ tone, children, style }: { tone: NoteTone; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { dark } = useAx();
  const c = {
    warn: ['rgba(251,191,36,0.09)', 'rgba(251,191,36,0.45)'],
    ok: ['rgba(74,222,128,0.09)', 'rgba(74,222,128,0.4)'],
    info: ['rgba(8,131,247,0.09)', 'rgba(8,131,247,0.4)'],
    avail: [dark ? 'rgba(8,131,247,0.07)' : 'rgba(8,131,247,0.05)', 'rgba(124,192,255,0.3)'],
    red: ['rgba(239,68,68,0.06)', 'rgba(239,68,68,0.45)'],
  }[tone];
  return <View style={[{ borderRadius: 14, padding: 12, gap: 4, backgroundColor: c[0], borderWidth: 1, borderColor: c[1] }, style]}>{children}</View>;
}
/** a line of text inside a note or a card */
export function T({ children, tone, bold, italic, style, sel }: { children: ReactNode; tone?: string; bold?: boolean; italic?: boolean; style?: object; sel?: boolean }) {
  const { p } = useAx();
  return (
    <Text
      selectable={sel}
      style={[{ fontFamily: bold ? w[800] : w[400], fontStyle: italic ? 'italic' : 'normal', fontSize: 13.4, lineHeight: 20.5, color: tone || p.x.ink2 }, style]}
    >
      {children}
    </Text>
  );
}
/** the coloured bold heading of a note: icon + words */
export function NoteHead({ icon, color, children }: { icon?: string; color: string; children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {icon ? <Ic name={icon} size={16} color={color} /> : null}
      <Text style={{ flex: 1, fontFamily: w[800], fontSize: 13.6, lineHeight: 19, color }}>{children}</Text>
    </View>
  );
}

// ---------------------------------------------------------------- tel(n) (:899)
// The web's tel: link is caught by the LoadBoot softphone (dialer.js) so the call goes out on the dispatcher's
// LoadBoot line; so does the app's (dialer.tsx). When no line is on (none assigned, or the browser preview) a tap never
// opens the phone's own dialer — the contact rule forbids a personal phone: it says where calls go and offers the number to copy.
export function Tel({ n, small, ctx }: { n: string; small?: boolean; ctx?: { contact_name?: string; broker_contact_id?: string; booking_id?: string; load_id?: string } }) {
  const { p } = useAx();
  const copy = () => {
    Clipboard.setStringAsync(n)
      .then(() => toast('Copied ' + n, 'success'))
      .catch(() => toast('Could not copy', 'urgent'));
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={'Phone ' + n + '. Call with your LoadBoot phone'}
      onPress={() =>
        dialerAvailable()
          ? dialerCall(n, { source: 'click', ...(ctx || {}) })
          : toast('Call ' + n + ' with your LoadBoot phone — calls never go from a personal number. Long-press to copy.')
      }
      onLongPress={copy}
      hitSlop={8}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' }}
    >
      <Ic name="phone" size={small ? 12 : 13} color={p.x.link} />
      <Text style={{ fontFamily: w[700], fontSize: small ? 12.5 : 13.4, color: p.x.link }}>{n}</Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------- f(k, v) + .dw-grid with the phone fold (:398, :900)
export type Fv = { k: string; v: ReactNode; wide?: boolean; key?: string } | null;
export function FGrid({ items, style, extra }: { items: Fv[]; style?: StyleProp<ViewStyle>; /** cells appended after (the work sheet's own) */ extra?: ReactNode }) {
  const { p } = useAx();
  const [all, setAll] = useState(false);
  const list = items.filter(Boolean) as Exclude<Fv, null>[];
  const empty = (v: ReactNode) => v == null || v === '';
  const n = list.filter((f) => empty(f.v)).length;
  const show = all ? list : list.filter((f) => !empty(f.v));
  return (
    <View style={[{ gap: 0 }, style]}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 }}>
        {show.map((f, i) => (
          <View
            key={f.key || f.k + i}
            style={{ width: f.wide ? '100%' : '47%', flexGrow: f.wide ? 0 : 1, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: p.line, opacity: empty(f.v) ? 0.6 : 1 }}
          >
            <Text style={{ fontFamily: w[800], fontSize: 10.4, lineHeight: 14, letterSpacing: 0.6, textTransform: 'uppercase', color: p.x.ink3 }}>{f.k}</Text>
            {typeof f.v === 'string' || typeof f.v === 'number' || empty(f.v) ? (
              <Text selectable style={{ fontFamily: w[700], fontSize: 13.8, lineHeight: 20, color: p.ink, marginTop: 1 }}>
                {empty(f.v) ? '—' : String(f.v)}
              </Text>
            ) : (
              <View style={{ marginTop: 1 }}>{f.v}</View>
            )}
          </View>
        ))}
        {extra}
      </View>
      {n ? (
        <Pressable
          onPress={() => setAll(!all)}
          accessibilityRole="button"
          accessibilityState={{ expanded: all }}
          style={{ minHeight: 40, justifyContent: 'center', alignSelf: 'flex-start' }}
        >
          <Text style={{ fontFamily: w[700], fontSize: 12.8, color: p.x.link }}>{all ? 'Hide empty fields' : '+ ' + n + ' field' + (n === 1 ? '' : 's') + ' not on file'}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------- chips (.dw-chip; "no" = faded + struck through)
export function Chips({ items }: { items: [string, boolean][] }) {
  const { p } = useAx();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {items.map(([l, v]) => (
        <View
          key={l}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            borderRadius: 999,
            borderWidth: 1,
            borderColor: p.line,
            backgroundColor: p.x.panel,
            paddingVertical: 4,
            paddingHorizontal: 10,
            opacity: v ? 1 : 0.45,
          }}
        >
          <Ic name={v ? 'check' : 'x'} size={12} color={v ? p.x.ok : p.x.ink3} />
          <Text style={{ fontFamily: w[700], fontSize: 12.2, color: p.ink, textDecorationLine: v ? 'none' : 'line-through' }}>{l}</Text>
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------- ask() / confirmBox() (:577-596) as one sheet host
export type AskField = {
  key: string;
  label: string;
  type?: 'text' | 'textarea' | 'select' | 'number' | 'email' | 'tel';
  rows?: number;
  placeholder?: string;
  required?: boolean;
  value?: string;
  options?: [string, string][];
};
export type AskOpts = { title: string; text?: string; fields?: AskField[]; ok?: string; cancel?: string; danger?: boolean };
type AskState = { o: AskOpts; done: (v: Record<string, string> | null) => void } | null;
/** const [askNode, ask] = useAsk(); ask({...}) resolves the values or null (cancel / close). Render askNode once. */
export function useAsk(): [ReactNode, (o: AskOpts) => Promise<Record<string, string> | null>] {
  const [st, setSt] = useState<AskState>(null);
  const ask = (o: AskOpts) =>
    new Promise<Record<string, string> | null>((resolve) => {
      setSt({ o, done: resolve });
    });
  const node = st ? (
    <AskSheet
      key={st.o.title}
      o={st.o}
      onDone={(v) => {
        st.done(v);
        setSt(null);
      }}
    />
  ) : null;
  return [node, ask];
}
export const confirmBox = (ask: (o: AskOpts) => Promise<Record<string, string> | null>, title: string, text: string, ok?: string, danger?: boolean) =>
  ask({ title, text, ok, danger }).then((v) => v !== null);

function AskSheet({ o, onDone }: { o: AskOpts; onDone: (v: Record<string, string> | null) => void }) {
  const { p } = useAx();
  const [vals, setVals] = useState<Record<string, string>>(() =>
    Object.fromEntries((o.fields || []).map((f) => [f.key, f.value == null ? (f.type === 'select' && f.options ? f.options[0][0] : '') : String(f.value)])),
  );
  const [err, setErr] = useState('');
  const settled = useRef(false);
  const done = (v: Record<string, string> | null) => {
    if (settled.current) return;
    settled.current = true;
    onDone(v);
  };
  const submit = () => {
    for (const f of o.fields || [])
      if (f.required && !String(vals[f.key] || '').trim()) {
        setErr(f.label + ' is required.');
        return;
      }
    done(vals);
  };
  return (
    <Sheet title={o.title} onClose={() => done(null)}>
      {o.text ? <T style={{ lineHeight: 21 }}>{o.text}</T> : null}
      {(o.fields || []).map((f) => (
        <View key={f.key} style={{ gap: 6 }}>
          <Text style={{ fontFamily: w[700], fontSize: 13, color: p.label }}>{f.label + (f.required ? ' *' : '')}</Text>
          {f.type === 'select' ? (
            <Select title={f.label} value={vals[f.key]} options={f.options || []} onChange={(v) => setVals((s) => ({ ...s, [f.key]: v }))} />
          ) : (
            <Field
              value={vals[f.key]}
              onChangeText={(v) => {
                setErr('');
                setVals((s) => ({ ...s, [f.key]: v }));
              }}
              placeholder={f.placeholder}
              multiline={f.type === 'textarea'}
              keyboardType={f.type === 'number' ? 'decimal-pad' : f.type === 'email' ? 'email-address' : f.type === 'tel' ? 'phone-pad' : 'default'}
              autoCapitalize={f.type === 'email' ? 'none' : 'sentences'}
              style={f.type === 'textarea' ? { height: undefined, minHeight: 22 * (f.rows || 3) + 24, textAlignVertical: 'top', paddingTop: 12 } : undefined}
            />
          )}
        </View>
      ))}
      {err ? <Text style={{ fontFamily: w[700], fontSize: 13, color: p.x.danger }}>{err}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
        <CpBtn title={o.cancel || 'Cancel'} ghost onPress={() => done(null)} style={{ flex: 1 }} />
        <CpBtn title={o.ok || 'OK'} onPress={submit} fill={o.danger ? ['#FC5305', '#E04A04'] : undefined} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}

// ---------------------------------------------------------------- a labelled field + the ET date-time field (moved from ws-trucks)
export function Lbl({ k, children }: { k: string; children: ReactNode }) {
  const { p } = useAx();
  return (
    <View style={{ gap: 5 }}>
      <Text style={{ fontFamily: w[700], fontSize: 12.8, color: p.label }}>{k}</Text>
      {children}
    </View>
  );
}

/**
 * <input type="datetime-local"> holding US Eastern wall-clock time ("YYYY-MM-DDTHH:MM", see dtET/fromET): the phone's
 * own day + time pickers. The picker works in the phone's zone, so its wall clock is read as the ET wall clock.
 */
export function EtField({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const { p } = useAx();
  const [ios, setIos] = useState(false);
  const z = (n: number) => String(n).padStart(2, '0');
  const toDate = (s: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(s);
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : new Date();
  };
  const toStr = (d: Date) => d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + 'T' + z(d.getHours()) + ':' + z(d.getMinutes());
  if (Platform.OS === 'web') return <Field value={value} onChangeText={onChange} placeholder="YYYY-MM-DDTHH:MM" />;
  const open = () => {
    if (Platform.OS !== 'android') return setIos(!ios);
    DateTimePickerAndroid.open({
      value: toDate(value),
      mode: 'date',
      onValueChange: (_e, day) => {
        DateTimePickerAndroid.open({ value: day, mode: 'time', onValueChange: (_e2, at) => onChange(toStr(at)) });
      },
    });
  };
  const shown = value
    ? toDate(value).toLocaleString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET'
    : 'mm/dd/yyyy, --:-- --';
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label + ', US Eastern time'}
        onPress={open}
        style={{
          height: 46,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          borderWidth: 1,
          borderColor: p.fieldLine,
          borderRadius: 11,
          paddingHorizontal: 12,
          backgroundColor: p.field,
        }}
      >
        <Text style={{ flex: 1, fontFamily: w[400], fontSize: 14.72, color: value ? p.fieldInk : p.placeholder }}>{shown}</Text>
        {value ? (
          <Pressable onPress={() => onChange('')} accessibilityRole="button" accessibilityLabel={'Clear ' + label} hitSlop={10} style={{ padding: 4 }}>
            <Ic name="x" size={15} color={p.fieldInk} />
          </Pressable>
        ) : (
          <Ic name="clock" size={15} color={p.placeholder} />
        )}
      </Pressable>
      {ios ? <DateTimePicker value={toDate(value)} mode="datetime" display="inline" onValueChange={(_e, d) => onChange(toStr(d))} /> : null}
    </View>
  );
}

/** <input type="date"> holding a day ("YYYY-MM-DD", read as US Eastern like the web's dateET): the phone's day picker. */
export function DateField({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const { p } = useAx();
  const [ios, setIos] = useState(false);
  const z = (n: number) => String(n).padStart(2, '0');
  const toDate = (s: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    return m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : new Date();
  };
  const toStr = (d: Date) => d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate());
  if (Platform.OS === 'web') return <Field value={value} onChangeText={onChange} placeholder="YYYY-MM-DD" />;
  const open = () => {
    if (Platform.OS !== 'android') return setIos(!ios);
    DateTimePickerAndroid.open({ value: toDate(value), mode: 'date', onValueChange: (_e, day) => onChange(toStr(day)) });
  };
  const shown = value ? toDate(value).toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' }) : 'mm/dd/yyyy';
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={open}
        style={{
          height: 46,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          borderWidth: 1,
          borderColor: p.fieldLine,
          borderRadius: 11,
          paddingHorizontal: 12,
          backgroundColor: p.field,
        }}
      >
        <Text style={{ flex: 1, fontFamily: w[400], fontSize: 14.72, color: value ? p.fieldInk : p.placeholder }}>{shown}</Text>
        {value ? (
          <Pressable onPress={() => onChange('')} accessibilityRole="button" accessibilityLabel={'Clear ' + label} hitSlop={10} style={{ padding: 4 }}>
            <Ic name="x" size={15} color={p.fieldInk} />
          </Pressable>
        ) : (
          <Ic name="clock" size={15} color={p.placeholder} />
        )}
      </Pressable>
      {ios ? <DateTimePicker value={toDate(value)} mode="date" display="inline" onValueChange={(_e, d) => onChange(toStr(d))} /> : null}
    </View>
  );
}

/** the error line (.dw-err) — red text, nothing when empty */
export function ErrLine({ msg }: { msg?: string | null }) {
  const { p } = useAx();
  if (!msg) return null;
  return <Text style={{ fontFamily: w[700], fontSize: 13, lineHeight: 19, color: p.x.danger }}>{msg}</Text>;
}

/**
 * <input type="file" accept=".pdf,image/*"> — the file picked so far, with "Choose file" and (on a phone) "Take photo"
 * side by side, as the phone's own file box offers both.
 */
export function FilePick({ file, onPick, label }: { file: Picked | null; onPick: (f: Picked | null) => void; label: string }) {
  const { p } = useAx();
  const run = async (how: 'file' | 'photo') => {
    try {
      const f = how === 'file' ? await pickDoc(['pdf', 'jpg', 'jpeg', 'png', 'webp', 'heic']) : await snapDoc();
      if (f) onPick(f);
    } catch (e: any) {
      toast((e && e.message) || 'Could not open the file.', 'urgent');
    }
  };
  return (
    <View style={{ gap: 8 }}>
      <View
        style={{
          minHeight: 46,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          borderWidth: 1,
          borderColor: p.fieldLine,
          borderRadius: 11,
          paddingHorizontal: 12,
          backgroundColor: p.field,
        }}
      >
        <Ic name="doc" size={16} color={file ? p.x.link : p.placeholder} />
        <Text numberOfLines={1} style={{ flex: 1, fontFamily: w[400], fontSize: 14.4, color: file ? p.fieldInk : p.placeholder }}>
          {file ? file.name : 'No file chosen'}
        </Text>
        {file ? (
          <Pressable accessibilityRole="button" accessibilityLabel={'Remove ' + label} hitSlop={10} onPress={() => onPick(null)} style={{ padding: 4 }}>
            <Ic name="x" size={15} color={p.fieldInk} />
          </Pressable>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <CpBtn title="Choose file" size="sm" ghost icon="file" onPress={() => run('file')} style={{ flex: 1 }} />
        {Platform.OS === 'web' ? null : <CpBtn title="Take photo" size="sm" ghost icon="camera" onPress={() => run('photo')} style={{ flex: 1 }} />}
      </View>
    </View>
  );
}
