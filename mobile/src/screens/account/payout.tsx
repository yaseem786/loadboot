// Account → Payments → "Add / Update payout details": the "Payout & bank details" sheet (account-view.js :302-319) —
// holder name checked against the company as you type, the routing number's free ABA check, then cc_set_my_payment_profile.
import { useState } from 'react';
import { Text, View } from 'react-native';

import { CpBtn } from '@/components/cp';
import { Field, Sheet } from '@/components/cpx';
import { abaValid, normName } from '@/lib/account';
import { rpc } from '@/lib/carrier';
import { useCp, w } from '@/theme/cp';

export function PayoutSheet({ pay, company, onClose, onSaved }: { pay: any; company: string; onClose: () => void; onSaved: (keepLast4?: string | null) => void }) {
  const { dark } = useCp();
  const [holder, setHolder] = useState<string>((pay && pay.account_title) || '');
  const [bank, setBank] = useState<string>((pay && pay.bank_name) || '');
  const [acct, setAcct] = useState('');
  const [routing, setRouting] = useState('');
  const [baddr, setBaddr] = useState('');
  const [phone, setPhone] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const fb = (text: string, color: string) => <Text style={{ marginTop: -8, fontFamily: w[700], fontSize: 11.52, color }}>{text}</Text>;
  const h = holder.trim();
  const save = async () => {
    setMsg('');
    if (!bank.trim() || !h || !acct.trim() || !routing.trim()) return setMsg('Please complete all required fields.');
    if (!abaValid(routing)) return setMsg('Routing number is invalid — please re-check it.');
    setBusy(true);
    try {
      const r = await rpc<any>('cc_set_my_payment_profile', { p: { bank_name: bank.trim(), account_title: h, account_number: acct.trim(), routing_number: routing.trim(), bank_address: baddr.trim(), bank_phone: phone.trim(), payment_method: 'ach' } });
      onSaved(r && r.brokers_keep_last4);
    } catch (e) {
      setBusy(false);
      setMsg((e as Error).message || 'Could not save.');
    }
  };
  return (
    <Sheet title="Payout & bank details" onClose={onClose}>
      <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19.8, color: dark ? '#8EA2C3' : '#64748B' }}>A person verifies bank details before any payout. Numbers are masked once saved.</Text>
      <Field placeholder="Account holder name * (must match your company)" value={holder} onChangeText={setHolder} />
      {h ? (normName(h) === normName(company) ? fb('✓ Matches your company name', '#12A150') : fb('⚠ Does not match “' + company + '” — use a factoring NOA / DBA proof, or the Command Center will review', '#D97706')) : null}
      <Field placeholder="Bank name *" value={bank} onChangeText={setBank} />
      <Field placeholder="Account number *" value={acct} onChangeText={setAcct} keyboardType="number-pad" />
      <Field placeholder="Routing / ABA number *" value={routing} onChangeText={setRouting} keyboardType="number-pad" maxLength={11} />
      {routing ? (abaValid(routing) ? fb('✓ Routing valid (auto-checked, free)', '#12A150') : fb('✗ Routing number invalid', '#E0304A')) : null}
      <Field placeholder="Bank address (for wires)" value={baddr} onChangeText={setBaddr} />
      <Field placeholder="Bank / accounting phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      {msg ? <Text style={{ fontFamily: w[400], fontSize: 12.8, color: '#E0304A' }}>{msg}</Text> : null}
      <View>
        <CpBtn size="lg" title={busy ? 'Saving…' : 'Save payout details'} busy={busy} onPress={save} />
      </View>
    </Sheet>
  );
}
