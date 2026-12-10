// CHW admin (admin.html): sign-in, live Firestore data, the Overview / Landing page / Website leads tabs,
// filters, follow-up status, notes, replies and CSV export. Helpers live in admin-util.js.
import * as U from './admin-util.js?v=20261207';
import { renderOverview } from './admin-overview.js?v=20261207';

const { esc, icon } = U;
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const norm = value => String(value ?? '').trim().toLowerCase();
const NIL = '<span class="nil">–</span>';

const PAGE_SIZE = 50;
const TABS = ['overview', 'enquiries', 'leads'];
const KIND_LIST = ['enquiries', 'leads'];
const splitView = matchMedia('(min-width: 1440px)');

let fb;
let authApi;
let auth;
let me = '';
let session = 0;
let unsubscribe = [];

const data = { enquiries: [], leads: [] };
const ready = { enquiries: false, leads: false };
const failed = { enquiries: null, leads: null };
const seen = { enquiries: null, leads: null };

const freshView = () => ({ q: '', status: 'all', days: 'all', f: {}, sort: { key: 'when', dir: -1 }, page: 1, selected: new Set() });
const views = { enquiries: freshView(), leads: freshView() };

let tab = 'overview';
let panel = null;      // { kind, id, confirm, deleting, draft, sig }
let pending = null;    // a record to open once its list has loaded
let bulkConfirm = 0;

const find = (kind, id) => data[kind].find(r => r.id === id);

// ── What each tab shows ──
const KINDS = {
    enquiries: {
        title: 'Landing page enquiries',
        tabTitle: 'Landing page',
        sub: 'Buyers who sent the enquiry sheet on the export page, or the same form in the popup on any page, on WhatsApp or by email.',
        one: 'enquiry',
        many: 'enquiries',
        panelLabel: 'Landing page enquiry',
        placeholder: 'Search company, name, email, phone, country or product',
        empty: 'No enquiries yet. When a buyer sends the enquiry sheet on the export page, or the popup on any page, it appears here straight away.',
        emptyLink: ['campaign/', 'Open the export page'],
        name: r => r.company || r.name || 'Enquiry',
        search: r => [r.company, r.name, r.title, r.email, r.phone, r.country, r.buyer, r.range, r.products],
        filters: [
            { key: 'range', all: 'All ranges', value: r => r.range },
            { key: 'buyer', all: 'All buyer types', value: r => r.buyer },
            { key: 'country', all: 'All countries', value: r => r.country },
            { key: 'samples', all: 'Samples: any', value: r => (r.samples ? 'Wants samples' : 'No samples') },
            { key: 'channel', all: 'Any channel', value: r => (r.channel === 'email' ? 'Sent by email' : 'Sent on WhatsApp') }
        ],
        columns: [
            { key: 'when', label: 'Received', sort: r => r.created_at || '' },
            { key: 'who', label: 'Company', sort: r => norm(r.company) },
            { key: 'country', label: 'Country', sort: r => norm(r.country) },
            { key: 'buyer', label: 'Buyer type', sort: r => norm(r.buyer) },
            { key: 'range', label: 'Range and volume', sort: r => norm(r.range) },
            { key: 'licence', label: 'Licence' },
            { key: 'status', label: 'Status', sort: U.statusRank },
            { key: 'reply', label: 'Reply' }
        ],
        csv: [
            ['Received', r => U.fullDate(r.created_at)], ['Status', r => U.statusLabel(U.statusOf(r))],
            ['Company', r => r.company], ['Name', r => r.name], ['Job title', r => r.title], ['Email', r => r.email], ['Phone', r => r.phone],
            ['Country', r => r.country], ['Buyer type', r => r.buyer], ['Range', r => r.range], ['Order volume', r => r.volume],
            ['Import licence', r => r.licence], ['Samples needed', r => (r.samples ? 'Yes' : 'No')],
            ['Sent via', r => (r.channel === 'email' ? 'Email' : 'WhatsApp')], ['Products', r => r.products],
            ['Notes', U.notesText], ['Page', r => r.page], ['Campaign tags', r => r.utm]
        ]
    },
    leads: {
        title: 'Website leads',
        tabTitle: 'Website leads',
        sub: 'Visitors on chw.co.in who left their details to download a PDF.',
        one: 'lead',
        many: 'leads',
        panelLabel: 'Website lead',
        placeholder: 'Search name, email, phone or page',
        empty: 'No website leads yet. They appear here when a visitor on chw.co.in downloads a PDF.',
        emptyLink: ['./', 'Open chw.co.in'],
        name: r => r.name || r.email || 'Lead',
        search: r => [r.name, r.email, r.phone, r.page, U.pageName(r.page)],
        filters: [
            { key: 'page', all: 'All pages', value: r => U.pageName(r.page) }
        ],
        columns: [
            { key: 'when', label: 'Received', sort: r => r.created_at || '' },
            { key: 'who', label: 'Name', sort: r => norm(r.name) },
            { key: 'phone', label: 'Phone' },
            { key: 'email', label: 'Email', sort: r => norm(r.email) },
            { key: 'page', label: 'Downloaded from', sort: r => norm(U.pageName(r.page)) },
            { key: 'status', label: 'Status', sort: U.statusRank },
            { key: 'reply', label: 'Reply' }
        ],
        csv: [
            ['Received', r => U.fullDate(r.created_at)], ['Status', r => U.statusLabel(U.statusOf(r))],
            ['Name', r => r.name], ['Phone', r => r.phone], ['Email', r => r.email],
            ['PDF page', r => U.pageName(r.page)], ['Page path', r => r.page], ['Notes', U.notesText]
        ]
    }
};

// ── Small pieces ──
function statusPicker(r, name) {
    const st = U.statusOf(r);
    return `<label class="status st-${st}"><span>${U.statusLabel(st)}</span>
        <select data-status-of="${esc(r.id)}" aria-label="Status of ${esc(name)}">${U.STATUSES.map(s =>
            `<option value="${s.id}"${s.id === st ? ' selected' : ''}>${s.label}</option>`).join('')}</select></label>`;
}

function replyButtons(kind, r, name) {
    const links = U.contactLinks(kind, r);
    const ref = `${kind}:${esc(r.id)}`;
    return (links.wa ? `<a class="ibtn ibtn--wa" href="${esc(links.wa)}" target="_blank" rel="noopener" data-reply="${ref}" title="Reply on WhatsApp" aria-label="Reply to ${esc(name)} on WhatsApp">${icon('wa')}</a>` : '')
        + (links.mail ? `<a class="ibtn" href="${esc(links.mail)}" data-reply="${ref}" title="Reply by email" aria-label="Email ${esc(name)}">${icon('mail')}</a>` : '');
}

