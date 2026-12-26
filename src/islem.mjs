// Panel ve MCP aynı işlemleri buradan çağırır.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { basename, join } from 'node:path';
import { VERI, ayarlar, ev, kaydet, oku, okuVarsa, oyunlar, oyunlariYaz, paketYolu, yaz } from './ortak.mjs';
import { magazaDurumu } from './magaza.mjs';
import { tara } from './proje.mjs';
import { sayfaListesi, sitede } from './yasal.mjs';
import { kimlikleriYaz } from './kimlik.mjs';
import { macBildir, magazaHaberi } from './bildirim.mjs';

export function oyunEkle(klasor, ad) {
  const p = tara(klasor), yol = ev(klasor), liste = oyunlar();
  const var_ = liste.find(o => (o.klasor && ev(o.klasor) === yol) || (p.kimlik && o.kimlik === p.kimlik));
  if (var_) throw new Error(`Bu oyun listede zaten var: ${var_.ad}`);
  if (!p.kimlik) throw new Error('Projede uygulama kimliği bulunamadı. Önce Unity ya da Gradle ayarında kimliği yaz.');
  const oyun = { id: p.kimlik.split('.').at(-1).toLowerCase(), ad: ad?.trim() || p.ad || basename(yol), klasor: yol, kimlik: p.kimlik, ...(p.kimlikIos && p.kimlikIos !== p.kimlik ? { kimlikIos: p.kimlikIos } : {}) };
  if (liste.some(o => o.id === oyun.id)) oyun.id = p.kimlik.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  oyunlariYaz([...liste, oyun]); kaydet(oyun, 'Oyun eklendi', `${p.motor}, ${p.kimlik}`);
  return oyun;
}

export async function durumuYenile(liste = oyunlar(), getir = fetch) {
  const yol = join(VERI, 'magaza.json'), eski = okuVarsa(yol, {}), yeni = await magazaDurumu(liste, getir);
  for (const o of liste) for (const m of ['apple', 'play']) {
    const a = eski[o.id]?.[m], b = yeni[o.id]?.[m];
    if (a && b && !b.hata && !a.hata && (a.kod !== b.kod || a.surum !== b.surum)) { kaydet(o, `${m === 'apple' ? 'App Store' : 'Google Play'} durumu değişti`, `${a.surum ?? ''} ${a.metin} > ${b.surum ?? ''} ${b.metin}`); const h = magazaHaberi(m, b); if (h) macBildir(o, h, 'Panelde ne yapacağın yazıyor.'); }
  }
  // İnternet ya da mağaza o an cevap vermezse son bilinen durum korunur; akış geriye dönmüş gibi görünmez.
  for (const o of liste) for (const m of ['apple', 'play']) if (yeni[o.id]?.[m]?.hata && eski[o.id]?.[m] && !eski[o.id][m].hata) yeni[o.id][m] = { ...eski[o.id][m], okunamadi: yeni[o.id][m].hata };
  const son = { ...eski, ...yeni }; yaz(yol, son); return son;
}

const BEKLEYEN = new Set(['WAITING_FOR_REVIEW', 'IN_REVIEW', 'PENDING_APPLE_RELEASE', 'PROCESSING_FOR_DISTRIBUTION']);
/** Cevap bekleyen oyunlar: panel açıkken bunların durumu ara ara okunur ki sahibi bakmak zorunda kalmasın. */
export const cevapBekleyenler = () => { const m = okuVarsa(join(VERI, 'magaza.json'), {}); return oyunlar().filter(o => BEKLEYEN.has(m[o.id]?.apple?.kod) || m[o.id]?.play?.kanallar?.some(k => k.kanal === 'production' && k.kod === 'IN_REVIEW')); };

export async function siteyiKarsilastir(oyun, getir = fetch) {
  const bilgi = oku(paketYolu(oyun, 'oyun.json')), sayfalar = {};
  for (const s of sayfaListesi(bilgi)) {
    const yol = paketYolu(oyun, 'yasal', s.id + '.html');
    sayfalar[s.id] = existsSync(yol) ? await sitede(bilgi, s.id, readFileSync(yol, 'utf8'), getir) : { durum: 'uretilmedi' };
  }
  const dosya = join(VERI, 'site.json'), hepsi = okuVarsa(dosya, {});
  hepsi[oyun.id] = { zaman: new Date().toISOString(), sayfalar }; yaz(dosya, hepsi);
  return hepsi[oyun.id];
}

export function soruCevapla(oyun, id, cevap) {
  const yol = paketYolu(oyun, 'sorular.json'), liste = oku(yol), soru = liste.find(s => s.id === id);
  if (!soru) throw new Error('Soru bulunamadı.');
  soru.cevap = String(cevap).slice(0, 2000); yaz(yol, liste); kaydet(oyun, 'Soru cevaplandı', soru.soru);
  return liste;
}

