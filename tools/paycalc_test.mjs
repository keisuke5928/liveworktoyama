// Check that static/assets/paycalc.js and tools/paycalc.py give the same numbers, and match the official example.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const calc = createRequire(import.meta.url)(path.join(ROOT, 'static/assets/paycalc.js'))(JSON.parse(fs.readFileSync(path.join(ROOT, 'content/paycalc.json'), 'utf8')).rates);
const cases = [];
for (let pay = 0; pay <= 1500000; pay += 7919) for (const dep of [0, 2]) for (const on of [true, false]) cases.push({ pay, pref: pay % 2 ? 'toyama' : 'tokyo', dep, care: !on, insured: on || dep > 0, work: on ? 'general' : 'special', resident: true });
const py = JSON.parse(execFileSync('python3', ['-c', `
import sys, json
sys.path.insert(0, 'tools')
import paycalc
assert paycalc.income_tax(177000, 2) == 110 and paycalc.income_tax(446000, 8) == 770 and paycalc.income_tax(775200, 3) == 58790, 'NTA examples'
print(json.dumps([paycalc.compute(**c) for c in json.load(sys.stdin)]))`], { cwd: ROOT, input: JSON.stringify(cases), maxBuffer: 1e8 }));
let bad = 0;
cases.forEach((c, i) => { const js = calc(c); for (const k in js) if (js[k] !== py[i][k]) { bad++; if (bad < 6) console.log('NG', c, k, js[k], py[i][k]); } });
console.log(bad ? `${bad} differences` : `OK: ${cases.length} cases are the same in Python and JavaScript`);
process.exit(bad ? 1 : 0);
