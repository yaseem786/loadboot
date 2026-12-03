// Support helpers: the carrier Help Center answers (app/shared/faq.js CARRIER_FAQ, word for word) and the support-ticket
// outbox (app.js :8836 + flushTicketOutbox9 :9601): a ticket raised with no connection is kept on the phone under
// 'lb_ticket_outbox' (last 10) and sent by itself when the connection comes back, with the web's toast.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Network from 'expo-network';

import { toast } from '@/components/toast';
import { rpc } from '@/lib/carrier';

export const CARRIER_FAQ: [string, string][] = [
  ['How do I get verified?', 'Go to Documents and upload your COI (certificate of insurance), W-9 and authority docs, then sign the Dispatch Agreement. Our team reviews the same day on business days. Your Account page shows a live verification status pill.'],
  ['How does booking a load work?', 'Tap a load on the Load Board → "Send booking request". The broker reviews your verified profile and approves — first acceptance wins. You are never committed until the broker approves and you get a rate confirmation.'],
  ['What does LoadBoot cost?', 'Free to join. A 5% dispatch fee is deducted only when you book and run a load through LoadBoot — no subscriptions, no contracts. Every settlement shows the fee line before Net.'],
  ['When and how do I get paid?', 'After delivery, upload the POD on the trip. Direct-pay brokers pay you per the load terms; if you use factoring, we route the invoice to your factoring company automatically once your NOA is on file (Finance → Factoring).'],
  ['What is an NOA and why do you ask for it?', 'A Notice of Assignment tells brokers to pay your factoring company instead of you. Upload it once in Finance → Factoring and we attach it to every invoice automatically.'],
  ['How does detention work?', 'Arrive and depart with GPS on the trip screen — the timestamps are your evidence. After the free window (usually 2h) the app auto-calculates detention and you can file the claim in one tap from the trip. TONU, layover and lumper claims work the same way.'],
  ['Why does the app ask for my location?', 'Live GPS replaces broker check calls, proves your detention claims, powers deadhead-to-pickup distances on the load board, and shows you can make pickup/delivery on time. Location is shared only while a load is active — you stay in control.'],
  ['How do I upload a POD?', 'Open the trip after delivery → Upload POD. You can photograph the paper POD with your camera — the app converts photos into a single PDF. Payment processing starts once the POD is approved.'],
  ['Can I add drivers and trucks?', 'Yes — Fleet tab. Add drivers (with CDL + medical card dates) and trucks (VIN auto-decodes). You can invite drivers to their own app login and assign them to trips.'],
  ['What if pickup or delivery goes wrong?', 'Use "Report issue" on the trip for normal problems, or the Emergency button for urgent ones (breakdown, accident, rescheduling). Dispatch is on call for active loads.'],
  ['How do I change my notifications?', 'Settings → Notifications turns push on/off for this device. Account → Preferences has per-category toggles (load offers, weekly summaries, SMS, marketing).'],
  ['The app looks outdated / stuck — how do I update?', 'When a new version ships, a blue "Update" bar appears — tap it. You can also close and reopen the app twice. Your data is never stored in the app, so updates never lose anything.'],
  ['How do I delete my account?', 'Settings → Delete account. We queue the deletion with a 30-day window in case you change your mind — you can cancel it from the same place.'],
  ['How do referrals work?', 'Share your referral link (Settings → Invite & earn). When a carrier you refer signs up and runs loads, you earn a share of the dispatch fee — accrued after a 15-day hold and paid out on request.'],
  ['Is my rate negotiable?', 'Yes — on any load tap "Counter" and propose your all-in rate. Check Market Rates first so you never haul below your cost per mile.'],
];

const KEY = 'lb_ticket_outbox';
type Queued = { s: string; b: string; t: number };

/** cc_pocket_raise_issue — pocketRaiseIssue(subject, body) */
export const raiseIssue = (subject: string, body: string) => rpc('cc_pocket_raise_issue', { p_subject: subject, p_body: body || null });

/** true when the failure looks like no connection (the web: !navigator.onLine or /fetch|network|timeout/) */
export async function looksOffline(e: unknown) {
  const m = String((e as Error)?.message || '');
  if (/fetch|network|timeout/i.test(m)) return true;
  try {
    const s = await Network.getNetworkStateAsync();
    return s.isConnected === false;
  } catch {
    return false;
  }
}

export async function queueTicket(s: string, b: string) {
  let q: Queued[] = [];
  try {
    q = JSON.parse((await AsyncStorage.getItem(KEY)) || '[]');
  } catch {}
  q.push({ s, b, t: Date.now() });
  await AsyncStorage.setItem(KEY, JSON.stringify(q.slice(-10)));
}

let flushing = false;
export async function flushTicketOutbox() {
  if (flushing) return;
  flushing = true;
  try {
    let q: Queued[] = [];
    try {
      q = JSON.parse((await AsyncStorage.getItem(KEY)) || '[]');
    } catch {}
    if (!q.length) return;
    try {
      if ((await Network.getNetworkStateAsync()).isConnected === false) return;
    } catch {}
    const rest: Queued[] = [];
    for (const t of q) {
      try {
        await raiseIssue(t.s, t.b);
      } catch {
        rest.push(t);
      }
    }
    await AsyncStorage.setItem(KEY, JSON.stringify(rest)).catch(() => {});
    if (!rest.length) toast('Your queued support ticket' + (q.length > 1 ? 's were' : ' was') + ' sent.', 'success');
  } finally {
    flushing = false;
  }
}

/** on sign-in: send what is waiting, then again each time the phone comes back online */
export function startTicketOutbox() {
  flushTicketOutbox();
  let sub: { remove: () => void } | null = null;
  try {
    sub = Network.addNetworkStateListener((s) => {
      if (s.isConnected) setTimeout(flushTicketOutbox, 1500);
    });
  } catch {}
  return () => sub?.remove();
}
