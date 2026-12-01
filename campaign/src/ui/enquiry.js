// WhatsApp enquiries: products picked on the page plus one qualifying sheet (company, buyer type, country,
// range, order volume, import licence) become a single pre-filled WhatsApp message.

export const WA_NUMBER = '919560369222';
export const WA_DISPLAY = '+91 95603 69222';
const LIST_KEY = 'chw-enquiry-list';
const PROFILE_KEY = 'chw-enquiry-profile';

const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } }
};

// Campaign attribution, captured once per visit
const params = new URLSearchParams(location.search);
const utm = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid', 'fbclid']
    .filter(k => params.get(k)).map(k => `${k.replace('utm_', '')}=${params.get(k)}`).join(' · ');

let list = store.get(LIST_KEY, []);
const subs = new Set();
const emit = () => { store.set(LIST_KEY, list); subs.forEach(fn => fn(list)); };
export const onListChange = fn => { subs.add(fn); fn(list); };

const keyOf = it => it.type + ':' + it.id + ':' + (it.skus || []).join('|') + ':' + (it.brand || '') + (it.product || '');

export function addToList(item, { silent = false } = {}) {
    const k = keyOf(item);
    const existing = list.find(i => keyOf(i) === k);
    if (!existing) list = [...list, { ...item, qty: item.qty || '' }];
    emit();
    if (!silent) track('add_to_enquiry', { item: item.name });
    return !existing;
}
export function removeFromList(idx) { list = list.filter((_, i) => i !== idx); emit(); }
export function setQty(idx, qty) { if (list[idx]) { list[idx] = { ...list[idx], qty }; store.set(LIST_KEY, list); } }
export function clearList() { list = []; emit(); }
export function getList() { return list; }

export function track(event, data = {}) {
    try {
        (window.dataLayer = window.dataLayer || []).push({ event, ...data });
        if (typeof window.gtag === 'function') window.gtag('event', event, data);
        if (typeof window.fbq === 'function' && event === 'whatsapp_enquiry') window.fbq('track', 'Contact');
    } catch { /* analytics optional */ }
}

function describe(it) {
    const lines = [];
    if (it.type === 'surgical') {
        lines.push(`${it.name} (Chase+)`);
        if (it.skus && it.skus.length) it.skus.forEach(s => lines.push(`   • ${s}`));
        else lines.push('   • Sizes: please share full size list');
    } else if (it.type === 'nutra') {
        lines.push(`${it.name} (private label / bulk)`);
        if (it.pack) lines.push(`   • Standard pack: ${it.pack}`);
    } else if (it.type === 'herbal') {
        lines.push(`${it.name} Capsules (Vitantra Ayurvedic)`);
        if (it.botanical) lines.push(`   • Botanical: ${it.botanical}`);
    } else if (it.type === 'label') {
        lines.push(`Private label: ${it.product} (${it.format})`);
        lines.push(`   • Brand name: ${it.brand || '-'}`);
        lines.push('   • Label & packaging design: to be finalised as per our requirements');
    } else {
        lines.push(it.name);
    }
    if (it.qty) lines.push(`   • Quantity: ${it.qty}`);
    return lines;
}

export function buildMessage(items, p) {
    const out = [SHEET_TAG, ''];
    [['Company', p.company], ['Buyer type', p.buyer], ['Country', p.country], ['Range', p.range], ['Order volume', p.volume], ['Import licence', p.licence]]
        .forEach(([k, v]) => out.push(`${k}: ${v || '-'}`));
    out.push('');
    if (items.length) {
        out.push(`*PRODUCTS (${items.length})*`);
        items.forEach((it, i) => describe(it).forEach((l, j) => out.push(j === 0 ? `${i + 1}. ${l}` : l)));
        out.push('');
    }
    if (p.intent) { out.push(p.intent); out.push(''); }
    out.push('Please send the price list, lead time and certificates for my market.');
    out.push('');
    out.push(`Sent from ${location.host || 'chw.co.in'}${location.pathname}${utm ? ' · ' + utm : ''}`);
    return out.join('\n');
}

export function waLink(text) {
    return `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(text)}`;
}

export const isDesktop = () => matchMedia('(hover: hover) and (pointer: fine)').matches && innerWidth > 860;

export function openWhatsApp(text, meta = {}) {
    track('whatsapp_enquiry', meta);
    launch(waLink(text));
}

