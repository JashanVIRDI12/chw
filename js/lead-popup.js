/**
 * CHW — Welcome enquiry popup, on chw.co.in and the /campaign/ landing page.
 *
 * The landing page's export enquiry sheet (campaign/index.html #enquire, campaign/src/ui/enquiry.js), shown once to
 * new visitors a few seconds after they arrive, in two steps: the one-tap choices first (buyer type, range, order
 * volume, import licence, samples), then the typed details (company, name, email, job title, import country, phone).
 * Same fields, same values and the same WhatsApp message as the sheet, so the export desk handles both alike. Each one
 *   1. is saved to Firestore `enquiries` with the sheet's schema (firestore.rules validNewEnquiry), listed on
 *      admin.html with the landing page enquiries; its page path ends in #popup, and
 *   2. is emailed to the export desk through the EmailJS template the other forms use.
 * It counts as sent when either one lands. The details are also saved as the sheet's profile, so the landing page's
 * sheet and sticky WhatsApp button come pre-filled, and the popup does not come back.
 *
 * Every page:  <script src="js/lead-popup.js?v=…" defer></script>   (../js/lead-popup.js on /campaign/)
 * Preview:     add ?popup to any page URL to show it straight away, whatever was saved before.
 */
(() => {
    'use strict';

    const script = document.currentScript;
    if (!script || !window.HTMLDialogElement || !window.fetch) return;

    const DELAY_MS = 6000;      // time on the page (tab visible) before the popup appears
    const SNOOZE_DAYS = 7;      // after a visitor closes it, stay hidden this long
    const KEY = 'chw-lead-popup';
    const PROFILE_KEY = 'chw-enquiry-profile'; // the sheet's saved details (campaign/src/ui/enquiry.js)
    const DESK_EMAIL = 'export@chw.co.in';
    const WA_NUMBER = '919560369222';
    const EMAILJS = { service: 'service_q0zwt6a', template: 'template_jwwwpzk', key: 'TjqiXbxf6gOXDaq0X' }; // as js/b2b-enquiry.js
    const EMAIL_RE = /^[^\s@]+@[^\s@]+[.][^\s@]+$/; // same pattern as firestore.rules
    const SHEET_TAG = '*CHW EXPORT ENQUIRY SHEET*';  // the export desk skips WhatsApp messages without it

    const ROOT = new URL('../', script.src);         // this file lives in /js/
    const params = new URLSearchParams(location.search);
    const preview = params.has('popup');

    const store = {
        get(k) { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } },
        set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } }
    };

    if (!preview) {
        const seen = store.get(KEY);
        if (seen.sent) return;
        if (seen.closed && Date.now() - seen.closed < SNOOZE_DAYS * 864e5) return;
        if (store.get(PROFILE_KEY).email) return; // already sent the enquiry sheet
    }

    // The sheet's choices, word for word (admin.html filters and counts by these values)
    const NOT_BUYER = 'Not a buyer (student, job, vendor)';
    const GROUPS = [
        ['buyer', 'What best describes you?', ['Importer / distributor', 'Private-label brand owner', 'Hospital or institutional buyer', 'Pharmacy chain', NOT_BUYER]],
        ['range', 'Which range do you need?', ['Surgical disposables', 'Private-label nutraceuticals', 'Both in one container', 'Hydration sachets / nebulizers']],
        ['volume', 'What order volume are you planning?', ['At minimum order', 'Above minimum order', 'Full container (FCL)']],
        ['licence', 'Do you hold an import licence for these products?', ['Yes', 'In process', 'No']]
    ];

    const ICON = {
        x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>',
        arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14m-7-7 7 7-7 7"/></svg>',
        back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5m7 7-7-7 7-7"/></svg>',
        check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="lp__tick" d="M20 6 9 17l-5-5"/></svg>',
        wa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.47-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.2-.24-.58-.48-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.7.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2-1.42.25-.69.25-1.29.18-1.41-.08-.13-.27-.2-.57-.35m-5.42 7.4h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.89-9.88 2.64 0 5.12 1.03 6.99 2.9a9.83 9.83 0 0 1 2.89 6.99c0 5.45-4.44 9.88-9.88 9.88m8.41-18.3A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.88 11.88 0 0 0 5.68 1.45h.01c6.55 0 11.89-5.34 11.89-11.89a11.82 11.82 0 0 0-3.48-8.41Z"/></svg>'
    };

    const CSS = `
.lp{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:16px;border:0;
  background:rgba(6,28,21,0);color:#0f241c;display:none;place-items:center;overflow:hidden;
  font-family:Inter,'Helvetica Neue',Arial,sans-serif;font-size:16px;line-height:1.5;text-align:left;
  transition:background-color .35s ease,backdrop-filter .35s ease,-webkit-backdrop-filter .35s ease}
.lp[open]{display:grid}
.lp::backdrop{background:transparent}
.lp.is-in{background:rgba(6,28,21,.56);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
.lp *,.lp *::before,.lp *::after{box-sizing:border-box}
.lp [hidden]{display:none!important}
.lp__card{position:relative;display:flex;flex-direction:column;width:min(600px,100%);max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px);
  background:#fff;border-radius:22px;overflow:hidden;
  box-shadow:0 40px 90px -24px rgba(6,28,21,.55),0 0 0 1px rgba(6,28,21,.06);
  opacity:0;transform:translateY(18px) scale(.985);transition:opacity .3s ease,transform .5s cubic-bezier(.16,1,.3,1)}
.lp.is-in .lp__card{opacity:1;transform:none}
.lp__scroll{overflow-y:auto;overscroll-behavior:contain;padding:32px 32px 26px;scroll-padding:64px 0 24px}
.lp__x{position:absolute;top:12px;right:12px;z-index:1;width:40px;height:40px;margin:0;padding:0;display:grid;place-items:center;
  border:0;border-radius:50%;background:rgba(255,255,255,.9);color:#42534c;cursor:pointer;transition:background-color .2s,color .2s}
.lp__x:hover{background:#eef5f1;color:#061c15}
.lp__x svg{width:20px;height:20px}
.lp .lp__eyebrow{display:flex;align-items:center;gap:10px;margin:0;font:700 11px/1.2 Inter,sans-serif;letter-spacing:.14em;
  text-transform:uppercase;color:#006241}
.lp .lp__eyebrow::before{content:"";width:22px;height:1px;background:#c8a96e}
.lp .lp__title{margin:12px 0 0;padding:0 34px 0 0;font:600 clamp(1.8rem,5vw,2.15rem)/1.06 'Cormorant Garamond',Georgia,serif;
  letter-spacing:-.01em;color:#061c15;text-transform:none;outline:none}
.lp .lp__title em{font-style:italic;color:#006241}
.lp .lp__sub{margin:10px 0 0;font:400 14.5px/1.55 Inter,sans-serif;color:#42534c;max-width:46ch;text-wrap:pretty}
.lp__steps{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:20px 0 0;padding:0;list-style:none}
.lp__steps li{display:flex;align-items:center;gap:7px;margin:0;padding:9px 0 0;border-top:3px solid #e3ebe7;
  font:600 12.5px/1.3 Inter,sans-serif;color:#5f6e68;transition:border-color .3s,color .3s}
.lp__steps li b{display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:#eef2f0;font:700 11px/1 Inter,sans-serif;color:#42534c;transition:background-color .3s,color .3s}
.lp__steps li.is-on{border-color:#006241;color:#006241}
.lp__steps li.is-on b{background:#006241;color:#fff}
.lp__form{margin:22px 0 0}
.lp__step{display:grid;gap:16px}
.lp fieldset{margin:0;padding:0;border:0;min-width:0;display:block}
.lp legend{margin:0 0 8px;padding:0;font:600 13.5px/1.35 Inter,sans-serif;color:#0f241c}
.lp__field > span i{font-weight:400;font-style:normal;color:#5f6e68}
.lp__chips{display:flex;flex-wrap:wrap;gap:8px}
.lp__chip{position:relative;display:inline-flex;margin:0;cursor:pointer}
.lp__chip input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
.lp__chip span{display:inline-flex;align-items:center;min-height:36px;padding:7px 14px;border:1px solid rgba(15,36,28,.16);border-radius:999px;
  background:#fff;font:500 13.5px/1.25 Inter,sans-serif;color:#0f241c;transition:background-color .2s,border-color .2s,color .2s}
.lp__chip span::before{content:"";flex:none;width:0;height:13px;margin-right:0;background:currentColor;
  -webkit-mask:var(--lp-check) center/contain no-repeat;mask:var(--lp-check) center/contain no-repeat;transition:width .2s,margin .2s}
.lp__chip:hover span{border-color:#006241}
.lp__chip input:checked + span{background:#006241;border-color:#006241;color:#fff}
.lp__chip input:checked + span::before{width:13px;margin-right:7px}
.lp__chip input:focus-visible + span{outline:2px solid #006241;outline-offset:2px}
.lp__check{position:relative;display:flex;align-items:flex-start;gap:12px;margin:0;padding:14px 16px;border:1px solid rgba(15,36,28,.14);border-radius:14px;
  background:#fbfcfb;cursor:pointer;transition:border-color .2s,background-color .2s}
.lp__check:hover{border-color:#006241}
.lp__check input{flex:none;width:20px;height:20px;margin:1px 0 0;accent-color:#006241;cursor:pointer}
.lp__check span{font:400 13.5px/1.45 Inter,sans-serif;color:#42534c}
.lp__check b{display:block;font-weight:600;color:#0f241c}
.lp__check:has(input:checked){border-color:#006241;background:#eef5f1}
.lp .lp__note{margin:-8px 0 0;padding:11px 13px;border-radius:12px;background:#fbf6ea;font:400 13.5px/1.45 Inter,sans-serif;color:#5e430a}
.lp .lp__note a{color:#006241;text-decoration:underline;text-underline-offset:2px}
.lp__grid{display:grid;grid-template-columns:1fr 1fr;gap:14px 12px;align-items:start}
.lp__wide{grid-column:1 / -1}
.lp__field{display:grid;gap:6px;align-content:start;min-width:0;margin:0}
.lp__field > span{font:600 13px/1.3 Inter,sans-serif;color:#0f241c}
.lp .lp__field input,.lp__code{display:block;width:100%;height:48px;margin:0;padding:0 14px;border:1px solid rgba(15,36,28,.2);border-radius:12px;
  background:#fbfcfb;font:400 16px/1.2 Inter,sans-serif;color:#0f241c;box-shadow:none;-webkit-appearance:none;appearance:none;
  transition:border-color .2s,box-shadow .2s,background-color .2s}
.lp .lp__field input::placeholder{color:#7a8984;opacity:1}
.lp .lp__field input:hover,.lp__code:hover{border-color:rgba(15,36,28,.36)}
.lp .lp__field input:focus{outline:none;border-color:#006241;background:#fff;box-shadow:0 0 0 3px rgba(0,98,65,.15)}
.lp .lp__field input[aria-invalid="true"],.lp__code[data-invalid]{border-color:#b42318;box-shadow:0 0 0 3px rgba(180,35,24,.1)}
.lp__phone{display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px}
.lp__code{position:relative;display:inline-flex;align-items:center;min-width:108px;padding:0 32px 0 14px;font-weight:600;white-space:nowrap}
.lp__code::after{content:"";position:absolute;right:14px;top:50%;width:7px;height:7px;border:solid #5f6e68;border-width:0 1.6px 1.6px 0;transform:translateY(-70%) rotate(45deg);pointer-events:none}
.lp__code [data-lp-dial-show]:empty::before{content:"Code";color:#7a8984;font-weight:500}
.lp .lp__code select{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:0;border:0;opacity:0;font-size:16px;cursor:pointer}
.lp__code:has(select:focus-visible){border-color:#006241;box-shadow:0 0 0 3px rgba(0,98,65,.15)}
.lp__msg{font:500 12px/1.35 Inter,sans-serif;color:#b42318}
.lp__msg:empty{display:none}
.lp__chips + .lp__msg:not(:empty){display:block;margin-top:8px}
.lp .lp__error{margin:0;padding:11px 13px;border-radius:12px;background:#fdf0ee;font:500 13.5px/1.45 Inter,sans-serif;color:#8a1c12}
.lp .lp__error a{color:inherit;text-decoration:underline;text-underline-offset:2px}
.lp__row{display:flex;gap:10px}
.lp__submit,.lp__wa,.lp__prev{display:inline-flex;align-items:center;justify-content:center;gap:10px;height:52px;margin:0;padding:0 22px;
  border:0;border-radius:999px;font:600 15px/1 Inter,sans-serif;text-decoration:none;cursor:pointer;
  transition:background-color .2s,border-color .2s,transform .2s}
.lp__submit{flex:1;width:100%;background:#006241;color:#fff}
.lp__submit:hover{background:#004d33}
.lp__submit:active,.lp__wa:active,.lp__prev:active{transform:translateY(1px)}
.lp__submit[disabled]{opacity:.55;cursor:not-allowed}
.lp__submit[aria-busy="true"]{opacity:.75;cursor:progress}
.lp__submit svg,.lp__wa svg,.lp__prev svg{width:18px;height:18px;flex:none;transition:transform .2s}
.lp__submit:not([disabled]):hover svg{transform:translateX(3px)}
.lp__prev{flex:none;padding:0 18px;border:1px solid rgba(15,36,28,.2);background:#fff;color:#0f241c}
.lp__prev:hover{border-color:#006241;color:#006241}
.lp .lp__fine{margin:0;font:400 11.5px/1.5 Inter,sans-serif;color:#5f6e68}
.lp .lp__fine a{color:#006241;text-decoration:underline;text-underline-offset:2px}
.lp__done{text-align:center;padding:14px 0 2px}
.lp__done .lp__title{padding:0}
.lp__done .lp__sub{margin:10px auto 0;max-width:38ch;text-wrap:balance}
.lp__mark{display:grid;place-items:center;width:62px;height:62px;margin:0 auto 18px;border-radius:50%;background:#eef5f1;color:#006241}
.lp__mark svg{width:28px;height:28px}
.lp__tick{stroke-dasharray:24;stroke-dashoffset:24;animation:lp-tick .5s .15s cubic-bezier(.16,1,.3,1) forwards}
@keyframes lp-tick{to{stroke-dashoffset:0}}
.lp__actions{display:grid;gap:6px;margin:24px 0 0}
.lp__wa{width:100%;background:#25d366;color:#052e16}
.lp__wa:hover{background:#2fe072}
.lp__back{margin:0;padding:12px;border:0;background:none;font:500 14px/1.2 Inter,sans-serif;color:#42534c;cursor:pointer;
  text-decoration:underline;text-underline-offset:3px}
.lp__back:hover{color:#061c15}
.lp__x:focus-visible,.lp__submit:focus-visible,.lp__wa:focus-visible,.lp__prev:focus-visible,.lp__back:focus-visible,.lp a:focus-visible{outline:2px solid #006241;outline-offset:3px}
html.lp-lock{overflow:hidden;scrollbar-gutter:stable}
@media (max-width:560px){
  .lp{padding:0;place-items:end stretch}
  .lp__card{width:100%;max-height:94vh;max-height:94dvh;border-radius:22px 22px 0 0;opacity:1;transform:translateY(100%)}
  .lp__scroll{padding:26px 20px calc(20px + env(safe-area-inset-bottom))}
  .lp .lp__sub{font-size:14px}
  .lp__steps{margin-top:16px}
  .lp__form{margin-top:18px}
  .lp__grid{grid-template-columns:1fr;gap:12px}
  .lp__chip span{min-height:36px;padding:7px 13px;font-size:13px}
}
@media (max-height:640px){
  .lp__scroll{padding-top:24px}
  .lp .lp__sub{display:none}
}
@media (prefers-reduced-motion:reduce){
  .lp,.lp__card{transition:opacity .2s ease}
  .lp__card,.lp.is-in .lp__card{transform:none}
  .lp__card{opacity:0}
  .lp__tick{animation:none;stroke-dashoffset:0}
}`;

    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const checkMask = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>')}")`;

    let dial;  // js/dial.js, loaded while the visitor reads the page
    let dlg, form, lastFocus, closing = false, sent = false, tried = { 1: false, 2: false }, dialTouched = false;

    function build() {
        const style = document.createElement('style');
        style.textContent = CSS;
        document.head.appendChild(style);

        dlg = document.createElement('dialog');
        dlg.className = 'lp';
        dlg.setAttribute('aria-labelledby', 'lp-title');
        dlg.setAttribute('aria-describedby', 'lp-sub');
        dlg.style.setProperty('--lp-check', checkMask);
        const field = (name, label, attrs, cls = '') => `
            <label class="lp__field ${cls}"><span>${label}</span>
                <input name="${name}" ${attrs} aria-describedby="lp-${name}-msg">
                <small class="lp__msg" id="lp-${name}-msg"></small></label>`;
        const group = ([name, legend, options]) => `
            <fieldset aria-describedby="lp-${name}-msg"><legend>${legend}</legend>
                <div class="lp__chips">${options.map(v =>
                    `<label class="lp__chip"><input type="radio" name="${name}" value="${esc(v)}" required><span>${esc(v)}</span></label>`).join('')}</div>
                <small class="lp__msg" id="lp-${name}-msg"></small>
            </fieldset>`;
        const opt = c => `<option value="${c.iso}">${esc(c.name)} (+${c.dial})</option>`;
        dlg.innerHTML = `
            <div class="lp__card">
                <button type="button" class="lp__x" data-lp-close aria-label="Close">${ICON.x}</button>
                <div class="lp__scroll" data-lenis-prevent>
                    <div data-lp-view="form">
                        <p class="lp__eyebrow">CHW export desk</p>
                        <h2 class="lp__title" id="lp-title" tabindex="-1">Get the export <em>price list</em></h2>
                        <p class="lp__sub" id="lp-sub">Two quick steps. We reply within one business day (IST) with pricing, lead time and certificates for your market.</p>
                        <ol class="lp__steps" aria-label="Enquiry steps">
                            <li class="is-on" aria-current="step"><b>1</b>Your requirement</li>
                            <li><b>2</b>Your details</li>
                        </ol>
                        <form class="lp__form" novalidate>
                            <div class="lp__step" data-lp-step="1">
                                ${GROUPS.map(group).join('')}
                                <p class="lp__note" data-lp-not-buyer hidden>This form is for bulk export buyers. For jobs, vendor or student enquiries, please use our <a href="${new URL('contact.html', ROOT).href}">contact page</a>.</p>
                                <label class="lp__check"><input type="checkbox" name="samples" value="yes"><span><b>Samples needed</b>Send samples before the bulk order</span></label>
                                <button class="lp__submit" type="button" data-lp-next>Continue${ICON.arrow}</button>
                            </div>
                            <div class="lp__step" data-lp-step="2" hidden>
                                <div class="lp__grid">
                                    ${field('company', 'Company name', 'autocomplete="organization" maxlength="200" placeholder="Your registered company name"')}
                                    ${field('name', 'Your name', 'autocomplete="name" maxlength="120" placeholder="Full name"')}
                                    ${field('email', 'Work email', 'type="email" inputmode="email" autocomplete="email" maxlength="320" placeholder="you@company.com"')}
                                    ${field('title', 'Job title <i>(optional)</i>', 'autocomplete="organization-title" maxlength="120" placeholder="e.g. Purchase manager"')}
                                    ${field('country', 'Which country will you import into?', 'autocomplete="country-name" maxlength="80" placeholder="e.g. United Arab Emirates"', 'lp__wide')}
                                    <div class="lp__field lp__wide"><span id="lp-phone-label">Phone / WhatsApp</span>
                                        <div class="lp__phone">
                                            <span class="lp__code"><span data-lp-dial-show></span><select name="dial" aria-label="Country calling code" autocomplete="tel-country-code">
                                                <option value="">Select country code</option>
                                                <optgroup label="Common">${dial.COMMON.map(iso => opt(dial.country(iso))).join('')}</optgroup>
                                                <optgroup label="All countries">${dial.COUNTRIES.map(opt).join('')}</optgroup>
                                            </select></span>
                                            <input name="phone" type="tel" inputmode="tel" autocomplete="tel-national" maxlength="20" placeholder="Mobile number" aria-labelledby="lp-phone-label" aria-describedby="lp-phone-msg">
                                        </div>
                                        <small class="lp__msg" id="lp-phone-msg"></small>
                                    </div>
                                </div>
                                <p class="lp__error" role="alert" hidden></p>
                                <div class="lp__row">
                                    <button class="lp__prev" type="button" data-lp-prev aria-label="Back to step 1">${ICON.back}<span>Back</span></button>
                                    <button class="lp__submit" type="submit"><span data-lp-label>Send enquiry</span>${ICON.arrow}</button>
                                </div>
                                <p class="lp__fine">By sending, you agree that CHW may store these details to reply to your enquiry, as set out in our <a href="${new URL('privacy-policy.html#your-rights', ROOT).href}" target="_blank" rel="noopener">privacy policy</a> under India's Digital Personal Data Protection Act, 2023. To see, correct or delete them, email <a href="mailto:${DESK_EMAIL}">${DESK_EMAIL}</a>.</p>
                            </div>
                        </form>
                    </div>
                    <div class="lp__done" data-lp-view="done" hidden>
                        <div class="lp__mark">${ICON.check}</div>
                        <h2 class="lp__title" tabindex="-1" data-lp-done-title>Enquiry sent</h2>
                        <p class="lp__sub" data-lp-done-text></p>
                        <div class="lp__actions">
                            <a class="lp__wa" data-lp-wa target="_blank" rel="noopener">${ICON.wa}<span>Continue on WhatsApp</span></a>
                            <button type="button" class="lp__back" data-lp-close>Back to the page</button>
                        </div>
                    </div>
                </div>
            </div>`;
        document.body.appendChild(dlg);
        form = dlg.querySelector('form');
        initPhone();

        // Escape: close with the same animation as the button
        dlg.addEventListener('cancel', e => { e.preventDefault(); close('escape'); });
        // Clean-up lives here, so it also runs when the browser closes the dialog itself (a repeated Escape)
        dlg.addEventListener('close', () => {
            closing = false;
            dlg.classList.remove('is-in');
            document.documentElement.classList.remove('has-dialog', 'lp-lock');
            if (!sent && !preview) store.set(KEY, { closed: Date.now() });
            if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
        });
        // A click on the dimmed area closes it; a drag that starts inside the card and ends outside does not
        let downOutside = false;
        dlg.addEventListener('pointerdown', e => { downOutside = e.target === dlg; });
        dlg.addEventListener('click', e => {
            if (e.target.closest('[data-lp-close]')) close('button');
            else if (e.target === dlg && downOutside) close('backdrop');
            else if (e.target.closest('[data-lp-next]')) next();
            else if (e.target.closest('[data-lp-prev]')) goTo(1);
        });
        dlg.querySelector('[data-lp-wa]').addEventListener('click', () => track('lead_popup_whatsapp'));
        form.addEventListener('change', refresh);
        form.addEventListener('input', refresh);
        form.addEventListener('submit', submit);
    }

    /* Phone: the sheet's country code picker. Starts from the visitor's own country (time zone, then browser
       language), follows the import country they type until they pick a code themselves, and a pasted
       +971... number sets its own code. */
    function setDial(iso) {
        const sel = form.elements.dial;
        sel.value = iso && dial.country(iso) ? iso : '';
        const c = dial.country(sel.value);
        dlg.querySelector('[data-lp-dial-show]').textContent = c ? `${dial.flag(c.iso)} +${c.dial}` : '';
    }
    function initPhone() {
        setDial(dial.guessCountry());
        form.elements.dial.addEventListener('change', () => { dialTouched = true; setDial(form.elements.dial.value); });
        form.elements.phone.addEventListener('input', e => {
            const split = dial.splitInternational(e.target.value, form.elements.dial.value);
            if (split) { dialTouched = true; setDial(split.iso); e.target.value = split.rest; }
        });
        form.elements.country.addEventListener('input', e => {
            const iso = !dialTouched && dial.countryFromName(e.target.value);
            if (iso) setDial(iso);
        });
    }

    /* ── Showing it ── */
    // Wait for a quiet moment: nothing else open, not typing in a field, not already looking at the full form.
    function busy() {
        const html = document.documentElement;
        if (html.classList.contains('has-dialog')) return true;
        if (document.querySelector('dialog[open], .nav-is-open, .mobile-open, body.nav-open, .drawer.is-open, .composer.is-open, #pdf-lead-overlay.visible')) return true;
        const active = document.activeElement;
        if (active && active.matches('input, textarea, select, [contenteditable="true"]')) return true;
        const inline = document.querySelector('#enquiry-sheet, [data-b2b-enquiry]');
        if (inline) {
            const r = inline.getBoundingClientRect();
            if (r.top < innerHeight && r.bottom > 0) return true;
        }
        return false;
    }

    function schedule() {
        if (!document.querySelector('link[href*="Cormorant"]')) {
            const font = document.createElement('link');
            font.rel = 'stylesheet';
            font.href = 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,600;1,600&display=swap';
            document.head.appendChild(font);
        }
        import(new URL('js/dial.js', ROOT).href).then(mod => {
            dial = mod;
            let waited = 0;
            let last = Date.now();
            const wait = preview ? 800 : DELAY_MS;
            const timer = setInterval(() => {
                const now = Date.now();
                if (!document.hidden) waited += now - last;
                last = now;
                if (waited >= wait && !busy()) { clearInterval(timer); open(); }
            }, 400);
        }).catch(err => console.warn('Enquiry popup not loaded:', err.message));
    }

    function open() {
        if (!dlg) build();
        lastFocus = document.activeElement;
        dlg.showModal();
        document.documentElement.classList.add('has-dialog', 'lp-lock'); // has-dialog pauses Lenis on the landing page
        requestAnimationFrame(() => requestAnimationFrame(() => dlg.classList.add('is-in')));
        // Focus the heading, not the first field, so phones do not throw up the keyboard
        dlg.querySelector('#lp-title').focus({ preventScroll: true });
        track('lead_popup_open');
    }

    function close(how) {
        if (!dlg.open || closing) return;
        closing = true;
        dlg.classList.remove('is-in');
        if (!sent) track('lead_popup_close', { how, step: currentStep() });
        setTimeout(() => { if (dlg.open) dlg.close(); }, 320); // after the fade; the 'close' listener tidies up
    }

    /* ── Steps ── */
    const currentStep = () => (dlg.querySelector('[data-lp-step="2"]').hidden ? 1 : 2);

    function goTo(step) {
        dlg.querySelectorAll('[data-lp-step]').forEach(el => { el.hidden = +el.dataset.lpStep !== step; });
        dlg.querySelectorAll('.lp__steps li').forEach((li, i) => {
            li.classList.toggle('is-on', i < step);
            if (i === step - 1) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
        });
        dlg.querySelector('.lp__scroll').scrollTop = 0;
        const first = step === 2 ? ['company', 'name', 'email', 'country', 'phone'].map(k => form.elements[k]).find(el => !el.value.trim()) : null;
        (first || dlg.querySelector(`[data-lp-step="${step}"] input`)).focus({ preventScroll: true });
    }

    function next() {
        tried[1] = true;
        const { notBuyer, step1 } = refresh();
        if (notBuyer) return;
        if (step1.length) { form.querySelector(`[name="${step1[0]}"]`).focus(); return; }
        track('lead_popup_step2');
        goTo(2);
    }

    /* ── The form ── */
    function readProfile() {
        const fd = new FormData(form);
        const v = k => String(fd.get(k) || '').trim().replace(/\s+/g, ' ');
        return {
            company: v('company'), name: v('name'), title: v('title'), email: v('email'),
            dial: v('dial'), phoneRaw: v('phone'), phone: dial.fullNumber(v('dial'), v('phone')),
            buyer: v('buyer'), country: v('country'), range: v('range'), volume: v('volume'), licence: v('licence'),
            samples: fd.get('samples') === 'yes'
        };
    }

    // What still needs an answer, per step: { step1: [names], step2: { name: message } }. Shows the messages for a
    // step once the visitor has tried to move past it, and keeps the buttons in step with the answers.
    function refresh() {
        const p = readProfile();
        const notBuyer = p.buyer === NOT_BUYER;
        const step1 = GROUPS.map(([k]) => k).filter(k => !p[k]);
        const step2 = {};
        if (p.company.length < 2) step2.company = 'Please enter your company name.';
        if (p.name.length < 2) step2.name = 'Please enter your name.';
        if (!EMAIL_RE.test(p.email)) step2.email = p.email ? 'Please check your email address.' : 'Please enter your work email.';
        if (p.country.length < 2) step2.country = 'Please enter the country you will import into.';
        if (!p.phone) step2.phone = !p.phoneRaw ? 'Please enter your phone number.' : !p.dial ? 'Please choose a country code.' : 'Please check your phone number.';

        dlg.querySelector('[data-lp-not-buyer]').hidden = !notBuyer;
        dlg.querySelector('[data-lp-next]').disabled = notBuyer;
        GROUPS.forEach(([k]) => {
            dlg.querySelector(`#lp-${k}-msg`).textContent = tried[1] && step1.includes(k) ? 'Please choose one.' : '';
        });
        ['company', 'name', 'email', 'country', 'phone'].forEach(k => {
            const msg = tried[2] ? step2[k] || '' : '';
            form.elements[k].setAttribute('aria-invalid', msg ? 'true' : 'false');
            dlg.querySelector(`#lp-${k}-msg`).textContent = msg;
        });
        const code = dlg.querySelector('.lp__code');
        if (tried[2] && step2.phone && !p.dial) code.setAttribute('data-invalid', ''); else code.removeAttribute('data-invalid');
        return { p, notBuyer, step1, step2 };
    }

    async function submit(e) {
        e.preventDefault();
        if (currentStep() === 1) return next();
        tried[2] = true;
        const { p, notBuyer, step1, step2 } = refresh();
        if (notBuyer || step1.length) return goTo(1);
        const missing = Object.keys(step2);
        if (missing.length) { form.elements[missing[0]].focus(); return; }

        const btn = form.querySelector('[type="submit"]');
        const label = btn.querySelector('[data-lp-label]');
        const errorBox = form.querySelector('.lp__error');
        btn.setAttribute('aria-busy', 'true');
        btn.disabled = true;
        label.textContent = 'Sending…';
        errorBox.hidden = true;

        const text = buildMessage(p);
        const record = {
            ...p, channel: 'email', page: location.pathname + '#popup', url: location.origin + location.pathname, utm: utm(), products: ''
        };
        const ok = await Promise.any([within(saveEnquiry(record), 12000), within(emailDesk(record, text.replace(/\*/g, '')), 12000)])
            .then(() => true, () => false);

        btn.removeAttribute('aria-busy');
        btn.disabled = false;
        label.textContent = 'Send enquiry';
        if (!ok) {
            const mail = `mailto:${DESK_EMAIL}?subject=${encodeURIComponent(`Export enquiry: ${p.company}, ${p.country}`)}&body=${encodeURIComponent(text.replace(/\*/g, ''))}`;
            errorBox.innerHTML = `We couldn't send this from the page just now. <a href="${mail}">Open it in your email app</a>, or <a href="${waLink(text)}" target="_blank" rel="noopener">send it on WhatsApp</a>.`;
            errorBox.hidden = false;
            return;
        }
        sent = true;
        if (!preview) store.set(KEY, { sent: Date.now() });
        // The sheet's own profile: pre-fills the landing page's sheet and sticky WhatsApp button on later visits
        store.set(PROFILE_KEY, {
            company: p.company, name: p.name, title: p.title, email: p.email, dial: p.dial, phone: p.phoneRaw, buyer: p.buyer,
            country: p.country, range: p.range, volume: p.volume, licence: p.licence
        });
        track('lead_popup_submit', { buyer: p.buyer, range: p.range, volume: p.volume, licence: p.licence, country: p.country, samples: p.samples });
        fillSheet(p);
        showDone(p, text);
    }

    function showDone(p, text) {
        dlg.querySelector('[data-lp-view="form"]').hidden = true;
        const done = dlg.querySelector('[data-lp-view="done"]');
        done.hidden = false;
        done.querySelector('[data-lp-done-text]').textContent =
            `It reached the export desk at ${DESK_EMAIL}. We reply to ${p.email} within one business day (IST).`;
        done.querySelector('[data-lp-wa]').href = waLink(text);
        dlg.querySelector('.lp__scroll').scrollTop = 0;
        done.querySelector('[data-lp-done-title]').focus({ preventScroll: true });
    }

    // Landing page: carry the answers into the sheet below, so a buyer who goes on to it finds them filled in.
    function fillSheet(p) {
        const sheet = document.querySelector('#enquiry-sheet form');
        if (!sheet) return;
        const fire = (el, type) => el.dispatchEvent(new Event(type, { bubbles: true }));
        if (sheet.elements.dial && p.dial) { sheet.elements.dial.value = p.dial; fire(sheet.elements.dial, 'change'); }
        [['company', p.company], ['name', p.name], ['title', p.title], ['email', p.email], ['country', p.country], ['phone', p.phoneRaw]]
            .forEach(([k, v]) => {
                const el = sheet.elements[k];
                if (!el || !v || el.value.trim()) return;
                el.value = v;
                fire(el, 'input');
            });
        ['buyer', 'range', 'volume', 'licence'].forEach(k => {
            const radio = [...(sheet.elements[k] || [])].find(r => r.value === p[k]);
            if (radio && !radio.checked) { radio.checked = true; fire(radio, 'change'); }
        });
        if (p.samples && sheet.elements.samples && !sheet.elements.samples.checked) {
            sheet.elements.samples.checked = true;
            fire(sheet.elements.samples, 'change');
        }
    }

    /* ── Sending ── */
    function utm() {
        return ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid', 'fbclid']
            .filter(k => params.get(k)).map(k => `${k.replace('utm_', '')}=${params.get(k)}`).join(' · ');
    }

    // Word for word the sheet's message (campaign/src/ui/enquiry.js buildMessage), without a product list
    function buildMessage(p) {
        const out = [SHEET_TAG, ''];
        const who = p.name ? `${p.name}${p.title ? `, ${p.title}` : ''}` : '';
        const samples = p.samples ? 'Yes, please send samples first' : 'No';
        [['Company', p.company], ['Name', who], ['Email', p.email], ['Phone', p.phone], ['Buyer type', p.buyer], ['Country', p.country], ['Range', p.range],
            ['Order volume', p.volume], ['Import licence', p.licence], ['Samples needed', samples]]
            .forEach(([k, v]) => out.push(`${k}: ${v || '-'}`));
        out.push('');
        out.push('Please send the price list, lead time and certificates for my market.');
        out.push('');
        const tags = utm();
        out.push(`Sent from ${location.host || 'chw.co.in'}${location.pathname} (popup)${tags ? ' · ' + tags : ''}`);
        return out.join('\n');
    }

    const waLink = text => `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(text)}`;

    function within(promise, ms) {
        return Promise.race([promise, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
    }

    // keepalive lets the request finish if the visitor leaves right away; one plain retry if a browser refuses it
    function post(url, body) {
        const send = keepalive => fetch(url, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive
        }).then(r => (r.ok ? r : Promise.reject(new Error(`HTTP ${r.status}`))));
        return send(true).catch(err => (err instanceof TypeError ? send(false) : Promise.reject(err)));
    }

    function autoId() {
        const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        return Array.from(crypto.getRandomValues(new Uint8Array(20)), b => abc[b % 62]).join('');
    }

    // Upper bounds, kept in step with validNewEnquiry() in firestore.rules (as campaign/src/ui/leads.js)
    const LIMITS = {
        company: 200, name: 120, title: 120, email: 320, phone: 20, buyer: 80, country: 80, range: 80,
        volume: 80, licence: 40, products: 4000, channel: 20, page: 2048, utm: 500
    };

    // Firestore REST, as campaign/src/ui/leads.js saveEnquiry: a create (never an overwrite) with a server timestamp
    async function saveEnquiry(e) {
        const { firebaseConfig: { projectId, apiKey } } = await import(new URL('js/firebase-config.js', ROOT).href);
        const id = autoId();
        const fields = { id: { stringValue: id }, samples: { booleanValue: !!e.samples } };
        Object.entries(LIMITS).forEach(([k, max]) => { fields[k] = { stringValue: String(e[k] || '').slice(0, max) }; });
        const db = `projects/${projectId}/databases/(default)/documents`;
        return post(`https://firestore.googleapis.com/v1/${db}:commit?key=${apiKey}`, {
            writes: [{
                update: { name: `${db}/enquiries/${id}`, fields },
                currentDocument: { exists: false },
                updateTransforms: [{ fieldPath: 'created_at', setToServerValue: 'REQUEST_TIME' }]
            }]
        });
    }

    // As campaign/src/ui/leads.js emailDesk; text is the plain enquiry
    function emailDesk(e, text) {
        return post('https://api.emailjs.com/api/v1.0/email/send', {
            service_id: EMAILJS.service,
            template_id: EMAILJS.template,
            user_id: EMAILJS.key,
            template_params: {
                first_name: e.name, last_name: '', user_email: e.email, phone: e.phone, whatsapp: e.phone,
                company: e.company, country: e.country,
                inquiry_type: 'Export enquiry (welcome popup)',
                buyer_type: e.buyer, product_category: e.range, quantity: e.volume,
                customer_message: [`Job title: ${e.title || '-'}`, `Import licence: ${e.licence}`, `Samples needed: ${e.samples ? 'Yes' : 'No'}`].join('\n'),
                page: e.url,
                message: text
            }
        });
    }

    function track(event, data = {}) {
        try {
            (window.dataLayer = window.dataLayer || []).push({ event, ...data });
            if (typeof window.gtag === 'function') window.gtag('event', event, data);
        } catch { /* analytics optional */ }
    }

    schedule();
})();
