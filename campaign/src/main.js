import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { Flip } from 'gsap/Flip';
import Lenis from 'lenis';
import surgical from './data/surgical.json';
import nutra from './data/nutra.json';
import { addToList, removeFromList, getList, onListChange, initSheet, openSheet, track, esc, WA_DISPLAY, quickMessage, waLink } from './ui/enquiry.js';
import { openPanel, closePanel, isPanelOpen } from './ui/panel.js';

gsap.registerPlugin(ScrollTrigger, SplitText, Flip);
// Phones show and hide the address bar while scrolling: don't recalculate every trigger for that.
// limitCallbacks: on refresh, only fire callbacks whose state actually changed.
ScrollTrigger.config({ ignoreMobileResize: true, limitCallbacks: true });

// When the visitor last scrolled (Lenis and native touch scrolling both fire this)
let lastScrollAt = 0;
addEventListener('scroll', () => { lastScrollAt = performance.now(); }, { passive: true });
// Resolve once scrolling has paused, so heavy one-off work never lands mid-glide (gives up after `max`)
const whenCalm = async (quiet = 220, max = 20000) => {
    const t0 = performance.now();
    while (performance.now() - lastScrollAt < quiet && performance.now() - t0 < max) await new Promise(r => setTimeout(r, 90));
};

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const IMG = 'assets/img/';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isNarrow = () => innerWidth < 860;
const DL = {
    surgical: 'downloads/CHW-Chase-Plus-Surgical-Range.xlsx',
    nutra: 'downloads/CHW-Nutraceutical-Formulations.xlsx'
};

const SURG = Object.fromEntries(surgical.items.map(p => [p.id, p]));
const NUTRA = nutra.items;
const NUTRA_BY_NAME = new Map(NUTRA.map(n => [n.name.toLowerCase(), n]));
const LABEL_STYLES = {
    classic: 'Classic Gold', emerald: 'Emerald', ivory: 'Ivory Sage', midnight: 'Midnight Copper'
};
const FINISHES = { black: 'Gloss Black', white: 'Pearl White', amber: 'Amber' };

/* Real studio photography of private-label bottles */
const BOTTLE_PHOTOS = [
    ['bottle-biotin.webp', 'Biotin'], ['bottle-boron.webp', 'Boron'], ['bottle-quercetin.webp', 'Quercetin'],
    ['bottle-colostrum.webp', 'Colostrum'], ['bottle-chromium.webp', 'Chromium Picolinate'], ['bottle-amla.webp', 'Amla Extract'],
    ['bottle-lactoferrin.webp', 'Lactoferrin'], ['bottle-hmb.webp', 'HMB'], ['bottle-caffeine.webp', 'Caffeine'], ['bottle-iimb.webp', 'IIMB']
];

/* ───────────── Studio label state ───────────── */
const studio = { brand: '', product: 'Biotin', count: 60, format: 'Capsules', style: 'classic', finish: 'black' };
function labelOpts(s = studio) {
    const f = NUTRA_BY_NAME.get(s.product.toLowerCase());
    return {
        brand: s.brand || 'Your Brand', product: s.product || 'Your Formula', format: s.format, count: s.count, style: s.style,
        ingredients: f ? f.ingredients : [], benefits: f ? f.benefits : []
    };
}

/* ───────────── Icons (inline SVG sprite usage) ───────────── */
const ic = (n) => `<i class="ic ic-${n}" aria-hidden="true"></i>`;

/* ───────────── Panel content ───────────── */
function skuChips(p) {
    return `<div class="chips chips--sizes">${p.skus.map((k, i) => `<label class="chip"><input type="checkbox" value="${esc(k.spec + ' (' + k.pack + ')')}" ${p.skus.length === 1 ? 'checked' : ''}><span>${esc(k.spec)}<small>${esc(k.pack)}</small></span></label>`).join('')}</div>`;
}
function selectedSkus(root) { return $$('.chips--sizes input:checked', root).map(i => i.value); }

function surgicalPhoto(p, className, sizes) {
    const srcset = p.photoBase
        ? ` srcset="${(p.photoSizes || [480, 800]).map(size => `${IMG + p.photoBase}-${size}.webp ${size}w`).join(', ')}" sizes="${sizes}"`
        : '';
    return `<img class="${className}" src="${IMG + p.photo}"${srcset} alt="${esc(p.name)} packaging visual" loading="lazy" decoding="async" width="1200" height="1200">`;
}

function surgicalHTML(p) {
    return `
      ${p.photo ? `<figure class="pp__photo${p.photoBase ? ' pp__photo--studio' : ''}">${surgicalPhoto(p, '', '(min-width: 860px) 420px, 90vw')}<figcaption>${ic('camera')} ${p.photoBase ? 'Packaging visual' : 'Product photo'}</figcaption></figure>` : ''}
      <div><span class="eyebrow">Chase+ · Surgical &amp; Medical</span><h3 id="pp-title" class="pp__title">${esc(p.name)}</h3><p class="pp__lead">${esc(p.tagline)}</p></div>
      <ul class="pp__feats">${p.features.map(f => `<li>${ic('check')}${esc(f)}</li>`).join('')}</ul>
      <div class="pp__block"><h4>Choose sizes <small>tap to include in your enquiry</small></h4>${skuChips(p)}</div>
      <dl class="pp__specs">
        <div><dt>Brand</dt><dd>Chase+ by CHW</dd></div>
        <div><dt>Used for</dt><dd>${esc(p.uses)}</dd></div>
        <div><dt>HSN code</dt><dd>${p.hsnNote ? 'On request' : surgical.hsn}</dd></div>
        <div><dt>Origin</dt><dd>India · WHO-GMP certified</dd></div>
      </dl>
      <div class="pp__actions">
        <button class="btn btn--gold btn--lg" data-act="enquire">${ic('file')} <span>Enquire<span class="pp__long"> about this</span></span></button>
        <button class="btn btn--glass" data-act="add">${ic('plus')} <span>Add to<span class="pp__long"> enquiry</span> sheet</span></button>
      </div>
      <a class="pp__dl" href="${DL.surgical}" download data-dl="surgical">${ic('sheet')} Full Chase+ size list (.xlsx)</a>`;
}

function surgicalItem(p, root) {
    return { type: 'surgical', id: p.id, name: p.name, skus: root ? selectedSkus(root) : [], photo: p.photo ? IMG + p.photo : '' };
}

function bindSurgical(p) {
    return (root) => {
        $('[data-act="enquire"]', root).onclick = () => goToSheet({ items: [surgicalItem(p, root)], range: 'surgical' });
        $('[data-act="add"]', root).onclick = (e) => { addToList(surgicalItem(p, root)); flashAdded(e.currentTarget); };
    };
}

function privateLabelHTML() {
    return `
      <figure class="pp__photo pp__photo--strip">${BOTTLE_PHOTOS.slice(0, 3).map(([f, n]) => `<img src="${IMG + f}" alt="${esc(n)} private label bottle">`).join('')}<figcaption>${ic('camera')} Real private-label samples</figcaption></figure>
      <div><span class="eyebrow">Nutraceuticals · Private label</span><h3 id="pp-title" class="pp__title">Your brand. Our certified formulations.</h3>
      <p class="pp__lead">${NUTRA.length} ready formulations across ${Object.keys(nutra.categories).length} health categories in capsules, tablets and powders, packed under your label.</p></div>
      <ul class="pp__feats">${['Your logo & label artwork', 'Capsules · tablets · powders', 'Export documentation support', 'Samples before bulk order'].map(f => `<li>${ic('check')}${f}</li>`).join('')}</ul>
      <div class="pp__actions">
        <button class="btn btn--gold btn--lg" data-act="enquire">${ic('file')} <span>Enquire<span class="pp__long"> about private label</span></span></button>
        <button class="btn btn--glass" data-act="studio">${ic('wand')} <span>See<span class="pp__long"> your</span> label<span class="pp__long"> in 3D</span></span></button>
      </div>
      <a class="pp__dl" href="${DL.nutra}" download data-dl="nutra">${ic('sheet')} All ${NUTRA.length} formulations (.xlsx)</a>`;
}
function bindPrivateLabel(root) {
    $('[data-act="studio"]', root).onclick = () => { closePanel(); setTimeout(() => scrollToId('studio'), 250); };
    $('[data-act="enquire"]', root).onclick = () => goToSheet({ range: 'nutra', note: 'Interested in: private-label nutraceuticals under our own brand.' });
}

