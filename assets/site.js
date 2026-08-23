/* =========================================================
   SM Studio — runtime
   i18n · geo-aware currency · nav · reveal · before/after · faq · form
   No dependencies, no build step.
   ========================================================= */
(function () {
  'use strict';

  var D = window.SM.data;
  var LS_LANG = 'sm-lang', LS_CUR = 'sm-cur';
  var DEFAULT_LANG = 'en', DEFAULT_CUR = 'USD';

  var state = {
    lang: DEFAULT_LANG,
    cur: DEFAULT_CUR,
    country: null,
    langLocked: false,   // user picked it explicitly
    curLocked: false
  };

  /* ---------- storage helpers (never throw) ---------- */
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  /* ---------- detection ---------------------------------------------------
     1. explicit choice in localStorage        (wins, always)
     2. ?lang= / ?cur= in the URL
     3. time zone → country                    (instant, no network)
     4. navigator.language                     (language only)
     5. /api/geo → real IP country             (async, refines the guess)
     ---------------------------------------------------------------------- */
  function countryFromTZ() {
    try {
      var tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      return D.tzCountry[tz] || null;
    } catch (e) { return null; }
  }

  function langFromNavigator() {
    var list = navigator.languages || [navigator.language || ''];
    for (var i = 0; i < list.length; i++) {
      var code = String(list[i]).slice(0, 2).toLowerCase();
      if (D.t[code]) return code;
    }
    return null;
  }

  function applyCountry(cc, force) {
    if (!cc) return;
    state.country = cc;
    if (!state.langLocked || force) {
      var l = D.countryLang[cc];
      if (l && D.t[l]) state.lang = l;
    }
    if (!state.curLocked || force) {
      state.cur = D.countryCurrency[cc] || DEFAULT_CUR;
    }
  }

  function detect() {
    var params = new URLSearchParams(location.search);

    var storedLang = lsGet(LS_LANG);
    var storedCur = lsGet(LS_CUR);
    if (storedLang && D.t[storedLang]) { state.lang = storedLang; state.langLocked = true; }
    if (storedCur && D.prices[storedCur]) { state.cur = storedCur; state.curLocked = true; }

    var pLang = params.get('lang'), pCur = params.get('cur');
    if (pLang && D.t[pLang]) { state.lang = pLang; state.langLocked = true; lsSet(LS_LANG, pLang); }
    if (pCur && D.prices[pCur.toUpperCase()]) {
      state.cur = pCur.toUpperCase(); state.curLocked = true; lsSet(LS_CUR, state.cur);
    }

    // Instant guess so nothing flashes the wrong currency.
    var cc = countryFromTZ();
    if (cc) applyCountry(cc, false);

    if (!state.langLocked && !D.countryLang[cc || '']) {
      var nl = langFromNavigator();
      if (nl) state.lang = nl;
    }
  }

  /* Async refinement from Vercel's edge geo headers. Silent on failure —
     the timezone guess already gave us something usable. */
  function refineFromServer() {
    if (state.langLocked && state.curLocked) return;
    if (!window.fetch) return;
    fetch('/api/geo', { headers: { accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.country) return;
        if (d.country === state.country) return;
        var before = state.lang + '|' + state.cur;
        applyCountry(d.country, false);
        if (before !== state.lang + '|' + state.cur) render();
      })
      .catch(function () {});
  }

  /* ---------- translation ---------- */
  function t(key) {
    var dict = D.t[state.lang] || D.t[DEFAULT_LANG];
    if (key in dict) return dict[key];
    var fb = D.t[DEFAULT_LANG];
    return (key in fb) ? fb[key] : key;
  }

  function money(amount, cur) {
    var c = D.currencies[cur] || D.currencies[DEFAULT_CUR];
    try {
      return new Intl.NumberFormat(c.locale, {
        style: 'currency', currency: c.code,
        minimumFractionDigits: 0, maximumFractionDigits: 0
      }).format(amount);
    } catch (e) {
      return c.code + ' ' + amount.toLocaleString();
    }
  }

  /* ---------- render ---------- */
  function render() {
    var html = document.documentElement;
    html.setAttribute('lang', state.lang);

    // Text nodes
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    // Rich text (allows the <b> in plan features)
    document.querySelectorAll('[data-i18n-html]').forEach(function (el) {
      el.innerHTML = t(el.getAttribute('data-i18n-html'));
    });
    // Attributes:  data-i18n-attr="placeholder:ct.f.namePh, title:foo"
    document.querySelectorAll('[data-i18n-attr]').forEach(function (el) {
      el.getAttribute('data-i18n-attr').split(',').forEach(function (pair) {
        var bits = pair.split(':');
        if (bits.length === 2) el.setAttribute(bits[0].trim(), t(bits[1].trim()));
      });
    });

    // Prices
    var table = D.prices[state.cur] || D.prices[DEFAULT_CUR];
    document.querySelectorAll('[data-price]').forEach(function (el) {
      var key = el.getAttribute('data-price');
      if (table[key] != null) el.textContent = money(table[key], state.cur);
    });
    document.querySelectorAll('[data-cur-code]').forEach(function (el) {
      el.textContent = state.cur;
    });
    document.querySelectorAll('[data-geo-note]').forEach(function (el) {
      el.textContent = t('plans.geo').replace('{CUR}', state.cur);
    });

    // Document title + description
    var page = document.body.getAttribute('data-page');
    if (page) {
      document.title = t('meta.' + page + '.title');
      var m = document.querySelector('meta[name="description"]');
      if (m) m.setAttribute('content', t('meta.' + page + '.desc'));
    }

    // Selectors reflect current state
    document.querySelectorAll('[data-ctl="lang"]').forEach(function (s) { s.value = state.lang; });
    document.querySelectorAll('[data-ctl="cur"]').forEach(function (s) { s.value = state.cur; });
  }

  /* ---------- controls ---------- */
  function buildSelectors() {
    document.querySelectorAll('[data-ctl="lang"]').forEach(function (sel) {
      sel.innerHTML = '';
      Object.keys(D.langs).forEach(function (code) {
        var o = document.createElement('option');
        o.value = code;
        o.textContent = sel.hasAttribute('data-short') ? code.toUpperCase() : D.langs[code];
        sel.appendChild(o);
      });
      sel.addEventListener('change', function () {
        state.lang = sel.value; state.langLocked = true; lsSet(LS_LANG, sel.value);
        render();
      });
    });

    document.querySelectorAll('[data-ctl="cur"]').forEach(function (sel) {
      sel.innerHTML = '';
      Object.keys(D.currencies).forEach(function (code) {
        var o = document.createElement('option');
        o.value = code;
        o.textContent = sel.hasAttribute('data-short') ? code : D.currencies[code].label;
        sel.appendChild(o);
      });
      sel.addEventListener('change', function () {
        state.cur = sel.value; state.curLocked = true; lsSet(LS_CUR, sel.value);
        render();
      });
    });
  }

  /* ---------- navigation ---------- */
  function initNav() {
    var nav = document.querySelector('.nav');
    var bar = document.querySelector('.progress');
    var burger = document.querySelector('.nav__burger');
    var panel = document.querySelector('.nav__mobile');

    function onScroll() {
      var y = window.scrollY || 0;
      if (nav) nav.classList.toggle('is-stuck', y > 12);
      if (bar) {
        var h = document.documentElement.scrollHeight - window.innerHeight;
        bar.style.transform = 'scaleX(' + (h > 0 ? Math.min(y / h, 1) : 0) + ')';
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    if (burger && panel) {
      burger.addEventListener('click', function () {
        var open = panel.classList.toggle('is-open');
        burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      panel.querySelectorAll('a').forEach(function (a) {
        a.addEventListener('click', function () {
          panel.classList.remove('is-open');
          burger.setAttribute('aria-expanded', 'false');
        });
      });
    }

    // Mark the current page
    var here = location.pathname.replace(/\/$/, '').split('/').pop() || 'index';
    here = here.replace(/\.html$/, '');
    document.querySelectorAll('.nav__link[href]').forEach(function (a) {
      var target = a.getAttribute('href').replace(/\.html$/, '').replace(/^\.?\//, '').split('#')[0];
      if (target && target === here) a.setAttribute('aria-current', 'page');
    });
  }

  /* ---------- scroll reveal ---------- */
  function initReveal() {
    var els = document.querySelectorAll('[data-reveal]');
    if (!els.length) return;
    if (!('IntersectionObserver' in window)) {
      els.forEach(function (el) { el.classList.add('is-in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var d = parseInt(e.target.getAttribute('data-reveal') || '0', 10);
        e.target.style.transitionDelay = (d * 80) + 'ms';
        e.target.classList.add('is-in');
        io.unobserve(e.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -60px 0px' });
    els.forEach(function (el) { io.observe(el); });
  }

  /* ---------- cursor glow + card spotlight ---------- */
  function initPointer() {
    if (window.matchMedia('(hover: none)').matches) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    var glow = document.querySelector('.cursor-glow');
    if (glow) {
      window.addEventListener('pointermove', function (e) {
        glow.style.transform = 'translate3d(' + (e.clientX - 310) + 'px,' + (e.clientY - 310) + 'px,0)';
      }, { passive: true });
    }

    document.addEventListener('pointermove', function (e) {
      var card = e.target.closest && e.target.closest('.card, .plan, .quote');
      if (!card) return;
      var r = card.getBoundingClientRect();
      card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      card.style.setProperty('--my', (e.clientY - r.top) + 'px');
    }, { passive: true });
  }

  /* ---------- before / after slider ---------- */
  function initBA() {
    document.querySelectorAll('.ba').forEach(function (ba) {
      var handle = ba.querySelector('.ba__handle');
      var dragging = false;

      function set(pct) {
        pct = Math.max(2, Math.min(98, pct));
        ba.style.setProperty('--split', pct + '%');
        if (handle) handle.setAttribute('aria-valuenow', Math.round(pct));
      }
      function fromEvent(e) {
        var r = ba.getBoundingClientRect();
        set(((e.clientX - r.left) / r.width) * 100);
      }

      ba.addEventListener('pointerdown', function (e) {
        dragging = true; ba.setPointerCapture(e.pointerId); fromEvent(e);
      });
      ba.addEventListener('pointermove', function (e) { if (dragging) fromEvent(e); });
      ba.addEventListener('pointerup', function () { dragging = false; });
      ba.addEventListener('pointercancel', function () { dragging = false; });

      if (handle) {
        handle.addEventListener('keydown', function (e) {
          var cur = parseFloat(handle.getAttribute('aria-valuenow') || '50');
          if (e.key === 'ArrowLeft') { set(cur - 4); e.preventDefault(); }
          if (e.key === 'ArrowRight') { set(cur + 4); e.preventDefault(); }
          if (e.key === 'Home') { set(2); e.preventDefault(); }
          if (e.key === 'End') { set(98); e.preventDefault(); }
        });
      }

      set(50);
    });
  }

  /* ---------- FAQ ---------- */
  function initFAQ() {
    document.querySelectorAll('.faq__q').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var item = btn.closest('.faq__item');
        var open = item.classList.toggle('is-open');
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    });
  }

  /* ---------- contact form ----------------------------------------------
     Static hosting has no mail server, so the form composes a pre-filled
     email. To send server-side instead, point form.action at Formspree /
     a Vercel function and drop the preventDefault below.
     ---------------------------------------------------------------------- */
  function initForm() {
    var form = document.getElementById('contact-form');
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = new FormData(form);
      var lines = [];
      [['Name', 'name'], ['Email', 'email'], ['Business', 'business'],
       ['Country', 'country'], ['Service', 'service'], ['Budget', 'budget']]
        .forEach(function (p) {
          var v = (f.get(p[1]) || '').toString().trim();
          if (v) lines.push(p[0] + ': ' + v);
        });
      var msg = (f.get('message') || '').toString().trim();
      if (msg) lines.push('', msg);
      lines.push('', '—', 'Sent from smstudio site · ' + state.lang.toUpperCase() +
                 (state.country ? ' · ' + state.country : ''));

      var subject = 'New enquiry — ' + ((f.get('business') || f.get('name') || 'website').toString());
      var href = 'mailto:hello@smstudio.co?subject=' + encodeURIComponent(subject) +
                 '&body=' + encodeURIComponent(lines.join('\n'));

      var ok = document.querySelector('.form-ok');
      if (ok) { ok.classList.add('is-on'); ok.scrollIntoView({ behavior: 'smooth', block: 'center' }); }

      // A real anchor click opens the mail client more reliably than
      // assigning location.href, which some browsers block as a popup.
      var a = document.createElement('a');
      a.href = href;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
    });
  }

  /* ---------- boot ---------- */
  function boot() {
    detect();
    buildSelectors();
    render();
    initNav();
    initReveal();
    initPointer();
    initBA();
    initFAQ();
    initForm();
    refineFromServer();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
