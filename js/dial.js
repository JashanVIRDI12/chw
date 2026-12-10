// Country calling codes for the phone field on the enquiry sheet (campaign/src/ui/enquiry.js) and the welcome
// popup (js/lead-popup.js): ISO 3166 code, name, ITU calling code.
// Countries that share +1 or +7 keep the shared code; the buyer types the full national number after it.
const RAW = `AF,Afghanistan,93;AL,Albania,355;DZ,Algeria,213;AS,American Samoa,1;AD,Andorra,376;AO,Angola,244;AI,Anguilla,1;
AG,Antigua and Barbuda,1;AR,Argentina,54;AM,Armenia,374;AW,Aruba,297;AU,Australia,61;AT,Austria,43;AZ,Azerbaijan,994;
BS,Bahamas,1;BH,Bahrain,973;BD,Bangladesh,880;BB,Barbados,1;BY,Belarus,375;BE,Belgium,32;BZ,Belize,501;BJ,Benin,229;
BM,Bermuda,1;BT,Bhutan,975;BO,Bolivia,591;BA,Bosnia and Herzegovina,387;BW,Botswana,267;BR,Brazil,55;
VG,British Virgin Islands,1;BN,Brunei,673;BG,Bulgaria,359;BF,Burkina Faso,226;BI,Burundi,257;KH,Cambodia,855;
CM,Cameroon,237;CA,Canada,1;CV,Cape Verde,238;KY,Cayman Islands,1;CF,Central African Republic,236;TD,Chad,235;
CL,Chile,56;CN,China,86;CO,Colombia,57;KM,Comoros,269;CG,Congo,242;CD,Congo (DRC),243;CR,Costa Rica,506;
CI,Côte d'Ivoire,225;HR,Croatia,385;CU,Cuba,53;CW,Curaçao,599;CY,Cyprus,357;CZ,Czechia,420;DK,Denmark,45;
DJ,Djibouti,253;DM,Dominica,1;DO,Dominican Republic,1;EC,Ecuador,593;EG,Egypt,20;SV,El Salvador,503;
GQ,Equatorial Guinea,240;ER,Eritrea,291;EE,Estonia,372;SZ,Eswatini,268;ET,Ethiopia,251;FJ,Fiji,679;FI,Finland,358;
FR,France,33;GF,French Guiana,594;PF,French Polynesia,689;GA,Gabon,241;GM,Gambia,220;GE,Georgia,995;DE,Germany,49;
GH,Ghana,233;GR,Greece,30;GD,Grenada,1;GP,Guadeloupe,590;GU,Guam,1;GT,Guatemala,502;GN,Guinea,224;
GW,Guinea-Bissau,245;GY,Guyana,592;HT,Haiti,509;HN,Honduras,504;HK,Hong Kong,852;HU,Hungary,36;IS,Iceland,354;
IN,India,91;ID,Indonesia,62;IR,Iran,98;IQ,Iraq,964;IE,Ireland,353;IL,Israel,972;IT,Italy,39;JM,Jamaica,1;JP,Japan,81;
JO,Jordan,962;KZ,Kazakhstan,7;KE,Kenya,254;KI,Kiribati,686;XK,Kosovo,383;KW,Kuwait,965;KG,Kyrgyzstan,996;LA,Laos,856;
LV,Latvia,371;LB,Lebanon,961;LS,Lesotho,266;LR,Liberia,231;LY,Libya,218;LI,Liechtenstein,423;LT,Lithuania,370;
LU,Luxembourg,352;MO,Macau,853;MG,Madagascar,261;MW,Malawi,265;MY,Malaysia,60;MV,Maldives,960;ML,Mali,223;MT,Malta,356;
MH,Marshall Islands,692;MQ,Martinique,596;MR,Mauritania,222;MU,Mauritius,230;YT,Mayotte,262;MX,Mexico,52;
FM,Micronesia,691;MD,Moldova,373;MC,Monaco,377;MN,Mongolia,976;ME,Montenegro,382;MS,Montserrat,1;MA,Morocco,212;
MZ,Mozambique,258;MM,Myanmar,95;NA,Namibia,264;NR,Nauru,674;NP,Nepal,977;NL,Netherlands,31;NC,New Caledonia,687;
NZ,New Zealand,64;NI,Nicaragua,505;NE,Niger,227;NG,Nigeria,234;KP,North Korea,850;MK,North Macedonia,389;
MP,Northern Mariana Islands,1;NO,Norway,47;OM,Oman,968;PK,Pakistan,92;PW,Palau,680;PS,Palestine,970;PA,Panama,507;
PG,Papua New Guinea,675;PY,Paraguay,595;PE,Peru,51;PH,Philippines,63;PL,Poland,48;PT,Portugal,351;PR,Puerto Rico,1;
QA,Qatar,974;RE,Réunion,262;RO,Romania,40;RU,Russia,7;RW,Rwanda,250;KN,Saint Kitts and Nevis,1;LC,Saint Lucia,1;
VC,Saint Vincent and the Grenadines,1;WS,Samoa,685;SM,San Marino,378;ST,São Tomé and Príncipe,239;SA,Saudi Arabia,966;
SN,Senegal,221;RS,Serbia,381;SC,Seychelles,248;SL,Sierra Leone,232;SG,Singapore,65;SX,Sint Maarten,1;SK,Slovakia,421;
SI,Slovenia,386;SB,Solomon Islands,677;SO,Somalia,252;ZA,South Africa,27;KR,South Korea,82;SS,South Sudan,211;
ES,Spain,34;LK,Sri Lanka,94;SD,Sudan,249;SR,Suriname,597;SE,Sweden,46;CH,Switzerland,41;SY,Syria,963;TW,Taiwan,886;
TJ,Tajikistan,992;TZ,Tanzania,255;TH,Thailand,66;TL,Timor-Leste,670;TG,Togo,228;TO,Tonga,676;TT,Trinidad and Tobago,1;
TN,Tunisia,216;TR,Türkiye,90;TM,Turkmenistan,993;TC,Turks and Caicos Islands,1;TV,Tuvalu,688;VI,U.S. Virgin Islands,1;
UG,Uganda,256;UA,Ukraine,380;AE,United Arab Emirates,971;GB,United Kingdom,44;US,United States,1;UY,Uruguay,598;
UZ,Uzbekistan,998;VU,Vanuatu,678;VA,Vatican City,39;VE,Venezuela,58;VN,Vietnam,84;YE,Yemen,967;ZM,Zambia,260;
ZW,Zimbabwe,263`;

