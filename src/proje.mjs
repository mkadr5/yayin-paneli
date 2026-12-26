// Unity ya da Flutter projesini okur: kimlik, sürüm, SDK'lar, izinler. Her bulgunun yanında kanıtı olan dosya durur.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, extname, join, relative } from 'node:path';
import { ayarlar, ev } from './ortak.mjs';

const KOD = new Set(['.cs', '.java', '.kt', '.mm', '.m', '.h', '.swift', '.dart', '.gradle', '.kts', '.plist', '.xml', '.json', '.entitlements']);
const ATLA = new Set(['node_modules', '.git', 'Library', 'Temp', 'Logs', 'Builds', 'build', 'Pods', '.dart_tool', '.gradle', 'GoogleMobileAds', 'Firebase', 'ExternalDependencyManager', 'GeneratedLocalRepo', 'TextMesh Pro', '.symlinks', 'ephemeral', 'l10n', 'Tests', 'test', 'integration_test']);
export const GIZLI = /(^|\/)(\.env.*|key\.properties|.*\.(p8|p12|jks|keystore|mobileprovision)|.*service.?account.*\.json|google-services\.json|GoogleService-Info\.plist)$/i;

const metin = yol => existsSync(yol) ? readFileSync(yol, 'utf8') : '';

export function* gez(klasor, derin = 0) {
  if (derin > 14 || !existsSync(klasor)) return;
  for (const e of readdirSync(klasor, { withFileTypes: true })) {
    const yol = join(klasor, e.name);
    if (e.isDirectory()) { if (!ATLA.has(e.name) && !e.name.endsWith('.androidlib')) yield* gez(yol, derin + 1); }
    else if (e.isFile() && KOD.has(extname(e.name)) && !GIZLI.test(yol) && statSync(yol).size < 400000) yield yol;
  }
}

export function motor(kok) {
  if (existsSync(join(kok, 'ProjectSettings', 'ProjectSettings.asset'))) return 'unity';
  if (/^\s*flutter:/m.test(metin(join(kok, 'pubspec.yaml')))) return 'flutter';
  return null;
}

const UNITY = { analiz: 'com.google.firebase.analytics', cokme: 'com.google.firebase.crashlytics', push: 'com.google.firebase.messaging', uzakAyar: 'com.google.firebase.remote-config', reklam: 'com.google.ads.mobile', satinAlma: 'com.unity.purchasing', hatirlatma: 'com.unity.mobile.notifications', siralama: 'com.google.play.games' };
// Aynı SDK'lar .unitypackage ile kurulunca manifest'te değil Assets içinde durur.
const F = 'Assets/Firebase/Plugins/Firebase.', UNITY_DOSYA = { reklam: 'Assets/GoogleMobileAds', siralama: 'Assets/GooglePlayGames', analiz: F + 'Analytics.dll', cokme: F + 'Crashlytics.dll', push: F + 'Messaging.dll', uzakAyar: F + 'RemoteConfig.dll' };
const FLUTTER = { analiz: ['firebase_analytics'], cokme: ['firebase_crashlytics'], push: ['firebase_messaging'], uzakAyar: ['firebase_remote_config'], reklam: ['google_mobile_ads'], satinAlma: ['in_app_purchase', 'purchases_flutter', 'adapty_flutter'], hatirlatma: ['flutter_local_notifications', 'awesome_notifications'], siralama: ['games_services'], hesap: ['google_sign_in', 'sign_in_with_apple', 'firebase_auth'] };
// Paket olarak değil, elle yazılmış kodla eklenenler.
const KODDA = { siralama: /GKLocalPlayer|PlayGamesPlatform|PlayGames\.|GamesSignInClient/, hatirlatma: /UNCalendarNotificationTrigger|UNTimeIntervalNotificationTrigger|AlarmManager/, odullu: /RewardedAd\b|RewardedInterstitialAd/, hesap: /ASAuthorizationAppleIDProvider|FirebaseAuth\./ };

/** Kodda hangi AdMob biçimleri kullanılıyor (tür kimlikleri secim.mjs ile aynı). */
const REKLAM_KODU = { banner: /\b(BannerView|BannerAd|AdaptiveBanner\w*)\b/, gecis: /\bInterstitialAd\b/, odullu: /\bRewardedAd\b/, oduluGecis: /\bRewardedInterstitialAd\b/, acilis: /\bAppOpenAd\b/, yerel: /\bNative(Overlay)?Ad\b/ };
export const OZELLIK_ADI = { analiz: 'Firebase Analytics', cokme: 'Crashlytics', push: 'Push bildirim', uzakAyar: 'Remote Config', reklam: 'AdMob', odullu: 'Ödüllü reklam', satinAlma: 'Uygulama içi satın alma', hatirlatma: 'Cihaz içi hatırlatma', siralama: 'Game Center / Play Games', hesap: 'Oyuncu hesabı' };

