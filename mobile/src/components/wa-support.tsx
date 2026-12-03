// The WhatsApp support button — a native copy of app/shared/ui/waSupport.js (bl_wa_0411).
// On the web it is NOT a floating button: it is a 38px icon button placed at the end of the header's
// right-hand group (.cp-top-right, after the avatar). It opens the official LoadBoot WhatsApp line
// with a prefilled line. The number comes from lb_contact_channel() — nothing is hard-coded; if the
// call fails or returns no WhatsApp link, there is no button.
import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { rpc } from '@/lib/carrier';

type Wa = { url: string; display?: string };

const ICON =
  'M20.5 3.5A11.9 11.9 0 0 0 12 0C5.5 0 .2 5.3.2 11.8c0 2.1.5 4.1 1.6 5.9L0 24l6.5-1.7a11.8 11.8 0 0 0 5.5 1.4c6.5 0 11.8-5.3 11.8-11.8 0-3.2-1.2-6.1-3.3-8.4ZM12 21.7c-1.8 0-3.5-.5-5-1.4l-.4-.2-3.8 1 1-3.7-.2-.4a9.7 9.7 0 0 1-1.5-5.2C2.2 6.4 6.6 2 12 2c2.6 0 5.1 1 6.9 2.9a9.7 9.7 0 0 1 2.9 6.9c0 5.4-4.4 9.9-9.8 9.9Zm5.4-7.3c-.3-.1-1.8-.9-2-1-.3-.1-.5-.1-.7.1-.2.3-.8 1-1 1.2-.2.2-.3.2-.6.1-.3-.1-1.3-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.4-.5.3-.5c.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.1.2 2.1 3.2 5.1 4.5.7.3 1.3.5 1.7.6.7.2 1.4.2 1.9.1.6-.1 1.8-.7 2-1.4.2-.7.2-1.3.2-1.4-.1-.2-.3-.3-.6-.4Z';

// the web asks once per page load (getContactChannel() at import); one request per app run here
let asked: Promise<Wa | null> | null = null;
export const contact = () =>
  (asked ??= rpc<{ whatsapp?: Wa | null }>('lb_contact_channel', {}).then(
    (c) => (c && c.whatsapp && c.whatsapp.url ? c.whatsapp : null),
    () => null,
  ));

/** #lb-wa-fab — renders nothing until lb_contact_channel() has returned a WhatsApp link */
export function WaSupport() {
  const [wa, setWa] = useState<Wa | null>(null);
  useEffect(() => {
    let alive = true;
    contact().then((v) => {
      if (alive) setWa(v);
    });
    return () => {
      alive = false;
    };
  }, []);
  if (!wa) return null;
  // portalName(): this app is the carrier portal (/app/carrier/)
  const href = wa.url + '?text=' + encodeURIComponent('Hi LoadBoot — I need help in the carrier portal.');
  return (
    <Pressable
      onPress={() => {
        Linking.openURL(href).catch(() => {});
      }}
      accessibilityRole="link"
      accessibilityLabel="WhatsApp LoadBoot support"
      accessibilityHint={'WhatsApp · LoadBoot support' + (wa.display ? ' · ' + wa.display : '')}
      style={({ pressed }) => [s.btn, pressed && { backgroundColor: 'rgba(37,211,102,0.28)' }]}>
      {({ pressed }) => (
        <Svg width={21} height={21} viewBox="0 0 24 24" fill={pressed ? '#FFFFFF' : '#1FB855'}>
          <Path d={ICON} />
        </Svg>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  // margin-right 6px is the web's rule at ≤480px wide
  // same size and shape as the other top-bar buttons (shell.tsx TopBtn), in WhatsApp green
  btn: { width: 42, height: 42, borderRadius: 13, borderWidth: 1, borderColor: 'rgba(37,211,102,0.45)', backgroundColor: 'rgba(37,211,102,0.14)', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 6px 14px -8px rgba(37,211,102,0.75)' },
});
