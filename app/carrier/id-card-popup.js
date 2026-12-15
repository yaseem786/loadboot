// bl_comp_0666 — "Upload your insurance ID cards" popup (Insurance verification plan, step 2).
// One popup, type preset to `insurance_id_card` — the carrier never picks from the document dropdown. Opened from the
// "Insurance approved — send us your vehicle list" banner, from the bell / email link #documents/id-cards, and from
// Documents. Each file is read by doc-precheck (VINs, policy no., insurer) as soon as it is added, so the carrier sees
// "VIN … read" before sending; "Send for review" uploads every file and files one documents row each. CC → Carrier 360
// → VIN proof then adds the VINs to coverage. Native copy: mobile/src/screens/dash/id-card-sheet.tsx (same words).
import { getClient } from '../shared/supabaseClient.js';
import { uploadDocument } from '../shared/storage.js';

const TYPE = 'insurance_id_card';
const OK_MIME = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

async function rpc(name, args) {
  const sb = await getClient();
  const { data, error } = await sb.rpc(name, args || {});
  if (error) throw error;
  return data;
}

// The same call the Documents page makes (lbAiPrecheck), for this one type. A check that cannot run is recorded as
// 'unchecked' — the reviewer must see that no check ran (bl_doc_0539).
async function readCard(file, legalName, units) {
  const t0 = Date.now();
  const failed = (st) => ({ verdict: 'unchecked', ai_failed: true, ai_status: st, ai_ms: Date.now() - t0, doc_label: 'INSURANCE_ID_CARD', issues: [], fields: {},
    summary: 'The instant check could not run (' + st + '). Our compliance team will read the card by hand.' });
  try {
    if (file.size > 8 * 1024 * 1024) return failed('too_large');
    const mime = file.type || 'application/pdf';
    if (!OK_MIME.includes(mime)) return failed('unsupported_type');
    const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(file); });
    if (!b64) return failed('empty_file');
    const sb = await getClient();
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return failed('no_session');
    const env = window.__LB_ENV || {};
    const ctrl = new AbortController(); const tm = setTimeout(() => ctrl.abort(), 50000);
    let r;
    try {
      r = await fetch(env.supabaseUrl + '/functions/v1/doc-precheck', {
        method: 'POST', signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', apikey: env.supabaseAnonKey, Authorization: 'Bearer ' + session.access_token },
        body: JSON.stringify({ doc_type: TYPE, slot: TYPE, mime, data_b64: b64, context: { legal_name: legalName || null, power_units: units == null ? null : units } }),
      });
    } catch (_) { return failed(ctrl.signal.aborted ? 'timeout' : 'network'); } finally { clearTimeout(tm); }
    if (!r.ok) return failed('http_' + r.status);
    const j = await r.json().catch(() => null);
    if (j && j.ok && j.ai && j.verdict) return j.verdict;
    return failed((j && j.verdict && j.verdict.ai_status) || 'ai_down');
  } catch (_) { return failed('client_error'); }
}

const vinTail = (v) => String(v || '').slice(0, 8) + '…' + String(v || '').slice(-4);

/**
 * ctx: { h, openModal, toast, legalName, onDone }
 * openModal / h are app.js's own, so the popup looks and closes like every other carrier modal.
 */
