// Bilgisayar hazır mı? Kurulu olmayan her şey için ne yapılacağı da söylenir.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { VERI, ayarlar, ayarlariYaz, ev, okuVarsa, oyunlar, yaz } from './ortak.mjs';
import { ayarDurumu } from './anahtarlar.mjs';
import { komut } from './komut.mjs';
import { motor } from './proje.mjs';

const KAYIT = join(VERI, 'ortam.json');
export const ortamKaydi = () => okuVarsa(KAYIT, null);
const dene = async (is) => { try { return { tamam: true, not: await is() }; } catch (h) { return { tamam: false, not: h.message.split('\n')[0].slice(0, 200) }; } };

export async function ortamDenetle(calistir = komut) {
  const c = (ad, ...a) => calistir(ad, a, { sessiz: true, sinir: 40000 }), liste = oyunlar().filter(o => o.klasor && existsSync(ev(o.klasor))), motorlar = new Set(liste.map(o => { try { return motor(ev(o.klasor)); } catch { return null; } })), oz = liste.map(o => okuVarsa(join(ev(o.klasor), 'yayin/oyun.json'), {}));
  const mac = process.platform === 'darwin', firebase = !oz.length || oz.some(o => o.firebase !== false), d = ayarDurumu().durum, k = [];
  const ekle = async (id, ad, neden, coz, is, ek = {}) => k.push({ id, ad, neden, coz, ...ek, ...(await dene(is)) });
  await ekle('node', 'Node.js', 'Aracın kendisi bununla çalışır.', 'nodejs.org adresinden LTS sürümünü kur.', async () => process.version);
  await ekle('xcode', 'Xcode', 'iPhone sürümünü derler.', 'App Store’dan Xcode’u kur, bir kez açıp lisansı kabul et.', async () => (await c('xcodebuild', '-version')).split('\n')[0]);
  await ekle('sertifika', 'Apple Distribution sertifikası', 'iPhone sürümünü imzalar.', 'Xcode > Settings > Accounts > Manage Certificates içinde + işaretine basıp “Apple Distribution” seç.', async () => { const m = await c('security', 'find-identity', '-v', '-p', 'codesigning'); if (!/Apple Distribution|iPhone Distribution/.test(m)) throw new Error('Bu Mac’te bulunamadı'); return 'Bulundu'; });
  await ekle('java', 'Java (keytool)', 'Android imza anahtarını üretir.', 'Terminal’e yapıştır: brew install --cask temurin', async () => { await c('keytool', '-help'); return 'Çalışıyor'; }, { komut: 'brew install --cask temurin' });
  if (!liste.length || motorlar.has('unity')) for (const o of liste.filter(o => motor(ev(o.klasor)) === 'unity').slice(0, 1)) {
    const s = readFileSync(join(ev(o.klasor), 'ProjectSettings/ProjectVersion.txt'), 'utf8').match(/m_EditorVersion: (\S+)/)?.[1], kok = `/Applications/Unity/Hub/Editor/${s}`;
    await ekle('unity', `Unity ${s}`, 'Oyunu derler. iOS ve Android modülleri de kurulu olmalı.', `Unity Hub > Installs içinde ${s} sürümünü, “iOS Build Support” ve “Android Build Support” ile kur.`, async () => { if (!existsSync(kok)) throw new Error('Bu sürüm kurulu değil'); const m = existsSync(join(kok, 'PlaybackEngines')) ? readdirSync(join(kok, 'PlaybackEngines')) : [], eksik = [['iOSSupport', 'iOS'], ['AndroidPlayer', 'Android']].filter(([x]) => !m.includes(x)).map(x => x[1]); if (eksik.length) throw new Error(`${eksik.join(' ve ')} modülü eksik`); return 'iOS ve Android modülleri var'; });
  }
  if (motorlar.has('flutter')) await ekle('flutter', 'Flutter', 'Oyunu derler.', 'flutter.dev/install sayfasındaki adımlarla kur.', async () => (await c('flutter', '--version')).split('\n')[0]);
  if (firebase) await ekle('firebase', 'Firebase aracı', 'Firebase projesini ve ayar dosyalarını açar.', 'Terminal’e sırayla yapıştır: npm install -g firebase-tools, sonra firebase login', async () => { const m = await c('firebase', 'login:list'), e = m.match(/[\w.+-]+@[\w.-]+/)?.[0]; if (!e) throw new Error('Kurulu ama giriş yapılmamış'); const h = ayarlar().hesaplar?.firebase; if (h && h !== e) throw new Error(`${e} açık; ayarlarda ${h} yazıyor`); return e; }, { komut: 'npm install -g firebase-tools && firebase login' });
  await ekle('gcloud', 'Google Cloud aracı', 'Google Cloud servislerini senin yerine açar. Olmazsa kılavuzla elle yaparsın.', 'Terminal’e yapıştır: brew install --cask google-cloud-sdk, sonra gcloud auth login', async () => { const e = (await c('gcloud', 'config', 'get-value', 'account')).trim(); if (!/@/.test(e)) throw new Error('Kurulu ama giriş yapılmamış'); return e; }, { istegeBagli: true, komut: 'brew install --cask google-cloud-sdk && gcloud auth login' });
  await ekle('claude', 'Claude Code', 'Hazırlığı panelden yaptırmak istersen gerekir. Promptu kendi editöründe de çalıştırabilirsin.', 'claude.com/claude-code sayfasındaki adımlarla kur.', async () => (await c('claude', '--version')).trim(), { istegeBagli: true });
  await ekle('apple-anahtar', 'App Store Connect anahtarı', 'Araç App Store’a bununla bağlanır.', 'Kılavuzdaki “App Store Connect anahtarı” adımını yap.', async () => { for (const x of ['appleAnahtar', 'appleAnahtarKimligi', 'appleIssuer']) if (!d[x].tamam) throw new Error(d[x].not); return 'Hazır'; }, { kilavuz: 'hesap-apple-anahtar' });
  await ekle('google-anahtar', 'Google Play servis hesabı', 'Araç Google Play’e bununla bağlanır.', 'Kılavuzdaki “Google Play servis hesabı” adımını yap.', async () => { if (!d.googleServisHesabi.tamam) throw new Error(d.googleServisHesabi.not); return d.googleServisHesabi.not; }, { kilavuz: 'hesap-google-anahtar' });
  const s = { zaman: new Date().toISOString(), mac, liste: k }; yaz(KAYIT, s);
  // Firebase'e hangi hesapla girildiği buradan öğrenilir; kılavuz bağlantıları o hesapla açılır.
  const e = k.find(x => x.id === 'firebase' && x.tamam)?.not, a = ayarlar(); if (e && !a.hesaplar?.firebase) ayarlariYaz({ ...a, hesaplar: { ...a.hesaplar, firebase: e } });
  return s;
}
