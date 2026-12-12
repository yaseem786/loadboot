// Translate a message in the dispatcher thread (bl_ui_0650) — the native twin of the same block in
// app/shared/thread-chat.js: one reading language per user (server: user_msg_lang), asked once; the edge function
// thread-translate does the work and keeps each translation per (message, language).
import { rpc } from '@/lib/carrier';
import { supabase } from '@/lib/supabase';

/** [code, the language's own name, its English name] */
export const MSG_LANGS: [string, string, string][] = [['en', 'English', ''], ['pa', 'ਪੰਜਾਬੀ', 'Punjabi'], ['ur-Latn', 'Roman Urdu', 'Urdu in English letters'], ['ur', 'اردو', 'Urdu'], ['hi', 'हिन्दी', 'Hindi'], ['es', 'Español', 'Spanish'], ['ru', 'Русский', 'Russian'], ['uk', 'Українська', 'Ukrainian'], ['uz', 'Oʻzbekcha', 'Uzbek']];
export const msgLangName = (code: string) => MSG_LANGS.find((x) => x[0] === code)?.[1] ?? code;

let ask: Promise<{ ok: boolean; lang: string | null }> | null = null;
/** ok = the server has the feature (a server without it shows no "Translate"); lang = my pick, null = not picked yet */
export function msgLangReady() {
  if (!ask)
    ask = rpc<string | null>('msg_lang_get', {}).then(
      (v) => ({ ok: true, lang: v || null }),
      () => {
        ask = null;
        return { ok: false, lang: null };
      },
    );
  return ask;
}
export async function msgLangSet(lang: string) {
  const r = await rpc<{ error?: string }>('msg_lang_set', { p_lang: lang });
  if (r && r.error) throw new Error(r.error);
  ask = Promise.resolve({ ok: true, lang });
}
export type TrAnswer = { ok: true; text: string; src?: string; same?: boolean } | { ok: false; error: string };
export async function threadTranslate(messageId: string, lang: string): Promise<TrAnswer> {
  try {
    const { data, error } = await supabase.functions.invoke('thread-translate', { body: { message_id: messageId, lang } });
    if (error || !data) return { ok: false, error: 'Could not translate right now. Try again.' };
    return data as TrAnswer;
  } catch {
    return { ok: false, error: 'Could not translate right now. Try again.' };
  }
}
