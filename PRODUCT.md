# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Export buyers (campaign page, /campaign/):** importers, distributors, private-label brand owners, hospital buyers and pharmacy chains outside India, mostly in the Gulf, South Asia and Africa. They pick products and send a qualifying enquiry sheet on WhatsApp or by email.
- **Website visitors (chw.co.in):** they leave a name, phone and email to download a product PDF.
- **CHW admins (admin.html):** the owner and the export/sales team. They use the page on a laptop and on a phone equally, to see who enquired, reply quickly, and track each lead until it is won or lost.

## Product Purpose

Chase Healthcare & Wellness Pvt. Ltd. (CHW) exports surgical disposables and private-label nutraceuticals, plus hydration sachets and nebulizers. The campaign page turns overseas interest into qualified enquiries. The main site captures PDF-download leads. The admin page is where the team sees both, replies, and follows up, so no enquiry goes unanswered.

## Operating Context

- **Landing-page enquiries:** stored in Firestore `enquiries` (written by campaign/src/ui/leads.js, and by the welcome popup in js/lead-popup.js, which shows the same form in two steps on every public page about 6 seconds after a visitor arrives; its page path ends in `#popup`). Each has company, name, optional job title, email, phone (with country code), buyer type, import country, range, order volume, import licence, samples needed, product list, channel (whatsapp or email), page and UTM tags.
- **Website leads:** stored in Firestore `leads` (written by js/pdf-download.js). Each has name, phone, email and the page path the PDF was downloaded from.
- **Access:** admins sign in with Firebase Auth email/password; access is granted by an `admins/{uid}` document. Firestore rules let admins read, update and delete both collections.
- **Replies:** the export desk replies on WhatsApp (+91 95603 69222) or from export@chw.co.in, within one business day (IST).

## Capabilities and Constraints

- The admin page has three tabs: an overview, landing-page enquiries, and website leads.
- Both enquiries and leads carry a follow-up status (New, Contacted, Quoted, Won, Lost) and private team notes, saved on the same Firestore document so every admin sees them.
- Static site on Vercel; the admin page is plain HTML plus ES modules loading the Firebase web SDK from gstatic. No build step for admin.
- Public visitors can never read enquiries or leads back; only admins can.

## Brand Commitments

- Name: "Chase Healthcare & Wellness Pvt. Ltd." (CHW). Brand colours from chw.co.in: emerald #006241, night #061c15, deep #0b2e22, gold #c8a96e, cream #fbf6ea. Fonts: Inter for UI, Cormorant Garamond for display.
- Export copy never calls CHW a "manufacturer".

## Evidence on Hand

- Testimonials: seven buyer testimonials supplied by the client (December 2026), from the UAE, Qatar, Kenya, Germany and Nepal, shown only on the campaign landing page (`#voices`, data in `VOICES` in campaign/src/main.js; run `npm run build:campaign` after editing). Keep them word for word; do not add star ratings, photos, company logos or "verified" badges, and do not invent more.
- Certifications: only those with a scan in /certificates/ (WHO-GMP, ISO 13485, ISO 9001, ISO 22000, FSSAI, Pharmexcil RCMC). Do not invent others.

## Product Principles

1. Every enquiry gets a reply: what needs a reply today is always the first thing an admin sees.
2. Qualification at a glance: buyer type, country, range, volume and licence decide priority, so they stay visible without opening a record.
3. One tap to reply: WhatsApp, email and call actions sit next to the contact, pre-filled where possible.
4. Buyer data is private: it stays behind admin sign-in and is deleted on request (India's DPDP Act, 2023).
