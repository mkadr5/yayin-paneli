// Mağaza sayfası: metinler, görseller, kategori, yaş, fiyat, ülkeler, inceleme bilgisi. Yalnızca farklı olanı yazar.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { VERI, ayarlar, okuVarsa, yaz as dosyaYaz } from './ortak.mjs';
import { bekle, il, ozetle } from './baglanti.mjs';
import { yapildiYaz } from './yapildi.mjs';
import { appleDili, playDili } from './diller.mjs';
import { ayristir } from './veri-guvenligi.mjs';

export const DUZENLENIR = ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY'];
export const INCELEMEDE = ['WAITING_FOR_REVIEW', 'IN_REVIEW', 'READY_FOR_REVIEW', 'WAITING_FOR_EXPORT_COMPLIANCE', 'PENDING_APPLE_RELEASE', 'PENDING_DEVELOPER_RELEASE', 'ACCEPTED', 'PROCESSING_FOR_DISTRIBUTION'];
export const surumDurumu = s => s.attributes.appVersionState ?? s.attributes.appStoreState;
export const farkli = (eski, yeni) => Object.fromEntries(Object.entries(yeni).filter(([k, v]) => v != null && v !== '' && (eski?.[k] ?? null) !== v));
const ALAN = { name: 'ad', subtitle: 'alt başlık', privacyPolicyUrl: 'gizlilik adresi', description: 'açıklama', keywords: 'anahtar kelimeler', promotionalText: 'tanıtım metni', supportUrl: 'destek adresi', marketingUrl: 'tanıtım adresi', whatsNew: 'yenilikler', title: 'ad', shortDescription: 'kısa açıklama', fullDescription: 'açıklama', beforeEarnedDescription: 'açıklama', afterEarnedDescription: 'kazanınca açıklama', defaultLanguage: 'ana dil', contactEmail: 'e-posta', contactWebsite: 'site', contactFirstName: 'ad', contactLastName: 'soyad', contactPhone: 'telefon', notes: 'inceleme notu', demoAccountRequired: 'test hesabı' };
const kisalt = m => { const s = String(m ?? '').replace(/\s+/g, ' '); return s ? `“${[...s].length > 60 ? [...s].slice(0, 57).join('') + '…' : s}”` : 'boş'; };
/** Onay ekranında görünen eski ve yeni değer. */
export const farkYaz = (eski, f) => Object.entries(f).map(([k, v]) => `${ALAN[k] ?? k} ${kisalt(eski?.[k])} yerine ${kisalt(v)}`).join('; ');
const resimler = k => existsSync(k) ? readdirSync(k).filter(x => /\.(png|jpe?g)$/i.test(x)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).map(x => join(k, x)) : [];

export async function appleUygulama(b, bilgi) {
  const kimlik = bilgi.kimlikIos ?? bilgi.kimlik;
  const u = (await b.hepsi(`v1/apps?filter[bundleId]=${encodeURIComponent(kimlik)}&limit=200`)).find(x => x.attributes.bundleId === kimlik);
  if (!u) throw new Error(`App Store Connect'te ${kimlik} kaydı yok. Apple bunu API ile açtırmıyor: App Store Connect > Apps > + ile aç, sonra yeniden dene.`);
  return u;
}
/** Düzenlenebilir sürümü bulur; yoksa açar. İncelemedeki sürüme dokunmaz. */
export async function appleSurumu(b, u, surum) {
  const hepsi = (await b.hepsi(`v1/apps/${u.id}/appStoreVersions?filter[platform]=IOS&limit=50`)), acik = hepsi.find(s => DUZENLENIR.includes(surumDurumu(s))), dolu = hepsi.find(s => INCELEMEDE.includes(surumDurumu(s)));
  if (dolu) throw new Error(`App Store'da ${dolu.attributes.versionString} sürümü inceleme sürecinde (${surumDurumu(dolu)}). Bitmeden mağaza sayfası değiştirilemez.`);
  const ilk = !hepsi.some(s => ['READY_FOR_DISTRIBUTION', 'REPLACED_WITH_NEW_VERSION', 'REMOVED_FROM_SALE', 'DEVELOPER_REMOVED_FROM_SALE'].includes(surumDurumu(s)));
  if (!acik) return { ilk, surum: (await b.yaz('POST', 'v1/appStoreVersions', { data: { type: 'appStoreVersions', attributes: { platform: 'IOS', versionString: surum, releaseType: 'MANUAL' }, relationships: { app: il('apps', u.id) } } }, `App Store: ${surum} sürümü açılacak`)).data };
  if (acik.attributes.versionString !== surum) await b.yaz('PATCH', `v1/appStoreVersions/${acik.id}`, { data: { type: 'appStoreVersions', id: acik.id, attributes: { versionString: surum } } }, `App Store: hazırlanan sürümün numarası ${acik.attributes.versionString} yerine ${surum} olacak`);
  return { ilk, surum: acik };
}

