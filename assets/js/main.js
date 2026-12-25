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

  /* ---------- offer, price and rolling 24-hour urgency timer (loops forever) ---------- */
  var nextPrice = Number(C.nextPrice) || Number(C.regularPrice) || 599;
  var offerPrice = Number(C.offerPrice) || 599;
  var regularPrice = nextPrice;
  var urgencyMs = (Number(C.urgencyHours) || 24) * 3600000;
  var inr = function (n) { return '\u20B9' + Number(n).toLocaleString('en-IN'); };
  var loopKey = 'arfa_cut_price_rise_end';
  var end = 0;
  try { end = Number(localStorage.getItem(loopKey)) || 0; } catch (e) {}
  if (!end || end <= Date.now()) {
    end = Date.now() + urgencyMs;
    try { localStorage.setItem(loopKey, String(end)); } catch (e) {}
  }
  root.classList.add('loop-timer');
  root.classList.remove('offer-over');
  var shownOver = false;

  function applyOffer() {
    each('[data-price]', function (el) { el.textContent = inr(offerPrice); });
    each('[data-offer-price]', function (el) { el.textContent = inr(offerPrice); });
    each('[data-regular-price]', function (el) { el.textContent = inr(regularPrice); });
    each('[data-discount]', function (el) { el.textContent = Math.floor((1 - offerPrice / regularPrice) * 100) + '%'; });
    each('[data-savings]', function (el) { el.textContent = inr(regularPrice - offerPrice); });
    each('[data-offer-date]', function (el) { el.textContent = 'in ' + Math.round(urgencyMs / 3600000) + ' hours'; });

    var link = C.paymentLink || '';
    each('[data-buy]', function (a) {
      if (a.getAttribute('data-buy') === 'whatsapp') return;
      if (link) {
        a.setAttribute('href', link);
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener');
        a.removeAttribute('data-pending');
      } else {
        a.setAttribute('href', 'contact.html');
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener');
        a.setAttribute('data-pending', 'soon');
      }
    });
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function tick() {
    var left = end - Date.now();
    if (left <= 0) {
      // 24 hours are over - start the next 24-hour cycle (loop)
      end = Date.now() + urgencyMs;
      try { localStorage.setItem(loopKey, String(end)); } catch (e) {}
      left = end - Date.now();
    }
    var h = Math.floor(left / 36e5), m = Math.floor(left / 6e4) % 60, s = Math.floor(left / 1e3) % 60;
    var parts = { d: 0, h: pad(h), m: pad(m), s: pad(s) };
    each('[data-cd]', function (el) {
      var v = String(parts[el.getAttribute('data-cd')]);
      if (el.textContent !== v) el.textContent = v;
    });
    each('[data-cd-text]', function (el) {
      el.textContent = pad(h) + 'h ' + pad(m) + 'm ' + pad(s) + 's';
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
  var waMessage = C.whatsappMessage || 'Mai aapke website se aaya hu Arfa Cut se';
  var waLink = function (text) { return 'https://wa.me/' + digits + '?text=' + encodeURIComponent(text); };
  var waDisplay = function (n) { return /^91\d{10}$/.test(n) ? '+91 ' + n.slice(2, 7) + ' ' + n.slice(7) : '+' + n; };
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
      el.textContent = key === 'whatsapp' ? waDisplay(v) : v;
    }
    if (el.tagName === 'A') {
      if (key === 'email') el.href = 'mailto:' + v;
      if (key === 'whatsapp') { el.href = waLink(waMessage); el.target = '_blank'; el.rel = 'noopener'; }
      if (key === 'phone') el.href = 'tel:' + String(v).replace(/[^\d+]/g, '');
      if (key === 'telegram' || key === 'instagram') { el.href = v; el.target = '_blank'; el.rel = 'noopener'; }
    }
  });
  each('[data-gateway]', function (el) { if (C.paymentProvider) el.textContent = C.paymentProvider; });
  var wa = $('.wa');
  if (wa && digits) {
    wa.href = waLink(waMessage);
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

  /* ---------- home Demo button: remember to try sound on the demo page ---------- */
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('[data-demo-link]');
    if (!a) return;
    try { sessionStorage.setItem('arfa_demo_sound', '1'); } catch (err) {}
  }, true);

  /* ---------- full demo player with custom controls (no Chrome controls) ---------- */
  var demoPlayer = $('#demo-player');
  if (demoPlayer) {
    var stage = $('#demo-stage'), controls = $('#demo-controls');
    var centerBtn = $('#demo-center'), playBtn = $('#demo-play');
    var speedBtn = $('#demo-speed'), muteBtn = $('#demo-mute');
    var fsBtn = $('#demo-fullscreen'), seek = $('#demo-seek'), timeEl = $('#demo-time');
    var speeds = [1, 1.5, 2], speedIdx = 0, hideTimer = null, seekDrag = false;

    demoPlayer.controls = false;
    demoPlayer.controlsList = 'nodownload nofullscreen noremoteplayback';
    demoPlayer.disablePictureInPicture = true;
    demoPlayer.disableRemotePlayback = true;
    demoPlayer.setAttribute('controlslist', 'nodownload nofullscreen noremoteplayback');
    demoPlayer.setAttribute('disablepictureinpicture', '');
    demoPlayer.setAttribute('disableremoteplayback', '');

    function fmtTime(sec) {
      if (!isFinite(sec) || sec < 0) sec = 0;
      var m = Math.floor(sec / 60), s = Math.floor(sec % 60);
      return m + ':' + (s < 10 ? '0' : '') + s;
    }
    function syncUI() {
      var paused = demoPlayer.paused || demoPlayer.ended;
      if (stage) {
        stage.classList.toggle('is-paused', paused);
        stage.classList.toggle('is-muted', demoPlayer.muted || demoPlayer.volume === 0);
      }
      if (centerBtn) centerBtn.setAttribute('aria-label', paused ? 'Play' : 'Pause');
      if (playBtn) playBtn.setAttribute('aria-label', paused ? 'Play' : 'Pause');
      if (muteBtn) muteBtn.setAttribute('aria-label', (demoPlayer.muted || demoPlayer.volume === 0) ? 'Unmute' : 'Mute');
      if (speedBtn) {
        speedBtn.textContent = speeds[speedIdx] + 'x';
        speedBtn.classList.toggle('active', speeds[speedIdx] !== 1);
        speedBtn.setAttribute('aria-label', 'Playback speed ' + speeds[speedIdx] + 'x');
      }
      if (seek && !seekDrag && isFinite(demoPlayer.duration) && demoPlayer.duration > 0) {
        var pct = (demoPlayer.currentTime / demoPlayer.duration) * 100;
        seek.value = String(pct);
        seek.style.setProperty('--pct', pct + '%');
      }
      if (timeEl) timeEl.textContent = fmtTime(demoPlayer.currentTime) + ' / ' + fmtTime(demoPlayer.duration);
    }
    function showControls() {
      if (!controls) return;
      controls.classList.remove('hide');
      if (stage) stage.classList.remove('hide-cursor');
      clearTimeout(hideTimer);
      if (!demoPlayer.paused) {
        hideTimer = setTimeout(function () {
          controls.classList.add('hide');
          if (stage) stage.classList.add('hide-cursor');
        }, 3200);
      }
    }
    function togglePlay() {
      if (demoPlayer.paused || demoPlayer.ended) {
        var p = demoPlayer.play();
        if (p && p.catch) p.catch(function () {});
      } else demoPlayer.pause();
      showControls();
    }
    function cycleSpeed() {
      speedIdx = (speedIdx + 1) % speeds.length;
      demoPlayer.playbackRate = speeds[speedIdx];
      syncUI();
      showControls();
    }
    function toggleMute() {
      demoPlayer.muted = !demoPlayer.muted;
      if (!demoPlayer.muted && demoPlayer.volume === 0) demoPlayer.volume = 1;
      syncUI();
      showControls();
    }
    function toggleFullscreen() {
      var box = stage || demoPlayer;
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        var out = document.exitFullscreen || document.webkitExitFullscreen;
        if (out) out.call(document);
      } else {
        var go = box.requestFullscreen || box.webkitRequestFullscreen;
        if (go) go.call(box);
      }
    }
    if (centerBtn) centerBtn.addEventListener('click', function (e) { e.stopPropagation(); togglePlay(); });
    if (playBtn) playBtn.addEventListener('click', function (e) { e.stopPropagation(); togglePlay(); });
    if (speedBtn) speedBtn.addEventListener('click', function (e) { e.stopPropagation(); cycleSpeed(); });
    if (muteBtn) muteBtn.addEventListener('click', function (e) { e.stopPropagation(); toggleMute(); });
    if (fsBtn) fsBtn.addEventListener('click', function (e) { e.stopPropagation(); toggleFullscreen(); });
    if (stage) stage.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('.demo-bar')) return;
      togglePlay();
    });
    if (controls) {
      controls.addEventListener('click', function (e) { e.stopPropagation(); showControls(); });
    }
    if (seek) {
      seek.addEventListener('pointerdown', function () { seekDrag = true; });
      seek.addEventListener('input', function () {
        var pct = Number(seek.value) || 0;
        seek.style.setProperty('--pct', pct + '%');
        if (isFinite(demoPlayer.duration)) demoPlayer.currentTime = (pct / 100) * demoPlayer.duration;
        if (timeEl) timeEl.textContent = fmtTime(demoPlayer.currentTime) + ' / ' + fmtTime(demoPlayer.duration);
      });
      seek.addEventListener('pointerup', function () { seekDrag = false; });
      seek.addEventListener('change', function () { seekDrag = false; });
    }
    ['play', 'pause', 'ended', 'loadedmetadata', 'timeupdate', 'volumechange', 'ratechange', 'seeked'].forEach(function (ev) {
      demoPlayer.addEventListener(ev, syncUI);
    });
    ['click', 'touchstart', 'mousemove'].forEach(function (ev) {
      (stage || document).addEventListener(ev, showControls, { passive: true });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === ' ' || e.key === 'k') { e.preventDefault(); togglePlay(); }
      if (e.key === 'm') toggleMute();
      if (e.key === 'f') toggleFullscreen();
      if (e.key === 'ArrowRight') demoPlayer.currentTime = Math.min(demoPlayer.duration || 0, demoPlayer.currentTime + 5);
      if (e.key === 'ArrowLeft') demoPlayer.currentTime = Math.max(0, demoPlayer.currentTime - 5);
    });
    var wantSound = false;
    try { wantSound = sessionStorage.getItem('arfa_demo_sound') === '1'; } catch (err) {}
    demoPlayer.muted = !wantSound;
    demoPlayer.playbackRate = speeds[speedIdx];
    var auto = demoPlayer.play();
    if (auto && auto.catch) auto.catch(function () {
      // browsers block unmuted autoplay: start muted, user can unmute with our own button
      demoPlayer.muted = true;
      var p = demoPlayer.play();
      if (p && p.catch) p.catch(function () {});
      syncUI();
    });
    syncUI();
    showControls();
  }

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

  /* ---------- contact form (opens WhatsApp, Telegram or email; nothing is stored) ---------- */
  var form = $('#contact-form');
  if (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var via = (e.submitter && e.submitter.value) || 'whatsapp';
      var name = form.elements.name.value.trim(), topic = form.elements.topic.value,
        pay = form.elements.payment.value.trim(), msg = form.elements.message.value.trim();
      var text = 'Topic: ' + topic + '\nName: ' + name + (pay ? '\nPayment ID: ' + pay : '') + '\n\n' + msg;
      if (via === 'whatsapp') {
        if (!digits) { toast('WhatsApp support is not set up yet. Please try email.'); return; }
        window.open(waLink(waMessage + '\n\n' + text), '_blank', 'noopener');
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
