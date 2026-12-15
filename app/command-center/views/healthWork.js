// healthWork.js — the ONE place staff act on the Carrier Health engine (bl_health_0711).
// Used by the Account Health work queue (#/account-health) and the Carrier 360 health card, so both show the same
// rows, the same buttons and the same drawers: decide a dispute / exclusion / zero-tolerance item, approve or cancel a
// ladder step, issue an item from the published policy, start a step (cure / restricted / suspended / deactivated).
// Every action goes through the cc_health_* RPCs (they check the permission, write the audit row and email the carrier).
import { el, mount } from '../../shared/ui/dom.js';
import { openDrawer, askReason, fmtDateTime } from '../../shared/ui/components.js';
import { healthDecide, healthAction, healthActionLift, healthIssue, healthPolicyRows, healthIdentityDecide, healthProtectedCall } from '../../shared/api.js';
import { humanizeError, toast } from '../../shared/errors.js';
import { can } from '../../shared/permissions.js';
import { carrierHref } from '../../shared/ui/entityLink.js';

export const canActHealth = () => can('carriers.approve') || can('dispatch.manage');

const TYPE = {
  critical_hold: ['Zero tolerance', '#991b1b', '#fee2e2'],
  dispute: ['Dispute', '#1d4ed8', '#dbeafe'],
  exclusion: ['Exclusion', '#0e7490', '#cffafe'],
  plan_of_action: ['Plan of action', '#7c3aed', '#ede9fe'],
  approve_step: ['Approve step', '#b45309', '#fef3c7'],
  step_starting: ['Step starting', '#b45309', '#fef3c7'],
  cure_ending: ['Cure period', '#047857', '#d1fae5'],
  hold: ['Hold', '#991b1b', '#fee2e2'],
  identity: ['Identity check', '#9a3412', '#ffedd5'],
  identity_review: ['Identity review', '#475569', '#f1f5f9'],
  suggest: ['Suggestion', '#475569', '#f1f5f9'],
  protected_call: ['Protected · call first', '#1d4ed8', '#dbeafe'],
  protected_window: ['Protected · 72h window', '#1d4ed8', '#dbeafe'],
};
const pill = (t, c, bg) => el('span', { class: 'cc-pill', style: 'background:' + bg + ';color:' + c + ';font-weight:800' }, t);

async function run(btn, fn, ok, onDone) {
  btn.disabled = true;
  try { await fn(); toast(ok, 'success'); onDone && onDone(); }
  catch (e) { toast(humanizeError(e), 'error'); btn.disabled = false; }
}

