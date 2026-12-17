/* =========================================================================
   DigitalAdvero — putovanje kroz toranj od ekrana
   Skrolanje pokreće kameru: pogled odozgo (usluge kruže oko otvora) →
   ponor niz okno (spratovi 06 → 01) → doskok na DA znak, zid usluga →
   projekti se skidaju sa zida → vožnja uz zid (koraci rada 01 → 06) →
   izlaz iznad tornja i kontakt.
   ========================================================================= */
(function () {
  'use strict';

  var doc = document, root = doc.documentElement, body = doc.body;
  var CFG = window.DIGITALADVERO_CONFIG || {};
  var query = new URLSearchParams(location.search);
  var CAPTURE = query.has('capture');
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var Z = window.DAZoetrope;

  /* ---------------- pomoćne funkcije ---------------- */
  function $(s, c) { return (c || doc).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || doc).querySelectorAll(s)); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function damp(a, b, k, dt) { return lerp(a, b, 1 - Math.exp(-k * dt)); }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function eio(t) { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function eo3(t) { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); }
  function prog(v, a, b) { return b > a ? clamp((v - a) / (b - a), 0, 1) : (v >= b ? 1 : 0); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function absTop(el) { return el.getBoundingClientRect().top + window.scrollY; }
  function wrapPi(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var DEG = Math.PI / 180, TAU = Math.PI * 2;
  var CYL = Z ? Z.CYL : { R: 6, H: 96, step: TAU / 12, roomYaw: 0.35, dialOuter: 9, floorY: [15, 29, 43, 57, 71, 85] };
  var ORANGE = Z ? Z.ORANGE : [1, 0.353, 0.122];
  var ROOM = TAU + CYL.roomYaw;          // smjer kamere u sobi: pun krug tokom ponora + smjer zida usluga

  $$('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });
  body.classList.add('at-open');

  /* ---------------- dijeljenje teksta ---------------- */
  function splitChars(el, start) {
    var text = el.textContent, i = start || 0; el.textContent = '';
    text.split(/(\s+)/).forEach(function (part) {
      if (!part) return;
      if (/^\s+$/.test(part)) { el.appendChild(doc.createTextNode(' ')); return; }
      var w = doc.createElement('span'); w.className = 'word';
      Array.from(part).forEach(function (ch) { var s = doc.createElement('span'); s.className = 'char'; s.textContent = ch; s.style.setProperty('--i', i++); w.appendChild(s); });
      el.appendChild(w);
    });
    return i;
  }
  var ci = 0; $$('[data-split-chars]').forEach(function (el) { ci = splitChars(el, ci); });

  /* ---------------- sadržaj za 3D scenu (iz index.html) ---------------- */
  var servicesEl = $('[data-services]');
  var SERVICES = $$('[data-services] > li').map(function (li) { return { key: li.getAttribute('data-screen') || '', short: (li.getAttribute('data-short') || li.textContent).trim() }; });
  var STEPS = $$('[data-steps] > li').map(function (li) {
    var b = $('b', li), s = $('span', li);
    return { name: (b ? b.textContent : li.textContent).trim(), text: s ? s.textContent.trim() : '' };
  });
  var SLOGAN = servicesEl ? (servicesEl.getAttribute('data-slogan') || '') : '';

  /* ---------------- kontakt podaci (config.js) ---------------- */
  function digits(s) { return String(s || '').replace(/[^\d]/g, ''); }
  function safeUrl(u) { u = String(u || '').trim(); return /^https?:\/\//i.test(u) ? u : ''; }
  if (CFG.website) CFG.website = safeUrl(CFG.website);
  if (CFG.social) Object.keys(CFG.social).forEach(function (k) { CFG.social[k] = safeUrl(CFG.social[k]); });
  if (CFG.form && CFG.form.endpoint) CFG.form.endpoint = safeUrl(CFG.form.endpoint);
  var SOCIAL = {
    instagram: ['Instagram', '<svg viewBox="0 0 24 24"><path d="M12 7.3A4.7 4.7 0 1 0 16.7 12 4.7 4.7 0 0 0 12 7.3zm0 7.8A3.1 3.1 0 1 1 15.1 12 3.1 3.1 0 0 1 12 15.1zM17 5.9a1.1 1.1 0 1 0 1.1 1.1A1.1 1.1 0 0 0 17 5.9zM21 7.1a5.4 5.4 0 0 0-1.5-3.8A5.4 5.4 0 0 0 15.7 2C14.2 2 9.8 2 8.3 2a5.4 5.4 0 0 0-3.8 1.5A5.4 5.4 0 0 0 3 7.1C3 8.6 3 15.4 3 16.9a5.4 5.4 0 0 0 1.5 3.8A5.4 5.4 0 0 0 8.3 22c1.5.1 5.9.1 7.4 0a5.4 5.4 0 0 0 3.8-1.5 5.4 5.4 0 0 0 1.5-3.8c.1-1.5.1-8.3 0-9.6zm-2 11.5a3.1 3.1 0 0 1-1.8 1.8c-1.2.5-4.1.4-5.2.4s-4 .1-5.2-.4a3.1 3.1 0 0 1-1.8-1.8c-.5-1.2-.4-4.1-.4-5.4s-.1-4.2.4-5.4a3.1 3.1 0 0 1 1.8-1.8c1.2-.5 4.1-.4 5.2-.4s4-.1 5.2.4a3.1 3.1 0 0 1 1.8 1.8c.5 1.2.4 4.1.4 5.4s.1 4.2-.4 5.4z"/></svg>'],
    facebook: ['Facebook', '<svg viewBox="0 0 24 24"><path d="M14 8.5V6.6c0-.9.6-1.1 1-1.1h2.7V2h-3.7C10 2 9.6 4.9 9.6 6.6v1.9H7v3.7h2.6V22h4.4v-9.8h3l.4-3.7z"/></svg>'],
    linkedin: ['LinkedIn', '<svg viewBox="0 0 24 24"><path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9.5h4V21H3zM9.5 9.5h3.8v1.6h.1c.5-1 1.8-2 3.8-2 4 0 4.8 2.6 4.8 6V21h-4v-5.1c0-1.2 0-2.8-1.7-2.8s-2 1.3-2 2.7V21h-4z"/></svg>'],
    tiktok: ['TikTok', '<svg viewBox="0 0 24 24"><path d="M16.6 5.8A4.5 4.5 0 0 1 15.5 3h-3.2v12.5a2.6 2.6 0 1 1-2.6-2.6c.3 0 .5 0 .8.1V9.7a5.9 5.9 0 0 0-.8-.1 5.8 5.8 0 1 0 5.8 5.8V9.1a7.6 7.6 0 0 0 4.5 1.4V7.3a4.5 4.5 0 0 1-3.4-1.5z"/></svg>'],
    youtube: ['YouTube', '<svg viewBox="0 0 24 24"><path d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12a31 31 0 0 0 .5 4.8 3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8zM9.8 15.1V8.9l5.8 3.1z"/></svg>'],
    behance: ['Behance', '<svg viewBox="0 0 24 24"><path d="M8.2 11.4c.9-.4 1.5-1.2 1.5-2.4C9.7 6.6 8 6 6 6H0v12h6.2c2.3 0 4.5-1.1 4.5-3.7 0-1.6-.8-2.6-2.5-2.9zM2.7 8h2.6c1 0 1.9.3 1.9 1.4S6.5 11 5.6 11H2.7zm2.9 7.9H2.7v-3.2h3c1.2 0 2 .5 2 1.8s-.9 1.4-2.1 1.4zM20.4 7.1h-5.2V5.8h5.2zm1.3 6.6c0-2.6-1.5-4.7-4.2-4.7s-4.4 2-4.4 4.6 1.6 4.6 4.4 4.6c2.1 0 3.5-.9 4.1-2.9h-2.1c-.2.7-1.2 1.1-1.9 1.1-1.4 0-2.1-.8-2.1-2.2h6.2zm-6.2-1.1c.1-1.1.8-1.8 2-1.8s1.7.7 1.8 1.8z"/></svg>']
  };
  var items = [];
  if (CFG.email) items.push({ k: 'E-mail', label: CFG.email, href: 'mailto:' + CFG.email });
  if (CFG.phone) items.push({ k: 'Telefon', label: CFG.phone, href: 'tel:+' + digits(CFG.phone).replace(/^0+/, '') });
  if (CFG.whatsapp) items.push({ k: 'WhatsApp', label: '+' + digits(CFG.whatsapp), href: 'https://wa.me/' + digits(CFG.whatsapp), ext: true });
  if (CFG.viber) items.push({ k: 'Viber', label: '+' + digits(CFG.viber), href: 'viber://chat?number=%2B' + digits(CFG.viber) });
  if (CFG.location) items.push({ k: 'Lokacija', label: CFG.location });
  if (CFG.workingHours) items.push({ k: 'Radno vrijeme', label: CFG.workingHours });
  if (CFG.website) items.push({ k: 'Web', label: CFG.website.replace(/^https?:\/\//, '').replace(/\/$/, ''), href: CFG.website, ext: true });
  var socials = Object.keys(SOCIAL).filter(function (k) { return CFG.social && CFG.social[k]; });
  function linkHtml(it) { return it.href ? '<a href="' + esc(it.href) + '"' + (it.ext ? ' target="_blank" rel="noopener"' : '') + '>' + esc(it.label) + '</a>' : '<span>' + esc(it.label) + '</span>'; }
  var socialHtml = socials.map(function (k) { return '<a href="' + esc(CFG.social[k]) + '" target="_blank" rel="noopener" aria-label="' + SOCIAL[k][0] + '">' + SOCIAL[k][1] + '</a>'; }).join('');
  $$('[data-contact-list]').forEach(function (b) { b.innerHTML = items.map(function (it) { return '<div class="contact-item"><small>' + esc(it.k) + '</small>' + linkHtml(it) + '</div>'; }).join(''); });
  $$('[data-socials]').forEach(function (b) { b.innerHTML = socialHtml; });
  var inline = $('[data-contact-inline]');
  if (inline) inline.innerHTML = items.filter(function (it) { return it.href; }).slice(0, 3).map(linkHtml).join('') + (socialHtml ? '<span class="socials">' + socialHtml + '</span>' : '');
  if (!items.length && !socials.length && !CAPTURE && /^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)$/.test(location.hostname)) {
    var note = doc.createElement('div');
    note.setAttribute('style', 'position:fixed;left:16px;bottom:16px;z-index:150;max-width:330px;padding:12px 16px;border-radius:12px;background:#2a1405;border:1px solid #ff5a1f;color:#ffd9c7;font:500 13px/1.45 var(--sans)');
    note.textContent = 'Napomena (vidljivo samo lokalno): upišite svoje kontakt podatke i društvene mreže u assets/js/config.js.';
    body.appendChild(note);
  }

  /* ---------------- forma ---------------- */
  var form = $('[data-contact-form]');
  if (form) {
    var status = $('[data-form-status]', form);
    var setStatus = function (msg, type) { status.textContent = msg; status.className = 'form-status' + (type ? ' is-' + type : ''); };
    form.addEventListener('input', function (e) { var f = e.target.closest('.field'); if (f) f.classList.remove('is-invalid'); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var fd = new FormData(form), ok = true;
      ['ime', 'email', 'poruka'].forEach(function (n) {
        var input = form.elements[n], v = (input.value || '').trim();
        var bad = !v || (n === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v));
        input.closest('.field').classList.toggle('is-invalid', bad); if (bad) ok = false;
      });
      if (!ok) { setStatus('Popunite označena polja: ime, ispravan e-mail i poruku.', 'err'); return; }
      if (fd.get('_gotcha')) { setStatus('Hvala! Vaš upit je poslan.', 'ok'); form.reset(); return; }
      var lines = ['Ime i prezime: ' + fd.get('ime'), fd.get('firma') ? 'Firma: ' + fd.get('firma') : '', 'E-mail: ' + fd.get('email'),
        fd.get('telefon') ? 'Telefon: ' + fd.get('telefon') : '', fd.get('usluga') ? 'Usluga: ' + fd.get('usluga') : '', '', String(fd.get('poruka'))]
        .filter(function (l, i) { return l !== '' || i === 5; }).join('\n');
      var subject = 'Upit s portfolija' + (fd.get('usluga') ? ' — ' + fd.get('usluga') : '');
      var btn = $('button[type="submit"]', form);
      if (CFG.form && CFG.form.endpoint) {
        btn.disabled = true; setStatus('Šaljemo vaš upit…');
        fd.delete('_gotcha'); fd.append('_subject', subject);
        fetch(CFG.form.endpoint, { method: 'POST', body: fd, headers: { Accept: 'application/json' } })
          .then(function (r) { if (!r.ok) throw new Error(r.status); setStatus('Upit je poslan. Javit ćemo vam se uskoro.', 'ok'); form.reset(); })
          .catch(function () { setStatus('Upit nije poslan. Pokušajte ponovo ili nam pišite direktno na e-mail.', 'err'); })
          .then(function () { btn.disabled = false; });
      } else if (CFG.email) {
        location.href = 'mailto:' + CFG.email + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(lines);
        setStatus('Otvaramo vaš e-mail program s pripremljenom porukom. Samo kliknite Pošalji.', 'ok');
      } else if (CFG.whatsapp) {
        window.open('https://wa.me/' + digits(CFG.whatsapp) + '?text=' + encodeURIComponent(subject + '\n\n' + lines), '_blank', 'noopener');
        setStatus('Otvaramo WhatsApp s pripremljenom porukom.', 'ok');
      } else {
        setStatus('Slanje trenutno nije dostupno. Pokušajte ponovo kasnije.', 'err');
        console.warn('[DigitalAdvero] Forma nema odredište: postavite "email" ili "form.endpoint" u assets/js/config.js');
      }
    });
  }

  /* ---------------- projekti ---------------- */
  var wall = $('[data-wall]');
  var stageEl = $('.j-wall__stage');
  var projects = $$('[data-project]').map(function (el, i) {
    var accent = el.getAttribute('data-accent') || '#ff5a1f';
    el.style.setProperty('--accent', accent);
    var t = $('.project__title', el), title = t.textContent.trim();
    splitChars(t, 0);
    var meta = $('.project__meta', el);
    return { el: el, i: i, accent: accent, rgb: Z ? Z.hexToRgb(accent) : [1, 0.35, 0.12], title: title, cover: el.getAttribute('data-cover'), coverSm: el.getAttribute('data-cover-sm') || el.getAttribute('data-cover'),
      metaHTML: meta ? meta.innerHTML : '', isDemo: !!$('.badge', el), tpl: $('template.project__details', el) };
  });
  var N = projects.length;
  if (wall) wall.style.setProperty('--count', N);
  var idxList = $('[data-wall-index]'), idxSub = $('[data-index-projects]');
  var curEl = $('[data-wall-current]'), totEl = $('[data-wall-total]');
  if (totEl) totEl.textContent = String(N).padStart(2, '0');
  projects.forEach(function (p, i) {
    var li = doc.createElement('li');
    li.innerHTML = '<button type="button">' + esc(p.title) + '</button>';
    li.firstChild.addEventListener('click', function () { goToProject(i); });
    idxList.appendChild(li);
    var sli = doc.createElement('li');
    sli.innerHTML = '<a href="#' + esc(p.el.id) + '" data-project-link="' + i + '">' + esc(p.title) + '</a>';
    idxSub.appendChild(sli);
    var open = $('[data-project-open]', p.el); if (open) open.addEventListener('click', function () { openModal(i); });
  });

  /* ---------------- glatko skrolanje ---------------- */
  var lenis = null;
  if (!reduced && !CAPTURE && window.Lenis) {
    try { lenis = new window.Lenis({ duration: 1.3, easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); }, smoothWheel: true, touchMultiplier: 1.4 }); } catch (e) { lenis = null; }
  }
  function scrollToY(y, fast) {
    if (lenis) lenis.scrollTo(y, { duration: fast ? 1.2 : 2.4, force: true });
    else window.scrollTo({ top: y, behavior: reduced ? 'auto' : 'smooth' });
  }

  /* ---------------- mjerenja (granice faza) ---------------- */
  var openSec = $('#pocetak'), wallIntro = $('[data-land]'), endSec = $('#kontakt');
  var openTitle = $('[data-open-title]'), cue = $('[data-cue]'), endInner = $('[data-end]');
  var header = $('[data-header]');
  var L = {};
  // penjanje: blago ubrzanje na početku, pa ravnomjerno do vrha
  var RISE_A = 0.14, RISE_K = 1 / (1 - RISE_A / 2);
  function riseEase(s) { return s < RISE_A ? RISE_K * s * s / (2 * RISE_A) : RISE_K * (s - RISE_A / 2); }
  var ROOM_Y = 3.0, ROOM_PITCH = -6;     // kamera u sobi: visina i blagi pogled naviše (zid usluga i projekti)
  var RISE_Y0 = ROOM_Y, RISE_Y1 = CYL.H - 2.4;
  function riseInv(f) { return f < RISE_K * RISE_A / 2 ? Math.sqrt(2 * RISE_A * f / RISE_K) : f / RISE_K + RISE_A / 2; }
  function hermite(t, m0, m1) { var t2 = t * t, t3 = t2 * t; return (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) + (t3 - t2) * m1; }
  function measure() {
    L.vw = window.innerWidth; L.vh = window.innerHeight;
    var vh = L.vh;
    L.A0 = absTop(openSec); L.A1 = L.A0 + openSec.offsetHeight - vh;
    L.C0 = absTop(wallIntro); L.D0 = wall ? absTop(wall) : L.C0 + vh;
    L.D1 = L.D0 + (wall ? wall.offsetHeight : vh) - vh;
    L.E1 = absTop(endSec);
    L.F1 = L.E1 + vh * 0.95;
    // kamera iznad tornja: vanjski prsten s uslugama staje u kadar
    L.fov = L.vw < L.vh ? 62 : 55;
    L.fovRoom = L.vw < L.vh ? 76 : 68;
    L.fovRise = L.vw < L.vh ? 78 : 66;
    var t = Math.tan(L.fov * DEG / 2), a = L.vw / L.vh, RD = CYL.dialOuter + 0.35;
    L.c0 = Math.max(RD / (0.93 * t), RD / (0.97 * t * a));
    L.c1 = L.c0 * 1.12;
    // kraj: toranj se pomjera udesno (desktop) ili prema gore (mobitel) da tekst za kontakt ima mjesta
    L.endPan = L.vw >= 860 ? -0.3 : 0;
    L.endTilt = L.vw < 860 ? 0.26 : 0;
    // brzine faza: ponor bez kočenja (A → B → doskok), penjanje koje se nastavlja u izlaz (E → F)
    var H = CYL.H;
    var sA = 2 * (L.c0 + 5) / Math.max(1, L.A1 - L.A0), sB = (H - 14) / Math.max(1, L.C0 - L.A1);
    L.m0 = clamp(sA / sB, 0.4, 2.6);
    L.rl = clamp(6.4 / sB / Math.max(1, L.D0 - L.C0), 0.12, 0.45);
    var sE = (RISE_Y1 - RISE_Y0) * RISE_K / Math.max(1, L.E1 - L.D1);
    L.j0 = clamp(sE * (L.F1 - L.E1) / (L.c1 + (H - RISE_Y1)), 0.3, 2.9);
    // sprat 01 na visini očiju (za "Kako radimo" u indeksu)
    var y1 = CYL.floorY[0] - 0.4, lo = 0, hi = 1;
    for (var it = 0; it < 40; it++) { var mid = (lo + hi) / 2; if (lerp(RISE_Y0, RISE_Y1, riseEase(mid)) < y1) lo = mid; else hi = mid; }
    L.firstFloor = L.D1 + (lo + hi) / 2 * (L.E1 - L.D1);
    // položaji događaja (za usklađivanje videa s muzikom)
    var seg = 1 / Math.max(1, N), span = L.D1 - L.D0;
    lo = 0; hi = 1; var target = (H - RISE_Y1) / (L.c1 + H - RISE_Y1);
    for (var it2 = 0; it2 < 40; it2++) { var m2 = (lo + hi) / 2; if (hermite(m2, L.j0, 0) < target) lo = m2; else hi = m2; }
    L.ev = {
      plunge: L.A0 + Math.sqrt(L.c0 / (L.c0 + 5)) * (L.A1 - L.A0),
      land: L.C0 + L.rl * (L.D0 - L.C0),
      pop: L.D0 + (-0.02 + 0.5 * (seg * 0.55 + 0.02)) * span,
      switches: projects.slice(1).map(function (p, k) { return L.D0 + (k + 1) * seg * span; }),
      slot: L.D0 + (1 - seg * 0.25) * span,
      launch: L.D1,
      floors: L.firstFloor,
      exit: L.E1 + (lo + hi) / 2 * (L.F1 - L.E1)
    };
    // vožnja uz zid: na uskom ekranu kamera stoji dalje od zida i klizi bočno duž teksta sprata koji prolazi
    var portrait = L.vw < L.vh;
    L.riseBack = portrait ? 4.0 : 1.2;
    L.riseDelta = portrait ? 6.0 : 3.6;
    L.sweep = CYL.floorY.map(function () { return 0; }); L.sweep0 = 0;
    if (stage) {
      stage.resize();
      var phi = Math.atan(Math.tan(L.fovRise * DEG / 2) * L.vw / L.vh), b = L.riseBack, sp = Math.sin(phi);
      var tt = b * Math.cos(phi) + Math.sqrt(CYL.R * CYL.R - b * b * sp * sp);
      var arc = 2 * Math.atan2(tt * sp, -b + tt * Math.cos(phi));          // vidljivi luk zida (radijani)
      L.sweep = CYL.floorY.map(function (fy, fi) { return Math.max(0, stage.bandSpan(fi + 1) - 0.78 * arc); });
      L.sweep0 = riseSweep(RISE_Y0);
      // tekst svakog sprata stoji ispred kamere u trenutku kad je kamera u visini sprata
      CYL.floorY.forEach(function (fy, fi) {
        var y = fy - FLOOR_EYE, s0 = riseInv((y - RISE_Y0) / (RISE_Y1 - RISE_Y0));
        stage.alignBand(fi + 1, riseYaw(s0, y));
      });
      stage.alignBand(0, ROOM);
    }
    L.sweepEnd = riseSweep(RISE_Y1) - L.sweep0;
  }
  var FLOOR_EYE = 0.6;
  function riseSweep(y) {
    var o = 0;
    for (var i = 0; i < CYL.floorY.length; i++) o += L.sweep[i] * (smooth((y - (CYL.floorY[i] - FLOOR_EYE - L.riseDelta)) / (2 * L.riseDelta)) - 0.5);
    return o;
  }
  function riseYaw(s, y) { return ROOM + (N - 1) * 0.42 + 0.9 * s + riseSweep(y) - L.sweep0; }

  /* ---------------- 3D scena ---------------- */
  var stage = null, canvas = $('[data-zoe]');
  // bez WebGL-a stranica prelazi u običan raspored (sav tekst vidljiv)
  function noWebgl() {
    root.classList.remove('x3d'); root.classList.add('no-webgl'); stage = null;
    [openTitle, cue, endInner, card].forEach(function (el) { if (el) el.removeAttribute('style'); });
    if (started) measure();
  }
  function initStage() {
    if (!canvas || !Z || !Z.supported()) { noWebgl(); return; }
    try {
      var opts = { preserve: CAPTURE, onLost: noWebgl, services: SERVICES, steps: STEPS, slogan: SLOGAN, motion: !reduced };
      if (CAPTURE) { opts.maxDpr = parseFloat(query.get('dpr')) || undefined; opts.atlas = parseInt(query.get('atlas'), 10) || undefined; opts.dust = parseInt(query.get('dust'), 10) || undefined; }
      stage = Z.create(canvas, opts);
    } catch (e) { console.warn('[DigitalAdvero] 3D scena nije pokrenuta:', e && e.message); stage = null; noWebgl(); return; }
    var urls = projects.map(function (p) { return p.coverSm; });
    projects.forEach(function (p) { if (p.tpl) $$('img', p.tpl.content).forEach(function (img, k) { if (k > 0 && !img.classList.contains('is-phone')) urls.push(img.getAttribute('src')); }); });
    stage.imagesReady = stage.loadImages(urls);
  }

  /* ---------------- kartica koja se skida sa zida ---------------- */
  var card = $('[data-zcard]'), cardImg = $('[data-zcard-img]'), strips = $('[data-zcard-strips]');
  var STRIPS = 12, stripEls = [];
  for (var s = 0; s < STRIPS; s++) { var st = doc.createElement('i'); strips.appendChild(st); stripEls.push(st); }
  var cardShown = -1, stripTimer = null, srcPanel = -1, retPanel = -1;
  function coverFor(p) { return (L.vw < 860 ? p.coverSm : p.cover); }
  function cardRect() {
    var vw = L.vw, vh = L.vh, mobile = vw < 860;
    var w = mobile ? vw * 0.86 : Math.min(vw * 0.4, 820), h = w / 1.6;
    return { x: (vw - w) / 2, y: mobile ? vh * 0.15 : vh * 0.11, w: w, h: h };
  }
  function quadMatrix(w, h, q) {
    var x0 = q[0][0], y0 = q[0][1], x1 = q[1][0], y1 = q[1][1], x2 = q[2][0], y2 = q[2][1], x3 = q[3][0], y3 = q[3][1];
    var dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    var den = dx1 * dy2 - dx2 * dy1, g = 0, hh = 0;
    if (Math.abs(den) > 1e-9) { g = (dx3 * dy2 - dx2 * dy3) / den; hh = (dx1 * dy3 - dx3 * dy1) / den; }
    var a = x1 - x0 + g * x1, b = x3 - x0 + hh * x3, d = y1 - y0 + g * y1, e = y3 - y0 + hh * y3;
    return 'matrix3d(' + [a / w, d / w, 0, g / w, b / h, e / h, 0, hh / h, 0, 0, 1, 0, x0, y0, 0, 1].map(function (v) { return +v.toFixed(6); }).join(',') + ')';
  }
  function showOnCard(i, animate) {
    if (i === cardShown) return;
    var url = coverFor(projects[i]);
    card.style.setProperty('--accent', projects[i].accent);
    if (!animate || cardShown < 0) { cardImg.style.backgroundImage = 'url("' + url + '")'; cardShown = i; return; }
    cardShown = i;
    var r = cardRect();
    clearTimeout(stripTimer);
    strips.classList.remove('is-run');
    stripEls.forEach(function (el, k) {
      el.style.transition = 'none';
      el.style.backgroundImage = 'url("' + url + '")';
      el.style.backgroundSize = r.w + 'px ' + r.h + 'px';
      el.style.backgroundPosition = (-k * r.w / STRIPS) + 'px 0';
    });
    void strips.offsetWidth;
    stripEls.forEach(function (el, k) { el.style.transition = ''; el.style.transitionDelay = (((k * 7) % STRIPS) * 26) + 'ms'; });
    strips.classList.add('is-run');
    stripTimer = setTimeout(function () {
      cardImg.style.backgroundImage = 'url("' + url + '")';
      stripEls.forEach(function (el) { el.style.transition = 'none'; });
      strips.classList.remove('is-run');
      void strips.offsetWidth;
      stripEls.forEach(function (el) { el.style.transition = ''; });
    }, 820);
  }

  /* ---------------- aktivni projekat ---------------- */
  var active = -1, leaveT = null;
  function setProject(i) {
    if (i === active) return;
    var prev = active; active = i;
    projects.forEach(function (p, j) {
      p.el.classList.toggle('is-active', j === i);
      p.el.classList.toggle('is-leaving', j === prev);
    });
    clearTimeout(leaveT);
    leaveT = setTimeout(function () { projects.forEach(function (p, j) { if (j !== active) p.el.classList.remove('is-leaving'); }); }, 900);
    $$('button', idxList).forEach(function (b, j) { b.classList.toggle('is-active', j === i); });
    if (curEl) curEl.textContent = String(i + 1).padStart(2, '0');
    if (prev >= 0 && cardOut > 0.5) { hit(0.55, 0.24, -6, projects[i].rgb, 0, 1.0); glitchCard(); }
    showOnCard(i, cardOut > 0.5);
  }
  var glitchT = null;
  function glitchCard() {
    if (!MOTION) return;
    card.classList.remove('is-glitch'); void card.offsetWidth; card.classList.add('is-glitch');
    clearTimeout(glitchT); glitchT = setTimeout(function () { card.classList.remove('is-glitch'); }, 520);
  }
  function goToProject(i) { scrollToY(L.D0 + (L.D1 - L.D0) * ((i + 0.5) / N)); }

  /* ---------------- modali ---------------- */
  var modal = $('[data-modal]'), cmodal = $('[data-contact-modal]'), modalIndex = 0, lastFocus = null;
  function lockScroll(on) { if (lenis) { if (on) lenis.stop(); else lenis.start(); } else root.style.overflow = on ? 'hidden' : ''; }
  function showModal(m) { lastFocus = doc.activeElement; m.hidden = false; requestAnimationFrame(function () { requestAnimationFrame(function () { m.classList.add('is-open'); }); }); lockScroll(true); setTimeout(function () { var c = $('.modal__close', m); if (c) c.focus({ preventScroll: true }); }, 60); }
  function hideModal(m, instant) { if (!m || m.hidden) return; m.classList.remove('is-open'); lockScroll(false); setTimeout(function () { m.hidden = true; }, instant ? 0 : 420); if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }); }
  function fillModal(i) {
    var p = projects[i]; modalIndex = i;
    modal.style.setProperty('--accent', p.accent);
    $('[data-modal-title]', modal).textContent = p.title;
    $('[data-modal-meta]', modal).innerHTML = p.metaHTML;
    var c = $('[data-modal-content]', modal); c.innerHTML = '';
    if (p.tpl) c.appendChild(p.tpl.content.cloneNode(true));
    $('[data-modal-demo]', modal).hidden = !p.isDemo;
    var like = $('[data-contact-open]', modal); if (like) like.setAttribute('data-interest', p.title);
    $('.modal__panel', modal).scrollTop = 0;
  }
  function openModal(i) { fillModal(i); showModal(modal); }
  function openContact(interest) {
    if (interest && form && !form.elements.poruka.value) form.elements.poruka.value = 'Zanima me projekat sličan konceptu „' + interest + '“.';
    showModal(cmodal);
  }
  $$('[data-modal-close]', modal).forEach(function (b) { b.addEventListener('click', function () { hideModal(modal); }); });
  $$('[data-contact-close]', cmodal).forEach(function (b) { b.addEventListener('click', function () { hideModal(cmodal); }); });
  $('[data-modal-prev]', modal).addEventListener('click', function () { fillModal((modalIndex - 1 + N) % N); });
  $('[data-modal-next]', modal).addEventListener('click', function () { fillModal((modalIndex + 1) % N); });
  doc.addEventListener('click', function (e) {
    var b = e.target.closest('[data-contact-open]');
    if (b) { e.preventDefault(); if (!modal.hidden) hideModal(modal, true); if (body.classList.contains('index-open')) toggleIndex(false); openContact(b.getAttribute('data-interest')); }
  });
  card.addEventListener('click', function () { if (active >= 0) openModal(active); });
  doc.addEventListener('keydown', function (e) {
    var m = !modal.hidden ? modal : (!cmodal.hidden ? cmodal : null);
    if (e.key === 'Escape') { if (m) hideModal(m); else if (body.classList.contains('index-open')) toggleIndex(false); return; }
    if (!m) return;
    if (m === modal && e.key === 'ArrowRight') fillModal((modalIndex + 1) % N);
    if (m === modal && e.key === 'ArrowLeft') fillModal((modalIndex - 1 + N) % N);
    if (e.key === 'Tab') {
      var f = $$('button, a[href], input, select, textarea', m).filter(function (el) { return el.offsetParent !== null && !el.disabled; });
      if (!f.length) return;
      if (e.shiftKey && doc.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && doc.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });

  /* ---------------- indeks i navigacija ---------------- */
  var idxBtn = $('[data-index-toggle]'), idxPanel = $('[data-index-panel]'), idxLabel = $('[data-index-label]') || idxBtn;
  function toggleIndex(open) {
    open = open === undefined ? !body.classList.contains('index-open') : open;
    body.classList.toggle('index-open', open); root.classList.toggle('index-open', open);
    idxBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    idxPanel.setAttribute('aria-hidden', open ? 'false' : 'true');
    idxLabel.textContent = open ? 'Zatvori' : 'Indeks';
    if (lenis) { if (open) lenis.stop(); else lenis.start(); }
  }
  idxBtn.addEventListener('click', function () { toggleIndex(); });
  function targetFor(id) {
    if (root.classList.contains('no-webgl')) { var el0 = doc.getElementById(id); return el0 ? absTop(el0) : null; }
    if (id === 'pocetak' || id === 'o-nama') return 0;
    if (id === 'kontakt') return L.F1 + L.vh * 0.1;
    if (id === 'usluge') return L.C0 + (L.D0 - L.C0) * 0.98;
    if (id === 'projekti') return L.D0 + (L.D1 - L.D0) * (0.5 / N);
    if (id === 'proces' || id === 'zasto') return L.firstFloor;
    var pi = projects.findIndex(function (p) { return p.el.id === id; });
    if (pi >= 0) return L.D0 + (L.D1 - L.D0) * ((pi + 0.5) / N);
    var el = doc.getElementById(id);
    return el ? absTop(el) : null;
  }
  doc.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]'); if (!a) return;
    var id = a.getAttribute('href').slice(1), y = targetFor(id);
    if (y === null) return;
    e.preventDefault();
    if (body.classList.contains('index-open')) toggleIndex(false);
    scrollToY(y);
  });

  /* ---------------- kamera: putanja po skrolu ---------------- */
  var cam = { drift: 0, projSmooth: 0, projVel: 0 };
  var cardOut = 0, started = false, last = 0;
  // yawB: okret vođen skrolom; driftW: koliko spori "plutajući" okret utiče na kadar
  function cameraAt(sy, dt) {
    var H = CYL.H, pitch = 90 * DEG, back = 0, y, yawB, wallW = 0, fov = L.fov, driftW = 1, spin = 0, pan = 0;
    var yawRoom = ROOM + cam.projSmooth * 0.42, yawEnd = ROOM + (N - 1) * 0.42;
    if (sy <= L.A1) { var d = prog(sy, L.A0, L.A1); y = H + L.c0 - (L.c0 + 5) * d * d; yawB = 0.6 * d * d; spin = yawB; }
    else if (sy <= L.C0) { var q = prog(sy, L.A1, L.C0); y = (H - 5) - (H - 14) * hermite(q, L.m0, 1); yawB = 0.6 + (TAU - 0.6) * (0.3 * q + 0.7 * eio(q)); spin = yawB; }
    else if (sy <= L.D0) {
      // pad bez kočenja do dna, tvrdi doskok, pa nagli zaokret kamere prema zidu usluga
      var r = prog(sy, L.C0, L.D0), settle = L.rl + 0.36, up = prog(r, L.rl, settle), e = eio(up);
      y = r < L.rl ? lerp(9, 2.6, r / L.rl) : lerp(2.6, ROOM_Y, e);
      pitch = lerp(90, ROOM_PITCH, eio(prog(r, L.rl * 0.9, L.rl + 0.26))) * DEG;
      back = 3.6 * e; yawB = TAU + CYL.roomYaw * eio(prog(r, 0, settle)); wallW = up; fov = lerp(L.fov, L.fovRoom, e);
      driftW = 1 - eio(prog(r, 0, settle));
    }
    else if (sy <= L.D1) { y = ROOM_Y; pitch = ROOM_PITCH * DEG; back = 3.6; yawB = yawRoom; wallW = 1; fov = L.fovRoom; driftW = 0; }
    else if (sy <= L.E1) {
      // vožnja uz zid: kamera gleda u zid i penje se pored spratova 01 → 06
      var s = prog(sy, L.D1, L.E1), k = eio(s / 0.16);
      pitch = lerp(ROOM_PITCH, -4, k) * DEG; back = lerp(3.6, L.riseBack, k);
      y = lerp(RISE_Y0, RISE_Y1, riseEase(s));
      yawB = riseYaw(s, y); fov = lerp(L.fovRoom, L.fovRise, k); driftW = 0;
    }
    else {
      // izlaz: kamera prelazi vrh tornja i spušta pogled u okno
      var f = prog(sy, L.E1, L.F1), g = eio(prog(f, 0, 0.78));
      y = lerp(RISE_Y1, H + L.c1, hermite(f, L.j0, 0));
      pitch = lerp(-4, 90, g) * DEG + L.endTilt * g; back = lerp(L.riseBack, 0, g); pan = L.endPan * g;
      yawB = yawEnd + 0.9 + L.sweepEnd + 0.5 * f; fov = lerp(L.fovRise, L.fov, g); driftW = eio(f);
    }
    if (!reduced && driftW > 0) cam.drift += dt * 0.035;
    var yaw = yawB + Math.sin(cam.drift) * 0.4 * driftW;     // spori, ograničeni zanos kamere dok se ne skrola
    return { x: -back * Math.sin(yaw), y: y, z: back * Math.cos(yaw), yaw: yaw, pitch: pitch, pan: pan, fov: fov, wallW: wallW, spin: spin };
  }

  /* ---------------- akcija: udari, trešnja kamere, brzina ---------------- */
  var MOTION = !reduced;
  var act = { kick: 0, flash: 0, flashCol: ORANGE, fovK: 0, fovV: 0, dip: 0, dipV: 0, glitch: 0, speed: 0,
    vel: [0, 0, 0], yawRate: 0, pitchRate: 0, prev: null, ev: null, spill: ORANGE.slice(), spillAmt: 0 };
  // kick: trešnja, flash: bljesak, fovPunch: udar zuma (°), dip: propadanje kamere (jedinice), glitch: digitalni kvar slike
  function hit(kick, flash, fovPunch, col, dip, glitch) {
    if (!MOTION || !started) return;
    act.kick = Math.max(act.kick, kick);
    if (flash >= act.flash * 0.6) act.flashCol = col || ORANGE;
    act.flash = Math.max(act.flash, flash);
    act.fovV += (fovPunch || 0) * 24;
    act.dipV += (dip || 0) * 14;
    act.glitch = Math.max(act.glitch, glitch || 0);
  }
  function nz(t, s) { return Math.sin(t + s) * 0.5 + Math.sin(t * 1.73 + s * 1.3) * 0.3 + Math.sin(t * 2.71 + s * 2.1) * 0.2; }

  function events(sy, c) {
    var H = CYL.H, ev = { sy: sy, y: c.y, r: prog(sy, L.C0, L.D0), card: cardOut }, p = act.ev;
    act.ev = ev;
    if (!p) return;
    var accent = active >= 0 ? projects[active].rgb : ORANGE;
    if ((p.y > H) !== (c.y > H)) {
      if (sy < L.C0) { if (c.y <= H) hit(0.8, 0.34, 9, ORANGE, 0, 0.5); else hit(0.35, 0.12, -4, ORANGE, 0, 0.3); }   // poniranje u okno / povratak
      else if (sy > L.D1) { if (c.y > H) hit(0.85, 0.5, 12, ORANGE, 0, 0.6); else hit(0.4, 0.15, -5, ORANGE, 0, 0.3); } // izlaz iz okna / povratak
    }
    // prolazak pored sprata: kratak otkucaj (odbrojavanje na putu dolje, koraci na putu gore)
    for (var fi = 0; fi < CYL.floorY.length; fi++) {
      var fy = CYL.floorY[fi];
      if ((p.y > fy) !== (c.y > fy) && Math.abs(p.y - c.y) < 8) hit(0.22, 0.09, c.y < p.y ? 3 : -2, ORANGE, 0, 0.18);
    }
    if (p.r < L.rl && ev.r >= L.rl) hit(1.0, 0.36, -8, ORANGE, -0.42, 0.45);             // tvrdi doskok na DA znak
    else if (p.r >= L.rl && ev.r < L.rl) hit(0.4, 0.12, 5, ORANGE, 0, 0.2);
    if (p.card < 0.5 && cardOut >= 0.5) { hit(0.5, 0.22, -6, accent, 0, 0.8); glitchCard(); } // kartica se skida sa zida
    if (p.card >= 0.5 && cardOut < 0.5) hit(0.55, 0.16, 5, accent, -0.12, 0.5);          // kartica se vraća na zid
    if ((p.sy < L.D1) !== (sy < L.D1)) hit(0.45, 0.1, 5, ORANGE, 0, 0.25);                 // polazak uz zid / povratak u sobu
  }

  /* ---------------- glavna petlja ---------------- */
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; last = now;
    if (lenis) lenis.raf(now);
    if (!started || !stage) return;          // bez 3D scene stranica je običan dokument
    var sy = window.scrollY, vh = L.vh, vw = L.vw, t = now / 1000;

    // projekti: aktivni indeks
    var wp = (sy - L.D0) / Math.max(1, L.D1 - L.D0);
    var idx = clamp(Math.floor(clamp(wp, 0, 0.9999) * N), 0, N - 1);
    if (sy < L.D0) idx = 0; else if (sy > L.D1) idx = N - 1;
    setProject(idx);
    // opruga okreta sobe: brzi "whip pan" s blagim prebačajem
    if (MOTION) { cam.projVel += ((idx - cam.projSmooth) * 90 - cam.projVel * 13) * dt; cam.projSmooth += cam.projVel * dt; }
    else cam.projSmooth = idx;

    // kamera (osnovna putanja)
    var c = cameraAt(sy, dt);

    // kartica: izlazi sa zida na početku zida, vraća se na kraju
    var seg = 1 / N, popIn = eio(prog(wp, -0.02, seg * 0.55)), popOut = eio(prog(wp, 1 - seg * 0.5, 1.0));
    cardOut = popIn * (1 - popOut);

    // udari i dinamika
    if (Z) events(sy, c);
    act.kick *= Math.exp(-dt * 3.6); act.flash *= Math.exp(-dt * 6); act.glitch *= Math.exp(-dt * 6.5);
    act.fovV += (-act.fovK * 120 - act.fovV * 14) * dt; act.fovK += act.fovV * dt;
    act.dipV += (-act.dip * 60 - act.dipV * 9) * dt; act.dip += act.dipV * dt;
    if (act.prev && dt > 0) {
      var kv = 1 - Math.exp(-dt * 12), P0 = act.prev;
      act.vel[0] = lerp(act.vel[0], clamp((c.x - P0.x) / dt, -200, 200), kv);
      act.vel[1] = lerp(act.vel[1], clamp((c.y - P0.y) / dt, -200, 200), kv);
      act.vel[2] = lerp(act.vel[2], clamp((c.z - P0.z) / dt, -200, 200), kv);
      act.yawRate = lerp(act.yawRate, clamp(wrapPi(c.yaw - P0.yaw) / dt, -12, 12), kv);
      act.pitchRate = lerp(act.pitchRate, clamp((c.pitch - P0.pitch) / dt, -12, 12), kv);
    }
    act.prev = c;
    var vmag = Math.sqrt(act.vel[0] * act.vel[0] + act.vel[1] * act.vel[1] + act.vel[2] * act.vel[2]);
    act.speed = damp(act.speed, clamp(vmag / 36 + Math.abs(act.yawRate) * 0.12, 0, 1.8), 7, dt);

    // trešnja: ručna kamera + tutnjava pri brzini + udari
    var sp = MOTION ? act.speed : 0, kk = MOTION ? act.kick : 0;
    var sway = MOTION ? 0.0035 : 0, rum = 0.0045 * sp, imp = 0.03 * kk;
    var shP = sway * nz(t * 1.7, 1.3) + rum * nz(t * 33, 4.1) + imp * nz(t * 41, 7.7);
    var shY = sway * nz(t * 1.3, 2.9) + rum * nz(t * 29, 0.7) + imp * nz(t * 37, 3.3);
    var shR = sway * 0.7 * nz(t * 1.1, 5.2) + rum * 0.6 * nz(t * 25, 9.1) + imp * 0.7 * nz(t * 35, 1.9);
    var bank = MOTION ? clamp(-act.yawRate * 0.05, -0.07, 0.07) * Math.cos(c.pitch) : 0;
    var fovF = c.fov + sp * 7 + (MOTION ? act.fovK : 0);
    if (stage) {
      var sc = stage.cam;
      sc.x = c.x; sc.y = c.y + (MOTION ? act.dip : 0); sc.z = c.z; sc.yaw = c.yaw;
      sc.pitch = c.pitch + shP; sc.pan = c.pan + shY; sc.roll = shR + bank; sc.fov = fovF;
      stage.matrices();
    }

    // kartica (prati panel na zidu, pa lebdi ispred kamere)
    if (stage && cardOut <= 0.001 && wp < 0.5) srcPanel = stage.panelAt(1, ROOM - CYL.step * 1.2);
    if (stage && popOut <= 0.001) retPanel = stage.panelAt(1, c.yaw + CYL.step * 1.0);
    var tgtPanel = wp > 0.5 ? retPanel : srcPanel;
    if (stage) { stage.src.index = tgtPanel; stage.src.cell = stage.cellOf(active); stage.src.hide = cardOut > 0.015 ? 1 : 0; }
    if (cardOut > 0.001 && sy > L.C0) {
      var R = cardRect();
      var F = [[R.x, R.y], [R.x + R.w, R.y], [R.x + R.w, R.y + R.h], [R.x, R.y + R.h]];
      var Q = stage && !root.classList.contains('no-webgl') ? stage.panelQuad(tgtPanel) : null;
      var lift = Math.sin(Math.PI * cardOut) * vh * 0.05;
      var fpx = vh / 2 / Math.tan(fovF * DEG / 2), jx = -shY * fpx * 0.45, jy = shP * fpx * 0.45;
      var corners = F.map(function (f, k) { var from = Q ? Q[k] : f; return [lerp(from[0], f[0] + jx, cardOut), lerp(from[1], f[1] + jy, cardOut) - lift]; });
      if (cardOut > 0.999) { var fl = Math.sin(now / 1400) * 4; corners = corners.map(function (p) { return [p[0], p[1] + fl]; }); }
      card.style.width = R.w + 'px'; card.style.height = R.h + 'px';
      card.style.transform = quadMatrix(R.w, R.h, corners);
      card.style.opacity = Q ? 1 : cardOut;
      card.classList.toggle('is-out', cardOut > 0.9);
      if (cardShown < 0) showOnCard(active, false);
    } else { card.style.opacity = 0; card.classList.remove('is-out'); }
    stageEl.classList.toggle('is-live', cardOut > 0.6);

    // efekti slike: zamućenje pokreta, razdvajanje boja, bljesak, vjetar, svjetlo projekta na podu, LED trake
    if (stage) {
      var fx = stage.fx, SHUT = 1 / 30, fovy = fovF * DEG, fovx = 2 * Math.atan(Math.tan(fovy / 2) * vw / vh);
      var fw = [Math.sin(c.yaw) * Math.cos(c.pitch), -Math.sin(c.pitch), -Math.cos(c.yaw) * Math.cos(c.pitch)];
      var vf = act.vel[0] * fw[0] + act.vel[1] * fw[1] + act.vel[2] * fw[2];
      fx.blur = MOTION ? clamp(Math.abs(vf) * 0.0006, 0, 0.04) + kk * 0.012 : 0;
      fx.spin = MOTION ? clamp(act.yawRate * Math.sin(c.pitch) * SHUT, -0.07, 0.07) : 0;
      fx.pan = MOTION ? [clamp(act.yawRate * Math.cos(c.pitch) * SHUT / fovx, -0.045, 0.045), clamp(act.pitchRate * SHUT / fovy, -0.045, 0.045)] : [0, 0];
      fx.ca = 0.001 + sp * 0.0022 + kk * 0.004;
      fx.glitch = MOTION ? act.glitch : 0;
      fx.flash = MOTION ? act.flash : 0; fx.flashCol = act.flashCol;
      fx.vignette = 0.58 + sp * 0.12 + kk * 0.08;
      fx.wind = 5 + sp * 6;
      fx.dust = 0.8 + sp * 0.5;
      var acc = active >= 0 && cardOut > 0.05 ? projects[active].rgb : ORANGE;
      for (var ch = 0; ch < 3; ch++) act.spill[ch] = damp(act.spill[ch], acc[ch], 5, dt);
      act.spillAmt = damp(act.spillAmt, cardOut, 4, dt);
      fx.spill = act.spill; fx.spillAmt = act.spillAmt * 0.85;
      // LED: traka u sobi utihne dok su projekti vani; sprat pored kamere zasvijetli
      var bb = stage.bandBright;
      bb[0] = 1 - 0.9 * act.spillAmt;
      for (var fi = 0; fi < CYL.floorY.length; fi++) { var dyf = (c.y - CYL.floorY[fi]) / 4.5; bb[fi + 1] = 0.55 + 0.65 * Math.exp(-dyf * dyf); }
    }

    // naslov: leži na otvoru tornja — raste i nestaje dok kamera ponire kroz njega
    var hd = c.y - CYL.H, ts = hd > 0.05 ? clamp(L.c0 / hd, 0.2, 8) : 8;
    var tp = clamp((ts - 1.05) / 1.25, 0, 1);
    openTitle.style.transform = 'translate(-50%,-50%) rotate(' + (-c.spin).toFixed(4) + 'rad) scale(' + ts.toFixed(4) + ')';
    openTitle.style.opacity = sy > L.A1 ? 0 : (1 - smooth(tp)).toFixed(3);
    var d = prog(sy, L.A0, L.A1);
    cue.style.opacity = d > 0.001 ? (1 - smooth(d / 0.1)).toFixed(3) : '';
    body.classList.toggle('at-open', d < 0.45);
    header.classList.toggle('is-dim', d > 0.3);

    // završni ekran
    var ep = prog(sy, L.E1 + vh * 0.45, L.F1);
    endInner.style.opacity = ep.toFixed(3);
    endInner.style.transform = 'translate3d(0,' + ((1 - eo3(ep)) * 40).toFixed(1) + 'px,0)';
    endInner.style.visibility = ep > 0.01 ? 'visible' : 'hidden';

    if (stage && !doc.hidden) stage.render(t, dt);
  }

  /* ---------------- pokretanje ---------------- */
  var fontsReady = doc.fonts && doc.fonts.ready ? doc.fonts.ready : Promise.resolve();
  var fontLoads = doc.fonts && doc.fonts.load ? Promise.all([
    doc.fonts.load('800 64px "Archivo Expanded"', 'DIGITALADVERO ČĆŠŽĐ'), doc.fonts.load('700 16px "Archivo Expanded"'),
    doc.fonts.load('500 16px "Inter Tight"', 'Aa čćšžđ'), doc.fonts.load('600 16px "Inter Tight"')
  ]).catch(function () {}) : Promise.resolve();
  Promise.race([Promise.all([fontsReady, fontLoads]), wait(2500)]).then(function () {
    initStage();
    measure();
    if (stage && stage.imagesReady) stage.imagesReady.then(function () { window.__DA.imagesLoaded = true; });
    else window.__DA.imagesLoaded = true;
    return wait(CAPTURE ? 0 : 60);
  }).then(function () {
    started = true;
    openSec.classList.add('is-ready');
    if (canvas) canvas.classList.add('is-ready');
  });
  requestAnimationFrame(frame);
  var rt;
  window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(measure, 120); });
  window.addEventListener('load', function () { if (started) measure(); });

  /* ---------------- API za snimanje promo videa (?capture) ---------------- */
  window.__DA = {
    capture: CAPTURE, imagesLoaded: false,
    isStarted: function () { return started; },
    layout: function () { measure(); return { A0: L.A0, A1: L.A1, C0: L.C0, D0: L.D0, D1: L.D1, E1: L.E1, F1: L.F1, vh: L.vh, n: N, ev: L.ev }; },
    openProject: openModal, closeProject: function () { hideModal(modal, true); },
    atlas: function (text) { return stage ? (text ? stage.textAtlas.canvas : stage.atlas.canvas).toDataURL('image/png') : null; },
    state: function () { return { y: stage ? stage.cam.y : 0, fov: stage ? stage.cam.fov : 0, speed: act.speed, kick: act.kick, flash: act.flash, blur: stage ? stage.fx.blur : 0, card: cardOut }; }
  };
})();
