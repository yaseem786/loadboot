// The WhatsApp channel of the phone's Texts tab (bl_wa_0367) — the native copy of the logic in app/shared/dialer-wa.js.
// The server decides who sees what (bl_wa_0368/0369): a dispatcher sees his own carriers and their drivers, can start a
// conversation only with them, and Meta's 24-hour window / approved-template rule is enforced by wa_send_prepare —
// this module only shows that state honestly. State lives in the phone's store (S.wa*); the UI is screens/agent/dialer-wa.tsx.
import { AppState } from 'react-native';

import { bytesOf, type Picked } from '@/lib/documents';
import { rpc } from '@/lib/carrier';
import { supabase } from '@/lib/supabase';

import { bytesUri, emit, fnBytes, S, setWaLoader, toast } from './agent-dialer';
import { stagingBlockNumber } from './agent-staging-guard';

export const waInbox = () => rpc<any>('wa_inbox', {});
export const waThread = (id: string, before?: string | null) => rpc<any>('wa_thread', { p_id: id, p_before: before ?? null });
export const waClaimRpc = (id: string) => rpc<any>('wa_claim', { p_id: id });
export const waStartRpc = (number: string, name: string | null) => rpc<any>('wa_start', { p_number: number, p_contact_name: name ?? null });
export async function waSendFn(body: Record<string, unknown>) {
  const th = S.waThread && S.waThread.thread;
  const blocked = stagingBlockNumber(th && (!body || !body.thread_id || body.thread_id === th.id || body.thread_id === S.waId) ? th.number : '');
  if (blocked) return { ok: false, error: blocked }; // staging: test numbers only
  const { data, error } = await supabase.functions.invoke('telnyx-whatsapp', { body: body || {} });
  if (error) {
    let msg = (error && error.message) || 'Could not send that WhatsApp message';
    try {
      const j = (error as any).context && typeof (error as any).context.json === 'function' ? await (error as any).context.json() : null;
      if (j && j.error) msg = j.error;
    } catch {}
    throw new Error(msg);
  }
  return data as any;
}
/** bl_wa_0375 — a file on its way OUT goes straight into the private wa-media bucket; the server signs the link at send */
export async function waUploadMedia(threadId: string, f: Picked) {
  const mime = (f.type || 'application/octet-stream').split(';')[0];
  const fromName = (f.name || '').includes('.') ? (f.name.split('.').pop() || '').toLowerCase().slice(0, 8) : '';
  const ext = fromName || (mime.split('/')[1] || 'bin').replace(/[^a-z0-9]/g, '').slice(0, 8);
  const rand = Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  const path = 'wa/' + threadId + '/' + rand + '.' + ext;
  const { error } = await supabase.storage.from('wa-media').upload(path, await bytesOf(f), { contentType: mime, upsert: false });
  if (error) throw new Error((error && error.message) || 'That file could not be uploaded.');
  const kind = mime.startsWith('image/') ? 'image' : mime.startsWith('audio/') ? 'audio' : mime.startsWith('video/') ? 'video' : 'document';
  return { path, mime, kind, file_name: f.name || '' };
}
/** one attachment, streamed through telnyx-wa-media (only the conversation's owner or staff can open it) → a local uri */
const media = new Map<string, Promise<string>>();
export function waMediaUri(id: string, name?: string, mime?: string): Promise<string> {
  let p = media.get(id);
  if (!p) {
    p = fnBytes('telnyx-wa-media', { message_id: id }, 'Attachment not available').then(({ buf, type }) => {
      const t = mime || type || 'application/octet-stream';
      const ext = (name && name.includes('.') ? name.split('.').pop() : (t.split('/')[1] || 'bin').replace(/[^a-z0-9]/g, '')) || 'bin';
      return bytesUri(buf, 'wa-' + id + '.' + ext, t);
    });
    p.catch(() => media.delete(id));
    media.set(id, p);
  }
  return p;
}

// ---------------------------------------------------------------- words and times (dialer-wa.js :131-145, :172-177, :689-696)
export const dayLabel = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  if (same(d, today)) return 'Today';
  if (same(d, new Date(today.getTime() - 86400000))) return 'Yesterday';
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
};
export const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
export const fmtLeft = (iso: string) => {
  const ms = new Date(iso).getTime() - Date.now();
  if (!(ms > 0)) return null;
  const m = Math.round(ms / 60000);
  return m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : m + ' min';
};
export const fill = (body: string, vars: string[]) => (body || '').replace(/\{\{(\d+)\}\}/g, (_, i) => (vars && vars[Number(i) - 1]) || '{{' + i + '}}');
/** bl_wa_0396 — the body with each {{n}} shown as the thing it stands for */
export const labelled = (x: any) =>
  (x.body || '').replace(/\{\{(\d+)\}\}/g, (_: string, i: string) => {
    const lab = (x.var_labels || [])[Number(i) - 1];
    return lab ? '⟨' + lab + '⟩' : '{{' + i + '}}';
  });