/** One queue row. opts.carrier = show the carrier name + link to Carrier 360 (the queue page). */
export function queueRow(q, onDone, opts = {}) {
  const t = TYPE[q.type] || [q.type, '#475569', '#f1f5f9'];
  const act = canActHealth();
  const btns = [];
  const decide = (kind, id, decision, label, note) => el('button', { class: 'lb-btn lb-btn-sm ' + (/overturn|approve/.test(decision) ? 'lb-btn-primary' : 'lb-btn-secondary'), onClick: async (ev) => {
    const b = ev.currentTarget;
    const why = await askReason(label, { note, placeholder: 'The specific reason. The carrier reads these words in the email (at least 15 characters).', submitLabel: label, subtitle: 'Sent to the carrier · audit-logged' });
    if (!why) return;
    run(b, () => healthDecide(kind, id, decision, why), label + ' — carrier emailed', onDone);
  } }, label);
  if (act && (q.type === 'dispute' || q.type === 'critical_hold')) {
    btns.push(decide('dispute', q.ref, 'overturn', 'Overturn', 'The item comes off the record and its points come back.'));
    btns.push(decide('dispute', q.ref, 'uphold', 'Uphold', q.type === 'critical_hold' ? 'Upholding a zero-tolerance item proposes deactivation; a person still approves it here.' : 'The item stays and counts.'));
  }
  if (act && q.type === 'exclusion') {
    btns.push(decide('exclusion', q.ref, 'approve', 'Approve', 'This load stops counting in the metric.'));
    btns.push(decide('exclusion', q.ref, 'reject', 'Reject', 'The load keeps counting.'));
  }
  if (act && q.type === 'approve_step') {
    const lvl = String(q.title || '').split(': ').pop().replace(/ /g, '_');
    btns.push(el('button', { class: 'lb-btn lb-btn-sm lb-btn-primary', onClick: () => openStep(q.org_id, onDone, lvl, q.detail) }, 'Approve…'));
  }
  if (act && (q.type === 'approve_step' || q.type === 'step_starting' || q.type === 'cure_ending')) {
    const label = q.type === 'cure_ending' ? 'End cure period' : 'Cancel step';
    btns.push(el('button', { class: 'lb-btn lb-btn-sm lb-btn-secondary', onClick: async (ev) => {
      const b = ev.currentTarget;
      const why = await askReason(label, { placeholder: 'Why (at least 10 characters). The carrier is emailed.', submitLabel: label });
      if (!why) return;
      run(b, () => healthActionLift(q.ref, why), label + ' — done', onDone);
    } }, label));
  }
  if (act && q.type === 'protected_call')
    btns.push(el('button', { class: 'lb-btn lb-btn-sm lb-btn-primary', onClick: () => openProtectedCall(q, onDone) }, 'Log call…'));
  if (act && (q.type === 'identity' || q.type === 'identity_review'))
    btns.push(el('button', { class: 'lb-btn lb-btn-sm lb-btn-primary', onClick: () => openIdentityDecide(q, onDone) }, 'Decide…'));
  if (opts.carrier || q.type === 'plan_of_action' || q.type === 'suggest')
    btns.push(el('a', { class: 'lb-btn lb-btn-sm lb-btn-ghost', href: carrierHref(q.org_id) }, q.type === 'plan_of_action' ? 'Review in Carrier 360 ›' : 'Carrier 360 ›'));
  return el('div', { style: 'padding:10px 0;border-bottom:1px solid #eef2f7' }, [
    el('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, [
      pill(t[0], t[1], t[2]),
      q.overdue ? pill('OVERDUE', '#fff', '#dc2626') : null,
      el('b', null, q.title || ''),
      opts.carrier ? el('span', { class: 'cc-sub' }, '· ' + (q.carrier || '')) : null,
      q.load ? el('span', { class: 'cc-sub' }, '· ' + q.load) : null,
      q.due_at ? el('span', { class: 'cc-sub', style: 'margin-left:auto' }, (q.type === 'step_starting' ? 'starts ' : (q.type === 'cure_ending' || q.type === 'protected_window') ? 'ends ' : 'due ') + fmtDateTime(q.due_at)) : null,
    ].filter(Boolean)),
    q.detail ? el('div', { style: 'font-size:.84rem;color:#334155;white-space:pre-wrap;margin-top:4px' }, String(q.detail).slice(0, 600)) : null,
    q.note && q.type !== 'exclusion' ? el('div', { class: 'cc-sub', style: 'margin-top:2px' }, 'Item note: ' + q.note) : null,
    q.type === 'exclusion' && q.note && q.note !== 'null' && q.note !== '[]' ? el('div', { class: 'cc-sub', style: 'margin-top:2px' }, '📎 ' + (() => { try { return JSON.parse(q.note).map((a) => a.file_name).join(' · '); } catch (_) { return 'attachments'; } })() + ' (in Documents)') : null,
    btns.length ? el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin-top:7px' }, btns) : null,
  ].filter(Boolean));
}

const ID_METHOD = {
  called_old_number: 'Called the phone number from BEFORE the change',
  emailed_old_address: 'Emailed the address from BEFORE the change',
  documents: 'Documents (bank letter, voided check, ID)',
  video_call: 'Video call with the owner',
  other: 'Other (say what in the note)',
};

