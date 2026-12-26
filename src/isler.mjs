// İş kuyruğu. İş ayrı bir süreçte çalışır; panel ya da Claude Code kapansa da sürer. Mağazaya yazan her işte önce
// ne yapılacağı çıkarılır (plan), sahibi onu panelde görür, sonra macOS onay penceresi açılır.
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, appendFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { KOK, VERI, kaydet, maskele, oku, okuVarsa, oyunBul, paketYolu, yaz } from './ortak.mjs';
import { Baglam } from './baglanti.mjs';
import { kontrolEt } from './kontrol.mjs';
import { tara } from './proje.mjs';
import { durumuYenile } from './islem.mjs';
import { insanOnayi } from './insan.mjs';
import { appleSayfa, playSayfa } from './sayfa.mjs';
import { appleUrunler, playUrunler } from './urunler.mjs';
import { gameCenter, playGames } from './oyun-servisleri.mjs';
import { oyunuHazirla } from './claude.mjs';
import { servisleriKur } from './servisler.mjs';
import { bulutKur, telefonaKur } from './bulut.mjs';
import { androidBuild, androidYukle, iosBuild, iosYukle } from './derle.mjs';
import { pilot } from './pilot.mjs';
import { prova } from './prova.mjs';
import { insanca } from './hatalar.mjs';
import { macBildir } from './bildirim.mjs';
import { appleGonder, appleYayinla, playGonder, playKademe, yorumCevapla } from './gonder.mjs';

const ikisi = (apple, play) => async (b, c) => {
  const hatalar = [];
  // Bir mağaza takılırsa diğeri yine yapılır. Planı çıkarılamayan mağazaya hiç yazılmaz.
  for (const [ad, is, kapali] of [['App Store', apple, c.magaza === 'play'], ['Google Play', play, c.magaza === 'apple']]) {
    if (kapali || c.atlanan?.includes(ad)) continue; const once = b.plan.length;
    try { await is(b, c); } catch (h) { hatalar.push([ad, `${ad}: ${h.message}`]); if (b.kuru) b.plan.length = once; else b.de(`${ad} HATA: ${h.message}`); }
  }
  if (hatalar.length) throw Object.assign(new Error(hatalar.map(h => h[1]).join('\n')), { atlanan: hatalar.map(h => h[0]) });
};
const IKI = { magaza: ['', 'apple', 'play'] };

