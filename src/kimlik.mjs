// Dış servis kimliklerini (AdMob, Play Games, Game Center) oyuna yerleştirir. Kod bunları tek dosyadan okur;
// kimlikler sonradan gelince yapay zekâya geri dönmek gerekmez.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ev, okuVarsa, paketYolu, yaz } from './ortak.mjs';
import { motor } from './proje.mjs';
import { secimVar } from './secim.mjs';

export const KIMLIK_DOSYASI = { unity: 'Assets/Resources/yayin-kimlikleri.json', flutter: 'lib/yayin_kimlikleri.g.dart' };

export function kimlikIcerigi(oyun) {
  const admob = okuVarsa(paketYolu(oyun, 'admob.json'), {}), servis = okuVarsa(paketYolu(oyun, 'oyun-servisleri-kimlikleri.json'), {}), proje = String(okuVarsa(paketYolu(oyun, 'oyun-servisleri.json'), {}).playProje ?? '').trim();
  const duz = (g, m) => Object.fromEntries(Object.entries(g ?? {}).map(([k, v]) => [k, v[m]]).filter(([, v]) => v));
  return { admob: { ios: admob.ios ?? {}, android: admob.android ?? {} }, tablolar: { ios: duz(servis.tablolar, 'apple'), android: duz(servis.tablolar, 'google') }, basarimlar: { ios: duz(servis.basarimlar, 'apple'), android: duz(servis.basarimlar, 'google') }, playGames: { android: proje ? { proje } : {} } };
}
const degistir = (yol, is, liste, kisa) => { if (!existsSync(yol)) return; const eski = readFileSync(yol, 'utf8'), yeni = is(eski); if (yeni !== eski) { yaz(yol, yeni); liste.push(kisa); } };

/** Değişen dosyaların adını döner. Eski düzende hazırlanmış oyuna (secimler.json yoksa) dokunmaz. */
export function kimlikleriYaz(oyun) {
  if (!oyun.klasor || !secimVar(oyun)) return [];
  const kok = ev(oyun.klasor), m = motor(kok), icerik = kimlikIcerigi(oyun), y = KIMLIK_DOSYASI[m], degisen = []; if (!m) return [];
  if (!Object.values(icerik).some(g => Object.values(g).some(x => Object.keys(x).length))) return [];
  const metin = m === 'unity' ? JSON.stringify(icerik, null, 2) + '\n' : `// yayin-paneli üretir; elle değiştirme.\nconst yayinKimlikleri = <String, Map<String, Map<String, String>>>${JSON.stringify(icerik, null, 2).replace(/\$/g, '\\$')};\n`;
  if (!existsSync(join(kok, y)) || readFileSync(join(kok, y), 'utf8') !== metin) { yaz(join(kok, y), metin); degisen.push(y); }
  const ios = icerik.admob.ios.uygulama, and = icerik.admob.android.uygulama, UYG = 'ca-app-pub-\\d{16}~\\d+';
  if (m === 'unity') degistir(join(kok, 'Assets/GoogleMobileAds/Resources/GoogleMobileAdsSettings.asset'), s => { if (and) s = s.replace(/^(\s*adMobAndroidAppId:).*$/m, `$1 ${and}`); if (ios) s = s.replace(/^(\s*adMobIOSAppId:).*$/m, `$1 ${ios}`); return s; }, degisen, 'GoogleMobileAdsSettings.asset');
  else {
    if (and) degistir(join(kok, 'android/app/src/main/AndroidManifest.xml'), s => s.replace(new RegExp(`(com\\.google\\.android\\.gms\\.ads\\.APPLICATION_ID"[^>]*?android:value=")${UYG}`), `$1${and}`), degisen, 'AndroidManifest.xml');
    if (ios) degistir(join(kok, 'ios/Runner/Info.plist'), s => s.replace(new RegExp(`(<key>GADApplicationIdentifier</key>\\s*<string>)${UYG}`), `$1${ios}`), degisen, 'Info.plist');
  }
  return degisen;
}