const kv = (label, value) => `<div><dt>${label}</dt><dd>${value || NIL}</dd></div>`;
const safePath = path => /^\/(?!\/)/.test(String(path || ''));   // a site path, never //other-host

// ── Table rows ──
function rowHtml(kind, r, now) {
    const name = KINDS[kind].name(r);
    const id = esc(r.id);
    const late = U.waiting(r, now);
    const open = panel && panel.kind === kind && panel.id === r.id;
    const cls = `row${open ? ' is-open' : ''}`;
    const check = `<td class="c-check"><input type="checkbox" data-select="${id}"${views[kind].selected.has(r.id) ? ' checked' : ''} aria-label="Select ${esc(name)}"></td>`;
    const when = `<td class="c-when">${U.timeTag(r.created_at, now)}${late ? `<span class="late">${esc(late)}</span>` : ''}</td>`;
    const tail = `<td class="c-status">${statusPicker(r, name)}</td><td class="c-reply"><span class="replies">${replyButtons(kind, r, name)}</span></td>`;

    if (kind === 'enquiries') {
        const licence = r.licence === 'Yes' ? 'tag--green' : r.licence === 'In process' ? 'tag--gold' : 'tag--plain';
        const mobile = [r.name, r.country, r.range].filter(Boolean).map(esc).join(' · ');
        return `<tr class="${cls}" data-id="${id}">${check}${when}
            <td class="c-who"><button type="button" class="who" data-open="${id}">${esc(name)}</button><span class="sub">${esc(r.name)}${r.title ? `, ${esc(r.title)}` : ''}</span>${r.samples ? '<span class="tag tag--gold">Wants samples</span>' : ''}</td>
            <td class="c-country">${esc(r.country) || NIL}</td>
            <td class="c-buyer">${esc(r.buyer) || NIL}</td>
            <td class="c-range">${esc(r.range) || NIL}<span class="sub">${esc(r.volume)}</span></td>
            <td class="c-licence">${r.licence ? `<span class="tag ${licence}">${esc(r.licence)}</span>` : NIL}</td>
            <td class="c-m">${mobile}${r.samples ? ' · <b>Wants samples</b>' : ''}</td>
            ${tail}</tr>`;
    }
    const mobile = [`${U.pageName(r.page)} PDF`, r.phone].filter(Boolean).map(esc).join(' · ');
    return `<tr class="${cls}" data-id="${id}">${check}${when}
        <td class="c-who"><button type="button" class="who" data-open="${id}">${esc(name)}</button></td>
        <td class="c-phone">${r.phone ? `<a href="${esc(U.telHref(r.phone))}">${esc(r.phone)}</a>` : NIL}</td>
        <td class="c-email">${r.email ? `<a href="mailto:${esc(r.email)}">${esc(r.email)}</a>` : NIL}</td>
        <td class="c-page"><span class="tag tag--plain">${esc(U.pageName(r.page))}</span></td>
        <td class="c-m">${mobile}</td>
        ${tail}</tr>`;
}

function headHtml(kind, pageRows) {
    const v = views[kind];
    const allOn = pageRows.length > 0 && pageRows.every(r => v.selected.has(r.id));
    return `<tr><th class="c-check" scope="col"><input type="checkbox" data-select-all${allOn ? ' checked' : ''} aria-label="Select all on this page"></th>
        ${KINDS[kind].columns.map(c => {
            if (c.key === 'reply') return '<th class="c-reply" scope="col"><span class="sr">Reply</span></th>';
            if (!c.sort) return `<th class="c-${c.key}" scope="col">${c.label}</th>`;
            const on = v.sort.key === c.key;
            const dir = on ? (v.sort.dir < 0 ? 'descending' : 'ascending') : 'none';
            return `<th class="c-${c.key}" scope="col" aria-sort="${dir}"><button type="button" data-sort="${c.key}">${c.label}${icon(on ? (v.sort.dir < 0 ? 'down' : 'up') : 'sort', 'sort')}</button></th>`;
        }).join('')}</tr>`;
}

// ── Filtering and sorting ──
function filterRows(kind, { ignoreStatus = false } = {}) {
    const K = KINDS[kind];
    const v = views[kind];
    const q = norm(v.q);
    const since = v.days === 'all' ? 0 : Date.now() - Number(v.days) * U.DAY;
    return data[kind].filter(r =>
        (ignoreStatus || v.status === 'all' || U.statusOf(r) === v.status)
        && (!since || Date.parse(r.created_at) >= since)
        && K.filters.every(f => !v.f[f.key] || norm(f.value(r)) === v.f[f.key])
        && (!q || K.search(r).some(x => norm(x).includes(q))));
}

function sortRows(kind, rows) {
    const { key, dir } = views[kind].sort;
    const get = (KINDS[kind].columns.find(c => c.key === key) || {}).sort || (r => r.created_at || '');
    return [...rows].sort((a, b) => {
        const x = get(a);
        const y = get(b);
        return (x < y ? -1 : x > y ? 1 : 0) * dir || String(b.created_at || '').localeCompare(String(a.created_at || ''));
    });
}

const visibleRows = kind => sortRows(kind, filterRows(kind));
const isFiltered = kind => {
    const v = views[kind];
    return Boolean(v.q.trim() || v.status !== 'all' || v.days !== 'all' || Object.values(v.f).some(Boolean));
};

function clearFilters(kind) {
    const v = views[kind];
    Object.assign(v, { q: '', status: 'all', days: 'all', f: {}, page: 1 });
    const input = $(`#view-${kind} [data-q]`);
    if (input) input.value = '';
}

