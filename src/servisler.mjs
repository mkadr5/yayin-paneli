// Bir kez yapılan kurulum: Firebase projesi ve ayar dosyaları, Bundle ID, yetkiler, imza profili, Android imza anahtarı.
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { VERI, ayarlar, ev, maskele, okuVarsa, yaz } from './ortak.mjs';
import { il } from './baglanti.mjs';
import { komut } from './komut.mjs';
import { motor } from './proje.mjs';

const YETKI = [['push', 'PUSH_NOTIFICATIONS', 'bildirim'], ['siralama', 'GAME_CENTER', 'Game Center'], ['girisApple', 'APPLE_ID_AUTH', 'Apple ile giriş']];

/** iOS kimliğini, yetkilerini ve App Store profilini hazır eder. Profilin adını döner. */
export async function appleProfil(b, kimlik, ad, yetkiler = []) {
  let k = (await b.hepsi(`v1/bundleIds?filter[identifier]=${encodeURIComponent(kimlik)}&limit=200`)).find(x => x.attributes.identifier === kimlik);
  k ??= (await b.yaz('POST', 'v1/bundleIds', { data: { type: 'bundleIds', attributes: { identifier: kimlik, name: ad.replace(/[^\w ]/g, ''), platform: 'IOS' } } }, `Apple Bundle ID açılacak: ${kimlik}`)).data;
  // Takım kimliği her Bundle ID kaydında yazar; sahibine sormaya gerek kalmaz.
  if (/^[A-Z0-9]{10}$/.test(k.attributes.seedId ?? '')) yaz(join(VERI, 'apple-takim.json'), { id: k.attributes.seedId });
  const var_ = new Set((await b.hepsi(`v1/bundleIds/${k.id}/bundleIdCapabilities`)).map(c => c.attributes.capabilityType)); let degisti = false;
  for (const [, tur, adi] of yetkiler) if (!var_.has(tur)) { degisti = true; await b.yaz('POST', 'v1/bundleIdCapabilities', { data: { type: 'bundleIdCapabilities', attributes: { capabilityType: tur }, relationships: { bundleId: il('bundleIds', k.id) } } }, `${kimlik}: ${adi} yetkisi açılacak`); }
  const profilAdi = `${kimlik} App Store`, hepsi = (await b.hepsi('v1/profiles?filter[profileType]=IOS_APP_STORE&include=bundleId&limit=200')).filter(p => p.relationships?.bundleId?.data?.id === k.id);
  let p = !degisti && hepsi.find(x => x.attributes.profileState === 'ACTIVE' && Date.parse(x.attributes.expirationDate) > Date.now() + 864e5);
  if (!p) {
    const sertifika = (await b.hepsi('v1/certificates?limit=200')).filter(c => ['DISTRIBUTION', 'IOS_DISTRIBUTION'].includes(c.attributes.certificateType) && Date.parse(c.attributes.expirationDate) > Date.now()).map(c => ({ type: 'certificates', id: c.id }));
    if (!sertifika.length) throw new Error('Apple hesabında geçerli bir dağıtım sertifikası yok. Xcode > Settings > Accounts > Manage Certificates içinden "Apple Distribution" oluştur.');
    // Başka araçların profiline dokunulmaz; yalnızca bu aracın aynı adlı eski profili yenilenir.
    for (const x of hepsi.filter(x => x.attributes.name === profilAdi)) await b.yaz('DELETE', `v1/profiles/${x.id}`);
    p = (await b.yaz('POST', 'v1/profiles', { data: { type: 'profiles', attributes: { name: profilAdi, profileType: 'IOS_APP_STORE' }, relationships: { bundleId: il('bundleIds', k.id), certificates: { data: sertifika } } } }, `App Store imza profili ${hepsi.length ? 'yenilenecek' : 'oluşturulacak'}: ${kimlik}`)).data;
  }
  if (!b.kuru) yaz(join(homedir(), 'Library/Developer/Xcode/UserData/Provisioning Profiles', p.attributes.uuid + '.mobileprovision'), Buffer.from(p.attributes.profileContent, 'base64'));
  return p.attributes.name ?? profilAdi;
}

