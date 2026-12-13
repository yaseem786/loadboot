// The workspace's Email tab: the ONE company mailbox LoadBoot assigned to this dispatcher (mountDispatcherMail in
// app/shared/dmail.js :195, mounted by vEmail in app/agent/dispatcher-workspace.js :644). No login here: the mailbox
// password lives in Supabase Vault and only the `dmail` edge function reads it. Phone layout = the web's ≤860 px one:
// folders as a chip row, the list, a thread as a full-screen page with "Back to list", the composer as a full-screen page.
// The engine (every RPC, toast and timer) is MailStore in ws-mail-kit.tsx; the composer is ws-mail-compose.tsx.
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CpBtn, CpCard } from '@/components/cp';
import { Sheet } from '@/components/cpx';
import { Skel } from '@/components/skeleton';
import { toast } from '@/components/toast';
import { dmailAttachment, type MailAtt, type MailMsg, type MailRow } from '@/lib/agent-mail';
import { w } from '@/theme/cp';

import { useWx } from './kit';
import { Composer } from './ws-mail-compose';
import { agoShort, avColor, EMPTY, fmtDate, fmtSize, FOLDERS, groupOf, MailBody, MailStore, MIc, nameOf, type MailS } from './ws-mail-kit';
import { Note, T } from './ws-kit';

const ORANGE = '#FC5305';
const BLUE = '#0883F7';

/** Email tab. `onUnread(n)` feeds the tab badge (inbox unread count; 0 when the mailbox is off). */
export function WsMail({ onUnread }: { onUnread: (n: number) => void }) {
  const [store] = useState(() => new MailStore());
  useEffect(() => store.setUnread(onUnread), [store, onUnread]);
  useEffect(() => {
    store.start();
    return () => store.stop();
  }, [store]);
  const S = useSyncExternalStore(store.sub, store.snap);

  if (S.phase === 'boot')
    return (
      <CpCard style={{ padding: 0, overflow: 'hidden' }}>
        <Skeleton n={9} />
      </CpCard>
    );
  if (S.phase === 'off') return <Empty icon="mail" title={S.off[0]} text={S.off[1]} card />;
  return <Mailbox S={S} store={store} />;
}

