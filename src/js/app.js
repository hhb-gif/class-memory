(function () {
  'use strict';

  var DATA = window.__MEMORY_DATA__;
  if (!DATA || !DATA.photos || !DATA.chapters) return;

  var photos = DATA.photos;
  var chapters = DATA.chapters;
  var site = DATA.site || {};

  var reducedMotion = false;
  try {
    reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (err) {
    reducedMotion = false;
  }

  var state = { filter: 'all', lbIndex: -1, play: 'idle', playTimer: null };
  var lenis = null;
  var dialog = null;
  var lastTrigger = null;
  var preloaders = [];
  var AUTOPLAY_MS = 5000;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function chapterBySlug(slug) {
    for (var i = 0; i < chapters.length; i++) if (chapters[i].slug === slug) return chapters[i];
    return null;
  }

  function photoById(id) {
    for (var i = 0; i < photos.length; i++) if (photos[i].id === id) return photos[i];
    return null;
  }

  function photoIndex(id) {
    for (var i = 0; i < photos.length; i++) if (photos[i].id === id) return i;
    return -1;
  }

  function hasGsap() { return typeof window.gsap !== 'undefined' && typeof window.gsap.fromTo === 'function'; }

  function srcset(list) {
    return list
      .filter(Boolean)
      .map(function (v) { return v.src + ' ' + v.w + 'w'; })
      .join(', ');
  }

  /* ------------------------------------------------------------------ *
   * Photo wall: masonry cards + chapter filter + URL sync
   * ------------------------------------------------------------------ */

  function countLabel(slug) {
    if (slug === 'all') return '共 ' + photos.length + ' 张 · ' + chapters.length + ' 个章节';
    var chapter = chapterBySlug(slug);
    var n = photos.filter(function (p) { return p.chapter === slug; }).length;
    return chapter.no + ' ' + chapter.name + ' · ' + n + ' 张';
  }

  function buildCard(photo) {
    var card = document.createElement('article');
    card.className = 'card' + (photo.small ? ' is-small' : '');
    card.dataset.id = photo.id;
    card.dataset.chapter = photo.chapter;
    if (photo.small) card.style.setProperty('--card-max', Math.round(photo.w / 1.25) + 'px');

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'card-btn';
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-label', '查看大图：NO.' + photo.no);

    var media = document.createElement('span');
    media.className = 'card-media';
    media.style.aspectRatio = photo.w + ' / ' + photo.h;
    media.style.backgroundImage = 'url("' + photo.lqip + '")';

    var img = document.createElement('img');
    img.src = photo.thumb.src;
    img.srcset = srcset([photo.thumb, photo.mid]);
    img.sizes = '(min-width: 1280px) 25vw, (min-width: 1024px) 33vw, 50vw';
    img.width = photo.w;
    img.height = photo.h;
    img.alt = photo.alt;
    img.loading = 'lazy';
    img.decoding = 'async';
    media.appendChild(img);

    var cap = document.createElement('span');
    cap.className = 'card-cap';
    var no = document.createElement('span');
    no.className = 'card-no';
    no.textContent = 'NO.' + photo.no;
    var ch = document.createElement('span');
    ch.className = 'card-chapter';
    ch.textContent = photo.chapterName;
    cap.appendChild(no);
    cap.appendChild(ch);

    btn.appendChild(media);
    btn.appendChild(cap);
    card.appendChild(btn);
    return card;
  }

  function renderWall() {
    var grid = $('#wall-grid');
    if (!grid) return;
    var frag = document.createDocumentFragment();
    photos.forEach(function (photo) { frag.appendChild(buildCard(photo)); });
    grid.textContent = '';
    grid.appendChild(frag);
  }

  function syncURL() {
    try {
      var url = new URL(window.location.href);
      if (state.filter === 'all') url.searchParams.delete('chapter');
      else url.searchParams.set('chapter', state.filter);
      window.history.replaceState(null, '', url.toString());
    } catch (err) { /* URL sync is a convenience; never break filtering for it */ }
  }

  function applyFilter(slug, options) {
    options = options || {};
    var animate = options.animate !== false;
    var updateURL = options.updateURL !== false;
    if (slug !== 'all' && !chapterBySlug(slug)) slug = 'all';
    state.filter = slug;

    var cards = $$('#wall-grid .card');
    var canAnimate = animate && hasGsap() && !reducedMotion;
    var canFlip =
      canAnimate && typeof window.Flip !== 'undefined' && typeof window.Flip.getState === 'function';
    var flipState = null;

    if (canFlip) {
      window.Flip.killFlipsOf(cards);
      window.gsap.set(cards, { clearProps: 'opacity,transform' });
      flipState = window.Flip.getState(cards);
    } else if (canAnimate) {
      window.gsap.killTweensOf(cards);
    }

    $$('#wall-tabs .tab').forEach(function (tab) {
      var active = tab.dataset.chapter === slug;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    var shown = [];
    cards.forEach(function (card) {
      var visible = slug === 'all' || card.dataset.chapter === slug;
      card.hidden = !visible;
      if (visible) shown.push(card);
    });

    var countEl = $('#wall-count');
    if (countEl) countEl.textContent = countLabel(slug);

    if (updateURL) syncURL();

    if (canFlip) {
      window.Flip.from(flipState, {
        duration: 0.4,
        ease: 'power2.out',
        scale: true,
        absolute: true,
        stagger: { each: 0.008, from: 'start' },
        onEnter: function (els) {
          return window.gsap.fromTo(
            els,
            { opacity: 0, scale: 0.96 },
            { opacity: 1, scale: 1, duration: 0.3, clearProps: 'opacity,transform' }
          );
        },
        onLeave: function (els) {
          return window.gsap.to(els, { opacity: 0, scale: 0.96, duration: 0.22 });
        },
        onComplete: function () {
          window.gsap.set(cards, { clearProps: 'opacity,transform' });
          if (typeof window.ScrollTrigger !== 'undefined') window.ScrollTrigger.refresh();
        },
      });
    } else if (canAnimate && shown.length) {
      window.gsap.fromTo(
        shown,
        { opacity: 0, y: 12 },
        {
          opacity: 1, y: 0, duration: 0.3, stagger: { each: 0.008 },
          overwrite: true, clearProps: 'opacity,transform',
        }
      );
    }
  }

  function readInitialFilter() {
    var slug = null;
    try { slug = new URLSearchParams(window.location.search).get('chapter'); } catch (err) { slug = null; }
    if (slug && slug !== 'all' && chapterBySlug(slug)) {
      applyFilter(slug, { animate: false, updateURL: false });
      var wall = $('#wall');
      if (wall) {
        window.requestAnimationFrame(function () {
          wall.scrollIntoView({ block: 'start', behavior: reducedMotion ? 'auto' : 'smooth' });
        });
      }
    } else {
      applyFilter('all', { animate: false, updateURL: Boolean(slug) });
    }
  }

  function bindFilters() {
    var tabs = $('#wall-tabs');
    if (tabs) {
      tabs.addEventListener('click', function (event) {
        var tab = event.target.closest ? event.target.closest('.tab') : null;
        if (!tab || !tabs.contains(tab)) return;
        applyFilter(tab.dataset.chapter);
      });
    }
    document.addEventListener('click', function (event) {
      var link = event.target.closest ? event.target.closest('[data-chapter-link]') : null;
      if (!link) return;
      applyFilter(link.dataset.chapterLink);
    });
  }

  /* ------------------------------------------------------------------ *
   * "Now showing" film strip: two auto-scrolling rows
   * ------------------------------------------------------------------ */

  function buildFilmItem(photo, isClone) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'film-item';
    btn.dataset.id = photo.id;
    btn.setAttribute('aria-label', '查看大图：NO.' + photo.no);
    if (isClone) btn.tabIndex = -1;

    var img = document.createElement('img');
    img.src = photo.thumb.src;
    img.srcset = srcset([photo.thumb, photo.mid]);
    img.sizes = '320px';
    img.width = photo.w;
    img.height = photo.h;
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    btn.appendChild(img);
    return btn;
  }

  function buildFilmGroup(isClone, offset) {
    var group = document.createElement('div');
    group.className = 'film-group';
    if (isClone) group.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < photos.length; i++) {
      group.appendChild(buildFilmItem(photos[(i + offset) % photos.length], isClone));
    }
    return group;
  }

  function renderFilmstrip() {
    $$('.film-row').forEach(function (row, rowIndex) {
      var track = $('.film-track', row);
      if (!track) return;
      // Row B starts halfway through the sequence so the two rows never line up vertically.
      var offset = rowIndex % 2 === 1 ? Math.floor(photos.length / 2) : 0;
      track.textContent = '';
      track.appendChild(buildFilmGroup(false, offset));
      track.appendChild(buildFilmGroup(true, offset));
    });
  }

  function isFilmPaused() {
    var film = $('#film');
    return film ? film.classList.contains('is-paused') : false;
  }

  function setFilmPaused(paused) {
    var film = $('#film');
    var toggle = $('#film-toggle');
    if (!film || !toggle) return;
    film.classList.toggle('is-paused', paused);
    toggle.setAttribute('aria-pressed', paused ? 'true' : 'false');
    toggle.textContent = paused ? '播放' : '暂停';
  }

  function measureFilm() {
    $$('.film-row .film-track').forEach(function (track) {
      var group = $('.film-group', track);
      if (!group) return;
      var width = group.getBoundingClientRect().width;
      var duration = Math.max(60, width / 38);
      track.style.setProperty('--film-duration', duration.toFixed(1) + 's');
    });
  }

  function initFilmstrip() {
    var toggle = $('#film-toggle');
    if (!toggle) return;
    measureFilm();
    if (reducedMotion) setFilmPaused(true);
    toggle.addEventListener('click', function () { setFilmPaused(!isFilmPaused()); });
    var resizeTimer = null;
    window.addEventListener('resize', function () {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(measureFilm, 150);
    });
    window.addEventListener('load', measureFilm);
  }

  /* ------------------------------------------------------------------ *
   * Lightbox: full photo, keyboard, swipe, download original
   * ------------------------------------------------------------------ */

  function bestSrc(photo) {
    return (photo.large || photo.mid || photo.thumb).src;
  }

  function preloadNeighbours() {
    preloaders = [];
    [-1, 1].forEach(function (offset) {
      var neighbour = photos[(state.lbIndex + offset + photos.length) % photos.length];
      if (!neighbour) return;
      var img = new Image();
      img.src = bestSrc(neighbour);
      preloaders.push(img);
    });
  }

  function showPhoto(index) {
    if (!dialog || !photos.length) return;
    var photo = photos[(index + photos.length) % photos.length];
    state.lbIndex = photoIndex(photo.id);
    var img = $('#lb-img');
    if (img) {
      img.src = bestSrc(photo);
      img.alt = photo.alt;
      img.width = photo.w;
      img.height = photo.h;
    }
    var no = $('#lb-no');
    if (no) no.textContent = 'NO.' + photo.no;
    var chapter = $('#lb-chapter');
    if (chapter) chapter.textContent = photo.chapterNo + ' ' + photo.chapterName;
    var dl = $('#lb-download');
    if (dl) {
      dl.href = photo.original;
      dl.setAttribute('download', photo.downloadName);
    }
    preloadNeighbours();
    afterShowPhoto();
  }

  function stepPhoto(delta) {
    if (!dialog || !dialog.open) return;
    if (state.play === 'playing') {
      showPhoto(state.lbIndex + delta);
      scheduleNext();
    } else if (state.play === 'paused') {
      showPhoto(state.lbIndex + delta);
    } else {
      if (state.play === 'ended') setPlayState('idle');
      showPhoto(state.lbIndex + delta);
    }
  }

  function openLightbox(id, trigger) {
    if (!dialog) return;
    var index = photoIndex(id);
    if (index < 0) return;
    lastTrigger = trigger || document.activeElement;
    clearPlayTimer();
    setPlayState('idle');
    showPhoto(index);
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    document.documentElement.classList.add('lb-open');
    if (lenis) lenis.stop();
  }

  function closeLightbox() {
    if (!dialog || !dialog.open) return;
    dialog.close();
  }

  function handleLightboxClosed() {
    document.documentElement.classList.remove('lb-open');
    if (lenis) lenis.start();
    stopPlay();
    var target = lastTrigger;
    lastTrigger = null;
    if (target && target.isConnected && target.offsetParent !== null) {
      target.focus({ preventScroll: true });
    } else {
      var activeTab = $('.tab.is-active');
      if (activeTab) activeTab.focus({ preventScroll: true });
    }
  }

  function isBackdropTarget(target) {
    return (
      target === dialog ||
      (target && target.classList && (target.classList.contains('lb-shell') || target.classList.contains('lb-stage')))
    );
  }

  function bindLightbox() {
    dialog = $('#lightbox');
    if (!dialog) return;

    var grid = $('#wall-grid');
    if (grid) {
      grid.addEventListener('click', function (event) {
        var btn = event.target.closest ? event.target.closest('.card-btn') : null;
        if (!btn) return;
        var card = btn.closest('.card');
        if (card) openLightbox(card.dataset.id, btn);
      });
    }

    var film = $('.film-rows');
    if (film) {
      film.addEventListener('click', function (event) {
        var btn = event.target.closest ? event.target.closest('.film-item') : null;
        if (!btn || btn.closest('.film-group[aria-hidden="true"]')) return;
        openLightbox(btn.dataset.id, btn);
      });
    }

    $('#lb-close').addEventListener('click', closeLightbox);
    $('#lb-prev').addEventListener('click', function () { stepPhoto(-1); });
    $('#lb-next').addEventListener('click', function () { stepPhoto(1); });
    $('#lb-play').addEventListener('click', handlePlayButton);

    dialog.addEventListener('click', function (event) {
      if (isBackdropTarget(event.target)) closeLightbox();
    });

    dialog.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepPhoto(1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepPhoto(-1);
      } else if (event.code === 'Space' || event.key === ' ') {
        event.preventDefault();
        handlePlayButton();
      }
    });

    dialog.addEventListener('close', handleLightboxClosed);

    var stage = $('#lb-stage');
    var startX = 0;
    var startY = 0;
    var tracking = false;
    if (stage) {
      stage.addEventListener('pointerdown', function (event) {
        if (event.pointerType !== 'touch') return;
        tracking = true;
        startX = event.clientX;
        startY = event.clientY;
      });
      stage.addEventListener('pointerup', function (event) {
        if (!tracking) return;
        tracking = false;
        var dx = event.clientX - startX;
        var dy = event.clientY - startY;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) stepPhoto(dx < 0 ? 1 : -1);
      });
      stage.addEventListener('pointercancel', function () { tracking = false; });
    }
  }

  /* ------------------------------------------------------------------ *
   * Auto slideshow: Ken Burns, ticks, pause/resume, end state & replay
   * ------------------------------------------------------------------ */

  function initTicks() {
    var wrap = $('#lb-ticks');
    if (!wrap) return;
    wrap.textContent = '';
    for (var i = 0; i < photos.length; i++) {
      var tick = document.createElement('span');
      tick.className = 'lb-tick';
      wrap.appendChild(tick);
    }
  }

  function updateTicks() {
    $$('#lb-ticks .lb-tick').forEach(function (tick, i) {
      tick.classList.toggle('is-done', i < state.lbIndex);
      tick.classList.toggle('is-current', i === state.lbIndex);
    });
  }

  function autoplayMs() {
    var fromBody = Number(document.body.dataset.autoplayMs);
    if (fromBody > 0) return fromBody;
    var fromSite = Number(site.autoplay_ms);
    return fromSite > 0 ? fromSite : 5000;
  }

  function clearPlayTimer() {
    if (state.playTimer) {
      window.clearTimeout(state.playTimer);
      state.playTimer = null;
    }
  }

  function setPlayState(next) {
    state.play = next;
    var btn = $('#lb-play');
    var img = $('#lb-img');
    var status = $('#lb-status');
    if (next !== 'playing') clearPlayTimer();
    if (dialog) {
      if (next === 'ended') dialog.dataset.ended = 'true';
      else delete dialog.dataset.ended;
    }
    if (btn) {
      btn.setAttribute('aria-pressed', next === 'playing' || next === 'paused' ? 'true' : 'false');
      btn.textContent =
        next === 'playing' ? '暂停' : next === 'paused' ? '继续' : next === 'ended' ? '重播' : '自动放映';
    }
    if (status) status.textContent = next === 'ended' ? '放映结束' : next === 'paused' ? '已暂停' : '';
    if (img) {
      img.classList.remove('is-kenburns');
      if (next === 'playing' && !reducedMotion) {
        img.style.setProperty('--autoplay-ms', AUTOPLAY_MS + 'ms');
        void img.offsetWidth;
        img.classList.add('is-kenburns');
      }
    }
  }

  function scheduleNext() {
    clearPlayTimer();
    state.playTimer = window.setTimeout(function () {
      state.playTimer = null;
      if (state.play !== 'playing') return;
      if (state.lbIndex >= photos.length - 1) {
        setPlayState('ended');
        return;
      }
      showPhoto(state.lbIndex + 1);
      scheduleNext();
    }, AUTOPLAY_MS);
  }

  function startPlay() {
    if (!dialog || !dialog.open) return;
    if (state.play === 'ended' || state.lbIndex >= photos.length - 1) showPhoto(0);
    AUTOPLAY_MS = autoplayMs();
    setPlayState('playing');
    scheduleNext();
  }

  function pausePlay() {
    if (state.play !== 'playing') return;
    setPlayState('paused');
  }

  function resumePlay() {
    if (state.play !== 'paused') return;
    AUTOPLAY_MS = autoplayMs();
    setPlayState('playing');
    scheduleNext();
  }

  function stopPlay() {
    clearPlayTimer();
    if (state.play !== 'idle') setPlayState('idle');
  }

  function handlePlayButton() {
    if (!dialog || !dialog.open) return;
    if (state.play === 'playing') pausePlay();
    else if (state.play === 'paused') resumePlay();
    else startPlay();
  }

  /* ------------------------------------------------------------------ *
   * Motion: GSAP intro, scroll reveals, Lenis smooth scrolling
   * ------------------------------------------------------------------ */

  function afterShowPhoto() { updateTicks(); }

  function bindSmoothAnchors() {
    document.addEventListener('click', function (event) {
      var link = event.target.closest ? event.target.closest('a[href^="#"]') : null;
      if (!link) return;
      var hash = link.getAttribute('href');
      if (!hash || hash.length < 2) return;
      var target = document.getElementById(hash.slice(1));
      if (!target || !lenis) return;
      event.preventDefault();
      // Pass an absolute document offset rather than the element: Lenis resolves element targets
      // against its internal scroll position, which can lag behind programmatic native scrolls.
      var top = Math.max(0, target.getBoundingClientRect().top + window.scrollY);
      lenis.scrollTo(top, { duration: 1.05, force: true });
    });
  }

  function playHeroIntro() {
    var gsap = window.gsap;
    var tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
    tl.from('.hero-title-line', { y: 28, opacity: 0, duration: 0.7, stagger: 0.08, clearProps: 'opacity,transform' }, 0)
      .from('.hero-figure', { scale: 1.03, opacity: 0, duration: 0.75, clearProps: 'opacity,transform' }, 0.12)
      .from('.hero-sub', { y: 12, opacity: 0, duration: 0.55, clearProps: 'opacity,transform' }, 0.24)
      .from('.hero-meta', { y: 12, opacity: 0, duration: 0.55, clearProps: 'opacity,transform' }, 0.32)
      .from('.hero-cta', { y: 12, opacity: 0, duration: 0.55, clearProps: 'opacity,transform' }, 0.4)
      .from('.hero-index', { y: 10, opacity: 0, duration: 0.5, clearProps: 'opacity,transform' }, 0.5);
  }

  function setupScrollReveals() {
    var gsap = window.gsap;
    var st = window.ScrollTrigger;
    gsap.utils
      .toArray('.film-head, .wall-head, .wall-tabs, .ending-title, .ending-text, .ending-notice')
      .forEach(function (el) {
        gsap.from(el, {
          y: 22,
          opacity: 0,
          duration: 0.55,
          ease: 'power2.out',
          clearProps: 'opacity,transform',
          scrollTrigger: { trigger: el, start: 'top 90%', once: true },
        });
      });
    st.batch('.card', {
      start: 'top 94%',
      once: true,
      onEnter: function (batch) {
        gsap.fromTo(
          batch,
          { y: 18, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.42, stagger: 0.03, ease: 'power2.out', overwrite: true, clearProps: 'opacity,transform' }
        );
      },
    });
  }

  function initMotion() {
    if (reducedMotion) return;
    var gsapOk = typeof window.gsap !== 'undefined';
    var stOk = gsapOk && typeof window.ScrollTrigger !== 'undefined';
    var flipOk = gsapOk && typeof window.Flip !== 'undefined';
    var lenisOk = typeof window.Lenis !== 'undefined';

    if (gsapOk) {
      var plugins = [];
      if (stOk) plugins.push(window.ScrollTrigger);
      if (flipOk) plugins.push(window.Flip);
      if (plugins.length && typeof window.gsap.registerPlugin === 'function') {
        window.gsap.registerPlugin.apply(window.gsap, plugins);
      }
    }

    if (lenisOk) {
      try {
        lenis = new window.Lenis({ autoRaf: false, lerp: 0.1, smoothWheel: true });
        if (gsapOk) {
          if (stOk) lenis.on('scroll', window.ScrollTrigger.update);
          window.gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
          window.gsap.ticker.lagSmoothing(0);
        } else {
          var loop = function (time) { lenis.raf(time); window.requestAnimationFrame(loop); };
          window.requestAnimationFrame(loop);
        }
      } catch (err) {
        lenis = null;
      }
    }

    if (gsapOk) {
      playHeroIntro();
      if (stOk) setupScrollReveals();
    }
    bindSmoothAnchors();
  }

  function init() {
    renderWall();
    bindFilters();
    readInitialFilter();
    renderFilmstrip();
    initFilmstrip();
    initTicks();
    bindLightbox();
    initMotion();
  }

  init();
})();
