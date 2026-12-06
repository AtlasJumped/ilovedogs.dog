/* ilovedogs.dog: answers. A small search engine that runs in the browser over /data/answers.json.
   Every card in that file is built only from sources we opened, and each card links them.
   No AI writes the answers at read time, so the page can never say something we have not sourced. */
(function () {
  'use strict';
  var d = document, form = d.getElementById('ask-form'), box = d.getElementById('ask-q'), out = d.getElementById('ask-out'),
    topics = d.getElementById('ask-topics'), meta = d.getElementById('ask-meta');
  if (!form || !box || !out) return;
  var CARDS = [], IDF = {}, N = 0, lastQ = '', HMR = null;

  var STOP = {}; ('a an the my our your his her its their is are was were be been am do does did has have had i we you he she it they this that these those of to in on at for with and or but if so as by from up out about into over just really very some any what when why how can could should would will may might me us him them not no yes please help dog dogs puppy puppies pup pet got get gets getting keeps keep seems seem think thinks something there here now today yesterday tonight morning night little bit lot lots much many also too still again been being after before while cant cannot wont isnt doesnt dont didnt').split(' ').forEach(function (w) { STOP[w] = 1; });

  /* An ask that starts with "=" matches only as a whole phrase; its words are not used as loose match words. A card with st: 1 keeps its title words out of the strong match words too. */
  /* phrases an owner would say, mapped to the words our cards use */
  var PHRASES = [
    [/\b(throw(?:ing|s)? up|threw up|thrown up|puk(?:e|es|ed|ing)|barf(?:s|ed|ing)?|upchuck\w*|being sick|was sick|got sick)\b/g, ' vomit '],
    [/\b(dry heav\w*|retch\w*|trying to (?:vomit|throw up|puke))\b/g, ' retching bloat '],
    [/\b(the runs|runny (?:poop|poo|stool)|loose (?:poop|poo|stools?)|watery (?:poop|poo|stools?)|liquid (?:poop|poo)|squirts)\b/g, ' diarrhea '],
    [/\b(can ?not|cant|can't|unable to|isn'?t able to|won'?t be able to) (breathe|breath)\b/g, ' breathing trouble '],
    [/\b(hard time|trouble|difficulty|struggling) breathing\b/g, ' breathing trouble '],
    [/\b(can ?not|cant|can't|unable to|won'?t|isn'?t|not) (pee|peeing|urinate|urinating)\b/g, ' cant pee '],
    [/\b(can ?not|cant|can't|unable to|won'?t|isn'?t|not) (poop|pooping|poo|defecate|go to the bathroom)\b/g, ' cant poop '],
    [/\b(passed out|blacked out|knocked out|won'?t wake|not waking|not responsive|unresponsive)\b/g, ' unconscious collapsed '],
    [/\b(rat|mouse|mice|rodent) (poison|bait|killer)\b/g, ' rodent poison '],
    [/\bsugar[ -]?free\b/g, ' sugar free xylitol '],
    [/\bsugarless\b/g, ' sugar free xylitol '],
    [/\b(won'?t|will not|not|isn'?t|stopped|refus\w+ to) (drink|drinking)\b/g, ' not drinking '],
    [/\b(hot car|locked in (?:a |the )?car|left in (?:a |the )?car)\b/g, ' heatstroke '],
    [/\b(over ?heat\w*|too hot)\b/g, ' overheated heatstroke '],
    [/\b(stomach|belly|tummy|abdomen) (?:is |looks |seems |feels )?(swollen|bloated|hard|tight|distended|huge|big)\b/g, ' swollen belly bloat '],
    [/\b(swollen|bloated|hard|tight|distended) (stomach|belly|tummy|abdomen)\b/g, ' swollen belly bloat '],
    [/\b(ate|eaten|eat|eats|eating|swallow\w*|drank|drink|drunk|lick\w*|chew\w*|got into|gotten into|ingest\w*|consum\w*)\b/g, ' ate '],
    [/\b(shak\w+|trembl\w+|twitch\w+|convuls\w+)\b(?! (?:(?:his|her|its|the|their) )?(?:head|ears?|paw|toy|water|off)\b)/g, ' shaking seizure '],
    [/\b(wobbl\w+|stagger\w+|stumbl\w+|off balance|losing balance|lost balance|drunk walking)\b/g, ' staggering '],
    [/\b(hit by (?:a |the )?(?:car|truck|bike))\b/g, ' trauma injured '],
    [/\b(vet|veterinarian|doctor|er|emergency room|animal hospital)\b/g, ' vet ']
  ];
  /* signs that mean "go now", from the AVMA emergency list; shown whether or not a card matches */
  var FLAGS = [
    [/\bbreathing trouble\b|\bchok\w+|\bgasp\w+|\bblue (gums|tongue)\b|\bnot breathing\b/, 'Choking or trouble breathing'],
    [/\bseizure\b|\bstaggering\b/, 'Seizures or staggering'],
    [/\bunconscious\b|\bcollaps\w+|\bfaint\w+/, 'Unconsciousness or collapse'],
    [/\bpoison\w*|\bantifreeze\b|\bxylitol\b|\brodent poison\b|\btoxic\b/, 'A known or suspected poisoning'],
    [/\bbloat\b|\bretching\b/, 'A swollen belly or trying to vomit with nothing coming up (possible bloat)'],
    [/\bheatstroke\b/, 'Heat stress or heatstroke'],
    [/\b(won'?t|wont|doesn'?t|not) stop bleeding\b|\bbleeding (a lot|heavily|badly)\b|\b(lots|lot) of blood\b|\bcoughing (up )?blood\b|\bblood in (urine|pee)\b/, 'Bleeding that is severe or does not stop within 5 minutes, or blood coughed up or in the urine'],
    [/\bcant (pee|poop)\b/, 'Unable to urinate or pass stool'],
    [/\bbroken (leg|bone|paw)\b|\bfractur\w+/, 'A broken bone'],
    [/\beye (injury|injured|hurt|scratch\w*|pok\w*|cut)\b|\b(hurt|injured|scratched|poked|cut) (its |his |her |the )?eye\b/, 'An injury to an eye']
  ];

  function norm(s) {
    s = (' ' + String(s || '').toLowerCase() + ' ').replace(/[‘’]/g, "'");
    for (var i = 0; i < PHRASES.length; i++) s = s.replace(PHRASES[i][0], PHRASES[i][1]);
    return s.replace(/'/g, '').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function stem(w) {
    if (w.length > 4 && /ies$/.test(w)) return w.slice(0, -3) + 'y';
    if (w.length > 5 && /ing$/.test(w)) return w.slice(0, -3);
    if (w.length > 4 && /ed$/.test(w)) return w.slice(0, -2);
    if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) return w.slice(0, -1);
    return w;
  }
  /* everyday words that are never enough on their own to pick a card; a whole phrase or a more specific word must match too */
  var GEN = {}, GENW = 'big hard stomach head back run runs go need who call number people free water hot red lost walk leg put weight day days left outside through feel feels dry nose ear ears tree treat stuck paper bag body hair tie stick neck move mouth stop blue chest heart wake white yellow sick dark drink energy mixed other safe which bad eat food foods human table avoid animal control phone come comes nothing try trying heavy heavily stress soft loose cry crying hurt injury fall falling straight balance hold holding drag dragging passed responding stopped serious vet object foreign skin boiling chemical cord fell normal warm anti engine fluid station dead holiday christmas plant snack rope ice cream milk powder baking grounds ground home house car new old young small large long short good best better time week month year first last high low open close side top bottom front light fast slow play toy bed floor door yard park';
  function toks(s) {
    var a = norm(s).split(' '), o = [];
    for (var i = 0; i < a.length; i++) { var w = a[i]; if (!w || STOP[w] || w === 'ate' || w.length < 2) continue; o.push(stem(w)); }
    return o;
  }
  GENW.split(' ').forEach(function (w) { GEN[w] = 1; GEN[stem(w)] = 1; });
  function index() {
    var df = {};
    CARDS.forEach(function (c) {
      c._hi = {}; c._lo = {}; c._ph = [];
      c._pt = []; var tt = toks(c.title); if (!c.st) tt.forEach(function (t) { c._hi[t] = 1; });
      (c.asks || []).forEach(function (a) { var po = a.charAt(0) === '='; if (po) a = a.slice(1); var n = norm(a).replace(/^(ate )+|( ate)+$/g, '').trim(); if (n && n !== 'ate') { c._ph.push(' ' + n + ' '); c._pt.push(toks(a)); } if (!po) toks(a).forEach(function (t) { c._hi[t] = 1; }); });
      [].concat(c.st ? [c.title] : [], c.know || [], c['do'] || [], c.dont || [], c.flags || []).forEach(function (x) { toks(x).forEach(function (t) { if (!c._hi[t]) c._lo[t] = 1; }); });
      var seen = {}; Object.keys(c._hi).concat(Object.keys(c._lo)).forEach(function (t) { if (!seen[t]) { seen[t] = 1; df[t] = (df[t] || 0) + 1; } });
    });
    N = CARDS.length;
    Object.keys(df).forEach(function (t) { IDF[t] = Math.log(1 + N / df[t]); });
  }
  function search(q) {
    var qt = toks(q), nq = ' ' + norm(q) + ' ', uniq = {}, list = [];
    qt.forEach(function (t) { uniq[t] = 1; });
    var keys = Object.keys(uniq); if (!keys.length) return [];
    var unknown = Math.log(1 + N);
    var total = 0; keys.forEach(function (t) { total += (IDF[t] || unknown); });
    var ateQ = nq.indexOf(' ate ') > -1;
    CARDS.forEach(function (c) {
      /* a question about something eaten or licked is never answered with a routine care card */
      if (ateQ && c.g === 'Staying healthy') return;
      var s = 0, hi = 0, ph = 0, got = {};
      /* the words of a whole phrase that matched count as matched words for this card */
      for (var i = 0; i < c._ph.length; i++) if (nq.indexOf(c._ph[i]) > -1) { ph = Math.max(ph, c._ph[i].length); c._pt[i].forEach(function (t) { got[t] = 1; }); }
      var strong = false;
      keys.forEach(function (t) { var w = IDF[t] || unknown; if (c._hi[t] || got[t]) { s += w; hi += w; if (c._hi[t] && !GEN[t]) strong = true; } else if (c._lo[t]) s += w * 0.3; });
      if (!ph && !strong) return;
      var cover = total ? s / total : 0;
      var score = cover + (ph ? 0.35 + Math.min(ph, 30) / 100 : 0) + hi / 40;
      if (hi > 0 || ph) list.push({ c: c, score: score, cover: cover, ph: ph });
    });
    list.sort(function (a, b) { return b.score - a.score; });
    return list;
  }
  function flags(q) {
    var n = norm(q), o = [];
    FLAGS.forEach(function (f) { if (f[0].test(n)) o.push(f[1]); });
    return o;
  }

  function el(tag, cls, txt) { var e = d.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function ul(items) { var u = el('ul'); items.forEach(function (x) { u.appendChild(el('li', '', x)); }); return u; }
  var URG = { now: ['Go to a vet now', 'no'], vet: ['Call your vet', 'maybe'], call: ['Call your vet or poison control now', 'no'], watch: ['Know the emergency signs', 'maybe'], info: ['Information', 'lead'] };

  function render(c) {
    var w = el('article', 'ans'); w.id = 'a-' + c.id;
    var u = URG[c.urg] || URG.info;
    w.appendChild(el('p', 'st ' + u[1], u[0]));
    w.appendChild(el('h3', '', c.title));
    if (c.flags && c.flags.length) { var f = el('div', 'sd-now'); f.appendChild(el('b', '', 'Go to a vet now if you see:')); f.appendChild(ul(c.flags)); w.appendChild(f); }
    if (c['do'] && c['do'].length) { w.appendChild(el('h4', '', 'What to do')); w.appendChild(ul(c['do'])); }
    if (c.urg !== 'now' && d.getElementById('call')) { var cp = el('p', 'note', 'Not sure whether your dog needs to be seen? '), ca = el('a', '', 'See who you can call.'); ca.href = '#call'; cp.appendChild(ca); w.appendChild(cp); }
    if (c.dont && c.dont.length) { w.appendChild(el('h4', '', 'What not to do')); w.appendChild(ul(c.dont)); }
    if (c.know && c.know.length) { w.appendChild(el('h4', '', 'What the sources say')); w.appendChild(ul(c.know)); }
    if (HMR && HMR.urg) {
      var hv = (HMR.g && HMR.g[c.g] ? HMR.g[c.g] : []).concat(HMR.urg[c.urg] || HMR.urg.info || []);
      if (HMR.last) hv = hv.concat([HMR.last]);
      var hb = el('div', 'ans-hmr'); hb.appendChild(el('h4', '', HMR.title || 'The HMR view')); hb.appendChild(el('p', 'note', HMR.note || '')); hb.appendChild(ul(hv));
      if (HMR.link) { var hp = el('p', 'note'), ha = el('a', '', HMR.link.t); ha.href = HMR.link.u; ha.rel = 'noopener'; hp.appendChild(ha); hb.appendChild(hp); }
      w.appendChild(hb);
    }
    w.appendChild(el('h4', '', 'Where to check us'));
    var s = el('ul', 'ans-src'); (c.src || []).forEach(function (x) { var li = el('li'), a = el('a', '', x.t); a.href = x.u; a.rel = 'noopener'; li.appendChild(a); s.appendChild(li); }); w.appendChild(s);
    w.appendChild(el('p', 'note', 'This is general information taken from the sources linked above. It is not a diagnosis, and it has not yet been reviewed by a veterinarian. Your vet knows your dog; we do not.'));
    return w;
  }
  function show(q) {
    lastQ = q; out.textContent = ''; out.hidden = false;
    var fl = flags(q), res = search(q);
    if (fl.length) {
      var b = el('div', 'sd-now'); b.appendChild(el('b', '', 'This may be an emergency. Go to a vet or emergency animal hospital now.'));
      b.appendChild(ul(fl));
      var p = el('p', 'note'); p.appendChild(d.createTextNode('These are on the American Veterinary Medical Association’s ')); var a = el('a', '', 'list of emergencies that need immediate veterinary care'); a.href = 'https://www.avma.org/public/EmergencyCare/Pages/animal-emergencies.aspx'; p.appendChild(a); p.appendChild(d.createTextNode('.')); b.appendChild(p);
      out.appendChild(b);
    }
    var best = res[0], ok = best && (best.ph || best.cover >= 0.5);
    if (ok) {
      out.appendChild(render(best.c));
      var rel = res.slice(1, 5).filter(function (r) { return r.ph || r.cover >= 0.34; });
      if (rel.length) { out.appendChild(el('h4', '', 'Related answers')); var row = el('div', 'sd-chips'); rel.forEach(function (r) { row.appendChild(chip(r.c)); }); out.appendChild(row); }
    } else {
      var m = el('div', 'ans');
      m.appendChild(el('h3', '', 'We do not have a sourced answer for that yet'));
      m.appendChild(el('p', '', 'We only answer from sources we have opened and linked, so we will not guess. If your dog seems unwell, call your vet. Any concern about your dog’s health is worth a call.'));
      if (res.length) { m.appendChild(el('p', '', 'These may be close:')); var r2 = el('div', 'sd-chips'); res.slice(0, 4).forEach(function (r) { r2.appendChild(chip(r.c)); }); m.appendChild(r2); }
      var row2 = el('p', 'btn-row'), sb = el('button', 'btn ghost', 'Send us this question'); sb.type = 'button';
      sb.addEventListener('click', function () {
        sb.disabled = true; sb.textContent = 'Sending';
        var go = window.ILD && window.ILD.send ? window.ILD.send('ilovedogs.dog: a question we could not answer', { question: lastQ }) : Promise.resolve(false);
        go.then(function (okay) { sb.textContent = okay ? 'Sent. We will look for a sourced answer.' : 'Could not send. Please try again later.'; if (!okay) sb.disabled = false; });
      });
      row2.appendChild(sb); m.appendChild(row2);
      m.appendChild(el('p', 'note', 'Pressing the button sends only the words you typed to our small team. Nothing is sent unless you press it.'));
      out.appendChild(m);
    }
    try { out.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { }
  }
  function chip(c) {
    var b = el('button', 'sd-chip', c.title); b.type = 'button';
    b.addEventListener('click', function () { lastQ = c.title; out.textContent = ''; out.hidden = false; out.appendChild(render(c)); try { history.replaceState(null, '', '#a-' + c.id); out.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) { } });
    return b;
  }
  function browse() {
    if (!topics) return; topics.textContent = '';
    var groups = {}, order = [];
    CARDS.forEach(function (c) { var g = c.g || 'Other'; if (!groups[g]) { groups[g] = []; order.push(g); } groups[g].push(c); });
    order.forEach(function (g) { topics.appendChild(el('h3', '', g)); var row = el('div', 'sd-chips'); groups[g].forEach(function (c) { row.appendChild(chip(c)); }); topics.appendChild(row); });
  }
  form.addEventListener('submit', function (e) { e.preventDefault(); var q = box.value.trim(); if (q) show(q); });

  fetch('/data/answers.json?v=8').then(function (r) { return r.json(); }).then(function (j) {
    CARDS = j.cards || []; HMR = j.hmr || null; index(); browse();
    if (meta) { var src = {}; CARDS.forEach(function (c) { (c.src || []).forEach(function (s) { src[s.u] = 1; }); }); meta.textContent = CARDS.length + ' answers so far, from ' + Object.keys(src).length + ' sources. Last updated ' + (j.updated || '') + '. More are being gathered now.'; }
    function fromHash() { var h = (location.hash || '').replace(/^#a-/, ''); if (!h || h === location.hash) return; for (var i = 0; i < CARDS.length; i++) if (CARDS[i].id === h) { out.textContent = ''; out.hidden = false; out.appendChild(render(CARDS[i])); break; } }
    fromHash(); window.addEventListener('hashchange', fromHash);
    window.ILD_ANSWERS = { search: search, flags: flags, norm: norm, toks: toks, cards: CARDS };
  }, function () { if (meta) meta.textContent = 'The answers could not be loaded. Please reload the page.'; });
})();
