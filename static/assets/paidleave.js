/* Paid leave calculator. Same calculation as tools/paidleave.py. The date typed here never leaves the browser. */
(function () {
  'use strict';
  /* dates are [year, month 1-12, day], so time zones do not matter */
  function last(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  function addMonths(d, n) {
    var k = d[0] * 12 + d[1] - 1 + n, y = Math.floor(k / 12), m = k % 12 + 1;
    if (d[2] <= last(y, m)) return [y, m, d[2]];
    return m === 12 ? [y + 1, 1, 1] : [y, m + 1, 1];
  }
  function before(d) { var x = new Date(Date.UTC(d[0], d[1] - 1, d[2] - 1)); return [x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()]; }
  function key(d) { return d[0] * 10000 + d[1] * 100 + d[2]; }
  function make(days) {
    return function (start, week, today) {
      var row = days[week], n = 0;
      while (key(addMonths(start, 6 + 12 * n)) <= key(today)) n++;
      var grant = function (i) { return [addMonths(start, 6 + 12 * i), row[Math.min(i, 6)]]; };
      var out = { max: 0, next: grant(n), got: null, exp: null, must: null };
      if (n) {
        out.got = grant(n - 1);
        out.max = out.got[1] + (n > 1 ? grant(n - 2)[1] : 0);
        out.exp = before(addMonths(start, 6 + 12 * (Math.max(n - 2, 0) + 2)));
        if (out.got[1] >= 10) out.must = before(addMonths(start, 6 + 12 * n));
      }
      return out;
    };
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = make; return; }
  var form = document.getElementById('paidleave'), box = document.getElementById('leaveout');
  if (!form || !box) return;
  var D = JSON.parse(document.getElementById('leave-data').textContent), L = D.text, calc = make(D.days), f = form.elements, sent = false;
  var fill = function (s, o) { return s.replace(/\{(\w+)\}/g, function (_, k) { return o[k]; }); };
  var date = function (d) { return fill(L.date, { y: d[0], m: d[1], d: d[2], month: L.months[d[1] - 1] }); };
  var count = function (n) { return fill(n === 1 ? L.n1 : L.n, { n: n }); };
  var on = function (g) { return fill(L.on, { date: date(g[0]), days: count(g[1]) }); };
  function row(tag, label, value, cls) {
    var tr = document.createElement('div'); tr.className = 'prow' + (cls ? ' ' + cls : '');
    var a = document.createElement('span'), b = document.createElement(tag); a.textContent = label; b.textContent = value;
    tr.appendChild(a); tr.appendChild(b); box.appendChild(tr);
  }
  function show() {
    var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(f.start.value), now = new Date();
    if (!m || Number(m[1]) < 1950) return; /* still typing */
    var r = calc([+m[1], +m[2], +m[3]], f.week.value, [now.getFullYear(), now.getMonth() + 1, now.getDate()]);
    box.textContent = '';
    row('strong', L.max, count(r.max), 'net');
    if (r.got) row('span', L.got, on(r.got));
    row('span', L.next, on(r.next));
    if (r.exp) row('span', L.exp, date(r.exp));
    if (r.must) row('span', L.must, date(r.must));
  }
  form.addEventListener('submit', function (e) { e.preventDefault(); });
  form.addEventListener('input', function () {
    show();
    if (!sent && window.gtag) { sent = true; window.gtag('event', 'cta_click', { cta: 'paidleave_use' }); } /* only that it was used, not the date */
  });
  form.addEventListener('change', show);
  show();
})();
