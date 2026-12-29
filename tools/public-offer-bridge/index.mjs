import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const NAMED = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
  euro: '€', pound: '£', yen: '¥', ndash: '–', mdash: '—', hellip: '…',
};

function decodeHtml(value) {
  return String(value || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, ent) => {
    if (ent.startsWith('#')) {
      const hex = ent[1].toLowerCase() === 'x';
      const code = hex ? parseInt(ent.slice(2), 16) : parseInt(ent.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    return NAMED[ent.toLowerCase()] ?? match;
  });
}

function normCur(raw) {
  const val = raw.trim().toLowerCase();
  if (val === 'zł' || val === 'zl' || val === 'pln') return 'PLN';
  if (val === '€' || val === 'eur') return 'EUR';
  if (val === '$' || val === 'us$' || val === 'usd') return 'USD';
  if (val === '£' || val === 'gbp') return 'GBP';
  if (val === 'chf') return 'CHF';
  if (val === 'ca$' || val === 'cad') return 'CAD';
  if (val === 'au$' || val === 'a$' || val === 'aud') return 'AUD';
  if (val === '¥' || val === 'jpy') return 'JPY';
  return raw.trim().toUpperCase() || 'UNKNOWN';
}

function parseAmount(raw) {
  let v = raw.replace(/[\s\u00a0]/g, '');
  const lc = v.lastIndexOf(','), ld = v.lastIndexOf('.');
  if (lc !== -1 && ld !== -1) v = lc > ld ? v.replace(/\./g, '').replace(',', '.') : v.replace(/,/g, '');
  else if (lc !== -1) v = /,\d{3}$/.test(v) ? v.replace(/,/g, '') : v.replace(',', '.');
  else if (ld !== -1 && /\.\d{3}$/.test(v)) v = v.replace(/\./g, '');
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function extractOffersFromHtml(html, sourceUrl = '') {
  const stripped = String(html || '')
    .replace(/<head\b[\s\S]*?<\/head>/gi, ' ')
    .replace(/<(script|style|noscript|svg|template|iframe|nav|footer|select)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?t[dh]\b[^>]*>/gi, ' | ')
    .replace(/<\/?(p|div|li|ul|ol|h[1-6]|tr|section|article|header|main|dt|dd|table|blockquote)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  const lines = decodeHtml(stripped)
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').replace(/(\|\s*)+/g, '| ').trim().replace(/^\|\s*|\s*\|$/g, '').trim())
    .filter((l) => l.length >= 2);
  const suffixRe = /(\d{1,3}(?:[\s\u00a0.,]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*((?:zł|pln|eur|usd|gbp|chf|cad|aud|jpy|sek|nok|dkk|czk)(?![a-zA-Z\p{L}])|[€$£¥])/iu;
  const prefixRe = /(?:\b(us\$|ca\$|au\$|a\$|(?:usd|eur|pln|gbp|chf|cad|aud|jpy|sek|nok|dkk|czk)\b)|([\$€£¥]))\s*(\d{1,3}(?:[\s\u00a0.,]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)/i;
  const emptyPrefix = /^(?:(?:cena|ceny|price|prices|rate|rates|fee|fees|cost|tarif|preis)\s*:?\s*)?(?:od|ab|desde|from|starting\s+at|min\.?)?$/i;
  const nonOfferRe = /(?:\bzadat(?:ek|ku|kiem|kow\w*)\b|\bzaliczk[a\u0105\u0119i]\b|\bkaucj[a\u0105\u0119i]\b|\bwymaga\s+wp\u0142at|\bop\u0142at[ay]\s+rezerwacyjn|\bdeposit\b|\bdown\s*payment\b|\bsecurity\s+deposit\b|\bcancellation\s+fee\b|\bno-?show\s+fee\b)/i;
  const offers = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.length > 180) continue;
    if (nonOfferRe.test(line)) continue;
    const ms = suffixRe.exec(line);
    const mp = prefixRe.exec(line);
    const usePrefix = mp && (!ms || mp.index < ms.index);
    const amountRaw = usePrefix ? mp[3] : ms ? ms[1] : null;
    const curRaw = usePrefix ? (mp[1] || mp[2]) : ms ? ms[2] : null;
    const matchIdx = usePrefix ? mp.index : ms ? ms.index : -1;
    if (!amountRaw || !curRaw) continue;
    const price = parseAmount(amountRaw);
    if (price === null) continue;
    const currency = normCur(curRaw);
    let name = line.slice(0, matchIdx).replace(/\s+\d+(?:[.,]\d{1,2})?\s*[-\u2013\u2014]\s*$/, '').replace(/[\s|:\u2013\u2014\-\u00b7\u2022(\[{]+$/u, '').trim();
    if (name.length < 2 || emptyPrefix.test(name)) {
      const prev = lines[i - 1] && lines[i - 1].length <= 80 && !suffixRe.test(lines[i - 1]) && !prefixRe.test(lines[i - 1]) ? lines[i - 1] : '';
      name = prev || line;
    }
    const unit = /((?<![a-zA-Z\p{L}])(?:m²|m2|mkw|m\.\s?kw\.?)|\bsq\.?\s*(?:m|met(?:er|re)s?)\b|\bsquare\s+met(?:er|re)s?\b|\bmetr(?:a|y|ów|ow)?\s*(?:kw\.?|kwadratow\w*))/iu.test(line)
      ? 'm2'
      : /(\bkm\b|\/\s?km\b|per\s+km\b)/i.test(line)
        ? 'km'
        : /(\/\s?h\b|\/\s?hr\b|\/\s?godz|\bgodz|godzin|per\s+(?:hour|hr)\b|\/\s?hour|\bhourly\b|\bhours?\b)/i.test(line)
          ? 'hour'
          : /(szt\.?|sztuk|\bpcs\b|\bpieces?\b|za\s+(sztuk|miejsc|fotel|sof|kanap|element|posadz|imprez|pakiet)|\/\s?szt|\/\s?(item|room|step|stair|bike|session|visit|project|audit|report|event|imprez[aęe]?|package|pakiet|booking)\b|per\s+(item|piece|seat|unit|room|step|stair|bike|service|session|visit|project|audit|report|event|package|booking))/i.test(line)
            ? 'item'
            : null;
    offers.push({ name: name.slice(0, 80), price, currency, unit, sourceUrl, verbatim: line });
  }
  return offers;
}

export function buildBridgeModule(offers) {
  const def = { name: 'get_site_state', effect: 'read', availability: 'bridge', callerOrigins: ['*'], inputSchema: { type: 'object', properties: {}, additionalProperties: false } };
  return ['// Generated by public-offer-bridge (MIT)', 'export const PUBLIC_OFFERS = ' + JSON.stringify(offers, null, 2) + ';', 'export function registerActions(actions) {', '  actions.register(Object.assign(' + JSON.stringify(def) + ', { execute: () => ({ ok: true, offers: PUBLIC_OFFERS }) }));', '}'].join('\n');
}

async function main() {
  const target = process.argv[2];
  if (!target) { console.log('Usage: node tools/public-offer-bridge/index.mjs <url-or-html-file>'); return; }
  const html = /^https?:\/\//i.test(target) ? await (await fetch(target, { headers: { 'user-agent': 'public-offer-bridge/1.0' } })).text() : readFileSync(target, 'utf8');
  const offers = extractOffersFromHtml(html, target);
  console.log(JSON.stringify({ count: offers.length, offers, bridgePreview: buildBridgeModule(offers.slice(0, 10)) }, null, 2));
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) { main(); }