export function tara(klasor) {
  const kok = ev(klasor);
  if (!existsSync(kok)) throw new Error(`Klasör bulunamadı: ${klasor}`);
  const tur = motor(kok);
  if (!tur) throw new Error('Bu klasör bir Unity ya da Flutter projesinin kökü değil.');
  const b = { motor: tur, ad: basename(kok), kimlik: null, surum: null, build: null, hedefApi: null, ozellikler: {}, uyarilar: [], izinler: [], siteBaglanti: [], reklamKodda: {} };
  const bul = (ad, kanit, kesin = true) => { b.ozellikler[ad] ??= { kanit, kesin }; };

  if (tur === 'unity') {
    const ayar = metin(join(kok, 'ProjectSettings/ProjectSettings.asset')), paket = metin(join(kok, 'Packages/manifest.json'));
    const al = d => ayar.match(d)?.[1]?.trim() ?? null;
    b.ad = al(/^\s*productName: (.+)$/m) ?? b.ad; b.kimlik = al(/applicationIdentifier:[\s\S]*?Android: (\S+)/); b.kimlikIos = al(/applicationIdentifier:[\s\S]*?iPhone: (\S+)/);
    b.surum = al(/^\s*bundleVersion: (.+)$/m); b.build = al(/AndroidBundleVersionCode: (\d+)/); b.hedefApi = Number(al(/AndroidTargetSdkVersion: (\d+)/)) || null;
    let bagimlilik = {}; try { bagimlilik = JSON.parse(paket).dependencies ?? {}; } catch { b.uyarilar.push('Packages/manifest.json okunamadı.'); }
    for (const [ad, p] of Object.entries(UNITY)) if (bagimlilik[p]) bul(ad, `Packages/manifest.json: ${p}`);
    for (const [ad, y] of Object.entries(UNITY_DOSYA)) if (existsSync(join(kok, y))) bul(ad, y);
    if (/ca-app-pub-3940256099942544/.test(metin(join(kok, 'Assets/GoogleMobileAds/Resources/GoogleMobileAdsSettings.asset')))) b.uyarilar.push('AdMob ayarında Google’ın test kimliği var. Yayından önce gerçek uygulama kimliği girilmeli.');
  } else {
    const pub = metin(join(kok, 'pubspec.yaml')), gradle = ['android/app/build.gradle.kts', 'android/app/build.gradle'].map(y => metin(join(kok, y))).join('\n');
    const bag = new Set([...pub.matchAll(/^ {2}([a-z0-9_]+):/gm)].map(m => m[1]));
    b.ad = pub.match(/^name: (\S+)/m)?.[1] ?? b.ad; [b.surum, b.build] = (pub.match(/^version: (\S+)/m)?.[1] ?? '').split('+');
    b.kimlik = gradle.match(/applicationId\s*=?\s*["']([^"']+)/)?.[1] ?? null; b.hedefApi = Number(gradle.match(/targetSdk(?:Version)?\s*=?\s*(\d+)/)?.[1]) || null;
    // Projede widget gibi eklentilerin de kimliği var; ana uygulamanınki en kısa olandır.
    b.kimlikIos = [...metin(join(kok, 'ios/Runner.xcodeproj/project.pbxproj')).matchAll(/PRODUCT_BUNDLE_IDENTIFIER = "?([\w.-]+)"?;/g)].map(m => m[1]).sort((x, y) => x.length - y.length)[0] ?? null;
    for (const [ad, p] of Object.entries(FLUTTER)) { const var_ = p.find(x => bag.has(x)); if (var_) bul(ad, `pubspec.yaml: ${var_}`); }
    const plist = metin(join(kok, 'ios/Runner/Info.plist'));
    if (b.ozellikler.reklam) {
      if (!/SKAdNetworkIdentifier/.test(plist)) b.uyarilar.push('ios/Runner/Info.plist içinde SKAdNetwork kimlikleri yok; iOS reklam ölçümü eksik kalabilir.');
      if (!/GADApplicationIdentifier/.test(plist)) b.uyarilar.push('ios/Runner/Info.plist içinde AdMob uygulama kimliği yok.');
      if (!/NSUserTrackingUsageDescription/.test(plist)) b.uyarilar.push('ios/Runner/Info.plist içinde takip izni metni yok.');
    }
  }
  let urunler = []; try { urunler = JSON.parse(metin(join(kok, 'yayin/urunler.json')) || '[]').map(x => String(x.id ?? '')).filter(Boolean); } catch { /* bozuk dosyayı kontrol söyler */ }
  const urunYok = new Set(urunler), izin = new Set(), alan = String(ayarlar().site ?? '').replace(/^https?:\/\//, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), baglanti = alan ? new RegExp(`(?:https?://)?(?:www\\.)?${alan}/([\\w.-]+)[\\w./-]*`, 'gi') : null;
  for (const alt of tur === 'unity' ? ['Assets'] : ['lib', 'ios/Runner', 'android/app/src/main'])
    for (const yol of gez(join(kok, alt))) {
      const m = readFileSync(yol, 'utf8'), kisa = relative(kok, yol);
      for (const [ad, desen] of Object.entries(KODDA)) if (!b.ozellikler[ad]) { const yer = m.search(desen); if (yer >= 0) bul(ad, `${kisa}:${m.slice(0, yer).split('\n').length}`, ad === 'odullu'); }
      if (basename(yol) === 'AndroidManifest.xml') for (const x of m.matchAll(/<uses-permission[^>]*android:name="android\.permission\.(\w+)"/g)) izin.add(x[1]);
      if (!b.tabloOku && !/yayin[-_]kimlikleri/.test(basename(yol)) && /\btablolar\b/.test(m)) b.tabloOku = kisa;
      for (const [t, d] of Object.entries(REKLAM_KODU)) if (!b.reklamKodda[t] && d.test(m)) b.reklamKodda[t] = kisa;
      for (const u of urunYok) if (m.includes(u) || new RegExp(`["'\`.]${u.split('.').at(-1).replace(/\W/g, '\\$&')}["'\`]`).test(m)) urunYok.delete(u);
      if (baglanti) for (const x of m.matchAll(baglanti)) b.siteBaglanti.push({ adres: x[0], ad: x[1], yer: `${kisa}:${m.slice(0, x.index).split('\n').length}` });
      if (/"testMode"\s*:\s*true/.test(m) && /ad-?units/i.test(basename(yol))) b.uyarilar.push(`${kisa}: reklamlar test modunda.`);
    }
  b.izinler = [...izin].sort(); b.urunKodsuz = [...urunYok];
  return b;
}
