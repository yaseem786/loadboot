import { getClient } from '/app/shared/supabaseClient.js';
const q = new URLSearchParams(location.search);
const t = document.getElementById('t'), m = document.getElementById('m'), sp = document.getElementById('sp');
(async () => {
  try {
    const code = q.get('code'), realmId = q.get('realmId'), state = q.get('state') || '';
    // bl_int_0644 — a link started in the phone app ("n." state) is finished THERE: this browser is not signed in,
    // the app is. Hand everything back to loadboot://qbo; the button is for browsers that will not jump by themselves.
    if (state.indexOf('n.') === 0) {
      const back = 'loadboot://qbo?' + new URLSearchParams({ code: code || '', realmId: realmId || '', state, error: q.get('error') || '' }).toString();
      t.textContent = 'Back to the LoadBoot app'; sp.style.display = 'none';
      m.textContent = 'QuickBooks said yes. One tap finishes it in the app. ';
      const a = document.createElement('a'); a.href = back; a.textContent = 'Open LoadBoot';
      a.style.cssText = 'display:inline-block;margin-top:16px;padding:13px 26px;border-radius:12px;background:#0883F7;color:#fff;font-weight:800;text-decoration:none';
      m.appendChild(document.createElement('br')); m.appendChild(a);
      location.href = back;
      return;
    }
    if (!code || !realmId) throw new Error(q.get('error') || 'Intuit did not return a code — try connecting again.');
    const sb = await getClient();
    const { data: { session } } = await sb.auth.getSession();
    if (!session) { t.textContent = 'Sign in required'; m.innerHTML = 'Open your <a href="/app/carrier/">carrier portal</a>, sign in, then connect QuickBooks again.'; sp.style.display='none'; return; }
    const env = window.__LB_ENV;
    const r = await fetch(env.supabaseUrl + '/functions/v1/qbo-exchange', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': env.supabaseAnonKey, 'Authorization': 'Bearer ' + session.access_token },
      body: JSON.stringify({ code, realmId, state, redirect: location.origin + '/app/qbo.html' })
    });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || 'Connection failed.');
    t.textContent = '✓ QuickBooks connected';
    m.textContent = (j.company ? j.company + ' — ' : '') + 'taking you back to Finance…';
    sp.style.display = 'none';
    setTimeout(() => { location.href = '/app/carrier/#finance'; }, 1400);
  } catch (e) {
    t.textContent = 'Could not connect';
    m.textContent = (e && e.message) || 'Something went wrong — try again from Finance.';
    sp.style.display = 'none';
  }
})();
