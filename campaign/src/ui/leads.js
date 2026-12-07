// Every enquiry is stored the moment the buyer presses Send, before WhatsApp or email opens, so a buyer who
// never presses Send in WhatsApp can still be followed up.
//  1. Firestore (the main site's Firebase project, collection "enquiries"), listed on /admin.html.
//     Written over the REST API with keepalive so the request finishes while the phone switches to WhatsApp.
//     firestore.rules decides what may be written: visitors can add an enquiry but never read one.
//  2. EmailJS, through the template the main site's B2B form already uses (js/b2b-enquiry.js), so the
//     export desk also gets each enquiry in its inbox.
import { firebaseConfig } from '../../../js/firebase-config.js';

export const DESK_EMAIL = 'export@chw.co.in';

// Same public EmailJS identifiers as js/b2b-enquiry.js
const EMAILJS = { service: 'service_q0zwt6a', template: 'template_jwwwpzk', key: 'TjqiXbxf6gOXDaq0X' };

// Upper bounds, kept in step with validNewEnquiry() in firestore.rules
const LIMITS = {
    company: 200, name: 120, title: 120, email: 320, phone: 20, buyer: 80, country: 80, range: 80,
    volume: 80, licence: 40, products: 4000, channel: 20, page: 2048, utm: 500
};

function autoId() {
    const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    return Array.from(crypto.getRandomValues(new Uint8Array(20)), b => abc[b % 62]).join('');
}

// keepalive lets the request complete after the browser hands over to WhatsApp or a mail app;
// a browser that refuses keepalive for this request gets one plain retry when retry is allowed
function post(url, body, { retry = false } = {}) {
    const init = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
    const send = keepalive => fetch(url, { ...init, keepalive })
        .then(r => (r.ok ? r : Promise.reject(new Error(`HTTP ${r.status}`))));
    return send(true).catch(err => (retry && err instanceof TypeError ? send(false) : Promise.reject(err)));
}

export function saveEnquiry(e) {
    const { projectId, apiKey } = firebaseConfig;
    const id = autoId();
    const fields = { id: { stringValue: id }, samples: { booleanValue: !!e.samples } };
    Object.entries(LIMITS).forEach(([k, max]) => { fields[k] = { stringValue: String(e[k] || '').slice(0, max) }; });
    const db = `projects/${projectId}/databases/(default)/documents`;
    return post(`https://firestore.googleapis.com/v1/${db}:commit?key=${apiKey}`, {
        writes: [{
            update: { name: `${db}/enquiries/${id}`, fields },
            currentDocument: { exists: false }, // a create, never an overwrite; also makes the retry safe
            updateTransforms: [{ fieldPath: 'created_at', setToServerValue: 'REQUEST_TIME' }]
        }]
    }, { retry: true });
}

// text: the plain enquiry, as the buyer would send it
export function emailDesk(e, text) {
    return post('https://api.emailjs.com/api/v1.0/email/send', {
        service_id: EMAILJS.service,
        template_id: EMAILJS.template,
        user_id: EMAILJS.key,
        template_params: {
            first_name: e.name, last_name: '', user_email: e.email, phone: e.phone, whatsapp: e.phone,
            company: e.company, country: e.country,
            inquiry_type: e.channel === 'email' ? 'Export enquiry (sent by email)' : 'Export enquiry (buyer opened WhatsApp)',
            buyer_type: e.buyer, product_category: e.range, quantity: e.volume,
            customer_message: [`Job title: ${e.title || '-'}`, `Import licence: ${e.licence}`, `Samples needed: ${e.samples ? 'Yes' : 'No'}`].join('\n'),
            page: e.page,
            message: text
        }
    });
}

export function mailtoLink(e, text) {
    return `mailto:${DESK_EMAIL}?subject=${encodeURIComponent(`Export enquiry: ${e.company}, ${e.country}`)}&body=${encodeURIComponent(text)}`;
}
