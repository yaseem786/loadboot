// lb-cdn-bump 2026-08-15: force fresh Netlify blob upload (corrupt-deploy recovery) — no code changes.
import { attachAddressSuggest } from '../shared/addr-suggest.js';
// W-9 tax setup — Amazon Seller Central-style guided interview + completed-form print.
// Records via cc_carrier_submit_w9 (compliance requirement 'w9' -> pending -> Command
// Center approves). TIN is stored server-side (app_private, RPC-gated) and masked in notes.
import { carrierSubmitW9 } from '../shared/api.js';

const REF = 'LB-W9';
const CLASSES = ['Individual / sole proprietor', 'C Corporation', 'S Corporation', 'Partnership', 'Trust / estate', 'Limited liability company (LLC)'];

function today() { return new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }); }

// ---- Completed W-9 print ----
export function printExecutedW9(o) {
  o = Object.assign({}, o || {});
  // The broker portal (partner/app.js openBrokerW9) stores its W-9 under different keys
  // (city / signer / business) and short class labels ('LLC', 'C corporation'). Read both
  // shapes so a broker's executed W-9 does not print blank boxes in Command Center.
  if (!o.city_state_zip) o.city_state_zip = o.city || o.csz || '';
  if (!o.signer_name) o.signer_name = o.signer || '';
  if (!o.business_name) o.business_name = o.business || '';
  // Every value below lands in a window that shares the opener's origin (CC or portal);
  // a submitted name must never be able to inject markup there.
  const esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); };
  ['name', 'business_name', 'address', 'city_state_zip', 'signer_name', 'signed_date', 'date', 'ref', 'llc_class', 'tin_last4'].forEach(function (k) { if (o[k] != null) o[k] = esc(o[k]); });
  const w = window.open('', '_blank');
  if (!w) { alert('Allow pop-ups to download your W-9.'); return; }
  const normCls = function (s) { return String(s || '').toLowerCase().replace(/[^a-z]/g, ''); };
  const rawCls = normCls(o.classification);
  const cls = CLASSES.find(function (c) { return normCls(c) === rawCls || (rawCls === 'llc' && c.indexOf('(LLC)') >= 0); }) || '';
  const llc = o.llc_class ? ' (' + o.llc_class + ')' : '';
  const tin = (o.tin || '').replace(/\D/g, '');
  const tinDisp = tin ? tin.replace(/(\d{2})(\d{0,7}).*/, function (m, a, b) { return a + (b ? '-' + b : ''); }) : (o.tin_last4 ? '**-***' + o.tin_last4 : '');
  const stamp = o.approved ? 'COMPLETED · CC APPROVED' : 'COMPLETED';
  const box = function (label, checked) { return '<span style="display:inline-block;margin:2px 10px 2px 0;font-size:.78rem"><span style="display:inline-block;width:13px;height:13px;border:1.5px solid #0f1e36;border-radius:3px;text-align:center;line-height:12px;margin-right:5px;font-weight:800;color:#0b1b33">' + (checked ? '✓' : '') + '</span>' + label + '</span>'; };
  w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>Form W-9 (Request for Taxpayer ID)</title>'
    + '<style>*{font-family:Inter,system-ui,Arial,sans-serif;box-sizing:border-box}body{margin:0;color:#0f1e36;padding:28px;max-width:820px;margin:0 auto}'
    + '.lh{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #0b1b33;padding-bottom:12px}.lh img{height:26px}.meta{text-align:right;font-size:.7rem;color:#51617a;line-height:1.6}'
    + 'h1{text-align:center;font-size:1.3rem;margin:14px 0 2px}.ref{text-align:center;font-size:.72rem;color:var(--lbc-x-ink3,#94a3b8);margin-bottom:14px}'
    + '.fld{border:1px solid #dbe4ef;border-radius:9px;padding:9px 12px;margin:7px 0}.k{font-size:.64rem;text-transform:uppercase;letter-spacing:.05em;color:var(--lbc-x-ink3,#94a3b8);font-weight:800;display:block;margin-bottom:2px}.v{font-size:.95rem;color:#0b1b33;font-weight:600}'
    + '.two{display:grid;grid-template-columns:1fr 1fr;gap:8px}'
    + '.cert{font-size:.72rem;color:#334155;line-height:1.55;border-top:1px solid #eaf0f7;margin-top:12px;padding-top:10px}'
    + '.sb{display:grid;grid-template-columns:1.4fr 1fr;gap:24px;margin-top:16px;border-top:2px solid #eaf0f7;padding-top:14px}'
    + '.lbl{font-size:.66rem;text-transform:uppercase;color:var(--lbc-x-ink3,#94a3b8);font-weight:800}.line{border-bottom:1.5px solid #0f1e36;min-height:30px;font-family:cursive;font-size:1.35rem;color:#0b1b33;padding:2px}'
    + '.m{font-size:.7rem;color:#51617a;margin-top:5px}.stamp{border:3px solid #12a150;color:#12a150;font-weight:800;display:inline-block;padding:5px 12px;border-radius:8px;transform:rotate(-8deg);letter-spacing:.08em;margin-top:14px}</style></head><body>'
    + '<div class="lh"><img src="/logo-full.png" alt="LoadBoot"><div class="meta">Form W-9 · Ref ' + (o.ref || REF) + '<br>Request for Taxpayer Identification Number &amp; Certification</div></div>'
    + '<h1>Form W-9</h1><div class="ref">Substitute W-9 · furnished to LoadBoot as payer · retained on file</div>'
    + '<div class="fld"><span class="k">1 · Name (as shown on your income tax return)</span><span class="v">' + (o.name || o.signer_name || '') + '</span></div>'
    + '<div class="fld"><span class="k">2 · Business name / disregarded entity (if different)</span><span class="v">' + (o.business_name || '—') + '</span></div>'
    + '<div class="fld"><span class="k">3 · Federal tax classification</span><div style="margin-top:4px">'
    + CLASSES.map(function (c) { return box(c, cls === c); }).join('') + (llc ? '<div style="font-size:.75rem;margin-top:4px;color:#334155">LLC tax classification' + llc + '</div>' : '') + '</div></div>'
    + '<div class="two"><div class="fld"><span class="k">5 · Address</span><span class="v">' + (o.address || '') + '</span></div>'
    + '<div class="fld"><span class="k">6 · City, State, ZIP</span><span class="v">' + (o.city_state_zip || '') + '</span></div></div>'
    + '<div class="fld"><span class="k">Part I · Taxpayer Identification Number (TIN)</span><span class="v" style="letter-spacing:.12em">' + (tinDisp || '—') + '</span></div>'
    + '<div class="cert"><b>Part II — Certification.</b> Under penalties of perjury, I certify that: (1) the number shown on this form is my correct taxpayer identification number; (2) I am not subject to backup withholding; (3) I am a U.S. person; and (4) any FATCA code entered is correct. Consent to electronic signature (ESIGN/UETA) recorded.</div>'
    + '<div class="sb"><div><div class="lbl">Signature of U.S. person</div><div class="line">' + (o.signer_name || '') + '</div><div class="m">e-signed · timestamp recorded</div></div>'
    + '<div><div class="lbl">Date</div><div class="line" style="font-size:.95rem;font-family:Inter">' + (o.signed_date || o.date || today()) + '</div></div></div>'
    + '<div style="text-align:center"><span class="stamp">' + stamp + '</span></div>'
    + '</body></html>');
  w.document.close();
  setTimeout(function () { try { w.focus(); w.print(); } catch (e) {} }, 400);
}