// ── Records tab ──
function buildView(kind) {
    const K = KINDS[kind];
    const root = $(`#view-${kind}`);
    root.setAttribute('aria-labelledby', `${kind}-h`);
    root.innerHTML = `
        <header class="head">
            <div class="head__text"><h1 id="${kind}-h">${K.title}</h1><p>${K.sub}</p></div>
            <div class="head__actions"><button type="button" class="btn btn--line" data-export title="Download the list as filtered">${icon('download')}Export CSV</button></div>
        </header>
        <div class="seg" role="group" aria-label="Filter by status" data-seg></div>
        <div class="tools">
            <label class="search">${icon('search')}<span class="sr">Search ${K.many}</span>
                <input type="search" data-q placeholder="${K.placeholder}" autocomplete="off" spellcheck="false"></label>
            <div class="tools__filters">
                ${K.filters.map(f => `<label class="pick"><span class="sr">${f.all}</span><select data-f="${f.key}"></select></label>`).join('')}
                <label class="pick"><span class="sr">Received</span><select data-days>
                    <option value="all">Any time</option><option value="1">Last 24 hours</option><option value="7">Last 7 days</option>
                    <option value="30">Last 30 days</option><option value="90">Last 90 days</option></select></label>
                <button type="button" class="link" data-clear hidden>Clear filters</button>
            </div>
        </div>
        <div class="sheet">
            <div class="sheet__scroll"><table class="grid grid--${kind}"><caption class="sr">${K.title}</caption><thead></thead><tbody></tbody></table></div>
            <div class="state" data-state hidden></div>
            <footer class="pager" data-pager hidden></footer>
        </div>`;

    const v = () => views[kind];
    const rerender = () => { v().page = 1; renderRecords(kind); };
    root.addEventListener('input', e => {
        if (e.target.matches('[data-q]')) { v().q = e.target.value; rerender(); }
    });
    root.addEventListener('change', e => {
        const t = e.target;
        if (t.matches('[data-f]')) { v().f[t.dataset.f] = t.value; rerender(); }
        else if (t.matches('[data-days]')) { v().days = t.value; rerender(); }
        else if (t.matches('[data-select-all]')) {
            const rows = pageRows(kind);
            rows.forEach(r => (t.checked ? v().selected.add(r.id) : v().selected.delete(r.id)));
            renderRecords(kind);
        } else if (t.matches('[data-select]')) {
            if (t.checked) v().selected.add(t.dataset.select);
            else v().selected.delete(t.dataset.select);
            renderRecords(kind);
        } else if (t.matches('[data-status-of]')) {
            t.previousElementSibling.textContent = U.statusLabel(t.value);
            t.parentElement.className = `status st-${t.value}`;
            changeStatus(kind, [t.dataset.statusOf], t.value);
        }
    });
    root.addEventListener('click', e => {
        const t = e.target;
        const seg = t.closest('[data-st]');
        if (seg) { v().status = seg.dataset.st; rerender(); return; }
        if (t.closest('[data-clear], [data-clear-all]')) { clearFilters(kind); renderRecords(kind); return; }
        if (t.closest('[data-export]')) { exportCsv(kind, visibleRows(kind)); return; }
        if (t.closest('[data-retry]')) { restartLive(); return; }
        const sort = t.closest('[data-sort]');
        if (sort) {
            const s = v().sort;
            if (s.key === sort.dataset.sort) s.dir *= -1;
            else Object.assign(s, { key: sort.dataset.sort, dir: sort.dataset.sort === 'when' ? -1 : 1 });
            rerender();
            return;
        }
        const page = t.closest('[data-page]');
        if (page) { v().page = Number(page.dataset.page); renderRecords(kind); root.scrollIntoView({ block: 'start' }); return; }
        const opener = t.closest('[data-open]');
        if (opener) { openRecord(kind, opener.dataset.open); return; }
        // A click anywhere else on a row opens it, unless it was on a control inside the row.
        const row = t.closest('tbody tr[data-id]');
        if (row && !t.closest('a, button, input, select, label')) openRecord(kind, row.dataset.id);
    });
}

function pageRows(kind) {
    const rows = visibleRows(kind);
    const start = (views[kind].page - 1) * PAGE_SIZE;
    return rows.slice(start, start + PAGE_SIZE);
}

function fillFilter(root, kind, f) {
    const select = $(`[data-f="${f.key}"]`, root);
    const groups = new Map();
    data[kind].forEach(r => {
        const raw = String(f.value(r) ?? '').trim();
        if (!raw) return;
        const key = norm(raw);
        const g = groups.get(key) || { label: raw, n: 0 };
        g.n++;
        groups.set(key, g);
    });
    const current = views[kind].f[f.key] || '';
    if (current && !groups.has(current)) groups.set(current, { label: current, n: 0 });
    const options = [...groups.entries()].sort((a, b) => b[1].n - a[1].n || a[1].label.localeCompare(b[1].label));
    const html = `<option value="">${f.all}</option>${options.map(([k, g]) => `<option value="${esc(k)}">${esc(g.label)} (${g.n})</option>`).join('')}`;
    if (select.optionsHtml !== html && document.activeElement !== select) {
        select.innerHTML = html;
        select.optionsHtml = html;
    }
    select.value = current;
    select.closest('.pick').classList.toggle('is-set', Boolean(current));
}

function stateHtml(kind, type) {
    const K = KINDS[kind];
    if (type === 'loading') return `<div class="skeleton" role="status" aria-label="Loading ${K.many}"><i></i><i></i><i></i><i></i></div>`;
    if (type === 'error') return `<div class="empty">${icon('alert')}<p><b>Couldn't load ${K.many}.</b> ${esc(failed[kind])}</p><button type="button" class="btn btn--line btn--sm" data-retry>Try again</button></div>`;
    if (type === 'none') return `<div class="empty">${icon('inbox')}<p>${K.empty}</p><a class="btn btn--line btn--sm" href="${K.emptyLink[0]}" target="_blank" rel="noopener">${K.emptyLink[1]}${icon('ext')}</a></div>`;
    return `<div class="empty">${icon('search')}<p>Nothing matches these filters.</p><button type="button" class="btn btn--line btn--sm" data-clear-all>Clear filters</button></div>`;
}

function renderRecords(kind) {
    const root = $(`#view-${kind}`);
    const K = KINDS[kind];
    const v = views[kind];
    const now = Date.now();
    const ids = new Set(data[kind].map(r => r.id));
    v.selected.forEach(id => ids.has(id) || v.selected.delete(id));

    const keep = keepFocus(root);
    const base = filterRows(kind, { ignoreStatus: true });
    $('[data-seg]', root).innerHTML = [{ id: 'all', label: 'All' }, ...U.STATUSES].map(s => {
        const n = s.id === 'all' ? base.length : base.filter(r => U.statusOf(r) === s.id).length;
        return `<button type="button" data-st="${s.id}" aria-pressed="${v.status === s.id}" class="st-${s.id}">${s.id === 'all' ? '' : '<i class="dot"></i>'}${s.label}<span class="n">${n}</span></button>`;
    }).join('');
    K.filters.forEach(f => fillFilter(root, kind, f));
    const days = $('[data-days]', root);
    days.value = v.days;
    days.closest('.pick').classList.toggle('is-set', v.days !== 'all');
    const q = $('[data-q]', root);
    if (q.value !== v.q && document.activeElement !== q) q.value = v.q;
    $('[data-clear]', root).hidden = !isFiltered(kind);

    const table = $('table', root);
    const state = $('[data-state]', root);
    const pager = $('[data-pager]', root);
    const rows = visibleRows(kind);
    const type = failed[kind] ? 'error' : !ready[kind] ? 'loading' : !data[kind].length ? 'none' : !rows.length ? 'nomatch' : '';
    table.hidden = Boolean(type);
    state.hidden = !type;
    pager.hidden = Boolean(type);
    if (type) {
        state.innerHTML = stateHtml(kind, type);
        keep();
        renderBulk();
        return;
    }

    const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    v.page = Math.min(Math.max(1, v.page), pages);
    const start = (v.page - 1) * PAGE_SIZE;
    const slice = rows.slice(start, start + PAGE_SIZE);
    $('thead', table).innerHTML = headHtml(kind, slice);
    const all = $('[data-select-all]', table);
    all.indeterminate = !all.checked && slice.some(r => v.selected.has(r.id));
    $('tbody', table).innerHTML = slice.map(r => rowHtml(kind, r, now)).join('');
    pager.innerHTML = `<span>${start + 1}–${start + slice.length} of ${U.plural(rows.length, K.one, K.many)}</span>${pages > 1
        ? `<span class="pager__btns"><button type="button" class="btn btn--line btn--sm" data-page="${v.page - 1}"${v.page === 1 ? ' disabled' : ''}>Previous</button>
           <button type="button" class="btn btn--line btn--sm" data-page="${v.page + 1}"${v.page === pages ? ' disabled' : ''}>Next</button></span>` : ''}`;
    keep();
    renderBulk();
}

