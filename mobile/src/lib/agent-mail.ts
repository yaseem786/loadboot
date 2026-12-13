// The dispatcher's company mailbox — native copies of the dmail* wrappers in app/shared/api.js (:1868-1889), keep in step.
// Same RPC names and argument shapes. The mailbox password lives in Supabase Vault; only the `dmail` edge function reads it.
// dmailAct('attachment') answers raw bytes (functions.invoke would decode a PDF as text), so it is fetched like the web
// does and handed to the phone's share sheet (Files, Drive, Mail…); in the browser preview it downloads.
import { stagingBlockMail } from '@/lib/agent-staging-guard';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { rpc } from './carrier';
import { ENV } from './env';
import { supabase } from './supabase';

export type MailAddr = { email: string; name?: string };
export type MailAccount = {
  id: string;
  address: string;
  display_name?: string | null;
  signature_html?: string | null;
  last_sync_at?: string | null;
  sync_problem?: boolean;
  assigned_name?: string | null;
};
export type MailCounts = { inbox?: number; drafts?: number; spam?: number };
export type MailBoot = {
  enabled: boolean;
  reason?: string;
  account?: MailAccount;
  staff_view?: boolean;
  can_delete?: boolean;
  counts?: MailCounts;
};
export type MailRow = {
  id: string;
  ids?: string[];
  thread: string;
  folder: string;
  subject?: string | null;
  snippet?: string | null;
  date: string;
  unread?: boolean;
  starred?: boolean;
  has_attach?: boolean;
  total?: number;
  names?: string[];
  from_name?: string | null;
  from_email?: string | null;
  to?: MailAddr[];
};
export type MailAtt = { idx: number; name: string; type?: string; size?: number; inline?: boolean };
export type MailMsg = {
  id: string;
  folder: string;
  subject?: string | null;
  snippet?: string | null;
  date: string;
  seen?: boolean;
  from_name?: string | null;
  from_email?: string | null;
  to?: MailAddr[];
  cc?: MailAddr[];
  bcc?: MailAddr[];
  html?: string | null;
  text?: string | null;
  attachments?: MailAtt[];
  draft_meta?: { mode?: string; reply_to?: string | null } | null;
};
export type MailList = { rows?: MailRow[]; counts?: MailCounts; last_sync_at?: string | null; error?: string };
export type MailPoll = { counts?: MailCounts; last_sync_at?: string | null; sync_problem?: boolean; latest?: string | null; error?: string };
export type MailDraft = {
  id: string | null;
  account: string;
  to: MailAddr[];
  cc: MailAddr[];
  bcc: MailAddr[];
  subject: string;
  html: string;
  text: string;
  reply_to: string | null;
  mode: string;
};

export const dmailBootstrap = (account?: string | null) => rpc<MailBoot>('dmail_bootstrap', { p_account: account ?? null });
export const dmailList = (p: { account: string; folder: string; q?: string; before?: string | null; limit?: number }) => rpc<MailList>('dmail_list', { p: p ?? {} });
export const dmailThread = (account: string, thread: string, folder?: string | null) =>
  rpc<{ messages?: MailMsg[]; error?: string }>('dmail_thread', { p_account: account, p_thread: thread, p_folder: folder ?? null });
export const dmailDraftSave = (p: MailDraft) => rpc<{ id?: string; error?: string }>('dmail_draft_save', { p: p ?? {} });
export const dmailDraftDiscard = (id: string) => rpc('dmail_draft_discard', { p_id: id });
export const dmailPoll = (account: string) => rpc<MailPoll>('dmail_poll', { p_account: account });
export const dmailContacts = (account: string, q: string) => rpc<{ rows?: MailAddr[] }>('dmail_contacts', { p_account: account, p_q: q ?? '' });

/** _fnError (api.js :1717): the function's own { error } when it sent one, else the fallback */
async function fnError(error: any, fallback: string) {
  let msg = (error && error.message) || fallback;
  try {
    const j = error && error.context && typeof error.context.json === 'function' ? await error.context.json() : null;
    if (j && j.error) msg = j.error;
  } catch {}
  return new Error(msg);
}

/** action: sync | verify | send | mark | move | delete (the edge function `dmail`) */
export async function dmailAct<T = any>(body: Record<string, unknown>): Promise<T> {
  if (body && body.action === 'send') {
    const blocked = stagingBlockMail(body.to, body.cc, body.bcc); // staging: test addresses only
    if (blocked) throw new Error(blocked);
  }
  const { data, error } = await supabase.functions.invoke('dmail', { body });
  if (error) throw await fnError(error, 'The mail service is unreachable');
  if (data && typeof data === 'object' && (data as any).error) throw new Error((data as any).error);
  return data as T;
}

/** dmailAct({action:'attachment', account, id, idx}) — fetched raw (the web's blob path), saved, then shared / opened */
export async function dmailAttachment(account: string, id: string, att: MailAtt) {
  const { data: s } = await supabase.auth.getSession();
  const r = await fetch(ENV.supabaseUrl + '/functions/v1/dmail', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: ENV.supabaseKey, Authorization: 'Bearer ' + ((s.session && s.session.access_token) || '') },
    body: JSON.stringify({ action: 'attachment', account, id, idx: att.idx }),
  });
  if (!r.ok) {
    let m = 'Could not download that file';
    try {
      m = (await r.json()).error || m;
    } catch {}
    throw new Error(m);
  }
  const buf = await r.arrayBuffer();
  const type = att.type || 'application/octet-stream';
  const name =
    String(att.name || 'attachment')
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
      .slice(0, 120) || 'attachment';
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([buf], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    return;
  }
  const f = new File(Paths.cache, name);
  f.create({ overwrite: true });
  f.write(new Uint8Array(buf));
  if (!(await Sharing.isAvailableAsync())) throw new Error('Could not download that file');
  await Sharing.shareAsync(f.uri, { mimeType: type, dialogTitle: name });
}

// ---------------------------------------------------------------- composer files (the web's <input type=file multiple> + FileReader)
export type MailFile = { uri: string; name: string; size: number; type: string; /** browser preview only: the picked File */ file?: Blob };
/** Attach files: any type, several at once */
export async function pickMailFiles(): Promise<MailFile[]> {
  const r = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: true });
  if (r.canceled || !r.assets) return [];
  return r.assets.map((a) => {
    let size = a.size || 0;
    if (!size && Platform.OS !== 'web')
      try {
        size = new File(a.uri).size ?? 0;
      } catch {}
    return { uri: a.uri, name: a.name, size, type: a.mimeType || '', file: (a as any).file };
  });
}
/** toB64 (dmail.js :471) */
export async function mailFileB64(f: MailFile): Promise<string> {
  try {
    if (Platform.OS === 'web' && f.file) {
      const u8 = new Uint8Array(await f.file.arrayBuffer());
      let s = '';
      for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
      return btoa(s);
    }
    return await new File(f.uri).base64();
  } catch {
    throw new Error('Could not read ' + f.name);
  }
}
