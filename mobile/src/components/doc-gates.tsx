// The questions every document upload can ask before anything is sent — lbCheckUpload(), lbSlotGate() and
// lbPrecheckGate() in app/carrier/app.js (:8343–8452): the file-name hint, the AI pre-check, "🤖 Wrong slot?"
// (move it to the right slot, or keep it), "already APPROVED — upload as a replacement?", and
// "🤖 Instant check found a problem" (fix first / upload anyway). Used by the Documents page and the NOA banner.
import { useState } from 'react';
import { Text, View } from 'react-native';

import { CpBtn, Icon, RowS } from '@/components/cp';
import { Sheet } from '@/components/cpx';
import { toast } from '@/components/toast';
import { aiPrecheck, article, confirmAsk, DOC_TYPES, docFmt, extOf, listDocuments, nameSlot, SAME_SLOT, slotName, type Picked, type Verdict } from '@/lib/documents';
import { useCp, w } from '@/theme/cp';

type Gate =
  | { k: 'slot'; text: string; keep: string; move: string | null; done: (how: 'move' | 'keep' | 'cancel') => void }
  | { k: 'reject'; v: Record<string, any>; done: (ok: boolean) => void };

/** The checks the web runs on every upload, and the sheets they open. `check(file, slot, canMove)` resolves
 *  { slot, verdict } — the slot may have changed when the carrier agreed to move the file — or false when
 *  nothing should be submitted. Render `ui` once, anywhere in the screen. */