// Re-rendering replaces the markup; put focus (and the caret) back on the same control.
function keepFocus(container) {
    const el = document.activeElement;
    if (!el || el === document.body || !container.contains(el)) return () => {};
    const attr = [...el.attributes].find(a => a.name === 'id' || (a.name.startsWith('data-') && a.name !== 'data-html'));
    if (!attr) return () => {};
    const selector = attr.name === 'id' ? `#${CSS.escape(attr.value)}` : `[${attr.name}="${CSS.escape(attr.value)}"]`;
    const { selectionStart: from, selectionEnd: to } = el;
    return () => {
        const next = $(selector, container);
        if (!next || next === document.activeElement) return;
        next.focus({ preventScroll: true });
        if (typeof from === 'number' && next.setSelectionRange) {
            try { next.setSelectionRange(from, to); } catch { /* not a text field */ }
        }
    };
}

// ── Bulk actions ──
function renderBulk() {
    const bar = $('#bulk');
    const n = tab === 'overview' ? 0 : views[tab].selected.size;
    bar.hidden = !n;
    if (!n) return;
    const K = KINDS[tab];
    $('#bulk-n').textContent = `${n} selected`;
    $('#bulk-delete span').textContent = bulkConfirm ? `Delete ${U.plural(n, K.one, K.many)}?` : 'Delete';
}

function bindBulk() {
    $('#bulk-status').addEventListener('change', e => {
        const status = e.target.value;
        e.target.value = '';
        if (status && tab !== 'overview') changeStatus(tab, [...views[tab].selected], status);
    });
    $('#bulk-export').addEventListener('click', () => {
        if (tab === 'overview') return;
        const chosen = views[tab].selected;
        exportCsv(tab, sortRows(tab, data[tab].filter(r => chosen.has(r.id))));
    });
    $('#bulk-delete').addEventListener('click', () => {
        if (tab === 'overview') return;
        if (!bulkConfirm) {
            bulkConfirm = setTimeout(() => { bulkConfirm = 0; renderBulk(); }, 4000);
            renderBulk();
            return;
        }
        clearTimeout(bulkConfirm);
        bulkConfirm = 0;
        const kind = tab;
        const ids = [...views[kind].selected];
        views[kind].selected.clear();
        removeRecords(kind, ids);
        renderRecords(kind);
    });
    $('#bulk-clear').addEventListener('click', () => {
        if (tab === 'overview') return;
        views[tab].selected.clear();
        renderRecords(tab);
    });
}

// ── Writes ──
async function changeStatus(kind, ids, status) {
    const previous = {};
    ids.forEach(id => {
        const r = find(kind, id);
        if (r && U.statusOf(r) !== status) previous[id] = U.statusOf(r);
    });
    const changed = Object.keys(previous);
    if (!changed.length) return;
    const s = session;
    const K = KINDS[kind];
    const what = changed.length === 1 ? K.name(find(kind, changed[0])) : U.plural(changed.length, K.one, K.many);
    try {
        const entry = await fb.setStatus(kind, changed, status, me);
        if (s !== session) return;
        toast(`${what} marked ${U.statusLabel(status)}`, {
            action: 'Undo',
            onAction: () => fb.undoStatus(kind, previous, entry).catch(error => toast(`Couldn't undo. ${error.message}`, { error: true }))
        });
    } catch (error) {
        if (s === session) toast(`Couldn't change the status. ${error.message}`, { error: true });
        renderAll();
    }
}

// Replying to a New record moves it to Contacted (with Undo), so the overview stays honest.
function markIfNew(kind, id) {
    const r = find(kind, id);
    if (r && U.statusOf(r) === 'new') changeStatus(kind, [id], 'contacted');
}

async function removeRecords(kind, ids) {
    const K = KINDS[kind];
    const what = ids.length === 1 ? K.name(find(kind, ids[0]) || {}) : U.plural(ids.length, K.one, K.many);
    try {
        await fb.deleteRecords(kind, ids);
        toast(`${what} deleted`);
    } catch (error) {
        toast(`Couldn't delete. ${error.message}`, { error: true });
        if (panel) panel.deleting = false;
    }
}

function exportCsv(kind, rows) {
    const K = KINDS[kind];
    if (!rows.length) { toast(`No ${K.many} to export.`); return; }
    const date = new Date().toISOString().slice(0, 10);
    U.downloadCsv(`chw-${kind === 'enquiries' ? 'landing-page-enquiries' : 'website-leads'}-${date}.csv`, K.csv, rows);
    toast(`Exported ${U.plural(rows.length, K.one, K.many)}`);
}

async function copy(text, done) {
    try {
        await navigator.clipboard.writeText(text);
        toast(done);
    } catch {
        toast("Couldn't copy. Your browser blocked the clipboard.", { error: true });
    }
}

