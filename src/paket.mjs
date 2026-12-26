// Biten paketin içine bakar: gerçek reklam kimlikleri, sıralama tabloları ve paket adı gerçekten içeride mi?
// Kodun ve panelin doğru olması yetmez; oyuncuya giden dosya budur. Okunamayan pakette hiçbir şey iddia edilmez.
import { closeSync, existsSync, fstatSync, openSync, readFileSync, readSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { okuVarsa, paketYolu } from './ortak.mjs';
import { secimOku, secimVar } from './secim.mjs';

/** Paket kurmadan zip okuyucu: yalnızca seçilen girdileri açar. */
export function* zipOku(yol, sec) {
  const f = openSync(yol, 'r'); try {
    const boy = fstatSync(f).size, al = (yer, n) => { const b = Buffer.alloc(n); readSync(f, b, 0, n, yer); return b; }, son = al(Math.max(0, boy - 66000), Math.min(boy, 66000)), i = son.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])); if (i < 0) throw new Error('Zip değil.');
    const dizin = al(son.readUInt32LE(i + 16), son.readUInt32LE(i + 12));
    for (let p = 0; p + 46 <= dizin.length && dizin.readUInt32LE(p) === 0x02014b50;) {
      const tur = dizin.readUInt16LE(p + 10), n = dizin.readUInt32LE(p + 20), acik = dizin.readUInt32LE(p + 24), ad = dizin.toString('utf8', p + 46, p + 46 + dizin.readUInt16LE(p + 28)), yer = dizin.readUInt32LE(p + 42); p += 46 + dizin.readUInt16LE(p + 28) + dizin.readUInt16LE(p + 30) + dizin.readUInt16LE(p + 32);
      if (!sec(ad) || acik > 2e8) continue; const bas = al(yer, 30), veri = al(yer + 30 + bas.readUInt16LE(26) + bas.readUInt16LE(28), n); yield { ad, veri: tur === 8 ? inflateRawSync(veri) : veri };
    }
  } finally { closeSync(f); }
}
function* klasorOku(kok, sec, alt = '') { for (const e of readdirSync(join(kok, alt), { withFileTypes: true })) { const y = alt ? `${alt}/${e.name}` : e.name; if (e.isDirectory()) yield* klasorOku(kok, sec, y); else if (sec(y) && statSync(join(kok, y)).size < 2e8) yield { ad: y, veri: readFileSync(join(kok, y)) }; } }
const icinde = (veri, m) => veri.includes(m) || veri.includes(Buffer.from(m, 'utf16le'));
const MANIFEST = /(^|\/)(manifest\/)?AndroidManifest\.xml$/, VERI = /assets\/bin\/Data\/|^Data\/|libapp\.so$|App\.framework\/App$/, DEV = /\.(resS|resource|ress)$/i;

/** dosya: .aab, .apk ya da .app klasörü. plist: iPhone paketinde Info.plist değerini okuyan işlev. */
export async function paketDenetle({ oyun, dosya, platform, plist }) {
  const s = { hatalar: [], dikkat: [], tamam: [] }; if (!existsSync(dosya) || !secimVar(oyun)) return s; const sec = secimOku(oyun), reklam = sec.ozellikler.reklam, adm = okuVarsa(paketYolu(oyun, 'admob.json'), {})[platform] ?? {}, tablo = okuVarsa(paketYolu(oyun, 'oyun-servisleri-kimlikleri.json'), {}).tablolar ?? {}, magaza = platform === 'ios' ? 'apple' : 'google';
  const kimlik = platform === 'ios' ? oyun.kimlikIos ?? oyun.kimlik : oyun.kimlik, aranan = [...(reklam ? sec.reklamBirimleri.filter(b => adm[b.id]).map(b => ({ tur: 'reklam', ad: b.ad, m: adm[b.id].split('/').at(-1) })) : []), ...(sec.ozellikler.siralama ? Object.entries(tablo).filter(([, x]) => x[magaza]).map(([k, x]) => ({ tur: 'siralama', ad: k, m: x[magaza] })) : [])], bulunan = new Set(); let manifest = null;
  const bak = l => { for (const { ad, veri } of l) if (MANIFEST.test(ad)) manifest ??= veri; else for (const a of aranan) if (!bulunan.has(a) && icinde(veri, a.m)) bulunan.add(a); };
  try { bak(platform === 'ios' ? klasorOku(dosya, y => VERI.test(y) && !DEV.test(y)) : zipOku(dosya, y => MANIFEST.test(y) || VERI.test(y) && !DEV.test(y))); } catch { return s; }
  if (platform === 'ios') {
    const p = k => Promise.resolve(plist?.(k)).then(x => String(x ?? '').trim(), () => ''), id = await p('CFBundleIdentifier'); if (id && id !== kimlik) s.hatalar.push(`Paketin kimliği ${id}, olması gereken ${kimlik}.`); else if (id) s.tamam.push('uygulama kimliği');
    if (reklam && adm.uygulama && id) { const g = await p('GADApplicationIdentifier'); if (g !== adm.uygulama) s.hatalar.push(`Paketteki AdMob uygulama kimliği ${g || 'boş'}; panelde ${adm.uygulama}.`); else s.tamam.push('AdMob uygulama kimliği'); }
  } else if (manifest) {
    if (!icinde(manifest, kimlik)) s.hatalar.push(`Paketin içinde ${kimlik} kimliği görünmüyor; paket başka bir adla çıkmış.`); else s.tamam.push('uygulama kimliği');
    if (reklam && adm.uygulama) { if (icinde(manifest, adm.uygulama)) s.tamam.push('AdMob uygulama kimliği'); else if (icinde(manifest, 'ca-app-pub-3940256099942544')) s.hatalar.push('Pakette Google’ın test AdMob uygulama kimliği var; reklamdan para kazanılmaz.'); }
    if (reklam && !icinde(manifest, 'com.google.android.gms.permission.AD_ID')) s.dikkat.push('Pakette reklam kimliği izni (AD_ID) yok; Google formunda “reklam kimliği kullanılıyor” denirse paket kabul edilmez.');
  }
  // Hiçbiri görünmüyorsa paket sıkıştırılmıştır; eksik denmez.
  for (const [tur, ad] of [['reklam', 'reklam kimliği'], ['siralama', 'sıralama tablosu']]) { const l = aranan.filter(a => a.tur === tur), var_ = l.filter(a => bulunan.has(a)); if (var_.length) s.tamam.push(`${var_.length} ${ad}`); if (bulunan.size && var_.length < l.length) s.dikkat.push(`Paketin içinde şu ${ad} bulunamadı: ${l.filter(a => !bulunan.has(a)).map(a => a.ad).join(', ')}.`); }
  return s;
}
/** Paketi yüklemeden önce çağrılır: kesin yanlışta durur, şüpheliyi sahibine söyler. */
export async function paketeBak(b, x) {
  const s = await paketDenetle(x); if (s.tamam.length) b.de(`Paketin içine bakıldı, yerinde: ${s.tamam.join(', ')}`); if (s.hatalar.length) throw new Error(`Paketin içinde yanlış var, mağazaya yüklenmedi.\n${s.hatalar.join('\n')}`); for (const d of s.dikkat) b.sana(d); return s;
}
