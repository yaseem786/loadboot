// Photos, PDF files and voice notes in the shared dispatcher thread (bl_thread_0646) - the native side of the helpers
// at the top of app/shared/thread-chat.js. Private bucket `thread-media`, path <assignment>/<my uid>/<file>: the
// server checks every path again when the message is sent, and only the people of the thread can read a file.
import * as ImagePicker from 'expo-image-picker';

import { bytesOf, type Picked } from '@/lib/documents';
import { supabase } from '@/lib/supabase';

export type Att = { path?: string; kind: 'image' | 'audio' | 'file'; mime?: string; size?: number; name?: string; dur?: number | null; /** the note's real wave: 32 hex characters (bl_ui_0649) */ wave?: string | null; /** a file still on this phone (not sent yet) */ _uri?: string };
export const ATT_MAX = 4;
const FILE_MAX = 12 * 1024 * 1024;
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif', 'application/pdf': 'pdf',
  // voice notes (expo-audio records AAC in .m4a on Android and iOS; the browser preview records webm/ogg) - same list as the bucket
  'audio/mp4': 'm4a', 'audio/m4a': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/webm': 'webm', 'audio/ogg': 'ogg' };
/** the longest voice note, as the web (VOICE_MAX_S in app/shared/thread-chat.js) */
export const VOICE_MAX_S = 180;

/** photos from the phone's library - up to `room` at once, already made smaller by the picker */
export async function pickThreadPhotos(room: number): Promise<Picked[]> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6, allowsMultipleSelection: room > 1, selectionLimit: Math.max(1, room) });
  if (r.canceled || !r.assets) return [];
  return r.assets.slice(0, room).map((a) => ({ uri: a.uri, name: a.fileName || 'photo-' + Date.now() + '.jpg', size: a.fileSize || 0, type: a.mimeType || 'image/jpeg', file: (a as any).file }));
}

export async function uploadThreadFile(assignment: string, f: Picked): Promise<string> {
  const type = String(f.type || '').split(';')[0];
  if (!EXT[type]) throw new Error('Only photos, PDF files and voice notes can be sent here.');
  if (f.size > FILE_MAX) throw new Error('That file is larger than 12 MB.');
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user) throw new Error('Please sign in again.');
  const path = assignment + '/' + user.id + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 10) + '.' + EXT[type];
  const { error } = await supabase.storage.from('thread-media').upload(path, await bytesOf(f), { contentType: type, upsert: false });
  if (error) throw new Error(error.message || 'Upload failed.');
  return path;
}

const cache = new Map<string, { url: string; at: number }>();
export async function threadMediaUrl(path: string): Promise<string> {
  const c = cache.get(path);
  if (c && Date.now() - c.at < 50 * 60e3) return c.url;
  const { data, error } = await supabase.storage.from('thread-media').createSignedUrl(path, 3600);
  if (error || !data) throw new Error('Could not open the file.');
  cache.set(path, { url: data.signedUrl, at: Date.now() });
  return data.signedUrl;
}
export const mmss = (s?: number | null) => {
  const n = Math.max(0, Math.round(s || 0));
  return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
};
