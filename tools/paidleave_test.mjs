// Check that static/assets/paidleave.js and tools/paidleave.py give the same answers, and match the ministry's example.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const calc = createRequire(import.meta.url)(path.join(ROOT, 'static/assets/paidleave.js'))(JSON.parse(fs.readFileSync(path.join(ROOT, 'content/paidleave.json'), 'utf8')).days);
const day = (n) => { const x = new Date(Date.UTC(2016, 0, 1 + n)); return [x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()]; };
const cases = [];
for (let s = 0; s < 4400; s += 1) for (const later of [0, 183, 547, 1300, 3000]) cases.push([day(s), 1 + (s + later) % 5, day(s + later)]);
const py = JSON.parse(execFileSync('python3', ['-c', `
import sys, json, datetime as dt
sys.path.insert(0, 'tools')
import paidleave as p
D = dt.date
r = p.compute(D(2026, 4, 1), 5, D(2026, 10, 1))
assert r['got'] == (D(2026, 10, 1), 10) and r['must'] == D(2027, 9, 30) and r['max'] == 10, 'ministry example'
assert p.compute(D(2026, 4, 1), 5, D(2026, 9, 30))['max'] == 0
f = lambda v: [v.year, v.month, v.day] if isinstance(v, D) else [f(v[0]), v[1]] if isinstance(v, tuple) else v
print(json.dumps([{k: f(v) for k, v in p.compute(D(*a), w, D(*b)).items()} for a, w, b in json.load(sys.stdin)]))`], { cwd: ROOT, input: JSON.stringify(cases), maxBuffer: 1e8 }));
let bad = 0;
cases.forEach((c, i) => { const js = calc(...c); for (const k in js) if (JSON.stringify(js[k]) !== JSON.stringify(py[i][k])) { bad++; if (bad < 6) console.log('NG', c, k, js[k], py[i][k]); } });
console.log(bad ? `${bad} differences` : `OK: ${cases.length} cases are the same in Python and JavaScript`);
process.exit(bad ? 1 : 0);
