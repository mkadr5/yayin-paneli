// Oyunun seçimleri: ne isteniyorsa yalnızca onun adımı çıkar. Seçimler yayin/secimler.json içinde durur ve oyun.json'a işlenir.
import { existsSync, statSync } from 'node:fs';
import { ayarlar, kaydet, okuVarsa, oyunlar, oyunlariYaz, paketYolu, yaz } from './ortak.mjs';
import { TANINAN, magazaDilleri } from './diller.mjs';
import { tara } from './proje.mjs';

/** Bütün özellikler isteğe bağlıdır. "ne": bilmeyen birine ne işe yaradığı. "is": seçilirse sahibine düşen elle iş. */
export const OZELLIKLER = [
  { id: 'analiz', grup: 'Ölçme ve bildirim', ad: 'Kullanım istatistiği', teknik: 'Firebase Analytics', ne: 'Kaç kişi oynuyor, hangi bölümde bırakıyor görürsün.', is: 'Firebase’de bir düğmeye basarsın.', firebase: true },
  { id: 'cokme', grup: 'Ölçme ve bildirim', ad: 'Çökme raporu', teknik: 'Crashlytics', ne: 'Oyun birinin telefonunda kapanırsa nedenini görürsün.', is: 'Sana iş düşmez.', firebase: true },
  { id: 'push', grup: 'Ölçme ve bildirim', ad: 'Duyuru bildirimi', teknik: 'Firebase Cloud Messaging', ne: 'Oyunculara istediğin an bildirim gönderirsin.', is: 'Apple’dan bir anahtar indirip Firebase’e yüklersin.', firebase: true },
  { id: 'uzakAyar', grup: 'Ölçme ve bildirim', ad: 'Uzaktan ayar', teknik: 'Remote Config', ne: 'Reklam sıklığı ya da zorluk gibi değerleri güncelleme çıkarmadan değiştirirsin.', is: 'Sana iş düşmez.', firebase: true },
  { id: 'hatirlatma', grup: 'Ölçme ve bildirim', ad: 'Telefonun kendi hatırlatması', teknik: 'Yerel bildirim', ne: '“Canların doldu” gibi hatırlatmalar. Sunucu gerekmez.', is: 'Sana iş düşmez.' },
  { id: 'reklam', grup: 'Para kazanma', ad: 'Reklam', teknik: 'AdMob', ne: 'Oyunda reklam gösterip kazanırsın. Birimleri bir sonraki ekranda seçersin.', is: 'AdMob’da uygulamayı, birimleri ve izin mesajını açarsın.' },
  { id: 'satinAlma', grup: 'Para kazanma', ad: 'Uygulama içi satın alma', teknik: 'IAP', ne: 'Altın paketi ya da “reklamları kaldır” gibi ürünler satarsın.', is: 'Mağazalarda banka ve vergi bilgisi bir kez girilmiş olmalı.' },
  { id: 'abonelik', grup: 'Para kazanma', ad: 'Abonelik', teknik: 'Otomatik yenilenen', ne: 'Her ay ya da yıl yenilenen ödeme.', is: 'İlk aboneliği App Store’da elle gönderirsin.', gerek: ['satinAlma'] },
  { id: 'siralama', grup: 'Oyun servisleri', ad: 'Sıralama ve başarımlar', teknik: 'Game Center, Play Games', ne: 'Oyuncular puanlarını yarıştırır, rozet kazanır.', is: 'Google tarafında birkaç ekran doldurursun; en çok adımı olan özellik budur.' },
  { id: 'girisGoogle', grup: 'Hesap', ad: 'Google ile giriş', teknik: 'Google Sign-In', ne: 'Oyuncu Google hesabıyla girer.', is: 'Firebase’de girişi açar, izin ekranını doldurursun.', firebase: true, hesap: true },
  { id: 'girisApple', grup: 'Hesap', ad: 'Apple ile giriş', teknik: 'Sign in with Apple', ne: 'Oyuncu Apple hesabıyla girer.', is: 'Firebase’de girişi açarsın.', firebase: true, hesap: true },
  { id: 'girisEposta', grup: 'Hesap', ad: 'E-posta ile giriş', teknik: 'Firebase Auth', ne: 'Oyuncu e-posta ve parolayla hesap açar.', is: 'Firebase’de girişi açarsın, mağazalara deneme hesabı verirsin.', firebase: true, hesap: true },
  { id: 'bulutKayit', grup: 'Hesap', ad: 'Buluta kayıt', teknik: 'Cloud Firestore', ne: 'Telefon değişince ilerleme kaybolmaz.', is: 'Firebase’de veritabanını açarsın.', firebase: true, gerekBiri: ['girisGoogle', 'girisApple', 'girisEposta'] },
];
export const REKLAM_TURLERI = [
  { id: 'banner', ad: 'Banner', teknik: 'Banner', ne: 'Ekranın altında duran ince şerit.' },
  { id: 'gecis', ad: 'Geçiş', teknik: 'Interstitial', ne: 'Bölüm aralarında çıkan tam ekran reklam.' },
  { id: 'odullu', ad: 'Ödüllü', teknik: 'Rewarded', ne: 'Oyuncu izlerse ödül alır. En çok kazandıran tür.' },
  { id: 'oduluGecis', ad: 'Ödüllü geçiş', teknik: 'Rewarded interstitial', ne: 'Arada kendiliğinden çıkar, izleyene ödül verir. Öncesinde “geç” seçeneği sunulmalı.' },
  { id: 'acilis', ad: 'Uygulama açıkken', teknik: 'App open', ne: 'Oyuncu oyuna geri dönünce çıkan tam ekran reklam.' },
  { id: 'yerel', ad: 'Yerel gelişmiş', teknik: 'Native advanced', ne: 'Oyunun tasarımına uydurulan reklam.' },
];
const VAR = o => typeof o === 'boolean';
const yol = oyun => paketYolu(oyun, 'secimler.json');
export const secimVar = oyun => Boolean(oyun.klasor) && existsSync(yol(oyun));