function studioHTML() {
    const f = NUTRA_BY_NAME.get(studio.product.toLowerCase());
    return `
      <div><span class="eyebrow">Your label preview</span><h3 id="pp-title" class="pp__title">${esc(studio.product)}</h3>
      <p class="pp__lead">for <strong>${esc(studio.brand || 'Your Brand')}</strong> · ${esc(studio.format)} · design may vary as per your requirements</p></div>
      ${f ? `<div class="pp__block"><h4>Composition</h4><table class="pp__table">${f.ingredients.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b || '-')}</td></tr>`).join('')}</table></div>
      <div class="pp__block"><h4>Key benefits</h4><ul class="pp__feats">${f.benefits.map(b => `<li>${ic('check')}${esc(b)}</li>`).join('')}</ul></div>`
        : `<p class="pp__fine">Custom formula? Share your composition and we will check feasibility.</p>`}
      <div class="pp__actions">
        <button class="btn btn--gold btn--lg" data-act="enquire">${ic('file')} <span>Enquire<span class="pp__long"> about this label</span></span></button>
        <button class="btn btn--glass" data-act="add">${ic('plus')} Add to sheet</button>
      </div>`;
}
const labelItem = () => ({ type: 'label', id: 'label', name: `Private label ${studio.product}`, product: studio.product, brand: studio.brand || 'Your Brand', format: studio.format });
function bindStudio(root) {
    $('[data-act="enquire"]', root).onclick = () => goToSheet({ items: [labelItem()], range: 'nutra' });
    $('[data-act="add"]', root).onclick = (e) => { addToList(labelItem()); flashAdded(e.currentTarget); };
}

function contentFor(id) {
    if (SURG[id]) return { html: surgicalHTML(SURG[id]), bind: bindSurgical(SURG[id]) };
    if (id === 'bottle') return { html: privateLabelHTML(), bind: bindPrivateLabel };
    if (id === 'studio') return { html: studioHTML(), bind: bindStudio };
    return null;
}

/* ───────────── 3D ↔ panel orchestration ───────────── */
function selectOnStage(stage, id, root, seq) {
    const c = contentFor(id);
    if (!c) return;
    const narrow = isNarrow();
    const go = () => {
        const i = seq.indexOf(id);
        const step = seq.length > 1 ? (d) => () => selectOnStage(stage, seq[(i + d + seq.length) % seq.length], null, seq) : null;
        // open first: on phones the camera frames the product in the space the sheet leaves free
        openPanel(c.html, { stage, onRender: c.bind, onClose: () => stage.unfocus(), onPrev: step && step(-1), onNext: step && step(1) });
        stage.focus(id, narrow ? 'bottom' : 'side', root, narrow ? freeBand() : null);
        track('product_focus', { product: id });
    };
    if (isPanelOpen() || stage.pinned) return go();
    const r = stage.host.getBoundingClientRect();
    if (narrow) return scrollThen(scrollY + r.top - navBottom(), go);
    if (r.top < -40 || r.bottom > innerHeight + 40) return scrollThen(scrollY + r.top - Math.max(0, (innerHeight - r.height) / 2), go);
    go();
}

const navBottom = () => Math.max(0, $('.nav')?.getBoundingClientRect().bottom || 0);
// Visible band between the fixed nav and the open sheet (layout box, so the slide-in transform doesn't matter)
function freeBand() {
    const card = $('.pp__card');
    return { top: navBottom(), bottom: card ? card.offsetTop : innerHeight * 0.55 };
}

// Smooth-scroll, then run fn once the page has settled
function scrollThen(top, fn) {
    top = Math.max(0, Math.min(top, document.documentElement.scrollHeight - innerHeight));
    if (Math.abs(scrollY - top) < 2) return fn();
    let done = false;
    const run = () => { if (done) return; done = true; removeEventListener('scrollend', run); fn(); };
    if (lenis) {
        lenis.scrollTo(top, { duration: 0.9, onComplete: run });
        setTimeout(run, 1300);
        return;
    }
    addEventListener('scrollend', run, { once: true });
    setTimeout(run, reduced ? 50 : 900);
    window.scrollTo({ top, behavior: reduced ? 'auto' : 'smooth' });
}

function openDetails(id) {
    const c = contentFor(id);
    if (c) openPanel(c.html, { onRender: c.bind });
}

function flashAdded(btn) {
    if (!btn) return;
    const old = btn.innerHTML;
    btn.classList.add('is-done');
    btn.innerHTML = `${ic('check')} Added to list`;
    setTimeout(() => { btn.classList.remove('is-done'); btn.innerHTML = old; }, 1600);
    bumpSheet();
}

function bumpSheet() {
    const fab = $('.nav__sheet');
    if (fab && !reduced) gsap.fromTo(fab, { scale: 1.25 }, { scale: 1, duration: 0.6, ease: 'elastic.out(1, .4)' });
}

function scrollToId(id, tries = 0) {
    const el = document.getElementById(id);
    if (!el) return;
    if (!lenis) return el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    // Lenis ignores scrollTo while paused behind a closing dialog: wait for it to resume
    if (lenis.isStopped && tries < 20) return setTimeout(() => scrollToId(id, tries + 1), 80);
    lenis.scrollTo(el); // Lenis honours the page's scroll-padding-top (nav height + 12px)
}

/* ───────────── Smooth scrolling (Lenis) ───────────── */
// Wheel/trackpad scrolling eases through Lenis on GSAP's ticker, so every ScrollTrigger stays in step.
// Touch keeps the device's native scrolling; reduced-motion visitors get plain scrolling.
let lenis = null;
const SCROLLS_ITSELF = ['pp__body', 'composer__sheet', 'drawer']; // inner scrollers keep native wheel scrolling
function initSmoothScroll() {
    if (reduced) return;
    lenis = new Lenis({
        // lerp (frame-rate independent damping) follows continuous trackpad input more smoothly than a
        // fixed-duration tween that restarts on every wheel event, and feels the same at 60, 120 or 144 Hz
        lerp: 0.09,
        smoothWheel: true,
        syncTouch: false, // phones keep their own native momentum scrolling (smoothest there)
        prevent: node => SCROLLS_ITSELF.some(c => node.classList.contains(c))
    });
    window.__lenis = lenis;
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(time => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
    // dialogs lock the page: pause behind them, resume when they close
    new MutationObserver(() => (document.documentElement.classList.contains('has-dialog') ? lenis.stop() : lenis.start()))
        .observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    // in-page links glide to their section
    document.addEventListener('click', e => {
        const a = e.target.closest('a[href^="#"]');
        if (!a || a.hasAttribute('data-sheet') || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
        const id = a.getAttribute('href').slice(1);
        const el = id && document.getElementById(id);
        if (!el) return;
        e.preventDefault();
        lenis.scrollTo(el); // scroll-padding-top keeps it clear of the fixed nav
    });
}

/* ───────────── Surgical range cards (minimal) ───────────── */
function renderRange() {
    const grid = $('#range-grid');
    if (!grid) return;
    const HIDE = ['thaan', 'roll', 'gamjee']; // no real photo yet: listed in the downloadable sheet instead
    const cards = surgical.items.filter(p => !HIDE.includes(p.id)).map((p, i) => `
      <article class="rcard rv${p.photoBase ? ' rcard--studio' : ''}" data-id="${p.id}" style="--i:${i}">
        <button class="rcard__media" data-details aria-label="View ${esc(p.name)} details">
          ${p.photo ? `${p.photoBase ? '' : `<img class="rcard__bg" src="${IMG + p.photo}" alt="" aria-hidden="true" loading="lazy" decoding="async">`}${surgicalPhoto(p, 'rcard__img', '(max-width: 600px) 92vw, (max-width: 900px) 46vw, 300px')}` : `<span class="rcard__ph">${ic('cross')}<b>Chase+</b></span>`}
        </button>
        <div class="rcard__body">
          <h3>${esc(p.short)}</h3>
          <p>${p.skus.length} size${p.skus.length > 1 ? 's' : ''} · ${esc(p.skus[0].spec)}${p.skus.length > 1 ? ' +' : ''}</p>
        </div>
        <div class="rcard__cta">
          <button class="btn btn--wa btn--sm" data-enquire>${ic('wa')} Enquire</button>
          <button class="rcard__more" data-details aria-label="${esc(p.name)} sizes and details">Details ${ic('arrow')}</button>
        </div>
      </article>`);
    // the spreadsheet is a full-width strip below all the products
    cards.push(`
      <a class="rcard rcard--dl rv" href="${DL.surgical}" download data-dl="surgical">
        <span class="rcard__dlic">${ic('sheet')}<b>XLSX</b></span>
        <span class="rcard__dlbody"><small>Full Chase+ list</small><strong>All 37 SKUs in one sheet</strong><span>Every size and pack, including gauze thaan, roll bandages, gamjee rolls and more. Add your quantities and share it after you send the enquiry sheet.</span></span>
        <span class="btn btn--gold btn--sm">${ic('download')} Download Excel</span>
      </a>`);
    grid.innerHTML = cards.join('');
    grid.addEventListener('click', e => {
        const card = e.target.closest('.rcard:not(.rcard--dl)');
        if (!card) return;
        const p = SURG[card.dataset.id];
        if (e.target.closest('[data-details]')) openDetails(p.id);
        else if (e.target.closest('[data-enquire]')) goToSheet({ items: [surgicalItem(p)], range: 'surgical' });
    });
}

/* ───────────── Formulation library (nutraceutical label panels) ───────────── */
// No product photos for this range yet, so each formula is set like a printed supplement label:
// a category colour band, a drawn format mark, and its key actives in a label-style table.
// All 85 panels render once; filtering only toggles [hidden], and GSAP Flip animates the reflow.
// grouped so each row of three carries a similar number of actives (labels in a row stay evenly filled)
const FEATURED = ['Daily Probiotic', 'Brain & Focus', 'Heart Health', 'Coenzyme Q10', 'Quercetin + Bromelain', 'Shilajit', 'Vitamin C 500', 'Turmeric', 'Biotin'];
const FX = { Capsules: 'capsule', Tablets: 'tablet', Powder: 'powder', Spray: 'spray', Paste: 'paste' };
const FACTS_SHOWN = 3;

function nutraItem(n) {
    return { type: 'nutra', id: n.id, name: n.name, pack: n.pack };
}

function formulaCard(n) {
    const extra = n.ingredients.length - FACTS_SHOWN;
    const rows = n.ingredients.map(([k, v]) => `<div><dt title="${esc(k)}">${esc(k)}</dt><dd>${esc(v || '')}</dd></div>`).join('');
    return `
      <article class="flabel" data-id="${n.id}" data-cat="${n.cat}" data-flip-id="${n.id}">
        <div class="flabel__band"><i class="flabel__tint" aria-hidden="true"></i><span class="flabel__cat">${esc(nutra.categories[n.cat])}</span><svg class="flabel__fx" viewBox="0 0 48 48" aria-hidden="true"><use href="#fx-${FX[n.format] || 'capsule'}"/></svg></div>
        <div class="flabel__body">
          <h3>${esc(n.name)}</h3>
          <p class="flabel__pack">${esc(n.pack)}</p>
          <i class="flabel__rule flabel__rule--heavy" aria-hidden="true"></i>
          <p class="flabel__fh" aria-hidden="true"><span>Key actives</span><span>Amount</span></p>
          <dl class="flabel__facts">${rows}</dl>
          ${extra > 0 ? `<button class="flabel__all" type="button" data-fall data-extra="${extra}" aria-expanded="false">+ ${extra} more</button>` : ''}
          <i class="flabel__rule flabel__rule--mid" aria-hidden="true"></i>
          <p class="flabel__benefit">${esc(n.benefits[0])}</p>
        </div>
        <div class="flabel__cta">
          <button class="flabel__add" type="button" data-fadd aria-pressed="false" aria-label="Add ${esc(n.name)} to the enquiry sheet"><span class="flabel__tick">${ic('plus')}</span><span data-label>Add to sheet</span></button>
          <button class="flabel__enq" type="button" data-fenquire aria-label="Enquire about ${esc(n.name)}">Enquire ${ic('arrow')}</button>
        </div>
      </article>`;
}

function renderFormulas() {
    const grid = $('#formula-grid');
    const rail = $('[data-frail]');
    if (!grid || !rail) return;
    const hl = $('.frail__hl', rail);
    const meta = $('[data-fmeta]');
    const more = $('[data-fmore]');
    const byId = new Map(NUTRA.map(n => [n.id, n]));
    const featured = FEATURED.map(name => NUTRA.find(n => n.name === name)).filter(Boolean);
    const ordered = [...featured, ...NUTRA.filter(n => !featured.includes(n))];
    const first = isNarrow() ? 4 : 9;
    const cats = [['all', 'All formulations', NUTRA.length], ...Object.entries(nutra.categories).map(([k, label]) => [k, label, NUTRA.filter(n => n.cat === k).length])];

    rail.insertAdjacentHTML('beforeend', cats.map(([k, label, count]) =>
        `<button class="frail__btn" type="button" data-cat="${k}" aria-pressed="${k === 'all'}"><i class="frail__sw" aria-hidden="true"></i><span>${esc(label)}</span><small>${count}</small></button>`).join(''));
    grid.innerHTML = ordered.map(formulaCard).join('');
    const cards = [...grid.children];
    let cat = 'all', expanded = false, refreshTimer;
    let cardReveal;
    const refresh = () => { clearTimeout(refreshTimer); refreshTimer = setTimeout(() => ScrollTrigger.refresh(), 150); };
    const shown = () => cat !== 'all' ? cards.filter(c => c.dataset.cat === cat) : expanded ? cards : cards.slice(0, first);

    const apply = (animate) => {
        // Let Flip own the entrance once the visitor changes which cards are shown.
        if (animate && cardReveal) {
            cardReveal.revert();
            cardReveal = null;
        }
        const show = new Set(shown());
        const state = animate && !reduced ? Flip.getState(cards) : null;
        const h0 = grid.offsetHeight;
        cards.forEach(c => { c.hidden = !show.has(c); });
        meta.innerHTML = cat !== 'all' ? `<b>${show.size}</b> ${show.size === 1 ? 'formulation' : 'formulations'} in ${esc(nutra.categories[cat])}`
            : expanded ? `All <b>${NUTRA.length}</b> formulations` : `Showing <b>${show.size}</b> of ${NUTRA.length} formulations`;
        more.hidden = cat !== 'all';
        more.textContent = expanded ? 'Show fewer' : `Show all ${NUTRA.length} formulations`;
        if (!state) return refresh();
        const h1 = grid.offsetHeight;
        Flip.from(state, {
            duration: 0.8, ease: 'expo.out', simple: true, prune: true, zIndex: 2,
            onEnter: els => gsap.fromTo(els, { opacity: 0, y: 28 }, { opacity: 1, y: 0, duration: 0.75, ease: 'expo.out', stagger: { amount: Math.min(0.45, els.length * 0.05) }, clearProps: 'opacity,transform' }),
            onLeave: els => gsap.to(els, { opacity: 0, scale: 0.96, duration: 0.25, ease: 'power1.in' }),
            onComplete: refresh
        });
        if (h0 !== h1) gsap.fromTo(grid, { height: h0 }, { height: h1, duration: 0.7, ease: 'expo.out', clearProps: 'height' });
    };

    // The highlight slides behind the active filter: down the rail on desktop, along the strip on phones.
    const moveHl = (btn, instant) => {
        const to = { x: btn.offsetLeft, y: btn.offsetTop, width: btn.offsetWidth, height: btn.offsetHeight };
        if (instant || reduced) gsap.set(hl, to);
        else gsap.to(hl, { ...to, duration: 0.6, ease: 'expo.out', overwrite: true });
        if (rail.scrollWidth > rail.clientWidth + 1) {
            rail.scrollTo({ left: btn.offsetLeft - (rail.clientWidth - btn.offsetWidth) / 2, behavior: instant || reduced ? 'auto' : 'smooth' });
        }
    };
    const activeBtn = () => $('[aria-pressed="true"]', rail);

    rail.addEventListener('click', e => {
        const b = e.target.closest('[data-cat]');
        if (!b || b.dataset.cat === cat) return;
        cat = b.dataset.cat;
        $$('[data-cat]', rail).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        moveHl(b);
        apply(true);
        track('formula_filter', { category: cat });
    });
    more.addEventListener('click', () => {
        expanded = !expanded;
        if (expanded) return apply(true);
        // collapse after scrolling back to the top of the library, so the reflow happens in view
        scrollThen($('#formulas .flib').getBoundingClientRect().top + scrollY - navBottom() - 24, () => apply(true));
    });
    grid.addEventListener('click', e => {
        const card = e.target.closest('.flabel');
        if (!card) return;
        const n = byId.get(card.dataset.id);
        if (e.target.closest('[data-fenquire]')) return goToSheet({ items: [nutraItem(n)], range: 'nutra' });
        const all = e.target.closest('[data-fall]');
        if (all) {
            const facts = $('.flabel__facts', card);
            const open = !facts.classList.contains('is-open');
            const h0 = facts.offsetHeight;
            facts.classList.toggle('is-open', open);
            all.setAttribute('aria-expanded', String(open));
            all.textContent = open ? 'Show less' : `+ ${all.dataset.extra} more`;
            if (reduced) return refresh();
            gsap.fromTo(facts, { height: h0 }, { height: facts.offsetHeight, duration: 0.55, ease: 'expo.out', clearProps: 'height', onComplete: refresh });
            return;
        }
        if (e.target.closest('[data-fadd]')) {
            const idx = getList().findIndex(i => i.type === 'nutra' && i.id === n.id && !i.brand);
            if (idx >= 0) removeFromList(idx);
            else { addToList(nutraItem(n)); bumpSheet(); }
        }
    });

    // Panels mirror the enquiry sheet: anything already in it shows as picked, here and after reloads.
    onListChange(list => {
        const ids = new Set(list.filter(i => i.type === 'nutra' && !i.brand).map(i => i.id));
        cards.forEach(c => {
            const on = ids.has(c.dataset.id);
            if (c.classList.contains('is-picked') === on) return;
            c.classList.toggle('is-picked', on);
            const b = $('[data-fadd]', c);
            b.setAttribute('aria-pressed', String(on));
            $('[data-label]', b).textContent = on ? 'In your sheet' : 'Add to sheet';
            $('.flabel__tick', b).innerHTML = ic(on ? 'check' : 'plus');
        });
    });

    apply(false);
    moveHl(activeBtn(), true);
    let lastW = innerWidth;
    addEventListener('resize', () => { if (innerWidth !== lastW) { lastW = innerWidth; moveHl(activeBtn(), true); } }, { passive: true });
    if (document.fonts) document.fonts.ready.then(() => moveHl(activeBtn(), true));

    // One authored moment: as each panel scrolls in, it "prints": the colour band wipes across,
    // the label rules draw, and the format mark drops onto the band. Text never waits on it.
    if (reduced) return;
    ScrollTrigger.create({
        trigger: rail, start: 'top 85%', once: true,
        onEnter: () => gsap.from($$('.frail__sw', rail), { scale: 0, duration: 0.8, stagger: 0.035, ease: 'back.out(2.6)', clearProps: 'transform' })
    });
    cardReveal = gsap.context(context => {
        const initialCards = shown();
        const art = (panels, selector) => panels.flatMap(card => $$(selector, card));

        // Set the artwork's start state before the first paint, even for cards below the fold.
        gsap.set(art(initialCards, '.flabel__tint, .flabel__rule'), { scaleX: 0 });
        gsap.set(art(initialCards, '.flabel__fx'), {
            y: -18, rotation: -35, scale: 0.6, autoAlpha: 0, transition: 'none'
        });

        const printCards = context.add(null, panels => gsap.timeline()
            .to(art(panels, '.flabel__tint'), { scaleX: 1, duration: 1.1, ease: 'expo.inOut', stagger: 0.08, clearProps: 'transform' }, 0)
            .to(art(panels, '.flabel__rule'), { scaleX: 1, duration: 1, ease: 'expo.out', stagger: 0.04, clearProps: 'transform' }, 0.3)
            .to(art(panels, '.flabel__fx'), {
                y: 0, rotation: 0, scale: 1, autoAlpha: 1, duration: 1, ease: 'back.out(2)', stagger: 0.08,
                clearProps: 'transform,opacity,visibility,transition'
            }, 0.4));

        ScrollTrigger.batch(initialCards, { start: 'top bottom', once: true, onEnter: printCards });
    });
}

/* ───────────── Overseas buyer quotes ───────────── */
// Verbatim from the client (December 2026). Keep every quote word for word; add no ratings, photos or logos.
// The section stays hidden while this list is empty.
// Shape: { name, role, place: 'City, Country', country: a key of VOICE_FLAGS, range: product line,
//          kind: 'surgical' | 'nutra' (tag icon), excerpt: an exact phrase of the quote for the closing ribbon, quote }
const VOICES = [
    {
        name: 'Ahmed Al Mansoori', role: 'Medical Supplies Importer', place: 'Dubai, UAE', country: 'ae', range: 'Surgical Products', kind: 'surgical',
        excerpt: 'Always delivers as promised',
        quote: 'Very happy with the product quality and professional service. The team is responsive, supportive, and always delivers as promised. We look forward to a long-term business relationship.'
    },
    {
        name: 'Mohammed Al-Kuwari', role: 'Nutraceuticals Distributor', place: 'Doha, Qatar', country: 'qa', range: 'Nutraceuticals', kind: 'nutra',
        excerpt: 'They understand our requirements',
        quote: 'Excellent experience working with Chase Healthcare & Wellness. They understand our requirements, offer competitive prices, and provide quick responses. Highly appreciated!'
    },
    {
        name: 'James Mwangi', role: 'Healthcare Products Importer', place: 'Nairobi, Kenya', country: 'ke', range: 'Surgical Disposables', kind: 'surgical',
        excerpt: 'Good product quality, timely communication',
        quote: 'Good product quality, timely communication, and professional coordination. We are satisfied with their service and look forward to doing more business together.'
    },
    {
        name: 'Markus Schneider', role: 'Healthcare Products Buyer', place: 'Germany', country: 'de', range: 'Healthcare Products', kind: 'surgical',
        excerpt: 'Committed to customer satisfaction',
        quote: 'Chase Healthcare & Wellness offers a good range of healthcare products with competitive pricing. Their team is helpful, professional, and committed to customer satisfaction.'
    },
    {
        name: 'Rajesh Shrestha', role: 'Medical Supplies Importer', place: 'Kathmandu, Nepal', country: 'np', range: 'Surgical Products', kind: 'surgical',
        excerpt: 'The delivery was completed on time as promised',
        quote: 'We are very satisfied with the surgical products supplied by Chase Healthcare & Wellness. The product quality is good, and the delivery was completed on time as promised. Their team is very supportive and responds quickly to our requirements.'
    },
    {
        name: 'Suman Adhikari', role: 'Surgical Products Distributor', place: 'Pokhara, Nepal', country: 'np', range: 'Surgical Disposables', kind: 'surgical',
        excerpt: 'Their communication and order coordination were excellent',
        quote: 'We had a very good experience working with Chase Healthcare & Wellness. They provided quality surgical products at competitive prices and ensured timely delivery. Their communication and order coordination were excellent.'
    },
    {
        name: 'Prakash Koirala', role: 'Nutraceutical Products Importer', place: 'Lalitpur, Nepal', country: 'np', range: 'Nutraceuticals', kind: 'nutra',
        excerpt: 'Smooth order processing and timely delivery',
        quote: 'We appreciate the quality of nutraceutical products and professional service provided by Chase Healthcare & Wellness. The team understood our requirements, shared all the necessary details on time, and ensured smooth order processing and timely delivery. We look forward to continuing our business relationship.'
    }
];

// Small flags drawn on a 30×20 grid. Nepal's pennant is narrow, so CSS draws it a little larger.
const VOICE_FLAGS = {
    ae: { name: 'UAE', svg: `<rect width="30" height="20" fill="#000"/><rect width="30" height="13.34" fill="#fff"/><rect width="30" height="6.67" fill="#00732f"/><rect width="8" height="20" fill="#ff0000"/>` },
    qa: { name: 'Qatar', svg: `<rect width="30" height="20" fill="#8a1538"/><polygon fill="#fff" points="0,0 8,0 11,1.11 8,2.22 11,3.33 8,4.44 11,5.56 8,6.67 11,7.78 8,8.89 11,10 8,11.11 11,12.22 8,13.33 11,14.44 8,15.56 11,16.67 8,17.78 11,18.89 8,20 0,20"/>` },
    ke: { name: 'Kenya', svg: `<rect width="30" height="20" fill="#fff"/><rect width="30" height="6" fill="#000"/><rect y="7" width="30" height="6" fill="#bb0000"/><rect y="14" width="30" height="6" fill="#006600"/><g stroke="#fff" stroke-width=".7" stroke-linecap="round"><line x1="11.4" y1="16.6" x2="18.6" y2="3.4"/><line x1="18.6" y1="16.6" x2="11.4" y2="3.4"/></g><ellipse cx="15" cy="10" rx="3.1" ry="6" fill="#000"/><ellipse cx="15" cy="10" rx="1.9" ry="6" fill="#bb0000"/><ellipse cx="15" cy="10" rx=".55" ry="1.3" fill="#fff"/>` },
    de: { name: 'Germany', svg: `<rect width="30" height="20" fill="#ffce00"/><rect width="30" height="13.34" fill="#dd0000"/><rect width="30" height="6.67" fill="#000"/>` },
    np: { name: 'Nepal', svg: `<path d="M6.2.7 21.4 10.4H11l11 8.9H6.2z" fill="#dc143c" stroke="#003893" stroke-width="1.1"/><path d="M8.2 5.6a1.8 1.8 0 0 0 3.6 0 1.9 1.2 0 0 1-3.6 0z" fill="#fff"/><circle cx="10" cy="4.5" r=".75" fill="#fff"/><circle cx="10.2" cy="14.8" r="1.4" fill="#fff"/><circle cx="10.2" cy="14.8" r="2.1" fill="none" stroke="#fff" stroke-width="1" stroke-dasharray=".7 .4"/>` }
};

const vflag = c => `<svg class="vflag${c === 'np' ? ' vflag--np' : ''}" viewBox="0 0 30 20" aria-hidden="true" focusable="false"><use href="#vflag-${c}" width="30" height="20"/></svg>`;
const vinitials = name => { const w = name.split(' '); return (w[0][0] + w[w.length - 1].split('-').pop()[0]).toUpperCase(); };
const vavatar = (v, cls = '') => `<span class="vavatar${cls}" aria-hidden="true">${vinitials(v.name)}${vflag(v.country)}</span>`;
const pad2 = n => String(n).padStart(2, '0');

function renderVoices() {
    const sec = $('#voices');
    if (!sec || !VOICES.length) return;
    const countries = [...new Set(VOICES.map(v => v.country))].filter(c => VOICE_FLAGS[c]);

    const panel = (v, i) => {
        const words = v.quote.split(/\s+/);
        // Short quotes set larger and long ones smaller, so every card fills the shared height evenly
        const size = words.length < 30 ? 'short' : words.length > 38 ? 'long' : 'mid';
        // Time on each quote grows with its length so it can be read in full
        const dur = Math.min(19000, Math.max(8000, words.length * 300 + 2500));
        return `
          <figure class="voice voice--${size}" role="tabpanel" id="voice-${i}" aria-labelledby="voice-tab-${i}" data-dur="${dur}">
            <span class="voice__tag">${ic(v.kind === 'nutra' ? 'capsule' : 'cross')} ${esc(v.range)}</span>
            <blockquote class="voice__quote"><p><span class="visually-hidden">${esc(v.quote)}</span><span aria-hidden="true">${words.map((w, k) => `<span class="voice__w" style="--i:${k}">${esc(w)}</span>`).join(' ')}</span></p></blockquote>
            <figcaption class="voice__by">${vavatar(v, ' vavatar--lg')}<span><b>${esc(v.name)}</b><small>${esc(v.role)} · ${esc(v.place)}</small></span></figcaption>
          </figure>`;
    };

    $('[data-voices]', sec).innerHTML = `
      <svg class="voices__sprite" aria-hidden="true" focusable="false">${countries.map(c => `<symbol id="vflag-${c}" viewBox="0 0 30 20">${VOICE_FLAGS[c].svg}</symbol>`).join('')}</svg>
      <ul class="voices__markets rv" aria-label="Where these buyers are based">${countries.map(c => `<li>${vflag(c)}${VOICE_FLAGS[c].name}</li>`).join('')}</ul>
      <div class="voices__shell rv">
        <div class="voices__people" role="tablist" aria-label="Choose a buyer">${VOICES.map((v, i) => `
          <button class="vperson" type="button" role="tab" id="voice-tab-${i}" aria-controls="voice-${i}" aria-selected="${i === 0}" tabindex="${i ? -1 : 0}" aria-label="${esc(v.name)}, ${esc(v.place)}">
            ${vavatar(v)}<span class="vperson__text" aria-hidden="true"><b>${esc(v.name)}</b><small>${esc(v.place)}</small></span>
            <span class="vperson__first" aria-hidden="true">${esc(v.name.split(' ')[0])}</span><span class="vperson__bar" aria-hidden="true"></span>
          </button>`).join('')}
        </div>
        <div class="voices__stage">
          <span class="voices__ring" aria-hidden="true"></span>
          <div class="voices__inner">
            <span class="voices__glyph" aria-hidden="true">&ldquo;</span>
            <div class="voices__progress" aria-hidden="true">${VOICES.map(() => '<span><i></i></span>').join('')}</div>
            <div class="voices__panels">${VOICES.map(panel).join('')}</div>
            <div class="voices__controls">
              <div class="voices__meta" aria-hidden="true">
                <span class="voices__count"><b>01</b> / ${pad2(VOICES.length)}</span>
                <span class="voices__status"><i></i><span data-voice-status>Auto-playing</span></span>
              </div>
              <div class="voices__btns">
                <button class="voices__btn" type="button" data-voice="prev" aria-label="Previous testimonial">${ic('left')}</button>
                <button class="voices__btn voices__btn--toggle" type="button" data-voice="toggle" aria-label="Pause testimonials">${ic('pause')}<span class="voices__btn-label">Pause</span></button>
                <button class="voices__btn" type="button" data-voice="next" aria-label="Next testimonial">${ic('right')}</button>
              </div>
            </div>
          </div>
        </div>
      </div>`;

    // Closing ribbon: only excerpts that really appear in their quote
    const ribbon = $('[data-voices-ribbon]', sec);
    const items = VOICES.filter(v => v.excerpt && v.quote.toLowerCase().includes(v.excerpt.toLowerCase()))
        .map(v => `<span class="voices__ribbon-item"><q>${esc(v.excerpt)}</q><small>${esc(v.place.split(',')[0])}</small></span>`).join('');
    if (ribbon && items) ribbon.innerHTML = `<div class="voices__ribbon-track"><div class="voices__ribbon-set">${items}</div><div class="voices__ribbon-set voices__ribbon-set--dup">${items}</div></div>`;
    else ribbon?.remove();

    sec.hidden = false;
    initVoices(sec);
}

// One quote at a time, moving on slowly. Buyers can be picked from the list (arrow keys, Home/End),
// with the arrows (phones), or by swiping the card. It plays by default and pauses with the pause button,
// while the keyboard is inside, off screen and in a hidden tab; it never starts under reduced motion.
function initVoices(sec) {
    const tabs = $$('.vperson', sec);
    const panels = $$('.voice', sec);
    if (!tabs.length || tabs.length !== panels.length) return;
    const shell = $('.voices__shell', sec);
    const stage = $('.voices__stage', sec);
    const panelWrap = $('.voices__panels', sec);
    const rail = $('.voices__people', sec);
    const countEl = $('.voices__count b', sec);
    const toggleBtn = $('[data-voice="toggle"]', sec);
    const segs = $$('.voices__progress span', sec);
    const statusEl = $('[data-voice-status]', sec);
    const desktop = matchMedia('(min-width: 961px)'); // quotes move on a little faster on a desktop screen

    let current = 0, started = false, elapsed = 0, last = 0, raf = 0;
    // Plays by default; only the pause button stops it (and keyboard focus inside, so it never moves under a keyboard user)
    let userPaused = reduced, focusPaused = false, inView = false;

    // Progress drives the buyer's tab and the story bar on the card, so a visitor can see the quotes move on
    const setProgress = p => {
        const v = p.toFixed(4);
        tabs[current].style.setProperty('--vp', v);
        segs[current]?.style.setProperty('--vp', v);
    };
    const centerTab = tab => {
        if (rail.scrollWidth <= rail.clientWidth + 1) return;
        rail.scrollTo({ left: Math.max(0, tab.offsetLeft - (rail.clientWidth - tab.offsetWidth) / 2), behavior: reduced ? 'auto' : 'smooth' });
    };

    function show(index, moveFocus) {
        index = (index + panels.length) % panels.length;
        tabs[current].style.setProperty('--vp', 0);
        segs[current]?.style.setProperty('--vp', 0);
        current = index;
        started = true;
        elapsed = 0;
        panels.forEach((p, k) => p.classList.toggle('is-active', k === index));
        segs.forEach((s, k) => s.classList.toggle('is-done', k < index));
        tabs.forEach((t, k) => {
            t.setAttribute('aria-selected', String(k === index));
            t.tabIndex = k === index ? 0 : -1;
        });
        if (countEl) countEl.textContent = pad2(index + 1);
        if (moveFocus) tabs[index].focus({ preventScroll: true });
        centerTab(tabs[index]);
        setProgress(0);
    }

    const running = () => started && inView && !userPaused && !focusPaused && !document.hidden;

    function tick(now) {
        raf = 0;
        if (!running()) return;
        if (last) elapsed += Math.min(now - last, 1000); // real time on slow machines too, but a frozen screen (over 1s) is not reading time
        last = now;
        const p = Math.min(1, elapsed / (+panels[current].dataset.dur * (desktop.matches ? 0.7 : 1)));
        setProgress(p);
        if (p >= 1) show(current + 1);
        raf = requestAnimationFrame(tick);
    }

    function sync() {
        const go = running();
        sec.classList.toggle('is-paused', !go);
        if (statusEl) statusEl.textContent = go ? 'Auto-playing' : userPaused ? 'Paused' : focusPaused ? 'Paused while you read' : 'Auto-playing';
        if (go && !raf) { last = 0; raf = requestAnimationFrame(tick); }
        else if (!go && raf) { cancelAnimationFrame(raf); raf = 0; }
    }

    function setUserPaused(value) {
        userPaused = value;
        toggleBtn.setAttribute('aria-label', value ? 'Play testimonials' : 'Pause testimonials');
        toggleBtn.innerHTML = `${ic(value ? 'play' : 'pause')}<span class="voices__btn-label">${value ? 'Play' : 'Pause'}</span>`;
        sync();
    }
    setUserPaused(userPaused);

    tabs.forEach((tab, k) => tab.addEventListener('click', () => { if (k !== current) show(k); }));
    rail.addEventListener('keydown', e => {
        const next = { ArrowRight: current + 1, ArrowDown: current + 1, ArrowLeft: current - 1, ArrowUp: current - 1, Home: 0, End: panels.length - 1 }[e.key];
        if (next === undefined) return;
        e.preventDefault();
        show(next, true);
    });

    sec.addEventListener('click', e => {
        const btn = e.target.closest('[data-voice]');
        if (!btn) return;
        const action = btn.dataset.voice;
        if (action === 'next') show(current + 1);
        else if (action === 'prev') show(current - 1);
        else if (action === 'toggle') {
            // Pressing play is a clear request to move on, even with the pointer or focus inside
            if (userPaused) focusPaused = false;
            setUserPaused(!userPaused);
        }
    });

    // Swipe the card on touch screens
    let sx = null, sy = 0;
    panelWrap.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') { sx = e.clientX; sy = e.clientY; } });
    panelWrap.addEventListener('pointerup', e => {
        if (sx === null) return;
        const dx = e.clientX - sx, dy = e.clientY - sy;
        sx = null;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) show(current + (dx < 0 ? 1 : -1));
    });
    panelWrap.addEventListener('pointercancel', () => { sx = null; });

    // Pause while the keyboard is inside
    shell.addEventListener('focusin', e => {
        let keyboard = true;
        try { keyboard = e.target.matches(':focus-visible'); } catch { /* older browsers */ }
        focusPaused = keyboard;
        sync();
    });
    shell.addEventListener('focusout', e => {
        if (e.relatedTarget && shell.contains(e.relatedTarget)) return;
        focusPaused = false;
        sync();
    });

    // Soft light that follows the cursor on the card
    stage.addEventListener('pointermove', e => {
        if (e.pointerType !== 'mouse') return;
        const r = stage.getBoundingClientRect();
        stage.style.setProperty('--mx', `${e.clientX - r.left}px`);
        stage.style.setProperty('--my', `${e.clientY - r.top}px`);
    });

    document.addEventListener('visibilitychange', sync);

    // The first quote is revealed when the card comes into view; the ambient loops stop off screen
    new IntersectionObserver(([e]) => {
        inView = e.isIntersecting;
        if (inView && !started) show(0);
        sync();
    }, { threshold: 0.2 }).observe(shell);
    new IntersectionObserver(([e]) => sec.classList.toggle('is-offscreen', !e.isIntersecting), { rootMargin: '120px 0px' }).observe(sec);
}

/* ───────────── Studio controls ───────────── */
let studioStage = null;
// "Online now" during Indian office hours; an honest reply promise otherwise
function initDeskStatus() {
    const ist = new Date(Date.now() + (330 + new Date().getTimezoneOffset()) * 60000);
    const mins = ist.getHours() * 60 + ist.getMinutes();
    const open = ist.getDay() !== 0 && mins >= 600 && mins < 1110;
    $$('[data-desk-status]').forEach(el => {
        el.classList.toggle('is-away', !open);
        const t = $('[data-desk-text]', el);
        if (t) t.textContent = open ? (el.dataset.on || 'Export desk online now on WhatsApp') : (el.dataset.off || 'Export desk replies within one business day');
    });
}

/* ───────────── Enquiry sheet ───────────── */
// Products picked on the page show as a count on the "Enquiry sheet" buttons (nav + phone bar).
function initWaFab() {
    const fab = $('.wa-fab');
    if (!fab) return;
    // set the text at click time so it carries the latest saved details and picked products
    fab.addEventListener('click', () => { fab.href = waLink(quickMessage()); track('whatsapp_enquiry', { source: 'sticky' }); });
}

function initBadges() {
    const badges = $$('[data-list-count]');
    onListChange(list => badges.forEach(b => { b.textContent = list.length; b.hidden = !list.length; }));
}

// Close any open product panel first (the page is frozen behind it), then go to the sheet.
function goToSheet(opts = {}) {
    if (isPanelOpen()) { closePanel(); setTimeout(() => openSheet(opts), 650); }
    else openSheet(opts);
}

// Glide to the sheet, then hand focus to the first empty detail
function scrollToSheet(done) {
    // phones stack the intro above the form, so go straight to the form there
    const el = isNarrow() ? $('#enquiry-sheet') : $('#enquire');
    if (!el) return done();
    const go = () => scrollThen(el.getBoundingClientRect().top + scrollY - navBottom() - 8, done);
    if (lenis && lenis.isStopped) setTimeout(go, 300); else go();
}

/* ───────────── Global buttons ───────────── */
// FAQ: one answer open at a time. Heights tween to "auto", answer lines rise out of masks, the plus spins
// into a cross, and the question crossing mid-screen gets its number highlighted.
function initFaq() {
    const items = $$('.faq__item');
    if (!items.length) return;
    const D = reduced ? 0 : 1;
    let active = -1;
    const roll = (i) => {
        if (i === active) return;
        active = i;
        items.forEach((it, k) => it.classList.toggle('is-current', k === i));
    };
    const open = (d) => {
        const a = $('.faq__a', d);
        d.open = true;
        d.classList.add('is-open');
        gsap.fromTo(a, { height: 0 }, { height: 'auto', duration: 0.75 * D, ease: 'expo.out', overwrite: true });
        gsap.to($('.faq__ic i', d), { rotate: 135, duration: 0.7 * D, ease: 'back.out(2.2)', overwrite: true });
        if (D) {
            d._split?.revert();
            d._split = SplitText.create($('p', a), { type: 'lines', mask: 'lines' });
            gsap.from(d._split.lines, { yPercent: 105, duration: 0.9, stagger: 0.06, ease: 'expo.out', delay: 0.08 });
        }
        roll(items.indexOf(d));
    };
    const close = (d) => {
        d.classList.remove('is-open');
        gsap.to($('.faq__ic i', d), { rotate: 0, duration: 0.5 * D, ease: 'power3.out', overwrite: true });
        gsap.to($('.faq__a', d), {
            height: 0, duration: 0.5 * D, ease: 'power3.inOut', overwrite: true,
            onComplete: () => { d.open = false; gsap.set($('.faq__a', d), { clearProps: 'height' }); d._split?.revert(); d._split = null; }
        });
    };
    items.forEach(d => $('summary', d).addEventListener('click', e => {
        e.preventDefault(); // we drive <details> ourselves so the height can animate
        if (d.classList.contains('is-open')) return close(d);
        items.filter(x => x !== d && x.classList.contains('is-open')).forEach(close);
        open(d);
    }));
    roll(0);
    if (reduced) return;

    // the question crossing the middle of the screen gets its number highlighted
    items.forEach((it, i) => ScrollTrigger.create({ trigger: it, start: 'top 55%', end: 'bottom 55%', onToggle: st => st.isActive && roll(i) }));

    // entrance: rules draw, questions rise line by line, icons spin in, the side panel follows
    const qs = SplitText.create($$('.faq__q'), { type: 'lines', mask: 'lines' });
    gsap.timeline({
        scrollTrigger: { trigger: '.faq__list', start: 'top 80%' }, defaults: { ease: 'expo.out' },
        onComplete: () => qs.revert() // plain text again, so later resizes re-wrap naturally
    })
        .from('.faq__rule', { scaleX: 0, duration: 1.3, stagger: 0.07, ease: 'power3.inOut' }, 0)
        .from(qs.lines, { yPercent: 105, duration: 1.1, stagger: 0.06 }, 0.15)
        .from('.faq__n', { y: 10, opacity: 0, duration: 0.8, stagger: 0.07 }, 0.3)
        .from('.faq__ic', { scale: 0, rotate: -120, duration: 1, stagger: 0.07, ease: 'back.out(2)' }, 0.35);
    gsap.timeline({ scrollTrigger: { trigger: '.faq__desk', start: 'top 85%' }, defaults: { ease: 'expo.out' } })
        .from('.faq__desk', { y: 40, opacity: 0, duration: 1.1 })
        .from('.faq__desk > *', { y: 14, opacity: 0, duration: 0.8, stagger: 0.06 }, 0.2);
}

// "Drag to turn" hints fade out once the visitor has touched the stage
function initDragHints() {
    $$('.studio__drag').forEach(h => h.parentElement.addEventListener('pointerdown', () => h.parentElement.classList.add('was-dragged'), { once: true }));
}

function initActions() {
    document.addEventListener('click', e => {
        const b = e.target.closest('[data-sheet]');
        if (b) {
            e.preventDefault();
            document.body.classList.remove('nav-open');
            goToSheet({ range: b.dataset.sheet || '' });
        }
        const d = e.target.closest('[data-dl]');
        if (d) {
            track('file_download', { file: d.dataset.dl });
            toast(`Downloading… Ready to order? <a class="link" href="#enquire" data-sheet>Fill the enquiry sheet</a>`);
        }
        const hs = e.target.closest('[data-focus]');
        if (hs && window.__stages?.hero) {
            selectOnStage(window.__stages.hero, hs.dataset.focus, null, HERO_SEQ);
        } else if (hs) openDetails(hs.dataset.focus);
    });
}

let toastTimer;
function toast(html) {
    const t = $('#toast');
    t.innerHTML = html;
    t.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('is-on'), 5200);
}

/* ───────────── Motion ───────────── */
const HERO_SEQ = ['bottle', 'eab', 'silicone', 'syringe'];

function initMotion() {
    const nav = $('.nav');
    ScrollTrigger.create({ start: 80, onUpdate: s => nav.classList.toggle('is-solid', s.scroll() > 80) });
    ScrollTrigger.create({ trigger: '#proof', start: 'top 60%', onEnter: () => document.body.classList.add('show-bar'), onLeaveBack: () => document.body.classList.remove('show-bar') });
    ScrollTrigger.create({ trigger: '#enquire', start: 'top 85%', end: 'bottom top', onToggle: st => document.body.classList.toggle('at-sheet', st.isActive) });

    initMarquee();
    initWhy();
    if (reduced) { $$('.rv').forEach(el => el.classList.add('in', 'settled')); return; }

    // Hero headline
    const h1 = $('.hero h1');
    if (h1) {
        const split = SplitText.create(h1, { type: 'lines, words', mask: 'lines' });
        gsap.from(split.words, { yPercent: 110, duration: 1.2, stagger: 0.045, ease: 'expo.out', delay: 0.2 });
        gsap.from('.hero [data-hero-in]', { y: 26, opacity: 0, duration: 1, stagger: 0.08, ease: 'expo.out', delay: 0.6 });
        gsap.to('.hero__copy', { yPercent: -12, opacity: 0.2, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
    }

    // Section titles: masked line reveal
    $$('[data-split]').forEach(el => {
        const s = SplitText.create(el, { type: 'lines', mask: 'lines' });
        gsap.from(s.lines, { yPercent: 105, duration: 1.1, stagger: 0.08, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 85%' } });
    });

    // Generic reveals. Each element rides its own GPU layer (force3D) while moving; when it lands the
    // inline styles are cleared so its CSS (hover lifts, transitions) takes over again.
    ScrollTrigger.batch('.rv', {
        start: 'top 90%',
        onEnter: els => {
            els.forEach(e => e.classList.add('in'));
            gsap.fromTo(els, { opacity: 0, y: 40 }, {
                opacity: 1, y: 0, duration: 1, stagger: 0.08, ease: 'expo.out', force3D: true, overwrite: true,
                onComplete: () => els.forEach(e => { gsap.set(e, { clearProps: 'opacity,transform' }); e.classList.add('settled'); })
            });
        }
    });

    // Proof: rules draw, stats rise out of masks, certs pop in
    const proof = $('.proof');
    if (proof) {
        const tl = gsap.timeline({ scrollTrigger: { trigger: proof, start: 'top 80%' } });
        tl.from('.proof__stats', { y: 40, opacity: 0, scale: 0.97, duration: 1.2, ease: 'expo.out' })
            .from('.stat__ic', { scale: 0.3, opacity: 0, rotate: -30, duration: 0.9, stagger: 0.08, ease: 'back.out(2)' }, 0.25)
            .from('.stat__num > *', { yPercent: 110, duration: 1.1, stagger: 0.1, ease: 'expo.out' }, 0.25)
            .from('.stat__label', { y: 14, opacity: 0, duration: 0.8, stagger: 0.1, ease: 'power3.out' }, 0.5)
            .from('.hospitals__label', { y: 16, opacity: 0, duration: 0.8, ease: 'power3.out' }, 0.6)
            .from('.marquee', { opacity: 0, duration: 1.2 }, 0.7);
    }
    initCertsMotion();

    // Counters
    $$('[data-count]').forEach(el => {
        const end = +el.dataset.count;
        const o = { v: 0 };
        gsap.to(o, { v: end, duration: 2.2, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 92%' }, onUpdate: () => { el.textContent = Math.round(o.v) + (el.dataset.suffix || ''); } });
    });

    // Process: progress track fills, nodes light up in sequence
    const proc = $('.process');
    if (proc) {
        const steps = $$('.step', proc);
        const fill = $('.track__fill', proc);
        gsap.fromTo(fill, { '--p': 0 }, {
            '--p': 1, ease: 'none',
            scrollTrigger: {
                trigger: '.steps', start: 'top 70%', end: 'bottom 60%', scrub: 0.6,
                onUpdate: s => steps.forEach((st, i) => st.classList.toggle('is-lit', s.progress >= i / (steps.length - 1) - 0.02))
            }
        });
        gsap.from(steps, { y: 40, opacity: 0, duration: 1, stagger: 0.12, ease: 'expo.out', scrollTrigger: { trigger: '.steps', start: 'top 82%' } });
    }


    // Final CTA glow follows pointer
    const cta = $('.final');
    if (cta) cta.addEventListener('pointermove', e => {
        const r = cta.getBoundingClientRect();
        cta.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100) + '%');
        cta.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100) + '%');
    });

    // Magnetic primary buttons (desktop)
    if (matchMedia('(hover: hover)').matches) {
        $$('.btn--magnet').forEach(b => {
            b.addEventListener('pointermove', e => {
                const r = b.getBoundingClientRect();
                gsap.to(b, { x: (e.clientX - r.left - r.width / 2) * 0.18, y: (e.clientY - r.top - r.height / 2) * 0.3, duration: 0.4, ease: 'power3.out' });
            });
            b.addEventListener('pointerleave', () => gsap.to(b, { x: 0, y: 0, duration: 0.7, ease: 'elastic.out(1, .4)' }));
        });
    }
}

// Why CHW: cards rise in as the section scrolls into view
function initWhy() {
    const sec = $('#why');
    if (!sec || reduced) return;
    gsap.from($$('.why-card', sec), { y: 40, opacity: 0, duration: .9, stagger: .1, ease: 'expo.out', scrollTrigger: { trigger: '.why__cards', start: 'top 82%' } });
    gsap.from('.why__cta', { y: 30, opacity: 0, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: '.why__cta', start: 'top 92%' } });
}

// Hospital logo marquee: seamless GSAP loop that surges and reverses with scroll velocity
function initMarquee() {
    const track = $('.marquee__track');
    if (!track) return;
    const base = track.querySelector('.marquee__set');
    // near-square logos (AIIMS, Apollo) get a taller box so every logo reads the same size
    const tag = img => { if (img.naturalWidth && img.naturalWidth / img.naturalHeight < 1.4) img.classList.add('is-tall'); };
    $$('img', base).forEach(img => img.complete ? tag(img) : img.addEventListener('load', () => tag(img), { once: true }));

    let loop, dir = 1;
    const build = () => {
        // repeat the set until one loop covers the widest screen twice, so there is never an empty stretch
        const setW = base.getBoundingClientRect().width;
        if (!setW) return;
        const need = Math.ceil((innerWidth * 2) / setW) + 1;
        $$('.marquee__set', track).slice(1).forEach(n => n.remove());
        for (let k = 1; k < need; k++) {
            const c = base.cloneNode(true);
            c.setAttribute('aria-hidden', 'true');
            $$('img', c).forEach(im => { im.alt = ''; });
            track.appendChild(c);
        }
        const ts = loop ? loop.timeScale() : 1;
        if (loop) loop.kill();
        gsap.set(track, { x: 0 });
        // move exactly one set width, then wrap; seamless because the copies are identical
        loop = gsap.to(track, { x: -setW, duration: setW / 70, ease: 'none', repeat: -1 });
        loop.timeScale(ts);
        if (reduced) loop.pause();
    };
    const ready = () => { build(); $$('img', track).forEach(tag); };
    if (document.readyState === 'complete') ready(); else window.addEventListener('load', ready, { once: true });
    requestAnimationFrame(build);
    let rt;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(build, 200); });
    if (reduced) return;

    const settle = gsap.delayedCall(0.25, () => loop && gsap.to(loop, { timeScale: dir, duration: 1.2, ease: 'power2.out' })).pause();
    ScrollTrigger.create({
        trigger: '.proof', start: 'top bottom', end: 'bottom top',
        onUpdate: st => {
            if (!loop) return;
            const v = st.getVelocity();
            if (Math.abs(v) > 30) dir = v > 0 ? 1 : -1;
            gsap.to(loop, { timeScale: dir * Math.min(6, 1 + Math.abs(v) / 350), duration: 0.25, overwrite: true });
            settle.restart(true);
        }
    });
    track.addEventListener('pointerenter', () => loop && gsap.to(loop, { timeScale: 0.2 * dir, duration: 0.6, overwrite: true }));
    track.addEventListener('pointerleave', () => loop && gsap.to(loop, { timeScale: dir, duration: 0.8, overwrite: true }));
}

// Certifications: gold rules draw, rings close, icons spring, names rise out of masks.
// The watermark seal idles in a slow spin; scroll speed surges it (and sets its direction), then it settles.
function initCertsMotion() {
    const sec = $('.certs-sec');
    if (!sec) return;
    gsap.timeline({ scrollTrigger: { trigger: sec, start: 'top 72%' }, defaults: { ease: 'expo.out' } })
        .from('.certs-seal', { scale: 0.7, rotate: -120, opacity: 0, duration: 2.2, ease: 'power3.out' }, 0)
        .from('.cert__rule', { scaleX: 0, transformOrigin: '0% 50%', duration: 1.4, stagger: 0.07, ease: 'power3.inOut' }, 0.15)
        .from('.certs-sec__head p, .certs-sec__head .btn', { y: 22, opacity: 0, duration: 1, stagger: 0.12 }, 0.35)
        .from('.cert__ring circle', { strokeDashoffset: 100, duration: 1.3, stagger: 0.08, ease: 'power2.inOut' }, 0.45)
        .from('.cert b > span', { yPercent: 115, duration: 1.1, stagger: 0.08 }, 0.6)
        .from('.cert__mark .ic', { scale: 0, rotate: -45, duration: 1, stagger: 0.08, ease: 'back.out(2.4)' }, 0.85)
        .from('.cert small, .cert__meta, .cert__go', { y: 12, opacity: 0, duration: 0.9, stagger: 0.04 }, 0.95);

    gsap.to('.certs-seal', { yPercent: -18, ease: 'none', scrollTrigger: { trigger: sec, start: 'top bottom', end: 'bottom top', scrub: true } });
    const spin = gsap.to('.certs-seal__spin', { rotation: 360, duration: 48, ease: 'none', repeat: -1, paused: true });
    let dir = 1;
    const settle = gsap.delayedCall(0.25, () => gsap.to(spin, { timeScale: dir, duration: 1.4, ease: 'power2.out' })).pause();
    ScrollTrigger.create({
        trigger: sec, start: 'top bottom', end: 'bottom top',
        onToggle: st => (st.isActive ? spin.play() : spin.pause()), // only spin while on screen
        onUpdate: st => {
            const v = st.getVelocity();
            if (Math.abs(v) > 30) dir = v > 0 ? 1 : -1;
            gsap.to(spin, { timeScale: dir * Math.min(14, 1 + Math.abs(v) / 180), duration: 0.25, overwrite: true });
            settle.restart(true);
        }
    });
}

/* ───────────── 3D boot ───────────── */
const SHEETS = () => [
    {
        id: 'dl-surgical', file: DL.surgical, title: 'Chase+ Surgical Range', subtitle: 'Sizes · packing · HSN codes', stat: '37', statLabel: 'SKUs', meta: 'CHW-Chase-Plus-Surgical-Range.xlsx',
        cols: ['Product', 'Size', 'Packing'], widths: [0.42, 0.3, 0.28],
        rows: surgical.items.flatMap(p => p.skus.map(k => [p.short, k.spec, k.pack]))
    },
    {
        id: 'dl-nutra', file: DL.nutra, title: 'Nutraceutical Formulas', subtitle: 'Composition · benefits · packing', stat: '85', statLabel: 'Formulas', meta: 'CHW-Nutraceutical-Formulations.xlsx',
        cols: ['Formulation', 'Category', 'Pack'], widths: [0.44, 0.32, 0.24],
        rows: NUTRA.map(n => [n.name, nutra.categories[n.cat], n.pack])
    }
];

function downloadFile(href, key) {
    const a = document.createElement('a');
    a.href = href; a.download = '';
    document.body.appendChild(a); a.click(); a.remove();
    track('file_download', { file: key });
    toast(`Downloading… Ready to order? <a class="link" href="#enquire" data-sheet>Fill the enquiry sheet</a>`);
}

// Data-saver, 2G or low-memory phones get the static product photos instead of 3D.
function lowPower() {
    const c = navigator.connection || {};
    return !!(c.saveData || /(^|-)2g$/.test(c.effectiveType || '') || (navigator.deviceMemory && navigator.deviceMemory <= 2));
}

async function boot3D() {
    if (lowPower()) { document.documentElement.classList.add('no-webgl', 'is-lite'); return; }
    // fetch the pack textures alongside the 3D code instead of after it (the scene reads them from cache)
    ['mark-green.webp', 'mark-cream.webp', 'tex-syringe-pouch.webp', 'tex-fixator-sachet.webp'].forEach(n => { new Image().src = IMG + n; });
    const S = await import('./three/scenes.js');
    if (!S.webglAvailable()) { document.documentElement.classList.add('no-webgl'); return; }
    document.documentElement.classList.add('has-webgl');
    window.__stages = {};
    const sectionScenes = [
        ['#globe-stage', async () => {
            const host = $('#globe-stage');
            window.__stages.globe = await S.reachScene(host);
            host.classList.add('is-ready');
        }],
        ['#studio-stage', async () => {
            const host = $('#studio-stage');
            studioStage = await S.studioScene(host, { labelOpts: labelOpts() });
            window.__stages.studio = studioStage;
            studioStage.setFinish(studio.finish);
            host.classList.add('is-ready');
            studioStage.on('select', (id, root) => selectOnStage(studioStage, 'studio', root, ['studio']));
            studioStage.on('background', closePanel);
        }],
        ['#cards-stage', async () => {
            const host = $('#cards-stage');
            const sheets = SHEETS();
            const st = await S.cardsScene(host, { cards: sheets });
            window.__stages.cards = st;
            host.classList.add('is-ready');
            st.on('select', id => { const c = sheets.find(x => x.id === id); if (c) downloadFile(c.file, id); });
            const labels = $$('[data-card]');
            st.on('hover', id => labels.forEach(l => l.classList.toggle('is-hot', l.dataset.card === id)));
            labels.forEach(l => {
                l.addEventListener('pointerenter', () => st.setHover(l.dataset.card));
                l.addEventListener('pointerleave', () => st.setHover(null));
            });
            if (!reduced) {
                ScrollTrigger.create({ trigger: '#downloads', start: 'top 80%', end: 'top 25%', scrub: 0.8, onUpdate: s => st.fan(s.progress) });
                ScrollTrigger.refresh();
            }
        }]
    ];
    // Section scenes build once each: as soon as one nears the screen, or earlier, one at a time in idle
    // moments while the visitor reads the hero, so they are usually ready before anyone scrolls to them.
    const idle = () => new Promise(r => ('requestIdleCallback' in window ? requestIdleCallback(r, { timeout: 1500 }) : setTimeout(r, 300)));
    const scenes = sectionScenes.map(([sel, fn]) => {
        let job = null;
        const el = $(sel);
        // A build still takes a few frames of main-thread time, so it waits for a pause in scrolling,
        // unless its section is already on screen (then an empty stage would be worse than a hitch).
        const onScreen = () => new Promise(r => el && new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); r(); } }).observe(el));
        const build = () => job || (job = Promise.race([whenCalm(), onScreen()]).then(fn).catch(err => console.warn('3D scene skipped:', sel, err)));
        if (el) new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); build(); } }, { rootMargin: '1400px 0px' }).observe(el);
        return build;
    });
    const heroHost = $('#hero-stage');
    const hero = await S.heroScene(heroHost, { labelOpts: labelOpts({ ...studio, brand: 'Your Brand', product: 'Biotin' }) });
    window.__stages.hero = hero;
    heroHost.classList.add('is-ready');
    hero.on('select', (id, root) => selectOnStage(hero, id, root, HERO_SEQ));
    hero.on('background', closePanel);
    if (!reduced) gsap.to(hero.offset, { y: 2.2, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
    const spots = $$('.hotspot', heroHost);
    const noSpots = matchMedia('(max-width: 860px), (hover: none)'); // hidden there, so skip the per-frame projection
    hero.on('frame', () => !noSpots.matches && spots.forEach(s => {
        const p = hero.project(s.dataset.focus);
        if (p) s.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
    }));
    hero.on('hover', id => spots.forEach(s => s.classList.toggle('is-hot', s.dataset.focus === id)));

    // hero is up: prebuild the section scenes one at a time while the visitor reads it
    setTimeout(async () => { for (const build of scenes) { await idle(); await build(); } }, 900);
}

/* ───────────── Init ───────────── */
function init() {
    $$('[data-wa-number]').forEach(el => { el.textContent = WA_DISPLAY; });
    $$('[data-year]').forEach(el => { el.textContent = new Date().getFullYear(); });
    renderRange();
    renderFormulas();
    renderVoices();
    initSmoothScroll();
    initDeskStatus();
    initBadges();
    initWaFab();
    initSheet({ scrollTo: scrollToSheet });
    initActions();
    initDragHints();
    initFaq();
    initMotion();
    $('.nav__burger')?.addEventListener('click', () => document.body.classList.toggle('nav-open'));
    $$('.nav__links a').forEach(a => a.addEventListener('click', () => document.body.classList.remove('nav-open')));
    const start = () => boot3D().catch(err => { console.warn('3D disabled:', err); document.documentElement.classList.add('no-webgl'); });
    start();
    window.addEventListener('load', () => ScrollTrigger.refresh());
}

init();
