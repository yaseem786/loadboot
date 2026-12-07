import { Text, View } from 'react-native';

import { Icon } from '@/components/cp';
import { useCp, w } from '@/theme/cp';

/** an empty list, said the same way everywhere on this page: icon badge, what is missing, what to do — left-aligned like the rest */
export function Empty({ icon, title, sub }: { icon: string; title: string; sub: string }) {
  const { p, dark } = useCp();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: dark ? 'rgba(148,163,184,0.28)' : '#D5DEEA', borderRadius: 14, paddingVertical: 13, paddingHorizontal: 14 }}>
      <View style={{ width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: dark ? 'rgba(8,131,247,0.14)' : '#EAF3FF' }}>
        <Icon name={icon} size={18} color={dark ? '#7CC0FF' : '#0A6FD6'} sw={2} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: w[700], fontSize: 14.08, lineHeight: 20, color: p.ink }}>{title}</Text>
        <Text style={{ fontFamily: w[400], fontSize: 12.48, lineHeight: 18.4, color: p.ink2, marginTop: 1 }}>{sub}</Text>
      </View>
    </View>
  );
}

