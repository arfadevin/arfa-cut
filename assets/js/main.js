/* ARFA CUT — minimal page behaviour */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* always open at the top of the page */
  try { history.scrollRestoration = 'manual'; } catch (e) {}
  var toTop = function () { window.scrollTo(0, 0); };
  toTop();
  window.addEventListener('load', toTop);
  window.addEventListener('pageshow', toTop);

  /* payment link from config.js */
  var cta = document.getElementById('cta');
  var link = (window.ARFA_CONFIG && window.ARFA_CONFIG.paymentLink) || '';
  if (cta && link) cta.setAttribute('href', link);

  /* replay the wordmark reveal on click or keyboard */
  function replay(target) {
    if (!target) return;
    var fresh = target.cloneNode(true);
    target.replaceWith(fresh);
    fresh.focus({ preventScroll: true });
  }
  document.addEventListener('click', function (e) {
    var mark = e.target.closest && e.target.closest('#mark');
    if (mark) replay(mark);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var mark = e.target.closest && e.target.closest('#mark');
    if (mark) { e.preventDefault(); replay(mark); }
  });

  /* subtle 3D tilt on the cards */
  if (!reduceMotion && window.matchMedia && window.matchMedia('(pointer:fine)').matches) {
    var cards = document.querySelectorAll('.card');
    Array.prototype.forEach.call(cards, function (card) {
      card.addEventListener('pointermove', function (e) {
        var r = card.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width - 0.5;
        var y = (e.clientY - r.top) / r.height - 0.5;
        card.style.setProperty('--rx', (-y * 8).toFixed(2) + 'deg');
        card.style.setProperty('--ry', (x * 8).toFixed(2) + 'deg');
      });
      card.addEventListener('pointerleave', function () {
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
      });
    });
  }
})();
