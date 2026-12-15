// bl_pay_0670 — "some brokers factor, some direct": before the first load with a NEW broker the carrier chooses how that
// broker pays (factor or direct). Web twin: withFactorAsk() in app/carrier/app.js.
// Not choosing is safe (the broker pays the carrier's own bank), so a failed check books anyway. Closing the question
// stops the booking: factorAsk() then throws, and the screen shows that message like any refused booking.
import { Alert, Platform } from 'react-native';

import { toast } from '@/components/toast';
import { rpc } from '@/lib/carrier';

type Ask = { ask?: boolean; broker_org?: string; broker_name?: string; factoring_company?: string | null; noa_status?: string };

function choose(a: Ask): Promise<'factor' | 'direct' | 'later' | null> {
  const nm = a.broker_name || 'this broker';
  const fac = a.factoring_company || 'your factor';
  const tail = a.noa_status === 'verified' ? 'The broker is notified and pays ' + fac + ' from this load on.' : 'The broker is told only once LoadBoot verifies your NOA — until then it pays your own bank.';
  const body = 'This is your first load with ' + nm + '. You factor some brokers and not others — choose where this broker sends your money. ' + tail + ' You can change it any time in Finance → Factoring.';
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') return Promise.resolve('later');
    return Promise.resolve(window.confirm(body + '\n\nOK = pay ' + fac + '\nCancel = pay me direct') ? 'factor' : 'direct');
  }
  return new Promise((res) =>
    Alert.alert('How does ' + nm + ' pay you?', body, [
      { text: 'Pay ' + fac, onPress: () => res('factor') },
      { text: 'Pay me direct', onPress: () => res('direct') },
      { text: 'Decide later', style: 'cancel', onPress: () => res('later') },
    ], { cancelable: true, onDismiss: () => res(null) }),
  );
}

/** ask (when the server says so) before booking a load or accepting an offer; resolves when booking may go on */
export async function factorAsk(ref: { load?: string | null; offer?: string | null }): Promise<void> {
  let a: Ask | null = null;
  try {
    a = await rpc<Ask>('carrier_factoring_ask', { p_load: ref.load ?? null, p_offer: ref.offer ?? null });
  } catch {
    return;
  }
  if (!a || !a.ask || !a.broker_org) return;
  const pick = await choose(a);
  if (!pick) throw new Error('Booking stopped — choose how ' + (a.broker_name || 'this broker') + ' pays you, then book again.');
  if (pick === 'later') return;
  await rpc('carrier_factoring_broker_set', { p_broker: a.broker_org, p_direct: pick === 'direct' });
  toast((a.broker_name || 'Broker') + (pick === 'direct' ? ' pays you direct.' : ' pays ' + (a.factoring_company || 'your factor') + '.'), 'success', 'Saved');
}
