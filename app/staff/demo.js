// Design preview only. app.js loads this file when the page is a Netlify deploy preview opened with ?demo=ring (the
// ringing screen) or ?demo=day (My day with a caller waiting). It draws the portal from the sample snapshot below and
// talks to no server, so the screens can be checked without signing in. Every value here is made up.
const ago = (s) => new Date(Date.now() - s * 1000).toISOString();
export function demoSnapshot(kind) {
  const handoff = {
    reason: 'Load was cancelled at pickup and the driver wants to know about a TONU payment',
    caller_name: 'Demo Driver', company: 'Demo Trucking LLC (sample)', mc: '000000', equipment: 'Dry van 53 ft',
    summary: 'SAMPLE DATA. Driver says the shipper cancelled the load after he arrived at pickup. He waited 3 hours and wants to know if LoadBoot will pay a TONU. He gave his callback number as [number hidden].',
    transcript: 'Agent: Thanks for calling LoadBoot support, this is Riley. How can I help?\nUser: Hi, my load got cancelled right at pickup.\nAgent: Sorry to hear that. Can I get your name and MC number?\nUser: Demo Driver, MC 000000, Demo Trucking.\nAgent: Thanks. What equipment are you running?\nUser: Dry van, 53 foot.\nAgent: When did the cancellation happen?\nUser: About an hour ago, after I waited three hours. Will I get a TONU?\nUser: No, I want to talk to a person please. You can call me at [number hidden] if we get cut off.\nAgent: Of course, I am connecting you to an agent now.',
  };
  const caller = { tag: 'New caller', kind: 'new', name: 'Test Caller (demo)', known: false };
  const ring = kind === 'ring';
  const call = {
    id: 'demo-1', status: 'ringing', caller, handoff, is_test: true, line_no: null, handled_by: 'riley', answers: {},
    history: { team: [], riley: [], dispatcher_calls: 0 }, queue_state: 'offered', wants_human_at: ago(84),
    started_at: ago(84), ring_started_at: ago(4), agent: 'Demo Agent', agent_id: 'me',
  };
  return {
    me: { id: 'me', name: 'Demo Agent', state: 'ready' },
    config: { enabled: true, real_calls: false, test_calls: true, ring_secs: 20, max_lines: 2, queue_wait_secs: 180, line: '+18153651168' },
    duty: { open: true, enforce: false, text: 'Monday to Friday, 9:00 AM to 6:00 PM Central time' },
    queue: [
      { id: 'demo-1', caller, handoff, is_test: true, queue_state: ring ? 'offered' : 'waiting', wants_human_at: ago(84), agent: ring ? 'Demo Agent' : null },
      { id: 'demo-2', caller: { tag: 'Carrier', kind: 'carrier', name: 'Sample Freight Co', known: true, status: 'active' }, is_test: true,
        queue_state: 'waiting', wants_human_at: ago(31), handoff: { reason: 'Wants to update the insurance certificate on file', mc: '000001' } },
    ],
    seats: { seats: 2, seated: 1, agents: [
      { id: 'me', name: 'Demo Agent', state: ring ? 'ready' : 'away', busy: ring ? 'ringing' : null, next: false, since: ago(600), calls_today: 2 },
      { id: 'a2', name: 'Sample Teammate', state: 'off', busy: null, next: false, since: null, calls_today: 0 },
    ] },
    stats: { mine: 2, team: 2, riley: 3, callbacks_open: 1 },
    recent: [], line_recent: [], callbacks: [], scripts: [],
    call: ring ? call : null,
  };
}
