// "Hepsini hazırla": başta tek onay, sonra incelemeye gönderilecek hâle gelene kadar kendi yürür. Onay bu sürecin belleğinde durur;
// süreç bitince düşer, dosyaya yazılmaz, başka oyunda geçmez. Göndermek, yayınlamak ve silmek bu onayın dışındadır.
// Bir adım takılınca durmaz: ona bağlı olmayanları bitirir, takılanı panelde sahibine gösterir ve çözülünce kaldığı yerden sürer.
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { VERI, okuVarsa, paketYolu } from './ortak.mjs';
import { Baglam, bekle } from './baglanti.mjs';
import { androidYukle, iosYukle, sonAab, sonArsiv } from './derle.mjs';
import { appAds, durumuYenile } from './islem.mjs';
import { gorevler } from './kilavuz.mjs';
import { tarayiciDene, tarayiciIsi, tarayiciSiteleri, tarayiciSozu } from './tarayici.mjs';
import { baglam } from './kilavuz.mjs';
import { iz } from './vitrin.mjs';
import { yapilanlar, yapildiYaz } from './yapildi.mjs';
import { macBildir } from './bildirim.mjs';

const mt = y => y && existsSync(y) ? statSync(y).mtimeMs : 0, BITTI = new Set(['bitti', 'atlandi']);
const GECICI = /HTTP 50\d|currently unavailable|backend error|internal error|ETIMEDOUT|ECONNRESET|ENOTFOUND|fetch failed|bağlantısı koptu|quota exceeded|RATE_LIMIT|HTTP 429/i;
const kimlikZamani = o => Math.max(...['admob.json', 'oyun-servisleri-kimlikleri.json', 'secimler.json'].map(f => mt(paketYolu(o, f))));
const magaza = o => okuVarsa(join(VERI, 'magaza.json'), {})[o.id] ?? {};