/** Identity check (bl_health_0713): verified = it is the carrier, the hold lifts once no other check is open;
 *  fraud = the hold stays and staff issue the Critical "Fraud & identity" item next. Never confirm on the NEW details. */
/** bl_health_0715 — LoadBoot Protected: log the call before any restriction / suspension / deactivation.
 *  The carrier is emailed the 72-hour window; cc_health_action refuses those steps until the window has ended. */
export function openProtectedCall(q, onDone) {
  const reached = el('select', { class: 'cc-input' }, [
    el('option', { value: 'yes' }, 'Reached them — we spoke'),
    el('option', { value: 'no' }, 'Could not reach them — left a message'),
  ]);
  const note = el('textarea', { class: 'cc-input', rows: '4', placeholder: 'What needs attention, in plain words. The carrier reads this in the email (at least 15 characters).' });
  const what = el('div', { style: 'background:#eff6ff;border:1px solid #bfdbfe;border-radius:12px;padding:10px 12px;font-size:.84rem;color:#1e3a8a;line-height:1.5' }, [
    el('b', null, 'LoadBoot Protected'),
    el('div', { style: 'margin-top:3px' }, 'This carrier earned Protected (rating 400+ for 90 days, verified phone). Call the verified number shown on the row before any booking limit. Saving starts a 72-hour window: the carrier is emailed, and restriction, suspension or deactivation can be approved only after it ends. Holds and zero-tolerance items are not covered.'),
  ]);
  const err = el('div', { class: 'cc-sub', style: 'color:#dc2626;min-height:18px' });
  const go = el('button', { class: 'lb-btn lb-btn-primary', onClick: async (ev) => {
    const b = ev.currentTarget; const n = note.value.trim();
    if (n.length < 15) { err.textContent = 'Write what needs attention (at least 15 characters).'; return; }
    b.disabled = true; b.textContent = 'Working…';
    try {
      const res = await healthProtectedCall(q.org_id, reached.value === 'yes', n);
      dw.close();
      toast('Call logged — window ends ' + fmtDateTime(res && res.window_ends) + ' · carrier emailed', 'success');
      onDone && onDone();
    } catch (e) { err.textContent = humanizeError(e); b.disabled = false; b.textContent = 'Log call'; }
  } }, 'Log call');
  const dw = openDrawer('Protected call', el('div', { class: 'cc-form' }, [
    what,
    el('label', { class: 'cc-sub', style: 'font-weight:700;margin-top:12px;display:block' }, 'Did you reach them?'), reached,
    el('label', { class: 'cc-sub', style: 'font-weight:700;margin-top:10px;display:block' }, 'What needs attention (the carrier reads this)'), note, err,
    el('div', { style: 'display:flex;gap:8px;margin-top:10px;flex-wrap:wrap' }, [go, el('button', { class: 'lb-btn', onClick: () => dw.close() }, 'Cancel')]),
  ]), { size: 'sm', subtitle: (q.carrier ? q.carrier + ' · ' : '') + 'Carrier Health Policy · audit-logged' });
}