const json = m => { try { return JSON.parse(m.slice(m.indexOf('{'))); } catch { return {}; } };
const LISTE = join(VERI, 'firebase-projeler.json');
/** Son görülen Firebase projeleri; panelde seçim listesi olur. */
export const firebaseProjeleri = () => okuVarsa(LISTE, []);
/** CLI asıl nedeni yalnızca kendi günlüğüne yazıyor. */
const firebaseNedeni = h => { const y = join(VERI, 'firebase-debug.log'); const n = existsSync(y) ? [...readFileSync(y, 'utf8').matchAll(/FirebaseError: (.+)/g)].at(-1)?.[1] : null; return maskele(n ?? h.message); };
async function firebase(b, { oyun, bilgi, paket, calistir, firebaseProje }) {
  mkdirSync(VERI, { recursive: true });
  const fire = async (...a) => { rmSync(join(VERI, 'firebase-debug.log'), { force: true }); return json(await calistir('firebase', [...a, '--json'], { sessiz: true, sinir: 300000, yer: VERI })); };
  if (firebaseProje && !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(firebaseProje)) throw new Error('Firebase proje kimliği geçersiz. Örnek: oyunum-studyo');
  let projeler; try { projeler = (await fire('projects:list')).result ?? []; } catch (h) { return b.sana(`Firebase aracı çalışmadı. Terminal'de "npm install -g firebase-tools" ve "firebase login" çalıştır, sonra yeniden dene. (${h.message.split('\n')[0]})`); }
  yaz(LISTE, projeler.map(p => ({ id: p.projectId, ad: p.displayName })));
  const kok = ev(oyun.klasor), unity = motor(kok) === 'unity', dosyalar_ = [['ANDROID', '--package-name', bilgi.kimlik, unity ? 'Assets/google-services.json' : 'android/app/google-services.json'], ['IOS', '--bundle-id', bilgi.kimlikIos ?? bilgi.kimlik, unity ? 'Assets/GoogleService-Info.plist' : 'ios/Runner/GoogleService-Info.plist']];
  const dosyalar = dosyalar_.filter(([t]) => bilgi.platform?.[t === 'IOS' ? 'ios' : 'android'] !== false);
  const kayit = join(paket, 'firebase.json'), mevcut = existsSync(join(kok, dosyalar[0][3])) ? JSON.parse(readFileSync(join(kok, dosyalar[0][3]), 'utf8')).project_info?.project_id : null;
  const proje = mevcut ?? firebaseProje ?? okuVarsa(kayit, {}).proje ?? bilgi.firebaseProje ?? `${bilgi.slug}-${ayarlar().yayinci?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'app'}`.slice(0, 30);
  if (!projeler.some(p => p.projectId === proje)) {
    if (mevcut) throw new Error(`Oyun ${mevcut} Firebase projesini kullanıyor ama terminalde açık Firebase hesabı bu projeyi görmüyor. "firebase login" ile doğru hesaba geç.`);
    // Listeden ya da elle verilen kimlik Google Cloud'da zaten var demektir; yalnızca Firebase eklenir.
    const ekle = proje === firebaseProje; b.planla(ekle ? `Var olan Google Cloud projesine Firebase eklenecek: ${proje}` : `Firebase projesi açılacak: ${proje}`);
    if (!b.kuru) {
      b.de(`Firebase projesi ${ekle ? 'hazırlanıyor' : 'açılıyor'}: ${proje}`);
      try { await (ekle ? fire('projects:addfirebase', proje) : fire('projects:create', proje, '--display-name', oyun.ad)); }
      catch (h) { const n = firebaseNedeni(h); throw new Error(/project quota/i.test(n) ? `Google hesabının proje hakkı dolu, yeni Firebase projesi açılamadı. İki yol var: "Firebase projesi" kutusundan kullanmadığın bir projeyi seç ya da Google'dan ek hak iste (https://support.google.com/code/contact/project_quota_increase, genelde 2 iş günü). Projelerin: ${projeler.map(p => p.projectId).join(', ')}` : `Firebase: ${n}`); }
      yaz(kayit, { proje });
    }
  }
  if (!mevcut && projeler.some(p => p.projectId === proje) && !existsSync(join(kok, dosyalar[0][3]))) { b.planla(`Var olan Firebase projesi kullanılacak: ${proje}`); if (!b.kuru) yaz(kayit, { proje }); }
  const acik = projeler.some(p => p.projectId === proje) || !b.kuru;
  for (const [tur, bayrak, kimlik, hedef] of dosyalar) {
    // Uygulama kimliği değişmişse eldeki dosya eski kimliğe aittir; aynı projeden yenisi alınır.
    const varMi = existsSync(join(kok, hedef)); if (varMi && ['"' + kimlik + '"', '>' + kimlik + '<'].some(m => readFileSync(join(kok, hedef), 'utf8').includes(m))) continue;
    b.planla(`Firebase ${tur === 'IOS' ? 'iOS' : 'Android'} ayar dosyası ${varMi ? `yeni kimlikle (${kimlik}) yenilenecek` : 'projeye konacak'}: ${hedef}`); if (b.kuru || !acik) continue;
    const bul = async () => ((await fire('apps:list', tur, '--project', proje)).result ?? []).find(a => (a.packageName ?? a.bundleId ?? a.namespace) === kimlik);
    let a = await bul(); if (!a) { await fire('apps:create', tur, oyun.ad, bayrak, kimlik, '--project', proje); a = await bul(); }
    if (!a) throw new Error(`Firebase ${tur} uygulaması açılamadı.`);
    yaz(join(kok, hedef), (await fire('apps:sdkconfig', tur, a.appId, '--project', proje)).result.fileContents); b.de(`${hedef} yazıldı`);
  }
  // CLI ile açılan projede Google Analytics kapalı gelir; “Google Cloud” adımı onu API ile açar.
  if (bilgi.ozellikler.push !== false) b.sana('iPhone bildirimleri için APNs anahtarını (.p8) Firebase’e bir kez yükle; bunun API’si yok. Yaptıysan gerek yok.', `https://console.firebase.google.com/project/${proje}/settings/cloudmessaging`, 'firebase-apns');
}

