// Ortak yardımcılar. Paket gerekmez: yalnız Node 20+. Anahtarlar yerinde okunur; kopyalanmaz, yazdırılmaz.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const KOK = join(dirname(fileURLToPath(import.meta.url)), '..');
export const VERI = process.env.YAYIN_VERI || join(KOK, '.veri');
const AYAR = process.env.YAYIN_AYAR || join(KOK, 'ayarlar.json');
const LISTE = process.env.YAYIN_OYUNLAR || join(KOK, 'oyunlar.json');

export const ev = yol => resolve(String(yol).replace(/^~(?=$|\/)/, homedir()));
export const oku = yol => JSON.parse(readFileSync(yol, 'utf8').replace(/^\uFEFF/, ''));
export const okuVarsa = (yol, yoksa = null) => existsSync(yol) ? oku(yol) : yoksa;

/** Yarım dosya kalmasın diye önce yanına yazar, sonra yerine koyar. */
export function yaz(yol, icerik) {
  mkdirSync(dirname(yol), { recursive: true });
  const gecici = `${yol}.${process.pid}.gecici`;
  writeFileSync(gecici, typeof icerik === 'string' || Buffer.isBuffer(icerik) ? icerik : JSON.stringify(icerik, null, 2) + '\n');
  renameSync(gecici, yol);
}

export const ayarlar = () => okuVarsa(AYAR, okuVarsa(join(KOK, 'ayarlar.ornek.json'), {}));
export const ayarlariYaz = a => yaz(AYAR, a);
export const oyunlar = () => okuVarsa(LISTE, okuVarsa(join(KOK, 'oyunlar.ornek.json'), []));
export const oyunlariYaz = liste => yaz(LISTE, liste);

export function oyunBul(id) {
  const oyun = oyunlar().find(o => o.id === id);
  if (!oyun) throw new Error(`"${id}" adlı oyun listede yok. Var olanlar: ${oyunlar().map(o => o.id).join(', ') || 'hiçbiri'}`);
  return oyun;
}

/** Claude Code'un açık olduğu klasörden oyunu bulur: projenin içi ya da projeyi tek başına barındıran üst klasör. */
export function oyunYoldan(yol) {
  const aranan = ev(yol), hepsi = oyunlar().filter(o => o.klasor);
  const icinde = hepsi.find(o => aranan === ev(o.klasor) || aranan.startsWith(ev(o.klasor) + '/'));
  const ustunde = hepsi.filter(o => ev(o.klasor).startsWith(aranan + '/'));
  return icinde ?? (ustunde.length === 1 ? ustunde[0] : null);
}

export const paketYolu = (oyun, ...alt) => {
  if (!oyun.klasor) throw new Error(`${oyun.ad} için proje klasörü tanımlı değil.`);
  return join(ev(oyun.klasor), 'yayin', ...alt);
};

/** Mağaza hatalarının içine anahtar ya da belirteç sızarsa ekrana ve kayda gitmesin. */
export const maskele = metin => String(metin)
  .replace(/-----BEGIN[\s\S]*?-----END[^-]*-----/g, '[gizli]')
  .replace(/\b(eyJ[\w-]+\.[\w-]+\.[\w-]+|ya29\.[\w.-]+|AIza[\w-]{20,})/g, '[gizli]')
  .replace(/(Bearer\s+)\S+/gi, '$1[gizli]');

export function kaydet(oyun, olay, ayrinti = '') {
  const yol = join(VERI, 'kayit.json');
  const kayit = okuVarsa(yol, []);
  kayit.push({ zaman: new Date().toISOString(), oyun: oyun?.id ?? null, olay, ayrinti: maskele(ayrinti) });
  yaz(yol, kayit.slice(-500));
}
export const kayitlar = oyunId => okuVarsa(join(VERI, 'kayit.json'), []).filter(k => !oyunId || k.oyun === oyunId).reverse();