export function useDocGates(legalName: string | null) {
  const { p, x } = useCp();
  const [gate, setGate] = useState<Gate | null>(null);

  // lbSlotGate(v, slot, file, canMove)
  const slotGate = (v: Verdict, slot: string, f: Picked, canMove: boolean): Promise<{ type: string; verdict: Verdict } | null> =>
    new Promise((resolve) => {
      if (!v || !v.wrong_slot || !v.detected_type || v.detected_type === slot) return resolve({ type: slot, verdict: v });
      const to = String(v.detected_type);
      // only offer the move when the file's format is allowed in the target slot (a JPG cannot go to the PDF-only COI slot)
      const movable = canMove && DOC_TYPES.some((d) => d[0] === to) && docFmt(to).exts.includes(extOf(f));
      setGate({
        k: 'slot',
        text: 'This looks like your ' + slotName(to) + (v.doc_label ? ' (' + v.doc_label + ')' : '') + ', not ' + article(slotName(slot)) + '.' + (movable ? ' Upload it to ' + slotName(to) + ' instead?' : ''),
        keep: 'No — it is ' + article(slotName(slot)),
        move: movable ? 'Upload to ' + slotName(to) : null,
        done: async (how) => {
          setGate(null);
          if (how === 'cancel') return resolve(null);
          if (how === 'keep') return resolve({ type: slot, verdict: Object.assign({}, v, { carrier_kept_slot: true }) });
          toast('Checking it as ' + slotName(to) + '…', 'info', 'Moving');
          const nv = await aiPrecheck(f, to, legalName);
          resolve({ type: to, verdict: nv ? Object.assign({}, nv, { moved_from: slot }) : { verdict: 'detected', detected_type: to, moved_from: slot, issues: [], fields: {} } });
        },
      });
    });

  // lbPrecheckGate(v): reject → the sheet listing problems + fixes; true = upload anyway, false = fix first
  const precheckGate = (v: Verdict): Promise<boolean> =>
    new Promise((resolve) => {
      if (!v || v.verdict !== 'reject') {
        if (v && v.verdict === 'warning' && v.summary) toast(v.summary, 'action', '⚠ Heads up — check this');
        if (v && v.verdict === 'unchecked') toast('Instant check unavailable right now — your document still goes to our team for review.', 'info', 'Uploading');
        return resolve(true);
      }
      setGate({
        k: 'reject',
        v,
        done: (ok) => {
          setGate(null);
          resolve(ok);
        },
      });
    });

  // lbCheckUpload(file, slot)
  const check = async (f: Picked, slot0: string, canMove: boolean): Promise<{ slot: string; verdict: Verdict } | false> => {
    let slot = slot0;
    const switchTo = (t: string) => {
      if (canMove && t !== slot) slot = t;
    };
    let pv: Verdict = null;
    let ran = false;
    let nameKept: string | null = null;
    const nm = nameSlot(f && f.name);
    if (nm && nm !== slot && !(SAME_SLOT[slot] || []).includes(nm)) {
      const g0 = await slotGate({ wrong_slot: true, detected_type: nm, doc_label: 'the file is named “' + f.name + '”' }, slot, f, canMove);
      if (!g0) return false;
      if (g0.type !== slot) {
        switchTo(g0.type);
        pv = g0.verdict && Object.assign({}, g0.verdict, { moved_by: 'file_name' });
        ran = true;
      } else nameKept = nm;
    }
    if (!ran) pv = await aiPrecheck(f, slot, legalName);
    // the carrier already answered the file-name question for this same kind — do not ask twice
    const g = nameKept && pv && pv.detected_type === nameKept ? { type: slot, verdict: Object.assign({}, pv, { carrier_kept_slot: true }) as Verdict } : await slotGate(pv, slot, f, canMove);
    if (!g) return false;
    switchTo(g.type);
    let v = g.verdict;
    if (nameKept) v = Object.assign({ verdict: 'detected', issues: [], fields: {} }, v || {}, { name_hint: nameKept, name_kept: true });
    // O.4: replacing an APPROVED document is never silent — the approved one stays active until the new one is approved
    try {
      const ap = ((await listDocuments()) || []).find((d) => d.type === slot && d.status === 'approved');
      if (ap && !(await confirmAsk('Your ' + slotName(slot) + ' is already APPROVED (' + (ap.file_name || 'on file') + ').\n\nA new upload does NOT replace it straight away — the approved one stays active until our team approves the new one.\n\nUpload this as a replacement?'))) return false;
    } catch {}
    if (!(await precheckGate(v))) return false;
    return { slot, verdict: v };
  };

  const ui =
    gate && gate.k === 'slot' ? (
      <Sheet title="Wrong slot?" onClose={() => gate.done('cancel')}>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
          <View style={{ marginTop: 2 }}>
            <Icon name="alert" size={18} color={x('gold', '#f59e0b')} />
          </View>
          <RowS style={{ flex: 1, marginTop: 0, lineHeight: 19.97 }}>{gate.text}</RowS>
        </View>
        <View style={{ gap: 8 }}>
          {gate.move ? <CpBtn title={gate.move} icon="refresh" onPress={() => gate.done('move')} style={{ alignSelf: 'stretch' }} /> : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <CpBtn size="sm" ghost fit title={gate.keep} onPress={() => gate.done('keep')} style={{ flex: 1 }} />
            <CpBtn size="sm" ghost title="Cancel" onPress={() => gate.done('cancel')} />
          </View>
        </View>
      </Sheet>
    ) : gate && gate.k === 'reject' ? (
      // closing the sheet with × / back counts as "fix first" (nothing submitted)
      <Sheet title="Instant check found a problem" onClose={() => gate.done(false)}>
        <RowS style={{ marginTop: 0, lineHeight: 19.97 }}>{gate.v.summary || 'This document will very likely be rejected in review.'}</RowS>
        <View>
          {((gate.v.issues as any[]) || []).slice(0, 5).map((i, n) => (
            <View key={n} style={{ borderLeftWidth: 3, borderLeftColor: i.severity === 'reject' ? x('danger', '#ef4444') : x('gold', '#f59e0b'), paddingVertical: 7, paddingHorizontal: 11, marginVertical: 6, backgroundColor: 'rgba(239,68,68,0.06)', borderTopRightRadius: 9, borderBottomRightRadius: 9 }}>
              <Text style={{ fontFamily: w[800], fontSize: 13.6, lineHeight: 21, color: p.ink }}>{i.problem || ''}</Text>
              {i.fix ? <RowS style={{ color: '#16a34a', fontFamily: w[700] }}>{'✔ Fix: ' + i.fix}</RowS> : null}
            </View>
          ))}
        </View>
        <RowS style={{ marginTop: 0, color: x('ink3', '#94a3b8') }}>Fixing it first saves you a rejection and a re-upload — or send it anyway and our team reviews it manually.</RowS>
        <View style={{ gap: 8 }}>
          <CpBtn title="I'll fix it first (recommended)" onPress={() => gate.done(false)} style={{ alignSelf: 'stretch' }} />
          <CpBtn size="sm" ghost title="Upload anyway" onPress={() => gate.done(true)} style={{ alignSelf: 'stretch' }} />
        </View>
      </Sheet>
    ) : null;

  return { check, ui };
}
