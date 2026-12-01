import { NativeTabs } from 'expo-router/native-tabs';

import { font, useTheme } from '@/theme/tokens';

// Same four destinations as the web app's default bottom bar (dashboard, loads, trips,
// fleet) plus Account. The web bar's centre "Post" button comes with the Loads step.
const TABS = [
  { name: 'index', label: 'Home', sf: 'house.fill', md: 'home' },
  { name: 'loads', label: 'Loads', sf: 'shippingbox.fill', md: 'inventory_2' },
  { name: 'trips', label: 'Trips', sf: 'map.fill', md: 'map' },
  { name: 'fleet', label: 'Fleet', sf: 'truck.box.fill', md: 'local_shipping' },
  { name: 'account', label: 'Account', sf: 'person.crop.circle.fill', md: 'account_circle' },
] as const;

export default function TabsLayout() {
  const { c } = useTheme();
  return (
    <NativeTabs
      backgroundColor={c.surface}
      indicatorColor={c.tintInfo}
      tintColor={c.accent}
      iconColor={{ default: c.text3, selected: c.accent }}
      labelStyle={{
        default: { color: c.text3, fontFamily: font.semibold, fontSize: 12 },
        selected: { color: c.accent, fontFamily: font.bold, fontSize: 12 },
      }}>
      {TABS.map((t) => (
        <NativeTabs.Trigger key={t.name} name={t.name}>
          <NativeTabs.Trigger.Label>{t.label}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={t.sf} md={t.md} />
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
