// Staging safety net for the dispatcher dialer and mailbox (owner, 13 Dec 2026: "no call or SMS to a real carrier or broker").
// On any build that is not production, calls, texts, WhatsApp and email go out ONLY to the contacts listed in
// EXPO_PUBLIC_LB_TEST_CONTACTS (comma separated phone numbers and/or email addresses, read by Metro at bundle time).
// An empty list blocks every outgoing call, text, WhatsApp and email. Production builds are untouched.
import { ENV } from '@/lib/env';

const raw = String(process.env.EXPO_PUBLIC_LB_TEST_CONTACTS || '')
  .split(',')
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);
const last10 = (s: string) =>
  String(s || '')
    .replace(/\D/g, '')
    .slice(-10);
const NUMS = raw
  .filter((s) => !s.includes('@'))
  .map(last10)
  .filter((d) => d.length >= 7);
const MAILS = raw.filter((s) => s.includes('@'));

export const stagingGuardOn = !ENV.isProduction;
const MSG_NUM = 'Staging test: calls, texts and WhatsApp go only to the test numbers set for this build.';
const MSG_MAIL = 'Staging test: email goes only to the test addresses set for this build.';

/** null = allowed; otherwise the message to show */
export function stagingBlockNumber(n: unknown): string | null {
  if (!stagingGuardOn) return null;
  const d = last10(String(n || ''));
  return d.length >= 7 && NUMS.includes(d) ? null : MSG_NUM;
}

/** every address found in to / cc / bcc must be on the list */
export function stagingBlockMail(...fields: unknown[]): string | null {
  if (!stagingGuardOn) return null;
  const text = fields.map((f) => (Array.isArray(f) ? f.join(',') : typeof f === 'string' ? f : f ? JSON.stringify(f) : '')).join(',');
  const found = (text.toLowerCase().match(/[^\s,;<>"'()]+@[^\s,;<>"'()]+/g) || []).map((a) => a.replace(/[.]+$/, ''));
  if (!found.length) return MSG_MAIL;
  return found.every((a) => MAILS.includes(a)) ? null : MSG_MAIL;
}