/** Sahibinin en son kaydettiği başka oyun: yeni oyun onun düzeniyle başlar. */
export function sonOyun(oyun) { return oyunlar().filter(o => o.id !== oyun.id && o.klasor && secimVar(o)).map(o => ({ o, z: statSync(yol(o)).mtimeMs, s: okuVarsa(yol(o)) })).filter(x => x.s?.tamam).sort((a, b) => b.z - a.z)[0] ?? null; }
/** Kayıtlı seçim yoksa projede bulunanlardan başlangıç değeri çıkarılır. */
export function secimOku(oyun, { bos } = {}) {
  const kayitli = okuVarsa(yol(oyun)), a = ayarlar(), bilgi = okuVarsa(paketYolu(oyun, 'oyun.json'), {}); let p = null, hata = null;
  try { p = tara(oyun.klasor); } catch (h) { hata = h.message; }
  const oz = bilgi.ozellikler ?? Object.fromEntries(Object.keys(p?.ozellikler ?? {}).map(k => [k, true])), adm = okuVarsa(paketYolu(oyun, 'admob.json'), {});
  const eskiBirim = [...new Set(['ios', 'android'].flatMap(x => Object.keys(adm[x] ?? {})))].filter(k => k !== 'uygulama').map(k => ({ id: k, tur: REKLAM_TURLERI.some(t => t.id === k) ? k : 'banner', ad: REKLAM_TURLERI.find(t => t.id === k)?.ad ?? k }));
  const ilk = { surum: 2, tamam: Boolean(bilgi.ozellikler), platform: { ios: true, android: true }, ad: bilgi.ad ?? oyun.ad, magazaAdi: bilgi.magazaAdi ?? oyun.ad, kimlik: bilgi.kimlik ?? oyun.kimlik, kimlikIos: bilgi.kimlikIos ?? oyun.kimlikIos ?? '', slug: bilgi.slug ?? oyun.id.replace(/[^a-z0-9-]/g, ''), tur: bilgi.tur ?? 'oyun',
    diller: bilgi.diller ?? magazaDilleri(a), ozellikler: Object.fromEntries(OZELLIKLER.map(o => [o.id, Boolean(oz[o.id])])), reklamBirimleri: eskiBirim.length ? eskiBirim : ['banner', 'gecis', 'odullu'].map(k => ({ id: k, tur: k, ad: REKLAM_TURLERI.find(t => t.id === k).ad })),
    izinPenceresi: bilgi.izinPenceresi ?? 'dort', acilisLogosu: true, cinHaric: true, yayinSekli: 'elle', fiyat: bilgi.fiyat ?? 0 };
  // Yepyeni oyun: diller, reklam türleri ve yayın kararları son oyundan gelir. Projede bulunan özellikler her zaman önceliklidir.
  const son = !kayitli && !bilgi.ozellikler && !bos ? sonOyun(oyun) : null;
  if (son) { const e = son.s; Object.assign(ilk, { diller: e.diller, reklamBirimleri: e.reklamBirimleri?.length ? e.reklamBirimleri : ilk.reklamBirimleri, platform: e.platform, izinPenceresi: e.izinPenceresi, acilisLogosu: e.acilisLogosu, cinHaric: e.cinHaric, yayinSekli: e.yayinSekli, tur: e.tur, onceki: son.o.ad }); if (!Object.keys(p?.ozellikler ?? {}).length) ilk.ozellikler = { ...ilk.ozellikler, ...e.ozellikler }; }
  return { ...ilk, ...kayitli, ozellikler: { ...ilk.ozellikler, ...kayitli?.ozellikler }, kayitli: Boolean(kayitli), proje: p && { motor: p.motor, ad: p.ad, kimlik: p.kimlik, kimlikIos: p.kimlikIos ?? null, surum: p.surum, bulunan: p.ozellikler }, projeHatasi: hata };
}