function detailsText(kind, r) {
    const lines = kind === 'enquiries'
        ? [['Company', r.company], ['Name', [r.name, r.title].filter(Boolean).join(', ')], ['Email', r.email], ['Phone', r.phone],
            ['Country', r.country], ['Buyer type', r.buyer], ['Range', r.range], ['Order volume', r.volume],
            ['Import licence', r.licence], ['Samples', r.samples ? 'Yes' : 'No']]
        : [['Name', r.name], ['Email', r.email], ['Phone', r.phone], ['Downloaded', `${U.pageName(r.page)} PDF`]];
    lines.push(['Received', U.fullDate(r.created_at)], ['Status', U.statusLabel(U.statusOf(r))]);
    let text = lines.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`).join('\n');
    if (kind === 'enquiries' && r.products) text += `\n\nProducts:\n${r.products}`;
    return text;
}

// ── Record panel ──
function statusSection(r, now) {
    const st = U.statusOf(r);
    const last = r.status_by
        ? `${U.statusLabel(st)}, set by ${esc(U.who(r.status_by))} · ${esc(U.ago(r.status_at, now))}`
        : 'No reply recorded yet.';
    return `<section class="ps"><h3 id="status-h">Follow-up</h3>
        <div class="steps" role="group" aria-labelledby="status-h">${U.STATUSES.map(s =>
            `<button type="button" class="step st-${s.id}" data-set-status="${s.id}" aria-pressed="${s.id === st}"><i class="dot"></i>${s.label}</button>`).join('')}</div>
        <p class="ps__hint">${last}</p></section>`;
}

function timelineItem(kind, a, now) {
    const when = a.at ? `<time datetime="${esc(a.at)}" title="${esc(U.fullDate(a.at))}">${esc(U.ago(a.at, now))}</time>` : '';
    if (a.type === 'note') {
        const mine = a.by === me ? ` · <button type="button" class="link link--danger" data-remove-note="${a.index}">Delete</button>` : '';
        return `<li class="tl__note"><p>${esc(a.text)}</p><span class="tl__by">${esc(U.who(a.by))} · ${when}${mine}</span></li>`;
    }
    if (a.type === 'status') {
        return `<li class="tl__ev st-${esc(a.status)}"><i class="dot"></i><span>Marked <b>${esc(U.statusLabel(a.status))}</b> by ${esc(U.who(a.by))} · ${when}</span></li>`;
    }
    return `<li class="tl__ev"><i class="dot dot--start"></i><span>${kind === 'enquiries' ? 'Enquiry received' : 'Downloaded the PDF'} · ${when}</span></li>`;
}

function notesSection(kind, r, now) {
    const items = [...r.activity, { type: 'created', at: r.created_at }]
        .sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
    return `<section class="ps"><h3>Notes and activity</h3>
        <form class="note" data-note>
            <label class="sr" for="note-text">Add a note for the team</label>
            <textarea id="note-text" rows="2" maxlength="2000" placeholder="Add a note for the team, e.g. Sent the price list on WhatsApp"></textarea>
            <button type="submit" class="btn btn--primary btn--sm" data-add-note>Add note</button>
        </form>
        <ol class="tl">${items.map(a => timelineItem(kind, a, now)).join('')}</ol></section>`;
}

function actionsHtml(kind, r) {
    const links = U.contactLinks(kind, r);
    const ref = `${kind}:${esc(r.id)}`;
    return `<div class="pa">
        ${links.wa ? `<a class="btn btn--wa" href="${esc(links.wa)}" target="_blank" rel="noopener" data-reply="${ref}">${icon('wa')}WhatsApp</a>` : ''}
        ${links.mail ? `<a class="btn btn--line" href="${esc(links.mail)}" data-reply="${ref}">${icon('mail')}Email</a>` : ''}
        ${links.tel ? `<a class="btn btn--line btn--icon" href="${esc(links.tel)}" title="Call" aria-label="Call ${esc(r.phone)}">${icon('phone')}</a>` : ''}
        <button type="button" class="btn btn--line btn--icon" data-copy-details title="Copy details" aria-label="Copy details">${icon('copy')}</button>
    </div>
    <p class="pa__hint">Replies open with a message already written for you to edit.${U.statusOf(r) === 'new' ? ' Sending one marks this Contacted.' : ''}</p>`;
}

function footerHtml(kind) {
    const one = KINDS[kind].one;
    return `<footer class="pf">${panel.confirm
        ? `<p>Delete this ${one} for good? It can't be brought back.</p>
           <button type="button" class="btn btn--line btn--sm" data-delete-cancel>Keep it</button>
           <button type="button" class="btn btn--danger btn--sm" data-delete-confirm>Delete ${one}</button>`
        : `<button type="button" class="btn btn--line btn--sm" data-copy-link>${icon('link')}Copy link</button>
           <button type="button" class="btn btn--quiet-danger btn--sm" data-delete>${icon('trash')}Delete ${one}</button>`}</footer>`;
}

function enquiryPanel(r, now) {
    const late = U.waiting(r, now);
    const products = U.parseProducts(r.products);
    return `<header class="ph">
            <h2 id="panel-title" tabindex="-1">${esc(r.company || r.name)}</h2>
            <p class="ph__who">${esc(r.name)}${r.title ? `, ${esc(r.title)}` : ''}${r.country ? ` · ${esc(r.country)}` : ''}</p>
            <p class="ph__meta">${icon('clock')}Received ${esc(U.fullDate(r.created_at))} · sent ${r.channel === 'email' ? 'by email' : 'on WhatsApp'}</p>
            ${late ? `<p class="ph__late">${esc(late)} for a first reply</p>` : ''}
        </header>
        ${actionsHtml('enquiries', r)}
        ${statusSection(r, now)}
        <section class="ps"><h3>Contact</h3><dl class="kv">
            ${kv('Email', r.email && `<a href="mailto:${esc(r.email)}">${esc(r.email)}</a>`)}
            ${kv('Phone', r.phone && `<a href="${esc(U.telHref(r.phone))}">${esc(r.phone)}</a>`)}
            ${r.title ? kv('Job title', esc(r.title)) : ''}
        </dl></section>
        <section class="ps"><h3>Qualification</h3><dl class="kv kv--2">
            ${kv('Buyer type', esc(r.buyer))}${kv('Import country', esc(r.country))}
            ${kv('Range', esc(r.range))}${kv('Order volume', esc(r.volume))}
            ${kv('Import licence', esc(r.licence))}${kv('Samples', r.samples ? '<b class="yes">Yes, wants samples</b>' : 'No')}
        </dl></section>
        <section class="ps"><h3>Products <span class="count">${products.length}</span></h3>
            ${products.length
                ? `<ol class="prods">${products.map(p => `<li><b>${esc(p.name)}</b>${p.details.map(d => `<span>${esc(d)}</span>`).join('')}</li>`).join('')}</ol>`
                : '<p class="muted">No products picked. They sent the sheet only.</p>'}
        </section>
        ${notesSection('enquiries', r, now)}
        <section class="ps"><h3>Source</h3><dl class="kv">
            ${kv('Form', /#popup$/.test(r.page || '') ? 'Welcome popup' : 'Enquiry sheet on the export page')}
            ${kv('Page', esc(r.page))}
            ${kv('Campaign tags', r.utm ? esc(r.utm) : '<span class="muted">None, a direct visit</span>')}
        </dl></section>
        ${footerHtml('enquiries')}`;
}

function leadPanel(r, now) {
    const late = U.waiting(r, now);
    const digits = String(r.phone || '').replace(/\D/g, '');
    const assumedIndia = !String(r.phone || '').trim().startsWith('+') && (digits.length === 10 || (digits.length === 11 && digits.startsWith('0')));
    const page = U.pageName(r.page);
    return `<header class="ph">
            <h2 id="panel-title" tabindex="-1">${esc(r.name || r.email)}</h2>
            <p class="ph__who">Downloaded the ${esc(page)} PDF</p>
            <p class="ph__meta">${icon('clock')}${esc(U.fullDate(r.created_at))}</p>
            ${late ? `<p class="ph__late">${esc(late)} for a first reply</p>` : ''}
        </header>
        ${actionsHtml('leads', r)}
        ${statusSection(r, now)}
        <section class="ps"><h3>Contact</h3><dl class="kv">
            ${kv('Email', r.email && `<a href="mailto:${esc(r.email)}">${esc(r.email)}</a>`)}
            ${kv('Phone', r.phone && `<a href="${esc(U.telHref(r.phone))}">${esc(r.phone)}</a>`)}
        </dl>${assumedIndia ? '<p class="ps__hint">No country code was typed, so WhatsApp treats this as an Indian number (+91).</p>' : ''}</section>
        <section class="ps"><h3>Downloaded from</h3><dl class="kv">
            ${kv('Page', safePath(r.page) ? `<a href="${esc(r.page)}" target="_blank" rel="noopener">${esc(page)}${icon('ext')}</a>` : esc(page))}
            ${kv('Path', esc(r.page))}
        </dl></section>
        ${notesSection('leads', r, now)}
        ${footerHtml('leads')}`;
}

function openRecord(kind, id) {
    history.pushState({ panel: true }, '', `#${kind}/${encodeURIComponent(id)}`);
    route();
}

function closeRecord() {
    if (!panel) return;
    if (history.state && history.state.panel) history.back();
    else {
        history.replaceState(null, '', `#${panel.kind}`);
        route();
    }
}

function stepRecord(delta) {
    if (!panel) return;
    const list = visibleRows(panel.kind);
    const next = list[list.findIndex(r => r.id === panel.id) + delta];
    if (!next) return;
    history.replaceState(history.state, '', `#${panel.kind}/${encodeURIComponent(next.id)}`);
    route();
}

function showPanel(kind, id) {
    if (!ready[kind]) { pending = { kind, id }; return; }
    pending = null;
    if (!find(kind, id)) {
        toast(`That ${KINDS[kind].one} isn't here any more. It may have been deleted.`);
        history.replaceState(null, '', `#${kind}`);
        hidePanel();
        return;
    }
    const fresh = !panel || panel.kind !== kind || panel.id !== id;
    if (fresh) panel = { kind, id, confirm: false, deleting: false, draft: '', sig: '' };
    $('#panel').hidden = false;
    $('#app').classList.add('has-panel');
    setOverlay();
    renderPanel();
    if (fresh) {
        $('#panel-body').scrollTop = 0;
        $('#panel-title').focus({ preventScroll: true });
    }
}

function hidePanel() {
    if (!panel) return;
    const { kind, id } = panel;
    panel = null;
    $('#panel').hidden = true;
    $('#app').classList.remove('has-panel');
    setOverlay();
    const opener = $(`#view-${kind} [data-open="${CSS.escape(id)}"]`);
    if (opener) opener.focus({ preventScroll: true });
}

// Below 1440px the panel covers the list, so the rest of the page is made inert behind a scrim.
function setOverlay() {
    const overlay = Boolean(panel) && !splitView.matches;
    $('#scrim').hidden = !overlay;
    $('#main').inert = overlay;
    $('#tabbar').inert = overlay;
    document.body.classList.toggle('is-locked', overlay);
}

function renderPanel() {
    if (!panel) return;
    const { kind, id } = panel;
    const r = find(kind, id);
    if (!r) {
        const message = panel.deleting ? '' : `This ${KINDS[kind].one} was deleted by another admin.`;
        history.replaceState(null, '', `#${kind}`);
        hidePanel();
        if (message) toast(message);
        return;
    }
    const now = Date.now();
    const list = visibleRows(kind);
    const index = list.findIndex(x => x.id === id);
    const sig = JSON.stringify([r.activity, r.status, r.status_at, panel.confirm, index, list.length, me, Math.floor(now / 60e3)]);
    if (sig === panel.sig) return;
    panel.sig = sig;

    $('#panel-kind').textContent = KINDS[kind].panelLabel;
    $('#panel-pos').textContent = index >= 0 ? `${index + 1} of ${list.length}` : '';
    $('#panel [data-step="-1"]').disabled = index <= 0;
    $('#panel [data-step="1"]').disabled = index < 0 || index >= list.length - 1;

    const body = $('#panel-body');
    const keep = keepFocus(body);
    const scroll = body.scrollTop;
    body.innerHTML = kind === 'enquiries' ? enquiryPanel(r, now) : leadPanel(r, now);
    const text = $('#note-text');
    text.value = panel.draft;
    body.scrollTop = scroll;
    keep();
}

function bindPanel() {
    const el = $('#panel');
    el.addEventListener('click', e => {
        const t = e.target;
        if (!panel) return;
        const { kind, id } = panel;
        const r = find(kind, id);
        if (t.closest('[data-close]')) closeRecord();
        else if (t.closest('[data-step]')) stepRecord(Number(t.closest('[data-step]').dataset.step));
        else if (t.closest('[data-set-status]')) changeStatus(kind, [id], t.closest('[data-set-status]').dataset.setStatus);
        else if (t.closest('[data-copy-details]') && r) copy(detailsText(kind, r), 'Details copied');
        else if (t.closest('[data-copy-link]')) copy(`${location.origin}${location.pathname}#${kind}/${encodeURIComponent(id)}`, 'Link copied. Anyone signed in as an admin can open it.');
        else if (t.closest('[data-delete]')) {
            panel.confirm = true;
            renderPanel();
            $('#panel [data-delete-cancel]').focus();
        } else if (t.closest('[data-delete-cancel]')) {
            panel.confirm = false;
            renderPanel();
            $('#panel [data-delete]').focus();
        } else if (t.closest('[data-delete-confirm]')) {
            panel.deleting = true;
            removeRecords(kind, [id]);
        } else if (t.closest('[data-remove-note]') && r) {
            const stored = r.activityRaw[Number(t.closest('[data-remove-note]').dataset.removeNote)];
            if (stored) fb.removeActivity(kind, id, stored).catch(error => toast(`Couldn't delete the note. ${error.message}`, { error: true }));
        }
    });
    el.addEventListener('input', e => {
        if (panel && e.target.id === 'note-text') panel.draft = e.target.value;
    });
    el.addEventListener('keydown', e => {
        if (e.target.id === 'note-text' && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            e.target.form.requestSubmit();
        }
    });
    el.addEventListener('submit', async e => {
        e.preventDefault();
        if (!panel) return;
        const { kind, id } = panel;
        const text = $('#note-text').value.trim();
        if (!text) { $('#note-text').focus(); return; }
        const button = $('#panel [data-add-note]');
        button.disabled = true;
        try {
            await fb.addNote(kind, id, text, me);
            if (panel && panel.id === id) {
                panel.draft = '';
                panel.sig = '';
                renderPanel();
            }
        } catch (error) {
            toast(`Couldn't save the note. ${error.message}`, { error: true });
            const again = $('#panel [data-add-note]');
            if (again) again.disabled = false;
        }
    });
    $('#scrim').addEventListener('click', closeRecord);
    splitView.addEventListener('change', setOverlay);
}

// ── Toast ──
let toastTimer;
function toast(message, { action, onAction, error = false } = {}) {
    const el = $('#toast');
    clearTimeout(toastTimer);
    el.classList.toggle('is-error', error);
    el.innerHTML = `<span>${esc(message)}</span>${action ? `<button type="button">${esc(action)}</button>` : ''}`;
    el.classList.add('is-on');
    if (action) $('button', el).addEventListener('click', () => { hideToast(); onAction(); }, { once: true });
    toastTimer = setTimeout(hideToast, action ? 8000 : 4500);
}
function hideToast() {
    $('#toast').classList.remove('is-on');
}

// ── Shell ──
function updateBadges() {
    let total = 0;
    KIND_LIST.forEach(kind => {
        const n = ready[kind] ? data[kind].filter(r => U.statusOf(r) === 'new').length : 0;
        total += n;
        $$(`[data-count="${kind}"]`).forEach(el => {
            el.textContent = n > 99 ? '99+' : String(n);
            el.hidden = !n;
            el.title = `${U.plural(n, KINDS[kind].one, KINDS[kind].many)} need a reply`;
        });
    });
    const name = tab === 'overview' ? 'Overview' : KINDS[tab].tabTitle;
    document.title = `${total ? `(${total}) ` : ''}${name} · CHW Admin`;
}

function updateLive() {
    const failedAny = KIND_LIST.some(k => failed[k]);
    const state = !navigator.onLine || failedAny ? 'off' : KIND_LIST.every(k => ready[k]) ? 'on' : 'wait';
    const text = { on: 'Live', off: navigator.onLine ? 'Not connected' : 'Offline', wait: 'Connecting' }[state];
    $$('[data-live]').forEach(el => {
        el.dataset.live = state;
        $('span', el).textContent = text;
        el.title = state === 'on' ? 'New enquiries and leads appear without refreshing.' : '';
    });
}

function showTab(next) {
    tab = next;
    $$('[data-view]').forEach(el => { el.hidden = el.dataset.view !== tab; });
    $$('[data-tab]').forEach(a => {
        if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
    });
    if (bulkConfirm) { clearTimeout(bulkConfirm); bulkConfirm = 0; }
    window.scrollTo(0, 0);
}

function renderAll(changed) {
    updateBadges();
    if (tab === 'overview') renderOverview({ enquiries: data.enquiries, leads: data.leads, ready });
    else if (!changed || changed === tab) renderRecords(tab);
    renderPanel();
    renderBulk();
}

function route() {
    const [name, rawId] = location.hash.slice(1).split('/');
    const next = TABS.includes(name) ? name : 'overview';
    let id = '';
    try { id = rawId ? decodeURIComponent(rawId) : ''; } catch { id = ''; }
    if (next !== tab) showTab(next);
    if (id && next !== 'overview') showPanel(next, id);
    else if (panel) hidePanel();
    renderAll();
}

function goTo(kind, setup) {
    clearFilters(kind);
    setup(views[kind]);
    if (location.hash === `#${kind}`) route();
    else location.hash = kind;
}

function bindShell() {
    window.addEventListener('hashchange', route);
    window.addEventListener('popstate', route);
    window.addEventListener('online', updateLive);
    window.addEventListener('offline', updateLive);

    document.addEventListener('click', e => {
        const t = e.target;
        const reply = t.closest('[data-reply]');
        if (reply) {
            const [kind, id] = reply.dataset.reply.split(':');
            markIfNew(kind, id);
            return;
        }
        const mark = t.closest('[data-mark]');
        if (mark) {
            const [kind, id] = mark.dataset.mark.split(':');
            changeStatus(kind, [id], 'contacted');
            return;
        }
        const status = t.closest('[data-goto]');
        if (status) {
            e.preventDefault();
            const [kind, st] = status.dataset.goto.split(':');
            goTo(kind, v => { v.status = st; });
            return;
        }
        const filter = t.closest('[data-goto-filter]');
        if (filter) {
            e.preventDefault();
            const [kind, key, ...value] = filter.dataset.gotoFilter.split(':');
            goTo(kind, v => { v.f[key] = value.join(':'); });
            return;
        }
        // Records opened from the overview come back to it when closed.
        const inbox = t.closest('a.inbox__main');
        if (inbox && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
            e.preventDefault();
            const [kind, id] = inbox.getAttribute('href').slice(1).split('/');
            openRecord(kind, decodeURIComponent(id));
        }
    });

    document.addEventListener('keydown', e => {
        if (document.body.dataset.screen !== 'app' || e.altKey || e.metaKey || e.ctrlKey) return;
        if (e.key === 'Escape' && panel) {
            if (e.target.closest('select')) return;
            closeRecord();
            return;
        }
        if (e.target.closest('input, textarea, select, [contenteditable]')) return;
        if (e.key === '/' && tab !== 'overview') {
            e.preventDefault();
            $(`#view-${tab} [data-q]`).focus();
        } else if (panel && (e.key === 'j' || e.key === 'k')) {
            stepRecord(e.key === 'j' ? 1 : -1);
        }
    });

    $$('[data-logout]').forEach(button => button.addEventListener('click', async () => {
        button.disabled = true;
        try { await authApi.signOut(auth); } catch (error) { toast(`Couldn't sign out. ${error.message}`, { error: true }); }
        button.disabled = false;
    }));

    // Keep "5 min ago" and the overdue flags current.
    setInterval(() => {
        if (!document.hidden && document.body.dataset.screen === 'app') {
            if (panel) panel.sig = '';
            renderAll();
        }
    }, 60e3);
}

// ── Live data ──
function onRows(kind, rows, s) {
    if (s !== session) return;
    const before = seen[kind];
    seen[kind] = new Set(rows.map(r => r.id));
    data[kind] = rows;
    ready[kind] = true;
    failed[kind] = null;
    if (before) {
        const K = KINDS[kind];
        const arrived = rows.filter(r => !before.has(r.id) && Date.now() - Date.parse(r.created_at) < 15 * 60e3);
        if (arrived.length === 1) toast(`New ${K.one}: ${K.name(arrived[0])}`, { action: 'Open', onAction: () => openRecord(kind, arrived[0].id) });
        else if (arrived.length > 1) toast(`${arrived.length} new ${K.many}`, { action: 'Show', onAction: () => goTo(kind, v => { v.status = 'new'; }) });
    }
    updateLive();
    if (pending && pending.kind === kind) {
        showPanel(kind, pending.id);
    }
    renderAll(kind);
}

function startLive(s) {
    stopLive();
    KIND_LIST.forEach(kind => {
        unsubscribe.push(fb.watchRecords(kind, rows => onRows(kind, rows, s), error => {
            if (s !== session) return;
            failed[kind] = error.code === 'permission-denied'
                ? 'This account is not allowed to read them. Check that it is listed under admins in Firebase.'
                : error.message;
            updateLive();
            renderAll(kind);
        }));
    });
}

function stopLive() {
    unsubscribe.forEach(stop => stop());
    unsubscribe = [];
}

function restartLive() {
    KIND_LIST.forEach(kind => { failed[kind] = null; ready[kind] = false; seen[kind] = null; });
    updateLive();
    renderAll();
    startLive(session);
}

// ── Sign-in ──
function friendly(error) {
    const code = (error && error.code) || '';
    if (code === 'not-admin' || code === 'permission-denied') return "This account isn't an admin. Ask the owner to add it in Firebase.";
    if (['auth/invalid-credential', 'auth/invalid-login-credentials', 'auth/wrong-password', 'auth/user-not-found'].includes(code)) {
        return "That email and password don't match. Check both and try again.";
    }
    if (code === 'auth/invalid-email') return "That doesn't look like an email address.";
    if (code === 'auth/missing-password') return 'Enter your password.';
    if (code === 'auth/too-many-requests') return 'Too many attempts. Wait a few minutes, or reset your password below.';
    if (code === 'auth/network-request-failed') return 'No connection. Check your internet and try again.';
    if (code === 'auth/user-disabled') return 'This account has been turned off in Firebase.';
    return (error && error.message) || 'Something went wrong. Try again.';
}

function loginMessage(text, { note = false } = {}) {
    const el = $('#login-msg');
    el.textContent = text;
    el.classList.toggle('is-note', note);
    el.hidden = !text;
}

function resetSession() {
    stopLive();
    KIND_LIST.forEach(kind => {
        data[kind] = [];
        ready[kind] = false;
        failed[kind] = null;
        seen[kind] = null;
        views[kind] = freshView();
        const q = $(`#view-${kind} [data-q]`);
        if (q) q.value = '';
    });
    if (panel) {
        panel = null;
        $('#panel').hidden = true;
        $('#app').classList.remove('has-panel');
        setOverlay();
    }
    pending = null;
    updateLive();
}

async function onAuth(user) {
    const s = ++session;
    resetSession();
    if (!user) {
        me = '';
        document.body.dataset.screen = 'login';
        document.title = 'Sign in · CHW Admin';
        return;
    }
    try {
        if (!(await fb.isAdminUser(user))) throw Object.assign(new Error('Not an admin'), { code: 'not-admin' });
        if (s !== session) return;
    } catch (error) {
        if (s !== session) return;
        loginMessage(friendly(error));
        await authApi.signOut(auth).catch(() => {});
        return;
    }
    me = user.email || '';
    $$('[data-me]').forEach(el => { el.textContent = me; el.title = me; });
    loginMessage('');
    document.body.dataset.screen = 'app';
    startLive(s);
    route();
}

function bindLogin() {
    const form = $('#login-form');
    const button = $('#login-btn');
    form.addEventListener('submit', async e => {
        e.preventDefault();
        const email = $('#admin-email').value.trim();
        const password = $('#admin-password').value;
        if (!email || !password) {
            loginMessage('Enter your email and password.');
            $(email ? '#admin-password' : '#admin-email').focus();
            return;
        }
        loginMessage('');
        button.classList.add('is-loading');
        button.disabled = true;
        $('.btn__text', button).textContent = 'Signing in';
        try {
            await authApi.signInWithEmailAndPassword(auth, email, password);
            $('#admin-password').value = '';
        } catch (error) {
            loginMessage(friendly(error));
        } finally {
            button.classList.remove('is-loading');
            button.disabled = false;
            $('.btn__text', button).textContent = 'Sign in';
        }
    });

    $('#forgot').addEventListener('click', async () => {
        const email = $('#admin-email').value.trim();
        if (!email) {
            loginMessage('Type your email above first, then choose "Forgot password?" again.');
            $('#admin-email').focus();
            return;
        }
        try {
            await authApi.sendPasswordResetEmail(auth, email);
            loginMessage(`If ${email} has an admin account, a reset link is on its way. Check the inbox and the spam folder.`, { note: true });
        } catch (error) {
            loginMessage(friendly(error));
        }
    });

    $('#pw-toggle').addEventListener('click', e => {
        const input = $('#admin-password');
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        e.currentTarget.setAttribute('aria-pressed', String(show));
        e.currentTarget.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
        $('use', e.currentTarget).setAttribute('href', show ? '#i-eye-off' : '#i-eye');
    });
}

// ── Boot ──
async function boot() {
    KIND_LIST.forEach(buildView);
    bindShell();
    bindPanel();
    bindBulk();
    bindLogin();
    try {
        [fb, authApi] = await Promise.all([
            import('./firebase-client.js?v=20261207'),
            import('https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js')
        ]);
        auth = authApi.getAuth(fb.getFirebaseApp());
        $('#login-btn').disabled = false;
        // Firebase restores a saved session before calling this the first time.
        authApi.onAuthStateChanged(auth, onAuth, error => {
            document.body.dataset.screen = 'login';
            loginMessage(friendly(error));
        });
    } catch (error) {
        document.body.dataset.screen = 'login';
        loginMessage(`Couldn't load sign-in. ${error.message}`);
    }
}

boot();
