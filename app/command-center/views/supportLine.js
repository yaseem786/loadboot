// supportLine.js — CC → Team → "Support line" (bl_sp_0660): the control room for the Call Support Portal.
//   · THE LINE — on/off, how many agents may sit on the line at once, how many calls the main line takes at once,
//     how long an agent's screen rings before the call moves on. Calls beyond the seated agents go to Riley.
//   · WHO HAS THE PORTAL — staff who may sign in at /app/staff/, their live state, give / remove access.
//   · CALL RECORDS — every main-line call the portal saw: who took it (a person or Riley), the caller card,
//     the script answers the agent typed, the outcome. Click a row for the whole record.
//   · SCRIPTS — the word-for-word scripts agents follow (read here; editing is the next piece).
// Agents have no settings; everything is decided here. Data: cc_sp_overview (read), cc_sp_config_set /
// cc_sp_agent_set (write, audited). Scoped styles (sl-). Popups are openDrawer only. No alert/confirm/prompt.
import { el, mount } from '../../shared/ui/dom.js';
import { sectionHead, openDrawer, askConfirm } from '../../shared/ui/components.js';
import { ccSpOverview, ccSpConfigSet, ccSpAgentSet, ccSpDutySet, spTestCall } from '../../shared/api.js';
import { humanizeError, toast } from '../../shared/errors.js';

