// Overview tab of the admin page: what needs a reply, the pipeline, the last 30 days and the breakdowns.
import {
    DAY, STATUSES, contactLinks, esc, icon, pageName, plural, startOfDay, statusOf, timeTag, waiting
} from './admin-util.js?v=20261207';

const $ = id => document.getElementById(id);
const INBOX_LIMIT = 5;

const LABELS = {
    enquiries: { title: 'Landing page enquiries', one: 'enquiry', many: 'enquiries' },
    leads: { title: 'Website leads', one: 'lead', many: 'leads' }
};

const norm = value => String(value ?? '').trim().toLowerCase();
const within = (rows, from, to) => rows.filter(r => {
    const t = Date.parse(r.created_at);
    return t >= from && t < to;
}).length;

function greeting(now) {
    const hour = new Date(now).getHours();
    return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

// ── Needs a reply ──
function inboxItem(kind, r, now) {
    const name = kind === 'enquiries' ? r.company || r.name : r.name || r.email;
    const meta = kind === 'enquiries'
        ? [r.name, r.country, r.range].filter(Boolean)
        : [pageName(r.page) + ' PDF', r.phone].filter(Boolean);
    const late = waiting(r, now);
    const links = contactLinks(kind, r);
    const label = esc(name);
    return `<li class="inbox__item">
        <a class="inbox__main" href="#${kind}/${esc(r.id)}">
            <b>${label}</b>
            <span>${meta.map(esc).join(' · ')}</span>
        </a>
        <span class="inbox__when">${timeTag(r.created_at, now)}${late ? `<em class="late">${esc(late)}</em>` : ''}</span>
        <span class="inbox__act">
            ${links.wa ? `<a class="ibtn ibtn--wa" href="${esc(links.wa)}" target="_blank" rel="noopener" data-reply="${kind}:${esc(r.id)}" title="Reply on WhatsApp" aria-label="Reply to ${label} on WhatsApp">${icon('wa')}</a>` : ''}
            ${links.mail ? `<a class="ibtn" href="${esc(links.mail)}" data-reply="${kind}:${esc(r.id)}" title="Reply by email" aria-label="Email ${label}">${icon('mail')}</a>` : ''}
            <button type="button" class="ibtn" data-mark="${kind}:${esc(r.id)}" title="Mark as contacted" aria-label="Mark ${label} as contacted">${icon('check')}</button>
        </span>
    </li>`;
}

function inboxGroup(kind, rows, now) {
    const open = rows.filter(r => statusOf(r) === 'new');
    if (!open.length) return '';
    const L = LABELS[kind];
    const more = open.length - INBOX_LIMIT;
    return `<div class="inbox__group">
        <h3 class="inbox__label">${L.title} <span class="count">${open.length}</span></h3>
        <ul class="inbox__list">${open.slice(0, INBOX_LIMIT).map(r => inboxItem(kind, r, now)).join('')}</ul>
        ${more > 0 ? `<a class="inbox__more" href="#${kind}" data-goto="${kind}:new">See all ${open.length} new ${L.many} ${icon('right')}</a>` : ''}
    </div>`;
}

function renderInbox({ enquiries, leads, ready }, now) {
    const box = $('ov-inbox');
    if (!ready.enquiries || !ready.leads) {
        box.innerHTML = '<div class="skeleton" aria-hidden="true"><i></i><i></i><i></i></div>';
        return;
    }
    const html = inboxGroup('enquiries', enquiries, now) + inboxGroup('leads', leads, now);
    box.innerHTML = html || `<div class="caught-up">${icon('done')}
        <p><b>All caught up.</b> New enquiries from the export page and PDF leads from chw.co.in land here the moment they arrive.</p></div>`;
}

// ── Pipeline and this week ──
function pipeline(kind, rows) {
    const counts = STATUSES.map(s => ({ ...s, n: rows.filter(r => statusOf(r) === s.id).length }));
    const L = LABELS[kind];
    return `<div class="pipe">
        <div class="pipe__head"><h3>${L.title}</h3><span>${rows.length}</span></div>
        <div class="pipe__bar" aria-hidden="true">${rows.length
            ? counts.filter(c => c.n).map(c => `<i class="st-${c.id}" style="flex-grow:${c.n}"></i>`).join('')
            : '<i class="is-empty"></i>'}</div>
        <ul class="pipe__legend">${counts.map(c => `<li><a href="#${kind}" data-goto="${kind}:${c.id}" class="st-${c.id}"><i class="dot"></i>${c.label} <b>${c.n}</b></a></li>`).join('')}</ul>
    </div>`;
}

function renderPulse({ enquiries, leads }, now) {
    const week = now - 7 * DAY;
    const e = within(enquiries, week, now + DAY);
    const l = within(leads, week, now + DAY);
    const pe = within(enquiries, week - 7 * DAY, week);
    const pl = within(leads, week - 7 * DAY, week);
    $('ov-week').innerHTML = `<p class="week__now"><b>${e}</b> ${e === 1 ? 'enquiry' : 'enquiries'} and <b>${l}</b> website ${l === 1 ? 'lead' : 'leads'} in the last 7 days.</p>
        <p class="week__prev">The 7 days before: ${plural(pe, 'enquiry', 'enquiries')} and ${plural(pl, 'lead', 'leads')}.</p>`;

    $('ov-pipes').innerHTML = pipeline('enquiries', enquiries) + pipeline('leads', leads);

    const overdue = [...enquiries, ...leads].filter(r => waiting(r, now)).length;
    const samples = enquiries.filter(r => r.samples).length;
    const byEmail = enquiries.filter(r => r.channel === 'email').length;
    $('ov-facts').innerHTML = `
        <div${overdue ? ' class="is-late"' : ''}><dt>Waiting over a day</dt><dd>${overdue}</dd></div>
        <div><dt>Asked for samples</dt><dd>${samples}<span> of ${enquiries.length}</span></dd></div>
        <div><dt>Sent on WhatsApp / email</dt><dd>${enquiries.length - byEmail}<span> / ${byEmail}</span></dd></div>`;
}

// ── Last 30 days ──
function renderChart({ enquiries, leads }, now) {
    const days = 30;
    const first = startOfDay(now) - (days - 1) * DAY;
    const buckets = Array.from({ length: days }, (_, i) => ({ t: first + i * DAY, e: 0, l: 0 }));
    const place = (rows, key) => rows.forEach(r => {
        const i = Math.floor((startOfDay(Date.parse(r.created_at)) - first) / DAY);
        if (i >= 0 && i < days) buckets[i][key]++;
    });
    place(enquiries, 'e');
    place(leads, 'l');
    const peak = Math.max(...buckets.map(b => b.e + b.l));
    const top = Math.max(2, Math.ceil(peak / 2) * 2);
    const fmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });
    const totalE = buckets.reduce((s, b) => s + b.e, 0);
    const totalL = buckets.reduce((s, b) => s + b.l, 0);

    $('ov-chart-total').textContent = `${plural(totalE, 'enquiry', 'enquiries')} · ${plural(totalL, 'lead', 'leads')}`;
    $('ov-chart').innerHTML = `
        <div class="chart__y" aria-hidden="true"><span>${top}</span><span>${top / 2}</span><span>0</span></div>
        <div class="chart__plot" role="img" aria-label="Daily enquiries and leads over the last 30 days: ${totalE} enquiries and ${totalL} leads in total.">
            ${buckets.map(b => {
                const label = `${fmt.format(b.t)}: ${plural(b.e, 'enquiry', 'enquiries')}, ${plural(b.l, 'lead', 'leads')}`;
                return `<div class="chart__col" title="${label}">
                    ${b.e ? `<i class="b-enq" style="height:${(b.e / top) * 100}%"></i>` : ''}
                    ${b.l ? `<i class="b-lead" style="height:${(b.l / top) * 100}%"></i>` : ''}
                </div>`;
            }).join('')}
        </div>
        <div class="chart__x" aria-hidden="true">${buckets.map((b, i) => (i % 7 === 1 || i === days - 1)
            ? `<span style="grid-column:${i + 1}">${i === days - 1 ? 'Today' : fmt.format(b.t)}</span>` : '').join('')}</div>`;
}