// ---------------------------------------------------------------- the open mailbox
function Mailbox({ S, store }: { S: MailS; store: MailStore }) {
  const { p, x } = useWx();
  const [qText, setQText] = useState('');
  const qT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [menu, setMenu] = useState<MailRow | null>(null);
  useEffect(
    () => () => {
      if (qT.current) clearTimeout(qT.current);
    },
    [],
  );
  const acc = S.acc!;
  const f = S.folder;
  const sel = S.rows.filter((r) => S.sel.has(r.thread));
  const selMode = sel.length > 0;
  const all = S.rows.length > 0 && sel.length === S.rows.length;
  const onSearch = (v: string) => {
    setQText(v);
    if (qT.current) clearTimeout(qT.current);
    qT.current = setTimeout(() => store.setQuery(v.trim()), 350);
  };
  const folders = FOLDERS.filter(([id]) => id !== 'trash' || S.canDel);
  const count = (id: string) => (id === 'inbox' ? S.counts.inbox : id === 'drafts' ? S.counts.drafts : id === 'spam' ? S.counts.spam : 0) || 0;
  const folderName = (FOLDERS.find((y) => y[0] === f) || [])[1] || '';

  // bulk actions (.dm-bar with a selection, :277-286)
  const bulk: [string, string, () => void][] = [];
  if (selMode) {
    if (f === 'drafts') bulk.push(['trash', 'Discard drafts', () => store.discardDrafts(sel)]);
    if (f === 'trash' || f === 'spam')
      bulk.push(['restore', f === 'spam' ? 'Not spam' : 'Move to inbox', () => store.moveRows(sel, 'inbox', f === 'spam' ? 'Moved to inbox' : 'Restored')]);
    if (S.canDel && (f === 'trash' || f === 'spam')) bulk.push(['trash', 'Delete forever', () => store.deleteForever(sel)]);
    if (S.canDel && f !== 'trash' && f !== 'spam' && f !== 'drafts') bulk.push(['trash', 'Delete', () => store.moveRows(sel, 'trash', 'Moved to Trash')]);
    if (f === 'inbox') bulk.push(['spam', 'Report spam', () => store.moveRows(sel, 'spam', 'Marked as spam')]);
    if (f !== 'drafts') {
      bulk.push(['mailopen', 'Mark as read', () => store.markRows(sel, true)]);
      bulk.push(['mail', 'Mark as unread', () => store.markRows(sel, false)]);
    }
  }

  let g0: string | null = null;
  const list: ReactNode[] = [];
  if (S.loading) list.push(<Skeleton key="sk" n={9} />);
  else if (!S.rows.length) {
    const E = S.q ? ['No results', 'Nothing matches “' + S.q + '”.'] : EMPTY[f];
    list.push(<Empty key="em" icon={S.q ? 'search' : (FOLDERS.find((y) => y[0] === f) || [])[2] || 'inbox'} title={E[0]} text={E[1]} />);
  } else {
    S.rows.forEach((r) => {
      const g = S.q ? null : groupOf(r.date);
      if (g && g !== g0) {
        g0 = g;
        list.push(
          <Text
            key={'g' + g + r.thread}
            style={{ paddingTop: 14, paddingBottom: 6, paddingHorizontal: 14, fontFamily: w[800], fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: x.ink3 }}
          >
            {g}
          </Text>,
        );
      }
      list.push(
        <Row
          key={r.thread}
          r={r}
          S={S}
          selMode={selMode}
          onPress={() => (selMode ? store.toggleSel(r.thread) : store.openRow(r))}
          onLong={() => {
            Haptics.selectionAsync().catch(() => {});
            setMenu(r);
          }}
          onStar={() => store.starRow(r)}
          onCheck={() => store.toggleSel(r.thread)}
        />,
      );
    });
    if (S.more)
      list.push(
        <Pressable
          key="more"
          accessibilityRole="button"
          onPress={() => store.loadList(true)}
          style={({ pressed }) => ({
            alignSelf: 'center',
            marginVertical: 14,
            minHeight: 44,
            justifyContent: 'center',
            paddingHorizontal: 20,
            borderRadius: 999,
            borderWidth: 1,
            borderColor: p.line,
            backgroundColor: pressed ? x.panel : 'transparent',
          })}
        >
          <Text style={{ fontFamily: w[700], fontSize: 13.5, color: x.ink2 }}>Load older</Text>
        </Pressable>,
      );
  }

  const composer = S.draft ? <Composer key={S.draft.uid} d={S.draft} store={store} /> : null;
  return (
    <View style={{ gap: 12 }}>
      {/* .dm-who + Compose: the address, the From name, the sync state */}
      <CpCard style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text numberOfLines={1} selectable style={{ fontFamily: w[800], fontSize: 14.4, color: x.ink }}>
            {acc.address}
          </Text>
          {acc.display_name ? (
            <Text numberOfLines={1} style={{ fontFamily: w[400], fontSize: 12.5, color: x.ink3 }}>
              {acc.display_name}
            </Text>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 3 }}>
            <View
              style={{
                width: 7,
                height: 7,
                borderRadius: 4,
                backgroundColor: S.problem ? '#f59e0b' : '#22c55e',
                boxShadow: S.problem ? '0px 0px 0px 3px rgba(245,158,11,0.16)' : '0px 0px 0px 3px rgba(34,197,94,0.16)',
              }}
            />
            <Text style={{ fontFamily: w[400], fontSize: 12.2, color: x.ink3 }}>{S.problem ? 'Reconnecting…' : 'Synced ' + agoShort(S.lastSync)}</Text>
          </View>
        </View>
        <CpBtn title="Compose" icon="pen" onPress={() => store.compose({})} />
      </CpCard>

      {S.sending && !S.open ? <SendBar onUndo={() => store.undo()} /> : null}
      <Banners S={S} />

      {/* .dm-rail on a phone: the folders as a chip row */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 4 }}>
        {folders.map(([id, label, icn]) => {
          const on = f === id && !S.q;
          const n = count(id);
          return (
            <Pressable
              key={id}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={label + (n ? ', ' + n : '')}
              onPress={() => {
                if (qT.current) clearTimeout(qT.current);
                setQText('');
                store.setFolder(id);
              }}
              style={{
                minHeight: 44,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                paddingHorizontal: 14,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: on ? BLUE : p.line,
                backgroundColor: on ? BLUE : x.panel,
              }}
            >
              <MIc name={icn} size={17} color={on ? '#FFFFFF' : x.ink2} />
              <Text style={{ fontFamily: w[700], fontSize: 13.6, color: on ? '#FFFFFF' : x.ink2 }}>{label}</Text>
              {n ? <Text style={{ fontFamily: w[800], fontSize: 12, color: on ? '#FFFFFF' : x.ink }}>{String(n)}</Text> : null}
            </Pressable>
          );
        })}
      </ScrollView>

      <CpCard style={{ padding: 0, overflow: 'hidden' }}>
        {/* .dm-top: search + Check for new mail */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderBottomWidth: 1, borderBottomColor: p.line }}>
          <View
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              minHeight: 44,
              paddingHorizontal: 14,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: p.fieldLine,
              backgroundColor: p.field,
            }}
          >
            <MIc name="search" size={17} color={x.ink3} />
            <TextInput
              value={qText}
              onChangeText={onSearch}
              placeholder="Search mail"
              accessibilityLabel="Search mail"
              placeholderTextColor={p.placeholder}
              returnKeyType="search"
              autoCapitalize="none"
              autoCorrect={false}
              selectionColor={BLUE}
              style={{ flex: 1, minHeight: 42, fontFamily: w[400], fontSize: 16, color: p.fieldInk }}
            />
          </View>
          <Spinner on={S.syncing}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Check for new mail"
              accessibilityState={{ busy: S.syncing, disabled: S.syncing }}
              disabled={S.syncing}
              onPress={() => store.syncNow(false)}
              style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', opacity: S.syncing ? 0.6 : 1 }}
            >
              <MIc name="refresh" size={19} color={x.ink2} />
            </Pressable>
          </Spinner>
        </View>

        {/* .dm-bar */}
        <View style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: p.line }}>
          <Box on={all} label="Select all" onPress={() => store.selectAll(!all)} />
          {selMode ? (
            <>
              <Text style={{ fontFamily: w[700], fontSize: 13, color: x.ink }}>{sel.length + ' selected'}</Text>
              <View style={{ flex: 1 }} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear selection"
                onPress={() => store.selectAll(false)}
                style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
              >
                <MIc name="x" size={18} color={x.ink2} />
              </Pressable>
            </>
          ) : (
            <>
              <Text style={{ fontFamily: w[700], fontSize: 13, color: x.ink3 }}>{S.q ? 'Search results' : folderName}</Text>
              <View style={{ flex: 1 }} />
              <Text style={{ paddingRight: 8, fontFamily: w[400], fontSize: 12.5, color: x.ink3 }}>
                {S.rows.length ? S.rows.length + (S.more ? '+' : '') + ' conversation' + (S.rows.length === 1 ? '' : 's') : ''}
              </Text>
            </>
          )}
        </View>
        {selMode && bulk.length ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ borderBottomWidth: 1, borderBottomColor: p.line }}
            contentContainerStyle={{ gap: 8, paddingHorizontal: 10, paddingVertical: 8 }}
          >
            {bulk.map(([icn, label, fn]) => (
              <ActPill key={label} icon={icn} label={label} onPress={fn} />
            ))}
          </ScrollView>
        ) : null}
        <View accessibilityRole="list">{list}</View>
      </CpCard>

      {menu ? <RowMenu r={menu} S={S} store={store} onClose={() => setMenu(null)} /> : null}
      {S.open ? <Thread S={S} store={store} composer={composer} /> : composer}
    </View>
  );
}

