// "Hazır mı?" listesi: yayına çıkmadan önce olması gereken her belge ve daha önce canımızı yakan her tuzak, tek tek.
// Kontrol ekranı bunu gösterir; hiçbir satır birinin sözüyle değil, dosyanın, kodun ya da sitenin kendisiyle yeşile döner.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { KOK, VERI, ayarlar, ev, kaydet, okuVarsa, paketYolu, yaz } from './ortak.mjs';
import { KURAL, gorselHatasi, kontrolEt, pngBilgi } from './kontrol.mjs';
import { OZELLIK_ADI, gez, motor, tara } from './proje.mjs';
import { KIMLIK_DOSYASI } from './kimlik.mjs';
import { OZELLIKLER, REKLAM_TURLERI, secimOku, secimVar } from './secim.mjs';
import { sayfaListesi } from './yasal.mjs';
import { ayarDurumu } from './anahtarlar.mjs';
import { yapilanlar } from './yapildi.mjs';

const metin = yol => existsSync(yol) ? readFileSync(yol, 'utf8') : '';
const DESEN = { ump: /ConsentInformation|ConsentForm|UserMessagingPlatform/, att: /ATTrackingStatusBinding|ATTrackingManager|AppTrackingTransparency|requestTrackingAuthorization/i, takipMetni: /NSUserTrackingUsageDescription/, geriYukle: /RestoreTransactions|RestorePurchases|restorePurchases|restoreTransactions/, hesapSil: /DeleteAccount|deleteAccount|HesabiSil|hesabiSil|\.DeleteAsync\(|currentUser!?\??\.delete\(/, kimlikDosyasi: /yayin-kimlikleri|yayinKimlikleri/, yonetReklam: /ShowPrivacyOptionsForm|showPrivacyOptionsForm/, bulut: /FirebaseFirestore|cloud_firestore/, girisGoogle: /GoogleSignIn|GoogleAuthProvider|google_sign_in/, girisApple: /SignInWithApple|ASAuthorizationAppleIDProvider|AppleAuthManager|sign_in_with_apple/i, girisEposta: /EmailAndPassword|EmailAuthProvider/i };
export function kodTara(kok) {
  const s = {}, tur = motor(kok);
  for (const alt of tur === 'unity' ? ['Assets'] : ['lib', 'ios/Runner', 'android/app/src/main']) for (const yol of gez(join(kok, alt))) { if (Object.keys(s).length === Object.keys(DESEN).length) return s; const m = readFileSync(yol, 'utf8'); for (const [k, d] of Object.entries(DESEN)) if (!s[k] && d.test(m)) s[k] = relative(kok, yol); }
  if (tur === 'unity' && /userTrackingUsageDescription: \S/i.test(metin(join(kok, 'Assets/GoogleMobileAds/Resources/GoogleMobileAdsSettings.asset')))) s.takipMetni ??= 'GoogleMobileAdsSettings.asset';
  return s;
}
/** Simgeye dokununca ilk görünen ekran: motorun boş ekranı mı, oyunun logosu mu? */
export function acilisLogosu(kok) {
  const eksik = [];
  if (motor(kok) === 'unity') {
    const a = metin(join(kok, 'ProjectSettings/ProjectSettings.asset')), dolu = ad => new RegExp(`^\\s*${ad}: \\{fileID: (?!0\\})`, 'm').test(a);
    if (!(/iOSLaunchScreenType: [1-9]/.test(a) && dolu('iOSLaunchScreenPortrait')) && !/iOSLaunchScreenCustomStoryboardPath: \S/.test(a)) eksik.push('iPhone');
    if (!dolu('androidSplashScreen')) eksik.push('Android');
  } else {
    const i = join(kok, 'ios/Runner/Assets.xcassets/LaunchImage.imageset'), png = existsSync(i) ? readdirSync(i).filter(f => /\.png$/.test(f)) : []; if (!png.some(f => statSync(join(i, f)).size > 400)) eksik.push('iPhone');
    if (!['drawable', 'drawable-v21'].some(d => /<bitmap|@mipmap\/|@drawable\//.test(metin(join(kok, `android/app/src/main/res/${d}/launch_background.xml`)).replace(/<!--[\s\S]*?-->/g, '')))) eksik.push('Android');
  }
  return eksik;
}

const BAGLANTI = { en: ['Privacy Policy', 'Terms of Use'], tr: ['Gizlilik Politikası', 'Kullanım Koşulları'], de: ['Datenschutz', 'Nutzungsbedingungen'], fr: ['Confidentialité', 'Conditions d’utilisation'], es: ['Privacidad', 'Condiciones de uso'], it: ['Privacy', 'Condizioni d’uso'], pt: ['Privacidade', 'Termos de uso'], ru: ['Конфиденциальность', 'Условия использования'], ja: ['プライバシーポリシー', '利用規約'], ko: ['개인정보 처리방침', '이용약관'], ar: ['سياسة الخصوصية', 'شروط الاستخدام'], 'zh-Hans': ['隐私政策', '使用条款'], 'zh-Hant': ['隱私權政策', '使用條款'], nl: ['Privacybeleid', 'Gebruiksvoorwaarden'], pl: ['Polityka prywatności', 'Warunki użytkowania'], id: ['Kebijakan Privasi', 'Ketentuan Penggunaan'], hi: ['गोपनीयता नीति', 'उपयोग की शर्तें'], uk: ['Політика конфіденційності', 'Умови використання'], vi: ['Chính sách quyền riêng tư', 'Điều khoản sử dụng'], th: ['นโยบายความเป็นส่วนตัว', 'ข้อกำหนดการใช้งาน'], sv: ['Integritetspolicy', 'Användarvillkor'] };
const adresler = bilgi => ['privacy', 'terms'].map(s => `${ayarlar().site}/${bilgi.slug}/${s}`);
/** Açıklamasında gizlilik ya da koşullar bağlantısı olmayan diller. */
export function baglantisiz(oyun, bilgi) {
  const magazalar = [bilgi.platform?.ios !== false && 'apple', bilgi.platform?.android !== false && 'google'].filter(Boolean), a = adresler(bilgi);
  return (bilgi.diller ?? []).filter(d => { const m = okuVarsa(paketYolu(oyun, `metinler/${d}.json`)); return m && magazalar.some(x => m[x]?.aciklama && a.some(y => !m[x].aciklama.includes(y))); });
}
export function baglantiEkle(oyun) {
  const bilgi = okuVarsa(paketYolu(oyun, 'oyun.json')); if (!bilgi) throw new Error('Önce seçimleri tamamla.'); const a = adresler(bilgi), degisen = [];
  for (const d of baglantisiz(oyun, bilgi)) {
    const y = paketYolu(oyun, `metinler/${d}.json`), m = okuVarsa(y), ad = BAGLANTI[d] ?? BAGLANTI.en;
    for (const x of ['apple', 'google']) if (m[x]?.aciklama) { const ek = a.map((u, i) => m[x].aciklama.includes(u) ? null : `${ad[i]}: ${u}`).filter(Boolean).join('\n'); if (!ek) continue; const yeni = `${m[x].aciklama.trimEnd()}\n\n${ek}`; if ([...yeni].length > KURAL.metin[x].aciklama) throw new Error(`${d} açıklaması bağlantılarla birlikte ${KURAL.metin[x].aciklama} karakteri geçiyor. Biraz kısalt, sonra yeniden dene.`); m[x].aciklama = yeni; }
    yaz(y, m); degisen.push(d);
  }
  kaydet(oyun, 'Açıklamalara gizlilik ve koşullar bağlantısı eklendi', degisen.join(', ')); return { degisen };
}

/** Apple yaş formunun zorunlu soruları (App Store Connect API 4.5). Biri eksikse mağaza sayfası yazılırken hata verir; önceden söylenir. */
export const YAS_ALANLARI = ['alcoholTobaccoOrDrugUseOrReferences', 'contests', 'gamblingSimulated', 'gunsOrOtherWeapons', 'medicalOrTreatmentInformation', 'profanityOrCrudeHumor', 'sexualContentGraphicAndNudity', 'sexualContentOrNudity', 'horrorOrFearThemes', 'matureOrSuggestiveThemes', 'violenceCartoonOrFantasy', 'violenceRealisticProlongedGraphicOrSadistic', 'violenceRealistic', 'gambling', 'healthOrWellnessTopics', 'lootBox', 'messagingAndChat', 'socialMedia', 'sharedLocation', 'datingAndRelationships', 'parentalControls', 'ageAssurance', 'unrestrictedWebAccess', 'userGeneratedContent', 'advertising'];
const GRUP = [['metin', 'Mağaza metinleri'], ['gorsel', 'Mağaza görselleri'], ['oyun', 'Oyunun kendisi'], ['reklam', 'Reklam'], ['satin', 'Satın alma'], ['servis', 'Sıralama ve başarımlar'], ['hesap', 'Oyuncu hesabı'], ['yasal', 'Yasal sayfalar'], ['form', 'Mağaza formları'], ['anahtar', 'Hesapların ve bilgisayarın']];

export function hazirMi(oyun) {
  const satirlar = [], k = kontrolEt(oyun), ek = (grup, ad, durum, not = '', coz = null, neden = '') => satirlar.push({ grup, ad, durum, not, coz, neden });
  const bilgi = okuVarsa(paketYolu(oyun, 'oyun.json')); let p; try { p = tara(oyun.klasor); } catch (h) { return { kontrol: k, gruplar: [], eksik: 1, dikkat: 0, tamam: 0, hata: h.message }; }
  const PROMPT = { tur: 'prompt' }, KIL = id => ({ tur: 'kilavuz', hedef: id }), kok = ev(oyun.klasor), oz = bilgi?.ozellikler ?? {}, yapildi = yapilanlar(oyun.id), secim = secimOku(oyun), yeni = secimVar(oyun);
  const ios = secim.platform.ios, android = secim.platform.android, hatalar = (alan, dosya) => k.sonuc.filter(s => s.alan === alan && (!dosya || (typeof dosya === 'string' ? s.dosya?.startsWith(dosya) : dosya.test(s.mesaj)))), kural = (grup, ad, l, coz = PROMPT, neden) => { const h = l.filter(s => s.seviye === 'hata'), u = l.filter(s => s.seviye !== 'hata'), m = (h.length ? h : u); ek(grup, ad, h.length ? 'eksik' : u.length ? 'dikkat' : 'tamam', m.length ? m[0].mesaj + (m.length > 1 ? ` (ve ${m.length - 1} benzeri)` : '') : '', m.length ? coz : null, neden); };
  if (!bilgi) { ek('oyun', 'Seçimler', 'eksik', 'Önce ilk bölümde oyunun seçimlerini tamamla.', { tur: 'sekme', hedef: 'sec' }); return bitir(); }
  const kod = kodTara(kok);

  // Metinler
  const m = hatalar('Mağaza metni'); kural('metin', `${bilgi.diller.length} dilde ad, açıklama ve anahtar kelimeler`, m);
  const bos = baglantisiz(oyun, bilgi); if (bilgi.diller.some(d => existsSync(paketYolu(oyun, `metinler/${d}.json`)))) ek('metin', 'Açıklamalarda gizlilik ve koşullar bağlantısı', bos.length ? 'eksik' : 'tamam', bos.length ? `Eksik diller: ${bos.join(', ')}` : '', bos.length ? { tur: 'duzelt', hedef: 'baglanti', ad: 'Hepsine ekle' } : null, 'Abonelik satan uygulamada bağlantı yoksa Apple reddeder; diğerlerinde de iyi bir alışkanlıktır.');

  // Görseller
  for (const [kl, g] of Object.entries(KURAL.gorsel)) if (kl.startsWith('apple') ? ios : android) { const l = hatalar('Görsel', `gorseller/${kl}`), n = existsSync(paketYolu(oyun, 'gorseller', kl)) ? readdirSync(paketYolu(oyun, 'gorseller', kl)).filter(f => /\.(png|jpe?g)$/i.test(f)).length : 0; kural('gorsel', `${g.ad} ekran görüntüleri${n ? ` (${n})` : ''}`, l, { tur: 'vitrin' }); }
  const tek = (f, ad, zorunlu, neden, coz = { tur: 'vitrin' }) => { const y = paketYolu(oyun, 'gorseller', f), var_ = existsSync(y), h = var_ ? gorselHatasi(f, pngBilgi(y)) : null; ek('gorsel', ad, h ? 'eksik' : var_ ? 'tamam' : zorunlu ? 'eksik' : 'dikkat', h ?? (var_ ? '' : zorunlu ? 'Henüz yok' : 'İsteğe bağlı; eklersen mağazada daha iyi görünür'), var_ && !h ? null : coz, neden); };
  if (android) { tek('google-ikon.png', 'Google Play simgesi (512x512)', true); tek('google-one-cikan.png', 'Google Play öne çıkan görsel (1024x500)', true); }
  if (ios) { tek('apple-vitrin/apple-header.png', 'App Store başlık görseli (3840x1646)', false, 'Mağaza sayfasının en üstünde görünür. Araç yükler.'); tek('apple-vitrin/apple-search.png', 'App Store arama görseli (1920x1280 ve üstü)', false, 'Arama sonuçlarında görünür. Araç yükler.'); }
  if (oz.satinAlma && ios) tek('satin-alma.png', 'Satın alma ekranının görüntüsü', true, 'Apple ürünleri bu görüntüyle inceliyor.', PROMPT);

  // Oyunun kendisi
  kural('oyun', 'Kimlik, sürüm ve temel bilgiler', [...hatalar('Oyun bilgisi').filter(s => !/projede izi bulunamadı|projede (var|olabilir)/.test(s.mesaj)), ...hatalar('Build'), ...hatalar('Proje')]);
  for (const o of OZELLIKLER) if (oz[o.id]) { const izi = p.ozellikler[o.id] ?? ({ girisGoogle: kod.girisGoogle, girisApple: kod.girisApple, girisEposta: kod.girisEposta, bulutKayit: kod.bulut }[o.id] && { kanit: kod[o.id === 'bulutKayit' ? 'bulut' : o.id] }), aranir = o.id in OZELLIK_ADI || ['girisGoogle', 'girisApple', 'girisEposta', 'bulutKayit'].includes(o.id); if (aranir) ek('oyun', `${o.ad} koda eklenmiş`, izi ? 'tamam' : 'eksik', izi ? izi.kanit : `${o.teknik} oyunun kodunda bulunamadı`, izi ? null : PROMPT); }
  const fazla = hatalar('Oyun bilgisi', /projede (var|olabilir)/); if (fazla.length) kural('oyun', 'Kodda olup seçimlerde olmayan özellik yok', fazla, { tur: 'sekme', hedef: 'sec' });
  if (secim.acilisLogosu) { const e = acilisLogosu(kok); ek('oyun', 'Açılışta kendi logon görünüyor', e.length ? (yeni ? 'eksik' : 'dikkat') : 'tamam', e.length ? `${e.join(' ve ')}: simgeye dokununca motorun boş ekranı çıkıyor` : '', e.length ? PROMPT : null, 'Simgeye dokunduktan sonra oyun yüklenene kadar görünen ilk ekran.'); }
  if (p.motor === 'unity' && android) { const a = metin(join(kok, 'ProjectSettings/ProjectSettings.asset')), mimari = Number(a.match(/AndroidTargetArchitectures: (\d+)/)?.[1] ?? 0); if (mimari) ek('oyun', 'Android 64 bit desteği', mimari & 2 ? 'tamam' : 'eksik', mimari & 2 ? '' : 'Player Settings içinde ARM64 kapalı; Google Play kabul etmez', mimari & 2 ? null : PROMPT); }
  if ((oz.analiz || oz.cokme || oz.reklam) && bilgi.izinPenceresi !== 'yok') kural('oyun', 'Türkiye izin penceresi (KVKK)', hatalar('Açılış penceresi'));

  // Reklam
  if (oz.reklam) {
    const adm = okuVarsa(paketYolu(oyun, 'admob.json'), {}), birim = secim.reklamBirimleri, yok = [ios && 'ios', android && 'android'].filter(Boolean).flatMap(x => ['uygulama', ...birim.map(b => b.id)].filter(b => !adm[x]?.[b]).map(b => `${x === 'ios' ? 'iOS' : 'Android'} ${b === 'uygulama' ? 'uygulama kimliği' : birim.find(y => y.id === b).ad}`));
    kural('reklam', 'Oyundaki reklam türleri panelde var', hatalar('Reklam'), { tur: 'kilavuz', hedef: 'admob-uygulama', ad: 'Birim ekle' });
    ek('reklam', 'AdMob kimlikleri', yok.length ? 'eksik' : 'tamam', yok.length ? `Eksik: ${yok.slice(0, 4).join(', ')}${yok.length > 4 ? ` ve ${yok.length - 4} tane daha` : ''}` : `${birim.length} birim, ${ios && android ? 'iki platform' : 'bir platform'}`, yok.length ? KIL('admob-uygulama') : null);
    if (yeni) { ek('reklam', 'Kod kimlikleri araçtan okuyor', kod.kimlikDosyasi ? 'tamam' : 'eksik', kod.kimlikDosyasi ?? `Kodda ${KIMLIK_DOSYASI[p.motor]} okunmuyor; gerçek reklamlar gelmez`, kod.kimlikDosyasi ? null : PROMPT); }
    ek('reklam', 'Reklam izin formu kodda', kod.ump ? 'tamam' : 'eksik', kod.ump ?? 'Google’ın izin formu (UMP) bulunamadı; reklam başlamaz', kod.ump ? null : PROMPT);
    ek('reklam', 'AdMob’da izin mesajı bu oyunu kapsıyor', yapildi['admob-izin'] ? 'tamam' : 'eksik', yapildi['admob-izin'] ? 'Yaptığını söyledin' : 'Mesaj oyunu kapsamazsa reklam hiçbir ülkede başlamaz', yapildi['admob-izin'] ? null : KIL('admob-izin'));
    if (ios) ek('reklam', 'iPhone takip izni ve metni', kod.att && kod.takipMetni ? 'tamam' : 'eksik', kod.att && kod.takipMetni ? '' : !kod.att ? 'Takip izni kodda bulunamadı' : 'Takip izninin açıklama metni yok; Apple reddeder', kod.att && kod.takipMetni ? null : PROMPT);
    const appads = yapildi['admob-appads']; ek('reklam', 'app-ads.txt sitede', appads ? 'tamam' : 'eksik', appads ? 'Sitede doğrulandı' : 'Reklam gelirinin düşmemesi için sitende bir satır olmalı', appads ? null : KIL('admob-appads'));
  }
  // Satın alma
  if (oz.satinAlma) { kural('satin', 'Ürünler, fiyatlar ve çevirileri', hatalar('Ürün')); ek('satin', '“Satın alımları geri yükle” düğmesi', kod.geriYukle ? 'tamam' : 'eksik', kod.geriYukle ?? 'Kodda bulunamadı; Apple reddeder', kod.geriYukle ? null : PROMPT); }
  // Oyun servisleri
  if (oz.siralama) {
    kural('servis', 'Tablolar ve başarımlar', hatalar('Oyun servisleri')); const l = okuVarsa(paketYolu(oyun, 'oyun-servisleri.json'), {}), yok = (l.basarimlar ?? []).filter(b => !existsSync(paketYolu(oyun, `gorseller/basarim/${b.id}.png`)));
    if (l.basarimlar?.length) ek('servis', `Başarım görselleri (${l.basarimlar.length - yok.length}/${l.basarimlar.length})`, yok.length ? 'eksik' : 'tamam', yok.length ? `Eksik: ${yok.slice(0, 5).map(b => b.id).join(', ')}` : '', yok.length ? PROMPT : null);
  }
  // Hesap
  if (oz.hesap) {
    ek('hesap', 'Oyunun içinden hesap silme', kod.hesapSil ? 'tamam' : 'eksik', kod.hesapSil ?? 'Kodda bulunamadı; iki mağaza da istiyor', kod.hesapSil ? null : PROMPT);
    if (ios && (oz.girisGoogle || kod.girisGoogle)) ek('hesap', 'Google girişinin yanında Apple girişi', kod.girisApple ? 'tamam' : 'eksik', kod.girisApple ? '' : 'Apple, başka firmanın girişi varsa bunu da istiyor', kod.girisApple ? null : PROMPT);
    if (oz.girisEposta) ek('hesap', 'İnceleme için deneme hesabı', yapildi['hesap-deneme'] ? 'tamam' : 'eksik', yapildi['hesap-deneme'] ? '' : 'İnceleyenler oyuna girebilmeli', yapildi['hesap-deneme'] ? null : KIL('hesap-deneme'));
  }
  // Yasal
  const sayfalar = sayfaListesi(bilgi), site = okuVarsa(join(VERI, 'site.json'), {})[oyun.id]?.sayfalar ?? {}, y = hatalar('Yasal sayfa');
  kural('yasal', `${sayfalar.length} yasal sayfa hazırlandı`, y, y.some(s => /üretilmedi|eskimiş/.test(s.mesaj)) ? { tur: 'duzelt', hedef: 'yasal', ad: 'Üret' } : PROMPT);
  const guncel = sayfalar.filter(s => site[s.id]?.durum === 'ayni'); ek('yasal', 'Sayfalar sitende açılıyor ve güncel', guncel.length === sayfalar.length ? 'tamam' : 'eksik', guncel.length === sayfalar.length ? '' : `Güncel olmayan: ${sayfalar.filter(s => !guncel.includes(s)).map(s => s.ad).join(', ')}`, guncel.length === sayfalar.length ? null : KIL('yasal-site'), 'Mağazalar bu adresleri açıp bakıyor.');
  if (android) kural('yasal', 'Google Play veri güvenliği dosyası', hatalar('Veri güvenliği'), { tur: 'duzelt', hedef: 'yasal', ad: 'Üret' });
  // Formlar
  const f = okuVarsa(paketYolu(oyun, 'formlar.json'), {}); kural('form', 'Gizlilik ve yaş formu cevapları', hatalar('Formlar'));
  if (ios) { ek('form', 'Şifreleme cevabı', typeof f.sifreleme === 'boolean' ? 'tamam' : 'eksik', typeof f.sifreleme === 'boolean' ? '' : 'formlar.json içinde yok', typeof f.sifreleme === 'boolean' ? null : PROMPT); const yas = YAS_ALANLARI.filter(k => f.appleYas?.[k] == null); ek('form', 'App Store yaş formu', yas.length ? 'eksik' : 'tamam', !f.appleYas ? 'formlar.json içinde appleYas yok' : yas.length ? `Cevabı olmayan sorular: ${yas.join(', ')} (formlar.json, appleYas)` : '', yas.length ? PROMPT : null, 'Apple tek bir cevap eksik olsa bile formu kabul etmiyor.'); }
  kural('form', 'İnceleme ekibine not', hatalar('İnceleme')); const i = ayarlar().inceleme ?? {}, tam = i.ad && i.soyad && i.telefon; ek('form', 'İnceleme için adın ve telefonun', tam ? 'tamam' : 'eksik', tam ? '' : 'Ayarlar ekranında boş', tam ? null : { tur: 'ayarlar' });
  const soru = (okuVarsa(paketYolu(oyun, 'sorular.json'), [])).filter(s => !String(s.cevap ?? '').trim()).length; if (soru) ek('form', 'Sana sorulan sorular', 'eksik', `${soru} soru cevap bekliyor`, { tur: 'sorular' });
  // Anahtarlar
  { const a = ayarlar(), o = okuVarsa(join(KOK, 'ayarlar.ornek.json'), {}), l = [['yayinci', 'yayıncı adı'], ['eposta', 'destek e-postası'], ['site', 'site adresi']].filter(([x]) => !a[x] || a[x] === o[x]).map(x => x[1]); ek('anahtar', 'Yayıncı adın, e-postan ve siten', l.length ? 'eksik' : 'tamam', l.length ? `Ayarlar’da hâlâ örnek duruyor: ${l.join(', ')}. Yasal sayfalara ve mağazaya bu yazılır` : '', l.length ? { tur: 'ayarlar' } : null); }
  const d = ayarDurumu().durum; if (ios) { const h = ['appleAnahtar', 'appleAnahtarKimligi', 'appleIssuer'].find(x => !d[x].tamam); ek('anahtar', 'App Store bağlantısı', h ? 'eksik' : 'tamam', h ? d[h].not : '', h ? KIL('hesap-apple-anahtar') : null); }
  if (ios && oz.push) { const h = ['apnsAnahtar', 'apnsAnahtarKimligi'].find(x => !d[x].tamam); ek('anahtar', 'iPhone bildirim anahtarı', h ? 'eksik' : 'tamam', h ? d[h].not : '', h ? KIL('hesap-apns') : null, 'Olmazsa iPhone’a duyuru gitmez.'); }
  if (android) ek('anahtar', 'Google Play bağlantısı', d.googleServisHesabi.tamam ? 'tamam' : 'eksik', d.googleServisHesabi.tamam ? '' : d.googleServisHesabi.not, d.googleServisHesabi.tamam ? null : KIL('hesap-google-anahtar'));
  const o = okuVarsa(join(VERI, 'ortam.json')); if (o) { const b = o.liste.filter(x => !x.tamam && !x.istegeBagli && !['apple-anahtar', 'google-anahtar'].includes(x.id) && (ios || !['xcode', 'sertifika'].includes(x.id)) && (android || x.id !== 'java')); ek('anahtar', 'Bilgisayarda gereken programlar', b.length ? 'eksik' : 'tamam', b.map(x => x.ad).join(', '), b.length ? { tur: 'ortam' } : null); } else ek('anahtar', 'Bilgisayarda gereken programlar', 'dikkat', 'Henüz denetlenmedi', { tur: 'ortam' });
  return bitir();

  function bitir() {
    const say = x => satirlar.filter(s => s.durum === x).length, ARAC = ['admob-uygulama', 'admob-izin', 'admob-appads']; for (const s of satirlar) if (s.durum === 'eksik' && ARAC.includes(s.coz?.hedef)) s.arac = true;
    return { kontrol: k, gruplar: GRUP.map(([id, ad]) => ({ id, ad, satirlar: satirlar.filter(s => s.grup === id) })).filter(g => g.satirlar.length), eksik: say('eksik'), aracIsi: satirlar.filter(s => s.arac).length, dikkat: say('dikkat'), tamam: say('tamam'), kodIsi: satirlar.filter(s => s.durum === 'eksik' && s.coz?.tur === 'prompt') };
  }
}

/** Eksikleri kapatmak için VS Code'daki Claude'a (ya da başka bir yardımcıya) yapıştırılacak kısa istek. */
export function duzeltmePromptu(oyun, hata) {
  const h = hazirMi(oyun), l = h.kodIsi, k = h.kontrol.sonuc.filter(s => s.seviye === 'hata' && s.alan !== 'Sorular').slice(0, 40);
  return [`${oyun.ad} oyununun yayın hazırlığında şu eksikler kaldı. Yalnızca bunları düzelt, başka davranışı değiştirme.`, hata && `## Son hata\n\`\`\`\n${String(hata).slice(-6000)}\n\`\`\`\nÖnce nedenini bul, sonra düzelt.`, l.length && `## Eksikler\n${l.map(s => `- ${s.ad}: ${s.not}`).join('\n')}`, k.length && `## Kontrolün verdiği hatalar\n${k.map(s => `- ${s.alan}: ${s.mesaj}${s.dosya ? ` (yayin/${s.dosya})` : ''}`).join('\n')}`,
    '## Kurallar\n- `yayin/secimler.json` sahibinin seçimleridir; değiştirme, orada kapalı olan özelliği ekleme.\n- Anahtar dosyalarını (`key.properties`, `*.jks`, `*.p8`, `.env`) açma. Mağazaya bağlanma, build alma, commit ve push yapma.\n- Bitince `kontrol_et` aracını (yoksa aşağıdaki komutu) çalıştır; hata kalmayana kadar düzelt.', `\`\`\`\nnode ${JSON.stringify(join(KOK, 'src', 'cli.mjs'))} kontrol ${oyun.id}\n\`\`\``].filter(Boolean).join('\n\n');
}
export const TUR_ADI = id => REKLAM_TURLERI.find(t => t.id === id)?.ad ?? id;
