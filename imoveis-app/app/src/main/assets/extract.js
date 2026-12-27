(function (cfg) {
  try {
    var out = [], seen = {}, idx = {};
    function nk(u) { return String(u || '').replace(/^https?:\/\/(www\.)?/i, '').replace(/#.*$/, '').replace(/\/+(\?|$)/, '$1'); }
    function noPrice(i) { return !i.priceNum && !PRICE.test(i.price || ''); }
    var PRICE = /(\d{1,3}(?:([ .,  ])\d{3})(?:\2\d{3})*|\d{3,})(?:,\d{1,2})?\s*(?:€|EUR)|€\s*(\d{1,3}(?:([ .,  ])\d{3})(?:\4\d{3})*|\d{3,})/i;
    var BAD = /(javascript:|mailto:|tel:|\/login|\/registo|\/register|\/conta|\/account|favorit|\/ajuda|\/help|contact|politica|privacidade|cookies|termos|publicar|anunciar|facebook\.|instagram\.|twitter\.|x\.com|linkedin\.|youtube\.|whatsapp|google\.)/i;

    function abs(u) { try { return new URL(u, location.href).href.split('#')[0]; } catch (e) { return null; } }
    function baseDomain(h) { var p = h.replace(/^www\./, '').split('.'); return p.slice(-2).join('.'); }
    var SITES = [baseDomain(location.hostname)].concat(cfg.allow ? String(cfg.allow).split(',') : []);
    // Ligações de contagem/publicidade com o destino num parâmetro (ex.: Casa Sapo "counter.aspx?...&l=https://...")
    function unwrap(u) {
      try {
        var x = new URL(u);
        var keys = ['l', 'url', 'u', 'redirect', 'dest', 'destination', 'target'];
        for (var i = 0; i < keys.length; i++) {
          var v = x.searchParams.get(keys[i]);
          if (v && /^https?:\/\//.test(v)) return v.split('#')[0];
        }
      } catch (e) { }
      return u;
    }
    function txt(el) { return el ? (el.innerText || el.textContent || '').replace(/[ \t ]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim() : ''; }
    function q(el, sel) { try { return sel ? el.querySelector(sel) : null; } catch (e) { return null; } }
    function first(s) { return s ? s.split(',')[0].trim().split(' ')[0] : null; }

    function img(el) {
      var s = null, i = el.querySelector('img');
      if (i) {
        s = i.getAttribute('data-src') || i.getAttribute('data-lazy-src') || i.getAttribute('data-original') || i.currentSrc || i.getAttribute('src');
        if (!s || s.indexOf('data:') === 0) s = first(i.getAttribute('srcset') || i.getAttribute('data-srcset'));
      }
      if (!s || s.indexOf('data:') === 0) { var so = el.querySelector('source[srcset]'); if (so) s = first(so.getAttribute('srcset')); }
      if (!s || s.indexOf('data:') === 0) {
        var bg = el.querySelector('[style*="background-image"]');
        if (bg) { var m = /url\(["']?([^"')]+)/.exec(bg.getAttribute('style')); if (m) s = m[1]; }
      }
      return s && s.indexOf('data:') !== 0 ? abs(s) : null;
    }

    function goodLink(a) {
      if (!a) return null;
      var h = a.getAttribute('href');
      if (!h || h === '#' || BAD.test(h)) return null;
      var u = abs(h);
      if (!u || !/^https?:/.test(u)) return null;
      u = unwrap(u);
      try {
        var p = new URL(u);
        if (p.pathname.length < 3 && !p.search) return null;
        if (p.href === location.href) return null;
        if (SITES.indexOf(baseDomain(p.hostname)) < 0) return null;
        if (p.hostname === location.hostname && p.pathname === location.pathname) return null;
        ['utm_source', 'utm_medium', 'utm_content', 'utm_campaign', 'search_reason', 'reason', 'g3pid'].forEach(function (k) { p.searchParams.delete(k); });
        u = p.href;
      } catch (e) { return null; }
      return u;
    }

    function links(el) {
      var r = {}, as = [].slice.call(el.querySelectorAll('a[href]'));
      if (el.matches && el.matches('a[href]')) as.unshift(el);
      if (el.closest) { var up = el.parentElement && el.parentElement.closest('a[href]'); if (up) as.unshift(up); }
      as.forEach(function (a) { var u = goodLink(a); if (u) r[u] = 1; });
      return Object.keys(r);
    }

    function bestLink(ls) {
      return ls.slice().sort(function (a, b) {
        var da = /\d{4,}/.test(a) ? 1 : 0, db = /\d{4,}/.test(b) ? 1 : 0;
        return db - da || b.length - a.length;
      })[0];
    }

    // Linhas que não servem de título: preços, etiquetas e textos de botões/imagens
    var JUNK = /^(imagem|image|foto|photo|fotos|ver|ver mais|ver o an[uú]ncio|ver im[oó]vel|novidade|novo|exclusivo|reservado|vendido|destaque|oportunidade|oportunidades|favorito|partilhar)$/i;
    function clean(t) {
      return (t || '').split('\n').map(function (x) { return x.trim(); }).filter(function (x) {
        return x && !PRICE.test(x) && !JUNK.test(x) && !/^[\d\s.,m²€\/-]+$/.test(x);
      })[0] || '';
    }
    // Títulos sem tipo de imóvel (ex.: KW mostra só a localização): junta o tipo que vem no link
    var TYPES = /(apartamento|moradia|vivenda|terreno|loja|armaz[eé]m|pr[eé]dio|quinta|escrit[oó]rio|garagem|lote|casa|est[uú]dio|duplex|penthouse|herdade|ru[ií]na)/i;
    function withType(t, url) {
      if (!t || TYPES.test(t)) return t;
      var m; try { m = TYPES.exec(decodeURIComponent(new URL(url).pathname)); } catch (e) { }
      return m ? m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase() + ' · ' + t : t;
    }
    function title(el, a) {
      var h = q(el, cfg.title) || el.querySelector('h1,h2,h3,h4,h5,[class*="title" i],[class*="titulo" i]');
      var i = el.querySelector('img[alt]');
      var t = clean(txt(h)) ||
        (a ? clean(a.getAttribute('title')) || clean(a.getAttribute('aria-label')) || clean(txt(a)) : '') ||
        (i ? clean(i.getAttribute('alt')) : '') || clean(txt(el)) || (txt(el) || '').split('\n')[0] || '';
      return t.slice(0, 160);
    }

    function loc(el) {
      var l = q(el, cfg.location) || el.querySelector('[class*="location" i],[class*="localiza" i],[class*="address" i],[class*="morada" i],[data-testid*="location" i],[data-cy*="location" i]');
      var t = txt(l).split('\n')[0];
      return t && t.length < 150 ? t : '';
    }

    function add(card, url, a) {
      if (!url) return;
      var t = txt(card);
      if (t.length < 5) return;
      var p = cfg.price ? txt(q(card, cfg.price)) : '';
      if (!PRICE.test(p)) { var m = PRICE.exec(t); p = m ? m[0] : p; }
      var old = idx[nk(url)];
      if (old) {
        // Já conhecido (ex.: pelo JSON-LD, que só tem título): completa com os dados do cartão
        if (noPrice(old) && PRICE.test(p)) old.price = p;
        if (!old.image) old.image = img(card);
        if (!old.location) old.location = loc(card);
        if ((old.text || '').length < t.length) old.text = t.slice(0, 800);
        return;
      }
      seen[url] = 1;
      var it = { url: url, title: withType(title(card, a), url), price: p, text: t.slice(0, 800), image: img(card), location: loc(card) };
      idx[nk(url)] = it;
      out.push(it);
    }

    function nextData() {
      var s = document.getElementById('__NEXT_DATA__');
      if (!s) return null;
      try { return JSON.parse(s.textContent); } catch (e) { return null; }
    }
    function get(o, path) { return path.split('.').reduce(function (a, k) { return a == null ? a : a[k]; }, o); }
    function finish(extra) {
      var r = { title: document.title, url: location.href, blocked: false, items: out.slice(0, 200) };
      for (var k in extra || {}) r[k] = extra[k];
      return JSON.stringify(r);
    }
    var ROOMS = { ZERO: 0, ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5, SIX: 6, SEVEN: 7, EIGHT: 8, NINE: 9, TEN: 10, SIX_OR_MORE: 6, MORE: 10 };

    // Imovirtual: dados completos em __NEXT_DATA__
    if (cfg.mode === 'imovirtual') {
      var d = nextData(), ads = get(d, 'props.pageProps.data.searchAds.items');
      if (ads && ads.length) {
        ads.forEach(function (x) {
          var locs = get(x, 'location.reverseGeocoding.locations') || [];
          var where = locs.length ? locs[locs.length - 1].fullName : '';
          var street = get(x, 'location.address.street.name');
          var priceV = x.hidePrice ? null : (get(x, 'totalPrice.value') || get(x, 'rentPrice.value'));
          var im = x.images && x.images[0] ? (x.images[0].medium || x.images[0].url || x.images[0].large) : null;
          out.push({
            url: location.origin + '/pt/anuncio/' + x.slug, title: x.title || '',
            priceNum: priceV, price: priceV ? priceV + ' €' : '',
            area: x.areaInSquareMeters || x.terrainAreaInSquareMeters || null,
            rooms: ROOMS[x.roomsNumber] != null ? ROOMS[x.roomsNumber] : null,
            image: im, location: [street, where].filter(Boolean).join(', '),
            text: [x.title, where, x.agency ? x.agency.name : (x.isPrivateOwner ? 'Particular' : '')].filter(Boolean).join('\n')
          });
        });
        var pg = get(d, 'props.pageProps.data.searchAds.pagination') || {};
        return finish({ totalPages: pg.totalPages, total: pg.totalItems });
      }
    }

    // Leilosoc: lotes em __NEXT_DATA__
    if (cfg.mode === 'leilosoc') {
      var d2 = nextData(), lots = get(d2, 'props.pageProps.lots.items');
      if (lots) {
        lots.forEach(function (x) {
          var a = document.querySelector('a[href*="/lot/' + x.auctionId + '/' + x.batchId + '"]');
          var url = a ? abs(a.getAttribute('href')) : location.origin + '/pt-PT/lot/' + x.auctionId + '/' + x.batchId + '/';
          var card = a ? (a.closest('article,li,[class*="card" i]') || a) : null;
          var im = card ? img(card) : null;
          if (!im && x.pictureDefault) im = 'https://s-auctions.devscope.net' + x.pictureDefault;
          var base = x.valueBasePublished ? x.valueBase : null;
          var min = x.valueMinimumPublished ? x.valueMinimum : (x.valueOpen || null);
          var desc = (x.description || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          out.push({
            url: url, title: x.title || x.auctionTitle || '',
            priceNum: base || min, price: (base || min) ? (base || min) + ' €' : '',
            baseValue: base, minValue: min, currentBid: x.valueCurrent || x.valueLastBid || null,
            endDate: x.auctionEndDateExtended || x.auctionEndDate || null,
            lat: get(x, 'coordinates.latitude'), lng: get(x, 'coordinates.longitude'),
            image: im, location: [x.address, x.addressLocation].filter(Boolean).join(', '),
            text: [x.title, x.addressLocation, x.address, x.processNumber, desc.slice(0, 400)].filter(Boolean).join('\n')
          });
        });
        var lp = get(d2, 'props.pageProps.lots') || {};
        return finish({ totalPages: lp.totalPages, total: lp.totalCount });
      }
    }

    // e-Leilões: API JSON pública (pedido assíncrono feito a partir da própria página)
    if (cfg.mode === 'eleiloes') {
      if (window.__imoRes) return window.__imoRes;
      if (!window.__imoStarted) {
        window.__imoStarted = 1;
        var tp = { first: cfg.first || 0, rows: cfg.rows || 24, sortField: 'dataFim', sortOrder: 1, filters: { tipo: { value: 1, matchMode: 'equals' } } };
        if (cfg.distrito) tp.filters.distrito = { value: cfg.distrito, matchMode: 'equals' };
        fetch('/api/Eventos/?tableParams=' + encodeURIComponent(JSON.stringify(tp)), { headers: { Accept: 'application/json' } })
          .then(function (r) { return r.json(); })
          .then(function (j) {
            var list = j.list || j.items || j.data || [];
            list.forEach(function (x) {
              var ref = x.referencia || x.id;
              var bid = x.lanceAtual > 0 ? x.lanceAtual : null;
              var where = [x.moradaFreguesia, x.moradaConcelho, x.moradaDistrito].filter(Boolean).join(', ');
              out.push({
                url: location.origin + '/evento/' + encodeURIComponent(ref), title: x.titulo || String(ref),
                priceNum: bid || x.valorBase || x.valorAbertura || x.valorMinimo,
                price: '', baseValue: x.valorBase || null, minValue: x.valorMinimo || x.valorAbertura || null,
                currentBid: bid, endDate: x.dataFim || null,
                area: x.areaUtilPrivativa || x.areaTotal || null,
                lat: x.latitude || x.gpsLatitude || null, lng: x.longitude || x.gpsLongitude || null,
                image: x.capa ? location.origin + '/api/' + x.capa : null, location: where,
                text: [x.titulo, where, ref, x.modalidade || x.tipoVenda || ''].filter(Boolean).join('\n')
              });
            });
            var tot = (j.pagination && j.pagination.total) || j.total;
            window.__imoRes = finish({ total: tot, totalPages: tot ? Math.ceil(tot / (cfg.rows || 24)) : null });
          })
          .catch(function (e) { window.__imoRes = JSON.stringify({ error: String(e), items: [] }); });
      }
      return JSON.stringify({ pending: true, items: [] });
    }

    // 1) Seletores específicos do site
    if (cfg.card) {
      var cards = [];
      try { cards = document.querySelectorAll(cfg.card); } catch (e) { }
      [].forEach.call(cards, function (c) {
        var a = q(c, cfg.link);
        if (!a) a = (c.matches && c.matches('a[href]')) ? c : c.querySelector('a[href]');
        if (!a && c.closest) a = c.closest('a[href]');
        add(c, goodLink(a), a);
      });
    }

    // Fontes com seletores "strict": só os cartões contam (evita carrosséis e ligações soltas)
    var generic = !cfg.strict;

    // 2) Dados estruturados JSON-LD
    if (generic && out.length < 12) {
      var walk = function (o) {
        if (!o || typeof o !== 'object') return;
        if (Array.isArray(o)) { o.forEach(walk); return; }
        if (o.url && (o.name || o.offers) && typeof o.url === 'string') {
          var u = abs(o.url);
          if (u && !seen[u] && u !== location.href) {
            seen[u] = 1;
            var off = Array.isArray(o.offers) ? o.offers[0] : o.offers;
            var pv = off ? (off.price || off.lowPrice || off.highPrice) : null;
            var price = pv ? pv + ' €' : '';
            var addr = o.address ? (typeof o.address === 'string' ? o.address : [o.address.streetAddress, o.address.addressLocality, o.address.addressRegion].filter(Boolean).join(', ')) : '';
            var im = Array.isArray(o.image) ? o.image[0] : o.image;
            if (im && typeof im === 'object') im = im.url;
            var it = { url: u, title: String(o.name || '').slice(0, 160), price: price, text: [o.name, o.description, addr, price].filter(Boolean).join('\n').slice(0, 800), image: im ? abs(im) : null };
            idx[nk(u)] = it;
            out.push(it);
          }
        }
        for (var k in o) if (o.hasOwnProperty(k) && typeof o[k] === 'object') walk(o[k]);
      };
      [].forEach.call(document.querySelectorAll('script[type="application/ld+json"]'), function (s) {
        try { walk(JSON.parse(s.textContent)); } catch (e) { }
      });
    }

    // 3) Heurística genérica: blocos com um preço e uma ligação
    //    (também complementa os seletores quando estes só apanham parte da lista)
    if (generic && (out.length < 12 || out.filter(noPrice).length > out.length / 2)) {
      var all = document.body ? document.body.getElementsByTagName('*') : [], cands = [];
      for (var i = 0; i < all.length; i++) {
        var e = all[i];
        if (e.children.length > 3 || /^(SCRIPT|STYLE|NOSCRIPT|OPTION|SELECT)$/.test(e.tagName)) continue;
        var tc = e.textContent;
        if (tc && tc.length < 90 && PRICE.test(tc)) { e.setAttribute('data-imo-p', '1'); cands.push(e); }
      }
      cands.forEach(function (e) {
        var node = e, best = null, bestL = null;
        for (var d = 0; d < 14 && node && node !== document.body; d++) {
          if (node.querySelectorAll('[data-imo-p]').length > 3) break;
          var tl = (node.innerText || '').length;
          if (tl > 2500) break;
          var ls = links(node);
          if (ls.length > 5) break;
          if (ls.length >= 1) { best = node; bestL = bestLink(ls); }
          node = node.parentElement;
        }
        if (best) add(best, bestL, best.querySelector('a[href]'));
      });
    }

    // 3b) Itens ainda sem preço ou foto (ex.: vindos do JSON-LD): procura o cartão do próprio link no DOM
    if (out.some(function (i) { return noPrice(i) || !i.image; })) {
      var byKey = {};
      [].forEach.call(document.querySelectorAll('a[href]'), function (a) {
        var u = goodLink(a), k = u && nk(u);
        if (k && idx[k] && (noPrice(idx[k]) || !idx[k].image)) (byKey[k] = byKey[k] || []).push(a);
      });
      Object.keys(byKey).forEach(function (k) {
        byKey[k].forEach(function (a) {
          var card = a;
          for (var d = 0; d < 10 && card.parentElement && card.parentElement !== document.body; d++) {
            var par = card.parentElement, other = false, ls = par.querySelectorAll('a[href]');
            for (var j = 0; j < ls.length && !other; j++) { var v = goodLink(ls[j]); if (v && nk(v) !== k && idx[nk(v)]) other = true; }
            if (other || (par.innerText || '').length > 2500) break;
            card = par;
          }
          add(card, idx[k].url, a);
        });
      });
    }

    // 4) Último recurso (leilões sem preço visível): ligações com imagem e identificador numérico
    if (generic && out.length < 3) {
      [].forEach.call(document.querySelectorAll('a[href]'), function (a) {
        var u = goodLink(a);
        if (!u || !/\d{3,}/.test(new URL(u).pathname + new URL(u).search)) return;
        var card = a;
        for (var d = 0; d < 4 && card.parentElement; d++) {
          var p = card.parentElement;
          if (links(p).length > 2 || (p.innerText || '').length > 1200) break;
          card = p;
        }
        if (card.querySelector('img') || txt(card).length > 25) add(card, u, a);
      });
    }

    var head = (document.title || '') + ' ' + (document.body ? (document.body.innerText || '').slice(0, 600) : '');
    var blocked = /captcha|datadome|are you a robot|not a robot|n[aã]o (é|e) um rob[oô]|access denied|acesso negado|just a moment|attention required|pardon our interruption|unusual traffic|um momento|checking your browser|security checkpoint|falha ao verificar|verifying you are human/i.test(head) && out.length === 0;

    return finish({ blocked: blocked });
  } catch (err) {
    return JSON.stringify({ error: String(err), items: [] });
  }
})
