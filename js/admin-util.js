// Helpers shared by the admin page (js/admin.js) and its overview (js/admin-overview.js).

export const STATUSES = [
    { id: 'new', label: 'New' },
    { id: 'contacted', label: 'Contacted' },
    { id: 'quoted', label: 'Quoted' },
    { id: 'won', label: 'Won' },
    { id: 'lost', label: 'Lost' }
];
const STATUS_IDS = STATUSES.map(s => s.id);

// Records saved before follow-up tracking have no status: they still need a first reply.
export const statusOf = record => (STATUS_IDS.includes(record.status) ? record.status : 'new');
export const statusLabel = id => (STATUSES.find(s => s.id === id) || STATUSES[0]).label;
export const statusRank = record => STATUS_IDS.indexOf(statusOf(record));

export const DAY = 864e5;
// The export desk promises a reply within one business day.
export const REPLY_WITHIN = DAY;

export const DESK = {
    email: 'export@chw.co.in',
    phone: '+91 95603 69222',
    company: 'Chase Healthcare & Wellness Pvt. Ltd.'
};

export function esc(value) {
    return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export const icon = (name, cls = '') => `<svg class="i${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// ── Dates ──
const timeFmt = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
const dayFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });
const yearFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const weekdayFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'short' });

export function startOfDay(time) {
    const d = new Date(time);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
}

export function fullDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    return `${yearFmt.format(d)}, ${timeFmt.format(d)}`;
}

export function ago(iso, now = Date.now()) {
    if (!iso) return '';
    const d = new Date(iso);
    const t = d.getTime();
    const diff = now - t;
    const today = startOfDay(now);
    if (diff < 60e3) return 'Just now';
    if (diff < 3600e3) return `${Math.floor(diff / 60e3)} min ago`;
    if (t >= today) return `${Math.floor(diff / 3600e3)} h ago`;
    if (t >= today - DAY) return `Yesterday, ${timeFmt.format(d)}`;
    if (t >= today - 6 * DAY) return `${weekdayFmt.format(d)}, ${timeFmt.format(d)}`;
    return d.getFullYear() === new Date(now).getFullYear() ? dayFmt.format(d) : yearFmt.format(d);
}

// "Waiting 2 days" once a record is still New after the one-business-day promise.
export function waiting(record, now = Date.now()) {
    if (statusOf(record) !== 'new' || !record.created_at) return '';
    const diff = now - new Date(record.created_at).getTime();
    if (diff < REPLY_WITHIN) return '';
    const days = Math.floor(diff / DAY);
    return days >= 30 ? 'Waiting 30+ days' : `Waiting ${plural(days, 'day', 'days')}`;
}

export const timeTag = (iso, now) => (iso ? `<time datetime="${esc(iso)}" title="${esc(fullDate(iso))}">${esc(ago(iso, now))}</time>` : '<span class="nil">–</span>');

// ── People and pages ──
export const firstName = name => String(name || '').trim().split(/\s+/)[0] || '';
export const who = by => String(by || '').split('@')[0] || 'Someone';

// Phone numbers from the export page are "+971 501234567". PDF leads on chw.co.in are typed freely,
// mostly Indian mobiles without a code, so a bare 10-digit number there is read as +91.
export function waDigits(phone, { india = false } = {}) {
    let digits = String(phone || '').replace(/\D/g, '');
    if (india && digits.length === 10) digits = '91' + digits;
    if (india && digits.length === 11 && digits.startsWith('0')) digits = '91' + digits.slice(1);
    return digits.length >= 8 ? digits : '';
}
export const telHref = phone => 'tel:' + String(phone || '').replace(/[^\d+]/g, '');
export const waHref = (digits, text) => `https://wa.me/${digits}${text ? '?text=' + encodeURIComponent(text) : ''}`;
export const mailHref = (to, subject, body) => `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

// "/surgical.html" → "Surgical", "/nepal-exhibition.html" → "Nepal exhibition", "/" → "Home"
export function pageName(path) {
    if (!path) return 'Unknown page';
    const clean = String(path).split(/[?#]/)[0].replace(/index\.html$/, '').replace(/\.html$/, '').replace(/^\/+|\/+$/g, '');
    if (!clean) return 'Home';
    const name = clean.split('/').pop().replace(/[-_]+/g, ' ');
    return name.charAt(0).toUpperCase() + name.slice(1);
}

// Export-page products: each product's first line, then "   • detail" lines.
export function parseProducts(text) {
    const products = [];
    String(text || '').split('\n').forEach(line => {
        if (!line.trim()) return;
        if (/^\s/.test(line) && products.length) products[products.length - 1].details.push(line.replace(/^\s*•\s*/, ''));
        else products.push({ name: line.trim(), details: [] });
    });
    return products;
}

// ── Pre-written replies (edited in WhatsApp or the mail app before sending) ──
export function enquiryReply(r) {
    const hi = firstName(r.name);
    const asked = [r.range, r.country && `for ${r.country}`].filter(Boolean).join(' ');
    const samples = r.samples ? ' and the samples you asked for' : '';
    return {
        whatsapp: `Hi ${hi}, this is the export desk at Chase Healthcare & Wellness (CHW). Thank you for your enquiry${r.company ? ` from ${r.company}` : ''}.\n\n`
            + `I'm sharing the price list, lead time and certificates${asked ? ` for ${asked}` : ''}${samples} here.`,
        subject: `Your CHW export enquiry${r.range ? `: ${r.range}` : ''}`,
        email: `Dear ${hi || 'Sir/Madam'},\n\nThank you for your enquiry${r.company ? ` from ${r.company}` : ''} on our export page.\n\n`
            + `Please find our price list, lead time and certificates${asked ? ` for ${asked}` : ''} attached.`
            + `${r.samples ? ' We will also confirm the samples you asked for.' : ''}\n\n`
            + `Best regards,\nExport desk\n${DESK.company}\n${DESK.email} · ${DESK.phone}`
    };
}

