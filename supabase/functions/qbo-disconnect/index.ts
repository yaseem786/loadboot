// qbo-disconnect — authenticated "Disconnect QuickBooks" (bl_int_0644). Deletes the caller-org's connection (tokens
// and realm) and revokes the refresh token at Intuit, so LoadBoot can no longer reach that QuickBooks company. The ids
// of records already pushed stay, so connecting the SAME company again does not create every invoice twice; connecting
// a different company clears them (qbo_save_conn).
import { createClient } from 'jsr:@supabase/supabase-js@2';
const SB_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const auth = req.headers.get('Authorization') || '';
    const userSb = createClient(SB_URL, ANON, { global: { headers: { Authorization: auth } } });
    const svc = createClient(SB_URL, SERVICE);
    const { data: org, error: oe } = await userSb.rpc('qbo_my_org');
    if (oe || !org) throw new Error('carrier account required');
    const { data: d, error: de } = await svc.rpc('qbo_drop_conn', { p_org: org });
    if (de) throw new Error(de.message);
    // the connection is already gone on our side; telling Intuit is best-effort (an expired token cannot be revoked)
    let revoked = false;
    if (d?.refresh_token) {
      try {
        const { data: cfg } = await svc.rpc('qbo_cfg');
        const rr = await fetch('https://developer.api.intuit.com/v2/oauth2/tokens/revoke', {
          method: 'POST',
          headers: { Authorization: 'Basic ' + btoa(cfg.client_id + ':' + cfg.client_secret), 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ token: d.refresh_token }) });
        revoked = rr.ok;
      } catch (_e) {}
    }
    return new Response(JSON.stringify({ ok: true, was_connected: !!d?.was_connected, company: d?.company || null, revoked }), { headers: { ...cors, 'content-type': 'application/json' } });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: String((e as Error).message || e) }), { status: 400, headers: { ...cors, 'content-type': 'application/json' } });
  }
});