const STYLE_ID = 'sl-style';
function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const s = document.createElement('style'); s.id = STYLE_ID;
  s.textContent = [
    '.sl-grid{display:grid;grid-template-columns:1.15fr 1fr;gap:16px;margin-bottom:16px}',
    '.sl-card{background:#fff;border:1px solid var(--lb-border,#e2e8f0);border-radius:16px;box-shadow:0 1px 2px rgba(15,23,42,.06),0 1px 3px rgba(15,23,42,.10);padding:18px}',
    '.sl-card h3{font-size:.98rem;font-weight:800;margin:0 0 4px}',
    '.sl-card .sl-sub{color:var(--lb-muted,#64748b);font-size:.82rem;margin:0 0 14px}',
    '.sl-kpis{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px;margin-bottom:16px}',
    '.sl-kpi{background:#fff;border:1px solid var(--lb-border,#e2e8f0);border-radius:14px;padding:13px 15px}',
    '.sl-kpi b{display:block;font-size:1.45rem;font-weight:800;line-height:1.1}',
    '.sl-kpi span{font-size:.76rem;font-weight:700;color:var(--lb-muted,#64748b)}',
    '.sl-set{display:flex;align-items:center;gap:14px;padding:13px 0;border-top:1px solid #eef2f7}',
    '.sl-set:first-of-type{border-top:0;padding-top:2px}',
    '.sl-set > div:first-child{flex:1;min-width:0}',
    '.sl-set b{display:block;font-size:.9rem}',
    '.sl-set small{color:var(--lb-muted,#64748b);font-size:.8rem}',
    '.sl-duty{display:flex;flex-direction:column;gap:8px;align-items:flex-end}',
    '.sl-days{display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end}',
    '.sl-day{border:1px solid var(--lb-border,#e2e8f0);background:#fff;border-radius:9px;padding:6px 9px;font-weight:800;font-size:.76rem;color:#64748b;cursor:pointer}',
    '.sl-day.on{background:#0883F7;border-color:#0883F7;color:#fff}',
    '.sl-day:disabled{opacity:.5;cursor:not-allowed}',
    '.sl-duty-t{display:flex;gap:6px;align-items:center;flex-wrap:wrap;justify-content:flex-end;font-size:.82rem;color:#64748b}',
    '.sl-duty-t input,.sl-duty-t select{border:1px solid var(--lb-border,#e2e8f0);border-radius:9px;padding:7px 8px;font:inherit;font-size:.84rem;background:#fff;color:#10223B}',
    '.sl-step{display:inline-flex;align-items:center;border:1px solid var(--lb-border,#e2e8f0);border-radius:12px;overflow:hidden}',
    '.sl-step button{width:38px;height:40px;border:0;background:#f8fafc;font-size:1.15rem;font-weight:800;color:#10223B;cursor:pointer}',
    '.sl-step button:hover{background:#e0efff;color:#0883F7}',
    '.sl-step button:disabled{opacity:.4;cursor:not-allowed}',
    '.sl-step output{min-width:52px;text-align:center;font-weight:800;font-size:1.05rem}',
    '.sl-switch{position:relative;width:52px;height:30px;border-radius:999px;border:0;background:#cbd5e1;cursor:pointer;transition:.15s;flex:none}',
    '.sl-switch::after{content:"";position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3);transition:.15s}',
    '.sl-switch.on{background:#16a34a}.sl-switch.on::after{left:25px}',
    '.sl-switch:disabled{opacity:.5;cursor:not-allowed}',
    '.sl-lines{display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:6px;margin-top:6px}',
    '.sl-ln{border:1px solid var(--lb-border,#e2e8f0);border-radius:10px;padding:7px 8px;background:#f8fafc;min-height:54px;min-width:0}',
    '.sl-ln small{display:block;font-size:.62rem;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:#94a3b8}',
    '.sl-ln b{display:block;font-size:.76rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.sl-ln.agent{background:#eff6ff;border-color:#93c5fd}.sl-ln.riley{background:#f5f3ff;border-color:#c4b5fd}.sl-ln.ring{background:#fff7ed;border-color:#fdba74}',
    '.sl-ln.free b{color:#94a3b8;font-weight:700}',
    '.sl-chip{display:inline-block;font-size:.68rem;font-weight:800;letter-spacing:.04em;text-transform:uppercase;padding:3px 9px;border-radius:999px;background:#eef2f7;color:#334155;white-space:nowrap}',
    '.sl-chip.g{background:#dcfce7;color:#15803d}.sl-chip.a{background:#fef3c7;color:#92400e}.sl-chip.r{background:#fee2e2;color:#b91c1c}',
    '.sl-chip.b{background:#e0efff;color:#0b63c4}.sl-chip.v{background:#ede9fe;color:#6d28d9}.sl-chip.o{background:#fff1e8;color:#c2410c}',
    '.sl-add{display:flex;gap:8px;margin-top:14px;flex-wrap:wrap}',
    '.sl-add select{flex:1;min-width:200px;padding:10px 12px;border:1px solid var(--lb-border,#e2e8f0);border-radius:10px;background:#fff;font:inherit}',
    '.sl-row-click{cursor:pointer}.sl-row-click:hover td{background:#f8fbff}',
    '.sl-kv{display:grid;grid-template-columns:minmax(150px,220px) 1fr;gap:9px 16px;font-size:.9rem}',
    '.sl-kv dt{color:var(--lb-muted,#64748b);font-weight:700}.sl-kv dd{margin:0;font-weight:600;word-break:break-word}',
    '.sl-h4{font-size:.72rem;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#64748b;margin:18px 0 8px}',
    '.sl-say{border-left:4px solid #0883F7;background:#f1f7ff;border-radius:0 12px 12px 0;padding:11px 14px;margin:8px 0;font-weight:600}',
    '.sl-note{background:#fffbeb;border:1px solid #fde68a;color:#92400e;border-radius:12px;padding:10px 13px;font-size:.84rem;font-weight:600;margin-top:12px}',
    '@media (max-width:1100px){.sl-grid{grid-template-columns:1fr}.sl-kpis{grid-template-columns:repeat(2,1fr)}.sl-lines{grid-template-columns:repeat(5,1fr)}}',
  ].join('\n');
  document.head.appendChild(s);
}

