// qbo-sync — authenticated "Sync now": pushes the caller-org's unsynced freight (as QBO Invoices,
// auto-creating the Customer + 'Freight Services' Item) and expenses (as Purchases against an
// Expense account), then pulls Balance on pushed invoices to mark PAID-in-QBO. Sandbox/production aware.
// bl_int_0644: when Intuit refuses the refresh token (unused ~100 days, or revoked inside QuickBooks) the connection
// is marked expired, so the card offers "Reconnect" instead of a Sync button that can only fail.
import { createClient } from 'jsr:@supabase/supabase-js@2';
const SB_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };

async function qbo(base: string, realm: string, tok: string, path: string, init?: RequestInit) {
  const r = await fetch(base + '/v3/company/' + realm + path + (path.includes('?') ? '&' : '?') + 'minorversion=73', {
    ...init, headers: { Authorization: 'Bearer ' + tok, Accept: 'application/json', 'Content-Type': 'application/json', ...(init?.headers || {}) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('qbo ' + r.status + ': ' + JSON.stringify(j?.Fault?.Error?.[0] || j).slice(0, 200));
  return j;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const auth = req.headers.get('Authorization') || '';
    const userSb = createClient(SB_URL, ANON, { global: { headers: { Authorization: auth } } });
    const svc = createClient(SB_URL, SERVICE);
    const { data: org, error: oe } = await userSb.rpc('qbo_my_org');
    if (oe || !org) throw new Error('carrier account required');
    const { data: cfg } = await svc.rpc('qbo_cfg');
    const { data: pl, error: pe } = await svc.rpc('qbo_sync_payload', { p_org: org });
    if (pe) throw new Error(pe.message);
    if (!pl?.connected) throw new Error('QuickBooks is not connected');
    const base = cfg.environment === 'production' ? 'https://quickbooks.api.intuit.com' : 'https://sandbox-quickbooks.api.intuit.com';
    let tok = pl.conn.access_token;
    // refresh if expiring within 3 min
    if (!pl.conn.access_expires_at || new Date(pl.conn.access_expires_at).getTime() - Date.now() < 180000) {
      const basic = btoa(cfg.client_id + ':' + cfg.client_secret);
      const rr = await fetch('https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer', {
        method: 'POST', headers: { Authorization: 'Basic ' + basic, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: pl.conn.refresh_token }) });
      const rj = await rr.json().catch(() => ({}));
      if (!rr.ok) {
        // 400 invalid_grant = the refresh token is dead for good; anything else (Intuit down) may work next time
        if (rr.status === 400) await svc.rpc('qbo_mark_expired', { p_org: org });
        throw new Error(rr.status === 400 ? 'QuickBooks needs to be connected again — tap Reconnect.' : 'QuickBooks did not answer — try again in a minute.');
      }
      tok = rj.access_token;
      await svc.rpc('qbo_save_conn', { p_org: org, p_realm: pl.conn.realm, p_at: rj.access_token, p_rt: rj.refresh_token || pl.conn.refresh_token,
        p_at_exp: new Date(Date.now() + (rj.expires_in || 3600) * 1000).toISOString(), p_rt_exp: new Date(Date.now() + (rj.x_refresh_token_expires_in || 8726400) * 1000).toISOString(), p_company: null, p_by: null });
    }
    const realm = pl.conn.realm;
    // ensure Item 'Freight Services' (Service, income account = first Income account)
    let itemId: string | null = null;
    const iq = await qbo(base, realm, tok, "/query?query=" + encodeURIComponent("select Id from Item where Name='Freight Services'"));
    itemId = iq?.QueryResponse?.Item?.[0]?.Id || null;
    if (!itemId) {
      const acc = await qbo(base, realm, tok, '/query?query=' + encodeURIComponent("select Id, Name from Account where AccountType='Income' maxresults 1"));
      const incId = acc?.QueryResponse?.Account?.[0]?.Id;
      if (!incId) throw new Error('no Income account in QuickBooks');
      const it = await qbo(base, realm, tok, '/item', { method: 'POST', body: JSON.stringify({ Name: 'Freight Services', Type: 'Service', IncomeAccountRef: { value: incId } }) });
      itemId = it?.Item?.Id;
    }
    // expense account for Purchases
    const ea = await qbo(base, realm, tok, '/query?query=' + encodeURIComponent("select Id, Name from Account where AccountType='Expense' maxresults 1"));
    const expAccId = ea?.QueryResponse?.Account?.[0]?.Id || null;
    // bank account for Purchase payment (required PaymentType/AccountRef)
    const ba = await qbo(base, realm, tok, '/query?query=' + encodeURIComponent("select Id, Name from Account where AccountType='Bank' maxresults 1"));
    const bankId = ba?.QueryResponse?.Account?.[0]?.Id || null;
    const custCache: Record<string, string> = {};
    async function customer(name: string): Promise<string> {
      if (custCache[name]) return custCache[name];
      const q = await qbo(base, realm, tok, '/query?query=' + encodeURIComponent("select Id from Customer where DisplayName='" + name.replace(/'/g, "\\'") + "'"));
      let id = q?.QueryResponse?.Customer?.[0]?.Id;
      if (!id) { const c = await qbo(base, realm, tok, '/customer', { method: 'POST', body: JSON.stringify({ DisplayName: name }) }); id = c?.Customer?.Id; }
      custCache[name] = id; return id;
    }
    let inv = 0, exp = 0, paid = 0, errs = 0;
    for (const f of pl.freight || []) {
      try {
        const cid = await customer(f.customer || 'Broker');
        const r = await qbo(base, realm, tok, '/invoice', { method: 'POST', body: JSON.stringify({
          CustomerRef: { value: cid }, TxnDate: f.date,
          Line: [{ Amount: Number(f.amount), DetailType: 'SalesItemLineDetail', Description: f.memo || 'Freight', SalesItemLineDetail: { ItemRef: { value: itemId }, Qty: 1, UnitPrice: Number(f.amount) } }] }) });
        await svc.rpc('qbo_mark', { p_org: org, p_kind: 'freight', p_ref: f.ref, p_qbo_id: String(r?.Invoice?.Id), p_type: 'Invoice', p_paid: null });
        inv++;
      } catch (_e) { errs++; }
    }
    if (expAccId && bankId) {
      for (const e of pl.expenses || []) {
        try {
          const r = await qbo(base, realm, tok, '/purchase', { method: 'POST', body: JSON.stringify({
            PaymentType: 'Cash', AccountRef: { value: bankId }, TxnDate: e.date,
            Line: [{ Amount: Number(e.amount), DetailType: 'AccountBasedExpenseLineDetail', Description: ((e.category || 'expense') + ' ' + (e.memo || '')).trim(), AccountBasedExpenseLineDetail: { AccountRef: { value: expAccId } } }] }) });
          await svc.rpc('qbo_mark', { p_org: org, p_kind: 'expense', p_ref: e.ref, p_qbo_id: String(r?.Purchase?.Id), p_type: 'Purchase', p_paid: null });
          exp++;
        } catch (_e) { errs++; }
      }
    }
    for (const p of pl.pushed || []) {
      try {
        const r = await qbo(base, realm, tok, '/invoice/' + p.qbo_id);
        if (r?.Invoice && Number(r.Invoice.Balance) === 0) { await svc.rpc('qbo_mark', { p_org: org, p_kind: 'freight', p_ref: p.ref, p_qbo_id: String(p.qbo_id), p_type: 'Invoice', p_paid: true }); paid++; }
      } catch (_e) {}
    }
    const note = 'invoices +' + inv + ' · expenses +' + exp + ' · marked paid ' + paid + (errs ? ' · errors ' + errs : '');
    await svc.rpc('qbo_note', { p_org: org, p_note: note, p_at: null, p_at_exp: null });
    return new Response(JSON.stringify({ ok: true, invoices: inv, expenses: exp, paid, errors: errs, note }), { headers: { ...cors, 'content-type': 'application/json' } });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: String((e as Error).message || e) }), { status: 400, headers: { ...cors, 'content-type': 'application/json' } });
  }
});
