// The factor's NOA letter (PDF) — one upload for onboarding's Factoring step and Finance → Factoring (bl_pay_0669).
// It goes through the same gates as every other upload and lands as a documents row of type 'noa'; LoadBoot staff verify
// it with the factor before any broker is told. Web twin: the NOA block in loadOnboarding() and account-view.js.
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { CpBtn, Icon, RowS, RowT } from '@/components/cp';
import { useDocGates } from '@/components/doc-gates';
import { toast } from '@/components/toast';
import { pickDoc, saveDocument, uploadDocument } from '@/lib/documents';
import { errOf } from '@/lib/finance';
import { useCp } from '@/theme/cp';

export function NoaPick({ company, done, bad, onDone, after }: { company: string | null; done: boolean; bad?: boolean; onDone: (path: string) => void; after?: ReactNode }) {
  const { p, x } = useCp();
  const gates = useDocGates(company);
  const [busy, setBusy] = useState('');
  const [line, setLine] = useState<{ t: string; c: string } | null>(null);
  const shown = line || (done ? { t: '✓ NOA letter on file — LoadBoot verifies it with your factor', c: x('ok', '#4ade80') } : { t: '', c: '' });
  const pick = async () => {
    let file;
    try {
      file = await pickDoc(['pdf']);
    } catch (e) {
      return toast(errOf(e, 'Could not open the file.'), 'urgent');
    }
    if (!file) return setLine({ t: 'Choose the factor’s NOA PDF first.', c: x('danger', '#f87171') });
    setBusy('Checking…');
    const g = await gates.check(file, 'noa', false);
    if (g === false) {
      setBusy('');
      return setLine({ t: 'Nothing submitted — attach the corrected NOA when ready.', c: x('ink3', '#94a3b8') });
    }
    setBusy('Uploading…');
    try {
      const m = await uploadDocument(file, 'noa');
      await saveDocument('noa', m.fileName, m.path, g.verdict);
      onDone(m.path);
      setLine({ t: '✓ NOA letter attached — LoadBoot verifies it with your factor', c: x('ok', '#4ade80') });
    } catch (e) {
      setLine({ t: errOf(e, 'Upload failed.'), c: x('danger', '#f87171') });
    }
    setBusy('');
  };
  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
        <View style={{ marginTop: 3 }}>
          <Icon name="docs" size={15} color={bad ? x('danger', '#f87171') : p.ink} />
        </View>
        <RowT style={{ flex: 1, ...(bad ? { color: x('danger', '#f87171') } : null) }}>The NOA letter itself * (PDF from your factoring company)</RowT>
      </View>
      <RowS style={{ marginTop: 3, marginBottom: 6 }}>Required. Your factor emails you this letter when you sign with them. LoadBoot checks it with your factor before any broker is told.</RowS>
      <CpBtn size="sm" ghost icon={done ? 'check' : busy ? undefined : 'upload'} title={done ? 'Uploaded' : busy || 'Upload NOA'} busy={!!busy} disabled={done || !!busy} onPress={pick} />
      {shown.t ? <RowS style={{ color: shown.c, marginTop: 6 }}>{shown.t}</RowS> : null}
      {after}
      {gates.ui}
    </View>
  );
}
