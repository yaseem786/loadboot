// Support — the native copy of loadSupport() in app/carrier/app.js (:8830): "Your dispatch desk" (email dispatch,
// billing, WhatsApp, "On the road right now?" → My trips), the searchable "Help center" (CARRIER_FAQ), "Raise an issue"
// (subject, description, attachments that also go to document review, offline outbox), "Your tickets" and "Reported
// trip issues". Same words, same server calls: cc_pocket_raise_issue, cc_pocket_my_issues(40), cc_pocket_my_exceptions(50),
// documents upload + carrier_upload_document type 'other'.
// Different from the web on purpose: the WhatsApp number comes from the one contact switch (lb_contact_channel,
// CLAUDE.md §7) instead of the web's typed constant; the Account card look with one navy icon tile per card; line icons.
import { useEffect, useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { StatusPill } from '@/components/cp';
import { Glyph } from '@/components/glyph';
import { FadeIn, Skel } from '@/components/skeleton';
import { contact } from '@/components/wa-support';
import { useCarrier } from '@/lib/carrier';
import { saveDocument, uploadDocument, type Picked } from '@/lib/documents';
import { hydrate, peekRpc, rpcCached } from '@/lib/rcache';
import { CARRIER_FAQ, looksOffline, queueTicket, raiseIssue } from '@/lib/support';
import { ABtn, ACard, AInput, ARow, ARs, useAx } from '@/screens/account/kit';
import { FileBox } from '@/screens/documents';
import { useCp, w } from '@/theme/cp';

const ISSUES: [string, Record<string, unknown>] = ['cc_pocket_my_issues', { p_limit: 40 }];
const EXC: [string, Record<string, unknown>] = ['cc_pocket_my_exceptions', { p_limit: 50 }];
const EXTS = ['pdf', 'jpg', 'jpeg', 'png', 'webp'];

export default function Support() {
  const [round, setRound] = useState(0);
  const [pulling, setPulling] = useState(false);
  const [fail, setFail] = useState<Record<string, boolean>>({});
  const load = async () => {
    setRound((n) => n + 1); // kept answers draw at once
    const f: Record<string, boolean> = {};
    await Promise.all([ISSUES, EXC].map(([n, a]) => rpcCached(n, a).catch(() => (f[n] = true))));
    setFail(f);
    setRound((n) => n + 1);
    setPulling(false);
  };
  useEffect(() => {
    hydrate().then(load);
  }, []);
  return (
    <ScrollView
      contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 3, paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={pulling}
          onRefresh={() => {
            setPulling(true);
            hydrate().then(load);
          }}
        />
      }>
      <Desk />
      <Faq />
      <Raise onSent={load} />
      <Tickets round={round} failed={!!fail[ISSUES[0]]} />
      <TripIssues round={round} failed={!!fail[EXC[0]]} />
    </ScrollView>
  );
}

/** A7 — "Your dispatch desk", always on top */
function Desk() {
  const a = useAx();
  const { x } = useCp();
  const { go } = useCarrier();
  const [wa, setWa] = useState<{ url: string; display?: string } | null>(null);
  useEffect(() => {
    let alive = true;
    contact().then((v) => alive && setWa(v));
    return () => {
      alive = false;
    };
  }, []);
  const mail = (to: string) => Linking.openURL('mailto:' + to).catch(() => {});
  return (
    <ACard icon="support" title="Your dispatch desk" sub="Message us any time — a person answers">
      <ARow first title="Email dispatch" sub="dispatch@loadboot.com — loads, trips, appointments, documents" right={<ABtn title="Email" onPress={() => mail('dispatch@loadboot.com')} />} />
      <ARow title="Billing questions" sub="billing@loadboot.com — invoices, settlements, disputes" right={<ABtn kind="ghost" title="Email" onPress={() => mail('billing@loadboot.com')} />} />
      {wa ? (
        <ARow
          title="Live chat on WhatsApp"
          sub="Chat with your dispatch desk — fastest for on-the-road questions"
          right={
            <Pressable
              accessibilityRole="link"
              onPress={() => Linking.openURL(wa.url + '?text=' + encodeURIComponent('Hi LoadBoot dispatch — carrier support needed')).catch(() => {})}
              style={({ pressed }) => ({ borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12, minHeight: 33, justifyContent: 'center', backgroundColor: '#25D366', opacity: pressed ? 0.85 : 1 })}>
              <Text style={{ fontFamily: w[700], fontSize: 12.64, color: '#FFFFFF' }}>Open WhatsApp</Text>
            </Pressable>
          }
        />
      ) : null}
      <ARow
        title="On the road right now?"
        sub="Breakdown, accident or reschedule — use the 🚨 Emergency button on your active trip so it reaches dispatch with priority."
        right={
          <Pressable
            accessibilityRole="button"
            onPress={() => go('trips')}
            style={({ pressed }) => ({ borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12, minHeight: 33, justifyContent: 'center', backgroundColor: x('danger', '#f87171'), opacity: pressed ? 0.85 : 1 })}>
            <Text style={{ fontFamily: w[700], fontSize: 12.64, color: '#FFFFFF' }}>My trips</Text>
          </Pressable>
        }
      />
      <ARs style={{ marginTop: 6, color: a.rs }}>Replies within business hours; dispatch is on call for active loads.</ARs>
    </ACard>
  );
}