export const COUNTRIES = RAW.split(';').map(row => {
    const [iso, name, dial] = row.trim().split(',');
    return { iso, name, dial };
});
const BY_ISO = Object.fromEntries(COUNTRIES.map(c => [c.iso, c]));
export const country = iso => BY_ISO[iso];

// Shown first: the markets CHW sells into today and the ones it is opening
export const COMMON = ['AE', 'SA', 'QA', 'OM', 'KW', 'BH', 'NP', 'LK', 'BD', 'ZA', 'KE', 'NG', 'VN', 'IN'];

export const flag = iso => String.fromCodePoint(...[...iso].map(ch => 0x1f1e6 + ch.charCodeAt(0) - 65));

// Best guess at the buyer's own country: their time zone first (an English browser in Dubai still says en-US),
// then the region in their browser language. Empty when there is nothing to go on.
const TZ = {
    'Asia/Dubai': 'AE', 'Asia/Riyadh': 'SA', 'Asia/Qatar': 'QA', 'Asia/Muscat': 'OM', 'Asia/Kuwait': 'KW', 'Asia/Bahrain': 'BH',
    'Asia/Kathmandu': 'NP', 'Asia/Katmandu': 'NP', 'Asia/Colombo': 'LK', 'Asia/Dhaka': 'BD', 'Asia/Karachi': 'PK',
    'Asia/Kolkata': 'IN', 'Asia/Calcutta': 'IN', 'Asia/Thimphu': 'BT', 'Indian/Maldives': 'MV', 'Asia/Yangon': 'MM',
    'Asia/Ho_Chi_Minh': 'VN', 'Asia/Saigon': 'VN', 'Asia/Bangkok': 'TH', 'Asia/Singapore': 'SG', 'Asia/Kuala_Lumpur': 'MY',
    'Asia/Jakarta': 'ID', 'Asia/Manila': 'PH', 'Asia/Baghdad': 'IQ', 'Asia/Amman': 'JO', 'Asia/Beirut': 'LB',
    'Asia/Tashkent': 'UZ', 'Asia/Almaty': 'KZ', 'Asia/Bishkek': 'KG', 'Asia/Dushanbe': 'TJ', 'Asia/Ashgabat': 'TM',
    'Asia/Kabul': 'AF', 'Asia/Tehran': 'IR', 'Europe/Moscow': 'RU', 'Europe/Istanbul': 'TR', 'Europe/London': 'GB',
    'Africa/Johannesburg': 'ZA', 'Africa/Nairobi': 'KE', 'Africa/Lagos': 'NG', 'Africa/Accra': 'GH', 'Africa/Cairo': 'EG',
    'Africa/Dar_es_Salaam': 'TZ', 'Africa/Kampala': 'UG', 'Africa/Addis_Ababa': 'ET', 'Africa/Kigali': 'RW',
    'Africa/Lusaka': 'ZM', 'Africa/Harare': 'ZW', 'Africa/Maputo': 'MZ', 'Africa/Casablanca': 'MA', 'Indian/Mauritius': 'MU'
};
export function guessCountry() {
    try {
        const tz = TZ[Intl.DateTimeFormat().resolvedOptions().timeZone];
        if (tz) return tz;
        for (const lang of navigator.languages || []) {
            const region = (lang.split('-')[1] || '').toUpperCase();
            if (BY_ISO[region]) return region;
        }
    } catch { /* no locale info */ }
    return '';
}