/** Seçimlerin kendi içinde ve mağaza kurallarıyla çelişmediği denetlenir. */
export function secimDenetle(s) {
  const h = [], u = [], oz = s.ozellikler ?? {};
  if (!s.platform?.ios && !s.platform?.android) h.push('En az bir platform seç: iPhone ya da Android.');
  if (!s.ad?.trim()) h.push('Oyunun adını yaz.'); if ([...(s.magazaAdi ?? '')].length > 30) h.push('Mağaza adı en çok 30 karakter olabilir.');
  if (!/^[a-zA-Z][\w]*(\.[a-zA-Z][\w]*)+$/.test(s.kimlik ?? '')) h.push('Uygulama kimliği com.firma.oyun biçiminde olmalı.');
  if (s.kimlikIos && !/^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+$/.test(s.kimlikIos)) h.push('iPhone kimliği com.firma.oyun biçiminde olmalı.');
  if (!/^[a-z0-9][a-z0-9-]*$/.test(s.slug ?? '')) h.push('Site adresi parçası yalnızca küçük harf, rakam ve tire olabilir.');
  const yanlis = (s.diller ?? []).filter(d => !TANINAN.includes(d)); if (yanlis.length) h.push(`Dil kodu tanınmıyor: ${yanlis.join(', ')}`); if (!s.diller?.includes('en')) h.push('Dillerin arasında İngilizce olmalı.');
  for (const o of OZELLIKLER) if (oz[o.id]) { const eksik = (o.gerek ?? []).filter(k => !oz[k]); if (eksik.length) h.push(`“${o.ad}” için önce “${OZELLIKLER.find(x => x.id === eksik[0]).ad}” seçilmeli.`); if (o.gerekBiri && !o.gerekBiri.some(k => oz[k])) h.push(`“${o.ad}” için bir giriş yöntemi seç.`); }
  // Apple 4.8: başka bir firmanın girişi varsa Apple girişi (ya da eşdeğeri) de olmalı.
  if (s.platform?.ios && oz.girisGoogle && !oz.girisApple) h.push('Google ile giriş varsa Apple, iPhone’da Apple ile girişi de istiyor. İkisini birlikte seç.');
  if (oz.reklam && !(s.reklamBirimleri ?? []).length) h.push('Reklam seçili ama hiç reklam birimi yok. Birim ekle ya da reklamı kapat.');
  const gorulen = new Set(); for (const b of s.reklamBirimleri ?? []) { if (!/^[a-z][a-zA-Z0-9_]{0,30}$/.test(b.id ?? '') || b.id === 'uygulama') h.push(`Reklam birimi kimliği geçersiz: ${b.id || '(boş)'}`); if (gorulen.has(b.id)) h.push(`İki reklam biriminin kimliği aynı: ${b.id}`); gorulen.add(b.id); if (!REKLAM_TURLERI.some(t => t.id === b.tur)) h.push(`Reklam türü tanınmıyor: ${b.tur}`); }
  if (oz.girisGoogle || oz.girisApple || oz.girisEposta) u.push('Girişli uygulamada iki mağaza da oyunun içinden hesap silmeyi istiyor. Google ayrıca siteden silme sayfası istiyor; araç bu sayfayı da hazırlatır.');
  if (oz.abonelik) u.push('Abonelikte Kullanım Koşulları bağlantısı açıklamada ve satın alma ekranında olmazsa Apple reddeder. Araç açıklamaya kendisi ekler.');
  if (!oz.cokme) u.push('Çökme raporu kapalı. Oyuncularda bir hata olursa nedenini göremezsin.');
  if (s.izinPenceresi === 'yok' && (oz.reklam || oz.analiz)) u.push('Türkiye izin penceresi kapalı. Reklam ya da istatistik varken KVKK için önerilmez.');
  return { hatalar: h, uyarilar: u };
}

/** Motorun kullandığı özellik bayrakları. */
export function bayraklar(s, eski = {}) {
  const oz = s.ozellikler, tur = s.reklamBirimleri ?? [], hesap = ['girisGoogle', 'girisApple', 'girisEposta'].some(k => oz[k]);
  const b = { ...eski, ...Object.fromEntries(OZELLIKLER.map(o => [o.id, Boolean(oz[o.id])])), odullu: Boolean(oz.reklam && tur.some(b => ['odullu', 'oduluGecis'].includes(b.tur))), hesap };
  b.surum ??= false; b.seviyeli ??= s.tur === 'oyun'; b.reklamKaldirma = Boolean(oz.reklam && oz.satinAlma && (eski.reklamKaldirma ?? true)); return b;
}
export const firebaseGerek = oz => OZELLIKLER.some(o => o.firebase && oz[o.id]);