/** renderFaq(CARRIER_FAQ) — search box + accordion; a search opens every match */
function Faq() {
  const a = useAx();
  const [q, setQ] = useState('');
  const [f, setF] = useState('');
  const [open, setOpen] = useState<Record<number, boolean>>({});
  useEffect(() => {
    const t = setTimeout(() => setF(q.trim().toLowerCase()), 180);
    return () => clearTimeout(t);
  }, [q]);
  const rows = CARRIER_FAQ.map((r, i) => [r, i] as const).filter(([[qq, aa]]) => !f || (qq + ' ' + aa).toLowerCase().includes(f));
  return (
    <ACard icon="info" title="Help center" sub="Instant answers — search before you wait on a reply">
      <AInput value={q} onChangeText={setQ} placeholder="Search help… (e.g. detention, POD, payment)" accessibilityLabel="Search help articles" autoCorrect={false} />
      <View style={{ marginTop: 8 }}>
        {!rows.length ? (
          <Text style={{ paddingVertical: 10, fontFamily: w[400], fontSize: 12.5, color: '#94a3b8' }}>No matching answers — message us below and a person will help.</Text>
        ) : (
          rows.map(([[qq, aa], i]) => {
            const on = !!f || !!open[i];
            return (
              <View key={i} style={{ borderBottomWidth: 1, borderBottomColor: 'rgba(148,163,184,0.18)', paddingVertical: 4 }}>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: on }} onPress={() => setOpen((o) => ({ ...o, [i]: !o[i] }))} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7 }}>
                  <View style={{ transform: [{ rotate: on ? '90deg' : '0deg' }] }}>
                    <Glyph name="chevron" size={13} color={a.sub} sw={2.2} />
                  </View>
                  <Text style={{ flex: 1, fontFamily: w[700], fontSize: 14, lineHeight: 20, color: a.rt }}>{qq}</Text>
                </Pressable>
                {on ? <Text style={{ paddingLeft: 21, paddingBottom: 10, paddingTop: 2, fontFamily: w[400], fontSize: 13.4, lineHeight: 20.8, color: '#94a3b8' }}>{aa}</Text> : null}
              </View>
            );
          })
        )}
      </View>
    </ACard>
  );
}

