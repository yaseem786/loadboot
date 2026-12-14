// bl_comp_0666 — CC → Carrier 360 → "VIN proof": the carrier's insurance ID cards (or vehicle schedule) with the VINs
// the AI read, whether each truck is in the fleet / already covered, and whether the card's policy is the policy on the
// approved certificate. "Add N VINs to coverage" (cc_vin_proof_add) or "Ask again" (cc_vin_proof_ask_again, carrier gets
// a bell that opens the upload popup). A card from a different policy cannot be added — the server refuses it too.
import { el, mount } from '../../shared/ui/dom.js';
import { card, fmtDate, fmtDateTime, askReason } from '../../shared/ui/components.js';
import { humanizeError, toast } from '../../shared/errors.js';
import { ccVinProofList, ccVinProofAdd, ccVinProofAskAgain } from '../../shared/api.js';
import { signedDocumentUrl } from '../../shared/storage.js';

const chip = (tone, text) => {
  const T = { green: ['#e3f8ee', '#0b7a4b'], red: ['#fde8e8', '#b42318'], amber: ['#fff3e2', '#a85b00'], blue: ['#e8f2ff', '#0a64c8'], gray: ['#eef2f7', '#475569'] }[tone] || ['#eef2f7', '#475569'];
  return el('span', { style: `display:inline-flex;align-items:center;border-radius:99px;padding:3px 10px;font-size:.72rem;font-weight:800;white-space:nowrap;background:${T[0]};color:${T[1]}` }, text);
};
const mask = (s) => { const t = String(s || ''); return t.length > 6 ? t.slice(0, 4) + '•••' + t.slice(-3) : t; };

