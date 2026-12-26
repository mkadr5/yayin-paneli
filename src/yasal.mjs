// Dört yasal sayfanın HTML'i. Biçim ve sabit cümleler sablonlar/yasal içinde; oyuna göre değişen her şey yayin/oyun.json ve yayin/yasal.json'dan gelir.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { KOK, ayarlar } from './ortak.mjs';

export const SAYFALAR = [
  { id: 'support', ad: 'Destek', dil: 'en' }, { id: 'privacy', ad: 'Gizlilik', dil: 'en' },
  { id: 'terms', ad: 'Kullanım koşulları', dil: 'en' }, { id: 'data-protection', ad: 'KVKK aydınlatma', dil: 'tr' },
];
const DILLER = { en: 'English', tr: 'Turkish', de: 'German', fr: 'French', es: 'Spanish', it: 'Italian', pt: 'Portuguese', ru: 'Russian', ar: 'Arabic', ja: 'Japanese', ko: 'Korean', 'zh-Hans': 'Simplified Chinese', 'zh-Hant': 'Traditional Chinese', nl: 'Dutch', pl: 'Polish', id: 'Indonesian', hi: 'Hindi', uk: 'Ukrainian', vi: 'Vietnamese', th: 'Thai', sv: 'Swedish' };
const AY_TR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const AY_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const dizi = (liste, bag, virgul = '') => liste.length < 2 ? liste.join('') : liste.slice(0, -1).join(', ') + virgul + ` ${bag} ` + liste.at(-1);
const buyuk = m => m.charAt(0).toUpperCase() + m.slice(1);
const kacis = m => String(m).replace(/&(?!\w+;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const maddeler = (liste = [], dil) => liste.map(x => `<li><strong>${kacis(x.baslik[dil])}</strong> ${kacis(x.metin[dil])}</li>`);

const SILME = { id: 'delete-account', ad: 'Hesap silme', dil: 'en' };
/** Hesaplı uygulamada Google, siteden hesap silme sayfası da istiyor. */
export const sayfaListesi = bilgi => bilgi?.ozellikler?.hesap ? [...SAYFALAR, SILME] : SAYFALAR;
/** Reklam, istatistik ve çökme raporu olan hesapsız oyunun ayrıntılı metni var; kalan her birleşim genel şablondan üretilir. */
export const genelMi = oyun => { const o = oyun.ozellikler ?? {}; return oyun.tur !== 'oyun' || Boolean(o.hesap) || !o.analiz || !o.cokme || !o.reklam; };

export function degerler(oyun, yasal) {
  const o = oyun.ozellikler, a = ayarlar(), [yil, ay, gun] = yasal.guncelleme.split('-').map(Number);
  // Mağaza sayfası daha çok dilde olabilir; yasal sayfa yalnızca oyunun içindeki dilleri sayar.
  const oyunDilleri = oyun.oyunDilleri ?? oyun.diller;
  const bayrak = { ...o, unity: oyun.motor === 'unity', cokDil: oyunDilleri.length > 1, izin: o.analiz || o.cokme || o.reklam, firebase: o.analiz || o.cokme || o.push || o.uzakAyar || o.hesap || o.bulutKayit, bildirim: o.push || o.hatirlatma, ikiBildirim: o.push && o.hatirlatma,
    kurulumKimligi: o.push || o.uzakAyar, tekPencere: oyun.izinPenceresi === 'tek' };
  const tr = '\n';
  const sil = x => x.filter(Boolean), genel = genelMi(oyun), an = yasal.analiz ?? {};
  // Alanlar yalnızca kullanıldıkça hesaplanır; seçilmeyen özelliğin metni istenmez.
  const h = {
    'dilListesi.en': () => dizi(oyunDilleri.map(d => { if (!DILLER[d]) throw new Error(`"${d}" dil kodu tanınmıyor.`); return DILLER[d]; }), 'and'),
    'tarih.en': () => `${AY_EN[ay - 1]} ${gun}, ${yil}`, 'tarih.tr': () => `${gun} ${AY_TR[ay - 1]} ${yil}`,
    'cihazdaListe.en': () => dizi([yasal.cihazda.en, 'settings (including the language)', (!genel || o.analiz || o.cokme || o.reklam) && 'privacy choices', o.hatirlatma && 'planned reminders', o.satinAlma && 'one-time products you own', o.siralama && 'whether you connected to Game Center or Google Play Games'].filter(Boolean), 'and'),
    'analizOyun.en': () => maddeler((an.oyun ?? []), 'en').join(''), 'analizSon.en': () => maddeler([an.gruplar, an.cokme].filter(Boolean), 'en').join(''),
    'analizOyun.tr': () => maddeler((an.oyun ?? []), 'tr').map(x => x + tr).join(''), 'analizGrup.tr': () => maddeler([an.gruplar].filter(Boolean), 'tr').map(x => x + tr).join(''),
    'cokme.tr': () => kacis(an.cokmeAninda.tr), 'cihazdaMadde.tr': () => yasal.cihazda.tr.map(x => `<li>${kacis(x)}</li>${tr}`).join(''),
    'geriYuklenenKosul.en': () => kacis(yasal.geriYuklenenKisa?.en ?? yasal.geriYuklenen?.en ?? ''), 'geriYuklenmeyenKosul.en': () => kacis(buyuk(yasal.geriYuklenmeyenKisa?.en ?? yasal.geriYuklenmeyen?.en ?? '')),
    'firebaseListe.en': () => dizi(sil([o.hesap && 'sign-in', o.bulutKayit && 'cloud save', o.analiz && 'analytics', o.cokme && 'crash reports', o.uzakAyar && 'remote game settings', o.push && 'notifications']), 'and'),
    'kurulumKimligi.en': () => buyuk(dizi([o.push && 'notification', o.uzakAyar && 'remote settings'].filter(Boolean), 'and')) + ' identifiers',
    'kurulumKimligi.tr': () => buyuk(dizi([o.push && 'bildirim', o.uzakAyar && 'uzaktan ayar'].filter(Boolean), 've')) + ' kimlikleri',
    'bildirimAmac.tr': () => o.push && o.hatirlatma ? 'Hatırlatma ve duyuru bildirimleri, duyuruların oyuncu gruplarına göre gönderilmesi' : o.push ? 'Duyuru bildirimleri ve bunların oyuncu gruplarına göre gönderilmesi' : 'Hatırlatma bildirimleri',
    'firebaseListe.tr': () => dizi(sil([o.hesap && 'oturum açma', o.bulutKayit && 'bulut kaydı', o.analiz && 'kullanım analizi', o.cokme && 'çökme raporları', o.uzakAyar && 'uzaktan ayarlar', o.push && 'duyuru bildirimleri']), 've'),
    'izinliler.en': () => buyuk(dizi(sil([o.analiz && 'analytics', o.cokme && 'crash reports', o.reklam && 'personalized ads']), 'and')), 'izinliler.tr': () => buyuk(dizi(sil([o.analiz && 'kullanım analizi', o.cokme && 'çökme raporları', o.reklam && 'kişiselleştirilmiş reklamlar']), 've')),
    'girisler.en': () => dizi(sil([o.girisApple && 'Apple', o.girisGoogle && 'Google', o.girisEposta && 'email and password']), 'or') || 'an account',
    'hesapVerisi.en': () => dizi(['your email address', 'a user ID', ...sil([(o.girisGoogle || o.girisApple) && 'your name if you share it', o.girisEposta && 'an encrypted form of your password'])], 'and'),
    'hesapVerisi.tr': () => dizi(['e-posta adresinizi', 'kullanıcı kimliğinizi', ...sil([(o.girisGoogle || o.girisApple) && 'paylaşırsanız adınızı', o.girisEposta && 'parolanızın şifrelenmiş hâlini'])], 've'),
    'cihazdaKisa.en': () => o.bulutKayit ? 'Your progress is saved on your device and, if you are signed in, in the cloud.' : 'Your progress is saved on your device.',
    site: a.site, siteAdi: String(a.site ?? '').replace(/^https?:\/\//, ''), yil, adUrl: encodeURIComponent(oyun.ad),
    ad: oyun.ad, magazaAdi: oyun.magazaAdi, kimlik: genel && oyun.kimlikIos && oyun.kimlikIos !== oyun.kimlik ? `${oyun.kimlik} (Android), ${oyun.kimlikIos} (iOS)` : oyun.kimlik, slug: oyun.slug, harf: oyun.ad.charAt(0).toUpperCase(), renk1: oyun.renkler[0], renk2: oyun.renkler[1], yayinci: a.yayinci, eposta: a.eposta,
  };
  const bul = ad => {
    if (ad in h) return typeof h[ad] === 'function' ? h[ad]() : h[ad];
    const deger = ad.split('.').reduce((x, k) => x?.[k], yasal);
    if (typeof deger !== 'string' || !deger.trim()) throw new Error(`yayin/yasal.json içinde "${ad}" eksik.`);
    return kacis(deger);
  };
  return { bayrak, bul };
}

export function doldur(sablon, { bayrak, bul }) {
  let onceki;
  // En içteki koşuldan dışarı doğru; iç içe koşullar bu yüzden sorun çıkarmaz.
  do { onceki = sablon; sablon = sablon.replace(/\[\[([?!])(\w+)\]\]((?:(?!\[\[[?!]\w+\]\])[\s\S])*?)\[\[\/\2\]\]/g, (_, tur, ad, ic) => (tur === '?') === Boolean(bayrak[ad]) ? ic : ''); } while (sablon !== onceki);
  let alt = 0, ust = 0;
  const metin = sablon.replace(/\[\[no:\w+\]\]/g, () => ++alt).replace(/\[\[h2\]\]/g, () => ++ust).replace(/\{\{([\w.]+)\}\}/g, (_, ad) => bul(ad));
  const kalan = metin.match(/\[\[.{0,30}|\{\{.{0,30}/);
  if (kalan) throw new Error('Şablonda dolmayan yer kaldı: ' + kalan[0]);
  return metin;
}

const BASARIMSIZ = [[/ or Achievements for the first time/g, ' for the first time'], [/(eaderboards) and [Aa]chievements/g, '$1'], [/(cores) (?:and|or) achievements/g, '$1'], [/Sıralama listeleri ve başarımların sunulması/g, 'Sıralama listelerinin sunulması'], [/(ıralama [Ll]isteleri) ve [Bb]aşarımlar/g, '$1'], [/“Sıralama listeleri” veya “Başarımlar” düğmesine/g, '“Sıralama listeleri” düğmesine'], [/puanlarınızı ve başarımlarınızı/g, 'puanlarınızı'], [/Puanlar ve başarımlar/g, 'Puanlar']];
export function sayfalariUret(oyun, yasal) {
  const d = degerler(oyun, yasal), klasor = genelMi(oyun) ? 'yasal-genel' : 'yasal';
  return Object.fromEntries(sayfaListesi(oyun).map(s => [s.id, doldur(yasal.basarimYok ? BASARIMSIZ.reduce((m, [a, b]) => m.replace(a, b), readFileSync(join(KOK, 'sablonlar', klasor, s.id + '.html'), 'utf8')) : readFileSync(join(KOK, 'sablonlar', klasor, s.id + '.html'), 'utf8'), d)]));
}

const ENTITE = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#039': "'", nbsp: ' ' };
export const duzMetin = html => html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&(#?\w+);/g, (t, e) => ENTITE[e] ?? t).replace(/\s+/g, ' ').trim();

/** Cloudflare e-posta adresini kaynakta şifreler, tarayıcıda geri açar. Karşılaştırmada gerçek adres kullanılır. */
const epostaAc = html => html.replace(/<(\w+)[^>]*data-cfemail="([0-9a-f]{4,})"[^>]*>[\s\S]*?<\/\1>/gi, (_, e, h) => { const [k, ...x] = Buffer.from(h, 'hex'); return Buffer.from(x.map(c => c ^ k)).toString('utf8'); });

/** Sitedeki sayfada üretilen metnin tamamı var mı? Sitenin menüsü ve altlığı karşılaştırmaya girmez. */
export async function sitede(oyun, sayfa, html, getir = fetch) {
  const adres = `${ayarlar().site}/${oyun.slug}/${sayfa}`;
  try {
    const cevap = await getir(adres, { signal: AbortSignal.timeout(15000) });
    if (!cevap.ok) return { adres, durum: cevap.status === 404 ? 'yok' : 'okunamadi', ayrinti: `HTTP ${cevap.status}` };
    const canli = duzMetin(epostaAc(await cevap.text())).replace(/ /g, '');
    const parcalar = html.split(/<\/(?:p|li|h[1-4]|div)>/).map(duzMetin).filter(p => p.length > 3);
    const eksik = parcalar.filter(p => !canli.includes(p.replace(/ /g, '')));
    return { adres, durum: eksik.length ? 'farkli' : 'ayni', eksik: eksik.slice(0, 8), farkSayisi: eksik.length };
  } catch (hata) { return { adres, durum: 'okunamadi', ayrinti: hata.message }; }
}