export function quoteText(q: any) {
  return q.hidden
    ? 'Message hidden'
    : q.missing
      ? 'Original message not available'
      : q.body || (q.media_kind ? '[' + q.media_kind + ']' : '') || (q.kind === 'template' ? 'Template' : '');
}
export function whoOf(m: any) {
  const th = S.waThread && S.waThread.thread;
  return m.direction === 'outbound' ? 'You' : (th && (th.contact_name || th.number)) || 'Them';
}
export const waUnread = () => (S.wa && S.wa.unread) || 0;

// ---------------------------------------------------------------- actions
let timer: ReturnType<typeof setInterval> | null = null;
export async function waLoad(quiet: boolean) {
  try {
    const r = await waInbox();
    if (r && !r.error) {
      S.wa = r;
      if (!quiet) emit();
    }
  } catch {}
}
setWaLoader((q) => {
  waLoad(q);
});
export function waClose() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  S.waId = null;
  S.waThread = null;
  S.waDraft = '';
  S.waTpl = null;
  S.waVars = [];
  S.waPend = null;
  S.waReply = null;
}
export async function waLoadThread(quiet: boolean) {
  if (!S.waId) return;
  try {
    const t = await waThread(S.waId);
    if (!t || t.error || !S.waId) {
      if (t && t.error && !quiet) toast(t.error);
      return;
    }
    const sig = (x: any) => (x && x.messages ? x.messages.map((m: any) => m.id + m.status).join() : '');
    const changed = sig(t) !== sig(S.waThread);
    S.waThread = t;
    if (!quiet || changed) emit();
    if (quiet && changed) waLoad(true);
  } catch {}
}
export function waOpenThread(id: string) {
  waClose();
  S.tab = 'texts';
  S.chan = 'wa';
  S.open = true;
  S.showSettings = false;
  S.waId = id;
  emit();
  waLoadThread(false);
  timer = setInterval(() => {
    if (S.open && S.tab === 'texts' && S.chan === 'wa' && S.waId && AppState.currentState === 'active') waLoadThread(true);
  }, 8000);
}
export async function waStartWith(number: string) {
  let r: any;
  try {
    r = await waStartRpc(number, '');
  } catch (e: any) {
    r = { error: e && e.message };
  }
  if (!r || r.error) {
    toast((r && r.error) || 'Could not open that conversation.');
    return;
  }
  await waLoad(true);
  waOpenThread(r.thread.id);
}
export async function waClaim(id: string) {
  let r: any;
  try {
    r = await waClaimRpc(id);
  } catch (e: any) {
    r = { error: e && e.message };
  }
  if (!r || r.error) {
    toast((r && r.error) || 'Could not take that conversation.');
    return;
  }
  await waLoad(true);
  if (S.waId === id) waLoadThread(false);
  else emit();
}
const QUOTE_LOCAL = 'Sent. The quote shows in LoadBoot only — WhatsApp could not attach it to your own earlier message.';
/** text or template (dialer-wa.js send :443-466): the box empties as the message leaves; a message that did not go comes back */
export async function waSend(payload: Record<string, any>) {
  if (S.waBusy) return;
  if (S.waReply && !payload.reply_to) payload.reply_to = S.waReply.id; // bl_wa_0532
  const sent = payload.body ? S.waDraft : '';
  if (sent) S.waDraft = '';
  let ok = false;
  S.waBusy = true;
  emit();
  try {
    const r = await waSendFn(payload);
    ok = !!(r && r.ok);
    if (ok) {
      S.waTpl = null;
      S.waVars = [];
      if (payload.reply_to) {
        S.waReply = null;
        if (r.quote_local) toast(QUOTE_LOCAL);
      }
    } else toast((r && r.error) || 'Could not send that message.');
  } catch (e: any) {
    toast((e && e.message) || 'Could not send that message.');
  }
  if (!ok && sent) S.waDraft = S.waDraft ? sent + ' ' + S.waDraft : sent;
  S.waBusy = false;
  await waLoadThread(false);
}
/** an attachment (with the box as its caption) or a voice note (dialer-wa.js sendFile :483-501) */
export async function waSendFile(threadId: string, f: Picked, voice: boolean) {
  if (!f) return;
  if (f.size > 16 * 1024 * 1024) {
    toast('That file is larger than 16 MB.');
    return;
  }
  if (S.waBusy) return;
  S.waBusy = true;
  emit();
  try {
    const up = await waUploadMedia(threadId, f);
    const r = await waSendFn({ thread_id: threadId, reply_to: S.waReply ? S.waReply.id : undefined, media: { ...up, voice: !!voice, caption: voice ? '' : S.waDraft || '' } });
    if (r && r.ok) {
      S.waDraft = '';
      S.waPend = null;
      if (S.waReply) {
        S.waReply = null;
        if (r.quote_local) toast(QUOTE_LOCAL);
      }
    } else toast((r && r.error) || 'That attachment could not be sent.');
  } catch (e: any) {
    toast((e && e.message) || 'That attachment could not be sent.');
  }
  S.waBusy = false;
  await waLoadThread(false);
}
