/* Live & Work Toyama: small enhancements. Every page works without this file. */
(function () {
  var KEY = 'lwt-lang';
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-lang]');
    if (a) { try { localStorage.setItem(KEY, a.getAttribute('data-lang')); } catch (_) {} }
    // Count clicks to the original job pages (company recruitment page or job site). No personal data.
    var cta = e.target.closest && e.target.closest('[data-cta]');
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
  function setLanguageFilter(name, value) {
    document.querySelectorAll('header .lang a[data-lang]').forEach(function (link) {
      var url = new URL(link.href);
      if (value) url.searchParams.set(name, value);
      else url.searchParams.delete(name);
      link.setAttribute('href', url.pathname + url.search + url.hash);
    });
  }
  var contentSearch = document.getElementById('content-search');
  if (contentSearch) {
    function updateSearchLanguageLinks() {
      setLanguageFilter('type', contentSearch.elements['content-type'].value);
    }
    contentSearch.addEventListener('content-search-type-change', updateSearchLanguageLinks);
    updateSearchLanguageLinks();
  }
  var errorLanguages = document.querySelector('[data-error-languages]');
  if (errorLanguages) {
    var missingLanguage = location.pathname.split('/')[1];
    var matchingError = Array.from(errorLanguages.children).find(function (section) {
      return section.dataset.errorLang === missingLanguage;
    });
    if (matchingError) errorLanguages.prepend(matchingError);
  }
  var articleLanguage = document.querySelector('[data-article-language]');
  if (articleLanguage) {
    var preferred = Array.from(navigator.languages || [navigator.language || ''])
      .map(function (locale) { return locale.toLowerCase().split('-')[0]; })
      .find(function (locale) { return ['en', 'vi', 'id', 'ja'].indexOf(locale) !== -1; });
    var suggestion = preferred && articleLanguage.querySelector('a[hreflang="' + preferred + '"]');
    var alternate = suggestion && document.head.querySelector('link[rel="alternate"][hreflang="' + preferred + '"]');
    if (alternate && new URL(alternate.href).pathname === suggestion.pathname) {
      var dismissKey = 'lwt-lang-suggest-dismissed-' + preferred;
      var dismissed = false;
      try { dismissed = localStorage.getItem(dismissKey) === '1'; } catch (_) {}
      if (!dismissed) {
        suggestion.hidden = false;
        articleLanguage.hidden = false;
        articleLanguage.querySelector('button').addEventListener('click', function () {
          try { localStorage.setItem(dismissKey, '1'); } catch (_) {}
          articleLanguage.hidden = true;
          document.getElementById('article-title').focus();
        });
      }
    }
  }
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
      setLanguageFilter('topic', topic);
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
  var contact = document.querySelector('[data-contact-form]');
  if (contact) {
    var contactType = contact.querySelector('[data-contact-type]');
    var hiringType = contactType.querySelector('[data-contact-hiring]').value;
    var planField = contact.querySelector('[data-contact-plan-field]');
    var planSelect = contact.querySelector('[data-contact-plan-select]');
    var organization = contact.querySelector('[data-contact-org]') || contact.querySelector('input');
    var message = contact.querySelector('#contact-message');
    var contactStatus = contact.querySelector('[role="status"]');
    var copyField = contact.querySelector('[data-contact-copy]');
    var copyText = copyField.querySelector('textarea');
    var contactEmail = document.querySelector('[data-contact-email]');
    var params = new URL(location.href).searchParams;
    var entryType = params.get('contact') || 'hiring';
    if (entryType === 'job') entryType = 'hiring';
    var entryOption = Array.from(contactType.options).find(function (option) {
      return option.dataset.contactEntry === entryType;
    });
    if (entryOption) contactType.value = entryOption.value;
    var company = (params.get('company') || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 100);
    if (company && organization && !organization.value) organization.value = company;
    // from a job or company page: say which page it is about (only our own job and company addresses)
    var about = params.get('page') || '';
    if (/^\/(en|easy|ja|vi|id)\/(jobs|employers)\/[a-z0-9-]+\/$/.test(about) && !message.value) {
      message.value = (entryType === 'check' ? '求人票の無料チェックを希望します。\n対象のページ：' : '対象のページ：') + 'https://liveworktoyama.com' + about +
        (entryType === 'check' ? '\n困っていること（任意）：' : '\n直したいところ：');
    }
    function clearDraftOutput() {
      contactStatus.textContent = '';
      copyField.hidden = true;
    }
    function updatePlanField() {
      var hiring = contactType.value === hiringType;
      planField.hidden = !hiring;
      planSelect.disabled = !hiring;
      clearDraftOutput();
    }
    contactType.addEventListener('change', updatePlanField);
    planSelect.addEventListener('change', clearDraftOutput);
    document.querySelectorAll('a[data-contact-plan]').forEach(function (link) {
      link.addEventListener('click', function (event) {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        contactType.value = hiringType;
        planSelect.value = link.dataset.contactPlan;
        updatePlanField();
      });
    });
    updatePlanField();
    message.addEventListener('input', function () { message.setCustomValidity(''); });
    contact.addEventListener('submit', async function (e) {
      e.preventDefault();
      clearDraftOutput();
      var text = message.value.trim();
      if (!text) {
        message.setCustomValidity('お問い合わせ内容を入力してください。');
        message.reportValidity();
        return;
      }
      var subject = '【Live & Work Toyama】' + contactType.value;
      var org = organization.value.trim();
      var plan = contactType.value === hiringType && planSelect.value ? planSelect.selectedOptions[0].text : '';
      var body = (org ? '企業・団体名：' + org + '\n\n' : '') + (plan ? '相談したいプラン：' + plan + '\n\n' : '') + text;
      if (e.submitter && e.submitter.value === 'copy') {
        var draft = '件名：' + subject + '\n\n' + body;
        try {
          await navigator.clipboard.writeText(draft);
          contactStatus.textContent = '件名と本文をコピーしました。ウェブメールに貼り付けて送信してください。';
        } catch (_) {
          copyText.value = draft;
          copyField.hidden = false;
          copyText.focus();
          copyText.select();
          contactStatus.textContent = '選択した件名と本文をコピーして、ウェブメールから送信してください。';
        }
        return;
      }
      var mail = document.createElement('a');
      var url = new URL(contactEmail.href);
      var query = new URLSearchParams({ subject: subject, body: body.replace(/\r?\n/g, '\r\n') });
      url.search = query.toString().replace(/\+/g, '%20');
      mail.href = url.href;
      mail.click();
      contactStatus.textContent = 'メールアプリが開いたら、送信を押してください。開かない場合は、件名と本文をコピーするか、メールアドレスをコピーしてウェブメールから送ってください。';
    });
    contact.hidden = false;
    var copyEmailBtn = document.querySelector('[data-copy-email]');
    var copyEmailStatus = document.querySelector('[data-copy-email-status]');
    if (copyEmailBtn && contactEmail) {
      copyEmailBtn.hidden = false;
      copyEmailBtn.addEventListener('click', async function () {
        var email = 'info@liveworktoyama.com';
        if (copyEmailStatus) copyEmailStatus.textContent = '';
        try {
          await navigator.clipboard.writeText(email);
          if (copyEmailStatus) copyEmailStatus.textContent = 'メールアドレスをコピーしました。ウェブメールに貼り付けて送信してください。';
        } catch (_) {
          var range = document.createRange();
          range.selectNodeContents(contactEmail);
          var sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(range);
          if (copyEmailStatus) copyEmailStatus.textContent = 'コピーできませんでした。選択したメールアドレスをコピーして、ウェブメールから送ってください。';
        }
      });
    }
    var bizFloat = document.getElementById('bizfloat');
    var contactCard = document.getElementById('contact-biz');
    if (bizFloat && contactCard) {
      // Shown only between the first screen's own button and the contact form, so there are never two at once
      var heroBtn = document.querySelector('[data-cta="biz_hero"]'), near = new Set();
      if ('IntersectionObserver' in window) {
        var bizIO = new IntersectionObserver(function (entries) {
          entries.forEach(function (e) { near[e.isIntersecting ? 'add' : 'delete'](e.target); });
          bizFloat.hidden = near.size > 0;
        }, { threshold: 0.05 });
        bizIO.observe(contactCard);
        if (heroBtn) bizIO.observe(heroBtn);
      }
      bizFloat.addEventListener('click', function () {
        contactCard.focus({ preventScroll: true });
      });
    }
  }
  // Lists with a filter box: life guides and employers. Everything is in the page already; this only hides rows.
  function listFilter(form, rows, groups, done) {
    if (!form) return;
    form.hidden = false;
    function norm(x) { return x.normalize('NFKC').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/\s+/g, ' ').trim(); }
    var all = Array.from(document.querySelectorAll(rows)).map(function (li) { return { li: li, text: norm(li.textContent), cat: li.dataset.cat }; });
    function run() {
      var words = norm(form.elements.name.value).split(' ').filter(Boolean), cat = form.elements.cat ? form.elements.cat.value : '', n = 0;
      all.forEach(function (r) {
        r.li.hidden = !(words.every(function (w) { return r.text.includes(w) || r.text.replace(/ /g, '').includes(w); }) && (!cat || r.cat === cat));
        if (!r.li.hidden) n++;
      });
      document.querySelectorAll(groups).forEach(function (g) {
        var left = g.querySelectorAll('li:not([hidden])').length;
        g.hidden = !left;
        done(g, left, !!(words.length || cat), n);
      });
    }
    form.addEventListener('input', run);
    form.addEventListener('change', run);
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    if (form.elements.name.value || (form.elements.cat && form.elements.cat.value)) run();  // kept by the browser after "back"
  }
  var empTotal = document.querySelector('[data-emp-total]'), empAll = empTotal && empTotal.textContent;
  listFilter(document.querySelector('[data-emp-filter]'), '.empgroup li', '.empgroup', function (g, left, active, n) {
    g.open = active;
    g.querySelector('[data-emp-n]').textContent = left;
    empTotal.textContent = active ? n : empAll;
  });
  listFilter(document.querySelector('[data-guide-filter]'), '.glist li', '.guide-topic', function (g, left, active, n) {
    document.querySelector('[data-guide-none]').hidden = n > 0;
  });
  // Top page: cards below the first screen come in softly, once (2026-12-22). Only cards that are still off screen are touched.
  if (document.body.classList.contains('home-page') && 'IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    var rvIO = new IntersectionObserver(function (es) {
      es.filter(function (e) { return e.isIntersecting; }).forEach(function (e, i) {
        e.target.style.setProperty('--i', Math.min(i, 5));
        e.target.classList.add('on');
        rvIO.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -4% 0px' });
    document.querySelectorAll('.hcat,.jmini,.ncard,.gtile,.hero-map,.season,.two-cards>.card').forEach(function (el) {
      if (el.getBoundingClientRect().top < innerHeight) return;
      el.classList.add('rv');
      el.addEventListener('animationend', function () { el.classList.remove('rv', 'on'); }, { once: true });
      rvIO.observe(el);
    });
  }
  // 2026-12-18: events for shares, language changes, card downloads and job detail links (no personal data)
  var touch = window.matchMedia && matchMedia('(pointer: coarse)').matches;
  document.querySelectorAll('a[data-mobile]').forEach(function (a) { if (touch) a.hidden = false; });
  document.addEventListener('click', function (e) {
    if (!e.target.closest || typeof window.gtag !== 'function') return;
    var a = e.target.closest('a');
    if (!a) return;
    if (a.hasAttribute('data-share-net')) gtag('event', 'share', { method: a.getAttribute('data-share-net'), item_id: location.pathname, transport_type: 'beacon' });
    else if (a.hasAttribute('data-lang') && a.closest('details.lang')) gtag('event', 'lang_switch', { from_path: location.pathname, to_lang: a.getAttribute('data-lang'), transport_type: 'beacon' });
    else if (a.hasAttribute('data-dl')) gtag('event', 'card_download', { card: a.getAttribute('data-dl'), transport_type: 'beacon' });
    else if (/^\/(en|ja)\/jobs\/[A-Za-z0-9_-]+-\d|^\/(en|ja)\/jobs\/hw-/.test(a.getAttribute('href') || '')) gtag('event', 'job_detail_click', { transport_type: 'beacon' });
  }, true);
  var sh = document.querySelector('button[data-share]');
  if (sh && navigator.share) {
    sh.hidden = false;
    sh.addEventListener('click', function () {
      navigator.share({ title: sh.getAttribute('data-title'), url: sh.getAttribute('data-url') }).then(function () {
        if (window.gtag) gtag('event', 'share', { method: 'native', item_id: location.pathname });
      }).catch(function () {});
    });
  }
  var btn = document.querySelector('button[data-copy]');
  if (btn) {
    var field = document.querySelector('[data-copy-field]');
    var input = field && field.querySelector('input');
    var status = document.querySelector('[data-copy-status]');
    var copyLabel = btn.textContent;
    function showManualCopy() {
      if (field) field.hidden = false;
      if (input) {
        input.focus();
        input.select();
      }
      if (status) status.textContent = btn.getAttribute('data-manual');
    }
    btn.hidden = false;
    if (navigator.clipboard && navigator.clipboard.writeText && input) {
      if (field) field.hidden = true;
      btn.addEventListener('click', function () {
        if (status) status.textContent = '';
        navigator.clipboard.writeText(input.value).then(function () {
          if (status) status.textContent = btn.getAttribute('data-done');
          btn.textContent = btn.getAttribute('data-done');
          setTimeout(function () { btn.textContent = copyLabel; }, 2200);
          if (window.gtag) gtag('event', 'share', { method: 'copy', item_id: location.pathname, transport_type: 'beacon' });
        }).catch(showManualCopy);
      });
    } else {
      btn.addEventListener('click', showManualCopy);
    }
  }
  document.querySelectorAll('button[data-kit-copy]').forEach(function (kitBtn) {
    var kitField = document.getElementById(kitBtn.getAttribute('data-kit-copy'));
    var kitStatus = kitBtn.closest('.kit-copy') && kitBtn.closest('.kit-copy').querySelector('[data-kit-status]');
    if (!kitField) return;
    kitBtn.hidden = false;
    kitBtn.addEventListener('click', function () {
      if (kitStatus) kitStatus.textContent = '';
      function kitFallback() {
        kitField.focus();
        kitField.select();
        if (kitStatus) kitStatus.textContent = 'コピーできませんでした。枠内の文を選んでコピーしてください。';
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(kitField.value).then(function () {
          if (kitStatus) kitStatus.textContent = 'コピーしました。';
        }).catch(kitFallback);
      } else {
        kitFallback();
      }
    });
  });
})();

// Printable poster page (/poster/): the print button
(function () {
  var b = document.querySelector('button[data-print]');
  if (b) b.addEventListener('click', function () { window.print(); });
})();

// Home page: people who come from Instagram see the answers to our videos first
(function () {
  var box = document.querySelector('.home-videos'), first = document.querySelector('.first-visit');
  if (!box || !first) return;
  if (/instagram/i.test(document.referrer + location.search + navigator.userAgent)) first.parentNode.insertBefore(box, first);
})();