export async function yerel(b, { okuYolu, yazYolu, tur, ust, dil, alanlar, soz }) {
  const bul = async () => (await b.hepsi(okuYolu)).find(x => x.attributes.locale === dil);
  let k = await bul();
  if (!k) {
    try { return (await b.yaz('POST', yazYolu, { data: { type: tur, attributes: { locale: dil, ...farkli({}, alanlar) }, relationships: ust } }, `${soz}: eklenecek`)).data; }
    // Apple bir dili başka bir kayıtla birlikte kendisi açmış olabilir.
    catch (h) { if (h.durum !== 409 || !(k = await bul())) throw h; }
  }
  const f = farkli(k.attributes, alanlar);
  if (Object.keys(f).length) await b.yaz('PATCH', `${yazYolu}/${k.id}`, { data: { type: tur, id: k.id, attributes: f } }, `${soz}: ${farkYaz(k.attributes, f)}`);
  return k;
}

async function appleGorsel(b, yerelId, tur, dosyalar, ad) {
  if (!dosyalar.length) return;
  let set = (await b.hepsi(`v1/appStoreVersionLocalizations/${yerelId}/appScreenshotSets?limit=50`)).find(s => s.attributes.screenshotDisplayType === tur);
  const eski = set ? await b.hepsi(`v1/appScreenshotSets/${set.id}/appScreenshots?limit=50`) : [];
  if (eski.length === dosyalar.length && eski.every((e, i) => e.attributes.sourceFileChecksum === ozetle(dosyalar[i], 'md5'))) return;
  set ??= (await b.yaz('POST', 'v1/appScreenshotSets', { data: { type: 'appScreenshotSets', attributes: { screenshotDisplayType: tur }, relationships: { appStoreVersionLocalization: il('appStoreVersionLocalizations', yerelId) } } })).data;
  b.planla(`App Store ${ad}: ${eski.length ? `${eski.length} görsel silinip ` : ''}${dosyalar.length} görsel yüklenecek`); b.de(`App Store ${ad}: ${dosyalar.length} görsel yükleniyor`);
  for (const e of eski) await b.yaz('DELETE', `v1/appScreenshots/${e.id}`);
  const yeni = [];
  for (const d of dosyalar) yeni.push(await b.yukle('v1', 'appScreenshots', { appScreenshotSet: il('appScreenshotSets', set.id) }, d));
  for (const [i, y] of yeni.entries()) await b.islendi(`v1/appScreenshots/${y.id}`, dosyalar[i].split('/').at(-1));
  await b.yaz('PATCH', `v1/appScreenshotSets/${set.id}/relationships/appScreenshots`, { data: yeni.map(y => ({ type: 'appScreenshots', id: y.id })) });
}