// ---------------------------------------------------------------- list row (rowEl :289, the ≤860 px layout)
function Row({
  r,
  S,
  selMode,
  onPress,
  onLong,
  onStar,
  onCheck,
}: {
  r: MailRow;
  S: MailS;
  selMode: boolean;
  onPress: () => void;
  onLong: () => void;
  onStar: () => void;
  onCheck: () => void;
}) {
  const { p, x, dark } = useWx();
  const acc = S.acc!;
  const f = r.folder,
    isDraft = f === 'drafts',
    outgoing = f === 'sent' || isDraft;
  const toNames = (r.to || []).map((t) => t.name || t.email).join(', ');
  const who = isDraft
    ? null
    : outgoing
      ? 'To: ' + (toNames || '(no recipient)')
      : (r.names && r.names.length ? r.names : [nameOf(r)])
          .map((n) => (n === acc.address || n === acc.display_name ? 'me' : n))
          .slice(-3)
          .join(', ');
  const on = S.sel.has(r.thread);
  const un = !!r.unread;
  const letter = ((outgoing ? toNames || '?' : nameOf(r))[0] || '?').toUpperCase();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityHint="Long-press for more actions"
      onPress={onPress}
      onLongPress={onLong}
      delayLongPress={350}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 11,
        paddingLeft: selMode ? 6 : 12,
        paddingRight: 6,
        minHeight: 68,
        borderBottomWidth: 1,
        borderBottomColor: p.line,
        backgroundColor: on ? 'rgba(8,131,247,0.16)' : pressed ? x.panel : un ? (dark ? 'rgba(8,131,247,0.06)' : 'rgba(8,131,247,0.04)') : 'transparent',
        borderLeftWidth: 3,
        borderLeftColor: un ? ORANGE : 'transparent',
      })}
    >
      {selMode ? <Box on={on} label="Select conversation" onPress={onCheck} /> : null}
      <View
        style={{
          width: 42,
          height: 42,
          borderRadius: 21,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: avColor(outgoing ? ((r.to || [])[0] || { email: '' }).email : r.from_email),
        }}
      >
        <Text style={{ fontFamily: w[800], fontSize: 16, color: '#FFFFFF' }}>{letter}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text numberOfLines={1} style={{ flex: 1, fontFamily: un ? w[800] : w[700], fontSize: 14.6, color: un ? x.ink : x.ink2 }}>
            {isDraft ? (
              <>
                <Text style={{ color: ORANGE, fontFamily: w[800] }}>Draft</Text>
                {toNames ? ' ' + toNames : ''}
              </>
            ) : (
              who
            )}
            {(r.total || 0) > 1 ? <Text style={{ fontFamily: w[700], fontSize: 12.5, color: x.ink3 }}>{'  ' + r.total}</Text> : null}
          </Text>
          {r.has_attach ? <MIc name="clip" size={14} color={x.ink3} /> : null}
          <Text style={{ fontFamily: un ? w[800] : w[400], fontSize: 12.2, color: un ? x.ink : x.ink3 }}>{fmtDate(r.date)}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontFamily: un ? w[800] : w[700], fontSize: 13.8, color: un ? x.ink : x.ink2 }}>
              {r.subject || '(no subject)'}
            </Text>
            {r.snippet ? (
              <Text numberOfLines={1} style={{ fontFamily: w[400], fontSize: 13, lineHeight: 18, color: x.ink3 }}>
                {'— ' + r.snippet}
              </Text>
            ) : null}
          </View>
          {isDraft || selMode ? null : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={r.starred ? 'Remove star' : 'Add star'}
              onPress={onStar}
              hitSlop={6}
              style={{ width: 36, height: 36, marginTop: -4, alignItems: 'center', justifyContent: 'center' }}
            >
              <MIc name="star" size={17} color={r.starred ? '#fbbf24' : x.ink3} fill={r.starred ? '#fbbf24' : undefined} />
            </Pressable>
          )}
        </View>
      </View>
    </Pressable>
  );
}