/** Zincir: tek onayla sırayla yapılan işler. Hızlı ve onaylı işler önce, uzun süren build'ler sonra gelir. */
export const ASAMA = {
  kur: { ad: 'Kurulum', turler: ['servisler', 'bulut', 'android'] },
  doldur: { ad: 'Mağazayı doldur ve derle', turler: ['bulut', 'magaza', 'urunler', 'oyunservisleri', 'ios', 'android'] },
  gonder: { ad: 'İncelemeye gönder', turler: ['applegonder', 'playgonder'] },
  yeniden: { ad: 'Düzelt ve yeniden gönder', turler: ['android', 'ios', 'applegonder', 'playgonder'] },
};
const SOZ = { android: c => `Android paketi alınacak${c.yukle === false ? '' : ' ve Google Play dahili testine yüklenecek'} (10-30 dakika; herkese açılmaz)`, ios: c => `iPhone paketi alınacak${c.yukle === false ? '' : ' ve App Store Connect’e yüklenecek'} (15-40 dakika; herkese açılmaz)` };
export function zincirAdimlari(bilgi, asama) {
  const oz = bilgi.ozellikler ?? {}, ios = bilgi.platform?.ios !== false, android = bilgi.platform?.android !== false;
  const uyar = { servisler: true, bulut: Boolean(oz.siralama || oz.girisGoogle || oz.hesap || oz.bulutKayit || oz.analiz), android, ios, magaza: true, urunler: Boolean(oz.satinAlma), oyunservisleri: Boolean(oz.siralama), applegonder: ios, playgonder: android };
  return (ASAMA[asama]?.turler ?? []).filter(t => uyar[t]);
}
/** Paket alınmadan önce numarası bilinmez; onaylanan cümle ile sonradan çıkan cümle numarasız karşılaştırılır. */
const sade = x => x.replace(/build \d+/g, 'yeni build').replace(/ \(\d+\)/g, ' (yeni paket)');
async function zincir(b, c) {
  const liste = zincirAdimlari(c.bilgi, c.asama).filter(t => !c.adimlar?.length || c.adimlar.includes(t)); if (!liste.length) throw new Error('Yapılacak adım seçilmedi.');
  const yeniden = c.asama === 'yeniden'; if (yeniden && liste.some(t => t === 'ios') && !liste.includes('applegonder') && !liste.includes('playgonder')) throw new Error('Göndereceğin mağazayı da seç.');
  const tekMagaza = c.bilgi.platform?.ios === false ? 'play' : c.bilgi.platform?.android === false ? 'apple' : undefined, sec = t => ({ ...c, ...ISLER[t].varsayilan, ...(['android', 'ios'].includes(t) ? { gonder: c.yukle !== false } : {}), ...(tekMagaza ? { magaza: tekMagaza } : {}), ...(yeniden && ['applegonder', 'playgonder'].includes(t) ? { yeniPaket: liste.includes(t === 'applegonder' ? 'ios' : 'android'), incelemeyiIptal: true } : {}), atlanan: undefined });
  const cumle = yeniden ? sade : x => x;
  if (b.kuru) {
    b.gruplar = []; const sorunlar = [];
    for (const t of liste) {
      const bas = b.plan.length; let sorun = null;
      if (!ISLER[t].onay) b.planla(SOZ[t](c)); else try { await ISLER[t].is(b, sec(t)); } catch (h) { if (c.asama === 'kur') throw h; sorun = h.message; sorunlar.push(sorun); }
      if (yeniden) b.plan.splice(bas, Infinity, ...b.plan.slice(bas).map(sade));
      b.gruplar.push({ tur: t, ad: ISLER[t].ad, bas, son: b.plan.length, sorun });
    }
    if (!b.plan.length && sorunlar.length) throw new Error(sorunlar.join('\n')); return;
  }
  const onayli = new Set(c.onayli ?? []);
  for (const t of liste) {
    const is = ISLER[t]; b.de(`— ${is.ad} —`);
    if (!is.onay) { c.ilerle(t, 'calisiyor'); try { await is.is(b, sec(t)); } catch (h) { c.ilerle(t, 'hata'); throw new Error(`${is.ad}: ${h.message}`); } c.ilerle(t, 'bitti'); continue; }
    const taze = new Baglam({ kuru: true, getir: b.getir }), s = sec(t); let hata = null;
    try { await is.is(taze, s); } catch (h) { hata = h; }
    if (!taze.plan.length) { c.ilerle(t, hata ? 'atlandi' : 'bitti'); if (hata) b.sana(`${is.ad} şimdi yapılamadı: ${insanca(hata.message)}`); else b.kalan.push(...taze.kalan); continue; }
    // Sahibinin onay ekranında görmediği hiçbir şey yazılmaz.
    const yeni = taze.plan.map(cumle).filter(x => !onayli.has(x)); if (yeni.length) { c.ilerle(t, 'hata'); throw new Error(`${is.ad}: sen onayladıktan sonra yeni değişiklikler çıktı.\n${yeni.slice(0, 8).map(x => '- ' + x).join('\n')}\n“Kaldığı yerden devam et”e basınca yeni listeyi görüp onaylarsın.`); }
    c.ilerle(t, 'calisiyor');
    try { await is.is(b, { ...s, atlanan: hata?.atlanan }); } catch (h) { c.ilerle(t, 'hata'); throw new Error(`${is.ad}: ${h.message}`); }
    if (hata) b.sana(`${is.ad}: ${insanca(hata.message)}`); c.ilerle(t, 'bitti'); if (is.gonderme) continue;
    const geri = new Baglam({ kuru: true, getir: b.getir }); await is.is(geri, { ...s, atlanan: hata?.atlanan }).catch(() => {}); b.de(geri.plan.length ? `Geri okundu; ${geri.plan.length} değişiklik henüz görünmüyor.` : 'Geri okundu; yerine oturmuş.'); if (geri.plan.length) (b.gorunmeyen ??= []).push(...geri.plan);
  }
}
export const ISLER = {
  hazirla: { ad: 'Oyunu hazırla', aciklama: 'Claude oyunu inceler, eksik SDK’ları ekler, metinleri ve görselleri hazırlar.', is: oyunuHazirla, alan: { not: 'metin' } },
  servisler: { ad: 'Servisleri kur', aciklama: 'Firebase, Bundle ID, yetkiler, imza profili ve Android anahtarı. Bir kez yapılır.', onay: true, paket: true, is: servisleriKur, alan: { firebaseProje: 'metin' } },
  bulut: { ad: 'Google Cloud', aciklama: 'İmza parmak izleri, gereken servisler ve hesap yetkisi.', onay: true, paket: true, is: bulutKur },
  android: { ad: 'Android paketi', aciklama: 'Oyunu derler, Google Play’in dahili testine yükler. Yalnızca senin seçtiğin kişiler görür.', is: androidBuild, varsayilan: { gonder: true }, alan: { surum: 'metin', gonder: 'evet' } },
  ios: { ad: 'iPhone paketi', aciklama: 'Oyunu derler, App Store Connect’e yükler. TestFlight’tan telefonunda denersin.', is: iosBuild, varsayilan: { gonder: true }, alan: { surum: 'metin', gonder: 'evet' } },
  iosyukle: { ad: 'Alınmış iPhone paketini yükle', aciklama: 'Son paketi yeniden derlemeden App Store Connect’e yükler. İnceleme için şart, herkese açılmaz.', is: iosYukle },
  androidyukle: { ad: 'Alınmış Android paketini yükle', aciklama: 'Son paketi yeniden derlemeden Google Play dahili testine yükler. Herkese açılmaz.', is: androidYukle },
  telefon: { ad: 'Android telefona kur', aciklama: 'Google’ın imzaladığı paketi indirir; kabloyla bağlı telefona kurar.', is: telefonaKur },
  magaza: { ad: 'Mağaza sayfasını doldur', aciklama: 'Metinler, görseller, kategori, yaş formu, inceleme bilgisi ve veri güvenliği.', onay: true, paket: true, kontrol: true, is: ikisi(appleSayfa, playSayfa), alan: IKI },
  urunler: { ad: 'Ürünleri kur', aciklama: 'Satın alma ürünleri, abonelikler, fiyatlar ve deneme süreleri.', onay: true, paket: true, kontrol: true, gerek: 'satinAlma', is: ikisi(appleUrunler, playUrunler), alan: IKI },
  oyunservisleri: { ad: 'Game Center ve Play Games', aciklama: 'Sıralama tabloları ve başarımlar.', onay: true, paket: true, gerek: 'siralama', is: ikisi(gameCenter, playGames), alan: IKI },
  applegonder: { ad: 'App Store incelemesine gönder', aciklama: 'Son build’i sürüme bağlar, ürünlerle birlikte incelemeye yollar.', onay: true, paket: true, kontrol: true, is: appleGonder, alan: { kademeli: 'evet' }, gonderme: true },
  playgonder: { ad: 'Google Play üretime gönder', aciklama: 'Dahili testteki build’i üretime yollar.', onay: true, paket: true, kontrol: true, is: playGonder, alan: { oran: 'sayi' }, gonderme: true },
  appleyayinla: { ad: 'App Store’da yayınla', aciklama: 'Onaylanan sürümü herkese açar.', onay: true, is: appleYayinla, gonderme: true },
  playkademe: { ad: 'Google Play dağıtım oranı', aciklama: 'Kademeli dağıtımı artırır ya da durdurur.', onay: true, is: playKademe, alan: { oran: 'sayi', durdur: 'evet' }, gonderme: true },
  yorumcevap: { ad: 'Yoruma cevap yaz', aciklama: 'Mağazadaki yoruma herkese açık cevap yazar.', onay: true, is: yorumCevapla, alan: { magaza: ['apple', 'play'], yorum: 'metin', cevap: 'metin' }, gizli: true },
  pilot: { ad: 'Hepsini hazırla', aciklama: 'Tek onayla başlar; oyun incelemeye gönderilecek hâle gelene kadar bütün işleri yapar.', onay: true, paket: true, kontrol: true, is: (b, c) => pilot(b, { ...c, ISLER }), varsayilan: { yapayzeka: true }, alan: { yapayzeka: 'evet', yenidenPaket: 'evet' }, gizli: true, sozBasi: 'incelemeye kadar tek onay' },
  prova: { ad: 'Prova: mağazalar kabul eder mi?', aciklama: 'İki mağazaya önden bakar, Google’a denetletir. Hiçbir şey göndermez, hiçbir şeyi değiştirmez.', paket: true, is: prova },
  zincir: { ad: 'Hepsini sırayla yap', aciklama: 'Seçtiğin adımları tek onayla sırayla yapar.', onay: true, paket: true, is: zincir, alan: { asama: ['kur', 'doldur', 'gonder', 'yeniden'], adimlar: 'liste', surum: 'metin', yukle: 'evet', firebaseProje: 'metin', kademeli: 'evet', oran: 'sayi' }, gizli: true },
};
const isAdi = i => i.tur === 'zincir' ? ASAMA[i.secenek?.asama]?.ad ?? ISLER.zincir.ad : ISLER[i.tur].ad;

