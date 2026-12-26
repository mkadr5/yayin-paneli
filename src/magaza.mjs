// Mağaza ve inceleme durumunu okur. Bu dosyada mağazaya yazan hiçbir istek yoktur: `al` yalnızca GET yapar.
import { createPrivateKey, createSign, sign } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { ayarlar, ev, maskele, oku } from './ortak.mjs';

const APPLE = 'https://api.appstoreconnect.apple.com/v1/';
const PLAY = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/';
const b64 = d => Buffer.from(typeof d === 'string' ? d : JSON.stringify(d)).toString('base64url');

async function al(adres, belirtec, getir = fetch) {
  const cevap = await getir(adres, { method: 'GET', headers: { Authorization: 'Bearer ' + belirtec }, signal: AbortSignal.timeout(20000) });
  const metin = await cevap.text();
  let veri; try { veri = JSON.parse(metin); } catch { veri = {}; }
  if (!cevap.ok) {
    const hata = new Error(maskele(veri?.error?.message || veri?.errors?.[0]?.detail || `HTTP ${cevap.status}`));
    hata.durum = cevap.status; throw hata;
  }
  return veri;
}

function dosya(yol, ad) {
  if (!yol) throw new Error(`${ad} seçilmemiş. Panelde Ayarlar ekranından göster.`);
  if (!existsSync(ev(yol))) throw new Error(`${ad} yerinde değil: ${yol}. Panelde Ayarlar ekranından yeniden göster.`);
  return ev(yol);
}

export const appleIssuer = a => a.appleIssuer?.trim() || readFileSync(dosya(a.appleIssuerDosyasi, 'Apple Issuer ID'), 'utf8').trim();

/** Xcode ve altool anahtarın kendisini değil, yerini ister. */
export const appleKimlik = () => { const a = ayarlar().anahtarlar ?? {}; return { yol: dosya(a.appleAnahtar, 'Apple anahtarı'), kimlik: a.appleAnahtarKimligi, issuer: appleIssuer(a) }; };

export function appleBelirtec(simdi = Date.now()) {
  const a = ayarlar().anahtarlar ?? {};
  const anahtar = createPrivateKey(readFileSync(dosya(a.appleAnahtar, 'Apple anahtarı')));
  const issuer = appleIssuer(a);
  const t = Math.floor(simdi / 1000);
  const bas = b64({ alg: 'ES256', kid: a.appleAnahtarKimligi, typ: 'JWT' }) + '.' + b64({ iss: issuer, iat: t, exp: t + 900, aud: 'appstoreconnect-v1' });
  return bas + '.' + sign('sha256', Buffer.from(bas), { key: anahtar, dsaEncoding: 'ieee-p1363' }).toString('base64url');
}

export async function playBelirtec(getir = fetch, yetki = 'androidpublisher') {
  const hesap = oku(dosya(ayarlar().anahtarlar?.googleServisHesabi, 'Google servis hesabı'));
  const t = Math.floor(Date.now() / 1000);
  const bas = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iss: hesap.client_email, scope: 'https://www.googleapis.com/auth/' + yetki, aud: 'https://oauth2.googleapis.com/token', iat: t, exp: t + 3000 });
  const imza = createSign('RSA-SHA256').update(bas).sign(hesap.private_key).toString('base64url');
  const cevap = await getir('https://oauth2.googleapis.com/token', { method: 'POST', signal: AbortSignal.timeout(20000),
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: bas + '.' + imza }) });
  const veri = await cevap.json();
  if (!veri.access_token) throw new Error('Google girişi olmadı: ' + maskele(veri.error_description || veri.error));
  return veri.access_token;
}

// [ekranda görünen, tür]. Tür: iyi, bekliyor, sen, hata, bos
const APPLE_DURUM = {
  PREPARE_FOR_SUBMISSION: ['Hazırlanıyor', 'sen'], READY_FOR_REVIEW: ['Gönderilmeyi bekliyor', 'sen'], WAITING_FOR_REVIEW: ['İnceleme sırasında', 'bekliyor'],
  IN_REVIEW: ['İnceleniyor', 'bekliyor'], ACCEPTED: ['Kabul edildi', 'iyi'], PENDING_DEVELOPER_RELEASE: ['Onaylandı, yayınlamanı bekliyor', 'sen'],
  PENDING_APPLE_RELEASE: ['Onaylandı, Apple yayınlayacak', 'bekliyor'], PROCESSING_FOR_DISTRIBUTION: ['Yayına hazırlanıyor', 'bekliyor'],
  READY_FOR_DISTRIBUTION: ['Yayında', 'iyi'], REJECTED: ['Reddedildi', 'hata'], METADATA_REJECTED: ['Mağaza bilgisi reddedildi', 'hata'],
  INVALID_BINARY: ['Yüklenen dosya geçersiz', 'hata'], DEVELOPER_REJECTED: ['Sen geri çektin', 'sen'], WAITING_FOR_EXPORT_COMPLIANCE: ['Şifreleme sorusu bekliyor', 'sen'],
  REPLACED_WITH_NEW_VERSION: ['Yenisiyle değişti', 'bos'],
};
const PLAY_DURUM = {
  DRAFT: ['Taslak', 'sen'], NOT_SENT_FOR_REVIEW: ['İncelemeye göndermeni bekliyor', 'sen'], IN_REVIEW: ['İnceleniyor', 'bekliyor'],
  APPROVED_NOT_PUBLISHED: ['Onaylandı, yayınlamanı bekliyor', 'sen'], NOT_APPROVED: ['Reddedildi', 'hata'], PUBLISHED: ['Yayında', 'iyi'],
};
const cevir = (tablo, kod) => { const [metin, tur] = tablo[kod] ?? [String(kod ?? 'Bilinmiyor'), 'bos']; return { kod, metin, tur }; };

