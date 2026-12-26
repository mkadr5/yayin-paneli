// Yerel panel. Yalnızca bu bilgisayardan açılır (127.0.0.1). Mağazaya yazan işler ayrı süreçte, macOS onayından sonra çalışır.
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { KOK, VERI, ayarlar, ev, kayitlar, maskele, oku, okuVarsa, oyunBul, oyunlar, paketYolu } from './ortak.mjs';
import { akis } from './akis.mjs';
import { ayarDurumu, ayarKaydet, dosyaSec } from './anahtarlar.mjs';
import { Baglam } from './baglanti.mjs';
import { sonAab } from './derle.mjs';
import { VARSAYILAN, TANINAN } from './diller.mjs';
import { hesapSec, tarayiciSec } from './tarayici.mjs';
import { surumDosyasi, yorumlar } from './gonder.mjs';
import { hataAcikla } from './hatalar.mjs';
import { baglantiEkle, duzeltmePromptu, hazirMi } from './hazir.mjs';
import { hazirlikPromptu, yasalHazirla } from './hazirlik.mjs';
import { ASAMA, ISLER, isAc, isBaslat, isGunlugu, isIptal, bekleyenKomutlar, isKomut, isOku, isler } from './isler.mjs';
import { admobAyikla, admobKaydet, appAds, cevapBekleyenler, durumuYenile, hamKlasoru, oyunAyarla, oyunCikar, oyunEkle, siteyiKarsilastir, soruCevapla } from './islem.mjs';
import { SOZLUK, SSS, gorev, gorevDenetle, gorevler } from './kilavuz.mjs';
import { komut } from './komut.mjs';
import { baglantiDene } from './magaza.mjs';
import { ortamDenetle, ortamKaydi } from './ortam.mjs';
import { rapor } from './rapor.mjs';
import { OZELLIKLER, REKLAM_TURLERI, birimDegistir, secimDenetle, secimKaydet, secimOku } from './secim.mjs';
import { anahtarDosyasi, firebaseProjeleri } from './servisler.mjs';
import { yeniSurum } from './surum.mjs';
import { ozet } from './veri-guvenligi.mjs';
import { gorselKoy, gorselSil, gorselSirala, gorselYolu, metinYaz, urunFiyat, vitrin, vitrinOnayla } from './vitrin.mjs';
import { SAYFALAR, sayfaListesi } from './yasal.mjs';
import { yapildiYaz } from './yapildi.mjs';
import { duzeltIstegi, hizliCevap, konusma, sor, takildiklarim, yardimGorseli, yardimGorselYolu, yardimTemizle } from './yardimci.mjs';
import { retIstegi, retKaydi, retYaz } from './ret.mjs';
import { provaKaydi } from './prova.mjs';
import { guncelle, guncellemeBak } from './guncelle.mjs';
import { mcpBagla, tasi } from './tasi.mjs';

