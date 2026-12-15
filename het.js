/* Tukan → B2B B2B
   Spouští se záložkou „Tukan → B2B“ na stránce b2b.het.cz, kde je uživatel sám přihlášený.
   Seznam zboží přinese Tukan v adrese stránky (#tukan=…). Skript založí NOVOU rozpracovanou objednávku
   pojmenovanou datem a vloží do ní zboží. Objednávku NIKDY neodesílá – to udělá člověk v HET.
   Do jiné rozpracované objednávky (např. „TEST“) nikdy nic nevkládá. */
(function () {
  'use strict';
  /* stejná záložka slouží i pro Motip B2B (app4sales) */
  if (location.hostname === 'shop.app4sales.net') { var ms = document.createElement('script'); ms.src = 'https://barvyruzicka.github.io/Inventura/motip.js?v=' + Date.now(); document.body.appendChild(ms); return; }
  if (location.hostname !== 'b2b.het.cz') { alert('Záložku „Tukan → B2B“ použijte na stránce b2b.het.cz (otevře ji tlačítko v Tukanu).'); return; }
  var ID = 'tukan-het-panel';
  var old = document.getElementById(ID); if (old) old.remove();

  /* ---------- panel ---------- */
  var box = document.createElement('div');
  box.id = ID;
  box.style.cssText = 'position:fixed;top:12px;right:12px;z-index:2147483647;width:min(560px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;background:#fff;color:#222;border:3px solid #1b6e3a;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.35);font:15px/1.4 Arial,sans-serif;padding:14px 16px';
  document.body.appendChild(box);
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var kc = function (n) { return (Math.round(n * 100) / 100).toLocaleString('cs-CZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' Kč'; };
  var head = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b style="font-size:17px;color:#1b6e3a">Tukan → B2B</b><button type="button" data-x="1" style="border:0;background:none;font-size:22px;cursor:pointer">×</button></div>';
  var show = function (html) { box.innerHTML = head + html; };
  box.addEventListener('click', function (e) { if (e.target.closest('[data-x]')) box.remove(); });

  /* ---------- seznam z Tukanu ---------- */
  var data = null, m = location.hash.match(/tukan=([^&]+)/);
  try {
    if (m) { data = JSON.parse(decodeURIComponent(m[1])); localStorage.setItem('tukanHetData', JSON.stringify(data)); history.replaceState(null, '', location.pathname + location.search); }
    else data = JSON.parse(localStorage.getItem('tukanHetData') || 'null');
  } catch (e) { data = null; }
  if (!data || !data.items || !data.items.length || Date.now() - (data.t || 0) > 6 * 3600e3) {
    show('<p>Nemám seznam z Tukanu (nebo je starší než 6 hodin).</p><p>V Tukanu otevřete <b>Objednávky → HET</b> a klepněte na <b>Připravit objednávku v HET B2B</b>. Až se otevře HET, klepněte znovu na záložku <b>Tukan → B2B</b>.</p>');
    return;
  }
  if (/\/prihlaseni/.test(location.pathname) || document.getElementById('LoginForm')) {
    show('<p><b>Nejdřív se přihlaste do HET B2B.</b></p><p>Seznam z Tukanu jsem si zapamatoval (' + data.items.length + ' pol.). Po přihlášení klepněte znovu na záložku <b>Tukan → B2B</b>.</p>');
    return;
  }

  var token = function (doc) { var t = (doc || document).querySelector('input[name="__RequestVerificationToken"]'); return t ? t.value : ''; };
  var getDoc = function (url) { return fetch(url, { credentials: 'same-origin' }).then(function (r) { if (/\/prihlaseni/.test(r.url)) throw new Error('login'); return r.text(); }).then(function (t) { return new DOMParser().parseFromString(t, 'text/html'); }); };
  var NAME = String(data.name || '').trim();
  if (!NAME) { show('<p>Chybí číslo objednávky.</p>'); return; }

  /* ---------- párování ---------- */
  var nrm = function (s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/(\d),(\d)/g, '$1.$2').replace(/(\d)\s*\+\s*(\d)/g, '$1+$2')
      .replace(/(\d)(kg|l|ml|g|ks)\b/g, '$1 $2').replace(/[^a-z0-9.+]+/g, ' ').trim();
  };
  var STOP = { het: 1, kg: 1, l: 1, ks: 1, navic: 1, baze: 1, '-': 1, a: 0 };
  var toks = function (s) { return nrm(s).split(' ').filter(function (t) { return t && !STOP[t]; }); };
  var PAR = {}; try { PAR = JSON.parse(localStorage.getItem('tukanHetPar') || '{}'); } catch (e) {}
  var klic = function (it) { return it.cis ? 'c:' + it.cis : 'n:' + nrm(it.nm); };

  var kat = [], byCode = {}, byEan = {};
  var kandidati = function (it, n) {
    var T = toks(it.nm); if (!T.length) return [];
    var num = T.filter(function (t) { return /\d/.test(t); });
    return kat.map(function (p) {
      var P = {}; toks(p.Name).forEach(function (t) { P[t] = 1; });
      var s = 0, w = 0;
      T.forEach(function (t) { var v = /\d/.test(t) ? 2 : 1; w += v; if (P[t]) s += v; });
      if (num.length && !num.every(function (t) { return P[t]; })) s *= 0.6;
      return [s / w, p];
    }).filter(function (x) { return x[0] > 0.3; }).sort(function (a, b) { return b[0] - a[0]; }).slice(0, n || 8);
  };

  var plan = [], need = [];
  var priprav = function () {
    plan = []; need = [];
    data.items.forEach(function (it) {
      if (it.skip) return;
      var p = (it.pick && byCode[it.pick]) || byCode[PAR[klic(it)]] || (it.ean && byEan[it.ean]) || (it.cis && byCode[it.cis]);
      if (p) plan.push({ it: it, p: p }); else need.push(it);
    });
  };

  var vyber = function () {
    var html = '<p style="margin:0 0 8px">Tyto položky jsem v katalogu HET nenašel jistě. Vyberte správné zboží (příště si ho tady budu pamatovat), nebo položku vynechte:</p>';
    need.forEach(function (it, i) {
      var c = kandidati(it, 10);
      html += '<div style="border-top:1px solid #ddd;padding:8px 0"><b>' + esc(it.nm) + '</b> <span style="color:#666">' + esc(it.q) + ' ' + (it.u === 'bal' ? 'bal.' : 'ks') + (it.note ? ' · ' + esc(it.note) : '') + '</span>' +
        '<div style="margin-top:4px"><input data-hl="' + i + '" placeholder="hledat v katalogu HET…" style="width:100%;box-sizing:border-box;padding:5px;margin-bottom:4px;border:1px solid #aaa;border-radius:4px">' +
        '<select data-sel="' + i + '" style="width:100%;padding:5px;border:1px solid #aaa;border-radius:4px"><option value="">– vyberte –</option>' +
        c.map(function (x) { return '<option value="' + esc(x[1].Code) + '">' + esc(x[1].Name) + '</option>'; }).join('') +
        '<option value="-">✗ Vynechat (doplním v HET ručně)</option></select></div></div>';
    });
    html += '<button type="button" data-go="1" style="margin-top:8px;background:#1b6e3a;color:#fff;border:0;border-radius:6px;padding:9px 16px;font-size:15px;cursor:pointer">Pokračovat</button>';
    show(html);
    box.querySelectorAll('[data-hl]').forEach(function (inp) {
      inp.addEventListener('input', function () {
        var i = +inp.dataset.hl, q = toks(inp.value), sel = box.querySelector('[data-sel="' + i + '"]');
        if (!q.length) return;
        var hit = kat.filter(function (p) { var P = nrm(p.Name + ' ' + p.Code); return q.every(function (t) { return P.indexOf(t) >= 0; }); }).slice(0, 30);
        sel.innerHTML = '<option value="">– vyberte (' + hit.length + ') –</option>' + hit.map(function (p) { return '<option value="' + esc(p.Code) + '">' + esc(p.Name) + '</option>'; }).join('') + '<option value="-">✗ Vynechat (doplním v HET ručně)</option>';
      });
    });
    box.querySelector('[data-go]').addEventListener('click', function () {
      var ok = true;
      need.forEach(function (it, i) {
        var v = box.querySelector('[data-sel="' + i + '"]').value;
        if (!v) { ok = false; return; }
        if (v === '-') it.skip = true; else { it.pick = v; PAR[klic(it)] = v; }
      });
      if (!ok) { alert('U každé položky vyberte zboží, nebo „Vynechat“.'); return; }
      try { localStorage.setItem('tukanHetPar', JSON.stringify(PAR)); localStorage.setItem('tukanHetData', JSON.stringify(data)); } catch (e) {}
      priprav(); if (need.length) vyber(); else vlozit();
    });
  };

  /* ---------- objednávka: najít nebo založit „NAME“, a mít ji vybranou ---------- */
  var kosiky = function () {
    return getDoc('/katalog/vsechno-zbozi/').then(function (d) {
      var sel = d.querySelector('select[name="FormSelectedCart"]');
      var opts = sel ? [].slice.call(sel.options).filter(function (o) { return o.value; }).map(function (o) { return { id: o.value, name: o.textContent.trim(), sel: o.selected }; }) : [];
      return { doc: d, opts: opts, form: sel ? sel.form : null };
    });
  };
  var vybrat = function (k, id) {
    var f = k.form, fd = new URLSearchParams();
    [].slice.call(f.elements).forEach(function (e) { if (e.name && e.name !== 'FormSelectedCart') fd.append(e.name, e.value); });
    fd.append('FormSelectedCart', id);
    return fetch('/katalog/vsechno-zbozi/', { method: 'POST', body: fd, credentials: 'same-origin' });
  };
  var zalozit = function (k) {
    var a = [].slice.call(k.doc.querySelectorAll('a')).filter(function (x) { return /zalo[zž]it novou/i.test(x.textContent); })[0];
    if (!a) throw new Error('nenašel jsem tlačítko „Založit novou objednávku“');
    var url = a.getAttribute('href');
    return getDoc(url).then(function (md) {
      var f = md.querySelector('form'); if (!f) throw new Error('nenašel jsem formulář nové objednávky');
      var fd = new FormData();
      [].slice.call(f.elements).forEach(function (e) {
        if (!e.name || e.type === 'button') return;
        if (e.type === 'file') { fd.append(e.name, new Blob([]), ''); return; }
        if (e.type === 'submit') { if (/NewCart/i.test(e.value)) fd.append(e.name, e.value); return; }
        var v = e.value;
        if (e.name === 'Name') v = NAME;
        else if (e.tagName === 'SELECT' && !v) { var o = [].slice.call(e.options).filter(function (o) { return o.value; }); if (o.length === 1) v = o[0].value; }
        fd.append(e.name, v);
      });
      if (!fd.get('Name')) fd.append('Name', NAME);
      /* prázdný action = formulář z okna se odesílá na stránku katalogu (ne na adresu okna) – změna HET 12/2026 */
      var act = f.getAttribute('action'); if (!act) act = '/katalog/vsechno-zbozi/';
      return fetch(act, { method: 'POST', body: fd, credentials: 'same-origin' });
    });
  };
  var obj = function () {
    return kosiky().then(function (k) {
      var my = k.opts.filter(function (o) { return o.name === NAME; })[0];
      if (my) return my.sel ? my : vybrat(k, my.id).then(function () { return kosiky(); }).then(function (k2) { return k2.opts.filter(function (o) { return o.name === NAME; })[0]; });
      return zalozit(k).then(function () { return kosiky(); }).then(function (k2) {
        var o = k2.opts.filter(function (o) { return o.name === NAME; })[0];
        if (!o) throw new Error('objednávku „' + NAME + '“ se nepodařilo založit');
        return o.sel ? o : vybrat(k2, o.id).then(function () { return kosiky(); }).then(function (k3) { return k3.opts.filter(function (o) { return o.name === NAME; })[0]; });
      });
    }).then(function (o) {
      if (!o || !o.sel) throw new Error('objednávku „' + NAME + '“ se nepodařilo vybrat – nic jsem nevložil');
      return o;
    });
  };

  /* ---------- vložení zboží ---------- */
  var vlozit = function () {
    show('<p>Zakládám objednávku <b>' + esc(NAME) + '</b> a vkládám ' + plan.length + ' pol.… Nic neklikejte.</p>');
    var vysl = [];
    obj().then(function () {
      var tk = token(document);
      return plan.reduce(function (pr, x) {
        return pr.then(function () {
          var it = x.it, p = x.p, bal = it.u === 'bal', kpc = +p.PackageAmount || 0, warn = '';
          var ks = bal ? it.q * (kpc || 6) : it.q;
          if (bal && !kpc) warn = 'velikost balení HET neuvádí – počítáno 6 ks/bal., zkontrolujte';
          if (it.note) warn = (warn ? warn + ' · ' : '') + 'poznámka: ' + it.note;
          var fd = new URLSearchParams({ code: p.Code, amount: String(ks), colorCode: '', inferiorCode: '0', __RequestVerificationToken: tk });
          return fetch('/umbraco/Surface/B2BCommerceAjax/SetBasketAmount', { method: 'POST', body: fd, credentials: 'same-origin', headers: { 'X-Requested-With': 'XMLHttpRequest' } })
            .then(function (r) { return r.text(); })
            .then(function (t) {
              var bad = /CartError/.test(t) ? 'objednávka není vybraná' : /^"?CustomModal/.test(t) ? 'HET chce doplnit údaj (např. odstín) – vložte v HET ručně' : '';
              vysl.push({ it: it, p: p, ks: ks, ok: !bad, warn: bad || warn });
            });
        });
      }, Promise.resolve());
    }).then(function () {
      data.items.filter(function (it) { return it.skip; }).forEach(function (it) { vysl.push({ it: it, ok: false, warn: 'vynecháno – doplňte v HET ručně' }); });
      try { localStorage.removeItem('tukanHetData'); } catch (e) {}
      var sum = vysl.reduce(function (a, x) { return a + (x.ok ? x.ks * (x.p.Price || 0) : 0); }, 0), bad = vysl.filter(function (x) { return !x.ok; }).length;
      show('<p style="background:#fff6d6;border:1px solid #e0c060;border-radius:6px;padding:8px"><b>Objednávka „' + esc(NAME) + '“ je připravená, ale NENÍ odeslaná.</b><br>Otevřete košík, zkontrolujte ho, v kroku <b>Dodací údaje</b> zvolte <b>Dodávka HET</b> a objednávku odešlete. Potom v Tukanu dejte <b>Vše objednáno</b>.</p>' +
        '<table style="width:100%;border-collapse:collapse;font-size:14px">' + vysl.map(function (x) {
          return '<tr style="border-top:1px solid #ddd"><td style="padding:4px 4px 4px 0">' + esc(x.p ? x.p.Name : x.it.nm) + (x.warn ? '<br><b style="color:' + (x.ok ? '#8a5a00' : '#b00') + '">' + esc(x.warn) + '</b>' : '') + '</td>' +
            '<td style="text-align:right;white-space:nowrap;padding:4px 0">' + (x.ok ? x.ks + ' ks' + (x.it.u === 'bal' ? '<br><span style="color:#666">(' + x.it.q + ' bal.)</span>' : '') : '–') + '</td></tr>';
        }).join('') + '</table>' +
        '<p style="margin:8px 0">Základní cena podle katalogu: <b>' + kc(sum) + '</b> bez DPH (skutečnou cenu se slevou spočítá HET v košíku).' + (bad ? '<br><b style="color:#b00">' + bad + ' pol. se nevložilo – doplňte je ručně.</b>' : '') + '</p>' +
        '<a href="/kosik/prehled/" style="display:inline-block;background:#1b6e3a;color:#fff;border-radius:6px;padding:9px 16px;text-decoration:none">Otevřít košík ›</a>');
    }).catch(function (e) {
      var msg = String(e && e.message || e);
      show(msg === 'login' ? '<p><b>HET vás odhlásil.</b> Přihlaste se a klepněte znovu na záložku <b>Tukan → B2B</b>.</p>' : '<p style="color:#b00"><b>Nepodařilo se:</b> ' + esc(msg) + '</p><p>Zkuste znovu klepnout na záložku. Když to nepůjde, napište Claudovi.</p>');
    });
  };

  /* ---------- start ---------- */
  show('<p>Načítám katalog HET…</p>');
  fetch('/umbraco/Surface/B2BCommerceAjax/GetCatalogProducts', { method: 'POST', credentials: 'same-origin', headers: { 'X-Requested-With': 'XMLHttpRequest' }, body: new URLSearchParams({ sort: '', page: '1', pageSize: '5000', group: '', filter: '', f: '' }) })
    .then(function (r) { if (/\/prihlaseni/.test(r.url)) throw new Error('login'); return r.json(); })
    .then(function (j) {
      kat = (j.Data || []).map(function (x) { var p = x.Product; p.Price = x.Price; return p; });
      if (!kat.length) throw new Error('katalog HET je prázdný');
      kat.forEach(function (p) { byCode[p.Code] = p; if (p.Ean) byEan[p.Ean] = p; });
      priprav();
      if (need.length) vyber(); else vlozit();
    })
    .catch(function (e) {
      show(String(e && e.message) === 'login' ? '<p><b>Nejdřív se přihlaste do HET B2B</b>, pak klepněte znovu na záložku <b>Tukan → B2B</b>.</p>' : '<p style="color:#b00">Nepodařilo se načíst katalog HET: ' + esc(e && e.message || e) + '</p>');
    });
})();
