// Oyunun dil kodu > mağazaların kendi kodları.
const T = { en: ['en-US', 'en-US'], tr: ['tr', 'tr-TR'], de: ['de-DE', 'de-DE'], fr: ['fr-FR', 'fr-FR'], es: ['es-ES', 'es-ES'], it: ['it', 'it-IT'], pt: ['pt-BR', 'pt-BR'], ru: ['ru', 'ru-RU'], ja: ['ja', 'ja-JP'], ko: ['ko', 'ko-KR'], 'zh-Hans': ['zh-Hans', 'zh-CN'], 'zh-Hant': ['zh-Hant', 'zh-TW'], ar: ['ar-SA', 'ar'], nl: ['nl-NL', 'nl-NL'], pl: ['pl', 'pl-PL'], id: ['id', 'id'], hi: ['hi', 'hi-IN'], uk: ['uk', 'uk'], vi: ['vi', 'vi'], th: ['th', 'th'], sv: ['sv', 'sv-SE'] };
const bul = (d, i) => { if (!T[d]) throw new Error(`"${d}" dilinin mağaza kodu tanımlı değil.`); return T[d][i]; };
export const appleDili = d => bul(d, 0), playDili = d => bul(d, 1);

export const TANINAN = Object.keys(T);
/** Ayarlarda başka bir liste yoksa mağazalarda en çok kullanılan 11 dil. */
export const VARSAYILAN = ['en', 'tr', 'de', 'fr', 'es', 'it', 'pt', 'ru', 'ja', 'ko', 'ar'];
export const magazaDilleri = ayar => ayar.magazaDilleri?.length ? ayar.magazaDilleri : VARSAYILAN;
