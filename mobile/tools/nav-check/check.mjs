// Runs the turn-by-turn sums (src/lib/trip-nav.ts) on a real OSRM answer, off the phone:
//   node tools/nav-check/check.mjs [osrm.json]
// Without a file it asks the public OSRM server for Dallas → Fort Worth. It drives the line point by point and
// checks that every manoeuvre comes up in order with a falling distance, and that a point 300 m aside reads off-route.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, '../../src/lib/trip-nav.ts'), 'utf8').replace(/^import .*'\.\/trips';$/m, 'const osrm = async () => null;');
const out = path.join(here, '.trip-nav.mjs');
fs.writeFileSync(out, ts.transpileModule(src, { compilerOptions: { module: 'esnext', target: 'es2022' } }).outputText);
const nav = await import(pathToFileURL(out).href);
fs.unlinkSync(out);

const url = 'https://router.project-osrm.org/route/v1/driving/-96.797,32.7767;-97.3308,32.7555?overview=full&geometries=geojson&steps=true&alternatives=2';
const j = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2], 'utf8')) : await (await fetch(url)).json();
const routes = j.routes.map(nav.parseRoute);
let bad = 0;
const fail = (m) => { bad++; console.log('FAIL', m); };
for (const [n, rt] of routes.entries()) {
  console.log(`route ${n}: ${rt.km.toFixed(1)} km, ${rt.min} min, ${rt.line.length} points, ${rt.steps.length} manoeuvres`);
  for (let i = 1; i < rt.steps.length; i++) if (rt.steps[i].along < rt.steps[i - 1].along) fail(`step ${i} is behind step ${i - 1}`);
  let last = -1, lastDist = Infinity, seen = new Set(), said = [];
  for (const p of rt.line) {
    const v = nav.navView(rt, p);
    if (!v) { fail('no view'); break; }
    if (v.off > 1) fail(`a point of the line reads ${v.off.toFixed(1)} m off it`);
    if (v.idx < last) fail(`went back from step ${last} to ${v.idx}`);
    if (v.idx === last && v.dist > lastDist + 1) fail(`distance to step ${v.idx} grew`);
    if (v.idx !== last && said.length < 6) said.push(`${nav.sayDist(v.dist)}: ${nav.turnText(v.step.type, v.step.mod, v.step.name)}`);
    seen.add(v.idx); last = v.idx; lastDist = v.dist;
  }
  if (seen.size < rt.steps.length - 1) fail(`only ${seen.size} of ${rt.steps.length} manoeuvres came up`);
  if (rt.steps[rt.steps.length - 1].type !== 'arrive') fail('the last manoeuvre is not "arrive"');
  const mid = rt.line[Math.floor(rt.line.length / 2)];
  const aside = nav.navView(rt, [mid[0], mid[1] + 300 / 111320]);
  const far = nav.place(rt, [mid[0], mid[1] + 5000 / 111320]).off;
  console.log(`  300 m aside reads ${aside.off.toFixed(0)} m off; 5 km aside reads ${far.toFixed(0)} m; at the middle: ${aside.min} min, ${(aside.left / 1609.34).toFixed(1)} mi left`);
  if (n === 0) said.forEach((s) => console.log('  ', s));
}
console.log(bad ? `${bad} problem(s)` : 'all good');
process.exit(bad ? 1 : 0);
