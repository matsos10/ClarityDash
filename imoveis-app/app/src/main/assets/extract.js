(function (cfg) {
  try {
    var out = [], seen = {};
    var PRICE = /(\d{1,3}(?:([ .  ])\d{3})(?:\2\d{3})*|\d{3,})(?:,\d{1,2})?\s*(?:€|EUR)|€\s*(\d{1,3}(?:([ .  ])\d{3})(?:\4\d{3})*|\d{3,})/i;
    var BAD = /(javascript:|mailto:|tel:|\/login|\/registo|\/register|\/conta|\/account|favorit|\/ajuda|\/help|contact|politica|privacidade|cookies|termos|publicar|anunciar|facebook\.|instagram\.|twitter\.|x\.com|linkedin\.|youtube\.|whatsapp|google\.)/i;

    function abs(u) { try { return new URL(u, location.href).href.split('#')[0]; } catch (e) { return null; } }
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
      try { var p = new URL(u); if (p.pathname.length < 3 && !p.search) return null; if (p.href === location.href) return null; } catch (e) { return null; }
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

    function title(el, a) {
      var h = q(el, cfg.title) || el.querySelector('h1,h2,h3,h4,h5,[class*="title" i],[class*="titulo" i]');
      var t = txt(h);
      if (!t && a) t = a.getAttribute('title') || a.getAttribute('aria-label') || txt(a);
      if (!t) { var i = el.querySelector('img[alt]'); if (i) t = i.getAttribute('alt'); }
      if (!t) t = txt(el);
      t = (t || '').split('\n').filter(function (x) { return x && !PRICE.test(x); })[0] || (t || '').split('\n')[0] || '';
      return t.slice(0, 160);
    }

    function add(card, url, a) {
      if (!url || seen[url]) return;
      var t = txt(card);
      if (t.length < 5) return;
      seen[url] = 1;
      var p = cfg.price ? txt(q(card, cfg.price)) : '';
      if (!PRICE.test(p)) { var m = PRICE.exec(t); p = m ? m[0] : p; }
      out.push({ url: url, title: title(card, a), price: p, text: t.slice(0, 800), image: img(card) });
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

    // 2) Dados estruturados JSON-LD
    if (out.length < 3) {
      var walk = function (o) {
        if (!o || typeof o !== 'object') return;
        if (Array.isArray(o)) { o.forEach(walk); return; }
        if (o.url && (o.name || o.offers) && typeof o.url === 'string') {
          var u = abs(o.url);
          if (u && !seen[u] && u !== location.href) {
            seen[u] = 1;
            var off = Array.isArray(o.offers) ? o.offers[0] : o.offers;
            var price = off && off.price ? off.price + ' €' : '';
            var addr = o.address ? (typeof o.address === 'string' ? o.address : [o.address.streetAddress, o.address.addressLocality, o.address.addressRegion].filter(Boolean).join(', ')) : '';
            var im = Array.isArray(o.image) ? o.image[0] : o.image;
            if (im && typeof im === 'object') im = im.url;
            out.push({ url: u, title: String(o.name || '').slice(0, 160), price: price, text: [o.name, o.description, addr, price].filter(Boolean).join('\n').slice(0, 800), image: im ? abs(im) : null });
          }
        }
        for (var k in o) if (o.hasOwnProperty(k) && typeof o[k] === 'object') walk(o[k]);
      };
      [].forEach.call(document.querySelectorAll('script[type="application/ld+json"]'), function (s) {
        try { walk(JSON.parse(s.textContent)); } catch (e) { }
      });
    }

    // 3) Heurística genérica: blocos com um preço e uma ligação
    if (out.length < 3) {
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

    // 4) Último recurso (leilões sem preço visível): ligações com imagem e identificador numérico
    if (out.length < 3) {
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
    var blocked = /captcha|datadome|are you a robot|not a robot|n[aã]o (é|e) um rob[oô]|access denied|acesso negado|just a moment|attention required|pardon our interruption|unusual traffic/i.test(head) && out.length === 0;

    return JSON.stringify({ title: document.title, url: location.href, blocked: blocked, items: out.slice(0, 200) });
  } catch (err) {
    return JSON.stringify({ error: String(err), items: [] });
  }
})
