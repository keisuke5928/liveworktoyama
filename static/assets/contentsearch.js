/* Search the guides, tools and news on this page. Nothing the reader types leaves the page. */
(function () {
  var form = document.getElementById('content-search');
  var list = document.getElementById('content-results');
  var status = document.getElementById('content-status');
  var input = form.querySelector('input[type=search]');
  var typeChoices = form.elements['content-type'];
  var language = form.dataset.language;
  var japanese = language === 'ja' || language === 'easy';
  var query = '';
  typeChoices.value = new URL(location.href).searchParams.get('type') || '';

  // Words that say nothing about the topic, so a question typed as a sentence still finds its page.
  var STOP = {
    en: 'a an the i my me we our you your he she it is am are was be been do does did can could will would should may must have has had how what when where who which why to of in on at for from with by and or if not no need want get about there this that please japan toyama',
    vi: 'tôi mình em anh chị bạn của là và hay hoặc thì có không được bị ở về đâu gì như thế nào sao khi nếu cho với để muốn cần phải rồi này đó một các những tại nhật toyama',
    id: 'saya aku kami anda apa bagaimana di ke dari untuk dengan dan atau yang ini itu adalah ada bisa bolehkah apakah mau ingin perlu harus jika kalau kapan mana cara tidak belum sudah jepang toyama',
  };
  var stop = new Set((STOP[language] || '').split(' '));

  function plain(value) {
    return value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
  }
  function bare(value) { return value.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').normalize('NFC'); }

  // Japanese has no spaces between words, so it is compared two letters at a time.
  function grams(value) {
    var out = [];
    value.split(' ').forEach(function (word) {
      if (word.length < 3) { if (word) out.push(word); return; }
      if (/^[\p{Script=Latin}\p{N}]+$/u.test(word)) { out.push(word); return; }
      for (var i = 0; i < word.length - 1; i++) out.push(word.slice(i, i + 2));
    });
    return Array.from(new Set(out));
  }

  function terms(value) {
    if (japanese) return grams(value);
    var words = Array.from(new Set(value.split(' '))).filter(Boolean);
    var useful = words.filter(function (word) { return !stop.has(word); });
    return useful.length ? useful : words;
  }

  // The same words in any order, without the empty ones: "I lost my card" and "lost card" are one phrase.
  function key(value) { return japanese ? value.replace(/ /g, '') : terms(value).map(bare).sort().join(' '); }

  function field(value) {
    var text = plain(value);
    var words = Array.from(new Set(text.split(' ')));
    return japanese ? { text: text.replace(/ /g, '') } : { text: ' ' + bare(text) + ' ', words: new Set(words), bare: Array.from(new Set(words.map(bare))) };
  }

  // 1 = the word is there, less = a close form of it, 0 = not there.
  function match(term, where) {
    if (japanese) return where.text.includes(term) ? 1 : 0;
    if (where.words.has(term)) return 1;
    var plainTerm = bare(term);
    if (where.bare.includes(plainTerm)) return plainTerm === term ? 1 : 0.3;
    if (language === 'vi' || term.length < 4) return 0;
    return where.bare.some(function (word) {
      if (word.length < 4) return false;
      return (word.startsWith(term) && word.length - term.length < 4) || (term.startsWith(word) && term.length - word.length < 4) ||
        (language === 'id' && (word.includes(term) || term.includes(word)));
    }) ? 0.6 : 0;
  }

  var WEIGHT = { title: 4, aliases: 3, summary: 1.2, headings: 1 };
  var entries = Array.from(list.children).map(function (card) {
    return {
      card: card,
      type: card.dataset.contentType,
      phrases: card.dataset.aliases.split('|').filter(Boolean).map(function (x) { return key(plain(x)); }),
      fields: {
        title: field(card.querySelector('h2').textContent),
        aliases: field(card.dataset.aliases),
        summary: field(card.querySelector('p').textContent),
        headings: field(card.dataset.headings),
      },
    };
  });

  function rank() {
    var list = terms(query);
    if (!list.length) return entries.map(function (entry) { return { entry: entry, score: 0 }; });
    var found = list.map(function (term) {
      return entries.map(function (entry) {
        var best = 0, quality = 0, sum = 0;
        for (var name in WEIGHT) {
          var m = match(term, entry.fields[name]);
          best = Math.max(best, m * WEIGHT[name]);
          sum += m * WEIGHT[name];
          quality = Math.max(quality, m);
        }
        return { best: best + sum * 0.2, quality: quality };
      });
    });
    // Rare words say more about the topic than common ones.
    var worth = found.map(function (row, i) {
      var n = row.filter(function (x) { return x.quality; }).length;
      var value = n ? Math.log(1 + entries.length / n) : 2.5;
      return japanese && /^\p{Script=Hiragana}+$/u.test(list[i]) && language === 'ja' ? value * 0.35 : value;
    });
    var total = worth.reduce(function (a, b) { return a + b; }, 0);
    var whole = japanese ? query.replace(/ /g, '') : ' ' + bare(query) + ' ';
    var same = key(query);
    var scored = entries.map(function (entry, e) {
      var score = 0, cover = 0;
      found.forEach(function (row, i) {
        score += row[e].best * worth[i];
        cover += row[e].quality * worth[i];
      });
      if (entry.phrases.includes(same)) score += 6 * total;
      else if (entry.fields.title.text.includes(whole)) score += 3 * total;
      else if (entry.fields.aliases.text.includes(whole)) score += 2 * total;
      if (entry.type === 'news') score *= 0.9;
      return { entry: entry, score: score, cover: cover / total };
    });
    var most = Math.max.apply(null, scored.map(function (x) { return x.cover; }));
    var top = Math.max.apply(null, scored.map(function (x) { return x.score; }));
    var least = Math.max(0.34, most * 0.7);
    scored.forEach(function (x) { if (x.cover < least || x.score < top * 0.12) x.score = -1; });
    return scored;
  }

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
    var ranked = rank();
    ranked.forEach(function (x) { if (type && x.entry.type !== type) x.score = -1; });
    ranked.sort(function (a, b) { return b.score - a.score; });
    list.append.apply(list, ranked.map(function (x) {
      x.entry.card.hidden = x.score < 0;
      return x.entry.card;
    }));
    var count = ranked.filter(function (x) { return x.score >= 0; }).length;
    status.textContent = count ? status.dataset.count.replace('{n}', count) : status.dataset.empty;
  }

  function submitQuery() {
    query = plain(input.value);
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
