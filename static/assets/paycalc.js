/* Take-home pay calculator. Same calculation as tools/paycalc.py. Nothing typed here leaves the browser. */
(function () {
  'use strict';
  function make(R) {
    var r6 = function (x) { return Math.round(x * 1e6) / 1e6; };
    var half = function (x) { return Math.ceil(r6(x - 0.5)); };
    var pickRow = function (rows, v) { for (var i = 0; i < rows.length; i++) if (rows[i][0] === null || v <= rows[i][0]) return rows[i]; };
    function grade(pay, lo, hi) {
      var out = R.grades[0][0];
      R.grades.forEach(function (g) { if (pay >= g[1]) out = g[0]; });
      return Math.max(lo, Math.min(hi, out));
    }
    function incomeTax(after, dep) {
      var d = pickRow(R.pay_deduction, after);
      var b = after - Math.ceil(r6(after * d[1] + d[2])) - R.dep_deduction * dep - pickRow(R.basic_deduction, after)[1];
      if (b <= 0) return 0;
      var t = pickRow(R.tax, b);
      return Math.floor(r6((b * t[1] - t[2]) / 10) + 0.5) * 10;
    }
    function residentTax(pay, social, dep) {
      var y = pay * 12, d = pickRow(R.resident_deduction, y), income = y - (y * d[1] + d[2]);
      if (income <= 450000 + (dep ? 350000 * dep + 320000 : 0)) return 0;
      var taxable = Math.max(0, income - social * 12 - 430000 - 330000 * dep);
      return Math.floor(Math.round(Math.max(0, taxable * 0.10 - 2500) + 5500) / 12 / 100 + 0.5) * 100;
    }
    return function (o) {
      var out = { health: 0, pension: 0, resident: 0 }, pay = o.pay;
      if (o.insured) {
        out.health = half(grade(pay, 58000, 1390000) * (R.health[o.pref] + R.child + (o.care ? R.care : 0)) / 200);
        out.pension = half(grade(pay, 88000, 650000) * R.pension / 200);
      }
      out.employment = half(pay * R.employment[o.work] / 1000);
      var social = out.health + out.pension + out.employment;
      out.income = incomeTax(pay - social, o.dep);
      if (o.resident) out.resident = residentTax(pay, social, o.dep);
      out.net = pay - social - out.income - out.resident;
      return out;
    };
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = make; return; }
  var form = document.getElementById('paycalc'), box = document.getElementById('payout');
  if (!form || !box) return;
  var R = JSON.parse(document.getElementById('paycalc-rates').textContent);
  var L = JSON.parse(document.getElementById('paycalc-labels').textContent);
  var calc = make(R), f = form.elements, sent = false;
  var yen = function (n) { return (n < 0 ? '−' : '') + '¥' + Math.abs(n).toLocaleString('en-US'); };
  var num = function (el) { var n = Math.floor(Number(el.value)); return isFinite(n) && n > 0 ? Math.min(n, Number(el.max)) : 0; };
  function row(tag, label, value, cls) {
    var tr = document.createElement('div'); tr.className = 'prow' + (cls ? ' ' + cls : '');
    var a = document.createElement('span'), b = document.createElement(tag); a.textContent = label; b.textContent = value;
    tr.appendChild(a); tr.appendChild(b); box.appendChild(tr);
  }
  function show() {
    var hour = f.mode.value === 'hour', pay = num(f.pay) * (hour ? num(f.hours) : 1);
    form.querySelector('.hours').hidden = !hour;
    var rent = num(f.rent);
    var r = calc({ pay: pay, pref: f.pref.value, dep: Number(f.dep.value), work: f.work.value, insured: f.insured.checked, care: f.care.checked, resident: f.resident.checked });
    box.textContent = ''; box.hidden = false;
    row('strong', L.net, yen(r.net - rent), 'net');
    row('span', L.total, yen(pay));
    ['health', 'pension', 'employment', 'income', 'resident'].forEach(function (k) { if (k !== 'resident' || f.resident.checked) row('span', L[k], yen(-r[k])); });
    if (rent) row('span', L.rent, yen(-rent));
    row('span', L.year, yen((r.net - rent) * 12));
    cities(pay);
  }
  /* the same pay in seven lives (content/citycost.json): one person, under 40, resident tax paid */
  var C = JSON.parse(document.getElementById('citycost').textContent), rows = document.getElementById('cityrows');
  var y100 = function (n) { return yen(Math.round(n / 100) * 100); };
  function cities(pay) {
    document.getElementById('citypay').textContent = yen(pay);
    rows.textContent = '';
    C.map(function (c) { return [calc({ pay: pay, pref: c.pref, dep: 0, work: 'general', insured: true, care: false, resident: true }).net - c.rent - c.go - c.life, c]; })
      .sort(function (a, b) { return b[0] - a[0]; }).forEach(function (x) {
        var tr = document.createElement('tr'), c = x[1];
        if (c.id.indexOf('toyama') === 0) tr.className = 'on';
        [c.name, y100(c.rent), y100(c.go), y100(x[0])].forEach(function (v, i) {
          var e = document.createElement(i ? 'td' : 'th'), to = e;
          if (!i) e.scope = 'row';
          if (i === 3) to = e.appendChild(document.createElement('b'));
          to.textContent = v; tr.appendChild(e);
        });
        rows.appendChild(tr);
      });
  }
  form.hidden = false;
  /* a job listing links here with #per=month&pay=220000 */
  function fromHash() {
    var m = /per=(month|hour)&pay=(\d{1,7})/.exec(location.hash);
    if (m) { f.mode.value = m[1]; f.pay.value = m[2]; }
    if (location.hash === '#city') { f.mode.value = 'month'; f.pay.value = 250000; } /* from the video "Same pay: ¥250,000" */
  }
  fromHash();
  window.addEventListener('hashchange', function () { fromHash(); show(); });
  f.mode.addEventListener('change', function () { f.pay.value = f.mode.value === 'hour' ? 1119 : 220000; });
  form.addEventListener('submit', function (e) { e.preventDefault(); });
  form.addEventListener('input', function () {
    show();
    if (!sent && window.gtag) { sent = true; window.gtag('event', 'cta_click', { cta: 'paycalc_use' }); } /* only that it was used, not the numbers */
  });
  form.addEventListener('change', show);
  show();
})();