const VITRIN = [['apple-header.png', 'PRODUCT_PAGE_HEADER_ASSET', 'başlık görseli'], ['apple-search.png', 'APP_STORE_SEARCH_RESULTS_ASSET', 'arama görseli']];
/** Başlık ve arama görselleri: kitaplığa bir kez yüklenir, her dile yerleştirilir (App Store Connect API 4.5.1). Olmazsa mağaza sayfasının geri kalanı yine dolar. */
async function appleVitrin(b, { oyun, u, yereller, paket }) {
  const var_ = VITRIN.filter(([d]) => existsSync(join(paket, 'gorseller/apple-vitrin', d))); if (!var_.length || !yereller.length) return;
  try {
    const kitap = await b.tek(`v1/apps/${u.id}/assetLibrary`); if (!kitap) throw new Error('görsel kitaplığı bulunamadı');
    const hepsi = await b.hepsi(`v1/appAssetLibraries/${kitap.id}/images?filter[category]=CREATIVE_ASSETS&limit=200`);
    for (const [dosya, tur, ad] of var_) {
      const yol = join(paket, 'gorseller/apple-vitrin', dosya), im = `yayin-${dosya.slice(0, -4)}-${ozetle(yol, 'md5').slice(0, 10)}`; let r = hepsi.find(x => x.attributes.referenceName === im && !['FAILED', 'AWAITING_UPLOAD'].includes(x.attributes.state)); const eksik = [];
      for (const y of yereller) { const p = await b.hepsi(`v1/appStoreVersionLocalizations/${y.id}/placements?filter[placementType]=${tur}&include=image&limit=50`); if (!r || p.length !== 1 || p[0].relationships?.image?.data?.id !== r.id) eksik.push([y, p]); }
      if (!eksik.length) continue; b.planla(`App Store ${ad}: ${r ? '' : 'yüklenecek ve '}${eksik.length} dile konacak`); if (b.kuru) continue; b.de(`App Store ${ad} yükleniyor`);
      if (!r) {
        const veri = readFileSync(yol); r = (await b.yaz('POST', 'v1/appAssetLibraryImages', { data: { type: 'appAssetLibraryImages', attributes: { fileName: im + '.png', fileSize: veri.length, category: 'CREATIVE_ASSETS', referenceName: im }, relationships: { assetLibrary: il('appAssetLibraries', kitap.id) } } })).data;
        for (const p of r.attributes.uploadOperations) { const c = await b.getir(p.url, { method: p.method, headers: Object.fromEntries((p.requestHeaders ?? []).map(h => [h.name, h.value])), body: veri.subarray(p.offset, p.offset + p.length), signal: AbortSignal.timeout(180000) }); if (!c.ok) throw new Error(`${dosya} yüklenemedi (HTTP ${c.status})`); }
        await b.yaz('PATCH', `v1/appAssetLibraryImages/${r.id}`, { data: { type: 'appAssetLibraryImages', id: r.id, attributes: { uploaded: true } } });
        for (let i = 0; ; i++) { const a = (await b.al(`v1/appAssetLibraryImages/${r.id}`)).data.attributes; if (a.state === 'FAILED') throw new Error(`Apple ${dosya} dosyasını kabul etmedi: ${JSON.stringify(a.stateDetails ?? '').slice(0, 200)}`); if (!['AWAITING_UPLOAD', 'UPLOAD_COMPLETE'].includes(a.state)) break; if (i > 80) throw new Error(`${dosya} hâlâ işleniyor`); await bekle(b.ara); }
      }
      // Yerleştirme değiştirilemez; eskisi kaldırılıp yenisi konur.
      for (const [y, eski] of eksik) { for (const e of eski) await b.yaz('DELETE', `v1/appAssetLibraryPlacements/${e.id}`); await b.yaz('POST', 'v1/appAssetLibraryPlacements', { data: { type: 'appAssetLibraryPlacements', attributes: { placementType: tur }, relationships: { image: il('appAssetLibraryImages', r.id), appStoreVersionLocalization: il('appStoreVersionLocalizations', y.id) } } }); }
    }
    if (!b.kuru && oyun) { yapildiYaz(oyun.id, 'apple-vitrin', true, 'Araç yükledi'); yapildiYaz(oyun.id, 'apple-vitrin-elle', false); }
  } catch (h) { if (!b.kuru && oyun) yapildiYaz(oyun.id, 'apple-vitrin-elle', true, h.message.slice(0, 200)); b.sana(`App Store başlık ve arama görsellerini araç koyamadı (${h.message.split('\n')[0].slice(0, 160)}). Zorunlu değil; istersen elle sürükle.`, `https://appstoreconnect.apple.com/apps/${u.id}`, 'apple-vitrin'); }
}

