// The dispatcher side of app/shared/dispatch-live.js: a Supabase Realtime broadcast + presence channel between the
// workspace and the Command Center. Every event is a HINT to refetch, never data; when the socket is down every call
// quietly does nothing and the feed's own reloads carry on. supabase-js already ships Realtime (no new package).
import type { RealtimeChannel } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase';

const CHANNEL = 'dispatch:live';
export const LIVE_TYPES = ['rc_uploaded', 'availability_posted', 'check_call', 'message', 'status_change', 'booking_created', 'approved', 'rejected'] as const;
export type LiveType = (typeof LIVE_TYPES)[number];
type Opts = { role: string; name: string; tab: string | null; onEvent?: (e: Record<string, any>) => void };
export type LiveHandle = {
  isLive: () => boolean;
  send: (type: LiveType, payload?: Record<string, unknown>) => void;
  setTab: (tab: string) => void;
  setName: (name: string) => void;
  leave: () => void;
};

const nowIso = () => new Date().toISOString();

/** dispatchLiveJoin(opts) */
export function liveJoin(o: Opts): LiveHandle {
  const st: { ch: RealtimeChannel | null; pending: RealtimeChannel | null; live: boolean; tab: string | null; name: string; closed: boolean; uid: string | null } = {
    ch: null,
    pending: null,
    live: false,
    tab: o.tab,
    name: o.name || '',
    closed: false,
    uid: null,
  };
  const track = () => {
    if (st.ch && st.live) st.ch.track({ role: o.role, name: st.name, tab: st.tab, at: nowIso() }).catch(() => {});
  };
  (async () => {
    try {
      const { data } = await supabase.auth.getSession();
      st.uid = (data && data.session && data.session.user && data.session.user.id) || null;
      if (!st.uid || st.closed) return; // not signed in → stay dormant
      const ch = supabase.channel(CHANNEL, { config: { presence: { key: st.uid } } });
      st.pending = ch;
      ch.on('broadcast', { event: 'dispatch' }, (msg) => {
        const p = (msg && msg.payload) || {};
        if (p.from === st.uid) return; // our own echo
        if (!(LIVE_TYPES as readonly string[]).includes(p.type)) return;
        try {
          if (o.onEvent) o.onEvent(p);
        } catch {}
      });
      ch.subscribe((status) => {
        if (st.closed) return; // leave() owns the removal (the web's CC4 fix)
        if (status === 'SUBSCRIBED') {
          st.ch = ch;
          st.live = true;
          track();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') st.live = false;
      });
    } catch {
      /* dormant */
    }
  })();
  return {
    isLive: () => st.live,
    send: (type, payload) => {
      if (!st.ch || !st.live || !LIVE_TYPES.includes(type)) return;
      st.ch.send({ type: 'broadcast', event: 'dispatch', payload: { ...(payload || {}), type, from: st.uid, at: nowIso() } }).catch(() => {});
    },
    setTab: (tab) => {
      st.tab = tab;
      track();
    },
    setName: (name) => {
      st.name = name;
    },
    leave: () => {
      if (st.closed) return;
      st.closed = true;
      st.live = false;
      const ch = st.ch || st.pending;
      st.ch = null;
      st.pending = null;
      if (ch) supabase.removeChannel(ch).catch(() => {});
    },
  };
}

// the workspace's one live handle, so a screen deep inside it can announce what it just did (dwLive.send)
let cur: LiveHandle | null = null;
export const setLive = (h: LiveHandle | null) => {
  cur = h;
};
export const liveSend = (type: LiveType, payload?: Record<string, unknown>) => {
  try {
    if (cur) cur.send(type, payload);
  } catch {}
};
export const liveTab = (tab: string) => {
  try {
    if (cur) cur.setTab(tab);
  } catch {}
};
export const liveName = (name: string) => {
  if (cur) cur.setName(name);
};
