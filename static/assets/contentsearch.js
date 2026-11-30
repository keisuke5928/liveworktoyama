/* Search the guide and news index on this page. */
(function () {
  var form = document.getElementById('content-search');
  var list = document.getElementById('content-results');
  var status = document.getElementById('content-status');
  var input = form.querySelector('input[type=search]');
  var typeChoices = form.elements['content-type'];
  var language = form.dataset.language;
  var query = '';
  typeChoices.value = new URL(location.href).searchParams.get('type') || '';

  function normalize(value) {
    var text = value.normalize('NFKC').toLowerCase();
    if (language === 'vi') text = text.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
    return text.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }

  function indexText(value) {
    var text = normalize(value);
    return language === 'ja' || language === 'easy' ? text.replace(/ /g, '') : text;
  }

  var entries = Array.from(list.children).map(function (card) {
    return {
      card: card,
      type: card.dataset.contentType,
      title: indexText(card.querySelector('h2').textContent),
      summary: indexText(card.querySelector('p').textContent),
      headings: indexText(card.dataset.headings),
      aliases: indexText(card.dataset.aliases),
    };
  });

  function search() {
    var type = typeChoices.value;
    var url = new URL(location.href);
    // Keep the public filter shareable. Search terms stay in the form.
    if (url.searchParams.get('type') !== (type || null)) {
      if (type) url.searchParams.set('type', type);
      else url.searchParams.delete('type');
      history.replaceState(history.state, '', url);
      form.dispatchEvent(new Event('content-search-type-change'));
    }
    var terms = query ? query.split(' ') : [];
    var ranked = entries.map(function (entry) {
      if (type && entry.type !== type) return { card: entry.card, score: -1 };
      var score = 0;
      for (var term of terms) {
        if (entry.title.includes(term)) score += 4;
        else if (entry.aliases.includes(term)) score += 3;
        else if (entry.summary.includes(term) || entry.headings.includes(term)) score++;
        else return { card: entry.card, score: -1 };
      }
      return { card: entry.card, score: score };
    });
    ranked.sort(function (a, b) { return b.score - a.score; });
    list.append.apply(list, ranked.map(function (entry) {
      entry.card.hidden = entry.score < 0;
      return entry.card;
    }));
    var count = ranked.filter(function (entry) { return entry.score >= 0; }).length;
    status.textContent = count ? status.dataset.count.replace('{n}', count) : status.dataset.empty;
  }

  function submitQuery() {
    query = normalize(input.value);
    search();
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    submitQuery();
  });
  input.addEventListener('input', function () {
    if (query && !input.value) submitQuery();
  });
  form.addEventListener('change', function (event) {
    if (event.target.name === 'content-type') search();
  });
  form.addEventListener('click', function (event) {
    var example = event.target.closest('button[data-search-example]');
    if (!example) return;
    if (typeChoices.value && typeChoices.value !== example.dataset.searchType) typeChoices.value = example.dataset.searchType;
    input.value = example.dataset.searchExample;
    submitQuery();
  });
  form.addEventListener('reset', function () { setTimeout(submitQuery, 0); });
  form.hidden = false;
  search();
})();