// ── Breakdowns ──
function ranked(rows, value, label = v => v) {
    const groups = new Map();
    rows.forEach(r => {
        const raw = String(value(r) ?? '').trim();
        if (!raw) return;
        const key = norm(raw);
        const g = groups.get(key) || { label: label(raw), n: 0 };
        g.n++;
        groups.set(key, g);
    });
    return [...groups.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
}

function rankList(id, rows, value, { label, kind, filter, empty }) {
    const items = ranked(rows, value, label);
    const el = $(id);
    if (!items.length) {
        el.innerHTML = `<p class="rank__empty">${empty}</p>`;
        return;
    }
    const max = items[0].n;
    const shown = items.slice(0, 5);
    const rest = items.slice(5).reduce((s, g) => s + g.n, 0);
    el.innerHTML = `<ol class="rank">${shown.map(g => `<li>
        <a href="#${kind}" data-goto-filter="${kind}:${filter}:${esc(norm(g.label))}">
            <span class="rank__name">${esc(g.label)}</span><span class="rank__n">${g.n}</span>
            <span class="rank__bar"><i style="width:${Math.max(6, (g.n / max) * 100)}%"></i></span>
        </a></li>`).join('')}</ol>${rest ? `<p class="rank__more">+ ${rest} more across ${items.length - 5} others</p>` : ''}`;
}

function renderBreakdowns({ enquiries, leads }) {
    const none = 'No enquiries yet.';
    rankList('ov-rank-country', enquiries, r => r.country, { kind: 'enquiries', filter: 'country', empty: none });
    rankList('ov-rank-range', enquiries, r => r.range, { kind: 'enquiries', filter: 'range', empty: none });
    rankList('ov-rank-buyer', enquiries, r => r.buyer, { kind: 'enquiries', filter: 'buyer', empty: none });
    // PDF pages group by name, so /surgical.html and /surgical/ count together.
    rankList('ov-rank-page', leads, r => pageName(r.page), { kind: 'leads', filter: 'page', empty: 'No website leads yet.' });
}

export function renderOverview(state, now = Date.now()) {
    const { enquiries, leads, ready } = state;
    const open = enquiries.filter(r => statusOf(r) === 'new').length;
    const openLeads = leads.filter(r => statusOf(r) === 'new').length;
    const date = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).format(now);

    $('ov-greet').textContent = greeting(now);
    $('ov-line').textContent = !ready.enquiries || !ready.leads
        ? date
        : open + openLeads
            ? `${date} · ${[open && plural(open, 'enquiry', 'enquiries'), openLeads && plural(openLeads, 'lead', 'leads')].filter(Boolean).join(' and ')} ${open + openLeads === 1 ? 'needs' : 'need'} a reply`
            : `${date} · Everything has a reply`;

    renderInbox(state, now);
    if (!ready.enquiries || !ready.leads) return;
    renderPulse(state, now);
    renderChart(state, now);
    renderBreakdowns(state);
}
