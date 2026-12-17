// bl_comp_0665 — CC Carrier 360: the ONE place a certificate of insurance is approved.
// Plan: "Insurance verification plan" artifact, section 2. One drawer: AI ticks + FMCSA filing (1),
// coverage + VINs + where the PDF came from + the agent-copy request (2), decision (3).
// One button writes status, expiry, coverage, VINs and the request in one transaction (cc_coi_review_save).
import { el, mount } from '../../shared/ui/dom.js';
import { openDrawer, askConfirm, fmtDate } from '../../shared/ui/components.js';
import { humanizeError, toast } from '../../shared/errors.js';
import { documentFile } from '../../shared/api.js';
import { signedDocumentUrl } from '../../shared/storage.js';
import { coiReviewContext, coiReviewSave } from '../../shared/agent-copy.js';
import { decodeVin, suggestKind, vinLine } from '../../shared/vin-kind.js';

// bl_comp_0668: 'carrier_and_agent' = the carrier uploaded it AND the agent e-mailed it - counts as from the agent.
const FROM_AGENT = new Set(['agent', 'carrier_and_agent']);

const VIN_RE = /(?:^|[^A-Z0-9])([A-HJ-NPR-Z0-9]{17})(?=[^A-Z0-9]|$)/g;
// A VIN never holds I, O or Q, so the word "VIN" can never be part of one (strip it: "VIN1FV…" pastes).
// Fallback when nothing is found: a VIN broken by spaces ("1FVA CWDT 2HHJ 04588"), or a 17-character
// code typed with O/I/Q for 0/1/0 (OCR and hand-typing). `fixed` lists what was corrected so CC sees it.
export function pullVins(text, info) {
  const scan = (t) => { const out = []; let m; VIN_RE.lastIndex = 0;
    while ((m = VIN_RE.exec(t))) if (!out.includes(m[1])) out.push(m[1]); return out; };
  const base = String(text || '').toUpperCase().replace(/VIN/g, ' ').replace(/[-.]/g, '');
  let out = scan(base);
  for (const v of scan(base.split(/[\n,;]/).map((l) => l.replace(/[ \t]+/g, '')).join('\n'))) if (!out.includes(v)) out.push(v);
  if (out.length) return out;
  const fixed = [];
  for (const tok of base.split(/[^A-Z0-9]+/)) {
    if (tok.length !== 17 || !/[IOQ]/.test(tok)) continue;
    const v = tok.replace(/[OQ]/g, '0').replace(/I/g, '1');
    if (!out.includes(v)) { out.push(v); fixed.push(tok + ' → ' + v); }
  }
  if (info) info.fixed = fixed;
  return out;
}

const C = {
  ok: '#0b7a4b', bad: '#b42318', warn: '#a85b00', muted: '#64748b', ink: '#0f1e36', line: '#e3e9f1', blue: '#0883F7',
};
const chip = (tone, text) => {
  const T = { green: ['#e3f8ee', '#0b7a4b'], red: ['#fde8e8', '#b42318'], amber: ['#fff3e2', '#a85b00'], blue: ['#e8f2ff', '#0a64c8'], gray: ['#eef2f7', '#475569'] }[tone] || ['#eef2f7', '#475569'];
  return el('span', { style: `display:inline-flex;align-items:center;border-radius:99px;padding:3px 10px;font-size:.72rem;font-weight:800;white-space:nowrap;background:${T[0]};color:${T[1]}` }, text);
};
const stepHead = (n, title, hint) => el('div', { style: 'display:flex;align-items:center;gap:10px;margin:0 0 10px' }, [
  el('span', { style: `width:24px;height:24px;border-radius:50%;background:${C.blue};color:#fff;font-size:.75rem;font-weight:800;display:flex;align-items:center;justify-content:center;flex:none` }, String(n)),
  el('b', { style: 'font-size:.95rem' }, title),
  hint ? el('small', { style: `margin-left:auto;color:${C.muted};font-size:.75rem` }, hint) : null,
]);
const step = (kids) => el('div', { style: `padding:16px 0;border-bottom:1px dashed ${C.line}` }, kids);
const usd = (n) => (n == null ? '—' : '$' + Number(n).toLocaleString('en-US'));

