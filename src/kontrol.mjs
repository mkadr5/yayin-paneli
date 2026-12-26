// yayin/ klasörünü sabit kurallara göre denetler. Hiçbir şeyi düzeltmez, yalnızca ne eksik ya da yanlışsa söyler.
import { existsSync, openSync, readFileSync, readSync, closeSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { KOK, ayarlar, oku, okuVarsa, paketYolu } from './ortak.mjs';
import { magazaDilleri } from './diller.mjs';
import { OZELLIK_ADI, tara } from './proje.mjs';
import { genelMi, sayfaListesi, sayfalariUret } from './yasal.mjs';
import { REKLAM_TURLERI, secimOku, secimVar } from './secim.mjs';
import { csvUret, fark, sablonOku } from './veri-guvenligi.mjs';

export const KURAL = oku(join(KOK, 'src', 'kurallar.json'));
const boy = m => [...String(m ?? '')].length;

export function pngBilgi(yol) {
  const f = openSync(yol, 'r'), b = Buffer.alloc(26);
  try { readSync(f, b, 0, 26, 0); } finally { closeSync(f); }
  if (b[0] === 0xff && b[1] === 0xd8) return jpegBilgi(readFileSync(yol));
  if (b.toString('latin1', 1, 4) !== 'PNG') return null;
  return { en: b.readUInt32BE(16), boy: b.readUInt32BE(20), saydam: b[25] === 4 || b[25] === 6 };
}

function jpegBilgi(v) {
  for (let i = 2; i + 9 < v.length;) { if (v[i] !== 0xff) { i++; continue; } const k = v[i + 1]; if (k >= 0xc0 && k <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(k)) return { en: v.readUInt16BE(i + 7), boy: v.readUInt16BE(i + 5), saydam: false, jpeg: true }; i += k === 0xff ? 1 : k >= 0xd0 && k <= 0xd9 ? 2 : 2 + v.readUInt16BE(i + 2); }
  return null;
}

/** Bir görsel, gideceği yerin mağaza kuralına uyuyor mu? Uymuyorsa nedenini söyler. */
export function gorselHatasi(klasor, b) {
  const k = KURAL.gorsel[klasor] ?? KURAL.ekGorsel[klasor], olcu = b && `${b.en}x${b.boy}`; if (!b) return 'PNG ya da JPEG değil.'; if (!k) return null;
  if (k.boyutlar && !k.boyutlar.includes(olcu) && !(k.yatay !== false && k.boyutlar.includes(`${b.boy}x${b.en}`))) return `${olcu} kabul edilmez. Olabilir: ${k.boyutlar.join(', ')}`;
  if (k.kenar && (Math.min(b.en, b.boy) < k.kenar[0] || Math.max(b.en, b.boy) > k.kenar[1] || Math.max(b.en, b.boy) / Math.min(b.en, b.boy) > k.oran)) return `${olcu} Google sınırlarının dışında.`;
  if (k.aralik && (b.en < k.aralik[0] || b.boy < k.aralik[1] || b.en > k.aralik[2] || b.boy > k.aralik[3])) return `${olcu} kabul edilmez. En az ${k.aralik[0]}x${k.aralik[1]}, en çok ${k.aralik[2]}x${k.aralik[3]} olmalı.`;
  return k.saydamYok && b.saydam ? 'saydamlık kanalı var.' : null;
}

export function kontrolEt(oyunKaydi) {
  const sonuc = [], ekle = (alan, seviye, mesaj, dosya) => sonuc.push({ alan, seviye, mesaj, dosya });
  const hata = (a, m, d) => ekle(a, 'hata', m, d), uyari = (a, m, d) => ekle(a, 'uyari', m, d);
  const p = (...x) => paketYolu(oyunKaydi, ...x);
  const dosya = (ad, alan, zorunlu = true) => {
    try { const v = okuVarsa(p(ad)); if (!v && zorunlu) hata(alan, `yayin/${ad} yok.`, ad); return v; } catch (h) { hata(alan, `yayin/${ad} okunamadı: ${h.message}`, ad); return null; }
  };
  let proje; try { proje = tara(oyunKaydi.klasor); } catch (h) { hata('Proje', h.message); return bitir(sonuc); }
  proje.uyarilar.forEach(u => uyari('Proje', u));
  if (proje.hedefApi && proje.hedefApi < KURAL.hedefApi) hata('Build', `Android hedef API ${proje.hedefApi}; Google Play en az ${KURAL.hedefApi} istiyor.`);

  const oyun = dosya('oyun.json', 'Oyun bilgisi');
  if (!oyun) return bitir(sonuc);
  for (const k of ['ad', 'magazaAdi', 'kimlik', 'slug', 'tur', 'motor', 'diller', 'ozellikler', 'izinPenceresi']) if (oyun[k] == null || oyun[k] === '') hata('Oyun bilgisi', `oyun.json içinde "${k}" eksik.`, 'oyun.json');
  if (!oyun.ozellikler || !Array.isArray(oyun.diller)) return bitir(sonuc);
  const ios = oyun.platform?.ios !== false, android = oyun.platform?.android !== false, magazalar = [ios && 'apple', android && 'google'].filter(Boolean), izinli = oyun.ozellikler.analiz || oyun.ozellikler.cokme || oyun.ozellikler.reklam;
  if (proje.kimlikIos && proje.kimlikIos !== proje.kimlik && oyun.kimlikIos !== proje.kimlikIos) hata('Oyun bilgisi', `iOS kimliği projede ${proje.kimlikIos}; oyun.json’a kimlikIos olarak yazılmalı.`, 'oyun.json');
  if (proje.kimlik && oyun.kimlik !== proje.kimlik) hata('Oyun bilgisi', `Kimlik projede ${proje.kimlik}, oyun.json’da ${oyun.kimlik}.`, 'oyun.json');
  for (const [k, ad] of Object.entries(OZELLIK_ADI)) {
    const kodda = proje.ozellikler[k];
    if (kodda && !oyun.ozellikler[k]) (kodda.kesin ? hata : uyari)('Oyun bilgisi', kodda.kesin ? `${ad} projede var (${kodda.kanit}) ama oyun.json’da kapalı.` : `${ad} projede olabilir (${kodda.kanit}); oyun.json’da kapalı. Gerçekten yoksa böyle bırak.`, 'oyun.json');
    if (!kodda && oyun.ozellikler[k]) uyari('Oyun bilgisi', `${ad} oyun.json’da açık ama projede izi bulunamadı.`, 'oyun.json');
  }

  // Oyundaki gizlilik, koşullar ve paylaşım bağlantıları sitedeki klasör adıyla birebir aynı olmalı ("oyun-adi" ile "oyunadi" ayrı adrestir).
  const sade = x => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const x of proje.siteBaglanti ?? []) if (x.ad !== oyun.slug && (sade(x.ad) === sade(oyun.slug) || /\/(privacy|terms|support|data-protection)\/?$/.test(x.adres))) hata('Proje', `Oyunun içindeki bağlantı yanlış: ${x.adres} (${x.yer}). Doğru adres ${ayarlar().site}/${oyun.slug}/ ile başlar.`);

  // Reklam türleri: kodda olup panelde olmayan birim gerçek kimlik almaz, oyuncu Google'ın test reklamını görür.
  if (oyun.ozellikler.reklam && secimVar(oyunKaydi)) {
    const sec = new Set((secimOku(oyunKaydi).reklamBirimleri ?? []).map(b => b.tur)), ad = id => REKLAM_TURLERI.find(t => t.id === id).ad;
    for (const [t, yer] of Object.entries(proje.reklamKodda ?? {})) if (!sec.has(t)) hata('Reklam', `Oyunun kodu “${ad(t)}” reklamı kullanıyor (${yer}) ama panelde bu birim yok. Böyle kalırsa oyuncu test reklamı görür ve gelir gelmez.`);
    if (Object.keys(proje.reklamKodda ?? {}).length) for (const t of sec) if (!proje.reklamKodda[t]) uyari('Reklam', `“${ad(t)}” birimi panelde var ama oyunun kodunda kullanılmıyor. Zararı yok; istemiyorsan kaldır.`);
  }

  // Açılış penceresi
  if (oyun.izinPenceresi === 'yok' || !izinli) { /* sorulacak bir izin yok ya da sahibi pencere istemedi */ }
  else if (oyun.izinPenceresi === 'tek') uyari('Açılış penceresi', 'Türkiye penceresi koşulları, analizi ve reklam rızasını tek düğmede topluyor. Kurul’un 2026/347 sayılı kararı aydınlatma ve rızaya ayrı beyan istiyor.');
  else {
    const pencere = dosya('izin-penceresi.json', 'Açılış penceresi')?.tr;
    if (pencere) {
      for (const k of ['aydinlatma', 'kosullar', (oyun.ozellikler.analiz || oyun.ozellikler.cokme) && 'analiz', oyun.ozellikler.reklam && 'reklam'].filter(Boolean)) if (!pencere[k]?.trim()) hata('Açılış penceresi', `Türkiye metninde "${k}" maddesi yok.`, 'izin-penceresi.json');
      if (/kabul|onayl|rıza/i.test(pencere.aydinlatma ?? '')) hata('Açılış penceresi', 'KVKK aydınlatma maddesi onay ya da kabul istiyor. "Okudum ve anladım" gibi yazılmalı.', 'izin-penceresi.json');
    }
  }

  // Mağaza metinleri
  const istenen = secimVar(oyunKaydi) ? oyun.diller : magazaDilleri(ayarlar()), eksikDil = istenen.filter(d => !oyun.diller.includes(d));
  // Daha önce başka bir dil kümesiyle hazırlanmış oyun, sayısı yeterliyse durdurulmaz.
  if (eksikDil.length) (oyun.diller.length < istenen.length ? hata : uyari)('Mağaza metni', `Mağaza ${istenen.length} dilde olmalı; eksik: ${eksikDil.join(', ')}.`, 'oyun.json');
  const yasak = (oyun.yasakKelimeler ?? []).map(k => k.toLocaleLowerCase('tr'));
  for (const dil of oyun.diller) {
    const ad = `metinler/${dil}.json`, m = dosya(ad, 'Mağaza metni');
    if (!m) continue;
    for (const magaza of magazalar) {
      for (const k of KURAL.zorunluMetin[magaza]) if (!m[magaza]?.[k]?.trim()) hata('Mağaza metni', `${dil} / ${magaza}: "${k}" boş.`, ad);
      for (const [k, sinir] of Object.entries(KURAL.metin[magaza])) if (boy(m[magaza]?.[k]) > sinir) hata('Mağaza metni', `${dil} / ${magaza}: "${k}" ${boy(m[magaza][k])} karakter, sınır ${sinir}.`, ad);
    }
    const hepsi = JSON.stringify(m).toLocaleLowerCase('tr');
    yasak.filter(y => hepsi.includes(y)).forEach(y => hata('Mağaza metni', `${dil}: kullanılmaması gereken "${y}" geçiyor.`, ad));
    if (/, /.test(m.apple?.anahtarKelimeler ?? '')) uyari('Mağaza metni', `${dil}: anahtar kelimelerde virgülden sonra boşluk var; karakter harcıyor.`, ad);
    const baslik = new Set(`${m.apple?.ad ?? ''} ${m.apple?.altBaslik ?? ''}`.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(x => x.length > 2));
    const tekrar = (m.apple?.anahtarKelimeler ?? '').toLowerCase().split(',').map(x => x.trim()).filter(x => baslik.has(x));
    if (tekrar.length) uyari('Mağaza metni', `${dil}: anahtar kelimede başlıktaki kelime tekrar ediyor: ${tekrar.join(', ')}`, ad);
    const g = ` ${(m.google?.ad ?? '').toLowerCase()} `;
    KURAL.googleBasliktaYasak.filter(y => g.includes(` ${y} `)).forEach(y => hata('Mağaza metni', `${dil}: Google adında "${y}" kullanılamaz.`, ad));
  }

  // Görseller
  for (const [klasor, k] of Object.entries(KURAL.gorsel)) {
    if (!(klasor.startsWith('apple') ? ios : android)) continue;
    const yol = p('gorseller', klasor), liste = existsSync(yol) ? readdirSync(yol).filter(x => /\.(png|jpe?g)$/i.test(x)) : [];
    if (liste.length < k.enAz) { (k.istegeBagli ? uyari : hata)('Görsel', `${k.ad}: en az ${k.enAz} ekran görüntüsü gerekiyor, ${liste.length} var.`, `gorseller/${klasor}`); continue; }
    if (liste.length > k.enCok) hata('Görsel', `${k.ad}: en çok ${k.enCok} olabilir, ${liste.length} var.`, `gorseller/${klasor}`);
    for (const f of liste) {
      const sorun = gorselHatasi(klasor, pngBilgi(join(yol, f))); if (sorun) hata('Görsel', `${k.ad} / ${f}: ${sorun}`, `gorseller/${klasor}/${f}`);
    }
  }
  if (android) for (const [f, olcu] of Object.entries(KURAL.tekGorsel)) {
    const yol = p('gorseller', f), b = existsSync(yol) && pngBilgi(yol);
    if (!b) hata('Görsel', `gorseller/${f} yok (${olcu}).`, `gorseller/${f}`); else if (`${b.en}x${b.boy}` !== olcu) hata('Görsel', `${f} ${b.en}x${b.boy}, ${olcu} olmalı.`, `gorseller/${f}`);
  }

  // Ürünler
  if (oyun.ozellikler.satinAlma) {
    const u = dosya('urunler.json', 'Ürün'), gorulen = new Set();
    for (const x of u ?? []) {
      if (!x.id || !['tuketilir', 'kalici', 'abonelik'].includes(x.tur) || !(x.usd > 0)) hata('Ürün', `${x.id ?? 'Adsız ürün'}: kimlik, tür ya da fiyat eksik.`, 'urunler.json');
      if (gorulen.has(x.id)) hata('Ürün', `${x.id} iki kez yazılmış.`, 'urunler.json'); gorulen.add(x.id);
      for (const [k, sinir] of Object.entries(KURAL.urun)) for (const [dil, m] of Object.entries(x[k] ?? {})) if (boy(m) > sinir) hata('Ürün', `${x.id} / ${dil}: "${k}" ${boy(m)} karakter, sınır ${sinir}.`, 'urunler.json');
      if (!x.ad?.en || !x.aciklama?.en) hata('Ürün', `${x.id}: İngilizce ad ya da açıklama yok.`, 'urunler.json');
      const urunsuz = oyun.diller.filter(d => !x.ad?.[d] || !x.aciklama?.[d]); if (urunsuz.length) uyari('Ürün', `${x.id}: şu dillerde metni yok, İngilizcesi görünür: ${urunsuz.join(', ')}`, 'urunler.json');
      if (x.tur === 'abonelik' && !KURAL.abonelikSuresi.includes(x.sure)) hata('Ürün', `${x.id}: abonelik süresi ${KURAL.abonelikSuresi.join(', ')} olabilir.`, 'urunler.json');
      if (x.deneme && !KURAL.denemeSuresi.includes(x.deneme)) hata('Ürün', `${x.id}: deneme süresi ${KURAL.denemeSuresi.join(', ')} olabilir.`, 'urunler.json');
      if (x.id && !/^[a-z0-9][a-z0-9._]*$/.test(x.id)) hata('Ürün', `${x.id}: kimlikte yalnızca küçük harf, rakam, nokta ve alt çizgi olabilir.`, 'urunler.json');
    }
    if (proje.urunKodsuz?.length) uyari('Ürün', `Mağazada açılacak ama oyunun kodunda adı geçmeyen ürün: ${proje.urunKodsuz.map(x => x.split('.').at(-1)).join(', ')}. Yazım farkı varsa oyuncu bu ürünü alamaz.`, 'urunler.json');
    if (u && u.some(x => x.tur === 'abonelik') !== Boolean(oyun.ozellikler.abonelik)) hata('Ürün', 'Abonelik bilgisi oyun.json ile urunler.json arasında uyuşmuyor.', 'urunler.json');
  }

  if (oyun.ozellikler.siralama) {
    const l = dosya('oyun-servisleri.json', 'Oyun servisleri', false); let toplam = 0;
    if (!l) uyari('Oyun servisleri', 'oyun-servisleri.json yok; sıralama ve başarımlar araçla kurulamaz.', 'oyun-servisleri.json');
    for (const x of l?.basarimlar ?? []) { toplam += x.puan; if (!(x.puan >= 5 && x.puan <= 100 && x.puan % 5 === 0)) hata('Oyun servisleri', `${x.id}: puan 5 ile 100 arasında ve 5’in katı olmalı.`, 'oyun-servisleri.json'); if (Object.keys(x.ad ?? {}).some(d => !x.aciklama?.[d])) hata('Oyun servisleri', `${x.id}: her dilde açıklama olmalı.`, 'oyun-servisleri.json'); }
    // Araç kimlikleri tek dosyaya koyar; oyun başka dosya beklerse sıralama hiçbir telefonda açılmaz ve bunu ancak paket çıkınca görürsün.
    if (l?.tablolar?.length && secimVar(oyunKaydi) && !proje.tabloOku) hata('Oyun servisleri', 'Oyunun kodu sıralama kimliklerini aracın yazdığı “yayin-kimlikleri” dosyasındaki “tablolar” bölümünden okumuyor. Böyle kalırsa sıralama açılmaz.');
    if (toplam > 1000) hata('Oyun servisleri', `Başarım puanlarının toplamı ${toplam}; en çok 1000 olabilir.`, 'oyun-servisleri.json');
  }

  // Yasal sayfalar ve CSV, bilgiler değiştiyse eskimiş olur
  // Eski düzende, sayfaları elle hazırlanmış oyunlar durdurulmaz.
  const elle = genelMi(oyun) && !secimVar(oyunKaydi) && !existsSync(p('yasal.json')), yasal = elle ? null : dosya('yasal.json', 'Yasal sayfa'), sayfaAdi = id => sayfaListesi(oyun).find(s => s.id === id).ad;
  if (elle) uyari('Yasal sayfa', 'Bu oyunun yasal sayfaları elle hazırlanmış; araç denetleyemiyor. Araçla üretmek için seçimleri kaydet.');
  if (yasal) try {
    for (const [id, html] of Object.entries(sayfalariUret(oyun, yasal))) {
      const yol = p('yasal', id + '.html');
      if (!existsSync(yol)) hata('Yasal sayfa', `${sayfaAdi(id)} üretilmedi. yasal_hazirla aracını çalıştır.`, `yasal/${id}.html`);
      else if (readFileSync(yol, 'utf8') !== html) hata('Yasal sayfa', `${sayfaAdi(id)} eskimiş ya da elle değişmiş. yasal_hazirla aracını yeniden çalıştır.`, `yasal/${id}.html`);
    }
  } catch (h) { hata('Yasal sayfa', h.message, 'yasal.json'); }
  if (android) try {
    const yeni = csvUret(oyun, sablonOku(p())), yol = p('veri-guvenligi.csv');
    if (!existsSync(yol)) hata('Veri güvenliği', 'CSV üretilmedi. yasal_hazirla aracını çalıştır.', 'veri-guvenligi.csv');
    else { const f = fark(readFileSync(yol, 'utf8'), yeni); if (f.length) hata('Veri güvenliği', `CSV oyun bilgisiyle uyuşmuyor (${f.length} cevap farklı). yasal_hazirla aracını yeniden çalıştır.`, 'veri-guvenligi.csv'); }
  } catch (h) { hata('Veri güvenliği', h.message, 'oyun.json'); }

  const form = dosya('formlar.json', 'Formlar');
  for (const [ad, x] of Object.entries(form ?? {})) for (const c of Array.isArray(x) ? x : []) if (!c.kanit?.trim()) hata('Formlar', `${ad}: "${c.soru}" cevabının kanıtı yok.`, 'formlar.json');
  if (!dosya('inceleme.json', 'İnceleme')?.not?.trim()) hata('İnceleme', 'inceleme.json içinde inceleme notu yok.', 'inceleme.json');
  const acik = (dosya('sorular.json', 'Sorular', false) ?? []).filter(s => !String(s.cevap ?? '').trim());
  if (acik.length) hata('Sorular', `${acik.length} soru panelde cevap bekliyor.`, 'sorular.json');
  return bitir(sonuc);
}
function bitir(sonuc) {
  const hatalar = sonuc.filter(s => s.seviye === 'hata').length;
  return { gecti: hatalar === 0, hatalar, uyarilar: sonuc.length - hatalar, sonuc, zaman: new Date().toISOString() };
}