const YAS_ISTEGE_BAGLI = /^(kidsAgeBand|ageRatingOverride(V2)?|koreaAgeRatingOverride|developerAgeRatingInfoUrl|seventeenPlus|gamblingAndContests|gracRatingClassificationNumber|socialMediaAgeRestricted)$/;
/** Uygulamanın fiyatı. Apple her uygulamaya boş bir fiyat takvimi açar; takvimin olması fiyatın seçildiğini göstermez, içindeki fiyata bakılır. */
export async function appleFiyat(b, u, bilgi) {
  const takvim = await b.tek(`v1/apps/${u.id}/appPriceSchedule`);
  if (takvim && (await b.hepsi(`v1/appPriceSchedules/${takvim.id}/manualPrices?limit=200`).catch(h => { if (h.durum === 404) return []; throw h; })).length) return;
  const usd = Number(bilgi.fiyat ?? 0), n = (await b.hepsi(`v1/apps/${u.id}/appPricePoints?filter[territory]=USA&limit=200`)).find(p => Number(p.attributes.customerPrice) === usd);
  if (!n) throw new Error(`App Store'da $${usd} fiyat noktası yok.`);
  await b.yaz('POST', 'v1/appPriceSchedules', { data: { type: 'appPriceSchedules', relationships: { app: il('apps', u.id), baseTerritory: il('territories', 'USA'), manualPrices: { data: [{ type: 'appPrices', id: '${f}' }] } } }, included: [{ type: 'appPrices', id: '${f}', attributes: { startDate: null }, relationships: { appPricePoint: il('appPricePoints', n.id) } }] }, `App Store fiyatı: ${usd ? '$' + usd : 'ücretsiz'}`);
}
export async function appleSayfa(b, { oyun, bilgi, paket, surum: surumNo }) {
  const a = ayarlar(), u = await appleUygulama(b, bilgi), { surum, ilk } = await appleSurumu(b, u, surumNo);
  const oku = ad => okuVarsa(join(paket, ad)), form = oku('formlar.json') ?? {}, inceleme = oku('inceleme.json') ?? {}, sayfa = `${a.site}/${bilgi.slug}`;
  const bilgiler = await b.hepsi(`v1/apps/${u.id}/appInfos?limit=10`), ab = bilgiler.find(x => DUZENLENIR.includes(x.attributes.state ?? x.attributes.appStoreState)) ?? (b.kuru ? bilgiler[0] : null);
  if (!ab) throw new Error('App Store Connect düzenlenebilir uygulama bilgisi vermedi. Birkaç dakika sonra yeniden dene.');

  const yereller = [];
  for (const dil of bilgi.diller) {
    const m = oku(`metinler/${dil}.json`)?.apple, d = appleDili(dil); if (!m) continue;
    await yerel(b, { okuYolu: `v1/appInfos/${ab.id}/appInfoLocalizations?limit=200`, yazYolu: 'v1/appInfoLocalizations', tur: 'appInfoLocalizations', ust: { appInfo: il('appInfos', ab.id) }, dil: d, alanlar: { name: m.ad, subtitle: m.altBaslik, privacyPolicyUrl: sayfa + '/privacy' }, soz: `App Store ${dil} ad ve alt başlık` });
    const y = await yerel(b, { okuYolu: `v1/appStoreVersions/${surum.id}/appStoreVersionLocalizations?limit=200`, yazYolu: 'v1/appStoreVersionLocalizations', tur: 'appStoreVersionLocalizations', ust: { appStoreVersion: il('appStoreVersions', surum.id) }, dil: d,
      alanlar: { description: m.aciklama, keywords: m.anahtarKelimeler, promotionalText: m.tanitimMetni, supportUrl: sayfa + '/support', marketingUrl: sayfa, ...(ilk ? {} : { whatsNew: m.yenilikler }) }, soz: `App Store ${dil} metinleri` }); yereller.push(y);
    const kok = existsSync(join(paket, 'gorseller', dil)) ? join(paket, 'gorseller', dil) : dil === (bilgi.anaDil ?? 'en') ? join(paket, 'gorseller') : null;
    if (kok) for (const [k, tur, ad] of [['apple-iphone', 'APP_IPHONE_67', 'iPhone'], ['apple-iphone-orta', 'APP_IPHONE_61', 'iPhone orta boy'], ['apple-ipad', 'APP_IPAD_PRO_3GEN_129', 'iPad']]) await appleGorsel(b, y.id, tur, resimler(join(kok, k)), `${dil} ${ad}`);
  }

  await appleVitrin(b, { oyun, u, yereller, paket });

  // Kategori
  const k = bilgi.kategori?.apple ?? [], yuva = ['primaryCategory', 'primarySubcategoryOne', 'primarySubcategoryTwo'];
  if (k.length) {
    const simdi = (await b.al(`v1/appInfos/${ab.id}?include=${yuva.join(',')}`)).data?.relationships ?? {};
    if (yuva.some((y, i) => k[i] && simdi[y]?.data?.id !== k[i])) await b.yaz('PATCH', `v1/appInfos/${ab.id}`, { data: { type: 'appInfos', id: ab.id, relationships: Object.fromEntries(yuva.filter((_, i) => k[i]).map((y, i) => [y, il('appCategories', k[i])])) } }, `App Store kategorisi: ${k.join(', ')}`);
  }
  // Yaş formu
  if (form.appleYas) {
    const y = await b.tek(`v1/appInfos/${ab.id}/ageRatingDeclaration`), f = y ? farkli(y.attributes, form.appleYas) : {};
    // Apple zaman zaman yeni soru ekliyor; cevabı olmayan soru onaydan önce söylenir.
    const yeni = Object.entries(y?.attributes ?? {}).filter(([k, v]) => v == null && form.appleYas[k] == null && !YAS_ISTEGE_BAGLI.test(k)).map(([k]) => k);
    if (yeni.length) b.sana(`Apple yaş formunda cevabı olmayan soru var: ${yeni.join(', ')}. formlar.json içindeki appleYas bölümüne ekle.`);
    const yaz_ = (ek, soz) => b.yaz('PATCH', `v1/ageRatingDeclarations/${y.id}`, { data: { type: 'ageRatingDeclarations', id: y.id, attributes: { ...f, ...ek } } }, soz);
    if (y && Object.keys(f).length) try { await yaz_({}, `App Store yaş formu: ${Object.entries(f).map(([x, z]) => `${x} = ${z}`).join(', ')}`); }
    // Sosyal medya yoksa "13 yaş altına kapalı mı" sorusu boş bırakılır; Apple yine de isterse hayır denir.
    catch (h) { if (!/'socialMediaAgeRestricted'/.test(h.message) || form.appleYas.socialMedia !== false) throw h; await yaz_({ socialMediaAgeRestricted: false }); }
  } else b.sana('App Store yaş formu: formlar.json içinde "appleYas" yok, App Store Connect’te doldur.', `https://appstoreconnect.apple.com/apps/${u.id}/distribution/info`);
  if (form.appleIcerikHakki && u.attributes.contentRightsDeclaration !== form.appleIcerikHakki) await b.yaz('PATCH', `v1/apps/${u.id}`, { data: { type: 'apps', id: u.id, attributes: { contentRightsDeclaration: form.appleIcerikHakki } } }, `App Store içerik hakkı beyanı: ${form.appleIcerikHakki === 'DOES_NOT_USE_THIRD_PARTY_CONTENT' ? 'üçüncü taraf içerik yok' : 'üçüncü taraf içerik var'}`);

  // Fiyat ve ülkeler yalnızca hiç ayarlanmamışsa yazılır
  await appleFiyat(b, u, bilgi);
  if (!await b.tek(`v1/apps/${u.id}/appAvailabilityV2`)) {
    const hepsi = (await b.hepsi('v1/territories?limit=200')).map(t => t.id), sec = Array.isArray(bilgi.ulkeler) ? bilgi.ulkeler : bilgi.cinHaric ? hepsi.filter(x => x !== 'CHN') : hepsi, tanimsiz = sec.filter(x => !hepsi.includes(x));
    if (tanimsiz.length) throw new Error(`Ülke kodu tanınmıyor: ${tanimsiz.join(', ')} (üç harfli olmalı, örneğin TUR)`);
    // Apple bütün ülkelerin tek tek yazılmasını ister; satılmayacak ülke listeden çıkarılmaz, "available: false" olarak gönderilir.
    const acik = new Set(sec), dis = hepsi.filter(x => !acik.has(x));
    await b.yaz('POST', 'v2/appAvailabilities', { data: { type: 'appAvailabilities', attributes: { availableInNewTerritories: !Array.isArray(bilgi.ulkeler) }, relationships: { app: il('apps', u.id), territoryAvailabilities: { data: hepsi.map(x => ({ type: 'territoryAvailabilities', id: '${' + x + '}' })) } } },
      included: hepsi.map(x => ({ type: 'territoryAvailabilities', id: '${' + x + '}', attributes: { available: acik.has(x) }, relationships: { territory: il('territories', x) } })) }, `App Store ülkeleri: ${sec.length} ülke${dis.length && dis.length < 6 ? `, kapalı: ${dis.join(', ')}` : ''}`);
  }

  // İnceleme bilgisi
  const kisi = a.inceleme ?? {}, d = { contactFirstName: kisi.ad, contactLastName: kisi.soyad, contactPhone: kisi.telefon, contactEmail: a.eposta, notes: inceleme.not, demoAccountRequired: Boolean(inceleme.testHesabi) };
  if (!kisi.ad || !kisi.soyad || !kisi.telefon) b.sana('İnceleme iletişim bilgisi eksik: panelde Ayarlar ekranına ad, soyad ve telefon yaz.');
  if (inceleme.testHesabi) b.sana('Test hesabının adını ve parolasını App Store Connect’te inceleme bölümüne kendin yaz; araç parola taşımaz.', `https://appstoreconnect.apple.com/apps/${u.id}`);
  const r = await b.tek(`v1/appStoreVersions/${surum.id}/appStoreReviewDetail`), rf = farkli(r?.attributes, d);
  if (!r) await b.yaz('POST', 'v1/appStoreReviewDetails', { data: { type: 'appStoreReviewDetails', attributes: farkli({}, d), relationships: { appStoreVersion: il('appStoreVersions', surum.id) } } }, 'App Store inceleme notu ve iletişim bilgisi eklenecek');
  else if (Object.keys(rf).length) await b.yaz('PATCH', `v1/appStoreReviewDetails/${r.id}`, { data: { type: 'appStoreReviewDetails', id: r.id, attributes: rf } }, `App Store inceleme bilgisi: ${farkYaz(r.attributes, rf)}`);
  const telif = `${new Date().getFullYear()} ${a.yayinci}`;
  if (surum.attributes.copyright !== telif) await b.yaz('PATCH', `v1/appStoreVersions/${surum.id}`, { data: { type: 'appStoreVersions', id: surum.id, attributes: { copyright: telif } } }, `App Store telif satırı: ${telif}`);
  b.sana('App Store gizlilik etiketi API’den doldurulamıyor. Cevaplar formlar.json içinde hazır; App Store Connect’te App Privacy bölümüne gir. Bir kez yaptıysan değişiklik var mı bak.', `https://appstoreconnect.apple.com/apps/${u.id}/distribution/privacy`);
}

