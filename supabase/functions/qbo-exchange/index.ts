// qbo-exchange — called (authenticated) after Intuit redirects back with ?code&realmId&state: by /app/qbo.html on
// the web, and by the native app's /qbo screen (the page hands the code to loadboot://qbo when the link was started
// in the app). Exchanges the code for tokens and stores the connection for the CALLER'S carrier org (server-resolved).
// bl_int_0644: `state` is a one-time value made by qbo_auth_url for that carrier; a code that arrives without it, with
// someone else's, or after 15 minutes is refused, so nobody can attach THEIR QuickBooks company to another carrier.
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
    const { code, realmId, redirect, state } = await req.json();
    if (!code || !realmId) throw new Error('missing code/realmId');
    const { data: org, error: oe } = await userSb.rpc('qbo_my_org');
    if (oe || !org) throw new Error('carrier account required');
    const { data: fresh, error: te } = await svc.rpc('qbo_state_take', { p_state: String(state || ''), p_org: org });
    if (te || fresh !== true) throw new Error('This QuickBooks link is old or was started from another account. Open Accounting and connect again.');
    const { data: cfg, error: ce } = await svc.rpc('qbo_cfg');
    if (ce || !cfg) throw new Error('config missing');
    const basic = btoa(cfg.client_id + ':' + cfg.client_secret);
    const body = new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirect || 'https://loadboot.com/app/qbo.html' });
    const tr = await fetch('https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer', {
      method: 'POST', headers: { Authorization: 'Basic ' + basic, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body });
    const tj = await tr.json();
    if (!tr.ok) throw new Error('intuit: ' + (tj.error_description || tj.error || tr.status));
    let company: string | null = null;
    try {
      const base = cfg.environment === 'production' ? 'https://quickbooks.api.intuit.com' : 'https://sandbox-quickbooks.api.intuit.com';
      const cr = await fetch(base + '/v3/company/' + realmId + '/companyinfo/' + realmId + '?minorversion=73', { headers: { Authorization: 'Bearer ' + tj.access_token, Accept: 'application/json' } });
      if (cr.ok) { const cj = await cr.json(); company = cj?.CompanyInfo?.CompanyName || null; }
    } catch (_e) {}
    const now = Date.now();
    const { error: se } = await svc.rpc('qbo_save_conn', {
      p_org: org, p_realm: String(realmId), p_at: tj.access_token, p_rt: tj.refresh_token,
      p_at_exp: new Date(now + (tj.expires_in || 3600) * 1000).toISOString(),
      p_rt_exp: new Date(now + (tj.x_refresh_token_expires_in || 8726400) * 1000).toISOString(),
      p_company: company, p_by: null });
    if (se) throw new Error(se.message);
    return new Response(JSON.stringify({ ok: true, company }), { headers: { ...cors, 'content-type': 'application/json' } });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: String((e as Error).message || e) }), { status: 400, headers: { ...cors, 'content-type': 'application/json' } });
  }
});