const KLASOR = join(VERI, 'isler'), yol = id => { if (!/^[a-z0-9-]+$/.test(id)) throw new Error('İş bulunamadı.'); return join(KLASOR, id + '.json'); };
const gunluk = id => yol(id).replace(/json$/, 'log');
const yasiyor = pid => { try { process.kill(pid, 0); return true; } catch (h) { return h.code === 'EPERM'; } };
export function isOku(id) {
  const i = okuVarsa(yol(id)); if (!i) throw new Error('İş bulunamadı.');
  if (['calisiyor', 'onay'].includes(i.durum) && i.pid && !yasiyor(i.pid)) { i.durum = 'hata'; i.hata = 'İş yarıda kesildi. Yeniden çalıştırabilirsin; biten adımlar atlanır.'; yaz(yol(id), i); }
  return i;
}
export const isGunlugu = (id, son = 200) => existsSync(gunluk(id)) ? readFileSync(gunluk(id), 'utf8').split('\n').slice(-son).join('\n') : '';
export const isler = oyunId => existsSync(KLASOR) ? readdirSync(KLASOR).filter(f => f.endsWith('.json')).map(f => isOku(f.slice(0, -5))).filter(i => !oyunId || i.oyun === oyunId).sort((a, z) => z.zaman.localeCompare(a.zaman)).slice(0, 40) : [];
const guncelle = (id, x) => { const i = { ...oku(yol(id)), ...x }; yaz(yol(id), i); return i; };

