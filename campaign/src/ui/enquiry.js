// Enquiries: products picked on the page plus one qualifying sheet (company, contact, buyer type, country,
// range, order volume, import licence, samples) become one pre-filled WhatsApp message or email.
import { saveEnquiry, emailDesk, mailtoLink, DESK_EMAIL } from './leads.js';
import { COUNTRIES, COMMON, country, flag, guessCountry, countryFromName, splitInternational, fullNumber } from '../../../js/dial.js';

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

export function buildMessage(items, p, { blank = '-' } = {}) {
    const out = [SHEET_TAG, ''];
    const who = p.name ? `${p.name}${p.title ? `, ${p.title}` : ''}` : '';
    const samples = p.samples === true ? 'Yes, please send samples first' : p.samples === false ? 'No' : '';
    [['Company', p.company], ['Name', who], ['Email', p.email], ['Phone', p.phone], ['Buyer type', p.buyer], ['Country', p.country], ['Range', p.range],
        ['Order volume', p.volume], ['Import licence', p.licence], ['Samples needed', samples]]
        .forEach(([k, v]) => out.push(`${k}: ${v || blank}`));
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

// Sticky WhatsApp button: the same details, filled from anything this visitor saved on the sheet
// and left blank for them to complete. The export desk skips messages that come in with these blank.
export function quickMessage() {
    const saved = store.get(PROFILE_KEY, {});
    return buildMessage(list, { ...saved, phone: fullNumber(saved.dial, saved.phone) }, { blank: '' });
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
// Every enquiry goes through this sheet. It only sends once every required detail is in, it is stored before
// WhatsApp or email opens (leads.js), and every message starts with the same tag so the export desk can skip
// anything that arrives without it.
export const SHEET_TAG = '*CHW EXPORT ENQUIRY SHEET*';
const REQUIRED = [['company', 'company name'], ['name', 'your name'], ['email', 'email'], ['phone', 'phone number'], ['country', 'country'],
    ['buyer', 'buyer type'], ['range', 'range'], ['volume', 'order volume'], ['licence', 'import licence']];
const EMAIL_RE = /^[^\s@]+@[^\s@]+[.][^\s@]+$/; // same pattern as firestore.rules
const NOT_BUYER = 'Not a buyer (student, job, vendor)';
export const RANGES = { surgical: 'Surgical disposables', nutra: 'Private-label nutraceuticals', both: 'Both in one container', extra: 'Hydration sachets / nebulizers' };

let sheet, form, intent = '', scrollToSheet = () => {};

function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function readProfile() {
    const fd = new FormData(form);
    const v = k => String(fd.get(k) || '').trim();
    return {
        company: v('company'), name: v('name'), title: v('title'), email: v('email'),
        dial: v('dial'), phoneRaw: v('phone'), phone: fullNumber(v('dial'), v('phone')),
        buyer: v('buyer'), country: v('country'), range: v('range'), volume: v('volume'), licence: v('licence'),
        samples: fd.get('samples') === 'yes', intent
    };
}

function missing(p) {
    return REQUIRED.filter(([k]) => !p[k] || (k === 'email' && !EMAIL_RE.test(p.email)))
        .map(([k, label]) => (k === 'email' && p.email ? 'a valid email' : k === 'phone' && p.phoneRaw ? (p.dial ? 'a valid phone number' : 'phone country code') : label));
}

/* Phone: country code picker. Starts from the buyer's own country (time zone, then browser language), follows the
   import country they type until they pick a code themselves, and a pasted +971... number sets its own code. */
let dialTouched = false;
function setDial(iso) {
    const sel = form.elements.dial;
    sel.value = iso && country(iso) ? iso : '';
    const c = country(sel.value);
    sheet.querySelector('[data-dial-show]').textContent = c ? `${flag(c.iso)} +${c.dial}` : '';
}
function initPhone(saved) {
    const sel = form.elements.dial;
    const opt = c => `<option value="${c.iso}">${esc(c.name)} (+${c.dial})</option>`;
    sel.innerHTML = '<option value="">Select country code</option>'
        + `<optgroup label="Common">${COMMON.map(iso => opt(country(iso))).join('')}</optgroup>`
        + `<optgroup label="All countries">${COUNTRIES.map(opt).join('')}</optgroup>`;
    if (saved.dial) dialTouched = true;
    setDial(saved.dial || guessCountry());
    sel.addEventListener('change', () => { dialTouched = true; setDial(sel.value); });
    form.elements.phone.addEventListener('input', e => {
        const split = splitInternational(e.target.value, sel.value);
        if (split) { dialTouched = true; setDial(split.iso); e.target.value = split.rest; }
    });
    form.elements.country.addEventListener('input', e => {
        const iso = !dialTouched && countryFromName(e.target.value);
        if (iso) setDial(iso);
    });
}

function refresh() {
    const p = readProfile();
    const notBuyer = p.buyer === NOT_BUYER;
    const need = missing(p);
    form.querySelectorAll('[type="submit"]').forEach(b => { b.disabled = notBuyer || need.length > 0; });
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

const DONE = {
    desktop: ['Your enquiry is ready', () => 'Send it from your phone or from WhatsApp on this computer. Nothing is sent until you tap send.'],
    phone: ['Your enquiry is ready', () => 'WhatsApp should have opened with your details filled in. Just tap send. We reply within one business day (IST).'],
    email: ['Enquiry sent', r => `It reached the export desk at ${DESK_EMAIL}. We reply to ${r.email} within one business day (IST).`],
    mail: ['Send it from your email', () => `We could not send it from this page. Open it in your email app, or copy it and send it to ${DESK_EMAIL}.`]
};

async function showDone(text, mode, record) {
    const done = sheet.querySelector('[data-done]');
    const desktop = mode === 'desktop';
    const byEmail = mode === 'email' || mode === 'mail';
    done.dataset.text = text;
    setDone(true);
    done.querySelector('[data-done-title]').textContent = DONE[mode][0];
    done.querySelector('[data-done-lead]').textContent = DONE[mode][1](record);
    done.querySelector('[data-done-open]').hidden = byEmail;
    done.querySelector('[data-done-open-label]').textContent = desktop ? 'Open WhatsApp on this computer' : 'Open WhatsApp again';
    const mail = done.querySelector('[data-done-mail]');
    mail.hidden = mode !== 'mail';
    mail.href = mailtoLink(record, text);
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
    ['company', 'name', 'title', 'email', 'phone', 'country'].forEach(k => { if (saved[k]) form.elements[k].value = saved[k]; });
    initPhone(saved);
    ['buyer', 'range', 'volume', 'licence'].forEach(k => saved[k] && setRadio(k, saved[k]));
    onListChange(items => { renderItems(items); refresh(); });
    form.addEventListener('input', e => {
        const q = e.target.closest('[data-qty]');
        if (q) setQty(+q.dataset.qty, q.value);
        refresh();
    });
    form.addEventListener('change', refresh);
    let via = 'whatsapp'; // for browsers without SubmitEvent.submitter
    form.addEventListener('click', e => {
        const rm = e.target.closest('[data-remove]');
        if (rm) removeFromList(+rm.dataset.remove);
        const send = e.target.closest('[name="via"]');
        if (send) via = send.value;
    });
    form.addEventListener('submit', e => {
        e.preventDefault();
        const p = readProfile();
        if (p.buyer === NOT_BUYER || missing(p).length) return refresh();
        const channel = (e.submitter && e.submitter.value) || via;
        store.set(PROFILE_KEY, {
            company: p.company, name: p.name, title: p.title, email: p.email, dial: p.dial, phone: p.phoneRaw, buyer: p.buyer,
            country: p.country, range: p.range, volume: p.volume, licence: p.licence
        });
        const text = buildMessage(list, p);
        const record = {
            ...p, channel, page: location.pathname, utm,
            products: list.map(it => describe(it).join('\n')).join('\n')
        };
        const meta = { items: list.length, buyer: p.buyer, range: p.range, volume: p.volume, licence: p.licence, country: p.country, samples: p.samples };
        // stored first, so the enquiry is kept even if the buyer never presses Send
        saveEnquiry(record).catch(err => console.warn('Enquiry not stored:', err.message));
        if (channel === 'email') return sendByEmail(record, text.replace(/\*/g, ''), meta);
        emailDesk(record, text.replace(/\*/g, '')).catch(err => console.warn('Desk email not sent:', err.message));
        if (isDesktop()) { track('whatsapp_enquiry', { ...meta, via: 'desktop' }); showDone(text, 'desktop', record); }
        else { openWhatsApp(text, meta); showDone(text, 'phone', record); }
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

// "Email this enquiry": sent straight to the export desk from the page, so it works without a mail app;
// if that fails, the done panel offers the buyer's own email app with everything filled in.
async function sendByEmail(record, text, meta) {
    const btn = form.querySelector('[name="via"][value="email"]');
    const label = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = 'Sending…';
    track('email_enquiry', meta);
    let sent = false;
    try {
        await Promise.race([emailDesk(record, text), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 10000))]);
        sent = true;
    } catch (err) { console.warn('Enquiry email not sent:', err.message); }
    btn.innerHTML = label;
    refresh();
    showDone(text, sent ? 'email' : 'mail', record);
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
