// Runs the real web carrier portal from disk with canned server answers; takes reference screenshots.
import { chromium } from 'playwright';
import fs from 'fs'; import path from 'path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
const REF = 'snslhvmkjusozgjelghi';
const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/json', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const user = { id: '11111111-1111-1111-1111-111111111111', aud: 'authenticated', role: 'authenticated', email: 'owner@truckingenterprise.com', user_metadata: { name: 'Sam Carter', company: 'TRUCKING ENTERPRISE INC' }, app_metadata: {}, identities: [], factors: [] };
const jwt = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: user.id, aud: 'authenticated', role: 'authenticated', email: user.email, exp: now + 86400, aal: 'aal1', amr: [{ method: 'password', timestamp: now }] }) + '.sig';
const session = { access_token: jwt, refresh_token: 'r', token_type: 'bearer', expires_in: 86400, expires_at: now + 86400, user };
const soon = new Date(Date.now() + 5 * 3600e3).toISOString();
const RPC = {
  cc_pocket_overview: { carrier: 'TRUCKING ENTERPRISE INC', compliance_ok: false, org_id: 'o1', onboarding_stage: 'in_review', trips_active: 1 },
  cc_my_driver_context: { role: 'owner' },
  cc_carrier_dashboard: { kpis: { active_trips: 1, open_offers: 2, delivered_this_week: 3, revenue_this_week: 8450 }, account: { onboarding_complete: false, onboarding_stage: 'in_review' },
    setup_gaps: [{ key: 'compliance', label: 'Upload your Certificate of Insurance', tone: 'urgent', route: '/documents' }, { key: 'bank', label: 'Add your payout bank details', tone: 'action', route: '/finance' }],
    notifications: { unread: 2, recent: [{ id: 'n1', payload: { title: 'New load offer', body: 'Dallas, TX → Atlanta, GA · $2,850', tone: 'action' } }, { id: 'n2', payload: { title: 'Document approved', body: 'Your W-9 passed review.', tone: 'success' } }] },
    active_trips: [{ origin: 'Dallas, TX', destination: 'Atlanta, GA', miles: 781, rate: 2850, status: 'planned' }] },
  cc_pocket_compliance: { requirements: [], mandatory_ok: false },
  cc_pocket_trips: [{ id: 't1', status: 'planned', origin: 'Dallas, TX', destination: 'Atlanta, GA', rate: 2850, miles: 781, scheduled_pickup: soon }],
  cc_pocket_invoices: [{ fee: 120, status: 'sent' }, { fee: 85, status: 'paid' }, { fee: 140, status: 'paid' }, { fee: 60, status: 'paid' }],
  cc_pocket_announcements: [{ title: 'Holiday hours', body: 'Dispatch is open 24/7 through the holidays.', kind: 'info' }],
  cc_get_dispatch_prefs: { available: true },
  cc_pocket_notifications: [{ id: 'n1' }, { id: 'n2' }],
  cc_carrier_offers: [{ status: 'sent' }, { status: 'viewed' }],
  cc_my_rating: { avg: 4.8, count: 12 },
  cc_carrier_rateable_trips: [{ trip_id: 'r1', broker: 'Summit Logistics', origin: 'Dallas, TX', destination: 'Atlanta, GA' }],
};
const mode = process.argv[2] || 'auth';
const theme = process.argv[3] || 'off';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
const page = await ctx.newPage();
const seen = new Set();
await page.route('**/*', async (route) => {
  const u = new URL(route.request().url());
  if (u.hostname === 'lb.test') {
    if (u.pathname === '/app/env-config.js') return route.fulfill({ contentType: 'text/javascript', body: `window.__LB_ENV={environment:'preview',supabaseUrl:'https://${REF}.supabase.co',supabaseAnonKey:'sb_publishable_x',projectId:'${REF}',buildId:'ref'};` });
    let p = path.join(ROOT, decodeURIComponent(u.pathname)); if (p.endsWith('/')) p += 'index.html';
    if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ contentType: mime[path.extname(p)] || 'application/octet-stream', body: fs.readFileSync(p) });
  }
  if (u.hostname.endsWith('supabase.co')) {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (u.pathname.startsWith('/auth/v1/user')) return route.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify(user) });
    if (u.pathname.startsWith('/auth/v1/factors') ) return route.fulfill({ headers: cors, contentType: 'application/json', body: '[]' });
    const m = u.pathname.match(/\/rest\/v1\/rpc\/(.+)$/);
    if (m) { seen.add(m[1]); return route.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify(m[1] in RPC ? RPC[m[1]] : null) }); }
    return route.fulfill({ headers: cors, contentType: 'application/json', body: '[]' });
  }
  if (u.hostname.includes('fonts.g')) return route.continue().catch(() => route.abort());
  return route.abort();
});
page.on('pageerror', (e) => console.log('PAGEERR', e.message.slice(0, 200)));
await page.addInitScript(({ key, session, mode, theme }) => {
  try { localStorage.setItem('lb_theme', theme); localStorage.setItem('lb_tour.carrier.v1', JSON.stringify({ done: true })); if (mode !== 'auth') localStorage.setItem(key, JSON.stringify(session)); } catch (_) {}
}, { key: 'lb-auth-preview-' + REF, session, mode, theme });
await page.goto('http://lb.test/app/carrier/' + (process.argv[4] || ''));
await page.waitForTimeout(3500);
globalThis.page = page;
const steps = (await import(process.env.STEPS || './steps.mjs')).default;
await steps(page, mode, theme);
console.log('rpcs:', [...seen].join(' '));
await browser.close();