function launch(href) {
    const a = document.createElement('a');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
}

/* ───────────── Export enquiry sheet (inline, #enquire) ───────────── */
// Every enquiry goes through this sheet. WhatsApp only opens once all six qualifying details are in, and
// every message starts with the same tag so the export desk can skip anything that arrives without it.
export const SHEET_TAG = '*CHW EXPORT ENQUIRY SHEET*';
const REQUIRED = [['company', 'company name'], ['buyer', 'buyer type'], ['country', 'country'], ['range', 'range'], ['volume', 'order volume'], ['licence', 'import licence']];
const NOT_BUYER = 'Not a buyer (student, job, vendor)';
export const RANGES = { surgical: 'Surgical disposables', nutra: 'Private-label nutraceuticals', both: 'Both in one container', extra: 'Hydration sachets / nebulizers' };

let sheet, form, intent = '', scrollToSheet = () => {};

function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function readProfile() {
    const fd = new FormData(form);
    const v = k => String(fd.get(k) || '').trim();
    return { company: v('company'), buyer: v('buyer'), country: v('country'), range: v('range'), volume: v('volume'), licence: v('licence'), intent };
}

function missing(p) { return REQUIRED.filter(([k]) => !p[k]).map(([, label]) => label); }

function refresh() {
    const p = readProfile();
    const notBuyer = p.buyer === NOT_BUYER;
    const need = missing(p);
    const btn = form.querySelector('[type="submit"]');
    btn.disabled = notBuyer || need.length > 0;
    sheet.querySelector('[data-not-buyer]').hidden = !notBuyer;
    const m = sheet.querySelector('[data-missing]');
    m.hidden = notBuyer || !need.length;
    m.textContent = need.length ? `Still needed: ${need.join(', ')}.` : '';
}

function renderItems(items) {
    const box = sheet.querySelector('[data-items]');
    box.innerHTML = items.length ? `
      <p class="sheet__label">Products you picked <small>add quantities if you know them</small></p>
      ${items.map((it, i) => `
      <div class="ci">
        ${it.photo ? `<img src="${esc(it.photo)}" alt="" width="48" height="48">` : `<span class="ci__ph"><i class="ic ic-${it.type === 'surgical' ? 'cross' : 'capsule'}"></i></span>`}
        <div class="ci__body">
          <strong>${esc(it.type === 'label' ? `${it.product} · ${it.brand || 'Your Brand'}` : it.name)}</strong>
          <small>${esc(it.type === 'surgical' ? ((it.skus || []).join(' / ') || 'All sizes') : it.type === 'label' ? `${it.format} · private label` : (it.pack || ''))}</small>
        </div>
        <input class="ci__qty" data-qty="${i}" value="${esc(it.qty || '')}" placeholder="Qty" aria-label="Quantity for ${esc(it.name || it.product)}">
        <button type="button" class="icon-btn icon-btn--sm" data-remove="${i}" aria-label="Remove ${esc(it.name || it.product)}"><i class="ic ic-x"></i></button>
      </div>`).join('')}` : '';
}

function setRadio(name, value) {
    const el = [...form.elements[name] || []].find(r => r.value === value);
    if (el) el.checked = true;
}

// surgical + nutraceutical picked separately means both in one container
function mergeRange(next) {
    const cur = readProfile().range;
    if (!next || cur === next || cur === RANGES.both) return;
    const pair = [RANGES.surgical, RANGES.nutra];
    setRadio('range', cur && pair.includes(cur) && pair.includes(next) ? RANGES.both : (cur && cur !== RANGES.extra ? cur : next));
}

function setDone(on) {
    form.hidden = on;
    sheet.querySelector('[data-done]').hidden = !on;
}

