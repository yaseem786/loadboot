// Small pieces of the onboarding wizard: the labelled field (.cp-fld), the text field with a suggestion list
// (<input list="lb-uscities"> / "lb-factors"), and the COI holder box (lbCoiHolderBlock, app.js :8277).
import * as Clipboard from 'expo-clipboard';
import { useState, type ReactNode } from 'react';
import { Pressable, Text, View, type TextInputProps } from 'react-native';

import { CpBtn, Icon, RowS, RowT } from '@/components/cp';
import { Field } from '@/components/cpx';
import { DOC_GUIDE, LB_COI_HOLDER_BLOCK } from '@/lib/documents';
import { useCp, w } from '@/theme/cp';

/** <label class="cp-fld"><span class="cp-row-t">label</span> …</label> */
export function Fld({ label, sub, children }: { label: string; sub?: string; children?: ReactNode }) {
  return (
    <View style={{ gap: 5 }}>
      <View>
        <RowT>{label}</RowT>
        {sub ? <RowS style={{ marginTop: 0 }}>{sub}</RowS> : null}
      </View>
      {children}
    </View>
  );
}

/** a text field whose <datalist> becomes a short list of matches under it while it has focus */
export function SuggestField({ list, value, onChangeText, ...rest }: TextInputProps & { list: string[] | null; value: string; onChangeText: (v: string) => void }) {
  const { p } = useCp();
  const [focus, setFocus] = useState(false);
  const q = value.trim().toLowerCase();
  const hits = !list || !focus ? [] : (q ? list.filter((c) => c.toLowerCase().startsWith(q)).concat(list.filter((c) => !c.toLowerCase().startsWith(q) && c.toLowerCase().includes(q))) : list).filter((c) => c.toLowerCase() !== q).slice(0, 6);
  return (
    <View>
      <Field value={value} onChangeText={onChangeText} onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 150)} {...rest} />
      {hits.length ? (
        <View style={{ marginTop: 4, borderWidth: 1, borderColor: p.fieldLine, borderRadius: 11, backgroundColor: p.field, overflow: 'hidden' }}>
          {hits.map((c, i) => (
            <Pressable key={c} accessibilityRole="button" onPress={() => (onChangeText(c), setFocus(false))} style={({ pressed }) => ({ paddingVertical: 11, paddingHorizontal: 12, borderTopWidth: i ? 1 : 0, borderTopColor: p.line, backgroundColor: pressed ? p.line : 'transparent', flexDirection: 'row', alignItems: 'center', gap: 8 })}>
              <Icon name="pin" size={14} color={p.ink2} />
              <Text style={{ flex: 1, fontFamily: w[500], fontSize: 14, color: p.fieldInk }}>{c}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** lbCoiHolderBlock — the box that sends most certificates back, copy-ready on the COI row */
export function CoiHolderBlock({ carrier }: { carrier: string }) {
  const { p } = useCp();
  const [done, setDone] = useState('');
  const copy = async (k: string, text: string) => {
    await Clipboard.setStringAsync(text);
    setDone(k);
    setTimeout(() => setDone(''), 3000);
  };
  return (
    <View style={{ marginTop: 8, marginBottom: 6, borderWidth: 1, borderColor: p.line, borderLeftWidth: 4, borderLeftColor: '#FC5305', borderRadius: 14, padding: 14, backgroundColor: 'rgba(252,83,5,0.06)' }}>
      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
        <View style={{ marginTop: 3 }}>
          <Icon name="alert" size={15} color="#FC5305" sw={2} />
        </View>
        <RowT style={{ flex: 1, fontSize: 14.72 }}>Before you call your agent — the box that sends most certificates back</RowT>
      </View>
      <RowS style={{ marginTop: 4 }}>Your coverage is usually already right. What gets a certificate rejected is the CERTIFICATE HOLDER box naming your own company, your factor, or a monitoring service. It has to read exactly this:</RowS>
      <View style={{ marginVertical: 9, paddingVertical: 11, paddingHorizontal: 13, borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(252,83,5,0.55)', borderRadius: 10 }}>
        <Text style={{ fontFamily: w[800], fontSize: 14.4, lineHeight: 23, color: p.ink }}>{LB_COI_HOLDER_BLOCK}</Text>
      </View>
      <RowS style={{ marginTop: 0, marginBottom: 9 }}>
        Certificate holder ONLY — not additional insured. That means no endorsement and no extra premium, and it takes an agent about two minutes. While they have the file open, ask for $1,000,000 commercial auto liability, $100,000 motor truck cargo, and every truck scheduled with its VIN — we can only dispatch a truck the policy actually names.
      </RowS>
      <View style={{ gap: 8 }}>
        <CpBtn size="sm" ghost icon={done === 'a' ? 'check' : 'copy'} title={done === 'a' ? 'Copied' : 'Copy the holder address'} onPress={() => copy('a', LB_COI_HOLDER_BLOCK)} />
        <CpBtn size="sm" ghost icon={done === 'm' ? 'check' : 'mail'} title={done === 'm' ? 'Copied — paste it into a text or email' : 'Copy the whole message for your agent'} onPress={() => copy('m', DOC_GUIDE.insurance.script!(carrier || null))} style={{ alignSelf: 'stretch' }} />
      </View>
    </View>
  );
}
