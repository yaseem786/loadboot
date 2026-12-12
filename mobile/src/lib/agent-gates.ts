// The two locks the web puts over the Agent Portal after it draws (app.js :10141): the portal hold
// (app/agent/portal-hold.js) and the WhatsApp phone gate (app/shared/ui/dispatcherPhoneVerify.js), plus the
// server calls the phone verify box makes (app/shared/api.js :536-544). Same RPCs, same fallbacks.
import { rpc } from './carrier';
import { supabase } from './supabase';

export type HoldProfile = { portal_hold_at?: string | null; portal_hold_reason?: string | null; status?: string | null; full_name?: string | null };
export type Wa = { url: string; display: string };
export type PhoneStatus = {
  enabled?: boolean;
  verified?: boolean;
  verified_phone?: string | null;
  enforce?: boolean;
  call_enabled?: boolean;
  existing?: boolean;
  must_verify?: boolean;
  deadline?: string | null;
  phone_on_file?: string | null;
  needs_plus?: boolean;
};
export type PhoneSend = { ok?: boolean; why?: string | null; next_send_at?: string | null; already?: boolean; to?: string | null };

const WA_FALLBACK: Wa = { url: 'https://wa.me/18153651168', display: '+1 (815) 365-1168' };

/** checkPortalHold() :14-24 — the profile when the portal is on hold, else null (an RPC error also means no hold). */
export async function portalHold(): Promise<{ p: HoldProfile; wa: Wa } | null> {
  let d: { profile?: HoldProfile } | null = null;
  try {
    d = await rpc('dispatcher_my_status', {});
  } catch {
    return null;
  }
  const p = d && d.profile;
  if (!p || !p.portal_hold_at) return null;
  let wa = WA_FALLBACK;
  try {
    const c = await rpc<{ one?: { url?: string; display?: string } }>('lb_contact_channel', {});
    const one = c && c.one;
    if (one && one.url) wa = { url: one.url, display: one.display || WA_FALLBACK.display };
  } catch {}
  return { p, wa };
}

export const phoneStatus = (phone: string | null) => rpc<PhoneStatus>('dispatcher_phone_status', { p_phone: phone || null });
export const phoneCode = (code: string) => rpc<PhoneSend>('dispatcher_phone_code', { p_code: String(code || '') });
export const phoneCall = (phone: string | null) => rpc<PhoneSend>('dispatcher_phone_call', { p_phone: phone || null });
export async function phoneSend(phone: string | null): Promise<PhoneSend> {
  const { data, error } = await supabase.functions.invoke('dispatcher-phone-otp', { body: { phone: phone || null } });
  if (error) return { ok: false, why: 'Could not send the code right now. Please try again in a minute.' };
  return (data as PhoneSend) || { ok: false, why: 'Could not send the code right now. Please try again in a minute.' };
}

/** sessionStorage['lb.phoneGate.later'] on the web: "Later" hides the banner until the app is opened again. */
let later = false;
export const phoneGateLater = () => later;
export const setPhoneGateLater = () => {
  later = true;
};
