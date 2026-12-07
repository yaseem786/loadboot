// List every RPC call site in the native app with its argument names: rpc / peekRpc / rpcCached / rpcFast / call /
// tuple reads ([name, {args}]). Usage (from mobile/): node tools/rpc-check/scan.mjs src > /tmp/calls.json
import fs from 'fs'; import path from 'path';
const root = process.argv[2]; const out = [];
function walk(d){ for (const f of fs.readdirSync(d)) { const p = path.join(d,f); const s = fs.statSync(p);
  if (s.isDirectory()) walk(p); else if (/\.(tsx?|js)$/.test(f)) scan(p); } }
function scan(file){ const src = fs.readFileSync(file,'utf8'); const re = /(?:\brpc|peekRpc|rpcCached|rpcFast|\bcall|\[)(?:<(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)*>)?\(?\s*'([a-z][a-z0-9_]+_[a-z0-9_]+)'\s*(,)?/g; let m;
  while ((m = re.exec(src))) { const name = m[1]; let keys = null; let dynamic = false;
    if (m[2]) { let i = re.lastIndex; while (/\s/.test(src[i])) i++;
      if (src[i] === '{') { let depth = 0, j = i; for (; j < src.length; j++) { if (src[j]==='{') depth++; else if (src[j]==='}') { depth--; if (!depth) break; } }
        const body = src.slice(i+1, j); keys = []; let d2 = 0, tok = '';
        for (const ch of body) { if ('{[('.includes(ch)) d2++; if (')]}'.includes(ch)) d2--; if (ch === ',' && d2 === 0) { keys.push(tok); tok=''; } else tok += ch; }
        keys.push(tok); keys = keys.map(k => k.trim()).filter(Boolean).map(k => { if (k.startsWith('...')) { dynamic = true; return null; } const mm = k.match(/^['"]?([A-Za-z0-9_]+)['"]?\s*(:|$)/); return mm ? mm[1] : (dynamic = true, null); }).filter(Boolean);
      } else dynamic = true; }
    else keys = [];
    const line = src.slice(0, m.index).split('\n').length;
    out.push({ name, keys, dynamic, at: path.relative(root, file) + ':' + line }); } }
walk(root); console.log(JSON.stringify(out));