// ---- Guided wizard ----
export function openW9Wizard(ctx, opts, onDone) {
  opts = opts || {};
  const mk = function (tag, css, txt) { const e = document.createElement(tag); if (css) e.style.cssText = css; if (txt != null) e.textContent = txt; return e; };
  const inCss = 'width:100%;border:1px solid #eaf0f7;border-radius:11px;padding:11px 12px;font-size:.94rem;background:#fafcff;margin-top:3px';
  const lblCss = 'font-size:.72rem;color:#51617a;font-weight:700;display:block;margin-top:11px';
  // Who the IRS treats as the taxpayer. Everything on Line 1, Line 2 and the tax box is
  // DERIVED from this — see the note above openW9Wizard.
  const state = { who: '', name: '', business: '', cls: '', llc: '', address: '', csz: '', tin: '' };
  let COMPANY = String(opts.carrier || '').trim();
  // The legal owner name is collected at onboarding (bl_ob_0224) precisely so this form
  // knows who Line 1 is, and until now the form never asked for it. Best-effort: if it is
  // not on file the field is simply empty and the carrier types it.
  let OWNER = String(opts.owner || '').trim();
  if (!OWNER || !COMPANY) {
    import('../shared/api.js')
      .then(function (m) { return m.pocketGetProfile(); })
      .then(function (pr) {
        if (!pr) return;
        const o = String(pr.legal_owner_name || '').trim();
        const c = String(pr.company || '').trim();
        let changed = false;
        if (o && !OWNER) { OWNER = o; changed = true; }
        if (c && !COMPANY) { COMPANY = c; changed = true; }
        if (changed && step <= 2) render();
      })
      .catch(function () {});
  }
  const COMPANYISH = /(^|[^a-z])(llc|l\.l\.c|pllc|inc\.?|incorporated|corp\.?|corporation|ltd\.?|limited|company|lp|llp|trucking|transport|transportation|logistics|freight|carriers?|express|hauling|haulers?|enterprises?|holdings|group)([^a-z]|$)/i;
  // Two letters and five digits is not enough: "hazel green 35750" satisfies that with
  // the "en" of "green", which is exactly the address we had to reject by hand. Match a
  // standalone USPS state code. Mirrors app_private.has_us_state_zip (bl_w9_0236).
  const US_STATE_ZIP = /(^|[^A-Za-z])(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC|PR|VI|GU|AS|MP)[ ,]+\d{5}([^0-9]|$)/i;

  const root = mk('div');
  // progress
  const bar = mk('div', 'display:flex;gap:6px;margin-bottom:14px');
  const dots = []; for (let i = 0; i < 5; i++) { const d = mk('i', 'height:5px;flex:1;border-radius:99px;background:#e2e8f0'); bar.appendChild(d); dots.push(d); }
  const body = mk('div');
  const msg = mk('div', 'color:#e0304a;font-size:.8rem;min-height:1em;margin-top:8px');
  root.appendChild(bar); root.appendChild(body); root.appendChild(msg);

  let step = 1; let close;
  // 2026-08 audit: draft persistence — an accidental backdrop tap used to lose all 5 steps.
  try { const _d9 = JSON.parse(sessionStorage.getItem('lb_w9_draft') || 'null'); if (_d9 && _d9.state) { for (var _k9 in _d9.state) { if (Object.prototype.hasOwnProperty.call(state, _k9) && _d9.state[_k9]) state[_k9] = _d9.state[_k9]; } if (_d9.step >= 1 && _d9.step <= 5) step = _d9.step; } } catch (_) {}
  const setDots = function () { dots.forEach(function (d, i) { d.style.background = i < step ? '#0883F7' : 'var(--lbc-x-ink,#e2e8f0)'; }); };
  const btnRow = function (backTo, nextFn, nextLabel) {
    const row = mk('div', 'display:flex;gap:8px;margin-top:16px');
    if (backTo) { const b = mk('button', 'flex:1;background:#eef3fb;color:#0b1b33;border:0;border-radius:12px;padding:12px;font-weight:800;cursor:pointer', 'Back'); b.onclick = function () { step = backTo; render(); }; row.appendChild(b); }
    const n = mk('button', 'flex:2;background:linear-gradient(135deg,#0883F7,#0a6fd6);color:#fff;border:0;border-radius:12px;padding:12px;font-weight:800;cursor:pointer', nextLabel || 'Continue'); n.onclick = nextFn; row.appendChild(n);
    return row;
  };
  const head = function (t, s) { const h = mk('div', 'font-size:1.15rem;font-weight:800', t); const sub = mk('div', 'color:var(--lbc-x-ink3,#94a3b8);font-size:.8rem;margin:2px 0 4px', s); const wrap = mk('div'); wrap.appendChild(h); wrap.appendChild(sub); return wrap; };

  function render() {
    try { sessionStorage.setItem('lb_w9_draft', JSON.stringify({ step: step, state: state })); } catch (_) {}
    setDots(); body.innerHTML = ''; msg.textContent = '';
    if (step === 1) {
      // THE question. Ask it once, plainly, and derive Line 1 and the tax box from it.
      // Asking for a name first (pre-filled with the company) and the classification
      // second is what produced a contradictory W-9 from every carrier who tried.
      body.appendChild(head('Who does the IRS treat as the taxpayer?', 'Step 1 of 5 \u2014 get this right and the rest of the form fills itself in.'));
      const CHOICES = [
        ['me', 'Me, personally',
         'I am a sole proprietor, or a single-member LLC that has not elected corporate tax. My business income lands on my own tax return.',
         'Almost every single-truck owner-operator is this one.'],
        ['company', 'The company itself',
         'The company files its own tax return \u2014 an LLC taxed as a C or S corporation, a corporation, or a partnership.',
         'You would have an IRS election letter for this.'],
      ];
      const pickHost = mk('div', 'display:grid;gap:9px;margin-top:6px');
      const drawPick = function () {
        pickHost.innerHTML = '';
        CHOICES.forEach(function (c) {
          const on = state.who === c[0];
          const b = mk('button', 'text-align:left;cursor:pointer;border-radius:13px;padding:13px 15px;width:100%;'
            + (on ? 'background:#eef6ff;border:2px solid #0883F7' : 'background:#fafcff;border:2px solid #eaf0f7'));
          b.appendChild(mk('div', 'font-weight:800;font-size:.96rem;color:#0b1b33', (on ? '\u2713 ' : '') + c[1]));
          b.appendChild(mk('div', 'font-size:.79rem;color:#51617a;line-height:1.55;margin-top:3px', c[2]));
          b.appendChild(mk('div', 'font-size:.74rem;color:var(--lbc-x-link,#0883F7);font-weight:700;margin-top:4px', c[3]));
          b.onclick = function () { state.who = c[0]; drawPick(); };
          pickHost.appendChild(b);
        });
      };
      drawPick();
      body.appendChild(pickHost);
      body.appendChild(mk('div', 'background:#f0f7ff;border:1px solid #d6e8ff;border-radius:11px;padding:10px 12px;font-size:.78rem;line-height:1.55;color:#2b5f93;margin-top:10px',
        'Not sure? Having an LLC does not by itself put the company on this form. What matters is whether the company files its own tax return. If your business income shows up on your personal return, pick the first one.'));
      body.appendChild(btnRow(0, function () {
        if (!state.who) { msg.textContent = 'Pick one so we can fill the form in correctly.'; return; }
        // Derive the classification now; step 2 only confirms the names.
        if (state.who === 'me') {
          state.cls = 'Individual / sole proprietor';
          state.llc = '';
          if (!state.name || state.name === COMPANY) state.name = OWNER || '';
          if (!state.business) state.business = COMPANY;
        } else {
          if (state.cls === 'Individual / sole proprietor') state.cls = '';
          if (!state.name || state.name === OWNER) state.name = COMPANY;
        }
        step = 2; render();
      }));
    } else if (step === 2) {
      if (state.who === 'me') {
        body.appendChild(head('Your name goes on Line 1', 'Step 2 of 5 \u2014 this is the line that gets it rejected.'));
        body.appendChild(mk('div', 'background:#effaf3;border:1px solid #b7e4c7;border-radius:11px;padding:10px 12px;font-size:.79rem;line-height:1.6;color:#166534;margin-top:4px',
          'Because your business income goes on your own tax return, the IRS wants YOU on Line 1'
          + (COMPANY ? ' and ' + COMPANY + ' on Line 2' : '')
          + '. Putting the company on Line 1 with \u201cIndividual / sole proprietor\u201d ticked is the single most common reason a W-9 comes back.'));
        const l1 = mk('label', lblCss, 'Line 1 \u2014 your legal name, exactly as on your tax return');
        const nm = mk('input', inCss); nm.value = state.name; nm.placeholder = OWNER || 'Your full legal name';
        const l2 = mk('label', lblCss, 'Line 2 \u2014 business name / DBA');
        const bz = mk('input', inCss); bz.value = state.business || COMPANY; bz.placeholder = COMPANY || 'Optional';
        body.appendChild(l1); body.appendChild(nm); body.appendChild(l2); body.appendChild(bz);
        body.appendChild(mk('div', 'font-size:.75rem;color:var(--lbc-x-ink3,#94a3b8);margin-top:8px', 'Tax classification: Individual / sole proprietor \u2014 set for you from your last answer.'));
        body.appendChild(btnRow(1, function () {
          const v = nm.value.trim();
          if (v.length < 3) { msg.textContent = 'Enter your own legal name.'; return; }
          if (COMPANYISH.test(v) || (COMPANY && v.toLowerCase() === COMPANY.toLowerCase())) {
            msg.textContent = 'That looks like the company name. Line 1 has to be the person \u2014 put ' + (COMPANY || 'the company') + ' on Line 2 instead.';
            return;
          }
          state.name = v; state.business = bz.value.trim();
          state.cls = 'Individual / sole proprietor'; state.llc = '';
          step = 3; render();
        }));
      } else {
        body.appendChild(head('The company goes on Line 1', 'Step 2 of 5 \u2014 name and how the IRS taxes it.'));
        const l1 = mk('label', lblCss, 'Line 1 \u2014 the company\u2019s legal name');
        const nm = mk('input', inCss); nm.value = state.name || COMPANY; nm.placeholder = COMPANY || 'Company legal name';
        const l2 = mk('label', lblCss, 'Line 2 \u2014 DBA (only if you trade under a different name)');
        const bz = mk('input', inCss); bz.value = state.business; bz.placeholder = 'Optional';
        const l3 = mk('label', lblCss, 'How does the IRS tax the company?');
        const sel = mk('select', inCss);
        // A placeholder option needs an explicit empty value. mk() only sets textContent,
        // and an <option> with no value attribute reports its TEXT as .value — so this
        // read back as the literal string 'Select\u2026', which is truthy, which killed the
        // `if (!sel.value)` guard below and let the placeholder be saved as a real answer.
        // (Found 30 Aug 2026: a live carrier's W-9 was stored with llc_class = 'Select\u2026'.)
        var _ph1 = mk('option', '', 'Select\u2026'); _ph1.value = ''; sel.appendChild(_ph1);
        // Deliberately no "Individual / sole proprietor" here — that answer belongs to the
        // other path, and offering it is exactly how the contradiction got made.
        ['Limited liability company (LLC)', 'C Corporation', 'S Corporation', 'Partnership', 'Trust / estate'].forEach(function (c) {
          const o = mk('option', '', c); o.value = c; if (state.cls === c) o.selected = true; sel.appendChild(o);
        });
        const llcWrap = mk('div', String(state.cls).indexOf('LLC') >= 0 ? '' : 'display:none');
        const ll = mk('label', lblCss, 'LLC tax classification \u2014 the letter on your IRS election letter');
        const lsel = mk('select', inCss);
        var _ph2 = mk('option', '', 'Select\u2026'); _ph2.value = ''; lsel.appendChild(_ph2);
        ['C = C corporation', 'S = S corporation', 'P = Partnership'].forEach(function (x) {
          const o = mk('option', '', x); o.value = x; if (state.llc === x) o.selected = true; lsel.appendChild(o);
        });
        llcWrap.appendChild(ll); llcWrap.appendChild(lsel);
        const HINTS = {
          'Limited liability company (LLC)': 'An LLC that elected to be taxed as a corporation or partnership. Pick the letter below \u2014 it is on the IRS letter that confirmed the election. If your LLC never made an election, go back a step: you are the taxpayer, not the company.',
          'C Corporation': 'The company files its own Form 1120. Rare for small carriers.',
          'S Corporation': 'The company elected S-corp status on Form 2553 \u2014 common once a fleet pays the owner a salary.',
          'Partnership': 'Two or more owners share the business and its profits.',
          'Trust / estate': 'Only if the business is owned by a trust or an estate.',
        };
        const hint = mk('div', 'background:#f0f7ff;border:1px solid #d6e8ff;border-radius:11px;padding:10px 12px;font-size:.78rem;line-height:1.55;color:#2b5f93;margin-top:8px',
          'Pick the one your accountant filed. It is on your last business tax return.');
        const setHint = function () { if (HINTS[sel.value]) hint.textContent = HINTS[sel.value]; };
        if (state.cls) setHint();
        sel.onchange = function () { llcWrap.style.display = sel.value.indexOf('LLC') >= 0 ? '' : 'none'; setHint(); };
        body.appendChild(l1); body.appendChild(nm); body.appendChild(l2); body.appendChild(bz);
        body.appendChild(l3); body.appendChild(sel); body.appendChild(hint); body.appendChild(llcWrap);
        body.appendChild(btnRow(1, function () {
          if (nm.value.trim().length < 2) { msg.textContent = 'Enter the company\u2019s legal name.'; return; }
          if (!sel.value) { msg.textContent = 'Pick how the IRS taxes the company.'; return; }
          if (sel.value.indexOf('LLC') >= 0 && !lsel.value) { msg.textContent = 'Pick the LLC tax letter \u2014 C, S or P.'; return; }
          state.name = nm.value.trim(); state.business = bz.value.trim();
          state.cls = sel.value; state.llc = sel.value.indexOf('LLC') >= 0 ? lsel.value : '';
          step = 3; render();
        }));
      }
    } else if (step === 3) {
      body.appendChild(head('Address', 'Step 3 of 5 — Where the IRS should mail correspondence.'));
      const l1 = mk('label', lblCss, 'Street address'); const a = mk('input', inCss); a.value = state.address; a.placeholder = '1200 Trucker Way';
      const l2 = mk('label', lblCss, 'City, State, ZIP'); const cz = mk('input', inCss); cz.value = state.csz; cz.placeholder = 'Dallas, TX 75201';
      body.appendChild(l1); body.appendChild(a); body.appendChild(l2); body.appendChild(cz);
      try { attachAddressSuggest(a, { onPick: function (r) { a.value = r.street; if (r.tail) cz.value = r.tail; } }); } catch (_) {}
      body.appendChild(btnRow(2, function () {
        if (a.value.trim().length < 3) { msg.textContent = 'Enter your street address.'; return; }
        // "hazel green 35750" got through once and had to be rejected by hand. The state is
        // the part people drop, so name it rather than just refusing the form.
        if (!US_STATE_ZIP.test(cz.value.trim())) {
          msg.textContent = 'City, state and ZIP \u2014 e.g. "Hazel Green, AL 35750". The two-letter state is the bit that usually gets missed.';
          return;
        }
        state.address = a.value.trim(); state.csz = cz.value.trim(); step = 4; render();
      }));
    } else if (step === 4) {
      const personal = state.who === 'me';
      body.appendChild(head('Taxpayer ID (TIN)', 'Step 4 of 5 — ' + (personal ? 'the number this income is reported under — yours.' : 'the company’s own federal tax ID.')));
      const l = mk('label', lblCss, personal ? 'Your SSN — or your EIN if you hold one as a sole proprietor' : 'The company’s EIN');
      const t = mk('input', inCss); t.value = state.tin; t.placeholder = personal ? '123-45-6789' : '12-3456789'; t.setAttribute('inputmode', 'numeric');
      const tinWhy = mk('div', 'font-size:.78rem;color:#51617a;line-height:1.55;margin-top:6px', personal
        ? 'It has to be the number this income is reported under. If you hold an EIN as a sole proprietor either works — the IRS prefers your SSN.'
        : 'Nine digits, from the IRS letter that issued it — not your personal SSN, since you told us the company is the taxpayer.');
      const lock = mk('div', 'font-size:.72rem;color:#12a150;font-weight:700;margin-top:8px', '🔒 Stored securely & masked — only the last 4 digits appear in review; the full number is used solely for your W-9.');
      body.appendChild(l); body.appendChild(t); body.appendChild(tinWhy); body.appendChild(lock);
      body.appendChild(btnRow(3, function () { const digits = t.value.replace(/\D/g, ''); if (digits.length !== 9) { msg.textContent = 'Enter a valid 9-digit EIN or SSN.'; return; } state.tin = t.value.trim(); step = 5; render(); }));
    } else if (step === 5) {
      body.appendChild(head('Certify & sign', 'Step 5 of 5 — Review, certify, and e-sign (IRS W-9 certification).'));
      const rev = mk('div', 'background:#f7fbff;border:1px solid #d6e8ff;border-radius:12px;padding:11px;font-size:.82rem;line-height:1.8;margin-top:4px;color:#0f1e36');
      const digits = state.tin.replace(/\D/g, '');
      rev.innerHTML = '<div><b>Line 1 (taxpayer):</b> ' + state.name + '</div>'
        + (state.business ? '<div><b>Line 2 (business name):</b> ' + state.business + '</div>' : '')
        + '<div><b>Classification:</b> ' + state.cls + (state.llc ? ' (' + state.llc + ')' : '') + '</div>'
        + '<div><b>Address:</b> ' + state.address + ', ' + state.csz + '</div>'
        + '<div><b>TIN:</b> ' + (digits ? '\u2022\u2022\u2022\u2022\u2022\u2022' + digits.slice(-4) : '\u2014') + '</div>';
      body.appendChild(rev);
      body.appendChild(mk('div', 'font-size:.78rem;color:#51617a;line-height:1.6;margin-top:8px', state.who === 'me'
        ? 'Line 1 is you because your business income goes on your own tax return. That is what makes this W-9 acceptable.'
        : 'Line 1 is the company because the company files its own return under its own EIN.'));
      const c1w = mk('label', 'display:flex;gap:9px;align-items:flex-start;font-size:.8rem;margin:11px 0'); const c1 = mk('input'); c1.type = 'checkbox'; c1w.appendChild(c1); c1w.appendChild(mk('span', '', 'Under penalties of perjury, the TIN shown is correct, I am a U.S. person, and I am not subject to backup withholding.'));
      const c2w = mk('label', 'display:flex;gap:9px;align-items:flex-start;font-size:.8rem;margin:6px 0'); const c2 = mk('input'); c2.type = 'checkbox'; c2w.appendChild(c2); c2w.appendChild(mk('span', '', 'I consent to sign this W-9 electronically (ESIGN/UETA).'));
      const ls = mk('label', lblCss, 'Type your full legal name to sign'); const sig = mk('input', inCss + ';font-family:cursive;font-size:1.1rem'); sig.placeholder = 'Your full name';
      body.appendChild(c1w); body.appendChild(c2w); body.appendChild(ls); body.appendChild(sig);
      const btn = mk('button', 'width:100%;background:linear-gradient(135deg,#0883F7,#0a6fd6);color:#fff;border:0;border-radius:12px;padding:13px;font-weight:800;cursor:pointer;margin-top:14px', 'Sign & submit W-9');
      const back = mk('button', 'width:100%;background:#eef3fb;color:#0b1b33;border:0;border-radius:12px;padding:11px;font-weight:800;cursor:pointer;margin-top:8px', 'Back'); back.onclick = function () { step = 4; render(); };
      btn.onclick = async function () {
        if (!c1.checked || !c2.checked) { msg.textContent = 'Please certify both boxes.'; return; }
        if (sig.value.trim().length < 3) { msg.textContent = 'Type your full name to sign.'; return; }
        btn.disabled = true; btn.textContent = 'Submitting…';
        try {
          const res9 = await carrierSubmitW9({ name: state.name, business_name: state.business, classification: state.cls, llc_class: (state.cls.indexOf('LLC') >= 0 && state.llc !== 'Select\u2026') ? state.llc : '', address: state.address, city_state_zip: state.csz, tin: state.tin, signer_name: sig.value.trim(), signed_date: today(), ref: REF });
          if (close) close();
          if (ctx.toast) ctx.toast(res9 === 'valid' ? 'W-9 sent for review — your approved W-9 stays in force, nothing is on hold' : 'W-9 completed — sent to the Command Center for review');
          try { sessionStorage.removeItem('lb_w9_draft'); } catch (_) {}
          if (onDone) onDone();
        } catch (e) {
          btn.disabled = false; btn.textContent = 'Sign & submit W-9';
          // bl_w9_0235 refuses a self-contradicting W-9 server-side. Send them back to
          // the step that owns the problem instead of stranding them on the signature.
          const code = e && e.code;
          msg.textContent = (e && e.message) || 'Could not submit your W-9.';
          if (code === 'LB010' || code === 'LB013') { setTimeout(function () { step = 1; render(); msg.textContent = (e && e.message) || ''; }, 1600); }
          else if (code === 'LB011') { setTimeout(function () { step = 3; render(); msg.textContent = (e && e.message) || ''; }, 1600); }
          else if (code === 'LB012') { setTimeout(function () { step = 4; render(); msg.textContent = (e && e.message) || ''; }, 1600); }
        }
      };
      body.appendChild(btn); body.appendChild(back);
    }
  }
  render();
  close = ctx.openModal('W-9 tax setup', [root]);
}
