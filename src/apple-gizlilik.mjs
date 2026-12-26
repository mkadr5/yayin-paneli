// App Store gizlilik cevapları tahminle yazılmaz: oyunun içine giren paketlerin kendi beyan dosyalarından (PrivacyInfo.xcprivacy) çıkarılır.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { VERI, ev, okuVarsa, paketYolu, yaz } from './ortak.mjs';
import { komut } from './komut.mjs';

/** Küçük plist okuyucu; bize gereken türler: dict, array, string, true, false, integer. */
export function plistOku(xml) {
  const p = [...xml.replace(/<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<!--[\s\S]*?-->/g, '').matchAll(/<(\/?)(\w+)[^>]*?(\/?)>([^<]*)/g)].map(m => ({ kapa: m[1] === '/', ad: m[2], bos: m[3] === '/', yazi: m[4] })); let i = 0;
  const deger = () => { const e = p[i++]; if (!e) return null; if (e.ad === 'plist') return deger(); if (e.ad === 'true' || e.ad === 'false') { if (!e.bos) i++; return e.ad === 'true'; } if (e.bos) return e.ad === 'array' ? [] : e.ad === 'dict' ? {} : '';
    if (e.ad === 'array') { const l = []; while (p[i] && !(p[i].kapa && p[i].ad === 'array')) l.push(deger()); i++; return l; }
    if (e.ad === 'dict') { const o = {}; while (p[i] && !(p[i].kapa && p[i].ad === 'dict')) { const k = p[i].yazi.trim(); i += 2; o[k] = deger(); } i++; return o; }
    i++; return e.yazi.trim(); };
  return deger();
}
const OZEL = { UserID: 'User ID', DeviceID: 'Device ID', PhotosorVideos: 'Photos or Videos', EmailsOrTextMessages: 'Emails or Text Messages', OtherDataTypes: 'Other Data Types' }, ayir = x => OZEL[x] ?? x.replace(/([a-z])([A-Z])/g, '$1 $2');
const AMAC = { ThirdPartyAdvertising: 'Third-Party Advertising', DeveloperAdvertising: 'Developer’s Advertising or Marketing', Analytics: 'Analytics', ProductPersonalization: 'Product Personalization', AppFunctionality: 'App Functionality', Other: 'Other Purposes' };
function* bul(k, derin = 0) { if (derin > 12 || !existsSync(k)) return; for (const e of readdirSync(k, { withFileTypes: true })) { const y = join(k, e.name); if (e.isDirectory()) { if (!/tvos|macos|maccatalyst|simulator|watchos|xros|visionos|^Tests?$|Example/i.test(e.name)) yield* bul(y, derin + 1); } else if (e.name === 'PrivacyInfo.xcprivacy') yield y; } }
// Firebase deposu kullanılmayan modülleri de indirir; yalnızca seçilen özelliklerinkiler sayılır.
const MODUL = [[/Firestore|leveldb|grpc|abseil|absl|openssl/i, 'bulutKayit'], [/Crashlytics/i, 'cokme'], [/FirebaseMessaging/i, 'push'], [/RemoteConfig|ABTesting/i, 'uzakAyar'], [/FirebaseAuth\b|RecaptchaInterop|GTMAppAuth|GoogleSignIn/i, 'hesap'], [/InAppMessaging|FirebasePerformance|FirebaseStorage|FirebaseDatabase|FirebaseFunctions|AppCheck|AppDistribution|FirebaseAI|VertexAI|DataConnect/i, 'yok'], [/GoogleMobileAds|UserMessagingPlatform/i, 'reklam']];
const kaynakAdi = y => [[/GoogleMobileAds/, 'Google AdMob'], [/UserMessagingPlatform/, 'Google UMP'], [/Crashlytics/, 'Crashlytics'], [/FirebaseMessaging/, 'Firebase Messaging'], [/RemoteConfig/, 'Remote Config'], [/FirebaseAnalytics|GoogleAppMeasurement/, 'Firebase Analytics'], [/FirebaseAuth/, 'Firebase Auth'], [/[Ff]irebase/, 'Firebase'], [/GoogleDataTransport|GoogleUtilities|PromisesObjC|nanopb/, 'Firebase'], [/UnityFramework/, 'Unity ve eklentileri']].find(([d]) => d.test(y))?.[1] ?? 'Oyunun kendisi';

export async function gizlilikCikar(oyun, { arsiv, build, calistir = komut } = {}) {
  const kok = ev(oyun.klasor), oz = okuVarsa(paketYolu(oyun, 'oyun.json'), {}).ozellikler ?? {}, hepsi = new Map();
  const yollar = [...(arsiv ? bul(join(arsiv, 'Products')) : []), ...bul(join(VERI, 'xcode', oyun.id, 'SourcePackages')), ...bul(join(kok, 'Builds/yayin/ios/Pods')), ...bul(join(kok, 'ios/Pods'))].filter(y => { const m = MODUL.find(([d]) => d.test(y.replace(VERI, ''))); return !m || oz[m[1]]; });
  for (const y of yollar) {
    let v; try { const h = readFileSync(y); v = h.toString('latin1', 0, 6) === 'bplist' ? JSON.parse(await calistir('plutil', ['-convert', 'json', '-o', '-', y], { sessiz: true })) : plistOku(h.toString('utf8')); } catch { continue; }
    for (const t of v?.NSPrivacyCollectedDataTypes ?? []) {
      const ad = ayir(String(t.NSPrivacyCollectedDataType ?? '').replace('NSPrivacyCollectedDataType', '')); if (!ad) continue; const k = hepsi.get(ad) ?? { ad, amaclar: new Set(), bagli: false, takip: false, kaynak: new Set() };
      for (const a of t.NSPrivacyCollectedDataTypePurposes ?? []) { const x = String(a).replace('NSPrivacyCollectedDataTypePurpose', ''); k.amaclar.add(AMAC[x] ?? ayir(x)); } k.bagli ||= t.NSPrivacyCollectedDataTypeLinked === true; k.takip ||= t.NSPrivacyCollectedDataTypeTracking === true; k.kaynak.add(kaynakAdi(y)); hepsi.set(ad, k);
    }
  }
  if (!hepsi.size) return null;
  const elle = (ad, amac, kaynak) => { const k = hepsi.get(ad) ?? { ad, amaclar: new Set(), bagli: false, takip: false, kaynak: new Set() }; k.amaclar.add(amac); k.bagli = true; k.kaynak.add(kaynak); hepsi.set(ad, k); };
  if (oz.hesap) { elle('Email Address', 'App Functionality', 'Oyuncu hesabı'); elle('User ID', 'App Functionality', 'Oyuncu hesabı'); } if (oz.bulutKayit) elle('Gameplay Content', 'App Functionality', 'Buluta kayıt');
  const s = { build: build ?? null, zaman: new Date().toISOString(), turler: [...hepsi.values()].map(k => ({ ad: k.ad, amaclar: [...k.amaclar], bagli: k.bagli, takip: k.takip, kaynak: [...k.kaynak] })) };
  yaz(paketYolu(oyun, 'apple-gizlilik.json'), s); return s;
}
