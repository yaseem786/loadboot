// Small pieces of the onboarding wizard: the labelled field (.cp-fld), the text field with a suggestion list
// (<input list="lb-uscities"> / "lb-factors"), and the COI holder box (lbCoiHolderBlock, app.js :8277).
import * as Clipboard from 'expo-clipboard';
import { useState, type ReactNode } from 'react';
import { Pressable, Text, View, type TextInputProps } from 'react-native';

import { CpBtn, Icon, RowS, RowT } from '@/components/cp';
import { Field, Sheet } from '@/components/cpx';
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

/**
 * lbCoiHolderPopup — the box that sends most certificates back. Opens when Upload is tapped on an open COI row,
 * before the file picker (owner, 13 Dec 2026: it used to sit open on the row and made the step long).
 */
export function CoiHolderSheet({ carrier, bad, onClose, onGo }: { carrier: string; bad: boolean; onClose: () => void; onGo: () => void }) {
  const { p, dark } = useCp();
  const [done, setDone] = useState('');
  const copy = async (k: string, text: string) => {
    await Clipboard.setStringAsync(text);
    setDone(k);
    setTimeout(() => setDone(''), 3000);
  };
  const body = { fontFamily: w[400], fontSize: 13.44, lineHeight: 20, color: p.ink2 } as const;
  return (
    <Sheet title="Before you upload your certificate" onClose={onClose}>
      <View style={{ gap: 11 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(252,83,5,0.28)', backgroundColor: dark ? 'rgba(252,83,5,0.12)' : 'rgba(252,83,5,0.08)' }}>
          <Icon name="alert" size={16} color={dark ? '#ff9a62' : '#c2410c'} sw={2} />
          <Text style={{ flex: 1, fontFamily: w[800], fontSize: 13.76, lineHeight: 18.5, color: dark ? '#ff9a62' : '#c2410c' }}>The box that sends most certificates back</Text>
        </View>
        <Text style={body}>Your coverage is usually already right. What gets a certificate rejected is the CERTIFICATE HOLDER box naming your own company, your factor, or a monitoring service. It has to read exactly this:</Text>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 13, paddingHorizontal: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(252,83,5,0.55)', borderRadius: 14, backgroundColor: dark ? 'rgba(252,83,5,0.07)' : 'rgba(252,83,5,0.04)' }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontFamily: w[800], fontSize: 10.9, letterSpacing: 0.9, color: dark ? '#ff9a62' : '#c2410c', marginBottom: 4 }}>CERTIFICATE HOLDER</Text>
            <Text selectable style={{ fontFamily: w[800], fontSize: 15, lineHeight: 24, color: p.ink }}>{LB_COI_HOLDER_BLOCK}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Copy the holder address" onPress={() => copy('a', LB_COI_HOLDER_BLOCK)} hitSlop={6}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 17, borderWidth: 1, borderColor: dark ? 'rgba(95,176,255,0.40)' : 'rgba(8,131,247,0.30)', backgroundColor: dark ? 'rgba(8,131,247,0.22)' : 'rgba(8,131,247,0.08)' }}>
            <Icon name={done === 'a' ? 'check' : 'copy'} size={15} color={dark ? '#cfe6ff' : '#0B5CC0'} sw={2} />
            <Text style={{ fontFamily: w[800], fontSize: 12.8, color: dark ? '#cfe6ff' : '#0B5CC0' }}>{done === 'a' ? 'Copied' : 'Copy'}</Text>
          </Pressable>
        </View>
        <Text style={body}>
          Certificate holder ONLY — not additional insured. That means no endorsement and no extra premium, and it takes an agent about two minutes. While they have the file open, ask for $1,000,000 commercial auto liability, $100,000 motor truck cargo, and every truck scheduled with its VIN — we can only dispatch a truck the policy actually names.
        </Text>
        <CpBtn ghost icon={done === 'm' ? 'check' : 'mail'} title={done === 'm' ? 'Copied — paste it into a text or email' : 'Copy a ready message for your agent'} onPress={() => copy('m', DOC_GUIDE.insurance.script!(carrier || null))} style={{ alignSelf: 'stretch' }} />
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 2, paddingTop: 12, borderTopWidth: 1, borderTopColor: p.line }}>
          <CpBtn ghost title="Not yet" onPress={onClose} style={{ flex: 1 }} />
          <CpBtn title={bad ? 'Continue' : 'Choose my certificate'} onPress={onGo} style={{ flex: 1.7 }} />
        </View>
      </View>
    </Sheet>
  );
}