function checkLine(state, label, tag) {
  const [i, col] = state === true ? ['✓', C.ok] : state === false ? ['✕', C.bad] : ['?', C.warn];
  return el('div', { style: 'display:flex;gap:8px;align-items:flex-start;line-height:1.4;font-size:.84rem' }, [
    el('b', { style: `color:${col};width:14px;flex:none` }, i),
    el('span', null, [label, tag ? el('span', { style: 'font-size:.68rem;color:#7c8aa3;font-weight:700;margin-left:5px' }, tag) : null]),
  ]);
}

function option(on, title, sub, extra, onClick, disabled) {
  return el('button', {
    type: 'button', disabled: disabled ? 'disabled' : null, onClick,
    style: `flex:1;text-align:left;border:1.5px solid ${on ? C.blue : '#d5deea'};border-radius:12px;padding:10px 12px;font:inherit;font-size:.8rem;color:#334155;line-height:1.4;cursor:${disabled ? 'not-allowed' : 'pointer'};opacity:${disabled ? '.55' : '1'};background:${on ? '#f2f8ff' : '#fff'};${on ? 'box-shadow:0 0 0 3px rgba(8,131,247,.12)' : ''}`,
  }, [el('b', { style: `display:block;font-size:.86rem;color:${C.ink};margin-bottom:2px` }, title), sub, extra || null]);
}

function filingPanel(fl) {
  const wrap = (kids) => el('div', { style: 'margin-top:12px;border:1px solid #d7e6fb;background:linear-gradient(180deg,#f5faff,#fff);border-radius:14px;padding:12px 14px' }, kids);
  if (!fl || fl.none) {
    return wrap([el('div', { style: 'font-size:.8rem;font-weight:800;color:#0c3d73' }, '🏛 FMCSA insurance filing'),
      el('div', { class: 'cc-sub', style: 'margin-top:4px' }, 'Not read yet for this carrier (the daily FMCSA check fills it in).')]);
  }
  const ST = { ok: ['green', 'On file'], below_required: ['amber', 'Below the FMCSA minimum'], none_on_file: ['red', 'Nothing on file'], not_required: ['gray', 'No FMCSA filing required'] }[fl.status] || ['gray', fl.status || '—'];
  const row = (k, v) => el('tr', null, [el('td', { style: `padding:5px 0;border-top:1px solid #e8f0fb;color:${C.muted};width:42%` }, k), el('td', { style: 'padding:5px 0;border-top:1px solid #e8f0fb' }, v)]);
  return wrap([
    el('div', { style: 'display:flex;align-items:center;gap:8px;font-size:.8rem;font-weight:800;color:#0c3d73' }, [
      '🏛 FMCSA insurance filing',
      el('span', { style: 'font-size:.68rem;color:#7c8aa3;font-weight:700' }, 'read ' + (fl.checked_at ? new Date(fl.checked_at).toLocaleString() : '—') + (fl.stale ? ' · stale' : '')),
      el('span', { style: 'margin-left:auto' }, chip(ST[0], ST[1])),
    ]),
    el('table', { style: 'width:100%;border-collapse:collapse;margin-top:8px;font-size:.8rem' }, [
      row('BI&PD on file', el('b', null, usd(fl.bipd_on_file) + (fl.bipd_required_amount ? '  (FMCSA minimum ' + usd(fl.bipd_required_amount) + ')' : ''))),
      row('Cargo on file', el('b', null, fl.cargo_on_file != null ? usd(fl.cargo_on_file) : (fl.cargo_required === 'Y' ? 'Required, none on file' : 'Not required by FMCSA'))),
      fl.prev_status && fl.prev_status !== fl.status ? row('Changed', 'was ' + fl.prev_status + (fl.status_since ? ' · since ' + fmtDate(fl.status_since) : '')) : null,
    ].filter(Boolean)),
    el('div', { class: 'cc-sub', style: 'margin-top:6px;font-size:.72rem' }, 'FMCSA gives amounts on file, not the insurer’s name or policy number — those you check on the PDF.'),
  ]);
}