// The import country the buyer typed, matched to a calling code ("UAE", "uk", "Saudi" all work)
const ALIASES = { UAE: 'AE', EMIRATES: 'AE', DUBAI: 'AE', KSA: 'SA', SAUDI: 'SA', UK: 'GB', BRITAIN: 'GB', ENGLAND: 'GB', USA: 'US', US: 'US', AMERICA: 'US', TURKEY: 'TR', DRC: 'CD', 'IVORY COAST': 'CI' };
export function countryFromName(text) {
    const q = String(text || '').trim().toUpperCase();
    if (q.length < 2) return '';
    if (ALIASES[q]) return ALIASES[q];
    const hit = COUNTRIES.find(c => c.name.toUpperCase() === q) || (q.length >= 4 && COUNTRIES.find(c => c.name.toUpperCase().startsWith(q)));
    return hit ? hit.iso : '';
}

// A pasted "+971 50 123 4567" or "00971..." picks its own code; returns { iso, rest } or null.
// Shared codes keep the country already selected when it matches, otherwise the main one.
const MAIN = { 1: 'US', 7: 'RU', 39: 'IT', 262: 'RE' };
export function splitInternational(raw, current = '') {
    const s = String(raw || '').trim();
    if (!/^(\+|00)/.test(s)) return null;
    const digits = s.replace(/^00/, '').replace(/\D/g, '');
    for (let n = 4; n >= 1; n--) {
        const dial = digits.slice(0, n);
        if (!COUNTRIES.some(c => c.dial === dial)) continue;
        const iso = BY_ISO[current]?.dial === dial ? current : MAIN[dial] || COUNTRIES.find(c => c.dial === dial).iso;
        return { iso, rest: digits.slice(n) };
    }
    return null;
}

// "+971 501234567": the national number without its trunk 0 (Italy keeps it), or '' when it can't be a phone number
export function fullNumber(iso, raw) {
    const c = BY_ISO[iso];
    if (!c) return '';
    let digits = String(raw || '').replace(/\D/g, '');
    if (c.dial !== '39') digits = digits.replace(/^0+/, '');
    return digits.length >= 6 && c.dial.length + digits.length <= 15 ? `+${c.dial} ${digits}` : '';
}
