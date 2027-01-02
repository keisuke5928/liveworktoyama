/* Live & Work Toyama: job search (runs in the browser; no data is sent anywhere). */
(function () {
  var C = window.JOBSEARCH; if (!C) return;
  var L = C.L, lang = C.lang, form = document.getElementById('jobsearch');
  var out = document.getElementById('jresults'), cnt = document.getElementById('jcount'), more = document.getElementById('jmore');
  var clear = document.getElementById('jclear'), error = document.getElementById('jerror');
  var retry = document.getElementById('jretry'), ready = false;
  var KEY = 'lwt-saved-jobs', PAGE = 30, shown = 0, list = [], all = [];
  var temporarySaved = null;
  function saved() {
    if (temporarySaved) return temporarySaved.slice();
    try {
      var stored = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(stored) ? stored.filter(function (id) { return typeof id === 'string'; }) : [];
    } catch (_) {
      return [];
    }
  }
  function setSaved(ids) {
    try {
      localStorage.setItem(KEY, JSON.stringify(ids));
      temporarySaved = null;
    } catch (_) {
      temporarySaved = ids;
    }
  }
  function saveLabel(on) {
    if (!on) return '☆ ' + L.save;
    return '★ ' + (temporarySaved ? L.saved_temporary : L.saved);
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]; }); }
  function safeUrl(u) {
    if (typeof u !== 'string' || !/^https?:\/\/[^/]/i.test(u) || /[\x00-\x20\x7f\\]/.test(u)) return '';
    try {
      var url = new URL(u);
      var authority = u.split(/[/?#]/)[2];
      return url.hostname && !/[@%]/.test(authority) ? u : '';
    } catch (e) {
      return '';
    }
  }
  function f(k, o) { var s = L[k] || k; for (var x in o) s = s.split('{' + x + '}').join(o[x]); return s; }
  function yen(n) { return '¥' + Number(n).toLocaleString('en-US'); }
  function title(j) {
    if (typeof j.t === 'object') return j.t[lang] || j.t.en || j.t.ja;
    if (lang === 'ja' || lang === 'easy') return j.t;
    return f('job_auto_title', {cat: L['job_cat_' + j.c], emp: L['emp_' + j.m], city: L['region_' + j.r]});
  }
  function pay(j) {
    var p = j.p || {}; if (!p.min && !p.max) return L.pay_unknown;
    var x = p.min && p.max && p.min !== p.max ? f('pay_range', {a: yen(p.min), b: yen(p.max)}) : (p.min === p.max ? yen(p.min) : f('pay_from', {a: yen(p.min || p.max)}));
    return f('pay_' + (p.per || 'month'), {x: x});
  }
  function fmtDate(s) { return s ? s.replace(/-/g, '/') : ''; }
  function card(j) {
    var sv = saved().indexOf(j.id) >= 0;
    var meta = [L['job_cat_' + j.c], L['region_' + j.r], L['emp_' + j.m]].filter(Boolean).join(' · ');
    var chips = [];
    if (j.ft) chips.push(L.job_foreign_text);
    if (j.jl) chips.push(f('jlpt_short', {lv: j.jl}));
    if (j.hs) chips.push(L.opt_housing);
    if (j.hol >= 120) chips.push(L.opt_hol120);
    if (j.b) chips.push(L.opt_bonus);
    if (j.ap && j.ap.online) chips.push(L.opt_online);
    if (j.nq === true) chips.push(L.opt_noqual);
    else if (j.nd === true) chips.push(L.opt_nolicense);
    var tt = esc(title(j));
    if (j.k === 'a' && (lang === 'ja' || lang === 'en') && /^[A-Za-z0-9_-]+$/.test(j.id)) tt = '<a href="/' + lang + '/jobs/' + j.id + '/">' + tt + '</a>';
    if (j.k === 'c' && /^[A-Za-z0-9_-]+$/.test(j.id)) tt = '<a href="/' + lang + '/jobs/#' + j.id + '">' + tt + '</a>';
    var h = '<article class="card job jc"><button type="button" class="save" data-id="' + esc(j.id) + '" aria-pressed="' + sv + '">' + esc(saveLabel(sv)) + '</button>' +
      '<p class="jc-meta">' + esc(meta) + '</p><h3>' + tt + '</h3>';
    if (typeof j.t !== 'object' && lang !== 'ja' && lang !== 'easy') h += '<p class="jc-ja" lang="ja">' + esc(j.t) + '</p>';
    h += '<p class="jc-pay">' + esc(pay(j)) + '</p><p class="jc-emp">' +
      (typeof j.es === 'string' && /^[a-z0-9-]+$/.test(j.es) ? '<a href="/' + lang + '/employers/' + esc(j.es) + '/" lang="ja">' + esc(j.e) + '</a>' : esc(j.e)) + '</p>';
    if (chips.length) h += '<ul class="jc-chips">' + chips.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>';
    if (j.oj) h += '<p class="jc-cond">' + esc(L.job_basis_jlpt.replace(/[（(][^（()）]*[)）]\s*[:：]\s*$/, '').replace(/[:：]\s*$/, '')) + '</p>';
    var known = j.q || [];
    var qualifications = known.map(function (q) { return L['q_' + q]; });
    if (j.nq === true) qualifications.unshift(L.opt_noqual);
    else if (!known.some(function (q) { return q !== 'pc'; })) qualifications.unshift(L.job_qualifications_unknown);
    if (j.nd === true && j.nq !== true) qualifications.push(L.opt_nolicense);
    var qualificationSource = safeUrl(j.qs);
    var qualificationDetails = esc(qualifications.join(' · '));
    if (qualificationSource) {
      qualificationDetails += ' · <a href="' + esc(qualificationSource) + '" target="_blank" rel="noopener noreferrer">' +
        esc(L.job_qualification_source) + '</a>';
    }
    var rows = [];
    if (j.h) rows.push([L.job_hours, esc(j.h)]);
    rows.push([L.job_qualifications, qualificationDetails]);
    if (j.jl) rows.push([L.job_japanese, esc(f('jlpt_fmt', {lv: j.jl}))]);
    if (j.hol) rows.push([L.job_holidays, esc(f('holidays_fmt', {n: j.hol}))]);
    if (j.b) rows.push([L.job_bonus, esc(f('bonus_fmt', {n: j.b}))]);
    if (j.hs) rows.push([L.job_housing, esc(L.housing_single)]);
    if (j.ap) {
      rows.push([L.job_howto, esc(j.ap.online ? L.howto_online : L.howto_hw) + ' · <a href="/' + C.lang + '/guides/applying-for-a-job/">' + esc(L.howto_guide) + '</a>']);
      var papers = [];
      if (j.ap.resume) papers.push(j.ap.photo ? L.pap_photo : L.pap_resume);
      if (j.ap.career) papers.push(L.pap_career);
      if (papers.length) rows.push([L.job_papers, esc(papers.join(' · '))]);
      var steps = [];
      if (j.ap.screening) steps.push(L.step_screening);
      if (j.ap.test) steps.push(L.step_test);
      if (j.ap.interviews) steps.push(f('step_interview', {n: j.ap.interviews}));
      if (steps.length) rows.push([L.job_steps, esc(steps.join(' · '))]);
      if (j.hw) rows.push([L.job_show, '<span class="showja" lang="ja">' + esc(f('job_show_ja', {no: j.hw})) + '</span>']);
    }
    if (j.pub) rows.push([L.job_posted, esc(fmtDate(j.pub)) + (j.hw ? ' · ' + esc(f('job_hw_no', {no: j.hw})) : '')]);
    h += '<details class="jdet"><summary>' + esc(L.more_details) + '</summary><div><dl>' +
      rows.map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + r[1] + '</dd>'; }).join('') + '</dl></div></details>';
    h += '<div class="btns">';
    if (j.o) h += '<a class="btn sm" data-apply="official" href="' + esc(j.o) + '" target="_blank" rel="noopener nofollow">' + esc(L.job_apply_official) + '</a>';
    if (j.u) h += '<a class="btn sm' + (j.o ? ' ghost' : '') + '" data-apply="source" href="' + esc(j.u) + '" target="_blank" rel="noopener nofollow">' + esc(j.o ? L.job_apply_source : L.job_apply) + '</a>';
    h += '<p class="vnote">' + esc(L.visa_check) + ' <a href="/' + C.lang + '/guides/changing-jobs/">' + esc(L.visa_check_link) + '</a></p></div>';
    if (j.ck) h += '<p class="jc-src">' + esc(L.job_checked) + ': ' + esc(fmtDate(j.ck)) + (j.hw ? ' · ' + esc(L.job_source) + ': ' + esc(L.job_src_hw) : '') + '</p>';
    return h + '</article>';
  }
  function monthlyMinimum(j) {
    var pay = j.p || {};
    var minimum = Number(pay.min) || 0;
    if (pay.per === 'month') return minimum;
    if (pay.per === 'year') return minimum / 12;
    return 0;
  }
  function hourlyMinimum(j) {
    var pay = j.p || {};
    return pay.per === 'hour' ? Number(pay.min) || 0 : 0;
  }
  function apply() {
    var q = new FormData(form), get = function (k) { return q.get(k) || ''; };
    var query = syncLanguageLinks(q);
    history.replaceState(null, '', location.pathname + query + location.hash);
    if (!ready) return;
    var kw = get('kw').trim().toLowerCase();
    var terms = kw ? kw.split(/\s+/) : [];
    var cat = get('cat'), emp = get('emp'), city = get('city');
    var payFilter = get('pay');
    var pmin = Number(payFilter) || 0;
    var hourlyThreshold = payFilter.startsWith('hour-') ? Number(payFilter.slice(5)) : 0;
    var savedOnly = get('saved');
    var sv = saved(), week = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
    list = all.filter(function (j) {
      if (cat && j.c !== cat) return false;
      if (emp && j.m !== emp) return false;
      if (city && j.r !== city) return false;
      if (pmin && monthlyMinimum(j) < pmin) return false;
      if (hourlyThreshold && hourlyMinimum(j) < hourlyThreshold) return false;
      if (get('housing') && !j.hs) return false;
      if (get('nolicense') && j.nd !== true && j.nq !== true) return false;
      if (get('noqual') && j.nq !== true) return false;
      if (get('hol120') && !(j.hol >= 120)) return false;
      if (get('bonus') && !j.b) return false;
      if (get('foreign') && !j.ft) return false;
      if (get('official') && !j.o) return false;
      if (get('online') && !(j.ap && j.ap.online)) return false;
      if (get('new') && !(j.pub && j.pub >= week)) return false;
      if (savedOnly && sv.indexOf(j.id) < 0) return false;
      if (terms.length) {
        var hay = (typeof j.t === 'object' ? Object.keys(j.t).map(function (k) { return j.t[k]; }).join(' ') : j.t) + ' ' + j.e + ' ' + (L['job_cat_' + j.c] || '') + ' ' + (L['region_' + j.r] || '');
        hay = hay.toLowerCase();
        if (!terms.every(function (term) { return hay.includes(term); })) return false;
      }
      return true;
    });
    var s = get('sort');
    list.sort(function (a, b) {
      if (!s && a.k !== b.k) return a.k === 'c' ? -1 : 1;
      var newest = (b.pub || '').localeCompare(a.pub || '');
      if (s === 'pay') return monthlyMinimum(b) - monthlyMinimum(a) || newest;
      if (s === 'hourly') return hourlyMinimum(b) - hourlyMinimum(a) || newest;
      if (s === 'hol') return (b.hol || 0) - (a.hol || 0) || newest;
      return newest;
    });
    shown = 0; out.innerHTML = '';
    var noSavedJobs = !list.length && savedOnly && !all.some(function (job) { return sv.indexOf(job.id) >= 0; });
    cnt.textContent = list.length ? f('results_n', {n: list.length.toLocaleString('en-US')}) : (noSavedJobs ? L.saved_jobs_empty : L.no_results);
    clear.hidden = list.length > 0 || !Array.from(q).some(function (entry) {
      return entry[0] !== 'sort' && entry[1].trim();
    });
    page();
    showActive(q);
    updateFloat();
  }
  var ADV = ['emp', 'pay', 'hol120', 'bonus', 'official', 'online'];
  var details = document.getElementById('jmoreopts'), act = document.getElementById('jactive'), actList = document.getElementById('jactive-list');
  var flt = document.getElementById('jfloat'), resH = document.getElementById('jres-h'), resInView = false;
  function fieldLabel(name, value) {
    var el = form.elements.namedItem(name);
    if (!el) return value;
    if (el.type === 'checkbox') return el.parentNode.textContent.trim();
    if (el.tagName === 'SELECT') { var o = el.options[el.selectedIndex]; return o ? o.textContent : value; }
    return '“' + value + '”';
  }
  function showActive(q) {
    var items = [], adv = 0;
    q.forEach(function (v, k) {
      if (!v || k === 'sort' || !String(v).trim()) return;
      if (ADV.indexOf(k) >= 0) adv++;
      items.push('<button type="button" class="chip jx" data-k="' + esc(k) + '" aria-label="' + esc(L.remove_cond + ': ' + fieldLabel(k, v)) + '">' + esc(fieldLabel(k, v)) + ' <span aria-hidden="true">×</span></button>');
    });
    actList.innerHTML = items.join(' ');
    act.hidden = !items.length;
    details.querySelector('.mcount').textContent = adv ? '(' + adv + ')' : '';
  }
  actList.addEventListener('click', function (e) {
    var b = e.target.closest('button.jx'); if (!b) return;
    var el = form.elements.namedItem(b.getAttribute('data-k'));
    if (!el) return;
    if (el.type === 'checkbox') el.checked = false; else el.value = '';
    apply();
    cnt.focus();
  });
  function updateFloat() {
    flt.textContent = f('show_jobs_n', {n: list.length.toLocaleString('en-US')});
    flt.hidden = !ready || resInView || !list.length;
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      var r = es[0].boundingClientRect;
      resInView = es[0].isIntersecting || r.top < 0;
      updateFloat();
    }).observe(resH);
  }
  flt.addEventListener('click', function (e) {
    e.preventDefault();
    resH.scrollIntoView({block: 'start'});
    cnt.focus({preventScroll: true});
  });
  function syncLanguageLinks(fields) {
    var params = new URLSearchParams();
    fields.forEach(function (v, k) { if (v) params.set(k, v); });
    var query = params.size ? '?' + params : '';
    document.querySelectorAll('details.lang a[data-lang]').forEach(function (link) {
      var target = new URL(link.href);
      target.search = query;
      link.href = target.href;
    });
    return query;
  }
  function page() {
    out.insertAdjacentHTML('beforeend', list.slice(shown, shown + PAGE).map(card).join(''));
    shown += PAGE; more.hidden = shown >= list.length;
  }
  function restore() {
    var p = new URLSearchParams(location.search);
    p.forEach(function (value, name) {
      var field = form.elements.namedItem(name);
      if (!field || field.name !== name) return;
      if (field.type === 'checkbox') field.checked = true;
      else field.value = value;
    });
  }
  form.addEventListener('input', function (e) {
    if (e.target === form.elements.kw) apply();
  });
  form.addEventListener('change', function (e) {
    if (e.target !== form.elements.kw) apply();
  });
  var sortSel = document.querySelector('select[name="sort"][form="jobsearch"]');
  if (sortSel) sortSel.addEventListener('change', apply);
  form.addEventListener('submit', function (e) { e.preventDefault(); apply(); });
  form.addEventListener('reset', function () {
    var focusResults = document.activeElement === clear;
    setTimeout(function () {
      apply();
      if (focusResults) cnt.focus();
    }, 0);
  });
  more.addEventListener('click', function () {
    var firstNew = out.children.length;
    page();
    var heading = out.children[firstNew].querySelector('h3');
    heading.tabIndex = -1;
    heading.focus();
  });
  out.addEventListener('click', function (e) {
    var b = e.target.closest('button.save'); if (!b) return;
    var id = b.getAttribute('data-id'), a = saved(), i = a.indexOf(id);
    if (i >= 0) a.splice(i, 1); else a.push(id);
    setSaved(a);
    if (form.elements.saved.checked && i >= 0 && saved().indexOf(id) < 0) {
      apply();
      cnt.focus();
      return;
    }
    var on = i < 0; b.setAttribute('aria-pressed', on); b.textContent = saveLabel(on);
  });
  function loadJobs() {
    if (document.activeElement === retry) cnt.focus();
    error.hidden = true;
    cnt.textContent = L.jobs_loading;
    fetch(C.data).then(function (response) {
      if (!response.ok) throw new Error('Job data request failed');
      return response.json();
    }).then(function (jobs) {
      if (!Array.isArray(jobs)) throw new Error('Invalid job data');
      all = jobs.map(function (j) {
        return Object.assign({}, j, {o: safeUrl(j.o), u: safeUrl(j.u)});
      });
      ready = true;
      apply();
    }).catch(function () {
      ready = false;
      cnt.textContent = L.jobs_load_failed;
      error.hidden = false;
    });
  }
  retry.addEventListener('click', loadJobs);
  restore();
  var p0 = new URLSearchParams(location.search);
  if (window.matchMedia('(min-width: 900px)').matches || ADV.some(function (k) { return p0.get(k); })) details.open = true;
  syncLanguageLinks(new FormData(form));
  loadJobs();
})();
