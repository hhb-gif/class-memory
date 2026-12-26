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

  var state = { filter: 'all', lbIndex: -1 };
  var lenis = null;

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

    $$('#wall-tabs .tab').forEach(function (tab) {
      var active = tab.dataset.chapter === slug;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    var shown = [];
    $$('#wall-grid .card').forEach(function (card) {
      var visible = slug === 'all' || card.dataset.chapter === slug;
      card.hidden = !visible;
      if (visible) shown.push(card);
    });

    var countEl = $('#wall-count');
    if (countEl) countEl.textContent = countLabel(slug);

    if (updateURL) syncURL();

    if (animate && shown.length && hasGsap() && !reducedMotion) {
      window.gsap.killTweensOf(shown);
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

  /* placeholder hooks filled in by the lightbox / motion tasks */
  function bindLightbox() {}
  function initMotion() {}

  function init() {
    renderWall();
    bindFilters();
    readInitialFilter();
    renderFilmstrip();
    initFilmstrip();
    bindLightbox();
    initMotion();
  }

  init();
})();