export async function openIdCardPopup(ctx = {}) {
  const { h, openModal } = ctx;
  if (typeof h !== 'function' || typeof openModal !== 'function') return;
  const toast = typeof ctx.toast === 'function' ? ctx.toast : () => {};
  let banner = null;
  try { banner = await rpc('carrier_coi_trucks_banner'); } catch (_) {}
  const units = banner && banner.fmcsa_units != null ? Number(banner.fmcsa_units) : null;
  const covered = banner ? Number(banner.covered || 0) : 0;

  const rows = [];   // { file, verdict, reading }
  const list = h('div', { style: 'display:flex;flex-direction:column;gap:6px;margin-top:10px' });
  const sendBtn = h('button', { class: 'cp-btn', style: 'width:100%;margin-top:12px', disabled: 'disabled' }, 'Send for review');
  const input = h('input', { type: 'file', multiple: 'multiple', accept: '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/*', style: 'display:none' });

  const line = (r) => {
    const v = r.verdict;
    const vins = (v && v.fields && Array.isArray(v.fields.vins)) ? v.fields.vins : [];
    let sub, chip, tone;
    if (r.reading) { sub = 'Reading…'; chip = '…'; tone = 'var(--lbc-x-ink3,#9fb0ca)'; }
    else if (!v || v.ai_failed) { sub = 'Could not read it here. We will read it by hand.'; chip = '!'; tone = 'var(--lbc-x-gold,#fbbf24)'; }
    else if (v.verdict === 'reject') { sub = (v.summary || 'This does not look like an insurance ID card.'); chip = '✕'; tone = 'var(--lbc-x-danger,#f87171)'; }
    else if (!vins.length) { sub = 'No VIN could be read. A clearer photo or the PDF from your insurer works best.'; chip = '!'; tone = 'var(--lbc-x-gold,#fbbf24)'; }
    else {
      const f = v.fields || {};
      sub = vins.map((x) => 'VIN ' + vinTail(x)).join(' · ') + (f.insurer ? ' · ' + f.insurer : '') + ' · ✓ read';
      chip = '✓'; tone = 'var(--lbc-x-ok,#34d399)';
    }
    return h('div', { style: 'display:flex;align-items:center;gap:9px;border:1px solid var(--lbc-x-line,rgba(148,163,184,.25));border-radius:11px;padding:8px 10px' }, [
      h('span', { style: 'font-size:18px' }, /pdf$/i.test(r.file.name) ? '📄' : '📷'),
      h('div', { style: 'flex:1;min-width:0' }, [
        h('b', { style: 'display:block;font-size:.86rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, r.file.name),
        h('span', { class: 'cp-row-s', style: 'font-size:.78rem;line-height:1.45' }, sub)]),
      h('span', { style: 'font-weight:800;color:' + tone }, chip),
      r.reading ? null : h('button', { class: 'cp-btn cp-btn-sm ghost', 'aria-label': 'Remove', onClick: () => { rows.splice(rows.indexOf(r), 1); paint(); } }, '×'),
    ].filter(Boolean));
  };
  function paint() {
    list.innerHTML = '';
    rows.forEach((r) => list.appendChild(line(r)));
    const busy = rows.some((r) => r.reading);
    if (!rows.length || busy) sendBtn.setAttribute('disabled', 'disabled'); else sendBtn.removeAttribute('disabled');
  }
  input.addEventListener('change', () => {
    const files = Array.from(input.files || []); input.value = '';
    files.forEach((file) => {
      if (!OK_MIME.includes(file.type)) { toast('PDF, JPG or PNG only: ' + file.name, 'error'); return; }
      if (file.size > 25 * 1024 * 1024) { toast('File is larger than 25 MB: ' + file.name, 'error'); return; }
      const r = { file, verdict: null, reading: true };
      rows.push(r);
      readCard(file, ctx.legalName, units).then((v) => { r.verdict = v; r.reading = false; paint(); });
    });
    paint();
  });

  const need = units != null
    ? (covered > 0
        ? 'FMCSA lists ' + units + ' power unit' + (units === 1 ? '' : 's') + ' for you; ' + covered + ' ' + (covered === 1 ? 'is' : 'are') + ' already covered. Send a card for each truck you want us to run.'
        : 'We need ' + units + ' truck' + (units === 1 ? '' : 's') + '. FMCSA lists ' + units + ' power unit' + (units === 1 ? '' : 's') + ' for you. Each card must show the VIN, policy number and dates.')
    : 'One card per truck. Each card must show the VIN, policy number and dates.';

  const close = openModal('Upload your insurance ID cards', [
    h('div', { class: 'cp-row-s', style: 'line-height:1.55;margin-bottom:10px' },
      'One card per truck, from your insurance app or agent. A vehicle schedule from your policy works too.'),
    h('div', { style: 'display:flex;align-items:center;gap:8px;border-radius:12px;padding:9px 11px;font-size:.84rem;font-weight:700;background:rgba(8,131,247,.10);border:1px solid rgba(8,131,247,.35);color:var(--lbc-x-link,#3b9dff)' }, [
      h('span', null, '🪪 Insurance ID card / vehicle schedule'), h('span', { style: 'margin-left:auto;font-weight:600;font-size:.74rem;opacity:.8' }, 'type is set')]),
    h('div', { style: 'margin-top:10px;border:1px solid var(--lbc-x-line,rgba(148,163,184,.25));border-radius:12px;padding:10px 12px;font-size:.84rem;line-height:1.55' }, need),
    list,
    h('button', { class: 'cp-btn ghost', style: 'display:block;width:100%;margin-top:10px;border:2px dashed var(--lbc-x-line,rgba(148,163,184,.4));padding:14px', onClick: () => input.click() },
      [h('b', { style: 'display:block' }, '+ Add a card'), h('span', { class: 'cp-row-s', style: 'font-size:.78rem' }, 'PDF or a clear photo')]),
    input,
    sendBtn,
    h('div', { class: 'cp-row-s', style: 'text-align:center;margin-top:8px;font-size:.78rem;line-height:1.45' },
      'Reviewed within one business day. A truck can be posted once its VIN is on file.'),
  ]);

  sendBtn.addEventListener('click', async () => {
    if (!rows.length || rows.some((r) => r.reading)) return;
    sendBtn.setAttribute('disabled', 'disabled'); sendBtn.textContent = 'Sending…';
    const sb = await getClient();
    let sent = 0; const errs = [];
    for (const r of rows.slice()) {
      try {
        const up = await uploadDocument(r.file, TYPE);
        const v = r.verdict && typeof r.verdict === 'object' ? Object.assign({}, r.verdict, { overridden: r.verdict.verdict === 'reject' }) : null;
        const { error } = await sb.from('documents').insert(Object.assign({ type: TYPE, file_name: up.fileName, file_path: up.path }, v ? { ai_verdict: v } : {}));
        if (error) {
          if (/^Duplicate file/i.test(error.message || '')) { try { await sb.storage.from('documents').remove([up.path]); } catch (_) {} }
          throw error;
        }
        sent++; rows.splice(rows.indexOf(r), 1);
      } catch (e) { errs.push(r.file.name + ': ' + ((e && e.message) || 'failed')); }
    }
    paint(); sendBtn.textContent = 'Send for review';
    if (sent) toast(sent + ' card' + (sent === 1 ? '' : 's') + ' sent. We will add the VINs within one business day.', 'success');
    if (errs.length) { toast(errs.join(' · '), 'error'); return; }
    try { close(); } catch (_) {}
    if (typeof ctx.onDone === 'function') { try { ctx.onDone(sent); } catch (_) {} }
  });
}
