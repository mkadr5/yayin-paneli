// Aracın göremediği işlerde sahibinin "Yaptım" demesi burada durur. Hesap işleri bir kez yapılır, bütün oyunlarda geçerlidir.
import { join } from 'node:path';
import { VERI, okuVarsa, yaz } from './ortak.mjs';
const YOL = join(VERI, 'yapildi.json');
export const yapilanlar = oyunId => { const h = okuVarsa(YOL, {}); return { ...h['*'], ...h[oyunId] }; };
export function yapildiYaz(oyunId, id, deger, not) { const h = okuVarsa(YOL, {}), k = h[oyunId] ??= {}; if (deger) k[id] = { zaman: new Date().toISOString(), ...(not ? { not } : {}) }; else delete k[id]; yaz(YOL, h); return k; }