export const anahtarDosyasi = oyun => {
  if (oyun.androidAnahtar) return ev(oyun.androidAnahtar);
  const f = join(ev(oyun.klasor), 'android', 'key.properties');
  return existsSync(f) ? f : join(ev(ayarlar().androidAnahtarKlasoru ?? '~/Documents/Yayin'), oyun.id, 'key.properties');
};
async function imzaAnahtari(b, { oyun, magazaVar, calistir }) {
  const yol = anahtarDosyasi(oyun), depo = join(dirname(yol), `${oyun.id}-upload.jks`);
  if (existsSync(yol)) return;
  // Play yeni anahtarla imzalanan güncellemeyi kabul etmez; mağazada sürümü olan oyuna yeni anahtar üretilmez.
  if (magazaVar) return b.sana(`Android imza bilgisi bulunamadı (${yol}). Oyun Play'de olduğu için yeni anahtar üretilmedi. Var olan key.properties dosyasının yerini panelde bu oyunun Araçlar bölümünde göster.`);
  b.planla(`Android imza anahtarı üretilecek: ${depo}`); if (b.kuru) return;
  if (existsSync(depo)) throw new Error(`${depo} var ama yanında key.properties yok. Üzerine yazılmadı.`);
  const parola = randomBytes(18).toString('base64url'); mkdirSync(dirname(yol), { recursive: true, mode: 0o700 });
  await calistir('keytool', ['-genkeypair', '-keystore', depo, '-storetype', 'PKCS12', '-alias', 'upload', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000', '-storepass:env', 'YENI_PAROLA', '-keypass:env', 'YENI_PAROLA', '-dname', `CN=${(ayarlar().yayinci ?? 'App').replace(/[,=+"\\<>;]/g, '')}`], { sessiz: true, ortam: { YENI_PAROLA: parola } });
  yaz(yol, `storePassword=${parola}\nkeyPassword=${parola}\nkeyAlias=upload\nstoreFile=${depo}\n`); chmodSync(yol, 0o600); chmodSync(depo, 0o600);
  b.sana(`Yeni Android imza anahtarının yedeğini al: ${dirname(yol)}. Kaybolursa Google'dan sıfırlama istemen gerekir.`);
}

export async function servisleriKur(b, { oyun, bilgi, paket, firebaseProje, calistir = komut }) {
  // Firebase sahibinin standart kurulumu: SDK oyuna daha eklenmemiş olsa da proje ve ayar dosyaları önceden hazırlanır.
  const fb = bilgi.firebase !== false; let fbHata = null;
  // Firebase takılsa da Apple ve Android tarafı kurulur; hata sonda söylenir.
  if (fb) try { await firebase(b, { oyun, bilgi, paket, calistir, firebaseProje }); } catch (h) { if (b.kuru) throw h; fbHata = h; b.de('Firebase HATA: ' + h.message); }
  const ios = bilgi.platform?.ios !== false, android = bilgi.platform?.android !== false, secimli = Boolean(bilgi.platform);
  if (ios) await appleProfil(b, bilgi.kimlikIos ?? bilgi.kimlik, oyun.ad, YETKI.filter(([k]) => bilgi.ozellikler[k] || (fb && k === 'push' && !secimli)));
  if (bilgi.ozellikler.hesap && !secimli) b.sana('Hesaplı uygulama: Apple ile giriş ve alan adı bağlantısı kullanıyorsan yetkisini Apple Developer sayfasından kendin aç.', 'https://developer.apple.com/account/resources/identifiers/list');
  const kimlik = bilgi.kimlikIos ?? bilgi.kimlik, u = !ios || (await b.hepsi(`v1/apps?filter[bundleId]=${encodeURIComponent(kimlik)}&limit=200`)).find(x => x.attributes.bundleId === kimlik);
  if (!u) b.sana(`App Store Connect'te uygulamayı aç (Apple API ile açtırmıyor): Apps, +, ad "${bilgi.magazaAdi}", Bundle ID ${kimlik}, SKU ${bilgi.slug}.`, 'https://appstoreconnect.apple.com/apps', 'apple-kayit');
  const play = !android || await b.play('GET', `${bilgi.kimlik}/tracks/internal/releases`).then(() => true, h => { if (h.durum === 404) return false; if (h.durum === 403) return null; throw h; });
  if (play === null) b.sana('Play Console bu uygulama için servis hesabına izin vermiyor. Users and permissions bölümünden bu uygulamaya erişim ver, sonra yeniden çalıştır.', 'https://play.google.com/console', 'hesap-google-anahtar');
  if (play === false) b.sana(`Play Console'da uygulamayı aç (Google API ile açtırmıyor) ve ilk .aab dosyasını Dahili test'e elle yükle. Dosyayı "Android build" işi hazırlar; sonrakileri araç gönderir.`, 'https://play.google.com/console', 'play-ilk-yukleme');
  if (android) await imzaAnahtari(b, { oyun, magazaVar: play !== false, calistir });
  if (bilgi.ozellikler.reklam && !okuVarsa(join(paket, 'admob.json'))) b.sana('AdMob’da uygulamayı ve birimleri aç, kimlikleri paneldeki AdMob sekmesine yapıştır.', 'https://apps.admob.com', 'admob-uygulama');
  if (fbHata) throw fbHata;
}
