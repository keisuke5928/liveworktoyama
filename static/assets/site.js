/* Live & Work Toyama: small enhancements. Every page works without this file. */
(function () {
  var KEY = 'lwt-lang';
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-lang]');
    if (a) { try { localStorage.setItem(KEY, a.getAttribute('data-lang')); } catch (_) {} }
    // Count clicks to the original job pages (company recruitment page or job site). No personal data.
    var cta = e.target.closest && e.target.closest('a[data-cta]');
    if (cta && typeof window.gtag === 'function') {
      window.gtag('event', 'cta_click', { cta: cta.getAttribute('data-cta'), transport_type: 'beacon' });
    }
    var ap = e.target.closest && e.target.closest('a[data-apply]');
    if (ap && typeof window.gtag === 'function') {
      window.gtag('event', 'apply_click', { link_type: ap.getAttribute('data-apply'), link_domain: ap.hostname, transport_type: 'beacon' });
    }
    document.querySelectorAll('header details[open]').forEach(function (open) {
      if (!open.contains(e.target)) open.open = false;
    });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var open = document.querySelector('header details[open]');
    if (open) { open.removeAttribute('open'); open.querySelector('summary').focus(); }
  });
  var newsFilter = document.querySelector('[data-news-filter]');
  if (newsFilter) {
    var topics = Array.from(newsFilter.querySelectorAll('button[data-topic]'));
    var articles = document.querySelectorAll('[data-news-topic]');
    var count = newsFilter.querySelector('[data-count]');
    function showTopic() {
      var topic = new URL(location.href).searchParams.get('topic') || '';
      if (!topics.some(function (button) { return button.dataset.topic === topic; })) topic = '';
      topics.forEach(function (button) {
        button.setAttribute('aria-pressed', button.dataset.topic === topic);
      });
      var visible = 0;
      articles.forEach(function (article) {
        article.hidden = !!topic && article.dataset.newsTopic !== topic;
        if (!article.hidden) visible++;
      });
      count.textContent = count.dataset.count.replace('{n}', visible);
    }
    newsFilter.addEventListener('click', function (e) {
      var button = e.target.closest('button[data-topic]');
      if (!button || button.getAttribute('aria-pressed') === 'true') return;
      var url = new URL(location.href);
      if (button.dataset.topic) url.searchParams.set('topic', button.dataset.topic);
      else url.searchParams.delete('topic');
      history.pushState(null, '', url);
      showTopic();
    });
    window.addEventListener('popstate', showTopic);
    showTopic();
    newsFilter.hidden = false;
  }
  var btn = document.querySelector('button[data-copy]');
  if (btn && navigator.clipboard && navigator.clipboard.writeText) {
    var field = document.querySelector('[data-copy-field]');
    var input = field.querySelector('input');
    var status = document.querySelector('[data-copy-status]');
    field.hidden = true;
    btn.hidden = false;
    btn.addEventListener('click', function () {
      status.textContent = '';
      navigator.clipboard.writeText(input.value).then(function () {
        status.textContent = btn.getAttribute('data-done');
      }).catch(function () {
        field.hidden = false;
        input.focus();
        input.select();
        status.textContent = btn.getAttribute('data-manual');
      });
    });
  }
})();