/** the row's hover actions (:302) as a sheet: long-press a row */
function RowMenu({ r, S, store, onClose }: { r: MailRow; S: MailS; store: MailStore; onClose: () => void }) {
  const f = r.folder;
  const items: [string, string, () => void][] = [['check', 'Select', () => store.toggleSel(r.thread, true)]];
  if (f === 'drafts') items.push(['trash', 'Discard draft', () => store.discardDrafts([r])]);
  else {
    items.push(['star', r.starred ? 'Remove star' : 'Add star', () => store.starRow(r)]);
    if (f === 'trash' || f === 'spam') {
      items.push(['restore', 'Move to inbox', () => store.moveRows([r], 'inbox', 'Moved to inbox')]);
      if (S.canDel) items.push(['trash', 'Delete forever', () => store.deleteForever([r])]);
    } else {
      if (S.canDel) items.push(['trash', 'Delete', () => store.moveRows([r], 'trash', 'Moved to Trash')]);
      items.push([r.unread ? 'mailopen' : 'mail', r.unread ? 'Mark as read' : 'Mark as unread', () => store.markRows([r], !!r.unread)]);
    }
  }
  return (
    <Sheet title={r.subject || '(no subject)'} onClose={onClose}>
      <View>
        {items.map(([icn, label, fn]) => (
          <MenuRow
            key={label}
            icon={icn}
            label={label}
            onPress={() => {
              onClose();
              fn();
            }}
          />
        ))}
      </View>
    </Sheet>
  );
}
function MenuRow({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  const { p, x } = useWx();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 52,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        paddingHorizontal: 4,
        borderBottomWidth: 1,
        borderBottomColor: p.line,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {icon === 'check' ? <Text style={{ width: 19, textAlign: 'center', fontFamily: w[800], fontSize: 16, color: x.ink2 }}>✓</Text> : <MIc name={icon} size={19} color={x.ink2} />}
      <Text style={{ fontFamily: w[700], fontSize: 15, color: x.ink }}>{label}</Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------- thread (paintThread :318) as a full-screen page
function Thread({ S, store, composer }: { S: MailS; store: MailStore; composer: ReactNode }) {
  const { p, x, dark } = useWx();
  const ins = useSafeAreaInsets();
  const r = S.open!;
  const f = S.folder,
    inBin = f === 'trash' || f === 'spam';
  const msgs = S.msgs;
  const real = msgs ? msgs.filter((m) => m.folder !== 'drafts') : [];
  const drafts = msgs ? msgs.filter((m) => m.folder === 'drafts') : [];
  const last = real[real.length - 1];
  const acts: [string, string, () => void][] = [];
  if (inBin) acts.push(['restore', 'Move to inbox', () => store.moveRows([r], 'inbox', 'Moved to inbox')]);
  else if (S.canDel) acts.push(['trash', 'Delete', () => store.moveRows([r], 'trash', 'Moved to Trash')]);
  if (inBin) {
    if (S.canDel) acts.push(['trash', 'Delete forever', () => store.deleteForever([r])]);
  } else acts.push(['spam', 'Report spam', () => store.moveRows([r], 'spam', 'Marked as spam')]);
  acts.push([
    'mail',
    'Mark as unread',
    () => {
      store.markRows([r], false);
      store.closeThread();
    },
  ]);
  const bg = dark ? '#0B1626' : '#F5F7FA';
  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" statusBarTranslucent onRequestClose={() => store.closeThread()}>
      <View style={{ flex: 1, backgroundColor: bg, paddingTop: ins.top }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4, minHeight: 56, borderBottomWidth: 1, borderBottomColor: p.line }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to list"
            onPress={() => store.closeThread()}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <MIc name="back" size={21} color={x.ink} />
          </Pressable>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 10, alignItems: 'center' }}>
            {acts.map(([icn, label, fn]) => (
              <ActPill key={label} icon={icn} label={label} onPress={fn} />
            ))}
          </ScrollView>
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 10, paddingBottom: 24, gap: 10 }}>
          <Banners S={S} />
          {!msgs ? (
            [0, 1, 2].map((i) => <Skel key={i} h={64} r={14} />)
          ) : (
            <>
              <Text selectable accessibilityRole="header" style={{ marginHorizontal: 4, marginVertical: 6, fontFamily: w[800], fontSize: 18, lineHeight: 24, color: x.ink }}>
                {r.subject || '(no subject)'}
              </Text>
              {real.map((m, i) => (
                <Msg key={m.id} m={m} S={S} store={store} first={i === real.length - 1} />
              ))}
              {drafts.map((d) => (
                <Pressable
                  key={d.id}
                  accessibilityRole="button"
                  onPress={() => store.compose({ draft: d })}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    borderWidth: 1,
                    borderStyle: 'dashed',
                    borderColor: 'rgba(252,83,5,0.5)',
                    borderRadius: 14,
                    padding: 12,
                    minHeight: 48,
                  }}
                >
                  <MIc name="pen" size={16} color={x.ink2} />
                  <Text style={{ fontFamily: w[800], fontSize: 13.6, color: ORANGE }}>Draft</Text>
                  <Text numberOfLines={1} style={{ flex: 1, fontFamily: w[400], fontSize: 13.4, color: x.ink2 }}>
                    {d.snippet || '(empty)'}
                  </Text>
                  <Text style={{ fontFamily: w[700], fontSize: 13, color: x.link }}>Continue writing</Text>
                </Pressable>
              ))}
            </>
          )}
        </ScrollView>
        {S.sending ? <SendBar onUndo={() => store.undo()} /> : null}
        {/* .dm-rbtns — sticky under the thread, not in Trash / Spam */}
        {last && !inBin ? (
          <View
            style={{
              flexDirection: 'row',
              gap: 8,
              paddingHorizontal: 10,
              paddingTop: 10,
              paddingBottom: 10 + ins.bottom,
              borderTopWidth: 1,
              borderTopColor: p.line,
              backgroundColor: bg,
            }}
          >
            <BigBtn icon="reply" label="Reply" onPress={() => store.compose({ reply: last, mode: 'reply' })} />
            {(last.to || []).length + (last.cc || []).length > 1 ? (
              <BigBtn icon="replyall" label="Reply all" onPress={() => store.compose({ reply: last, mode: 'replyall' })} />
            ) : null}
            <BigBtn icon="forward" label="Forward" onPress={() => store.compose({ reply: last, mode: 'forward' })} />
          </View>
        ) : (
          <View style={{ height: ins.bottom }} />
        )}
        {composer}
      </View>
    </Modal>
  );
}