// AdMob birimleri panelden açılır; Google bunu API ile çoğu hesaba yaptırmıyor. Kimlikler gizli değildir, projeye yazılır.
// Birim sayısı ve türü serbesttir: "uygulama" dışındaki her anahtar bir reklam birimidir.
export function admobKaydet(oyun, g) {
  const sonuc = {}, gorulen = new Set(); let yayinci;
  for (const p of ['ios', 'android']) for (const [k, ham] of Object.entries(g?.[p] ?? {})) {
    const v = String(ham ?? '').trim(); if (!v) continue; const ayrac = k === 'uygulama' ? '~' : '/', m = v.match(/^ca-app-pub-(\d{16})([~/])\d{8,12}$/), ad = `${p === 'ios' ? 'iOS' : 'Android'} ${k}`;
    if (!/^[a-z][a-zA-Z0-9_]{0,30}$/.test(k)) throw new Error(`Reklam birimi adı geçersiz: ${k}`);
    if (!m || m[2] !== ayrac) throw new Error(`${ad} kimliği hatalı. Beklenen biçim: ca-app-pub-1234567890123456${ayrac}1234567890`);
    if (m[1] === '3940256099942544') throw new Error(`${ad}: bu Google’ın test kimliği.`); if (gorulen.has(v)) throw new Error(`${ad}: aynı kimlik iki yere yazılmış.`);
    if (yayinci && yayinci !== m[1]) throw new Error(`${ad}: kimlik başka bir AdMob hesabına ait.`); yayinci = m[1]; gorulen.add(v); (sonuc[p] ??= {})[k] = v;
  }
  yaz(paketYolu(oyun, 'admob.json'), sonuc); kimlikleriYaz(oyun); kaydet(oyun, 'AdMob kimlikleri kaydedildi'); return sonuc;
}
/** AdMob sayfasından kopyalanan yazının içinden kimlikleri bulur. Birimler kılavuzdaki adla (ios_banner) açıldıysa yerine kendisi oturur. */
export function admobAyikla(metin, birimler) {
  const sonuc = { ios: {}, android: {} }, bos = []; let ad = null;
  const anahtar = new RegExp(`(ios|android)[_ -](${['uygulama', ...birimler.map(b => b.id)].sort((x, y) => y.length - x.length).join('|')})\\b|(ca-app-pub-\\d{16}[~/]\\d{8,12})`, 'gi');
  for (const m of String(metin).matchAll(anahtar)) {
    if (m[1]) { ad = [m[1].toLowerCase(), ['uygulama', ...birimler.map(b => b.id)].find(k => k.toLowerCase() === m[2].toLowerCase())]; continue; }
    if (m[3].includes('/3940256099942544') || /pub-3940256099942544/.test(m[3])) continue;
    if (ad && (ad[1] === 'uygulama') === m[3].includes('~')) { sonuc[ad[0]][ad[1]] ??= m[3]; ad = null; } else if (!bos.includes(m[3])) bos.push(m[3]);
  }
  const yerlesen = new Set([...Object.values(sonuc.ios), ...Object.values(sonuc.android)]); return { ...sonuc, yersiz: bos.filter(x => !yerlesen.has(x)) };
}
/** app-ads.txt alan adının kökünde ve bu AdMob hesabını gösteriyor olmalı. */
export async function appAds(oyun, getir = fetch) {
  const pub = JSON.stringify(okuVarsa(paketYolu(oyun, 'admob.json'), {})).match(/pub-\d{16}/)?.[0], adres = new URL('/app-ads.txt', ayarlar().site).href;
  const satir = `google.com, ${pub ?? 'pub-…'}, DIRECT, f08c47fec0942fa0`; if (!pub) return { adres, durum: 'bekliyor', not: 'Önce AdMob kimliklerini kaydet.' };
  try { const c = await getir(adres, { signal: AbortSignal.timeout(15000) }), m = c.ok ? await c.text() : ''; return m.split('\n').some(s => new RegExp(`^\\s*google\\.com\\s*,\\s*${pub}\\s*,\\s*DIRECT`, 'i').test(s)) ? { adres, durum: 'bitti', not: 'Doğru' } : { adres, durum: 'sen', not: 'Bu satırı ekle', satir }; } catch { return { adres, durum: 'hata', not: 'Dosya okunamadı', satir }; }
}
export function oyunAyarla(id, g) {
  const liste = oyunlar(), o = liste.find(x => x.id === id); if (!o) throw new Error('Oyun bulunamadı.');
  const yol = String(g.androidAnahtar ?? '').trim(); if (yol && !existsSync(ev(yol))) throw new Error('Bu yolda dosya yok.');
  if (yol) o.androidAnahtar = yol; else delete o.androidAnahtar; oyunlariYaz(liste); return o;
}
export function oyunCikar(id) { const liste = oyunlar(), o = liste.find(x => x.id === id); if (!o) throw new Error('Oyun bulunamadı.'); oyunlariYaz(liste.filter(x => x !== o)); kaydet(o, 'Oyun listeden çıkarıldı', 'Proje dosyalarına dokunulmadı'); return { tamam: true }; }

/** Oyundan alınan ekran görüntülerinin konacağı klasörü Finder'da açar. */
export function hamKlasoru(oyun) { const y = paketYolu(oyun, 'gorseller', 'ham'); mkdirSync(y, { recursive: true }); if (process.platform === 'darwin') execFile('open', [y]); return { yol: y }; }
