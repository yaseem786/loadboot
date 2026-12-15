// bl_comp_0666 — "Upload your insurance ID cards" sheet. Native copy of app/carrier/id-card-popup.js: same words, same
// rules. Type preset to `insurance_id_card` (the carrier never picks from the document dropdown); each file is read by
// doc-precheck as soon as it is added, "Send for review" uploads them all. Opened from the COI banner and from the
// #documents/id-cards link a bell or email carries (Documents screen).
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { CpBtn } from '@/components/cp';
import { Sheet } from '@/components/cpx';
import { toast } from '@/components/toast';
import { rpc, useCarrier } from '@/lib/carrier';
import { aiPrecheck, pickDoc, saveDocument, snapDoc, uploadDocument, type Picked, type Verdict } from '@/lib/documents';
import { useCp, w } from '@/theme/cp';

const TYPE = 'insurance_id_card';
const OK_MIME = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const vinTail = (v: string) => String(v || '').slice(0, 8) + '…' + String(v || '').slice(-4);

type Row = { key: number; file: Picked; verdict: Verdict; reading: boolean };

export function IdCardSheet({ onClose, onDone }: { onClose: () => void; onDone?: (sent: number) => void }) {
  const { p, dark } = useCp();
  const { ov } = useCarrier();
  const [units, setUnits] = useState<number | null>(null);
  const [covered, setCovered] = useState(0);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    rpc('carrier_coi_trucks_banner').then(
      (b: any) => {
        if (!alive || !b) return;
        setUnits(b.fmcsa_units == null ? null : Number(b.fmcsa_units));
        setCovered(Number(b.covered || 0));
      },
      () => {},
    );
    return () => {
      alive = false;
    };
  }, []);

  const add = async (how: 'file' | 'camera') => {
    let f: Picked | null = null;
    try {
      f = how === 'camera' ? await snapDoc() : await pickDoc(['pdf', 'jpg', 'jpeg', 'png', 'webp']);
    } catch (e) {
      toast((e as Error).message || 'Could not open it.', 'urgent', 'Not added');
    }
    if (!f) return;
    if (f.type && !OK_MIME.includes(f.type)) return toast('PDF, JPG or PNG only: ' + f.name, 'urgent', 'Not added');
    if (f.size > 25 * 1024 * 1024) return toast('File is larger than 25 MB: ' + f.name, 'urgent', 'Not added');
    const key = Date.now() + Math.random();
    const file = f;
    setRows((r) => [...r, { key, file, verdict: null, reading: true }]);
    const v = await aiPrecheck(file, TYPE, ov.carrier || null, units);
    setRows((r) => r.map((x) => (x.key === key ? { ...x, verdict: v, reading: false } : x)));
  };

  const send = async () => {
    if (!rows.length || rows.some((r) => r.reading)) return;
    setBusy(true);
    let sent = 0;
    const errs: string[] = [];
    const left: Row[] = [];
    for (const r of rows) {
      try {
        const meta = await uploadDocument(r.file, TYPE);
        await saveDocument(TYPE, meta.fileName, meta.path, r.verdict);
        sent++;
      } catch (e) {
        errs.push(r.file.name + ': ' + ((e as Error).message || 'failed'));
        left.push(r);
      }
    }
    setRows(left);
    setBusy(false);
    if (sent) toast(sent + ' card' + (sent === 1 ? '' : 's') + ' sent. We will add the VINs within one business day.', 'success', 'Insurance ID cards');
    if (errs.length) return toast(errs.join(' · '), 'urgent', 'Not sent');
    onDone?.(sent);
    onClose();
  };

  const need =
    units != null
      ? covered > 0
        ? 'FMCSA lists ' + units + ' power unit' + (units === 1 ? '' : 's') + ' for you; ' + covered + ' ' + (covered === 1 ? 'is' : 'are') + ' already covered. Send a card for each truck you want us to run.'
        : 'We need ' + units + ' truck' + (units === 1 ? '' : 's') + '. FMCSA lists ' + units + ' power unit' + (units === 1 ? '' : 's') + ' for you. Each card must show the VIN, policy number and dates.'
      : 'One card per truck. Each card must show the VIN, policy number and dates.';

  const line = (r: Row) => {
    const v: any = r.verdict;
    const vins: string[] = v && v.fields && Array.isArray(v.fields.vins) ? v.fields.vins : [];
    let sub: string;
    let chip: string;
    let tone: string;
    if (r.reading) [sub, chip, tone] = ['Reading…', '…', p.ink3];
    else if (!v || v.ai_failed) [sub, chip, tone] = ['Could not read it here. We will read it by hand.', '!', '#fbbf24'];
    else if (v.verdict === 'reject') [sub, chip, tone] = [v.summary || 'This does not look like an insurance ID card.', '✕', '#f87171'];
    else if (!vins.length) [sub, chip, tone] = ['No VIN could be read. A clearer photo or the PDF from your insurer works best.', '!', '#fbbf24'];
    else [sub, chip, tone] = [vins.map((x) => 'VIN ' + vinTail(x)).join(' · ') + (v.fields.insurer ? ' · ' + v.fields.insurer : '') + ' · ✓ read', '✓', '#34d399'];
    return (
      <View key={r.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderColor: p.line, borderRadius: 11, paddingVertical: 8, paddingHorizontal: 10 }}>
        <Text style={{ fontSize: 18 }}>{/pdf$/i.test(r.file.name) ? '📄' : '📷'}</Text>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ fontFamily: w[700], fontSize: 13.5, color: p.ink }}>{r.file.name}</Text>
          <Text style={{ fontFamily: w[400], fontSize: 12, lineHeight: 17, color: p.ink3 }}>{sub}</Text>
        </View>
        <Text style={{ fontFamily: w[800], fontSize: 14, color: tone }}>{chip}</Text>
        {r.reading || busy ? null : (
          <Pressable accessibilityRole="button" accessibilityLabel="Remove" hitSlop={8} onPress={() => setRows((x) => x.filter((y) => y.key !== r.key))}>
            <Text style={{ fontFamily: w[700], fontSize: 18, color: p.ink3, paddingHorizontal: 4 }}>×</Text>
          </Pressable>
        )}
      </View>
    );
  };

  return (
    <Sheet title="Upload your insurance ID cards" onClose={onClose}>
      <Text style={{ fontFamily: w[400], fontSize: 13.5, lineHeight: 20, color: p.ink2 }}>
        One card per truck, from your insurance app or agent. A vehicle schedule from your policy works too.
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, paddingVertical: 9, paddingHorizontal: 11, backgroundColor: 'rgba(8,131,247,0.10)', borderWidth: 1, borderColor: 'rgba(8,131,247,0.35)' }}>
        <Text style={{ flex: 1, fontFamily: w[700], fontSize: 13, color: dark ? '#7cc0ff' : '#0a64c8' }}>🪪 Insurance ID card / vehicle schedule</Text>
        <Text style={{ fontFamily: w[600], fontSize: 11.5, color: p.ink3 }}>type is set</Text>
      </View>
      <View style={{ borderWidth: 1, borderColor: p.line, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 }}>
        <Text style={{ fontFamily: w[400], fontSize: 13, lineHeight: 19.5, color: p.ink }}>{need}</Text>
      </View>
      {rows.length ? <View style={{ gap: 6 }}>{rows.map(line)}</View> : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <CpBtn ghost title="+ Add a card" icon="upload" onPress={() => add('file')} disabled={busy} style={{ flex: 1 }} />
        <CpBtn ghost title="Take a photo" icon="camera" onPress={() => add('camera')} disabled={busy} style={{ flex: 1 }} />
      </View>
      <CpBtn size="lg" title="Send for review" onPress={send} busy={busy} disabled={!rows.length || rows.some((r) => r.reading)} />
      <Text style={{ fontFamily: w[400], fontSize: 12, lineHeight: 17, color: p.ink3, textAlign: 'center' }}>
        Reviewed within one business day. A truck can be posted once its VIN is on file.
      </Text>
    </Sheet>
  );
}