/** msgEl (:336) — collapsed except the last; the head opens and closes it */
function Msg({ m, S, store, first }: { m: MailMsg; S: MailS; store: MailStore; first: boolean }) {
  const { p, x, dark } = useWx();
  const [open, setOpen] = useState(first);
  const acc = S.acc!;
  const mine = (m.from_email || '') === acc.address;
  const nm = mine ? 'me' : nameOf(m);
  const toLine =
    'to ' +
    ((m.to || [])
      .concat(m.cc || [])
      .map((t) => (t.email === acc.address ? 'me' : t.name || t.email))
      .join(', ') || '—') +
    ((m.bcc || []).length ? ', bcc: ' + (m.bcc || []).map((t) => t.name || t.email).join(', ') : '');
  const atts = (m.attachments || []).filter((a) => !a.inline || !m.html);
  return (
    <View style={{ borderWidth: 1, borderColor: p.line, borderRadius: 18, backgroundColor: dark ? '#13263F' : '#FFFFFF', overflow: 'hidden' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}
      >
        <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: avColor(m.from_email) }}>
          <Text style={{ fontFamily: w[800], fontSize: 15, color: '#FFFFFF' }}>{(nm[0] || '?').toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ fontFamily: w[800], fontSize: 14.4, color: x.ink }}>
            {nm}
            {mine ? null : <Text style={{ fontFamily: w[400], fontSize: 12.5, color: x.ink3 }}>{' <' + (m.from_email || '') + '>'}</Text>}
          </Text>
          <Text numberOfLines={1} style={{ fontFamily: w[400], fontSize: 12.5, color: x.ink3 }}>
            {open ? toLine : m.snippet || ''}
          </Text>
        </View>
        {m.attachments && m.attachments.length && !open ? <MIc name="clip" size={15} color={x.ink3} /> : null}
        <Text style={{ fontFamily: w[400], fontSize: 12, color: x.ink3 }}>{fmtDate(m.date, open)}</Text>
      </Pressable>
      {open ? (
        <View style={{ paddingHorizontal: 12, paddingBottom: 12, gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <ActPill icon="reply" label="Reply" onPress={() => store.compose({ reply: m, mode: 'reply' })} />
            <ActPill icon="forward" label="Forward" onPress={() => store.compose({ reply: m, mode: 'forward' })} />
          </View>
          {m.html ? (
            <MailBody html={m.html} text={m.text} />
          ) : (
            <Text selectable style={{ fontFamily: w[400], fontSize: 14.4, lineHeight: 22, color: x.ink }}>
              {m.text || '(empty message)'}
            </Text>
          )}
          {atts.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {atts.map((a) => (
                <AttChip key={a.idx} a={a} onGet={() => dmailAttachment(acc.id, m.id, a)} />
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** download() (:375) — the file goes to the phone's share sheet */
function AttChip({ a, onGet }: { a: MailAtt; onGet: () => Promise<void> }) {
  const { p, x, dark } = useWx();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await onGet();
    } catch (e: any) {
      toast((e && e.message) || 'Could not download that file');
    }
    setBusy(false);
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={'Download ' + a.name}
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={run}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
        maxWidth: '100%',
        minHeight: 48,
        borderWidth: 1,
        borderColor: p.line,
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 8,
        backgroundColor: dark ? '#0B1626' : '#F5F7FA',
        opacity: busy ? 0.6 : 1,
      }}
    >
      <MIc name={/^image\//.test(a.type || '') ? 'img' : 'draft'} size={20} color={x.ink2} />
      <View style={{ flexShrink: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontFamily: w[700], fontSize: 13, color: x.ink }}>
          {a.name}
        </Text>
        <Text style={{ fontFamily: w[400], fontSize: 11.5, color: x.ink3 }}>{fmtSize(a.size)}</Text>
      </View>
      <MIc name="download" size={16} color={x.ink2} />
    </Pressable>
  );
}

// ---------------------------------------------------------------- small parts
function Banners({ S }: { S: MailS }) {
  const { x } = useWx();
  const acc = S.acc!;
  return (
    <>
      {S.staff ? (
        <Note tone="info">
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ paddingTop: 2 }}>
              <MIc name="lock" size={15} color={x.link} />
            </View>
            <T style={{ flex: 1 }}>
              {'Staff view of ' +
                acc.address +
                (acc.assigned_name ? ' · assigned to ' + acc.assigned_name : ' · not assigned') +
                " — anything you do here happens in the dispatcher's real mailbox."}
            </T>
          </View>
        </Note>
      ) : null}
      {S.problem ? (
        <Note tone="warn">
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ paddingTop: 2 }}>
              <MIc name="alert" size={15} color={x.gold} />
            </View>
            <T style={{ flex: 1 }}>The mail server is not answering right now. Your email is safe — this reconnects on its own. LoadBoot staff can see the problem.</T>
          </View>
        </Note>
      ) : null}
    </>
  );
}

/** the web's "Sending…" toast with its Undo button (the app's toasts carry no buttons, so it is a bar here) */
function SendBar({ onUndo }: { onUndo: () => void }) {
  return (
    <View
      accessibilityRole="alert"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        marginHorizontal: 0,
        paddingLeft: 16,
        paddingRight: 6,
        minHeight: 52,
        borderRadius: 12,
        backgroundColor: '#1B2F4D',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.12)',
      }}
    >
      <Text style={{ flex: 1, fontFamily: w[700], fontSize: 14, color: '#FFFFFF' }}>Sending…</Text>
      <Pressable accessibilityRole="button" onPress={onUndo} style={{ minWidth: 64, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontFamily: w[800], fontSize: 14, color: '#5fb0ff' }}>Undo</Text>
      </Pressable>
    </View>
  );
}