export function leadReply(r) {
    const hi = firstName(r.name);
    const page = pageName(r.page);
    const about = page === 'Home' || page === 'Unknown page' ? 'our catalogue' : `our ${page.toLowerCase()} catalogue`;
    return {
        whatsapp: `Hi ${hi}, this is Chase Healthcare & Wellness (CHW). Thank you for downloading ${about}.\n\nWhich products are you looking for? I can share prices and minimum order quantities.`,
        subject: 'Your CHW catalogue',
        email: `Dear ${hi || 'Sir/Madam'},\n\nThank you for downloading ${about} from chw.co.in.\n\n`
            + `Which products are you looking for? Reply with the items and quantities, and we will send prices and minimum order quantities.\n\n`
            + `Best regards,\n${DESK.company}\n${DESK.email} · ${DESK.phone}`
    };
}

// WhatsApp, email and call links for a record, with the reply already written.
export function contactLinks(kind, r) {
    const reply = kind === 'enquiries' ? enquiryReply(r) : leadReply(r);
    const digits = waDigits(r.phone, { india: kind === 'leads' });
    return {
        wa: digits ? waHref(digits, reply.whatsapp) : '',
        mail: r.email ? mailHref(r.email, reply.subject, reply.email) : '',
        tel: r.phone ? telHref(r.phone) : ''
    };
}

// ── CSV ──
// A leading = + - @ would make Excel run the cell as a formula, and visitors type these fields.
function csvCell(value) {
    let text = String(value ?? '');
    if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
}

export function downloadCsv(filename, columns, records) {
    const lines = [columns.map(c => c[0]), ...records.map(r => columns.map(c => c[1](r)))];
    const csv = '﻿' + lines.map(line => line.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const notesText = r => r.activity.filter(a => a.type === 'note').map(a => `${a.text} (${who(a.by)}, ${fullDate(a.at)})`).join(' | ');
