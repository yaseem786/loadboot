// "One step left on factoring — upload your NOA letter" — a native copy of the dashboard card in
// app/carrier/app.js (:4089-4124) and of everything it calls:
//   myPaymentProfile()        → rpc cc_my_payment_profile                     (shared/api.js :300)
//   carrierListDocuments()    → select on table `documents`                   (shared/api.js :1223)
//   lbCheckUpload(file,'noa') → file-name hint, AI pre-check (edge function doc-precheck),
//                               wrong-slot question, "already approved" question, reject gate
//                                                                              (app.js :8377-8452)
//   uploadDocument(file,'noa')→ bucket `documents`, path {uid}/noa/{ms}-{rand}-{name}
//                                                                              (shared/storage.js :25)
//   carrierUploadDocument()   → insert into table `documents`                 (shared/api.js :1212)
// Web → native: <input type=file accept=".pdf"> → expo-document-picker; FileReader → expo-file-system;
// confirm() → Alert; lbToast() → toast(); openModal() → Sheet.
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { CpBtn, Icon, RowS } from '@/components/cp';
import { useDocGates } from '@/components/doc-gates';
import { useCarrier } from '@/lib/carrier';
import { rpcFast } from '@/lib/rcache';
import { listDocuments, saveDocument, uploadDocument, type Picked } from '@/lib/documents';
import { useCp, w } from '@/theme/cp';

// The upload machinery (file-name hint, AI pre-check, the wrong-slot / approved / reject questions, storage,
// the `documents` row) lives in lib/documents.ts and components/doc-gates.tsx, shared with the Documents page.
export { uploadDocument };

export function NoaBanner() {
  const { p, x, dark } = useCp();
  const { go, ov } = useCarrier();
  const [pp, setPp] = useState<any>(null); // the payment profile, only once the card should show
  const [file, setFile] = useState<Picked | null>(null);
  const [label, setLabel] = useState('Upload NOA');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [done, setDone] = useState(false);
  const gates = useDocGates(ov.carrier || null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    (async () => {
      try {
        const prof = await rpcFast<any>('cc_my_payment_profile');
        if (!(prof && prof.factoring_noa)) return;
        let docs: any[] = [];
        try {
          docs = await listDocuments();
        } catch {}
        if ((docs || []).some((d) => d.type === 'noa')) return;
        if (alive.current) setPp(prof);
      } catch {}
    })();
    return () => {
      alive.current = false;
    };
  }, []);

  if (!pp) return null;

  if (done)
    return (
      <View style={{ borderRadius: 18, padding: 18, borderWidth: 1.5, borderColor: 'rgba(34,197,94,0.45)', backgroundColor: 'rgba(34,197,94,0.08)' }}>
        <Text style={{ fontFamily: w[800], fontSize: 16, lineHeight: 24.8, color: x('ok', '#4ade80') }}>✓ NOA letter uploaded — in review</Text>
        <RowS style={{ marginTop: 3 }}>LoadBoot verifies it against your remit-to details (usually a few hours). Track it in Documents — this card disappears on your next visit.</RowS>
      </View>
    );

  const choose = async () => {
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true, multiple: false });
      if (r.canceled || !r.assets || !r.assets[0]) return;
      const a = r.assets[0];
      setFile({ uri: a.uri, name: a.name, size: a.size ?? new File(a.uri).size ?? 0, type: a.mimeType || '' });
    } catch (e) {
      setStatus((e as Error)?.message || 'Upload failed.');
    }
  };

  const upload = async () => {
    if (!file) return setStatus('Choose the NOA PDF first.');
    setBusy(true);
    setLabel('Checking…');
    const g = await gates.check(file, 'noa', false); // a fixed slot: only "it is correct" or cancel
    if (g === false) {
      setBusy(false);
      setLabel('Upload NOA');
      setStatus('Nothing was submitted — fix it with your factor first.');
      return;
    }
    setLabel('Uploading…');
    try {
      const m = await uploadDocument(file, 'noa');
      await saveDocument('noa', m.fileName, m.path, g.verdict);
      if (alive.current) setDone(true);
    } catch (e) {
      setBusy(false);
      setLabel('Upload NOA');
      setStatus((e as Error)?.message || 'Upload failed.');
    }
  };

  return (
    <View style={{ borderRadius: 18, padding: 18, borderWidth: 1.5, borderColor: 'rgba(139,92,246,0.5)', backgroundColor: 'rgba(139,92,246,0.08)' }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 4 }}>
        <View style={{ marginTop: 5 }}>
          <Icon name="bank" size={15} color={p.ink} />
        </View>
        <Text style={{ flex: 1, fontFamily: w[800], fontSize: 16, lineHeight: 24.8, color: p.ink }}>One step left on factoring — upload your NOA letter</Text>
      </View>
      <RowS style={{ marginTop: 4, marginBottom: 8, lineHeight: 19.97 }}>
        {'You activated factoring with ' + (pp.factoring_company || 'your factor') + ' but the Notice of Assignment letter (PDF from your factor) is not on file. Upload it right here — LoadBoot verifies it and brokers see “verified” on every pay panel.'}
      </RowS>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        {/* <input type="file" accept=".pdf"> — the browser's own "Choose File / No file chosen" */}
        <Pressable accessibilityRole="button" onPress={choose} disabled={busy} style={{ flexDirection: 'row', alignItems: 'center', maxWidth: '100%' }}>
          <View style={{ marginRight: 10, paddingVertical: 9, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: dark ? 'rgba(255,255,255,0.16)' : '#d7e0ec', backgroundColor: dark ? 'rgba(255,255,255,0.08)' : '#eef2f7' }}>
            <Text style={{ fontFamily: w[700], fontSize: 13.44, color: dark ? '#eaf1fb' : '#0b1220' }}>Choose File</Text>
          </View>
          <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: w[400], fontSize: 13.6, color: dark ? '#9fb2cc' : '#475569' }}>
            {file ? file.name : 'No file chosen'}
          </Text>
        </Pressable>
        <CpBtn size="sm" title={label} disabled={busy} onPress={upload} />
        <CpBtn size="sm" ghost title="Open Documents" onPress={() => go('documents')} />
        {status ? <Text style={{ fontFamily: w[700], fontSize: 12.8, color: x('danger', '#f87171') }}>{status}</Text> : null}
      </View>

      {gates.ui}
    </View>
  );
}
