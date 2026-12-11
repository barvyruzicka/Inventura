/* Tukan → Motip B2B (shop.app4sales.net/Motip…)
   Spouští ho záložka „Tukan → HET / B2B“ (het.js ho na tomto webu sám načte).
   Seznam zboží přinese Tukan přes schránku (Kopírovat → tady se vloží). Zboží se najde podle EAN
   (Portal4SalesService.GetItemFromScan) a vloží do košíku (ShoppingBag.UpdateQuantity).
   Objednávku NIKDY neodesílá – to udělá člověk v košíku. */
(function () {
  'use strict';
  var ID = 'tukan-motip-panel';
  var old = document.getElementById(ID); if (old) old.remove();
  if (typeof Portal4SalesService === 'undefined' || typeof ShoppingBag === 'undefined') { alert('Tohle není stránka Motip B2B, nebo se ještě nenačetla. Počkejte chvíli a klepněte na záložku znovu.'); return; }
  var box = document.createElement('div');
  box.id = ID;
  box.style.cssText = 'position:fixed;top:12px;right:12px;z-index:2147483647;width:min(560px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;background:#fff;color:#222;border:3px solid #1b6e3a;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.35);font:15px/1.4 Arial,sans-serif;padding:14px 16px';
  document.body.appendChild(box);
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var kc = function (n) { return (Math.round(n * 100) / 100).toLocaleString('cs-CZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' Kč'; };
  var head = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b style="font-size:17px;color:#1b6e3a">Tukan → Motip</b><button type="button" data-x="1" style="border:0;background:none;font-size:22px;cursor:pointer">×</button></div>';
  var show = function (h) { box.innerHTML = head + h; };
  box.addEventListener('click', function (e) { if (e.target.closest('[data-x]')) box.remove(); });

  var nrm = function (s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/(\d),(\d)/g, '$1.$2').replace(/(\d)(kg|l|ml|g|ks)\b/g, '$1 $2').replace(/[^a-z0-9.+]+/g, ' ').trim(); };
  var PAR = {}; try { PAR = JSON.parse(localStorage.getItem('tukanMotipPar') || '{}'); } catch (e) {}
  var klic = function (it) { return it.ean ? 'e:' + it.ean : it.cis ? 'c:' + it.cis : 'n:' + nrm(it.nm); };
  var scan = function (c) { return new Promise(function (res) { try { Portal4SalesService.GetItemFromScan(c, function (d) { res(d && d.ItemCode ? d : null); }, function () { res(null); }); } catch (e) { res(null); } }); };
  var hledat = function (t) { return new Promise(function (res) { try { Portal4SalesService.GetCatalogItems(null, [], t, null, null, false, false, false, 0, null, false, function (d) { res((d && d.Items) || []); }, function () { res([]); }); } catch (e) { res([]); } }); };

  var data = null;
  var start = function (txt) {
    try { data = JSON.parse(txt); } catch (e) { data = null; }
    if (!data || data.tukan !== 'motip' || !data.items || !data.items.length) { vlozit('V textu nejsou položky z Tukanu. V Tukanu klepněte u Motip na „Připravit objednávku v Motip B2B“ a pak sem znovu.'); return; }
    if (Date.now() - (data.t || 0) > 6 * 3600e3) { vlozit('Seznam z Tukanu je starší než 6 hodin. V Tukanu ho připravte znovu.'); return; }
    najit();
  };
  var vlozit = function (msg) {
    show((msg ? '<p style="color:#b00">' + esc(msg) + '</p>' : '') + '<p>Klepněte do pole a vložte seznam z Tukanu (<b>Ctrl+V</b>, na telefonu podržet a <b>Vložit</b>):</p><textarea data-in="1" style="width:100%;height:90px;box-sizing:border-box"></textarea><button type="button" data-go="1" style="margin-top:8px;background:#1b6e3a;color:#fff;border:0;border-radius:6px;padding:9px 16px;font-size:15px;cursor:pointer">Pokračovat</button>');
    var ta = box.querySelector('[data-in]'); ta.focus();
    ta.addEventListener('paste', function () { setTimeout(function () { start(ta.value); }, 50); });
    box.querySelector('[data-go]').addEventListener('click', function () { start(ta.value); });
  };

  var plan = [], need = [];
  var najit = function () {
    show('<p>Hledám ' + data.items.length + ' pol. v katalogu Motip…</p>');
    plan = []; need = [];
    data.items.reduce(function (pr, it) {
      return pr.then(function () {
        if (it.skip) return;
        if (it.pick) { plan.push({ it: it, p: it.pick }); return; }
        var k = PAR[klic(it)];
        return (k ? scan(k) : Promise.resolve(null)).then(function (p) { return p || (it.ean ? scan(it.ean) : null); }).then(function (p) { if (p) plan.push({ it: it, p: p }); else need.push(it); });
      });
    }, Promise.resolve()).then(function () { if (need.length) vyber(); else vlozitDoKosiku(); });
  };
  var vyber = function () {
    var h = '<p style="margin:0 0 8px">Tyto položky jsem v katalogu Motip nenašel podle EAN. Vyhledejte a vyberte správné zboží (příště si ho tady budu pamatovat), nebo položku vynechte:</p>';
    need.forEach(function (it, i) {
      h += '<div style="border-top:1px solid #ddd;padding:8px 0"><b>' + esc(it.nm) + '</b> <span style="color:#666">' + esc(it.ks) + ' ks' + (it.note ? ' · ' + esc(it.note) : '') + '</span>' +
        '<div style="display:flex;gap:6px;margin-top:4px"><input data-hl="' + i + '" value="' + esc(it.nm.replace(/^(Motip|M)\s+/i, '')) + '" style="flex:1;padding:5px;border:1px solid #aaa;border-radius:4px"><button type="button" data-hb="' + i + '" style="padding:5px 10px">Hledat</button></div>' +
        '<select data-sel="' + i + '" style="width:100%;margin-top:4px;padding:5px;border:1px solid #aaa;border-radius:4px"><option value="">– nejdřív hledejte –</option><option value="-">✗ Vynechat (doplním v košíku ručně)</option></select></div>';
    });
    h += '<button type="button" data-go="1" style="margin-top:8px;background:#1b6e3a;color:#fff;border:0;border-radius:6px;padding:9px 16px;font-size:15px;cursor:pointer">Pokračovat</button>';
    show(h);
    var nal = {};
    var hl = function (i) {
      var t = box.querySelector('[data-hl="' + i + '"]').value, sel = box.querySelector('[data-sel="' + i + '"]');
      sel.innerHTML = '<option value="">hledám…</option>';
      hledat(t).then(function (arr) {
        nal[i] = arr;
        sel.innerHTML = '<option value="">– vyberte (' + arr.length + ') –</option>' + arr.slice(0, 40).map(function (p, j) { return '<option value="' + j + '">' + esc(p.Description) + ' (' + esc(p.ItemCode) + ')</option>'; }).join('') + '<option value="-">✗ Vynechat (doplním v košíku ručně)</option>';
      });
    };
    need.forEach(function (it, i) { hl(i); });
    box.querySelectorAll('[data-hb]').forEach(function (b) { b.addEventListener('click', function () { hl(+b.dataset.hb); }); });
    box.querySelector('[data-go]').addEventListener('click', function () {
      var ok = true;
      need.forEach(function (it, i) {
        var v = box.querySelector('[data-sel="' + i + '"]').value;
        if (v === '') { ok = false; return; }
        if (v === '-') it.skip = true; else { it.pick = nal[i][+v]; PAR[klic(it)] = it.pick.ItemCode; }
      });
      if (!ok) { alert('U každé položky vyberte zboží, nebo „Vynechat“.'); return; }
      try { localStorage.setItem('tukanMotipPar', JSON.stringify(PAR)); } catch (e) {}
      najit();
    });
  };

  var vlozitDoKosiku = function () {
    var vysl = [];
    plan.forEach(function (x) {
      var p = x.p, it = x.it, uz = 0;
      try { uz = ShoppingBag.GetCount(p) || 0; } catch (e) {}
      var ks = Math.max(uz, Number(it.ks) || 0);
      try { ShoppingBag.UpdateQuantity(p, ks, null, true); vysl.push({ it: it, p: p, ks: ks, ok: true, warn: it.warn || '' }); }
      catch (e) { vysl.push({ it: it, p: p, ok: false, warn: 'nepodařilo se vložit – doplňte ručně' }); }
    });
    data.items.filter(function (it) { return it.skip; }).forEach(function (it) { vysl.push({ it: it, ok: false, warn: 'vynecháno – doplňte v košíku ručně' }); });
    try { if (MainViewModel.currentViewModel && MainViewModel.currentViewModel()) MainViewModel.currentViewModel().init(); } catch (e) {}
    var sum = vysl.reduce(function (a, x) { return a + (x.ok ? x.ks * (x.p.SalesPrice || 0) : 0); }, 0), bad = vysl.filter(function (x) { return !x.ok; }).length;
    show('<p style="background:#fff6d6;border:1px solid #e0c060;border-radius:6px;padding:8px"><b>Zboží je v košíku, objednávka ale NENÍ odeslaná.</b><br>Otevřete košík (vpravo nahoře), zkontrolujte ho a objednávku odešlete. Potom v Tukanu u Motip dejte <b>Vše objednáno</b>.</p>' +
      '<table style="width:100%;border-collapse:collapse;font-size:14px">' + vysl.map(function (x) {
        return '<tr style="border-top:1px solid #ddd"><td style="padding:4px 4px 4px 0">' + esc(x.p ? x.p.Description + ' (' + x.p.ItemCode + ')' : x.it.nm) + (x.warn ? '<br><b style="color:' + (x.ok ? '#8a5a00' : '#b00') + '">' + esc(x.warn) + '</b>' : '') + '</td><td style="text-align:right;white-space:nowrap">' + (x.ok ? x.ks + ' ks' : '–') + '</td></tr>';
      }).join('') + '</table><p style="margin:8px 0">Celkem podle katalogu: <b>' + kc(sum) + '</b> bez DPH.' + (bad ? '<br><b style="color:#b00">' + bad + ' pol. se nevložilo – doplňte je ručně.</b>' : '') + '</p>');
  };

  /* seznam ze schránky (Tukan ho tam při „Připravit objednávku“ zkopíroval) */
  show('<p>Načítám seznam z Tukanu…</p>');
  if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(function (t) { if (/"tukan"\s*:\s*"motip"/.test(t)) start(t); else vlozit(''); }, function () { vlozit(''); });
  else vlozit('');
})();
