// Testler gerçek ayarlara ve projelere dokunmasın diye geçici bir ortam kurar.
import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'; import { generateKeyPairSync } from 'node:crypto'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { deflateSync } from 'node:zlib';
export const T = mkdtempSync(join(tmpdir(), 'yayin-'));
Object.assign(process.env, { YAYIN_VERI: join(T, 'veri'), YAYIN_AYAR: join(T, 'ayarlar.json'), YAYIN_OYUNLAR: join(T, 'oyunlar.json') });
export const koy = (yol, x) => { const y = join(T, yol); mkdirSync(join(y, '..'), { recursive: true }); writeFileSync(y, typeof x === 'string' || Buffer.isBuffer(x) ? x : JSON.stringify(x, null, 2)); return y; };
const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' }), rsa = generateKeyPairSync('rsa', { modulusLength: 2048 }), pem = k => k.privateKey.export({ type: 'pkcs8', format: 'pem' });
koy('ayarlar.json', { yayinci: 'Ornek Studyo', eposta: 'support@example.com', site: 'https://example.com', anahtarlar: { appleAnahtar: koy('a.p8', pem(ec)), appleAnahtarKimligi: 'K', appleIssuerDosyasi: koy('i.txt', 'issuer\n'), googleServisHesabi: koy('g.json', { type: 'service_account', client_email: 'x@y', private_key: pem(rsa) }) } });
export function png(en, boy, saydam = false) { const b = (t, d) => { const u = Buffer.alloc(4); u.writeUInt32BE(d.length); return Buffer.concat([u, Buffer.from(t), d, Buffer.alloc(4)]); }; const h = Buffer.alloc(13); h.writeUInt32BE(en, 0); h.writeUInt32BE(boy, 4); h[8] = 8; h[9] = saydam ? 6 : 2; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), b('IHDR', h), b('IDAT', deflateSync(Buffer.alloc(1))), b('IEND', Buffer.alloc(0))]); }
export function unity(ad = 'oyun') {
  koy(`${ad}/ProjectSettings/ProjectSettings.asset`, 'PlayerSettings:\n  productName: Denge Oyunu\n  bundleVersion: 1.0.0\n  applicationIdentifier:\n    Android: com.ornek.dengeoyunu\n    iPhone: com.ornek.dengeoyunu\n  AndroidBundleVersionCode: 10\n  AndroidTargetSdkVersion: 0\n');
  koy(`${ad}/Packages/manifest.json`, { dependencies: Object.fromEntries(['com.google.firebase.analytics', 'com.google.firebase.crashlytics', 'com.google.firebase.messaging', 'com.google.firebase.remote-config', 'com.google.ads.mobile', 'com.unity.purchasing'].map(x => [x, '1'])) });
  koy(`${ad}/Assets/Kod/Oyun.mm`, '// a\nGKLocalPlayer x;\nAlarmManager;\nRewardedAd r;\ntablolar "coins"'); koy(`${ad}/key.properties`, 'storePassword=COKGIZLI');
  return join(T, ad);
}
export function paket(kok) {
  const y = join(kok, 'yayin'); cpSync('ornek/yayin', y, { recursive: true }); const g = x => join(kok.slice(T.length + 1), 'yayin', x);
  const m = { apple: { ad: 'Denge Oyunu: Balance Puzzle', altBaslik: 'Stack, tilt, merge', anahtarKelimeler: 'seesaw,blocks,2048', aciklama: 'A' }, google: { ad: 'Denge Oyunu: Balance Puzzle', kisaAciklama: 'Kısa', aciklama: 'A' } };
  for (const d of ['en', 'tr', 'de', 'fr', 'es', 'it', 'pt', 'ru', 'ja', 'ko', 'zh-Hans', 'zh-Hant']) koy(g(`metinler/${d}.json`), m);
  koy(g('gorseller/apple-iphone/1.png'), png(1320, 2868)); koy(g('gorseller/apple-ipad/1.png'), png(2064, 2752)); for (const n of [1, 2]) { koy(g(`gorseller/google-telefon/${n}.png`), png(1080, 1920)); koy(g(`gorseller/google-tablet/${n}.png`), png(1620, 2880)); }
  koy(g('gorseller/google-ikon.png'), png(512, 512)); koy(g('gorseller/google-one-cikan.png'), png(1024, 500));
  koy(g('urunler.json'), [{ id: 'com.a.coins', tur: 'tuketilir', usd: 0.99, ad: { en: '500 Coins' }, aciklama: { en: 'A pouch' } }]); koy(g('formlar.json'), { yas: [{ soru: 'Şiddet', cevap: 'Yok', kanit: 'Assets' }] });
  koy(g('inceleme.json'), { not: 'No login needed.' }); koy(g('sorular.json'), [{ id: 'yas', soru: 'Hedef yaş grubu hangisi?', neden: 'Play Console soruyor.', secenekler: ['13-15', '16-17', '18+'], cevap: '' }]);
  return y;
}