function ayikla(tanim, secenek = {}) {
  const c = { ...tanim.varsayilan };
  for (const [k, tur] of Object.entries(tanim.alan ?? {})) { const v = secenek[k]; if (v == null || v === '') continue;
    if (tur === 'liste') { if (!Array.isArray(v) || v.some(x => !Object.hasOwn(ISLER, x))) throw new Error(`${k} geçersiz.`); c[k] = v; } else if (tur === 'evet') c[k] = v === true || v === 'true'; else if (tur === 'sayi') { if (!Number.isFinite(Number(v))) throw new Error(`${k} sayı olmalı.`); c[k] = Number(v); } else if (Array.isArray(tur)) { if (!tur.includes(v)) throw new Error(`${k} geçersiz.`); c[k] = v; } else c[k] = String(v).slice(0, 6000); }
  if (c.surum && !/^\d+(\.\d+){1,2}$/.test(c.surum)) throw new Error('Sürüm 1.2.3 biçiminde olmalı.');
  return c;
}
function baglamBilgisi(oyun, tanim, secenek) {
  const paket = oyun.klasor ? paketYolu(oyun) : null, kayitli = paket && okuVarsa(join(paket, 'oyun.json')), bilgi = kayitli ?? { kimlik: oyun.kimlik, kimlikIos: oyun.kimlikIos, ozellikler: {} };
  if (tanim.paket && !kayitli) throw new Error('yayin/oyun.json yok. Önce Claude Code oyunu yayına hazırlasın.');
  if (tanim.gerek && !bilgi.ozellikler?.[tanim.gerek]) throw new Error('Bu oyunda bu özellik kapalı (yayin/oyun.json).');
  return { oyun, bilgi, paket, surum: tanim.paket ? tara(oyun.klasor).surum : undefined, ...secenek };
}
async function planCikar(oyun, tanim, secenek, getir) {
  if (tanim.kontrol || ['doldur', 'gonder', 'yeniden'].includes(secenek.asama)) { const k = kontrolEt(oyun); if (!k.gecti) throw new Error(`Kontrolden geçmedi: ${k.hatalar} eksik ya da hata var. “Kontrol et” bölümünden bak.\n${k.sonuc.filter(x => x.seviye === 'hata').slice(0, 5).map(x => '- ' + x.mesaj).join('\n')}`); }
  const b = new Baglam({ kuru: true, getir }); let hata = null, atlanan = [];
  try { await tanim.is(b, baglamBilgisi(oyun, tanim, secenek)); } catch (h) { if (!h.atlanan || !b.plan.length) throw h; hata = h.message; atlanan = h.atlanan; }
  return { plan: b.plan, kalan: b.kalan, hata, atlanan, ...(b.gruplar ? { gruplar: b.gruplar } : {}) };
}