const GIZLILIK = { 'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'", 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' };
const DURAGAN = { '/': ['index.html', 'text/html'], '/panel.js': ['panel.js', 'text/javascript'], '/vitrin.js': ['vitrin.js', 'text/javascript'], '/kilavuz.js': ['kilavuz.js', 'text/javascript'], '/sihirbaz.js': ['sihirbaz.js', 'text/javascript'], '/yardimci.js': ['yardimci.js', 'text/javascript'], '/ortak.js': ['ortak.js', 'text/javascript'], '/panel.css': ['panel.css', 'text/css'], '/vitrin.css': ['vitrin.css', 'text/css'] };
const dene = (is, yoksa) => { try { return is(); } catch (h) { return yoksa === undefined ? { hata: maskele(h.message) } : yoksa; } };
const magaza = () => okuVarsa(join(VERI, 'magaza.json'), {}), bilgi = o => okuVarsa(paketYolu(o, 'oyun.json')) ?? { kimlik: o.kimlik, kimlikIos: o.kimlikIos, slug: o.id }, sayfalar = o => dene(() => sayfaListesi(bilgi(o)), SAYFALAR);
/** Çalışan sürüm; diskteki yenilenince panel yeniden başlatmayı önerir. */
const SURUM = oku(join(KOK, 'package.json')).version;
const isGorunumu = i => ({ ...i, ad: i.tur === 'zincir' ? ASAMA[i.secenek?.asama]?.ad : ISLER[i.tur]?.ad, onayIster: Boolean(ISLER[i.tur]?.onay), ...(i.hata ? { aciklama: hataAcikla(i.hata) } : {}), ...(i.adimlar ? { komutlar: bekleyenKomutlar(i.id), adimlar: i.adimlar.map(a => a.durum === 'hata' && a.not ? { ...a, aciklama: hataAcikla(a.not) } : a) } : {}) });

const OKU = {
  '/api/genel': () => ({ surum: SURUM, yeniSurum: [oku(join(KOK, 'package.json')).version].find(x => x !== SURUM) ?? null, tacir: ayarlar().tacir ?? null, ilk: !existsSync(process.env.YAYIN_AYAR || join(KOK, 'ayarlar.json')), ortam: ortamKaydi(), tarayici: ayarlar().tarayici ?? null, hesaplar: ayarlar().hesaplar ?? {}, sozluk: SOZLUK, sss: SSS, ozellikler: OZELLIKLER, reklamTurleri: REKLAM_TURLERI, diller: TANINAN, varsayilanDiller: VARSAYILAN }),
  '/api/ayarlar': () => ayarDurumu(),
  '/api/oyunlar': () => { const m = magaza(); return oyunlar().map(o => ({ ...o, magaza: m[o.id] ?? null, var: Boolean(o.klasor) && existsSync(ev(o.klasor)), simge: dene(() => existsSync(paketYolu(o, 'gorseller', 'google-ikon.png')), false), suren: isler(o.id).find(i => ['calisiyor', 'onay', 'bekliyor'].includes(i.durum))?.durum ?? null })); },
  '/api/akis': q => akis(oyunBul(q.get('id'))),
  '/api/secim': q => { const s = secimOku(oyunBul(q.get('id')), { bos: q.get('bos') === '1' }); return { ...s, denetim: secimDenetle(s) }; },
  '/api/hazir': q => hazirMi(oyunBul(q.get('id'))),
  '/api/vitrin': q => vitrin(oyunBul(q.get('id'))),
  '/api/gorevler': q => gorevler(q.get('id') ? oyunBul(q.get('id')) : null),
  '/api/gorev': q => { const o = q.get('id') ? oyunBul(q.get('id')) : null, g = gorev(o, q.get('gorev')); return { ...g, ...(g.admob && o ? { kimlikler: okuVarsa(paketYolu(o, 'admob.json'), {}), turler: REKLAM_TURLERI, birimler: secimOku(o).reklamBirimleri, platform: secimOku(o).platform } : {}), ...(g.yasal && o ? { sayfalar: OKU['/api/yasal-liste'](q) } : {}) }; },
  '/api/yasal-liste': q => { const o = oyunBul(q.get('id')), site = okuVarsa(join(VERI, 'site.json'), {})[o.id]?.sayfalar ?? {}, slug = dene(() => bilgi(o).slug, o.id); return sayfalar(o).map(s => ({ ...s, adres: `${ayarlar().site}/${slug}/${s.id}`, var: dene(() => existsSync(paketYolu(o, 'yasal', s.id + '.html')), false), site: site[s.id] ?? null })); },
  '/api/is': q => ({ ...isGorunumu(isOku(q.get('is'))), gunluk: isGunlugu(q.get('is')) }),
  '/api/isler': q => isler(q.get('id')).map(isGorunumu),
  '/api/prompt': q => { const o = oyunBul(q.get('id')); const t = q.get('tur'); if (t === 'ret') return retIstegi(o); if (t === 'yardim-oyun' || t === 'yardim-arac') return duzeltIstegi(o, t.slice(7), q.get('sira') == null ? undefined : Number(q.get('sira'))); return { metin: q.get('tur') === 'duzelt' ? duzeltmePromptu(o, q.get('is') ? isOku(q.get('is')).hata : null) : hazirlikPromptu(o) }; },
  '/api/sorular': q => okuVarsa(paketYolu(oyunBul(q.get('id')), 'sorular.json'), []),
  '/api/yasal': q => { const o = oyunBul(q.get('id')); if (!sayfalar(o).some(s => s.id === q.get('sayfa'))) throw new Error('Böyle bir sayfa yok.'); return { html: readFileSync(paketYolu(o, 'yasal', q.get('sayfa') + '.html'), 'utf8') }; },
  '/api/ayrinti': q => { const o = oyunBul(q.get('id')), y = o.klasor && paketYolu(o, 'veri-guvenligi.csv'); return { androidAnahtar: dene(() => { const a = anahtarDosyasi(o); return { yol: a, var: existsSync(a), elle: Boolean(o.androidAnahtar) }; }, null), firebaseProjeler: firebaseProjeleri(), csv: y && existsSync(y) ? { var: true, ozet: dene(() => ozet(readFileSync(y, 'utf8')), []) } : { var: false }, gecmis: kayitlar(o.id).slice(0, 80) }; },
  '/api/yardim': q => konusma(oyunBul(q.get('id'))),
  '/api/takildiklarim': () => takildiklarim(),
  '/api/ret': q => retKaydi(oyunBul(q.get('id'))) ?? {},
  '/api/prova': q => provaKaydi(oyunBul(q.get('id'))) ?? {},
  '/api/guncelleme': () => guncellemeBak(),
  '/api/rapor': q => ({ metin: rapor(oyunBul(q.get('id')), q.get('not')?.slice(0, 1000)) }),
};
const GOSTER = { aab: o => sonAab(o), basarim: o => paketYolu(o, 'gorseller', existsSync(paketYolu(o, 'gorseller/basarim-google')) ? 'basarim-google' : 'basarim'), 'apple-vitrin': o => paketYolu(o, 'gorseller', 'apple-vitrin'), yayin: o => paketYolu(o), apns: () => { const y = ayarlar().anahtarlar?.apnsAnahtar; if (!y) throw new Error('Anahtar henüz seçilmedi. Ayarlar ekranında “iPhone bildirim anahtarı”nı seç.'); return ev(y); } };
const YAP = {
  '/api/ayarlar': g => ayarKaydet(g),
  '/api/baglanti': () => baglantiDene(oyunlar()[0]),
  '/api/ortam': () => ortamDenetle(),
  '/api/dosya-sec': g => dosyaSec(g.tur),
  '/api/yenile': async g => { await durumuYenile(g.id ? [oyunBul(g.id)] : oyunlar()); return { tamam: true }; },
  '/api/site': g => siteyiKarsilastir(oyunBul(g.id)),
  '/api/secim': g => secimKaydet(oyunBul(g.id), g.secim),
  '/api/secim-denetle': g => secimDenetle(g.secim ?? {}),
  '/api/yasal-uret': g => yasalHazirla(oyunBul(g.id)),
  '/api/birim': g => { birimDegistir(oyunBul(g.id), g); return { tamam: true }; },
  '/api/baglanti-ekle': g => baglantiEkle(oyunBul(g.id)),
  '/api/cevap': g => soruCevapla(oyunBul(g.id), g.soru, g.cevap),
  '/api/ham-ac': g => hamKlasoru(oyunBul(g.id)),
  '/api/goster': async g => { const o = oyunBul(g.id), y = Object.hasOwn(GOSTER, g.ne) && GOSTER[g.ne](o); if (!y || !existsSync(y)) throw new Error('Dosya henüz yok.'); if (process.platform === 'darwin') await komut('open', ['aab', 'apns'].includes(g.ne) ? ['-R', y] : [y], { sessiz: true }); return { yol: y }; },
  '/api/yapildi': g => { const ad = String(g.gorev); if (!/^[a-z0-9-]{3,60}$/.test(ad)) throw new Error('Görev tanınmıyor.'); yapildiYaz(ad.startsWith('hesap-') && ad !== 'hesap-deneme' ? '*' : oyunBul(g.id).id, ad, g.deger !== false); return { tamam: true }; },
  '/api/gorev-denetle': g => { const o = g.id ? oyunBul(g.id) : null; return gorevDenetle(o, g.gorev, { ortam: () => ortamDenetle(), magaza: () => durumuYenile([o]) }); },
  '/api/is-ac': g => isAc(g.id, g.tur, g.secenek),
  '/api/is-basla': g => isBaslat(g.is),
  '/api/is-iptal': g => isIptal(g.is),
  '/api/is-komut': g => isKomut(g.is, g),
  '/api/tarayici-sec': g => tarayiciSec(g),
  '/api/hesap-sec': g => hesapSec(g),
  '/api/admob': g => admobKaydet(oyunBul(g.id), g.birimler),
  '/api/admob-ayikla': g => admobAyikla(g.metin, secimOku(oyunBul(g.id)).reklamBirimleri),
  '/api/app-ads': g => appAds(oyunBul(g.id)),
  '/api/metin': g => metinYaz(oyunBul(g.id), g),
  '/api/urun-fiyat': g => urunFiyat(oyunBul(g.id), g),
  '/api/hizli': g => ({ cevap: hizliCevap(g.soru) }),
  '/api/yardim-sor': g => { sor(oyunBul(g.id), g); return { tamam: true }; },
  '/api/yardim-temizle': g => yardimTemizle(oyunBul(g.id)),
  '/api/ret': g => retYaz(oyunBul(g.id), g.metin),
  '/api/guncelle': () => guncelle(),
  '/api/tasi': g => tasi(g.klasor),
  '/api/mcp-bagla': () => mcpBagla(),
  '/api/gorsel-sil': g => gorselSil(oyunBul(g.id), g.yol),
  '/api/gorsel-sira': g => gorselSirala(oyunBul(g.id), g),
  '/api/vitrin-onay': g => vitrinOnayla(oyunBul(g.id), g.deger !== false),
  '/api/surum': g => yeniSurum(oyunBul(g.id), g.surum),
  '/api/yorumlar': g => yorumlar(new Baglam(), { bilgi: bilgi(oyunBul(g.id)) }),
  '/api/surum-dosyasi': g => surumDosyasi({ bilgi: bilgi(oyunBul(g.id)), magaza: magaza()[g.id] }),
  '/api/oyun-ayar': g => oyunAyarla(g.id, g),
  '/api/oyun-cikar': g => oyunCikar(g.id),
  '/api/oyun-ekle': g => oyunEkle(g.klasor, g.ad),
  // Paneli-Ac.command 42 koduyla çıkışı "yeniden başlat" olarak okur.
  '/api/kapat': g => { setTimeout(() => process.exit(g.yeniden ? 42 : 0), 300); return { tamam: true }; },
};

export function panel(port) {
  const izinli = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
  const sunucu = createServer(async (istek, cevap) => {
    const ver = (kod, veri, tur = 'application/json; charset=utf-8', ek = {}) => { cevap.writeHead(kod, { 'Content-Type': tur, ...GIZLILIK, ...ek }); cevap.end(typeof veri === 'string' || Buffer.isBuffer(veri) ? veri : JSON.stringify(veri)); };
    try {
      // Başka bir site tarayıcı üzerinden panele istek atamasın.
      if (!izinli.has(istek.headers.host)) return ver(403, { hata: 'Yalnızca bu bilgisayardan açılır.' });
      const url = new URL(istek.url, `http://${istek.headers.host}`), q = url.searchParams;
      if (istek.method === 'GET') {
        const d = Object.hasOwn(DURAGAN, url.pathname) && DURAGAN[url.pathname]; if (d) return ver(200, readFileSync(join(KOK, 'panel', d[0])), d[1] + '; charset=utf-8');
        if (url.pathname === '/api/gorsel') { const y = gorselYolu(oyunBul(q.get('id')), q.get('yol')); return ver(200, readFileSync(y), extname(y).toLowerCase() === '.png' ? 'image/png' : 'image/jpeg', { 'Cache-Control': 'private, max-age=3600' }); }
        if (url.pathname === '/api/yardim-gorsel') { const y = yardimGorselYolu(q.get('ad')); return ver(200, readFileSync(y), y.endsWith('.png') ? 'image/png' : 'image/jpeg', { 'Cache-Control': 'private, max-age=3600' }); }
        if (url.pathname === '/api/csv') { const o = oyunBul(q.get('id')); return ver(200, readFileSync(paketYolu(o, 'veri-guvenligi.csv')), 'text/csv; charset=utf-8', { 'Content-Disposition': `attachment; filename="${o.id}-veri-guvenligi.csv"` }); }
        const is = Object.hasOwn(OKU, url.pathname) && OKU[url.pathname];
        return is ? ver(200, await is(q)) : ver(404, { hata: 'Bulunamadı' });
      }
      const yardimG = url.pathname === '/api/yardim-gorsel', gorsel = yardimG || url.pathname === '/api/gorsel-yukle', is = istek.method === 'POST' && Object.hasOwn(YAP, url.pathname) && YAP[url.pathname];
      if (istek.method !== 'POST' || (!is && !gorsel)) return ver(404, { hata: 'Bulunamadı' });
      if (istek.headers['x-panel'] !== '1' || (istek.headers.origin && !izinli.has(new URL(istek.headers.origin).host))) return ver(403, { hata: 'İstek panelden gelmedi.' });
      const sinir = gorsel ? 26e6 : 200000, parca = []; let boy = 0; for await (const p of istek) { boy += p.length; if (boy > sinir) return ver(413, { hata: gorsel ? 'Görsel 25 MB’den büyük.' : 'Çok uzun' }); parca.push(p); }
      const govde = Buffer.concat(parca);
      if (yardimG) return ver(200, yardimGorseli(govde));
      if (gorsel) return ver(200, await gorselKoy(oyunBul(q.get('id')), { hedef: q.get('hedef'), ad: q.get('ad'), dil: q.get('dil') || null, veri: govde }));
      return ver(200, await is(JSON.parse(govde.toString('utf8') || '{}')) ?? { tamam: true });
    } catch (h) { return ver(400, { hata: maskele(h.message) }); }
  });
  return new Promise((tamam, hata) => sunucu.once('error', hata).listen(port, '127.0.0.1', () => tamam(sunucu)));
}

if (process.argv[1]?.endsWith('panel.mjs')) {
  const port = Number(process.env.PORT) || ayarlar().panelPortu || 4747;
  // Mağazadan cevap bekleyen oyun varsa yarım saatte bir bakılır; değişince Mac bildirimi gider. Google sık okutmuyor.
  setInterval(() => { const l = dene(cevapBekleyenler, []); if (l.length) durumuYenile(l).catch(() => {}); }, 30 * 60000).unref();
  panel(port).then(() => console.log(`Yayın paneli açık: http://localhost:${port}\nKapatmak için bu pencereyi kapat.`),
    h => { console.error(h.code === 'EADDRINUSE' ? `Panel zaten açık olabilir: http://localhost:${port}` : h.message); process.exit(1); });
}