function ActPill({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  const { p, x } = useWx();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 40,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        paddingHorizontal: 12,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: p.line,
        backgroundColor: pressed ? x.panel : 'transparent',
      })}
    >
      <MIc name={icon} size={16} color={x.ink2} />
      <Text style={{ fontFamily: w[700], fontSize: 13, color: x.ink2 }}>{label}</Text>
    </Pressable>
  );
}

function BigBtn({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  const { p, x } = useWx();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: p.line,
        backgroundColor: pressed ? x.panel : x.panel,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <MIc name={icon} size={16} color={x.ink2} />
      <Text numberOfLines={1} style={{ fontFamily: w[700], fontSize: 14, color: x.ink2 }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** the list's checkbox (.dm-chk) */
function Box({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  const { dark } = useWx();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
    >
      <View
        style={{
          width: 20,
          height: 20,
          borderRadius: 5,
          borderWidth: 1.5,
          alignItems: 'center',
          justifyContent: 'center',
          borderColor: on ? BLUE : dark ? 'rgba(255,255,255,0.28)' : '#B8C3D1',
          backgroundColor: on ? BLUE : 'transparent',
        }}
      >
        {on ? <Text style={{ fontFamily: w[800], fontSize: 12, lineHeight: 14, color: '#FFFFFF' }}>✓</Text> : null}
      </View>
    </Pressable>
  );
}

function Skeleton({ n }: { n: number }) {
  const { p } = useWx();
  return (
    <View>
      {Array.from({ length: n }, (_, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, minHeight: 68, borderBottomWidth: 1, borderBottomColor: p.line }}>
          <Skel h={42} w={42} r={21} />
          <View style={{ flex: 1, gap: 7 }}>
            <Skel h={12} w="55%" r={6} />
            <Skel h={11} w="85%" r={6} />
          </View>
        </View>
      ))}
    </View>
  );
}

function Empty({ icon, title, text, card }: { icon: string; title: string; text: string; card?: boolean }) {
  const { x, dark } = useWx();
  const body = (
    <View style={{ alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: card ? 40 : 56, paddingHorizontal: 20 }}>
      <View style={{ width: 64, height: 64, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(8,131,247,0.12)' }}>
        <MIc name={icon} size={30} color={dark ? '#5fb0ff' : BLUE} />
      </View>
      <Text style={{ fontFamily: w[800], fontSize: 16, color: x.ink, textAlign: 'center' }}>{title}</Text>
      {text ? <Text style={{ fontFamily: w[400], fontSize: 13.6, lineHeight: 20, color: x.ink3, textAlign: 'center', maxWidth: 420 }}>{text}</Text> : null}
    </View>
  );
  return card ? <CpCard style={{ padding: 0 }}>{body}</CpCard> : body;
}

/** .dm-ib.spin — the refresh icon turns while the mail server is being checked */
function Spinner({ on, children }: { on: boolean; children: ReactNode }) {
  const [a] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!on) return;
    a.setValue(0);
    const loop = Animated.loop(Animated.timing(a, { toValue: 1, duration: 800, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [on, a]);
  return <Animated.View style={{ transform: [{ rotate: on ? a.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) : '0deg' }] }}>{children}</Animated.View>;
}
