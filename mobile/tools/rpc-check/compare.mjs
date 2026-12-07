// Compare the native app's RPC calls (scan.mjs output) with the server's signatures.
// Usage (from mobile/): node tools/rpc-check/scan.mjs src > /tmp/calls.json
//                       node tools/rpc-check/compare.mjs /tmp/calls.json sig.txt
// sig.txt: one line per function overload, "name|arg1,arg2|required_count" — see README.md for the SQL.
import fs from 'fs';
const [callsFile, sigFile] = process.argv.slice(2);
const sig = {};
for (const l of fs.readFileSync(sigFile, 'utf8').trim().split('\n')) {
  const [n, a, r] = l.split('|');
  (sig[n] ||= []).push({ args: a ? a.split(',') : [], req: +r });
}
const calls = JSON.parse(fs.readFileSync(callsFile, 'utf8'));
const missing = new Set(), bad = [];
for (const c of calls) {
  const s = sig[c.name];
  // the scanner also catches plain string keys ('min_rpm'); only names shaped like our RPCs count as missing
  if (!s) { if (/^(cc_|carrier_|pay_|qbo_|sms_|dispatcher_|my_|lb_|get_|fuel_|facility_|device_|contact_|cancel_|request_|update_)/.test(c.name)) missing.add(`${c.name}  ${c.at}`); continue; }
  if (c.dynamic || c.keys === null) continue;
  const ok = s.some((o) => c.keys.every((k) => o.args.includes(k)) && o.args.slice(0, o.req).every((k) => c.keys.includes(k)));
  if (!ok) bad.push(`${c.at}  ${c.name}(${c.keys.join(',')})  server: ${s.map((o) => `${o.args.join(',')} req${o.req}`).join(' | ')}`);
}
console.log(`calls: ${calls.length}, distinct: ${new Set(calls.map((c) => c.name)).size}`);
console.log('NOT ON SERVER (or not a function name):\n' + [...missing].join('\n'));
console.log('ARGUMENT MISMATCH:\n' + (bad.join('\n') || '(none)'));
