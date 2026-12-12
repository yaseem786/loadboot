// joinDial / splitDial / dialForCountry — a native copy of app/shared/ui/dialCodes.js (:15-49), keep in step.
// The list itself is CC_LIST in lib/dial-codes.ts (the same rows as the web).
import { CC_LIST } from './dial-codes';

const CODES = Array.from(new Set(CC_LIST.map((r) => r[1]))).sort((a, b) => b.length - a.length);

/** "+92" + "0300 1234567" -> "+923001234567". Never doubles the code, drops the national trunk 0. */
export function joinDial(code: string, typed: string) {
  const raw = String(typed || '').trim();
  let d = raw.replace(/\D/g, '');
  const cc = String(code || '').replace(/\D/g, '');
  if (!d) return '';
  if (/^\s*(\+|00)/.test(raw)) return '+' + d.replace(/^00/, ''); // typed a full international number
  if (!cc) return raw; // no country chosen: leave it as typed
  if (d.startsWith(cc) && d.length - cc.length >= 9 && d.length >= 11)
    d = d.slice(cc.length); // code typed again
  else if (cc !== '39') d = d.replace(/^0+/, ''); // trunk 0 (Italy keeps its 0)
  return '+' + cc + d;
}

/** "+923001234567" -> { code: "+92", rest: "3001234567" }; anything without a known code -> { code: "", rest: as given } */
export function splitDial(full: string) {
  const raw = String(full || '').trim();
  const m = /^(\+|00)/.test(raw) ? '+' + raw.replace(/^00/, '').replace(/\D/g, '') : '';
  if (m) {
    const c = CODES.find((x) => m.startsWith(x));
    if (c) return { code: c, rest: m.slice(c.length) };
  }
  return { code: '', rest: raw };
}

/** The dial code of a country typed as text ("pakistan", "Philippines"), or "". */
export function dialForCountry(name: string) {
  const n = String(name || '')
    .trim()
    .toLowerCase();
  if (n.length < 3) return '';
  const alias: Record<string, string> = { usa: '+1', us: '+1', america: '+1', canada: '+1', uk: '+44', england: '+44', emirates: '+971', dubai: '+971' };
  if (alias[n]) return alias[n];
  const hit =
    CC_LIST.find((r) =>
      r[0]
        .toLowerCase()
        .replace(/^[^a-z]+/, '')
        .split(' / ')
        .some((x) => x.trim() === n),
    ) || CC_LIST.find((r) => r[0].toLowerCase().includes(n));
  return hit ? hit[1] : '';
}