async function showDone(text, desktop) {
    const done = sheet.querySelector('[data-done]');
    done.dataset.text = text;
    setDone(true);
    done.querySelector('[data-done-lead]').textContent = desktop
        ? 'Send it from your phone or from WhatsApp on this computer. Nothing is sent until you tap send.'
        : 'WhatsApp should have opened with your details filled in. Just tap send. We reply within one business day (IST).';
    done.querySelector('[data-done-open-label]').textContent = desktop ? 'Open WhatsApp on this computer' : 'Open WhatsApp again';
    const qrBox = done.querySelector('[data-done-qr]');
    qrBox.hidden = !desktop;
    done.querySelector('[data-done-title]').focus({ preventScroll: true });
    if (!desktop) return;
    try {
        const { default: qrcode } = await import('qrcode-generator');
        // long enquiries make a dense code: keep the six details, shorten the product list
        let url = waLink(text);
        if (url.length > 900) url = waLink(buildMessage([], { ...readProfile(), intent: `Products: ${list.map(i => i.name || i.product).slice(0, 6).join(', ')}` }));
        const qr = qrcode(0, 'M');
        qr.addData(url);
        qr.make();
        done.querySelector('[data-qr]').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
        track('whatsapp_qr_shown');
    } catch (err) { qrBox.hidden = true; }
}

export function initSheet({ scrollTo } = {}) {
    sheet = document.getElementById('enquiry-sheet');
    if (!sheet) return;
    form = sheet.querySelector('form');
    if (scrollTo) scrollToSheet = scrollTo;
    const saved = store.get(PROFILE_KEY, {});
    ['company', 'country'].forEach(k => { if (saved[k]) form.elements[k].value = saved[k]; });
    ['buyer', 'range', 'volume', 'licence'].forEach(k => saved[k] && setRadio(k, saved[k]));
    onListChange(items => { renderItems(items); refresh(); });
    form.addEventListener('input', e => {
        const q = e.target.closest('[data-qty]');
        if (q) setQty(+q.dataset.qty, q.value);
        refresh();
    });
    form.addEventListener('change', refresh);
    form.addEventListener('click', e => {
        const rm = e.target.closest('[data-remove]');
        if (rm) removeFromList(+rm.dataset.remove);
    });
    form.addEventListener('submit', e => {
        e.preventDefault();
        const p = readProfile();
        if (p.buyer === NOT_BUYER || missing(p).length) return refresh();
        store.set(PROFILE_KEY, { company: p.company, buyer: p.buyer, country: p.country, range: p.range, volume: p.volume, licence: p.licence });
        const text = buildMessage(list, p);
        const meta = { items: list.length, buyer: p.buyer, range: p.range, volume: p.volume, licence: p.licence, country: p.country };
        if (isDesktop()) { track('whatsapp_enquiry', { ...meta, via: 'desktop' }); showDone(text, true); }
        else { openWhatsApp(text, meta); showDone(text, false); }
    });
    const done = sheet.querySelector('[data-done]');
    done.addEventListener('click', e => {
        if (e.target.closest('[data-done-open]')) { track('whatsapp_open', { via: isDesktop() ? 'desktop' : 'mobile' }); launch(waLink(done.dataset.text)); }
        if (e.target.closest('[data-done-copy]')) {
            const b = e.target.closest('[data-done-copy]');
            const ok = () => { b.classList.add('is-done'); b.lastChild.textContent = ' Copied'; setTimeout(() => { b.classList.remove('is-done'); b.lastChild.textContent = ' Copy message'; }, 1800); };
            (navigator.clipboard ? navigator.clipboard.writeText(done.dataset.text) : Promise.reject()).then(ok).catch(() => {
                const t = document.createElement('textarea'); t.value = done.dataset.text; document.body.appendChild(t); t.select();
                try { document.execCommand('copy'); ok(); } catch { /* ignore */ } t.remove();
            });
            track('whatsapp_copy');
        }
        if (e.target.closest('[data-done-edit]')) setDone(false);
    });
    refresh();
}

// Send a visitor to the sheet: add any products, pre-select the range, then focus the first empty detail.
export function openSheet({ items = [], range = '', note = '' } = {}) {
    if (!sheet) return;
    items.forEach(it => addToList(it, { silent: true }));
    mergeRange(RANGES[range] || '');
    if (note) intent = note;
    setDone(false);
    refresh();
    track('enquiry_open', { items: list.length, range });
    scrollToSheet(() => {
        const first = REQUIRED.map(([k]) => form.elements[k]).find(el => el && !(el.value || '').trim());
        const target = first ? (first.length ? first[0] : first) : form.querySelector('[type="submit"]');
        target?.focus({ preventScroll: true });
    });
}


function trapTab(e, root) {
    const f = [...root.querySelectorAll('button, [href], input, select, textarea, summary')].filter(el => !el.disabled && el.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

export { esc, trapTab };