const fmtPhone = (e) => { const d = String(e || '').replace(/\D/g, ''); const k = d.length === 11 && d[0] === '1' ? d.slice(1) : d; return k.length === 10 ? '+1 (' + k.slice(0, 3) + ') ' + k.slice(3, 6) + '-' + k.slice(6) : (e || 'Hidden number'); };
const when = (v) => v ? new Date(v).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
const dur = (a, b) => { if (!a || !b) return ''; const s = Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 1000)); return s < 60 ? s + ' sec' : Math.round(s / 60) + ' min'; };
const chip = (t, tone) => el('span', { class: 'sl-chip ' + (tone || '') }, t);
const callerName = (c) => (c && (c.name || c.company)) || (c && c.kind === 'private' ? 'Private number' : 'Unknown caller');
const kindTone = (c) => (c && c.kind === 'new') ? 'o' : 'b';
const stTone = (s) => ({ active: 'g', approved: 'g', pending: 'a', trial: 'a', paused: 'r', suspended: 'r', blocked: 'r' }[String(s || '').toLowerCase()] || '');
const pretty = (k) => String(k || '').replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());

export function renderSupportLine(host) {
  ensureStyle();
  let D = null, timer = null, busy = false;
  const body = el('div');
  mount(host, el('div', null, [
    sectionHead('Support line', 'People answer the main line from the Call Support Portal. Riley takes every call they cannot.', [
      el('a', { class: 'lb-btn lb-btn-secondary', href: '/app/staff/', target: '_blank', rel: 'noopener' }, 'Open the agent portal'),
    ]),
    body,
  ]));
  mount(body, el('div', { class: 'lb-state' }, [el('div', { class: 'lb-spinner' }), 'Loading the support line…']));

  async function load(quiet) {
    if (busy) return;
    try {
      const d = await ccSpOverview();
      if (d && d.error) { mount(body, el('div', { class: 'cc-deny' }, [el('h2', null, 'Not available'), el('p', null, 'You do not have permission to view the support line.')])); return; }
      D = d; draw();
    } catch (e) { if (!quiet) mount(body, el('div', { class: 'lb-state lb-error' }, humanizeError(e))); }
  }
  async function save(patch) {
    busy = true;
    try { const r = await ccSpConfigSet(patch); if (r && r.error) toast(r.error, 'error'); }
    catch (e) { toast(humanizeError(e), 'error'); }
    busy = false; await load(true);
  }
  async function saveDuty(patch) {
    busy = true;
    try { const r = await ccSpDutySet(patch); if (r && r.error) toast(r.error, 'error'); }
    catch (e) { toast(humanizeError(e), 'error'); }
    busy = false; await load(true);
  }

  function stepper(value, min, max, key, unit) {
    const out = el('output', null, String(value) + (unit || ''));
    const mk = (d, label) => el('button', { type: 'button', 'aria-label': label, disabled: !D.can_manage || value + d < min || value + d > max, onClick: () => save({ [key]: value + d }) }, d < 0 ? '−' : '+');
    return el('div', { class: 'sl-step' }, [mk(-1, 'Less'), out, mk(1, 'More')]);
  }

  function draw() {
    const c = D.config, st = D.stats || {}, seats = D.seats || {}, lines = D.lines || { max: 10, busy: [] };
    const kpi = (n, l) => el('div', { class: 'sl-kpi' }, [el('b', null, String(n || 0)), el('span', null, l)]);
    const sw = el('button', { type: 'button', class: 'sl-switch' + (c.enabled ? ' on' : ''), role: 'switch', 'aria-checked': String(!!c.enabled), 'aria-label': 'Support line on or off', disabled: !D.can_manage, onClick: () => save({ enabled: !c.enabled }) });

    const swRec = el('button', { type: 'button', class: 'sl-switch' + (c.agent_recordings ? ' on' : ''), role: 'switch', 'aria-checked': String(!!c.agent_recordings), 'aria-label': 'Agents can play recordings', disabled: !D.can_manage, onClick: () => save({ agent_recordings: !c.agent_recordings }) });

    // bl_sp_0665 — duty hours: outside them Riley answers and tells callers when the agents are in
    const du = D.duty || { days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00', tz: 'America/Chicago' }, q = D.queue || [];
    const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const swDuty = el('button', { type: 'button', class: 'sl-switch' + (du.enforce ? ' on' : ''), role: 'switch', 'aria-checked': String(!!du.enforce), 'aria-label': 'Duty hours on or off', disabled: !D.can_manage, onClick: () => saveDuty({ enforce: !du.enforce }) });
    const dayBtns = el('div', { class: 'sl-days', role: 'group', 'aria-label': 'Duty days' }, DAYS.map((d, i) => {
      const on = (du.days || []).indexOf(i + 1) >= 0;
      return el('button', { type: 'button', class: 'sl-day' + (on ? ' on' : ''), 'aria-pressed': String(on), disabled: !D.can_manage,
        onClick: () => saveDuty({ days: on ? du.days.filter(x => x !== i + 1) : du.days.concat([i + 1]) }) }, d);
    }));
    const tIn = (key, val, label) => { const n = el('input', { type: 'time', 'aria-label': label, disabled: !D.can_manage, onChange: (e) => { if (e.target.value) saveDuty({ [key]: e.target.value }); } }); n.value = val || ''; return n; };
    const TZS = [['America/New_York', 'Eastern'], ['America/Chicago', 'Central'], ['America/Denver', 'Mountain'], ['America/Los_Angeles', 'Pacific']];
    if (du.tz && !TZS.some(z => z[0] === du.tz)) TZS.push([du.tz, du.tz]);
    const tzSel = el('select', { 'aria-label': 'Time zone', disabled: !D.can_manage, onChange: (e) => saveDuty({ tz: e.target.value }) },
      TZS.map(z => { const o = el('option', { value: z[0] }, z[1]); if (z[0] === du.tz) o.selected = true; return o; }));
    const dutyRows = [
      el('div', { class: 'sl-h4' }, 'Duty hours and the queue'),
      el('div', { class: 'sl-set' }, [el('div', null, [el('b', null, 'Agents take calls only in duty hours'), el('small', null, du.enforce
        ? 'On. Outside these hours Riley answers. A caller who asks for an agent is told the hours and gets a call back. Right now: ' + (du.open ? 'on duty.' : 'off duty.')
        : 'Off. Agents get calls whenever they are seated, day or night.')]), swDuty]),
      el('div', { class: 'sl-set' }, [el('div', null, [el('b', null, 'Hours'), el('small', null, du.text || '')]),
        el('div', { class: 'sl-duty' }, [dayBtns, el('div', { class: 'sl-duty-t' }, [tIn('start', du.start, 'Opens at'), el('span', null, 'to'), tIn('end', du.end, 'Closes at'), tzSel])])]),
      el('div', { class: 'sl-set' }, [el('div', null, [el('b', null, 'Waiting with Riley right now'), el('small', null, q.length
        ? q.map(x => callerName(x.caller) + (x.queue_state === 'waiting' ? ' (waiting for a free agent)' : ' (ringing ' + (x.agent || 'an agent') + ')')).join(', ')
        : 'Nobody. A caller on Riley\u2019s line who asks for a person waits here, and the next free agent\u2019s portal rings.')]), chip(String(q.length), q.length ? 'o' : '')]),
    ];

    const busyMap = {}; (lines.busy || []).forEach(b => { busyMap[b.line_no] = b; });
    const tiles = [];
    for (let n = 1; n <= lines.max; n++) {
      const b = busyMap[n];
      tiles.push(!b ? el('div', { class: 'sl-ln free' }, [el('small', null, 'Line ' + n), el('b', null, 'Free')])
        : el('div', { class: 'sl-ln ' + (b.status === 'ringing' ? 'ring' : (b.handled_by === 'riley' ? 'riley' : 'agent')) }, [
            el('small', null, 'Line ' + n), el('b', null, b.name || b.tag || 'Caller'), el('small', null, b.status === 'ringing' ? 'Ringing ' + (b.agent || '') : (b.handled_by === 'riley' ? 'Riley' : (b.agent || 'Agent')))]));
    }

    const lineCard = el('div', { class: 'sl-card' }, [
      el('h3', null, 'The line'),
      el('p', { class: 'sl-sub' }, 'One number in front: ' + (c.line || '+1 (815) 365-1168') + '. As many calls go to people as there are agents seated and free. The rest go to Riley, who takes a callback for the agents.'),
      el('div', { class: 'sl-set' }, [el('div', null, [el('b', null, 'People answer the main line'), el('small', null, c.enabled ? 'On. Seated agents get calls first.' : 'Off. Every call goes to Riley.')]), sw]),
      el('div', { class: 'sl-set' }, [el('div', null, [el('b', null, 'Agents on the line at one time'), el('small', null, (seats.seated || 0) + ' seated right now. An agent cannot sit down when all seats are taken.')]), stepper(c.agent_seats, 0, 50, 'agent_seats')]),
      el('div', { class: 'sl-set' }, [el('div', null, [el('b', null, 'Calls the main line takes at once'), el('small', null, (lines.busy || []).length + ' in use right now. Agents plus Riley together.')]), stepper(c.max_lines, 1, 50, 'max_lines')]),
      el('div', { class: 'sl-set' }, [el('div', null, [el('b', null, 'Ring an agent for'), el('small', null, 'Then the call moves to the next free agent, or to Riley.')]), stepper(c.ring_secs, 8, 60, 'ring_secs', 's')]),
      el('div', { class: 'sl-set' }, [el('div', null, [el('b', null, 'Real phone calls reach the portal'), el('small', null, c.real_calls
        ? 'On. A call to ' + (c.line || 'the main line') + ' rings a free agent in their browser for ' + c.ring_secs + ' seconds, then the next free agent, then Riley.'
        : 'Off. The phone line works exactly as before; the portal only sees test calls.')]),
        el('button', { type: 'button', class: 'sl-switch' + (c.real_calls ? ' on' : ''), role: 'switch', 'aria-checked': String(!!c.real_calls), 'aria-label': 'Real phone calls on or off', disabled: !D.can_manage,
          onClick: async () => { if (!c.real_calls) { const ok = await askConfirm('Turn real calls on?', { body: 'From now, calls to ' + (c.line || 'the main line') + ' ring seated agents before Riley. You can switch it off again here at any time.', confirmLabel: 'Turn on' }); if (!ok) return; } save({ real_calls: !c.real_calls }); } })]),
      el('div', { class: 'sl-set' }, [el('div', null, [el('b', null, 'Agents can play Riley\u2019s recordings'), el('small', null, c.agent_recordings ? 'On. Only for a call back the agent took or the caller they are on a call with. Every play is in the audit log.' : 'Off. Agents read the summary and transcript only.')]), swRec]),
      el('div', { class: 'sl-set' }, [el('div', null, [el('b', null, 'Phone numbers'), el('small', null, 'Agents never see a caller\u2019s number, only the name and how they are registered. Numbers show here in the Command Center only.')])]),
      ...dutyRows,
      el('div', { class: 'sl-h4' }, 'Lines right now'),
      el('div', { class: 'sl-lines' }, tiles),
      c.test_calls ? el('div', { class: 'sl-note' }, [
        'Test mode is on here (staging). No real phone rings yet; the portal is driven by test calls. ',
        el('button', { class: 'lb-btn lb-btn-secondary', style: 'padding:5px 10px;font-size:.78rem;margin-left:6px', type: 'button', onClick: async () => { try { const r = await spTestCall('new'); if (r && r.error) toast(r.error, 'error'); else toast(r.went_to === 'riley' ? 'No agent was free: Riley took the test call.' : 'Test call is ringing an agent.', 'success'); await load(true); } catch (e) { toast(humanizeError(e), 'error'); } } }, 'Send a test call'),
      ]) : null,
    ]);

    const stateChip = (a) => !a.active ? chip('Access removed', '') : (a.state === 'ready' ? chip('On the line', 'g') : (a.state === 'away' ? chip('Away', 'a') : chip('Not signed in', '')));
    const sel = el('select', { 'aria-label': 'Staff member' }, [el('option', { value: '' }, 'Choose a staff member…'), ...(D.staff || []).map(s => el('option', { value: s.id }, s.name + ' · ' + (s.email || '')))]);
    const agentsCard = el('div', { class: 'sl-card' }, [
      el('h3', null, 'Who has the portal'),
      el('p', { class: 'sl-sub' }, 'Only these people can sign in to the Call Support Portal. They have no settings there.'),
      (D.agents || []).length ? el('div', { class: 'cc-table-wrap', style: 'box-shadow:none' }, el('table', { class: 'cc-table' }, [
        el('thead', null, el('tr', null, ['Agent', 'Now', 'Calls today', ''].map(h => el('th', null, h)))),
        el('tbody', null, D.agents.map(a => el('tr', null, [
          el('td', null, [el('b', null, a.name), el('div', { style: 'color:var(--lb-muted);font-size:.78rem' }, a.email || '')]),
          el('td', null, stateChip(a)),
          el('td', null, String(a.today || 0)),
          el('td', { style: 'text-align:right' }, D.can_manage ? el('button', { class: 'lb-btn lb-btn-secondary', style: 'padding:6px 11px;font-size:.78rem', type: 'button', onClick: async () => {
            if (a.active) { const ok = await askConfirm('Remove portal access for ' + a.name + '?', { body: 'They will be signed out of the line. Their past calls stay in the records.', confirmLabel: 'Remove access' }); if (!ok) return; }
            try { const r = await ccSpAgentSet(a.id, !a.active); if (r && r.error) toast(r.error, 'error'); } catch (e) { toast(humanizeError(e), 'error'); }
            await load(true);
          } }, a.active ? 'Remove' : 'Give back') : ''),
        ]))),
      ])) : el('p', { class: 'sl-sub' }, 'Nobody has the portal yet.'),
      D.can_manage ? el('div', { class: 'sl-add' }, [sel, el('button', { class: 'lb-btn lb-btn-primary', type: 'button', onClick: async () => {
        if (!sel.value) { toast('Choose a staff member first.', 'error'); return; }
        try { const r = await ccSpAgentSet(sel.value, true); if (r && r.error) toast(r.error, 'error'); else toast('Portal access given.', 'success'); } catch (e) { toast(humanizeError(e), 'error'); }
        await load(true);
      } }, 'Give portal access')]) : null,
      el('p', { class: 'sl-sub', style: 'margin:12px 0 0' }, 'A new person is first invited as staff (Settings → Staff & roles, role "Call Support Agent"), then added here.'),
    ]);

    const calls = D.calls || [];
    const took = (k) => k.handled_by === 'riley' ? chip('Riley', 'v') : (k.agent ? chip(k.agent, 'b') : chip('Ringing', 'a'));
    const result = (k) => k.status === 'done' ? (k.outcome || 'Sent') : (k.status === 'riley' ? ('Callback ' + (k.callback_status === 'done' ? 'done' : (k.callback_status === 'claimed' ? 'taken by ' + (k.callback_agent || 'an agent') : 'waiting for an agent'))) : ({ ringing: 'Ringing', on_call: 'On the call now', wrap_up: 'Agent is writing the record' }[k.status] || k.status));
    const recordsCard = el('div', { class: 'sl-card', style: 'margin-bottom:16px' }, [
      el('h3', null, 'Call records'),
      el('p', { class: 'sl-sub' }, 'Every main-line call the portal saw, newest first. Click a row for everything the agent wrote.'),
      calls.length ? el('div', { class: 'cc-table-wrap', style: 'box-shadow:none' }, el('table', { class: 'cc-table' }, [
        el('thead', null, el('tr', null, ['When', 'Caller', 'Who they are', 'Taken by', 'Result', 'Talk time'].map(h => el('th', null, h)))),
        el('tbody', null, calls.map(k => el('tr', { class: 'sl-row-click', tabindex: '0', onClick: () => openRecord(k), onKeydown: (e) => { if (e.key === 'Enter') openRecord(k); } }, [
          el('td', null, [when(k.started_at), k.is_test ? el('div', null, chip('Test', 'a')) : null]),
          el('td', null, [el('b', null, (k.answers && k.answers.caller_name) || callerName(k.caller)), el('div', { style: 'color:var(--lb-muted);font-size:.78rem' }, fmtPhone(k.from_number))]),
          el('td', null, [chip((k.caller && k.caller.tag) || 'New caller', kindTone(k.caller)), ' ', k.caller && k.caller.status ? chip(pretty(k.caller.status), stTone(k.caller.status)) : null]),
          el('td', null, took(k)),
          el('td', null, result(k)),
          el('td', null, dur(k.answered_at, k.ended_at)),
        ]))),
      ])) : el('p', { class: 'sl-sub' }, 'No calls yet.'),
    ]);

    const scripts = D.scripts || [];
    const scriptsCard = el('div', { class: 'sl-card' }, [
      el('h3', null, 'Call scripts'),
      el('p', { class: 'sl-sub' }, 'What the agent reads, the questions, and the fields they fill in. The wording here is a first draft for you to approve; editing from this screen is the next piece.'),
      el('div', { class: 'cc-table-wrap', style: 'box-shadow:none' }, el('table', { class: 'cc-table' }, [
        el('thead', null, el('tr', null, ['Script', 'Opens for', 'Steps', 'Fields to fill'].map(h => el('th', null, h)))),
        el('tbody', null, scripts.map(s => el('tr', { class: 'sl-row-click', tabindex: '0', onClick: () => openScript(s), onKeydown: (e) => { if (e.key === 'Enter') openScript(s); } }, [
          el('td', null, el('b', null, s.name)),
          el('td', null, (s.caller_kinds || []).map(pretty).join(', ')),
          el('td', null, String((s.steps || []).length)),
          el('td', null, String((s.steps || []).reduce((n, x) => n + (x.field ? 1 : 0) + (x.field2 ? 1 : 0), 0))),
        ]))),
      ])),
    ]);

    mount(body, [
      el('div', { class: 'sl-kpis' }, [kpi(st.today, 'Main-line calls today'), kpi(st.agent, 'Answered by people'), kpi(st.riley, 'Taken by Riley'), kpi(st.submitted, 'Records sent here'), kpi(st.callbacks_open, 'Callbacks waiting')]),
      el('div', { class: 'sl-grid' }, [lineCard, agentsCard]),
      recordsCard, scriptsCard,
    ]);
  }

  function labelsFor(k) {
    const sc = (D.scripts || []).find(s => s.key === k.script_key); const map = {};
    if (sc) (sc.steps || []).forEach(st => [st.field, st.field2].forEach(f => { if (f) map[f.key] = f.label; }));
    return { sc, map };
  }
  function openRecord(k) {
    const { sc, map } = labelsFor(k); const who = k.caller || {}, facts = who.facts || {}, ans = k.answers || {};
    const kv = (pairs) => el('dl', { class: 'sl-kv' }, pairs.filter(p => p[1] != null && String(p[1]).trim() !== '').reduce((a, p) => a.concat([el('dt', null, p[0]), el('dd', null, p[1])]), []));
    const ansKeys = Object.keys(ans).filter(x => ans[x] != null && String(ans[x]).trim() !== '');
    openDrawer((ans.caller_name || callerName(who)) + ' · ' + when(k.started_at), el('div', null, [
      el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px' }, [chip(who.tag || 'New caller', kindTone(who)), who.status ? chip('Profile: ' + pretty(who.status), stTone(who.status)) : null,
        k.handled_by === 'riley' ? chip('Taken by Riley', 'v') : chip('Taken by ' + (k.agent || 'an agent'), 'b'), k.is_test ? chip('Test call', 'a') : null]),
      el('div', { class: 'sl-h4', style: 'margin-top:0' }, 'The call'),
      kv([['Number', fmtPhone(k.from_number)], ['Line', k.line_no ? 'Line ' + k.line_no : ''], ['Started', when(k.started_at)], ['Talk time', dur(k.answered_at, k.ended_at)],
          ['Result', k.outcome], ['Call back at', k.callback_at ? when(k.callback_at) : ''], ['Script used', sc ? sc.name : ''], ['Sent here', k.submitted_at ? when(k.submitted_at) : '']]),
      k.handled_by === 'riley' ? el('div', null, [el('div', { class: 'sl-h4' }, 'Riley took this one'),
        kv([['Why', k.riley_reason], ['Riley\'s note', k.riley_note], ['Callback', k.callback_status === 'done' ? 'Done by ' + (k.callback_agent || 'an agent') : (k.callback_status === 'claimed' ? 'Taken by ' + (k.callback_agent || 'an agent') : 'Waiting for an agent')]])]) : null,
      ansKeys.length ? el('div', null, [el('div', { class: 'sl-h4' }, 'What the agent wrote down'), kv(ansKeys.map(x => [map[x] || pretty(x), String(ans[x])]))]) : null,
      (k.lookups || []).length ? el('div', null, [el('div', { class: 'sl-h4' }, 'Accounts the agent opened on this call'),
        kv(k.lookups.map(l => [when(l.at), l.email + ' · ' + (l.found ? l.found + ' account' + (l.found === 1 ? '' : 's') + ' found (' + (l.kinds || []).join(', ') + ')' : 'no account found') + ' · by ' + (l.by || 'agent')]))]) : null,
      k.note ? el('div', null, [el('div', { class: 'sl-h4' }, 'Note for the team'), el('p', { style: 'margin:0;white-space:pre-wrap' }, k.note)]) : null,
      Object.keys(facts).length ? el('div', null, [el('div', { class: 'sl-h4' }, 'On file when they called'), kv([['Name', who.name], ['Company', who.company]].concat(Object.keys(facts).map(f => [f, String(facts[f])])))]) : null,
    ]), { subtitle: 'Support line call record', size: 'md' });
  }
  function openScript(s) {
    openDrawer(s.name, el('div', null, [
      el('p', { style: 'margin:0 0 6px;color:var(--lb-muted)' }, s.goal || ''),
      ...(s.steps || []).map((st, i) => el('div', null, [
        el('div', { class: 'sl-h4' }, 'Step ' + (i + 1) + ' · ' + st.title),
        el('div', { class: 'sl-say' }, '"' + st.say + '"'),
        st.tip ? el('p', { style: 'margin:4px 0;color:#92400e;font-size:.86rem;font-weight:600' }, 'Tip: ' + st.tip) : null,
        [st.field, st.field2].filter(Boolean).length ? el('p', { style: 'margin:4px 0;font-size:.86rem' }, ['Agent fills in: ', el('b', null, [st.field, st.field2].filter(Boolean).map(f => f.label + (f.required ? ' (must)' : '')).join(', '))]) : null,
        ...(st.replies || []).map(r => el('p', { style: 'margin:4px 0;font-size:.86rem' }, [el('b', null, 'If they say: '), '"' + r.they + '" ', el('b', null, 'Agent says: '), '"' + r.you + '"'])),
      ])),
    ]), { subtitle: 'Opens for: ' + (s.caller_kinds || []).map(pretty).join(', ') + ' · version ' + s.version, size: 'md' });
  }

  load();
  timer = setInterval(() => { if (!document.body.contains(body)) { clearInterval(timer); return; } if (!document.getElementById('cc-drawer-root')) load(true); }, 5000);
}

export default renderSupportLine;