/** "Raise an issue": subject (required), description, attachments, "Send to dispatch" */
function Raise({ onSent }: { onSent: () => void }) {
  const a = useAx();
  const { x } = useCp();
  const [subj, setSubj] = useState('');
  const [body, setBody] = useState('');
  const [msg, setMsg] = useState<{ t: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<Picked | null>(null);
  const [att, setAtt] = useState<{ file_name: string; path: string }[]>([]);
  const [aBusy, setABusy] = useState(false);
  const [aMsg, setAMsg] = useState('');

  const attach = async () => {
    if (!file) return setAMsg('Choose a file first.');
    setABusy(true);
    try {
      const m = await uploadDocument(file, 'other');
      await saveDocument('other', m.fileName, m.path);
      const next = [...att, { file_name: m.fileName, path: m.path }];
      setAtt(next);
      setFile(null);
      setAMsg('✓ Attached (' + next.length + ') — you can add more.');
    } catch (e) {
      setAMsg((e as Error).message || 'Upload failed.');
    }
    setABusy(false);
  };

  const send = async () => {
    setMsg(null);
    const s = subj.trim();
    if (!s) return setMsg({ t: 'Subject is required.' });
    setBusy(true);
    const b = body.trim() + (att.length ? '\n\nATTACHED DOCUMENTS (' + att.length + '): ' + att.map((f) => f.file_name).join(' · ') + ' — files are in document review.' : '');
    try {
      await raiseIssue(s, b);
      setSubj('');
      setBody('');
      setAtt([]);
      setAMsg('');
      setMsg({ t: 'Sent — we’ll get back to you.', ok: true });
      onSent();
    } catch (e) {
      const m = String((e as Error)?.message || '');
      if (await looksOffline(e)) {
        try {
          await queueTicket(s, b);
          setSubj('');
          setBody('');
          setAtt([]);
          setAMsg('');
          setMsg({ t: 'You appear offline — the ticket is saved and will send automatically when you reconnect.', ok: true });
        } catch {
          setMsg({ t: m || 'Could not send.' });
        }
      } else setMsg({ t: m || 'Could not send.' });
    }
    setBusy(false);
  };

  return (
    <ACard icon="send" title="Raise an issue">
      <AInput value={subj} onChangeText={setSubj} placeholder="Subject (e.g. detention not applied)" accessibilityLabel="Subject" />
      <AInput multiline value={body} onChangeText={setBody} placeholder="Describe the issue…" accessibilityLabel="Describe the issue" style={{ marginTop: 8, minHeight: 84, textAlignVertical: 'top', paddingTop: 10 }} />
      <View style={{ marginTop: 10 }}>
        <FileBox file={file} onPick={setFile} exts={EXTS} busy={aBusy} />
      </View>
      <ABtn kind="ghost" title={aBusy ? 'Uploading…' : att.length ? '+ Add another' : 'Attach'} busy={aBusy} onPress={attach} style={{ marginTop: 8 }} />
      {aMsg ? <ARs style={{ marginTop: 6 }}>{aMsg}</ARs> : null}
      {att.map((f, i) => (
        <View key={f.path} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 3 }}>
          <Glyph name="doc" size={15} color={a.sub} />
          <Text style={{ flex: 1, fontFamily: w[600], fontSize: 12.5, color: a.rt }} numberOfLines={1}>
            {f.file_name + ' ✓'}
          </Text>
          <ABtn kind="ghost" title="✕" onPress={() => setAtt((l) => l.filter((_, j) => j !== i))} />
        </View>
      ))}
      {msg ? <Text style={{ marginTop: 10, fontFamily: w[600], fontSize: 12.8, lineHeight: 19, color: msg.ok ? x('ok', '#16a34a') : x('danger', '#dc2626') }}>{msg.t}</Text> : null}
      <ABtn title={busy ? 'Sending…' : 'Send to dispatch'} busy={busy} onPress={send} block big style={{ marginTop: 12 }} />
    </ACard>
  );
}

function Loading() {
  return (
    <View style={{ gap: 10, paddingVertical: 6 }}>
      <Skel h={14} w="70%" />
      <Skel h={12} w="40%" />
    </View>
  );
}

function Tickets({ round, failed }: { round: number; failed: boolean }) {
  const a = useAx();
  const rows = peekRpc<any[]>(ISSUES[0], ISSUES[1]);
  return (
    <ACard icon="chat" title="Your tickets">
      {rows === undefined ? (
        failed ? <ARs>Failed to load.</ARs> : <Loading />
      ) : (
        <FadeIn key={round > 1 ? 'r' : 'k'}>
          {rows && rows.length ? (
            rows.map((t, i) => <ARow key={t.id || t.ref || i} first={i === 0} title={t.subject} sub={t.ref} right={<StatusPill status={t.status} />} />)
          ) : (
            <Text style={{ fontFamily: w[400], fontSize: 13, color: a.rs }}>No tickets yet.</Text>
          )}
        </FadeIn>
      )}
    </ACard>
  );
}

function TripIssues({ round, failed }: { round: number; failed: boolean }) {
  const a = useAx();
  const rows = peekRpc<any[]>(EXC[0], EXC[1]);
  return (
    <ACard icon="alert" title="Reported trip issues">
      {rows === undefined ? (
        failed ? <ARs>Failed to load.</ARs> : <Loading />
      ) : (
        <FadeIn key={round > 1 ? 'r' : 'k'}>
          {rows && rows.length ? (
            rows.map((e, i) => {
              const kind = e.kind === 'tonu' ? 'TONU' : String(e.kind || 'issue').replace('_', ' ');
              const lane = e.origin || e.destination ? ' · ' + (e.origin || '—') + ' → ' + (e.destination || '—') : '';
              return (
                <ARow
                  key={e.id || i}
                  first={i === 0}
                  title={(kind === 'TONU' ? kind : kind.replace(/\b\w/g, (c) => c.toUpperCase())) + lane}
                  sub={new Date(e.created_at).toLocaleDateString() + (e.description ? ' · ' + e.description : '')}
                  right={<StatusPill status={e.status} />}
                />
              );
            })
          ) : (
            <Text style={{ fontFamily: w[400], fontSize: 13, color: a.rs }}>No trip issues reported. Report detention, TONU, breakdown and more from a trip.</Text>
          )}
        </FadeIn>
      )}
    </ACard>
  );
}