/** Bu oyunda yapılacak adımlar, sırasıyla. tur: arac (API ve derleme), claude (Chrome), sen (yalnızca sahibinin yapabileceği). */
export function pilotAdimlari({ oyun, bilgi, yapayzeka = true }) {
  const oz = bilgi.ozellikler ?? {}, ios = bilgi.platform?.ios !== false, android = bilgi.platform?.android !== false, c = baglam(oyun), g = new Map(gorevler(oyun, c).map(x => [x.id, x])), dil = bilgi.diller?.length ?? 1, urun = okuVarsa(paketYolu(oyun, 'urunler.json'), []).length, l = [];
  const arac = (id, ad, soz, is, gerek = [], ek = {}) => l.push({ id, ad, tur: 'arac', soz, is, gerek, ...ek });
  const elle = (id, gerek = [], ek = {}) => { const x = g.get(id); if (!x || x.tamam) return; const claude = yapayzeka && x.tarayici; l.push({ id, ad: x.ad, tur: claude ? 'claude' : 'sen', soz: claude ? tarayiciSozu(c, id) : `${x.ad} (${x.sure})`, neden: x.neden, kilavuz: id, gerek: claude ? [...gerek, 'chrome'] : gerek, ...ek }); };
  arac('servisler', 'Servisleri kur', 'Firebase projesi, Apple kimliği ve yetkileri, imza profili; yoksa Android imza anahtarı', 'servisler', [], { yazar: true });
  if (oz.siralama || oz.girisGoogle || oz.hesap || oz.bulutKayit || oz.analiz) arac('bulut', 'Google Cloud ve Analytics', 'Google Cloud servisleri, imza parmak izleri, hesap yetkisi ve Firebase’de Google Analytics', 'bulut', ['servisler'], { yazar: true });
  if (ios) { elle('apple-kayit', ['servisler'], { tur: 'sen' }); elle('firebase-apns', ['servisler'], { serbest: true }); }
  elle('admob-uygulama'); elle('admob-izin', ['admob-uygulama']);
  if (g.get('admob-appads') && !g.get('admob-appads').tamam) arac('appads', 'app-ads.txt satırına bak', 'Sitendeki app-ads.txt dosyasında AdMob satırın var mı bakılacak', null, ['admob-uygulama'], { elleKilavuz: 'admob-appads' });
  if (android) { elle('play-kayit'); elle('cloud-oauth', ['bulut']); }
  elle('firebase-giris', ['servisler']); elle('firebase-firestore', ['servisler']);
  if (ios) {
    arac('magaza-apple', 'App Store sayfasını doldur', `App Store sayfası ${dil} dilde, Stüdyo’da gördüğün metin ve görsellerle; kategori, yaş formu, inceleme bilgisi, başlık ve arama görselleri`, 'magaza', ['apple-kayit'], { secenek: { magaza: 'apple' }, yazar: true, icerik: true });
    if (oz.satinAlma) arac('urunler-apple', 'App Store ürünlerini aç', `App Store’da ${urun} ürün ve fiyatı`, 'urunler', ['magaza-apple'], { secenek: { magaza: 'apple' }, yazar: true });
    if (oz.siralama) arac('oyun-apple', 'Game Center’ı kur', 'Game Center sıralama tabloları ve başarımları', 'oyunservisleri', ['magaza-apple'], { secenek: { magaza: 'apple' }, yazar: true });
  }
  if (android) {
    arac('ilkpaket', 'İlk Android paketi', 'Android paketi derlenecek', null, ['servisler']);
    arac('ilkyukleme', 'Android paketini dahili teste yükle', 'Android paketi Google Play dahili testine yüklenecek (herkese açılmaz)', null, ['ilkpaket', 'play-kayit'], { yazar: true, elleKilavuz: 'play-ilk-yukleme' });
    l.push({ id: 'play-ic-yayin', ad: 'Dahili test taslağını yayınla', tur: yapayzeka ? 'claude' : 'sen', soz: tarayiciSozu(c, 'play-ic-yayin'), kilavuz: 'play-ic-yayin', gerek: yapayzeka ? ['ilkyukleme', 'chrome'] : ['ilkyukleme'], neden: 'Yeni uygulamada ilk sürüm taslakta kalıyor; bir kez yayınlanması gerekiyor.' });
    if (oz.siralama || oz.girisGoogle) arac('bulut2', 'Google Play imzasını tanıt', 'Google Play imzasının parmak izi Google Cloud’a', 'bulut', ['play-ic-yayin', 'bulut'], { yazar: true });
    elle('cloud-istemci', ['bulut2', 'cloud-oauth']); elle('play-oyun-proje', ['cloud-istemci', 'bulut2', 'cloud-oauth']);
    if (oz.siralama) arac('oyun-play', 'Play Games’i kur', 'Play Games sıralama tabloları ve başarımları', 'oyunservisleri', ['play-oyun-proje'], { secenek: { magaza: 'play' }, yazar: true });
    arac('magaza-play', 'Google Play sayfasını doldur', `Google Play sayfası ${dil} dilde, Stüdyo’da gördüğün metin ve görsellerle; veri güvenliği formu`, 'magaza', ['ilkyukleme'], { secenek: { magaza: 'play' }, yazar: true, icerik: true });
    if (oz.satinAlma) arac('urunler-play', 'Google Play ürünlerini aç', `Google Play’de ${urun} ürün ve fiyatı`, 'urunler', ['play-ic-yayin'], { secenek: { magaza: 'play' }, yazar: true });
    for (const x of ['play-magaza-ayar', 'play-icerik', 'play-ulkeler', 'play-test-kullanici']) elle(x, ['ilkyukleme']);
  }
  const kimlikler = ['admob-uygulama', 'firebase-giris', 'oyun-apple', 'oyun-play'];
  if (android) arac('android', 'Asıl Android paketi', 'Bütün kimlikler yerleşince asıl Android paketi derlenip dahili teste yüklenecek', null, ['ilkyukleme', 'play-ic-yayin', ...kimlikler]);
  // Google bunu ilk yayından önce açtırmayabiliyor: en sonda denenir, olmazsa işi bekletmez.
  if (android) elle('play-yonetilen', ['play-icerik', 'android'], { serbest: true, sonra: true });
  if (ios) arac('ios', 'iPhone paketi', 'iPhone paketi derlenip App Store Connect’e yüklenecek (herkese açılmaz)', null, ['apple-kayit', ...kimlikler]);
  elle('play-oyun-simge', ['oyun-play']);
  arac('prova', 'Prova: mağazalar kabul eder mi?', 'İki mağazaya “bu hâliyle gönderilebilir mi?” diye bakılacak (hiçbir şey gönderilmez)', null, [android && 'android', ios && 'ios', 'magaza-apple', 'magaza-play', 'urunler-apple', 'urunler-play'].filter(Boolean));
  const ch = l.filter(x => x.tur === 'claude'); if (ch.length) l.splice(1, 0, { id: 'chrome', ad: 'Chrome’daki oturumlarına bak', tur: 'claude', soz: 'Önce Chrome’da gereken hesapların açık olduğuna bakılacak', gerek: [], siteler: tarayiciSiteleri(ch.map(x => x.id)) });
  return l;
}
const YOK = ['İncelemeye gönderme. O düğmeye sen basarsın, ayrı onay ister', 'Oyunu yayına alma', 'Uygulama, proje ya da hesap silme', 'Kullanıcı davet etme, parola ya da anahtar yazma'];
function planla(b, l) {
  b.gruplar = []; const grup = (ad, s) => { if (!s.length) return; const bas = b.plan.length; s.forEach(x => b.planla(x)); b.gruplar.push({ tur: ad, ad, bas, son: b.plan.length }); };
  grup('Araç yapar', l.filter(x => x.tur === 'arac').map(x => x.soz)); grup('Claude senin Chrome’unda yapar', l.filter(x => x.tur === 'claude').map(x => x.soz)); grup('Senden istenecek', l.filter(x => x.tur === 'sen').map(x => x.soz)); grup('Bu onayla yapılmayacak', YOK);
}