/** A card for Carrier 360. Hidden (empty) when the carrier never sent an ID card and no VINs are pending. */
export function vinProofCard(orgId, opts = {}) {
  const host = card([el('h4', { class: 'cc-card-title' }, 'VIN proof — insurance ID cards')]);
  let data = null;

  async function load() {
    try { data = await ccVinProofList(orgId); } catch (e) { mount(host, el('div', { class: 'cc-sub' }, 'VIN proof: ' + humanizeError(e))); return; }
    draw();
  }

  function draw() {
    const proofs = (data && data.proofs) || [];
    if (!proofs.length && !(data && data.vins_pending)) { host.style.display = 'none'; return; }
    host.style.display = '';
    const toReview = proofs.filter((x) => x.status === 'pending').length;
    const head = el('div', { class: 'cc-card-head' }, [
      el('h4', { class: 'cc-card-title' }, 'VIN proof — insurance ID cards'),
      toReview ? chip('amber', toReview + ' VIN proof' + (toReview === 1 ? '' : 's') + ' to review')
        : data.vins_pending ? chip('amber', 'VINs still needed') : chip('green', (data.covered || 0) + ' VIN' + (Number(data.covered) === 1 ? '' : 's') + ' on coverage'),
    ]);
    const coi = data.coi || {};
    const coiLine = el('div', { class: 'cc-sub', style: 'margin:4px 0 8px' },
      'Approved certificate: ' + (data.mode === 'scheduled' ? 'scheduled autos' : data.mode === 'any_auto' ? 'any auto' : 'no coverage on file')
      + (coi.insurer ? ' · ' + coi.insurer : '') + (coi.policy_number ? ' · policy ' + mask(coi.policy_number) : '')
      + (coi.expiry ? ' · to ' + fmtDate(coi.expiry) : '')
      + ' · ' + (data.covered || 0) + ' VIN(s) on coverage' + (data.fmcsa_units != null ? ' · FMCSA power units ' + data.fmcsa_units : ''));
    mount(host, el('div', null, [head, coiLine,
      proofs.length ? el('div', null, proofs.map(row)) : el('div', { class: 'cc-sub' }, 'No ID card uploaded yet. The carrier is asked for them on the dashboard banner.')]));
  }

  function row(x) {
    const vins = x.vins || [];
    const fresh = vins.filter((v) => !v.covered && v.valid);
    const diff = x.policy_match === 'different';
    const st = String(x.status || 'pending');
    const open = async () => {
      try { const u = await signedDocumentUrl(x.file_path, 600); window.open(u, '_blank', 'noopener'); } catch (e) { toast(humanizeError(e)); }
    };
    const matchChip = diff ? chip('red', 'Different policy') : x.policy_match === 'same' ? chip('green', 'Matches COI') : chip('gray', 'Policy not read');
    const table = vins.length ? el('div', { style: 'margin-top:8px;border:1px solid #e3e9f1;border-radius:12px;overflow:hidden' }, el('table', { class: 'cc-table cc-table-tight', style: 'margin:0' }, [
      el('thead', null, el('tr', null, [el('th', null, 'VIN read by AI'), el('th', null, 'Card says'), el('th', null, 'Fleet'), el('th', null, '')])),
      el('tbody', null, vins.map((v) => el('tr', null, [
        el('td', { style: 'font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.8rem' }, v.vin + (v.valid ? '' : ' ⚠')),
        el('td', { class: 'cc-sub' }, [x.insurer || 'insurer not read', x.policy_number ? ' · ' + mask(x.policy_number) : '', x.expiry_date ? ' · to ' + fmtDate(x.expiry_date) : ''].join('')),
        el('td', null, v.truck ? 'Truck #' + v.truck + ' ✓' : el('span', { class: 'cc-sub' }, 'Not added yet')),
        el('td', null, v.covered ? chip('green', 'On coverage') : !v.valid ? chip('red', 'Not a valid VIN') : diff ? chip('red', 'Different policy') : chip('blue', 'Ready to add')),
      ]))),
    ])) : el('div', { class: 'cc-sub', style: 'margin-top:6px' }, x.ai_failed ? 'The AI could not read this file. Open it and type the VINs below.' : 'No VIN was read from this file.');

    const typed = el('input', { class: 'cc-input', placeholder: 'Type or paste VINs (optional — replaces the AI list)', style: 'flex:1;min-width:220px' });
    const addBtn = el('button', { class: 'lb-btn lb-btn-sm lb-btn-primary', disabled: diff ? 'disabled' : null, title: diff ? 'A card from a different policy cannot be added' : '',
      onClick: async (ev) => {
        const b = ev.currentTarget;
        const manual = String(typed.value || '').toUpperCase().replace(/[-.]/g, '').match(/[A-HJ-NPR-Z0-9]{17}/g);
        b.disabled = true;
        try {
          const r = await ccVinProofAdd(orgId, x.id, manual && manual.length ? manual : null, null);
          toast((r.added || 0) + ' VIN(s) added · ' + (r.covered || 0) + ' on coverage' + (r.vins_pending ? ' · still pending' : ''));
          if (opts.onChange) opts.onChange();
          load();
        } catch (e) { b.disabled = false; toast(humanizeError(e)); }
      } }, fresh.length ? 'Add ' + fresh.length + ' VIN' + (fresh.length === 1 ? '' : 's') + ' to coverage' : 'Add VINs to coverage');
    const againBtn = el('button', { class: 'lb-btn lb-btn-sm', style: 'border:1px solid #fca5a5;color:#b91c1c;background:#fff',
      onClick: async (ev) => {
        const b = ev.currentTarget;
        const why = await askReason('Ask again — what is wrong? (the carrier sees this)'); if (!why) return;
        b.disabled = true;
        try { await ccVinProofAskAgain(orgId, x.id, why); toast('Sent back. The carrier got a bell that opens the upload popup.'); load(); }
        catch (e) { b.disabled = false; toast(humanizeError(e)); }
      } }, 'Ask again');

    return el('div', { style: 'padding:12px 0;border-bottom:1px solid #eef2f7' }, [
      el('div', { style: 'display:flex;gap:12px;align-items:center;flex-wrap:wrap' }, [
        el('div', { style: 'width:38px;height:38px;border-radius:11px;background:#f1f5f9;display:flex;align-items:center;justify-content:center;font-size:18px;flex:none' }, '🪪'),
        el('div', { style: 'flex:1;min-width:180px' }, [
          el('b', { style: 'display:block;font-size:.88rem;cursor:pointer;color:#0a64c8', onClick: open, title: 'Open the file' }, (x.file_name || 'ID card') + ' ↗'),
          el('span', { class: 'cc-sub' }, 'Uploaded ' + fmtDateTime(x.created_at) + (x.review_note ? ' · ' + x.review_note : '')),
        ]),
        matchChip,
        chip(st === 'approved' ? 'green' : st === 'rejected' ? 'red' : 'amber', st === 'pending' ? 'VIN proof' : st),
      ]),
      table,
      diff ? el('div', { style: 'margin-top:8px;border-radius:12px;background:#fff8ef;border:1px solid #f5d9b0;padding:9px 12px;font-size:.82rem;color:#6b4a12' },
        '⚠️ Policy or insurer on this card (' + (x.insurer || '—') + (x.policy_number ? ' · ' + mask(x.policy_number) : '') + ') is not the approved certificate’s. It cannot be added; ask the carrier again.') : null,
      (x.issues || []).length ? el('div', { class: 'cc-sub', style: 'margin-top:6px' }, 'AI: ' + x.issues.map((i) => i.problem).filter(Boolean).slice(0, 3).join(' · ')) : null,
      st === 'rejected' ? null : el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;align-items:center' }, [diff ? null : typed, againBtn, addBtn].filter(Boolean)),
    ].filter(Boolean));
  }

  load();
  return host;
}