export function openIdentityDecide(q, onDone) {
  const dec = el('select', { class: 'cc-input' }, [
    el('option', { value: 'verified' }, 'Verified — it is really this carrier (lift the hold)'),
    el('option', { value: 'fraud' }, 'Not the carrier / fraud — keep the hold'),
  ]);
  const how = el('select', { class: 'cc-input' }, Object.keys(ID_METHOD).map((k) => el('option', { value: k }, ID_METHOD[k])));
  const note = el('textarea', { class: 'cc-input', rows: '3', placeholder: 'What you checked and who confirmed it (at least 15 characters). Internal — the carrier does not read this.' });
  const what = el('div', { style: 'background:#fff7ed;border:1px solid #fed7aa;border-radius:12px;padding:10px 12px;font-size:.84rem;color:#7c2d12;line-height:1.5' }, [
    el('b', null, q.title || 'Identity check'), q.detail ? el('div', { style: 'margin-top:3px' }, q.detail) : null,
    el('div', { style: 'margin-top:6px' }, 'Confirm on the details from BEFORE the change (the old FMCSA phone or email, the verified bank), never on the new ones — a hijacker controls the new ones.'),
  ].filter(Boolean));
  const err = el('div', { class: 'cc-sub', style: 'color:#dc2626;min-height:18px' });
  const go = el('button', { class: 'lb-btn lb-btn-primary', onClick: async (ev) => {
    const b = ev.currentTarget; const n = note.value.trim();
    if (n.length < 15) { err.textContent = 'Write what you checked (at least 15 characters).'; return; }
    b.disabled = true; b.textContent = 'Working…';
    try {
      const res = await healthIdentityDecide(q.ref, dec.value, how.value, n);
      dw.close();
      toast(dec.value === 'fraud' ? 'Hold kept. Next: issue the Critical "Fraud & identity" item from Carrier 360 → Issue item.'
        : (res && res.hold_lifted ? 'Verified — hold lifted, carrier emailed' : 'Verified — ' + (res && res.still_open ? res.still_open + ' other check(s) still open' : 'no hold was running')), 'success');
      onDone && onDone();
    } catch (e) { err.textContent = humanizeError(e); b.disabled = false; b.textContent = 'Save decision'; }
  } }, 'Save decision');
  const dw = openDrawer('Identity check', el('div', { class: 'cc-form' }, [
    what,
    el('label', { class: 'cc-sub', style: 'font-weight:700;margin-top:12px;display:block' }, 'Decision'), dec,
    el('label', { class: 'cc-sub', style: 'font-weight:700;margin-top:10px;display:block' }, 'How you checked'), how,
    el('label', { class: 'cc-sub', style: 'font-weight:700;margin-top:10px;display:block' }, 'Note (internal)'), note, err,
    el('div', { style: 'display:flex;gap:8px;margin-top:10px;flex-wrap:wrap' }, [go, el('button', { class: 'lb-btn', onClick: () => dw.close() }, 'Cancel')]),
  ]), { size: 'sm', subtitle: (q.carrier ? q.carrier + ' · ' : '') + 'Carrier Health Policy · audit-logged' });
}

const STEP = {
  cure: ['Start a cure period', 'No limits. The carrier gets 10 loads or 60 days to bring the metric back to target. Starts now.'],
  restricted: ['Restrict booking', 'No high-value, hazmat or premium direct loads; at most 2 active loads. Starts after 7 days notice. A LoadBoot Protected carrier must be called first (queue → Log call) and given 72 hours.'],
  suspended: ['Suspend booking', 'No new bookings for at least 7 days and until a plan of action is accepted (accepting it lifts the suspension by itself, never before day 7). Loads in transit finish and are paid. Starts after 72 hours notice.'],
  deactivated: ['Deactivate the account', 'Closed by a person. 30 days notice for performance; immediate after an upheld zero-tolerance item. The carrier can appeal for 90 days.'],
};