/** İşi kaydeder. Onay isteyen işte planı çıkarır ve bekler; istemeyen işi başlatır. */
export async function isAc(oyunId, tur, secenek, { kim = 'panel', getir = fetch, baslat = baslat_ } = {}) {
  const oyun = oyunBul(oyunId), tanim = Object.hasOwn(ISLER, tur) && ISLER[tur]; if (!tanim) throw new Error('Böyle bir iş yok.');
  const suren = isler(oyunId).find(i => ['calisiyor', 'onay'].includes(i.durum)); if (suren) throw new Error(`Bu oyunda bir iş sürüyor: ${isAdi(suren)}`);
  const c = ayikla(tanim, secenek); if (tur === 'zincir' && !c.asama) throw new Error('Aşama seçilmedi.'); const id = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`; let ek = { durum: 'calisiyor' };
  if (tanim.onay) { const p = await planCikar(oyun, tanim, c, getir); ek = { durum: p.plan.length ? 'bekliyor' : 'bosta', ...p }; }
  // Aynı işin eski bekleyen isteği yenisiyle değişir.
  for (const i of isler(oyunId)) if (i.tur === tur && i.durum === 'bekliyor') guncelle(i.id, { durum: 'iptal' });
  mkdirSync(KLASOR, { recursive: true }); const is = { id, oyun: oyunId, tur, secenek: c, kim, zaman: new Date().toISOString(), ...ek }; yaz(yol(id), is);
  kaydet(oyun, `İş: ${isAdi(is)}`, ek.durum === 'bekliyor' ? `${ek.plan.length} değişiklik onay bekliyor` : ek.durum === 'bosta' ? 'Değişecek bir şey yok' : 'Başladı');
  return tanim.onay ? is : baslat(id);
}
function baslat_(id) {
  mkdirSync(KLASOR, { recursive: true }); const f = openSync(gunluk(id), 'a');
  const p = spawn(process.execPath, [join(KOK, 'src', 'calistir.mjs'), id], { detached: true, stdio: ['ignore', f, f] }); closeSync(f); p.unref();
  return guncelle(id, { pid: p.pid, ...(oku(yol(id)).durum === 'bekliyor' ? { durum: 'onay' } : {}) });
}
export function isBaslat(id, baslat = baslat_) { const i = isOku(id); if (i.durum !== 'bekliyor') throw new Error('Bu iş onay beklemiyor.'); return baslat(id); }
export function isIptal(id) {
  const i = isOku(id); if (['bekliyor', 'bosta'].includes(i.durum)) return guncelle(id, { durum: 'iptal' });
  if (!['calisiyor', 'onay'].includes(i.durum)) throw new Error('Bu iş zaten bitmiş.');
  // Zincirde build sürerken durdurulabilir; mağazaya yazan adımın ortasında durdurulamaz.
  const simdi = i.tur === 'zincir' ? i.simdi : i.tur; if (i.tur === 'pilot' ? i.yazar && i.durum === 'calisiyor' : simdi && ISLER[simdi].onay && i.durum === 'calisiyor') throw new Error('Mağazaya yazarken durdurulamaz; yarım kalmaması için bitmesini bekle.');
  try { process.kill(-i.pid, 'SIGTERM'); } catch { /* süreç çoktan bitmiş */ } return guncelle(id, { durum: 'iptal' });
}

const KOMUT = join(VERI, 'komut');
/** Süren "Hepsini hazırla" işine sahibinin sözü: takılan adımı yeniden dene ya da atla. Yeni yetki vermez. */
export function isKomut(id, { adim, ne, not }) {
  const i = isOku(id); if (i.tur !== 'pilot' || i.durum !== 'calisiyor') throw new Error('Bu iş şu an çalışmıyor.'); if (!i.adimlar?.some(a => a.id === adim)) throw new Error('Adım tanınmıyor.'); if (!['yeniden', 'atla'].includes(ne)) throw new Error('Komut tanınmıyor.');
  yaz(join(KOMUT, id, `${Date.now()}-${randomBytes(2).toString('hex')}.json`), { adim, ne, not: not ? String(not).slice(0, 1500) : undefined }); return { tamam: true };
}
/** Panelden verilmiş, henüz işlenmemiş komutların adımları. */
export const bekleyenKomutlar = id => { const k = join(KOMUT, id); return existsSync(k) ? readdirSync(k).filter(f => f.endsWith('.json')).map(f => okuVarsa(join(k, f))?.adim).filter(Boolean) : []; };
function komutlariAl(id) { const k = join(KOMUT, id); if (!existsSync(k)) return []; return readdirSync(k).filter(f => f.endsWith('.json')).sort().map(f => { const y = join(k, f), v = okuVarsa(y); rmSync(y, { force: true }); return v; }).filter(Boolean); }

/** Ayrı süreçte çalışan asıl gövde. Onay penceresi burada açılır; bu dosyayı kim başlatırsa başlatsın atlanamaz. */
export async function isYurut(id, { getir = fetch, onayla = insanOnayi } = {}) {
  let is = isOku(id), atlanan = []; const oyun = oyunBul(is.oyun), tanim = ISLER[is.tur], yazdir = m => appendFileSync(gunluk(id), `${new Date().toLocaleTimeString('tr')}  ${maskele(m)}\n`);
  if (!['onay', 'calisiyor', 'bekliyor'].includes(is.durum)) throw new Error('Bu iş çalıştırılamaz.');
  const b = new Baglam({ kuru: false, getir, yazdir });
  try {
    if (tanim.onay) {
      yazdir('Plan mağazayla yeniden karşılaştırılıyor'); const p = await planCikar(oyun, tanim, is.secenek, getir);
      // Sahibinin görmediği bir şey yapılmaz.
      if (JSON.stringify(p.plan) !== JSON.stringify(is.plan)) { guncelle(id, { ...p, durum: p.plan.length ? 'bekliyor' : 'bosta', pid: null, uyari: 'Sen baktıktan sonra bir şey değişti. Listeyi yeniden oku.' }); return yazdir('Plan değişmiş; yeniden onay bekleniyor.'); }
      atlanan = p.atlanan; yazdir('macOS onay penceresi açılıyor'); await onayla(`${oyun.ad}: ${isAdi(is)} (${tanim.sozBasi ?? `${p.plan.length} değişiklik`})`, k => { const y = join(KLASOR, id + '.swift'); yaz(y, k); return y; });
      is = guncelle(id, { durum: 'calisiyor', onayZamani: new Date().toISOString() }); kaydet(oyun, `Onaylandı: ${isAdi(is)}`, is.plan.join('\n'));
    }
    const ilerle = (t, d) => { const i = oku(yol(id)); guncelle(id, { simdi: d === 'calisiyor' ? t : null, asamalar: { ...i.asamalar, [t]: d } }); };
    const sonuc = await tanim.is(b, { ...baglamBilgisi(oyun, tanim, is.secenek), atlanan, onayli: is.plan, ilerle, adimYaz: x => guncelle(id, x), komutlar: () => komutlariAl(id) }); let kontrol = b.gorunmeyen ?? null;
    // Yazdıklarını mağazadan geri okur: ikinci plan boşsa gerçekten yerine oturmuştur.
    if (tanim.onay && !tanim.gonderme && !tanim.gizli) { const p = await planCikar(oyun, tanim, is.secenek, getir).catch(() => null); kontrol = p && p.plan; yazdir(!p ? 'Geri okunamadı.' : p.plan.length ? `Geri okundu; ${p.plan.length} değişiklik hâlâ görünmüyor.` : 'Geri okundu; mağazadaki bilgi paketle aynı.'); }
    guncelle(id, { durum: 'bitti', bitis: new Date().toISOString(), sonuc: sonuc ?? null, kalan: b.kalan, kontrol }); yazdir('Bitti'); kaydet(oyun, `Bitti: ${isAdi(is)}`, b.kalan.map(k => k.is).join('\n')); macBildir(oyun, `${isAdi(is)} bitti`, b.kalan.length ? `Senden istenen ${b.kalan.length} iş var.` : 'Her şey yolunda.');
  } catch (h) { guncelle(id, { durum: 'hata', bitis: new Date().toISOString(), hata: maskele(h.message), kalan: b.kalan }); yazdir('HATA: ' + h.message); kaydet(oyun, `Hata: ${isAdi(is)}`, h.message); if (!/Onay verilmedi/.test(h.message)) macBildir(oyun, `${isAdi(is)} durdu`, insanca(h.message).split('\n')[0]); }
  if (is.tur !== 'yorumcevap') await durumuYenile([oyun], getir).catch(() => {});
}
