// Abandoned-form telemetry — the web's fpPing / fpDone / fpWatch (app/carrier/app.js :60, bl_rem_0330).
// The reminder emails need to tell "never started" from "started and walked away": the unfinished form is only kept on
// this phone, so the fact that one was STARTED is pinged to the server too. Fire-and-forget and rate limited, like the
// web: it must never slow down, block or break a form. Same forms and keys as the web: 'availability', 'driver', 'truck'.
import { useEffect, useRef } from 'react';

import { rpc } from './carrier';

const seen: Record<string, number> = Object.create(null);

/** cc_form_progress_ping — at most once every 30 s per form. */
export function fpPing(form: string, fields: number): void {
  const now = Date.now();
  if (seen[form] && now - seen[form] < 30000) return;
  seen[form] = now;
  try {
    rpc('cc_form_progress_ping', { p_form: form, p_fields: fields || 0 }).catch(() => {});
  } catch {}
}

/** cc_form_progress_done — the form was saved. */
export function fpDone(form: string): void {
  seen[form] = 0;
  try {
    rpc('cc_form_progress_done', { p_form: form }).catch(() => {});
  } catch {}
}

/** The web's fpFilled: only fields that hold something (a ticked box, a non-blank value) count. */
export function fpFilled(values: Record<string, unknown>): number {
  let n = 0;
  for (const k of Object.keys(values)) {
    const x = values[k];
    if (x === true) n++;
    else if (typeof x === 'number' && !Number.isNaN(x)) n++;
    else if (typeof x === 'string' && x.trim() !== '') n++;
    else if (Array.isArray(x) && x.length) n++;
    else if (x && typeof x === 'object' && !Array.isArray(x) && Object.values(x).some((y) => typeof y === 'string' ? y.trim() !== '' : y != null && y !== false)) n++;
  }
  return n;
}

/**
 * The web's fpWatch: ping on the person's first real edit (not on open, not on a restored draft).
 * `values` = the watched fields; `ready` = the form has finished loading / restoring.
 */
export function useFpWatch(form: string, values: Record<string, unknown>, ready = true): void {
  const snap = JSON.stringify(values);
  const base = useRef<string | null>(null);
  useEffect(() => {
    if (!ready) return;
    if (base.current == null) {
      base.current = snap;
      return;
    }
    if (snap === base.current) return;
    fpPing(form, fpFilled(JSON.parse(snap)));
  }, [form, snap, ready]);
}