export async function appleDurum(kimlik, belirtec, getir = fetch) {
  const uygulama = (await al(`${APPLE}apps?filter[bundleId]=${encodeURIComponent(kimlik)}&limit=200`, belirtec, getir)).data.find(a => a.attributes.bundleId === kimlik);
  if (!uygulama) return { var: false, metin: 'App Store Connect’te kayıt yok', tur: 'sen' };
  const surumler = (await al(`${APPLE}apps/${uygulama.id}/appStoreVersions?limit=10`, belirtec, getir)).data
    .filter(s => s.attributes.platform === 'IOS')
    .map(s => ({ surum: s.attributes.versionString, tarih: s.attributes.createdDate, ...cevir(APPLE_DURUM, s.attributes.appVersionState ?? s.attributes.appStoreState) }))
    .sort((a, b) => String(b.tarih).localeCompare(String(a.tarih)));
  const build = (await al(`${APPLE}builds?filter[app]=${uygulama.id}&sort=-uploadedDate&limit=1`, belirtec, getir)).data[0];
  return { var: true, uygulamaKimligi: uygulama.id, ad: uygulama.attributes.name, adres: `https://appstoreconnect.apple.com/apps/${uygulama.id}`,
    surumler, build: build && { numara: build.attributes.version, tarih: build.attributes.uploadedDate, durum: build.attributes.processingState },
    ...(surumler[0] ?? { metin: 'Sürüm yok', tur: 'sen' }) };
}

export async function playDurum(kimlik, belirtec, getir = fetch) {
  const kanallar = [];
  for (const [kanal, ad] of [['production', 'Üretim'], ['beta', 'Açık test'], ['alpha', 'Kapalı test'], ['internal', 'Dahili test']]) {
    try {
      const veri = await al(`${PLAY}${encodeURIComponent(kimlik)}/tracks/${kanal}/releases`, belirtec, getir);
      for (const y of (veri.releases ?? []).slice(0, 3)) kanallar.push({ kanal, kanalAdi: ad, surum: y.releaseName, ...cevir(PLAY_DURUM, String(y.releaseLifecycleState).replace('RELEASE_LIFECYCLE_STATE_', '')) });
    } catch (hata) {
      if (hata.durum === 404 && kanal === 'production' && /package|application|app\b/i.test(hata.message)) return { var: false, metin: 'Play Console’da kayıt yok ya da erişim verilmemiş', tur: 'sen' };
      if (hata.durum !== 404) throw hata;
    }
  }
  // Üretimde bir şey varsa oyunun durumu odur; yoksa en ileri test kanalı gösterilir.
  const one = kanallar.find(k => k.kanal === 'production' && k.tur !== 'iyi') ?? kanallar.find(k => k.kanal === 'production') ?? kanallar[0];
  return { var: true, adres: 'https://play.google.com/console', kanallar, ...(one ? { ...one, metin: one.kanal === 'production' ? one.metin : `${one.kanalAdi}: ${one.metin}` } : { metin: 'Yüklenmiş sürüm yok', tur: 'sen' }) };
}

/** Bir mağaza çalışmazsa diğeri yine görünür. */
export async function magazaDurumu(liste, getir = fetch) {
  const dene = async is => { try { return await is(); } catch (hata) { return { hata: maskele(hata.message), metin: 'Okunamadı', tur: 'hata' }; } };
  const [apple, play] = await Promise.all([dene(async () => appleBelirtec()), dene(() => playBelirtec(getir))]);
  return Object.fromEntries(await Promise.all(liste.map(async oyun => [oyun.id, {
    zaman: new Date().toISOString(),
    apple: typeof apple === 'string' ? await dene(() => appleDurum(oyun.kimlikIos ?? oyun.kimlik, apple, getir)) : apple,
    play: typeof play === 'string' ? await dene(() => playDurum(oyun.kimlik, play, getir)) : play,
  }])));
}

/** Anahtarların çalışıp çalışmadığını dener. Yalnızca okur; Google'da listedeki ilk oyuna bakar. */
export async function baglantiDene(oyun, getir = fetch) {
  const dene = async is => { try { return { tamam: true, mesaj: await is() }; } catch (hata) { return { tamam: false, mesaj: maskele(hata.message) }; } };
  const [apple, google] = await Promise.all([
    dene(async () => { const v = await al(`${APPLE}apps?limit=200`, appleBelirtec(), getir); return `Bağlandı. Hesapta ${v.data.length} uygulama görünüyor.`; }),
    dene(async () => {
      const b = await playBelirtec(getir);
      if (!oyun) return 'Google girişi oldu. Oyun ekleyince Play erişimi de denenir.';
      const d = await playDurum(oyun.kimlik, b, getir);
      if (!d.var) throw new Error(`Google girişi oldu ama ${oyun.ad} okunamadı. Play Console’da bu servis hesabına uygulama erişimi ver.`);
      return `Bağlandı. ${oyun.ad} okunabiliyor.`;
    }),
  ]);
  return { apple, google };
}
