// LoadBoot — Call Support Portal: the live wire (bl_sp_0665).
// Postgres sends a "poke" on the realtime topic `sp:live` whenever a support call, an agent's status or the line's
// settings change. The poke carries no data: it only means "re-read now", and the portal re-reads through
// sp_bootstrap, which checks who is asking. So a call reaches the screen at once instead of on the next poll.
// Failure model (same as app/shared/partners-live.js): if realtime cannot be reached, isLive() stays false and the
// portal keeps its fast poll. Nothing depends on the socket being up.
import { getClient } from '../shared/supabaseClient.js';

const TOPIC = 'sp:live';

export function liveJoin(onPoke, onStatus) {
  const state = { ch: null, pending: null, live: false, closed: false };
  const poke = typeof onPoke === 'function' ? onPoke : () => {};
  const status = typeof onStatus === 'function' ? onStatus : () => {};
  let t = null;
  const soon = () => { if (t) return; t = setTimeout(() => { t = null; try { poke(); } catch (_) {} }, 120); };   // many rows change in one transaction
  (async () => {
    let sb;
    try {
      sb = await getClient();
      const { data } = await sb.auth.getSession();
      if (!(data && data.session) || state.closed) return;
    } catch (_) { return; }
    try {
      const ch = sb.channel(TOPIC);
      state.pending = ch;
      ch.on('broadcast', { event: 'poke' }, soon);
      ch.subscribe((s) => {
        if (state.closed) return;
        const was = state.live;
        if (s === 'SUBSCRIBED') { state.ch = ch; state.live = true; soon(); }      // re-read once: something may have changed while we were away
        else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') state.live = false;
        if (was !== state.live) { try { status(state.live); } catch (_) {} }
      });
    } catch (_) { /* dormant: the poll carries on */ }
  })();
  return {
    isLive: () => !!state.live,
    leave: () => {
      state.closed = true; state.live = false; clearTimeout(t); t = null;
      const ch = state.ch || state.pending;
      if (ch) { try { getClient().then((sb) => sb.removeChannel(ch)).catch(() => {}); } catch (_) {} }
      state.ch = null; state.pending = null;
    },
  };
}