export async function playSayfa(b, { bilgi, paket }) {
  const a = ayarlar(), oku = ad => okuVarsa(join(paket, ad)), ana = playDili(bilgi.anaDil ?? 'en');
  await b.taslak(bilgi.kimlik, async e => {
    const simdi = await b.play('GET', `${e}/details`).catch(h => { if (h.durum === 404) return {}; throw h; }), f = farkli(simdi, { defaultLanguage: ana, contactEmail: a.eposta, contactWebsite: a.site });
    if (Object.keys(f).length) await b.play('PATCH', `${e}/details`, f, `Google Play iletişim bilgisi: ${farkYaz(simdi, f)}`);
    const liste = (await b.play('GET', `${e}/listings`)).listings ?? [];
    for (const dil of bilgi.diller) {
      const m = oku(`metinler/${dil}.json`)?.google, d = playDili(dil); if (!m) continue;
      const eski = liste.find(x => x.language === d), yeni = { title: m.ad, shortDescription: m.kisaAciklama, fullDescription: m.aciklama }, fark = farkli(eski, yeni);
      if (Object.keys(fark).length) await b.play('PUT', `${e}/listings/${d}`, { language: d, ...yeni, ...(eski?.video ? { video: eski.video } : {}) }, `Google Play ${dil} metinleri: ${eski ? farkYaz(eski, fark) : 'eklenecek'}`);
      const kok = existsSync(join(paket, 'gorseller', dil)) ? join(paket, 'gorseller', dil) : dil === (bilgi.anaDil ?? 'en') ? join(paket, 'gorseller') : null;
      if (!kok) continue;
      const tablet = resimler(join(kok, 'google-tablet'));
      for (const [tur, dosyalar, ad] of [['icon', [join(kok, 'google-ikon.png')], 'ikon'], ['featureGraphic', [join(kok, 'google-one-cikan.png')], 'öne çıkan görsel'], ['phoneScreenshots', resimler(join(kok, 'google-telefon')), 'telefon'], ['sevenInchScreenshots', tablet, '7 inç tablet'], ['tenInchScreenshots', tablet, '10 inç tablet']]) {
        const var_ = dosyalar.filter(existsSync); if (!var_.length) continue;
        const g = (await b.play('GET', `${e}/listings/${d}/${tur}`).catch(h => { if (h.durum === 404) return {}; throw h; })).images ?? [];
        if (g.length === var_.length && g.every((x, i) => x.sha256 === ozetle(var_[i], 'sha256'))) continue;
        b.planla(`Google Play ${dil} ${ad}: ${g.length ? `${g.length} görsel silinip ` : ''}${var_.length} görsel yüklenecek`); b.de(`Google Play ${dil} ${ad} yükleniyor`);
        if (g.length) await b.play('DELETE', `${e}/listings/${d}/${tur}`);
        for (const x of var_) await b.playDosya(`${e}/listings/${d}/${tur}`, x, /png$/i.test(x) ? 'image/png' : 'image/jpeg');
      }
    }
  });
  if (b.plan.some(p => p.startsWith('Google Play'))) b.planla('Google Play bu değişiklikleri kaydedilir kaydedilmez kendi incelemesine alır');
  // Google bu formu geri okutmuyor; en son ne gönderildiği burada tutulur.
  const yol = join(paket, 'veri-guvenligi.csv');
  if (existsSync(yol)) {
    const csv = readFileSync(yol, 'utf8'), iz = createHash('sha256').update(csv).digest('hex'), kayit = join(VERI, 'gonderilen-csv.json'), g = okuVarsa(kayit, {});
    if (g[bilgi.kimlik] !== iz) {
      await b.play('POST', `${bilgi.kimlik}/dataSafety`, { safetyLabels: csv }, `Google Play veri güvenliği formu gönderilecek (${ayristir(csv).slice(1).filter(s => s[2]).length} cevap; formdaki eski cevapların yerine geçer)`);
      if (!b.kuru) dosyaYaz(kayit, { ...g, [bilgi.kimlik]: iz });
    }
  }
  b.sana('Google Play’de kategori, içerik derecelendirmesi, hedef kitle, reklam beyanı ve ülkeler panelden seçilir. Bir kez yaptıysan gerek yok.', 'https://play.google.com/console');
}