/** AdMob ekranından yeni birim ekler ya da kaldırır; adı koddaki adla aynı kalsın diye türden üretilir. */
export function birimDegistir(oyun, { ekle, sil }) {
  const s = secimOku(oyun), l = s.reklamBirimleri.filter(b => b.id !== sil), t = REKLAM_TURLERI.find(x => x.id === ekle); if (ekle && !t) throw new Error('Reklam türü tanınmıyor.');
  if (t) { let k = t.id, n = 2; while (l.some(b => b.id === k)) k = `${t.id}_${n++}`; l.push({ id: k, tur: t.id, ad: n > 2 ? `${t.ad} ${n - 1}` : t.ad }); }
  return secimKaydet(oyun, { reklamBirimleri: l, ozellikler: { ...s.ozellikler, reklam: s.ozellikler.reklam || Boolean(t) } });
}
export function secimKaydet(oyun, g) {
  const eskiKayit = okuVarsa(yol(oyun), {}), t = x => String(x ?? '').trim(), s = { ...secimOku(oyun), ...g };
  const temiz = { surum: 2, tamam: Boolean(g.tamam ?? eskiKayit.tamam), platform: { ios: Boolean(s.platform?.ios), android: Boolean(s.platform?.android) }, ad: t(s.ad), magazaAdi: t(s.magazaAdi) || t(s.ad).slice(0, 30), kimlik: t(s.kimlik), kimlikIos: t(s.kimlikIos), slug: t(s.slug).toLowerCase(), tur: s.tur === 'uygulama' ? 'uygulama' : 'oyun',
    diller: [...new Set(s.diller ?? [])], ozellikler: Object.fromEntries(OZELLIKLER.map(o => [o.id, Boolean(s.ozellikler?.[o.id])])), reklamBirimleri: (s.reklamBirimleri ?? []).map(b => ({ id: t(b.id), tur: t(b.tur), ad: t(b.ad) || t(b.id) })), izinPenceresi: ['dort', 'tek', 'yok'].includes(s.izinPenceresi) ? s.izinPenceresi : 'dort', acilisLogosu: s.acilisLogosu !== false, cinHaric: s.cinHaric !== false, yayinSekli: s.yayinSekli === 'otomatik' ? 'otomatik' : 'elle', fiyat: Math.max(0, Number(s.fiyat) || 0) };
  if (temiz.kimlikIos === temiz.kimlik) temiz.kimlikIos = '';
  const d = secimDenetle(temiz); if (temiz.tamam && d.hatalar.length) throw new Error(d.hatalar.join('\n'));
  yaz(yol(oyun), temiz);
  if (temiz.tamam) {
    const by = paketYolu(oyun, 'oyun.json'), b = okuVarsa(by, {}); let motor = b.motor; try { motor = tara(oyun.klasor).motor; } catch { /* kontrol ekranı söyler */ }
    const { kimlikIos: _, ...kalan } = b, yeni = { ...kalan, ad: temiz.ad, magazaAdi: temiz.magazaAdi, kimlik: temiz.kimlik, ...(temiz.kimlikIos ? { kimlikIos: temiz.kimlikIos } : {}), slug: temiz.slug, tur: temiz.tur, motor, renkler: b.renkler ?? ['#1666c0', '#ffcc00'], diller: temiz.diller, izinPenceresi: temiz.izinPenceresi, platform: temiz.platform, firebase: firebaseGerek(temiz.ozellikler), ozellikler: bayraklar(temiz, b.ozellikler), reklamBirimleri: temiz.reklamBirimleri, fiyat: temiz.fiyat, cinHaric: temiz.cinHaric, yayinSekli: temiz.yayinSekli };
    if (yeni.ozellikler.hesap) yeni.hesap = { zorunlu: false, silmeAdresi: `${ayarlar().site}/${temiz.slug}/delete-account`, ...b.hesap, yontemler: [temiz.ozellikler.girisEposta && 'sifre', (temiz.ozellikler.girisGoogle || temiz.ozellikler.girisApple) && 'oauth'].filter(Boolean) }; else delete yeni.hesap;
    yaz(by, yeni);
    const liste = oyunlar(), o = liste.find(x => x.id === oyun.id); if (o) { o.ad = temiz.ad; o.kimlik = temiz.kimlik; if (temiz.kimlikIos) o.kimlikIos = temiz.kimlikIos; else delete o.kimlikIos; oyunlariYaz(liste); }
  }
  kaydet(oyun, 'Seçimler kaydedildi'); return { secim: secimOku({ ...oyun, ad: temiz.ad, kimlik: temiz.kimlik }), ...d };
}