/** Yazmadan önce planı çıkarıp günlüğe döker; değişecek bir şey yoksa dokunmaz. */
async function aracIsi(b, is, s) {
  const taze = new Baglam({ kuru: true, getir: b.getir, ara: b.ara }); let hata = null; try { await is.is(taze, s); } catch (h) { hata = h; }
  if (!taze.plan.length) { if (hata) throw hata; return 'Zaten hazırdı'; } taze.plan.forEach(x => b.de('  ' + x)); if (hata && !hata.atlanan) throw hata;
  await is.is(b, { ...s, atlanan: hata?.atlanan }); if (hata) throw hata; return null;
}

export async function pilot(b, c) {
  const { oyun, ISLER } = c, liste = pilotAdimlari(c); if (b.kuru) return planla(b, liste);
  const secenekler = {}, bas = Date.now(), ilkIz = iz(oyun), durum = {}, notlar = {}, deneme = {}, sahibiNotu = {}, ara = c.ara ?? 15000, yapilan = new Set(), hataZ = {}, belge = () => Math.max(...['formlar.json', 'oyun.json', 'urunler.json', 'oyun-servisleri.json', 'inceleme.json'].map(f => mt(paketYolu(oyun, f)))); let taslak = null, sonApple = 0, sonPlay = 0, appleVar = false, simdi = null;
  const say = () => c.adimYaz({ simdi: simdi?.id ?? null, yazar: Boolean(simdi?.yazar), adimlar: liste.map(a => ({ id: a.id, ad: a.ad, tur: a.tur, kilavuz: a.kilavuz ?? a.elleKilavuz ?? null, durum: durum[a.id] ?? 'yapilmadi', not: notlar[a.id] ?? null, ...(secenekler[a.id] ?? {}) })) });
  const koy = (a, d, not, sec) => { if (sec?.tarayicilar) secenekler[a.id] = { secenekler: sec.tarayicilar }; else if (sec?.hesapSec) secenekler[a.id] = { hesapSec: sec.hesapSec }; else if (sec?.yapman?.length) secenekler[a.id] = { yapman: sec.yapman }; else delete secenekler[a.id]; if (d) durum[a.id] = d; else delete durum[a.id]; if (not) notlar[a.id] = String(not).slice(0, 900); else delete notlar[a.id]; say(); if (['sen', 'hata', 'engel'].includes(d) && !a.serbest) macBildir(oyun, 'Sıra sende', a.ad); };
  const hazir = a => a.gerek.every(x => !liste.some(y => y.id === x) || BITTI.has(durum[x])), gorevTamam = id => { const x = gorevler(oyun).find(y => y.id === id); return !x || x.tamam; };
  const playBak = async zorla => { if (!zorla && Date.now() - sonPlay < 3e5) return; sonPlay = Date.now(); await durumuYenile([oyun], b.getir).catch(() => {}); }, ic = () => (magaza(oyun).play?.kanallar ?? []).filter(k => k.kanal === 'internal');
  const appleBak = async () => { if (appleVar || Date.now() - sonApple < Math.min(30000, ara * 2)) return appleVar; sonApple = Date.now(); const k = oyun.kimlikIos ?? c.bilgi.kimlikIos ?? c.bilgi.kimlik; appleVar = await b.hepsi(`v1/apps?filter[bundleId]=${encodeURIComponent(k)}&limit=200`).then(l => l.some(x => x.attributes.bundleId === k), () => false); if (appleVar) await playBak(true); return appleVar; };
  const yuklendi = () => { const a = sonAab(oyun); return a && yapilanlar(oyun.id)['aab-yuklendi']?.not === String(Math.round(mt(a))) && mt(a) > kimlikZamani(oyun); }, eskiPaket = id => c.yenidenPaket && !yapilan.has(id);
  /** Adım zaten bitmiş mi? Sahibi elle yaptıysa da buradan anlaşılır. */
  const TAMAM = {
    'apple-kayit': appleBak, 'play-kayit': async () => { if (gorevTamam('play-kayit')) return true; await playBak(); return Boolean(magaza(oyun).play?.var); },
    ilkpaket: async () => Boolean(sonAab(oyun)) || ic().length > 0, ilkyukleme: async () => { await playBak(); return ic().length > 0 || Boolean(yapilanlar(oyun.id)['aab-yuklendi']); },
    'play-ic-yayin': async () => { if (taslak === false) return true; if (taslak && Boolean(yapilanlar(oyun.id)['play-ic-yayin'])) return true; await playBak(); const l = ic(); return taslak === null ? !l.length || l.some(k => k.kod !== 'DRAFT') : l.some(k => k.kod !== 'DRAFT'); },
    android: async () => !eskiPaket('android') && yuklendi(), ios: async () => { const a = sonArsiv(oyun), m = magaza(oyun).apple?.build; return !eskiPaket('ios') && Boolean(a) && mt(a.yol) > kimlikZamani(oyun) && Number(m?.numara) >= a.build; },
  }, tamam = async a => TAMAM[a.id] ? TAMAM[a.id]() : a.kilavuz ? gorevTamam(a.kilavuz) : false;
  const YAP = {
    prova: async () => { const s = await ISLER.prova.is(b, c); if (!s.engel) return null; const e = s.liste.filter(x => x.durum === 'engel'); return { durum: 'sende', not: `Bu hâliyle gönderilirse ${e.length} yerde takılacak.`, yapman: [...e.map(x => `${x.magaza}, ${x.ad}: ${x.not}`.slice(0, 240)).slice(0, 5), 'Panelde “Yeniden dene”ye bas'] }; },
    chrome: a => tarayiciDene(b, { oyun, siteler: a.siteler, calistir: c.calistir }),
    appads: async () => { const s = await appAds(oyun, b.getir); if (s.durum !== 'bitti') return { durum: 'sende', not: `Sitendeki app-ads.txt dosyasına şu satır eklenmeli: ${s.satir ?? ''} Ekleyince “Yeniden dene”ye bas.` }; yapildiYaz(oyun.id, 'admob-appads', true, 'Sitede doğrulandı'); return null; },
    ilkpaket: () => ISLER.android.is(b, { ...c, gonder: false }).then(() => null),
    ilkyukleme: async () => { const s = await androidYukle(b, { oyun }); if (!s.yuklendi) return { durum: 'sende', not: 'Google ilk paketi araçtan kabul etmedi. Kılavuzdaki gibi bir kez elle yükle; yükleyince araç kendisi fark edip devam eder.' }; taslak = s.yuklendi === 'draft'; await playBak(true); return null; },
    android: async () => { const a = sonAab(oyun), s = yapilan.has('android') && a && mt(a) > kimlikZamani(oyun) && !yuklendi() ? await androidYukle(b, { oyun }) : (yapilan.add('android'), await ISLER.android.is(b, { ...c, gonder: true })); if (s?.yuklendi === null || s?.yuklendi === false) throw new Error('Paket alındı ama Google Play’e yüklenemedi.'); await playBak(true); return null; },
    ios: async () => { const a = sonArsiv(oyun), m = magaza(oyun).apple?.build; if (a && mt(a.yol) > kimlikZamani(oyun) && !eskiPaket('ios') && !(Number(m?.numara) >= a.build)) await iosYukle(b, { oyun, calistir: c.calistir }); else { yapilan.add('ios'); await ISLER.ios.is(b, { ...c, gonder: true }); } await playBak(true); return null; },
  };
  const yurut = async a => {
    if (a.icerik && iz(oyun) !== ilkIz && yapilanlar(oyun.id)['vitrin-onay']?.not !== iz(oyun)) return koy(a, 'engel', 'Sen onayladıktan sonra metin ya da görsel değişti. Stüdyo’da bakıp “Hepsi iyi, devam”a bas.');
    simdi = a; koy(a, 'calisiyor'); b.de(`— ${a.ad} —`); b.kalan = [];
    try {
      if (await tamam(a)) { b.de('Zaten tamam'); return koy(a, 'bitti'); }
      const s = YAP[a.id] ? await YAP[a.id](a) : a.tur === 'claude' ? await tarayiciIsi(b, { oyun, gorevId: a.id, not: sahibiNotu[a.id], calistir: c.calistir }) : await aracIsi(b, ISLER[a.is], { ...c, ...a.secenek, atlanan: undefined });
      if (s?.durum && !['tamam', 'zaten'].includes(s.durum)) { b.de(`${a.ad}: ${s.not}`); return koy(a, a.sonra ? 'sonra' : s.durum === 'sende' ? 'sen' : 'hata', s.not, { ...s.veri, yapman: s.yapman }); }
      koy(a, 'bitti', s?.not ?? (typeof s === 'string' ? s : null));
    } catch (h) {
      if (GECICI.test(h.message) && (deneme[a.id] = (deneme[a.id] ?? 0) + 1) < 4) { b.de(`${h.message.split('\n')[0]} Birazdan yeniden denenecek.`); koy(a, null, 'Sunucu cevap vermedi, yeniden denenecek'); await bekle(c.ara ?? 60000); return; }
      b.de(`${a.ad} HATA: ${h.message}`); hataZ[a.id] = belge(); koy(a, 'hata', h.message);
    } finally { simdi = null; say(); }
  };
  say();
  while (Date.now() - bas < 12 * 36e5) {
    for (const k of c.komutlar()) { const a = liste.find(x => x.id === k.adim); if (!a) continue; if (k.ne === 'atla') { koy(a, 'atlandi', 'Atladın'); if (a.id === 'chrome') for (const x of liste) if (x.tur === 'claude' && x !== a) x.tur = 'sen'; } else { sahibiNotu[a.id] = k.not; deneme[a.id] = 0; koy(a, null); } }
    // Eksik cevap sonradan tamamlandıysa hatalı araç adımı kendiliğinden yeniden denenir.
    for (const a of liste) if (durum[a.id] === 'hata' && a.is && belge() > (hataZ[a.id] ?? Infinity)) { b.de(`${a.ad}: belgeler değişti, yeniden denenecek`); koy(a, null); }
    // Sahibini bekleyenler: hangisi bitmişse kendiliğinden geçilir.
    for (const a of liste) {
      if (durum[a.id] === 'engel') { if (iz(oyun) === ilkIz || yapilanlar(oyun.id)['vitrin-onay']?.not === iz(oyun)) koy(a, null); continue; }
      if (BITTI.has(durum[a.id]) || !hazir(a) || !(a.tur === 'sen' || ['sen', 'hata'].includes(durum[a.id]) && (a.kilavuz || a.elleKilavuz))) continue;
      if (await tamam(a).catch(() => false)) { b.de(`${a.ad}: tamam`); koy(a, 'bitti'); } else if (!durum[a.id]) koy(a, 'sen', a.neden);
    }
    const a = liste.find(x => !durum[x.id] && x.tur !== 'sen' && hazir(x)); if (a) { await yurut(a); continue; }
    if (liste.every(x => BITTI.has(durum[x.id]) || x.serbest)) break; await bekle(ara);
  }
  await playBak(true); b.kalan = []; for (const x of gorevler(oyun)) if (['once', 'sonra', 'gonder'].includes(x.yer) && !x.tamam && !x.istege) b.sana(`${x.ad} (${x.sure})`, null, x.id);
  const eksik = liste.filter(x => !BITTI.has(durum[x.id]) && !x.serbest); if (eksik.length) throw new Error(`12 saat doldu, onay düştü. Kalan: ${eksik.map(x => x.ad).join(', ')}`);
  return { atlanan: liste.filter(x => durum[x.id] === 'atlandi').map(x => x.ad) };
}