/** The step drawer: level select, what it does, reason (carrier reads it), confirm. */
export function openStep(orgId, onDone, preset, presetReason) {
  const sel = el('select', { class: 'cc-input' }, Object.keys(STEP).map((k) => el('option', { value: k, selected: k === preset ? 'selected' : null }, STEP[k][0])));
  const what = el('div', { style: 'background:#fffbeb;border:1px solid #fde68a;border-radius:12px;padding:10px 12px;font-size:.84rem;color:#78350f;margin-top:10px;line-height:1.5' });
  const paint = () => { what.textContent = STEP[sel.value][1] + ' The carrier is emailed (and texted) with your reason.'; };
  sel.onchange = paint; paint();
  const why = el('textarea', { class: 'cc-input', rows: '4', placeholder: 'The specific reason — which items or metrics, which loads. The carrier reads these words (at least 15 characters).' });
  if (presetReason) why.value = presetReason;
  const err = el('div', { class: 'cc-sub', style: 'color:#dc2626;min-height:18px' });
  const go = el('button', { class: 'lb-btn lb-btn-primary', onClick: async (ev) => {
    const b = ev.currentTarget; const r = why.value.trim();
    if (r.length < 15) { err.textContent = 'Write the specific reason (at least 15 characters).'; return; }
    if (sel.value === 'deactivated' && !confirm('Deactivate this carrier? This is the last step of the ladder.')) return;
    b.disabled = true; b.textContent = 'Working…';
    try {
      const res = await healthAction(orgId, sel.value, r, null);
      dw.close();
      toast(STEP[sel.value][0] + (res && res.effective_at && new Date(res.effective_at) > new Date() ? ' — starts ' + fmtDateTime(res.effective_at) : ' — active now') + ' · carrier notified', 'success');
      onDone && onDone();
    } catch (e) { err.textContent = humanizeError(e); b.disabled = false; b.textContent = 'Confirm step'; }
  } }, 'Confirm step');
  const dw = openDrawer('Ladder step', el('div', { class: 'cc-form' }, [
    el('label', { class: 'cc-sub', style: 'font-weight:700' }, 'Step'), sel, what,
    el('label', { class: 'cc-sub', style: 'font-weight:700;margin-top:12px;display:block' }, 'Reason (the carrier reads this)'), why, err,
    el('div', { style: 'display:flex;gap:8px;margin-top:10px;flex-wrap:wrap' }, [go, el('button', { class: 'lb-btn', onClick: () => dw.close() }, 'Cancel')]),
  ]), { size: 'sm', subtitle: 'Carrier Health Policy · audit-logged' });
}

/** Issue an item from the published policy. trips: [{id, origin, destination, status, delivered_at, scheduled_delivery}] */
export async function openIssueItem(orgId, trips, onDone) {
  let rows = []; try { rows = (await healthPolicyRows()) || []; } catch (e) { toast(humanizeError(e), 'error'); return; }
  const SEV = { critical: 'Zero tolerance', high: 'High', medium: 'Medium', low: 'Low' };
  const sel = el('select', { class: 'cc-input' }, rows.map((r) => el('option', { value: r.key }, (SEV[r.severity] || r.severity) + (r.points ? ' −' + r.points : '') + ' · ' + r.title)));
  const desc = el('div', { class: 'cc-sub', style: 'margin-top:6px;line-height:1.5' });
  const tripLbl = el('label', { class: 'cc-sub', style: 'font-weight:700;margin-top:12px;display:block' }, 'Load (required for this item)');
  const tripSel = el('select', { class: 'cc-input' }, [el('option', { value: '' }, trips && trips.length ? 'Choose the load' : 'No recent loads on this carrier')].concat((trips || []).map((t) =>
    el('option', { value: t.id }, 'Load ' + String(t.id).slice(0, 8).toUpperCase() + (t.origin ? ' · ' + t.origin + ' → ' + (t.destination || '?') : '') + ' · ' + String(t.status || '').replace(/_/g, ' ') + (t.delivered_at || t.scheduled_delivery ? ' · ' + String(t.delivered_at || t.scheduled_delivery).slice(0, 10) : '')))));
  const paint = () => {
    const r = rows.find((x) => x.key === sel.value) || {};
    desc.textContent = (r.description || '') + (r.severity === 'critical' ? ' Zero tolerance: rating goes to 0 and booking is held until a person decides (the carrier has 72 hours to respond).' : ' A repeat within 180 days steps up one level.');
    tripLbl.style.display = tripSel.style.display = r.needs_trip ? '' : 'none';
  };
  sel.onchange = paint; paint();
  const note = el('textarea', { class: 'cc-input', rows: '4', placeholder: 'What happened — date, load, what the carrier did, what shows it. The carrier reads these exact words.' });
  const err = el('div', { class: 'cc-sub', style: 'color:#dc2626;min-height:18px' });
  const go = el('button', { class: 'lb-btn lb-btn-primary', onClick: async (ev) => {
    const b = ev.currentTarget; const r = rows.find((x) => x.key === sel.value) || {};
    if (r.needs_trip && !tripSel.value) { err.textContent = 'Choose the load this happened on.'; return; }
    if (note.value.trim().length < 10) { err.textContent = 'Describe what happened.'; return; }
    if (r.severity === 'critical' && !confirm('Zero-tolerance item: rating 0 and booking held right away. Issue it?')) return;
    b.disabled = true; b.textContent = 'Issuing…';
    try {
      const res = await healthIssue(orgId, sel.value, r.needs_trip ? tripSel.value : null, note.value.trim(), {});
      dw.close();
      toast('Issued · ' + (res && res.severity ? (SEV[res.severity] || res.severity) : '') + (res && res.points ? ' −' + res.points + ' points' : '') + ' · carrier emailed, 7 days to dispute', 'success');
      onDone && onDone();
    } catch (e) { err.textContent = humanizeError(e); b.disabled = false; b.textContent = 'Issue item'; }
  } }, 'Issue item');
  const dw = openDrawer('Issue an Account Health item', el('div', { class: 'cc-form' }, [
    el('label', { class: 'cc-sub', style: 'font-weight:700' }, 'Policy rule'), sel, desc, tripLbl, tripSel,
    el('label', { class: 'cc-sub', style: 'font-weight:700;margin-top:12px;display:block' }, 'What happened (the carrier reads this)'), note, err,
    el('div', { style: 'display:flex;gap:8px;margin-top:10px;flex-wrap:wrap' }, [go, el('button', { class: 'lb-btn', onClick: () => dw.close() }, 'Cancel')]),
  ]), { subtitle: 'Only rules in the published Carrier Health Policy · performance items are added by the weekly check' });
}