/** Open the drawer. opts: { orgId, document (optional), onDone } */
export async function openCoiReview(opts = {}) {
  const orgId = opts.orgId;
  let ctx;
  try { ctx = await coiReviewContext(orgId, opts.document || null); }
  catch (e) { toast(humanizeError(e)); return; }
  const doc = ctx.document;
  if (!doc) { toast('No insurance certificate on file for this carrier yet.'); return; }

  const ck = ctx.checks || {};
  const ai = ck.coverage || { mode: 'unknown', vins: [] };
  const cov = ctx.coverage || {};
  const comp = ctx.compliance || {};
  const covFromThisDoc = cov.document_id === doc.id && cov.source === 'staff';
  // bl_comp_0722: this certificate is already approved → saving again is a correction and sends the carrier nothing.
  const quiet = comp.status === 'valid' && comp.document_id === doc.id;

  // ---- state ----
  const st = {
    decision: 'approve',
    mode: covFromThisDoc && cov.mode !== 'unknown' ? cov.mode : (ai.mode === 'any_auto' ? 'any_auto' : 'scheduled'),
    vins: (covFromThisDoc ? (cov.vins || []) : (ai.vins || [])).slice(),
    provenance: (cov.document_id === doc.id && cov.provenance) || (doc.source === 'email' && /agent/i.test(doc.source_note || '') ? 'agent' : 'carrier'),
    // bl_comp_0722: on a re-save the box starts where it is — on only while a request is still running
    agentCopy: quiet ? !!comp.agent_copy_pending : true,
    units: {},   // vin → { kind, pair, reset, decoded, err, saved }
  };
  // what the server already knows per VIN (kind, who decided, the decode the last reviewer saw)
  (cov.units || []).forEach((u) => {
    st.units[u.vin] = { kind: u.kind || null, pair: u.pair || null, reset: false, decoded: u.decoded || null,
      saved: u.kind ? { kind: u.kind, source: u.source, by: u.by, at: u.at } : null };
  });
  const unit = (v) => (st.units[v] = st.units[v] || { kind: null, pair: null, reset: false, decoded: null, saved: null });
  // decode every VIN once against NHTSA; a sure answer (TRUCK / TRAILER) is pre-picked, a hint never is
  function decodeAll() {
    st.vins.forEach((v) => {
      const u = unit(v);
      if (u.decoded || u.err || u.loading) return;
      u.loading = true;
      decodeVin(v).then((r) => {
        u.loading = false;
        if (r.decoded) {
          u.decoded = r.decoded;
          const sg = suggestKind(r.decoded);
          if (!u.kind && !u.saved && !u.reset && sg.sure) { u.kind = sg.kind; u.auto = true; }
        } else u.err = r.error;
        draw();
      });
    });
  }
  const editFlag = !!(ck.edit && ck.edit.flagged);

  // ---- inputs ----
  const aiExp = ck.expiry && /^\d{4}-\d{2}-\d{2}$/.test(ck.expiry.value || '') ? ck.expiry.value : null;
  const exp = el('input', { class: 'cc-input', type: 'date', value: aiExp || comp.expiry_date || '' });
  const agent = el('input', { class: 'cc-input', placeholder: 'Agent name and e-mail, e.g. Protectgo Services — coi@protectgoservices.com', value: comp.agent_copy_agent || '' });
  const note = el('textarea', { class: 'cc-input', rows: '4', style: 'resize:vertical;line-height:1.55;font-family:inherit', placeholder: 'Note (required on reject — the carrier reads it in their portal and the e-mail).' });
  const paste = el('textarea', { class: 'cc-input', rows: '2', placeholder: 'Paste VINs from an ID card, schedule or e-mail — then "Pull VINs"' });
  const prov = el('select', { class: 'cc-input' }, [
    ['carrier', 'The carrier (uploaded / forwarded by them)'], ['agent', 'The insurance agent (e-mailed to us directly)'],
    ['carrier_and_agent', 'Both — the carrier uploaded it AND the agent e-mailed it to us'],
    ['broker_platform', 'A broker platform (RMIS / MyCarrierPackets)'], ['unknown', 'Not sure'],
  ].map(([v, l]) => el('option', { value: v, selected: v === st.provenance ? 'selected' : null }, l)));
  prov.addEventListener('change', () => { st.provenance = prov.value; if (!FROM_AGENT.has(st.provenance)) st.agentCopy = true; draw(); });

  // ---- live parts ----
  const covBox = el('div'); const reqBox = el('div'); const decBox = el('div'); const seenBox = el('div'); const footBtns = el('div', { style: 'display:flex;gap:10px' });

  // bl_comp_0722: one row per VIN — what NHTSA says, and the reviewer's Truck / Trailer
  function vinRow(v) {
    const u = unit(v);
    const sg = suggestKind(u.decoded);
    const inFleet = (ctx.trucks || []).some((t) => String(t.vin || '').toUpperCase() === v);
    const seg = (k, label) => el('button', { type: 'button',
      onClick: () => { u.kind = u.kind === k && !u.auto ? null : k; u.auto = false; u.reset = false; if (k !== 'trailer') u.pair = null; draw(); },
      style: `border:1.5px solid ${u.kind === k ? C.blue : '#d5deea'};background:${u.kind === k ? '#f2f8ff' : '#fff'};color:${u.kind === k ? '#0a64c8' : '#334155'};border-radius:9px;padding:5px 11px;font:inherit;font-size:.78rem;font-weight:800;cursor:pointer` }, label);
    // "Runs with" (trailer → truck) removed 17 Dec 2026, owner: the certificate never says which truck pulls a trailer,
    // trailers swap trucks, and nothing read it. The carrier pairs a trailer in Fleet → Edit truck.
    const savedTxt = u.reset ? 'Reset — back to "not decided" when you save'
      : u.saved ? (u.saved.source === 'carrier' ? 'Carrier said: ' : 'Saved: ') + u.saved.kind + (u.saved.by ? ' · ' + u.saved.by : '') + (u.saved.at ? ' · ' + fmtDate(u.saved.at) : '') : null;
    return el('div', { style: `border:1px solid ${C.line};border-radius:12px;padding:9px 11px;background:#fff` }, [
      el('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, [
        el('span', { style: 'font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.8rem;font-weight:700' }, v),
        inFleet ? el('em', { style: 'font-style:normal;font-size:.66rem;font-weight:800;color:#0b7a4b;background:#e3f8ee;border-radius:6px;padding:1px 6px' }, 'in fleet') : null,
        el('span', { style: 'flex:1' }),
        seg('truck', '🚚 Truck'), seg('trailer', '🔗 Trailer'),
        (u.saved || u.kind) && !u.reset ? el('button', { type: 'button', title: 'Back to "not decided" — the carrier can answer again',
          onClick: () => { u.kind = null; u.pair = null; u.auto = false; u.reset = !!u.saved; draw(); },
          style: 'border:0;background:none;color:#0a64c8;font:inherit;font-size:.74rem;font-weight:700;cursor:pointer;padding:0 2px' }, 'Reset') : null,
        el('button', { type: 'button', title: 'Remove from the certificate', style: 'border:0;background:none;color:#94a3b8;cursor:pointer;font-size:1rem;padding:0 2px', onClick: () => { st.vins = st.vins.filter((x) => x !== v); draw(); } }, '×'),
      ]),
      el('div', { style: 'margin-top:5px;font-size:.76rem;line-height:1.45;color:#334155' },
        u.loading ? 'Checking with NHTSA…'
          : u.decoded ? [el('b', null, vinLine(u.decoded, u.kind) || '—'), el('span', { style: `color:${sg.sure ? C.ok : C.warn}` }, ' · ' + (u.auto ? 'picked from NHTSA — confirm or change' : sg.why))]
          : el('span', { style: `color:${C.warn}` }, u.err || 'Not checked yet')),
      savedTxt ? el('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px' }, [
        savedTxt ? el('span', { style: `font-size:.7rem;color:${u.saved && u.saved.source === 'carrier' ? '#a85b00' : C.muted}` }, savedTxt) : null]) : null,
    ]);
  }

  function draw() {
    if (st.mode === 'scheduled') decodeAll();
    // coverage
    mount(covBox, [
      el('div', { style: 'display:flex;gap:8px' }, [
        option(st.mode === 'any_auto', 'Any auto', 'Every truck the carrier owns is covered',
          ai.mode === 'any_auto' ? el('span', { style: 'display:inline-block;margin-top:4px;font-size:.66rem;font-weight:800;color:#0a64c8;background:#e8f2ff;border-radius:6px;padding:1px 6px' }, 'AI read this box') : null,
          () => { st.mode = 'any_auto'; draw(); }),
        option(st.mode === 'scheduled', 'Scheduled autos', 'Only the VINs listed are covered',
          ai.mode === 'scheduled' ? el('span', { style: 'display:inline-block;margin-top:4px;font-size:.66rem;font-weight:800;color:#0a64c8;background:#e8f2ff;border-radius:6px;padding:1px 6px' }, 'AI read this box') : null,
          () => { st.mode = 'scheduled'; draw(); }),
      ]),
      ai.why ? el('div', { class: 'cc-sub', style: 'margin-top:6px;font-size:.74rem' }, ai.why + (covFromThisDoc ? ' · a reviewer already saved coverage from this certificate (shown)' : '')) : null,
      st.mode === 'scheduled' ? el('div', { style: 'margin-top:10px' }, [
        st.vins.length ? el('div', { style: 'display:flex;flex-direction:column;gap:7px' }, st.vins.map(vinRow))
          : el('span', { style: 'display:inline-block;font-size:.78rem;border:1px dashed #dbe3ee;border-radius:8px;padding:5px 9px;color:#64748b' }, 'No VINs on this certificate · paste below if you have them'),
        st.vins.length ? el('div', { class: 'cc-sub', style: 'margin-top:6px;font-size:.72rem' },
          'Truck = the carrier is asked to add it under Fleet. Trailer = noted, never asked as a truck. Your answer beats the carrier’s.') : null,
        el('div', { style: 'display:flex;gap:8px;margin-top:8px;align-items:flex-start' }, [
          el('div', { style: 'flex:1' }, paste),
          el('button', { type: 'button', class: 'lb-btn lb-btn-sm', onClick: () => {
            const info = {}; const got = pullVins(paste.value, info);
            if (!got.length) { toast('No 17-character VIN found in that text.', 'error'); return; }
            const fresh = got.filter((v) => !st.vins.includes(v));
            if (!fresh.length) { toast(got.length === 1 ? got[0] + ' is already on the list.' : 'All ' + got.length + ' VINs are already on the list.'); return; }
            st.vins = st.vins.concat(fresh); paste.value = ''; draw();
            const dup = got.length - fresh.length;
            toast('Added ' + fresh.length + ' VIN' + (fresh.length === 1 ? '' : 's') + (dup ? ' · ' + dup + ' already listed' : '')
              + (info.fixed && info.fixed.length ? ' · fixed O/I to 0/1: ' + info.fixed.join(', ') + ' — check it' : '') + '.', 'success'); } }, 'Pull VINs'),
        ]),
      ]) : null,
    ]);

    // request (agent copy)
    if (quiet) {
      // bl_comp_0722: a re-save never sends a request. A running one can only be kept or closed quietly.
      const running = !!comp.agent_copy_pending;
      if (!running) st.agentCopy = true;   // server: nothing pending → nothing to do
      mount(reqBox, [
        el('div', { class: 'cc-field' }, [el('span', null, 'This certificate came from'), prov]),
        el('label', { style: `display:flex;gap:10px;align-items:flex-start;border-radius:12px;background:#f7f9fc;border:1px solid ${C.line};padding:10px 12px;font-size:.82rem;color:#334155;line-height:1.45;margin-top:8px` }, [
          running ? el('input', { type: 'checkbox', checked: st.agentCopy ? 'checked' : null, style: 'margin-top:3px',
            onChange: (e) => { st.agentCopy = !!e.currentTarget.checked; draw(); } }) : null,
          el('div', null, [
            el('b', { style: `color:${C.ink}` }, 'Agent copy'), el('br'),
            !running ? 'Nothing to ask: this certificate is already approved, so a re-save never sends a request.'
              : st.agentCopy ? `Request still running (due ${fmtDate(comp.agent_copy_due)}). Kept as it is, no new e-mail. Untick to close it.`
                : 'The running request is closed quietly. No e-mail.',
          ]),
        ]),
        running && st.agentCopy ? el('div', { class: 'cc-field', style: 'margin-top:8px' }, [el('span', null, 'Insurance agent (shown to the carrier, optional)'), agent]) : null,
      ]);
    } else {
    const canSkip = FROM_AGENT.has(st.provenance) && !editFlag;
    if (!canSkip) st.agentCopy = true;
    const noVins = st.mode === 'scheduled' && !st.vins.length;
    mount(reqBox, [
      el('div', { class: 'cc-field' }, [el('span', null, 'This certificate came from'), prov]),
      el('label', { style: `display:flex;gap:10px;align-items:flex-start;border-radius:12px;background:#f7f9fc;border:1px solid ${C.line};padding:10px 12px;font-size:.82rem;color:#334155;line-height:1.45;margin-top:8px;cursor:${canSkip ? 'pointer' : 'default'}` }, [
        el('input', { type: 'checkbox', checked: st.agentCopy ? 'checked' : null, disabled: canSkip ? null : 'disabled', style: 'margin-top:3px',
          onChange: (e) => { st.agentCopy = !!e.currentTarget.checked; draw(); } }),
        el('div', null, [
          el('b', { style: `color:${C.ink}` }, noVins ? 'Ask for the agent copy (vehicle schedule wanted too)' : 'Ask for the agent copy'),
          el('br'),
          st.agentCopy
            ? 'The carrier gets one e-mail: their agent sends this same certificate to hello@loadboot.com within 14 days (reminders day 5 and 12, back to review on day 14).'
            : (st.provenance === 'carrier_and_agent' ? 'Not asked: the agent already e-mailed us this certificate.' : 'Not asked: the certificate came straight from the agent.'),
          !canSkip ? el('div', { style: `margin-top:4px;color:${editFlag ? C.bad : C.muted};font-size:.74rem` },
            editFlag ? 'Locked on: the edit check flagged this PDF.' : 'Always asked unless the certificate came from the insurance agent (or both).') : null,
        ]),
      ]),
      st.agentCopy ? el('div', { class: 'cc-field', style: 'margin-top:8px' }, [el('span', null, 'Insurance agent (shown to the carrier, optional)'), agent]) : null,
    ]);
    }

    // decision
    mount(decBox, [
      el('div', { style: 'display:flex;gap:8px' }, [
        option(st.decision === 'approve', 'Approve', quiet ? 'Already approved · save corrections' : st.agentCopy ? 'Agent copy due in 14 days' : 'Certificate verified', null, () => { st.decision = 'approve'; draw(); }),
        option(st.decision === 'reject', 'Reject', 'Reason required · the carrier sees it', null, () => { st.decision = 'reject'; draw(); }),
      ]),
      st.decision === 'approve' ? el('div', { class: 'cc-field', style: 'margin-top:10px' }, [el('span', null, 'Policy expiry date (from the certificate)' + (aiExp ? ' · AI read ' + aiExp : '')), exp]) : null,
      el('div', { class: 'cc-field', style: 'margin-top:8px' }, [el('span', null, st.decision === 'reject' ? 'Reason (the carrier reads this)' : 'Note (optional)'), note]),
    ]);

    // what the carrier gets
    const lines = st.decision === 'reject'
      ? ['Insurance rejected e-mail + portal notice with your reason. They upload a new certificate.']
      : quiet ? [
          'Nothing. This certificate is already approved, so this save is a correction: no e-mail, no push, no app notice.',
          comp.agent_copy_pending && !st.agentCopy ? 'The running agent-copy request is closed quietly.' : null,
          st.mode === 'scheduled' && st.vins.some((v) => unit(v).kind === 'truck') ? 'Their portal shows "Add truck" for the VINs marked Truck that are not in Fleet yet.' : null,
        ].filter(Boolean)
      : [
          st.agentCopy ? 'One e-mail: "insurance approved — one step left" (agent sends the certificate to hello@loadboot.com).' : 'The normal "insurance approved" e-mail.',
          st.mode === 'any_auto' ? 'Every truck is covered — trucks can be added and posted now.'
            : st.vins.length ? st.vins.length + ' VIN(s) covered — those trucks can be posted now.'
            : 'Trucks can be added now; posting opens when the VINs are on file.' + (!st.agentCopy ? ' They also get the vehicle-list request.' : ''),
          !(ctx.trucks || []).length ? 'In-app notice: "You can add your truck now".' : null,
        ].filter(Boolean);
    mount(seenBox, el('div', { style: 'margin-top:14px;border-radius:14px;background:#0f1e36;color:#dbe7f5;padding:12px 14px;font-size:.8rem;line-height:1.55' }, [
      el('div', { style: 'font-size:.66rem;letter-spacing:.1em;text-transform:uppercase;color:#7cc0ff;font-weight:800;margin-bottom:4px' }, 'What the carrier gets'),
      ...lines.map((l) => el('div', null, '• ' + l)),
    ]));

    const label = st.decision === 'reject' ? 'Reject certificate' : quiet ? 'Save changes · nothing sent' : st.agentCopy ? 'Approve & send request' : 'Approve';
    mount(footBtns, [
      el('button', { class: 'lb-btn lb-btn-ghost', onClick: () => dr.close() }, 'Cancel'),
      el('button', { class: 'lb-btn lb-btn-primary', style: st.decision === 'reject' ? 'background:#dc2626;border-color:#dc2626' : '', onClick: save }, label),
    ]);
  }

  async function save(ev) {
    const b = ev.currentTarget;
    if (st.decision === 'reject' && !note.value.trim()) { toast('Rejection needs a written reason — the carrier sees it.'); return; }
    if (st.decision === 'approve' && !exp.value) { toast('Enter the policy expiry date from the certificate first.'); return; }
    if (note.value.length > 1000) { toast('Note is ' + (note.value.length - 1000) + ' characters over the 1000 limit.'); return; }
    if (st.decision === 'approve' && editFlag && !await askConfirm('The edit check flagged this PDF (' + (ck.edit.editor || 'edited') + '). Approve it anyway, with the agent copy request on?')) return;
    b.disabled = true;
    try {
      const r = await coiReviewSave({
        carrier: orgId, document: doc.id, decision: st.decision, expiry: exp.value || null,
        mode: st.mode, vins: st.mode === 'scheduled' ? st.vins : null, provenance: st.provenance,
        agentCopy: st.agentCopy, agent: agent.value.trim() || null, note: note.value.trim() || null,
        // bl_comp_0722: truck / trailer per VIN (kind null = not decided; reset = clear what was saved)
        units: st.mode === 'scheduled' ? st.vins.map((v) => { const u = unit(v);
          return { vin: v, kind: u.kind || null, pair: null, reset: !!u.reset, decoded: u.decoded || null }; }) : null,
      });
      const diff = [(r.vins_added || []).length ? '+' + r.vins_added.length + ' VIN' : null, (r.vins_removed || []).length ? '−' + r.vins_removed.length + ' VIN' : null,
        r.units_changed ? r.units_changed + ' truck/trailer change' + (r.units_changed === 1 ? '' : 's') : null].filter(Boolean).join(' · ');
      toast(st.decision === 'reject' ? 'Certificate rejected — the carrier was told why.'
        : r.quiet ? 'Saved ✓ · nothing sent to the carrier' + (diff ? ' · ' + diff : '')
        : 'Approved ✓ · ' + (r.mode === 'any_auto' ? 'Any auto' : (r.vins || 0) + ' VIN(s)')
          + (r.agent_copy_due ? ' · agent copy due ' + r.agent_copy_due : '')
          + (r.vins_pending ? ' · VINs still needed' : ''));
      dr.close();
      if (typeof opts.onDone === 'function') opts.onDone(r);
    } catch (e) { toast(humanizeError(e) + (e && e.message ? ' — ' + e.message : '')); b.disabled = false; }
  }

  // ---- static parts ----
  const openPdf = el('button', { type: 'button', class: 'lb-btn lb-btn-sm', onClick: async (ev) => {
    const b = ev.currentTarget; b.disabled = true;
    try { const f = await documentFile(doc.id); window.open(await signedDocumentUrl(f.file_path), '_blank', 'noopener'); }
    catch (e) { toast(humanizeError(e)); }
    b.disabled = false; } }, 'Open PDF ↗');
  const docPick = (ctx.documents || []).length > 1 ? el('select', { class: 'cc-input', style: 'max-width:260px;font-size:.78rem',
    onChange: (e) => { dr.close(); openCoiReview(Object.assign({}, opts, { document: e.currentTarget.value })); } },
    ctx.documents.map((d) => el('option', { value: d.id, selected: d.id === doc.id ? 'selected' : null }, (d.file_name || 'certificate') + ' · ' + fmtDate(d.created_at) + ' · ' + d.status))) : null;

  const name = ck.name || {}; const fx = ck.edit || {};
  const checks = el('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:7px 16px' }, [
    checkLine(ck.holder && ck.holder.ok, 'Holder: ' + ((ck.holder && ck.holder.value) || 'not read')),
    checkLine(ck.auto && ck.auto.ok, 'Auto liability ' + ((ck.auto && ck.auto.value) || 'not read') + ' (need ' + usd(ck.auto && ck.auto.min) + ')'),
    checkLine(ck.cargo && ck.cargo.ok, 'Cargo ' + ((ck.cargo && ck.cargo.value) || 'not read') + ' (need ' + usd(ck.cargo && ck.cargo.min) + ')'),
    checkLine(name.ok, 'Insured: ' + (name.value || 'not read') + (name.ok === false ? ' ≠ ' + ctx.carrier.name : '')),
    checkLine(aiExp ? (aiExp >= new Date().toISOString().slice(0, 10)) : null, 'Expires ' + (aiExp ? fmtDate(aiExp) : 'not read')),
    checkLine(fx.flagged ? false : (fx.producer ? true : null),
      fx.flagged ? 'PDF edited with ' + fx.editor : fx.producer ? 'PDF made by: ' + fx.producer : 'PDF maker not read', 'edit check'),
    ck.insurer && ck.insurer.value ? el('div', { style: 'display:flex;gap:8px;line-height:1.4;font-size:.84rem' }, [el('b', { style: 'color:#0a64c8;width:14px;flex:none' }, 'i'), 'Insurer: ' + ck.insurer.value]) : null,
  ].filter(Boolean));

  const head = el('div', { style: 'display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding-bottom:6px' }, [
    el('div', { style: 'min-width:0;flex:1' }, [
      el('div', { style: 'font-weight:800' }, ctx.carrier.name),
      el('div', { class: 'cc-sub' }, ['USDOT ' + (ctx.carrier.dot || '—'), 'uploaded ' + fmtDate(doc.created_at), doc.file_name || 'certificate',
        doc.source ? 'source: ' + doc.source : null].filter(Boolean).join(' · ')),
    ]),
    comp.status ? chip(comp.status === 'valid' ? 'green' : comp.status === 'rejected' ? 'red' : 'amber', 'Now: ' + comp.status + (comp.agent_copy_pending ? ' · agent copy due ' + comp.agent_copy_due : '')) : null,
    docPick, openPdf,
  ]);

  const body = el('div', null, [
    head,
    step([stepHead(1, 'Certificate check', doc.ai_status ? 'AI filled · you confirm' : 'AI has not read this file — check the PDF'),
      checks,
      doc.summary ? el('div', { class: 'cc-sub', style: 'margin-top:8px' }, 'AI: ' + doc.summary) : null,
      filingPanel(ctx.filing)]),
    step([stepHead(2, 'Coverage', 'saved with the approval'), covBox, el('div', { style: 'height:10px' }), reqBox]),
    el('div', { style: 'padding:16px 0' }, [stepHead(3, 'Decision'), decBox, seenBox]),
    el('div', { style: `display:flex;gap:10px;justify-content:space-between;align-items:center;border-top:1px solid ${C.line};padding-top:12px` }, [
      el('small', { class: 'cc-sub' }, 'Writes: status · expiry · coverage · VINs · truck/trailer · request · audit log'), footBtns]),
  ]);

  const dr = openDrawer('Review certificate of insurance', body, { size: 'lg' });
  draw();
}
