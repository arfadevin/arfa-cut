/* Arfa Cut website behaviour. Settings live in /config.js - this file does not need editing. */
(function () {
  'use strict';
  var C = window.ARFA_CONFIG || {};
  var root = document.documentElement;
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var each = function (s, fn) { $$(s).forEach(fn); };

  /* ---------- content protection: no selection, long-press, drag or copy ---------- */
  var editable = function (el) { return !!(el && el.closest && el.closest('input,textarea,select,[contenteditable="true"],.copy-temp')); };
  document.addEventListener('contextmenu', function (e) { if (!editable(e.target)) e.preventDefault(); });
  document.addEventListener('dragstart', function (e) { if (!editable(e.target)) e.preventDefault(); });
  document.addEventListener('selectstart', function (e) { if (!editable(e.target)) e.preventDefault(); });
  document.addEventListener('copy', function (e) { if (!editable(e.target) && !editable(document.activeElement)) e.preventDefault(); });
  document.addEventListener('cut', function (e) { if (!editable(e.target)) e.preventDefault(); });
  document.addEventListener('keydown', function (e) {
    if (!(e.ctrlKey || e.metaKey)) return;
    var k = (e.key || '').toLowerCase();
    if ((k === 'c' || k === 'x' || k === 'a' || k === 's') && !editable(e.target)) e.preventDefault();
  });
  try { document.addEventListener('longpress', function (e) { if (!editable(e.target)) e.preventDefault(); }); } catch (err) {}

  /* ---------- in-site payment modal (never leaves arfacut.pages.dev) ---------- */
  var payModal = null, payFrame = null, payLoading = null, payLastFocus = null;
  function ensurePayModal() {
    if (payModal) return payModal;
    payModal = document.createElement('div');
    payModal.className = 'pay-modal';
    payModal.id = 'pay-modal';
    payModal.setAttribute('aria-hidden', 'true');
    payModal.innerHTML =
      '<div class="pay-backdrop" data-pay-close></div>' +
      '<div class="pay-dialog" role="dialog" aria-modal="true" aria-labelledby="pay-title">' +
        '<div class="pay-bar">' +
          '<span class="pay-lock" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg></span>' +
          '<span class="pay-title"><b id="pay-title">Arfa Cut checkout</b><span>Secure payment · arfacut.pages.dev</span></span>' +
          '<button class="pay-close" type="button" data-pay-close aria-label="Close payment"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>' +
        '</div>' +
        '<div class="pay-body">' +
          '<div class="pay-loading"><span class="pay-spin" aria-hidden="true"></span><b>Opening secure checkout…</b><span>Please wait, payment page load ho raha hai.</span></div>' +
          '<iframe class="pay-frame" title="Arfa Cut secure checkout" allow="payment; clipboard-write" referrerpolicy="no-referrer"></iframe>' +
        '</div>' +
      '</div>';
    document.body.appendChild(payModal);
    payFrame = $('.pay-frame', payModal);
    payLoading = $('.pay-loading', payModal);
    payFrame.addEventListener('load', function () {
      if (!payFrame.src || payFrame.src === 'about:blank') return;
      payFrame.classList.add('loaded');
      if (payLoading) payLoading.classList.add('hide');
    });
    payModal.addEventListener('click', function (e) {
      if (e.target.closest('[data-pay-close]')) closePay();
    });
    return payModal;
  }
  function openPay(url) {
    ensurePayModal();
    payLastFocus = document.activeElement;
    if (payLoading) payLoading.classList.remove('hide');
    payFrame.classList.remove('loaded');
    payFrame.src = url;
    payModal.classList.add('open');
    payModal.setAttribute('aria-hidden', 'false');
    root.classList.add('pay-open');
    var c = $('.pay-close', payModal);
    if (c) setTimeout(function () { c.focus(); }, 80);
  }
  function closePay() {
    if (!payModal) return;
    payModal.classList.remove('open');
    payModal.setAttribute('aria-hidden', 'true');
    root.classList.remove('pay-open');
    setTimeout(function () { if (payFrame && !payModal.classList.contains('open')) payFrame.src = 'about:blank'; }, 300);
    if (payLastFocus && payLastFocus.focus) payLastFocus.focus();
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && payModal && payModal.classList.contains('open')) { e.preventDefault(); closePay(); }
  });
  // every Buy Now button opens checkout right inside this site (no new tab / no leaving arfacut.pages.dev)
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('[data-buy]');
    if (!a) return;
    if (a.getAttribute('data-pending')) return;
    if (a.getAttribute('data-buy') === 'whatsapp') return; // WhatsApp is intentional external contact
    var onPayPage = /(^|\/)pay\.html?$/.test((location.pathname || '').toLowerCase());
    if (onPayPage) return; // pay.html already hosts the checkout
    var link = a.getAttribute('data-pay-link') || a.getAttribute('href') || '';
    if (!link || link === '#') return;
    // only intercept internal checkout (pay.html) or configured payment links
    var isInternalPay = /(^|\/)pay\.html?$/.test(link.split('?')[0].toLowerCase());
    var isGateway = /^https?:\/\//i.test(link);
    if (!isInternalPay && !isGateway) return;
    var openUrl = (a.getAttribute('data-pay-link') && /^https?:\/\//i.test(a.getAttribute('data-pay-link'))) ? a.getAttribute('data-pay-link') : link;
    e.preventDefault();
    e.stopPropagation();
    openPay(openUrl);
  }, true);

  /* ---------- toast ---------- */
  var toastEl, toastTimer;
  function toast(html, ms) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    toastEl.innerHTML = html;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, ms || 3800);
  }

  /* ---------- offer, price and countdown ---------- */
  var end = Date.parse(C.offerEndsAt || '');
  var offerPrice = Number(C.offerPrice) || 99;
  var regularPrice = Number(C.regularPrice) || 999;
  var inr = function (n) { return '\u20B9' + Number(n).toLocaleString('en-IN'); };
  var fmtDate = function (opts) {
    if (isNaN(end)) return '';
    try { return new Intl.DateTimeFormat('en-IN', Object.assign({ timeZone: 'Asia/Kolkata' }, opts)).format(end); }
    catch (e) { return new Date(end).toDateString(); }
  };
  var isOver = function () { return !isNaN(end) && Date.now() >= end; };
  var shownOver = null;

  function applyOffer() {
    var over = isOver();
    shownOver = over;
    root.classList.toggle('offer-over', over);
    root.classList.toggle('no-timer', isNaN(end));
    var price = over ? regularPrice : offerPrice;
    each('[data-price]', function (el) { el.textContent = inr(price); });
    each('[data-offer-price]', function (el) { el.textContent = inr(offerPrice); });
    each('[data-regular-price]', function (el) { el.textContent = inr(regularPrice); });
    each('[data-discount]', function (el) { el.textContent = Math.floor((1 - offerPrice / regularPrice) * 100) + '%'; });
    each('[data-savings]', function (el) { el.textContent = inr(regularPrice - offerPrice); });
    var full = fmtDate({ day: 'numeric', month: 'long', year: 'numeric' });
    var withTime = fmtDate({ day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
    if (full) {
      each('[data-offer-date]', function (el) { el.textContent = full; });
      each('[data-offer-datetime]', function (el) { el.textContent = withTime + ' IST'; });
    }
    var link = (over ? C.regularPaymentLink : C.paymentLink) || '';
    each('[data-buy]', function (a) {
      if (link) {
        // Keep checkout inside this site (modal on normal pages). /pay.html loads the gateway directly.
        var onPayPage = /(^|\/)pay\.html?$/.test((location.pathname || '').toLowerCase());
        a.setAttribute('href', onPayPage ? link : 'pay.html');
        a.setAttribute('data-pay-link', link);
        a.removeAttribute('data-pending');
        a.removeAttribute('target');
        a.removeAttribute('rel');
      } else {
        a.setAttribute('href', over ? 'contact.html' : 'pricing.html');
        a.setAttribute('data-pending', over ? 'over' : 'soon');
      }
    });
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function tick() {
    if (isNaN(end)) return;
    var left = end - Date.now();
    if (left <= 0) {
      if (shownOver === false) applyOffer();
      return;
    }
    var d = Math.floor(left / 864e5), h = Math.floor(left / 36e5) % 24,
      m = Math.floor(left / 6e4) % 60, s = Math.floor(left / 1e3) % 60;
    var parts = { d: d, h: pad(h), m: pad(m), s: pad(s) };
    each('[data-cd]', function (el) {
      var v = String(parts[el.getAttribute('data-cd')]);
      if (el.textContent !== v) el.textContent = v;
    });
    each('[data-cd-text]', function (el) {
      el.textContent = (d ? d + 'd ' : '') + pad(h) + 'h ' + pad(m) + 'm ' + pad(s) + 's';
    });
  }
  applyOffer();
  tick();
  setInterval(tick, 1000);

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-buy][data-pending="soon"]');
    if (!a) return;
    e.preventDefault();
    toast('The payment link is going live very soon. Please check back, or <a href="/contact">contact us</a>.');
  });

  /* ---------- contact details from config ---------- */
  var digits = String(C.whatsapp || '').replace(/\D/g, '');
  var contact = {
    name: C.businessName, email: C.supportEmail, whatsapp: digits, phone: C.phone,
    telegram: C.telegram, instagram: C.instagram,
    address: C.address, grievance: C.grievanceOfficer || C.businessName, city: C.jurisdictionCity
  };
  each('[data-contact]', function (el) {
    var key = el.getAttribute('data-contact'), v = contact[key];
    if (!v) { el.classList.add('is-empty'); return; }
    el.classList.remove('is-empty');
    if (key === 'telegram' || key === 'instagram') {
      el.textContent = String(v).replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
    } else {
      el.textContent = key === 'whatsapp' ? '+' + v : v;
    }
    if (el.tagName === 'A') {
      if (key === 'email') el.href = 'mailto:' + v;
      if (key === 'whatsapp') { el.href = 'https://wa.me/' + v; el.target = '_blank'; el.rel = 'noopener'; }
      if (key === 'phone') el.href = 'tel:' + String(v).replace(/[^\d+]/g, '');
      if (key === 'telegram' || key === 'instagram') { el.href = v; el.target = '_blank'; el.rel = 'noopener'; }
    }
  });
  each('[data-gateway]', function (el) { if (C.paymentProvider) el.textContent = C.paymentProvider; });
  var wa = $('.wa');
  if (wa && digits) {
    wa.href = 'https://wa.me/' + digits + '?text=' + encodeURIComponent('Hi, I have a question about Arfa Cut.');
    wa.hidden = false;
  }
  var tg = $('.tg');
  if (tg) {
    if (C.telegram) tg.href = C.telegram;
    else tg.hidden = true;
  }

  /* ---------- drawer ---------- */
  var drawer = $('.drawer'), overlay = $('.overlay'), lastFocus = null;
  function setMenu(open) {
    if (!drawer) return;
    root.classList.toggle('menu-open', open);
    drawer.setAttribute('aria-hidden', open ? 'false' : 'true');
    if ('inert' in drawer) drawer.inert = !open;
    each('[data-menu-open]', function (b) { b.setAttribute('aria-expanded', open ? 'true' : 'false'); });
    if (open) {
      lastFocus = document.activeElement;
      var close = $('[data-menu-close]', drawer);
      if (close) setTimeout(function () { close.focus(); }, 60);
    } else if (lastFocus && lastFocus.focus) {
      lastFocus.focus();
    }
  }
  if (drawer && 'inert' in drawer) drawer.inert = true;
  each('[data-menu-open]', function (b) { b.addEventListener('click', function () { setMenu(true); }); });
  each('[data-menu-close]', function (b) { b.addEventListener('click', function () { setMenu(false); }); });
  if (overlay) overlay.addEventListener('click', function () { setMenu(false); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && root.classList.contains('menu-open')) setMenu(false);
  });
  if (drawer) drawer.addEventListener('click', function (e) {
    var a = e.target.closest('a');
    if (a && a.getAttribute('href') === location.pathname) setMenu(false);
  });

  /* ---------- scroll: header, progress, back to top, buy bar ---------- */
  var header = $('.header'), progress = $('.progress'), toTop = $('.to-top'), buybar = $('.buybar'), footer = $('.footer');
  var queued = false;
  function onScroll() {
    queued = false;
    var y = window.scrollY, max = document.documentElement.scrollHeight - window.innerHeight;
    if (header) header.classList.toggle('scrolled', y > 10);
    if (progress) progress.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, y / max) : 0) + ')';
    if (toTop) toTop.classList.toggle('show', y > 700);
    if (buybar) {
      var nearFooter = footer && footer.getBoundingClientRect().top < window.innerHeight - 40;
      buybar.classList.toggle('show', y > 420 && !nearFooter);
    }
  }
  if (buybar) document.body.classList.add('has-buybar');
  window.addEventListener('scroll', function () { if (!queued) { queued = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();
  if (toTop) toTop.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }); });

  /* ---------- reveal on scroll (auto-tag every page) ---------- */
  var autoSelectors = [
    '.page-hero .crumbs', '.page-hero h1', '.page-hero p', '.page-hero .eyebrow',
    '.section-head', '.card', '.step', '.timeline>li', '.faq details', '.compare',
    '.specs tr', '.prose>h2', '.prose>h3', '.prose>p', '.prose>ul', '.prose>ol',
    '.prose>.note', '.prose>table', '.prompt', '.shots figure', '.reels figure',
    '.price-card', '.cta-band', '.form', '.contact-list', '.split>*', '.bento>*',
    '.grid>*', '.nf .code', '.nf h1', '.nf p', '.nf .hero-ctas', '.nf .btn'
  ];
  autoSelectors.forEach(function (sel) {
    $$(sel).forEach(function (el, i) {
      if (el.classList.contains('reveal') || el.closest('.reveal') || el.closest('.hero')) return;
      if (el.closest('.card') && !el.classList.contains('card')) return;
      el.classList.add('reveal');
      if (!el.style.getPropertyValue('--d')) el.style.setProperty('--d', (Math.min(i, 5) * 0.06).toFixed(2) + 's');
      if (el.matches('.shots figure, .reels figure, .split .phone, .compare, .price-card')) el.classList.add('reveal-zoom');
    });
  });
  var reveals = $$('.reveal');
  if ('IntersectionObserver' in window && !reduceMotion) {
    var ro = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); ro.unobserve(en.target); } });
    }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });
    reveals.forEach(function (el) { ro.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('in'); });
  }

  /* ---------- sample videos play only while visible ---------- */
  var autos = $$('video[data-autoplay]');
  if (autos.length) {
    if (reduceMotion || !('IntersectionObserver' in window)) {
      autos.forEach(function (v) { v.controls = true; });
    } else {
      var vo = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          var v = en.target;
          if (en.isIntersecting) { var p = v.play(); if (p && p.catch) p.catch(function (err) { if (err && err.name === 'NotAllowedError') v.controls = true; }); }
          else v.pause();
        });
      }, { threshold: 0.35 });
      autos.forEach(function (v) { vo.observe(v); });
    }
  }

  /* ---------- demo and setup video slots ---------- */
  function exists(url, type) {
    return fetch(url, { method: 'HEAD', cache: 'no-store' }).then(function (r) {
      return r.ok && (r.headers.get('content-type') || '').indexOf(type) === 0;
    }).catch(function () { return false; });
  }
  each('[data-video-slot]', function (slot) {
    var key = slot.getAttribute('data-video-slot');
    var title = key === 'setup' ? 'Arfa Cut setup video' : 'Arfa Cut demo video';
    var yt = C[key + 'YouTubeId'];
    if (yt) {
      var f = document.createElement('iframe');
      f.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(yt) + '?rel=0&playsinline=1';
      f.title = title;
      f.loading = 'lazy';
      f.allow = 'accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture';
      f.allowFullscreen = true;
      slot.textContent = '';
      slot.appendChild(f);
      return;
    }
    var src = '/videos/' + key + '.mp4';
    exists(src, 'video').then(function (ok) {
      if (!ok) return;
      var v = document.createElement('video');
      v.controls = true;
      v.playsInline = true;
      v.preload = 'metadata';
      v.setAttribute('aria-label', title);
      v.src = src + '#t=0.1';
      var poster = '/videos/' + key + '-poster.jpg';
      exists(poster, 'image').then(function (has) { if (has) { v.poster = poster; v.src = src; } });
      slot.textContent = '';
      slot.appendChild(v);
    });
  });

  /* ---------- lottie accents (loaded only when seen) ---------- */
  var lottieNodes = $$('[data-lottie]');
  var lottieLib = null;
  function loadLottie() {
    if (!lottieLib) {
      lottieLib = new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = '/assets/js/lottie_light.min.js';
        s.onload = function () { resolve(window.lottie); };
        s.onerror = reject;
        document.head.appendChild(s);
      });
    }
    return lottieLib;
  }
  // The preset animations use magenta, cyan and yellow as placeholders for brand colours.
  var BRAND = { '1,0,1': [0.91, 0.47, 0.98], '0,1,1': [0.72, 0.58, 1], '1,1,0': [0.99, 0.83, 0.3] };
  function recolour(node) {
    if (Array.isArray(node)) { node.forEach(recolour); return node; }
    if (node && typeof node === 'object') {
      if ((node.ty === 'fl' || node.ty === 'st') && node.c && Array.isArray(node.c.k)) {
        var key = node.c.k.slice(0, 3).join(',');
        if (BRAND[key]) node.c.k = BRAND[key].concat(1);
      }
      Object.keys(node).forEach(function (k) { recolour(node[k]); });
    }
    return node;
  }
  function playLottie(el) {
    var name = el.getAttribute('data-lottie');
    Promise.all([loadLottie(), fetch('/assets/lottie/' + name + '.json').then(function (r) { return r.json(); })])
      .then(function (res) {
        res[0].loadAnimation({ container: el, renderer: 'svg', loop: true, autoplay: true, animationData: recolour(res[1]) });
      }).catch(function () {});
  }
  if (lottieNodes.length && !reduceMotion && 'IntersectionObserver' in window) {
    var lo = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { lo.unobserve(en.target); playLottie(en.target); } });
    }, { rootMargin: '150px' });
    lottieNodes.forEach(function (el) { lo.observe(el); });
  }

  /* ---------- hero: typing example scripts and a gentle tilt ---------- */
  var typed = $('[data-typed]');
  if (typed && !reduceMotion) {
    var lines = JSON.parse(typed.getAttribute('data-typed'));
    var li = 0, ci = 0, back = false;
    var type = function () {
      var line = lines[li];
      ci += back ? -2 : 1;
      typed.textContent = line.slice(0, Math.max(0, ci));
      var wait = back ? 24 : 52;
      if (!back && ci >= line.length) { back = true; wait = 2300; }
      else if (back && ci <= 0) { back = false; li = (li + 1) % lines.length; wait = 400; }
      setTimeout(type, wait);
    };
    typed.textContent = '';
    setTimeout(type, 900);
  }
  var stage = $('.stage'), tilt = $('.tilt');
  if (stage && tilt && !reduceMotion && window.matchMedia('(pointer:fine)').matches) {
    stage.addEventListener('pointermove', function (e) {
      var r = stage.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      tilt.style.setProperty('--ry', (x * 14).toFixed(2) + 'deg');
      tilt.style.setProperty('--rx', (-y * 10).toFixed(2) + 'deg');
    });
    stage.addEventListener('pointerleave', function () { tilt.style.removeProperty('--ry'); tilt.style.removeProperty('--rx'); });
  }

  /* ---------- screenshot carousel arrows ---------- */
  each('[data-scroll]', function (btn) {
    btn.addEventListener('click', function () {
      var box = document.getElementById(btn.getAttribute('data-target'));
      if (box) box.scrollBy({ left: Number(btn.getAttribute('data-scroll')) * 266, behavior: reduceMotion ? 'auto' : 'smooth' });
    });
  });

  /* ---------- copy buttons ---------- */
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var t = document.createElement('textarea');
      t.value = text; t.className = 'copy-temp'; t.style.position = 'fixed'; t.style.left = '-9999px'; t.style.top = '0'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      var ok = document.execCommand('copy');
      t.remove();
      if (ok) resolve(); else reject();
    });
  }
  each('[data-copy]', function (btn) {
    btn.addEventListener('click', function () {
      var src = document.getElementById(btn.getAttribute('data-copy'));
      if (!src) return;
      copyText(src.textContent.trim()).then(function () { toast('Copied. Paste it into Arfa Cut.', 2200); })
        .catch(function () { toast('Select the text and copy it.', 2600); });
    });
  });

  /* ---------- contact form (opens Telegram or email; nothing is stored) ---------- */
  var form = $('#contact-form');
  if (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var via = (e.submitter && e.submitter.value) || 'telegram';
      var name = form.elements.name.value.trim(), topic = form.elements.topic.value,
        pay = form.elements.payment.value.trim(), msg = form.elements.message.value.trim();
      var text = 'Topic: ' + topic + '\nName: ' + name + (pay ? '\nPayment ID: ' + pay : '') + '\n\n' + msg;
      if (via === 'whatsapp') {
        if (!digits) { toast('WhatsApp support is not set up yet. Please try email.'); return; }
        window.open('https://wa.me/' + digits + '?text=' + encodeURIComponent(text), '_blank', 'noopener');
      } else if (via === 'telegram') {
        if (!C.telegram) { toast('Telegram support is not set up yet. Please try email.'); return; }
        copyText(text).then(function () { toast('Message copied. Paste it in Telegram to send.', 3600); }).catch(function () {});
        window.open(C.telegram, '_blank', 'noopener');
      } else {
        if (!C.supportEmail) { toast('The support email is not set up yet. Please try Telegram.'); return; }
        location.href = 'mailto:' + C.supportEmail + '?subject=' + encodeURIComponent('Arfa Cut: ' + topic) +
          '&body=' + encodeURIComponent(text);
      }
    });
  }

  /* ---------- ambient particles on every page ---------- */
  if (!reduceMotion) {
    var fx = document.createElement('div');
    fx.className = 'fx-layer';
    fx.setAttribute('aria-hidden', 'true');
    for (var pi = 0; pi < 18; pi++) {
      var dot = document.createElement('span');
      dot.className = 'fx-dot' + (pi % 4 === 0 ? ' spark' : '');
      dot.style.left = ((pi * 53) % 100) + '%';
      dot.style.setProperty('--s', (3 + (pi % 5) * 2) + 'px');
      dot.style.setProperty('--o', (0.22 + (pi % 4) * 0.12).toFixed(2));
      dot.style.setProperty('--t', (14 + (pi % 6) * 4) + 's');
      dot.style.setProperty('--dl', (-(pi * 2.3)).toFixed(1) + 's');
      dot.style.setProperty('--dx', ((pi % 2 ? 1 : -1) * (20 + pi * 6)) + 'px');
      fx.appendChild(dot);
    }
    document.body.appendChild(fx);
  }

  /* ---------- card spotlight follows pointer ---------- */
  document.addEventListener('pointermove', function (e) {
    var card = e.target && e.target.closest && e.target.closest('.card');
    if (!card) return;
    var r = card.getBoundingClientRect();
    card.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
    card.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
  }, { passive: true });

  /* ---------- button ripple ---------- */
  document.addEventListener('click', function (e) {
    if (reduceMotion) return;
    var b = e.target && e.target.closest && e.target.closest('.btn');
    if (!b) return;
    var r = b.getBoundingClientRect(), size = Math.max(r.width, r.height);
    var s = document.createElement('span');
    s.className = 'ripple';
    s.style.width = s.style.height = size + 'px';
    s.style.left = (e.clientX - r.left - size / 2) + 'px';
    s.style.top = (e.clientY - r.top - size / 2) + 'px';
    b.appendChild(s);
    setTimeout(function () { s.remove(); }, 650);
  });

  /* ---------- smooth page exit ---------- */
  document.addEventListener('click', function (e) {
    if (reduceMotion || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target && e.target.closest && e.target.closest('a');
    if (!a) return;
    var href = a.getAttribute('href');
    if (!href || href.charAt(0) === '#' || a.target === '_blank' || a.hasAttribute('download')) return;
    if (/^(mailto:|tel:|javascript:)/i.test(href)) return;
    if (a.origin && a.origin !== location.origin) return;
    e.preventDefault();
    root.classList.add('leaving');
    setTimeout(function () { location.href = a.href; }, 200);
  });
  window.addEventListener('pageshow', function () { root.classList.remove('leaving'); });
})();