/** Ladder steps on this carrier (health_actions rows) with Lift / Cancel. */
export function actionsList(actions, onDone) {
  const live = (actions || []).filter((a) => ['proposed', 'approved', 'active'].includes(a.status) && ['cure', 'restricted', 'suspended', 'deactivated', 'critical_hold'].includes(a.level));
  if (!live.length) return null;
  return el('div', { style: 'margin-top:10px' }, [
    el('div', { style: 'font-weight:700' }, 'Ladder steps'),
    ...live.map((a) => el('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:6px 0;border-bottom:1px solid #eef2f7' }, [
      pill(String(a.level).replace('_', ' '), '#7c2d12', '#ffedd5'), pill(a.status, '#334155', '#f1f5f9'),
      el('span', { class: 'cc-sub' }, [a.effective_at ? 'from ' + fmtDateTime(a.effective_at) : null, a.ends_at ? 'until ' + fmtDateTime(a.ends_at) : null, a.facts && a.facts.reason ? a.facts.reason : null].filter(Boolean).join(' · ')),
      canActHealth() && a.level !== 'critical_hold' ? el('button', { class: 'lb-btn lb-btn-sm lb-btn-secondary', style: 'margin-left:auto', onClick: async (ev) => {
        const b = ev.currentTarget;
        const why = await askReason(a.status === 'active' ? 'Lift this step' : 'Cancel this step', { placeholder: 'Why (at least 10 characters). The carrier is emailed.' });
        if (!why) return;
        run(b, () => healthActionLift(a.id, why), 'Done — carrier emailed', onDone);
      } }, a.status === 'active' ? 'Lift' : 'Cancel') : null,
    ].filter(Boolean))),
  ]);
}

export function mountQueue(host, queue, onDone, opts = {}) {
  mount(host, (queue || []).length ? el('div', null, queue.map((q) => queueRow(q, onDone, opts))) : el('div', { class: 'cc-sub' }, opts.empty || 'Nothing waiting.'));
}
