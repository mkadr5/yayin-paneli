// İncelemeye gönderme ve herkese açma. Bu dosyadaki işler yalnızca panel onayından sonra çalışır.
import { yapilanlar, yapildiYaz } from './yapildi.mjs';
import { join } from 'node:path';
import { ayarlar, okuVarsa } from './ortak.mjs';
import { bekle, il } from './baglanti.mjs';
import { appleDili, playDili } from './diller.mjs';
import { DUZENLENIR, INCELEMEDE, appleFiyat, appleUygulama, surumDurumu } from './sayfa.mjs';
import { surumKiyas } from './derle.mjs';

const ACIK = ['PREPARE_FOR_SUBMISSION', 'REJECTED', 'DEVELOPER_REJECTED'], ICINDE = 'appStoreVersion,inAppPurchaseVersion,subscriptionVersion,subscriptionGroupVersion,gameCenterLeaderboardVersion,gameCenterAchievementVersion';
const BEKLIYOR = ['WAITING_FOR_REVIEW', 'IN_REVIEW'];
/** Son yüklenen, Apple'ın işlemeyi bitirdiği paket. */
export const appleBuild = async (b, u, no) => (await b.hepsi(`v1/builds?filter[app]=${u.id}&filter[preReleaseVersion.version]=${no}&filter[processingState]=VALID&filter[expired]=false&sort=-uploadedDate&limit=50`))[0];
/** İncelemedeki gönderimi geri çeker ve sürüm yeniden düzenlenebilir olana kadar bekler. */
async function appleGeriCek(b, u, s) {
  const g = (await b.hepsi(`v1/apps/${u.id}/reviewSubmissions?filter[platform]=IOS&filter[state]=WAITING_FOR_REVIEW,IN_REVIEW,CANCELING&limit=50`))[0];
  if (g && g.attributes.state !== 'CANCELING') try { await b.yaz('PATCH', `v1/reviewSubmissions/${g.id}`, { data: { type: 'reviewSubmissions', id: g.id, attributes: { canceled: true } } }); } catch (h) { throw new Error(`Apple gönderimi şu an geri çektirmiyor: ${h.message} App Store Connect’te App Review sayfasında gönderimi açıp “Cancel Submission”a bas, sonra “Kaldığı yerden devam et”e bas.`); }
  b.de('Gönderim geri çekildi, Apple’ın sürümü açması bekleniyor');
  for (let i = 0; i < 60; i++) { const y = (await b.al(`v1/appStoreVersions/${s.id}`)).data; if (DUZENLENIR.includes(surumDurumu(y))) return y; await bekle(b.ara * 5); }
  throw new Error('Apple geri çekmeyi henüz bitirmedi. 15 dakika sonra “Kaldığı yerden devam et”e bas; paketler yeniden alınmaz.');
}
/** yeniPaket: "Düzelt ve yeniden gönder" planlanırken paket henüz alınmamıştır; alınmış gibi listelenir. */
export async function appleGonder(b, { bilgi, paket, kademeli, yeniPaket }) {
  const u = await appleUygulama(b, bilgi), surumler = await b.hepsi(`v1/apps/${u.id}/appStoreVersions?filter[platform]=IOS&limit=50`), dolu = surumler.find(x => INCELEMEDE.includes(surumDurumu(x)) && surumDurumu(x) !== 'READY_FOR_REVIEW');
  if (dolu && !BEKLIYOR.includes(surumDurumu(dolu))) throw new Error(`${dolu.attributes.versionString} sürümünü Apple onaylamış. Düzeltmeni yeni sürüm numarasıyla çıkar: “Yayından sonra” > “Yeni sürüm çıkar”.`);
  // İncelemedeki sürüme yalnızca ondan yeni bir paket varsa dokunulur; geri çekileceği listede yazar.
  const yeniVar = dolu && ((b.kuru && yeniPaket) || await (async () => { const y = await appleBuild(b, u, dolu.attributes.versionString), e = await b.tek(`v1/appStoreVersions/${dolu.id}/build`); return y && e && y.id !== e.id && Number(y.attributes.version) > Number(e.attributes.version); })());
  if (dolu && !yeniVar) throw new Error(`${dolu.attributes.versionString} sürümü zaten inceleme sürecinde (${surumDurumu(dolu)}). Değiştirmek istersen önce yeni iPhone paketi al.`);
  let s = dolu ?? surumler.find(x => surumDurumu(x) === 'READY_FOR_REVIEW' || DUZENLENIR.includes(surumDurumu(x))); if (!s) throw new Error('Gönderilecek sürüm yok. Önce "Mağaza sayfasını doldur" işini çalıştır.');
  const no = s.attributes.versionString, ilk = !surumler.some(x => ['READY_FOR_DISTRIBUTION', 'REPLACED_WITH_NEW_VERSION'].includes(surumDurumu(x)));
  const build = (b.kuru && yeniPaket) ? { id: 'kuru-yeni', attributes: { version: '0', usesNonExemptEncryption: false } } : await appleBuild(b, u, no);
  if (!build) throw new Error(`App Store Connect'te ${no} sürümü için hazır build yok. Önce iOS build alıp gönder.`);
  if (dolu) { b.planla(`App Store: incelemedeki ${no} geri çekilecek, yerine yeni paket gönderilecek (inceleme sırası baştan başlar)`); if (!b.kuru) s = await appleGeriCek(b, u, s); }
  await appleFiyat(b, u, bilgi);
  if (build.attributes.usesNonExemptEncryption == null) {
    const s_ = okuVarsa(join(paket, 'formlar.json'), {}).sifreleme; if (typeof s_ !== 'boolean') throw new Error('Şifreleme sorusunun cevabı yok: formlar.json içine "sifreleme": false (yalnızca HTTPS kullanılıyorsa) yazılmalı.');
    if (s_) throw new Error('Uygulama kendi şifrelemesini kullanıyor. Belgeyi App Store Connect’te kendin ekle.');
    await b.yaz('PATCH', `v1/builds/${build.id}`, { data: { type: 'builds', id: build.id, attributes: { usesNonExemptEncryption: false } } }, 'Şifreleme beyanı: yalnızca muaf şifreleme (HTTPS)');
  }
  if ((await b.tek(`v1/appStoreVersions/${s.id}/build`))?.id !== build.id) await b.yaz('PATCH', `v1/appStoreVersions/${s.id}`, { data: { type: 'appStoreVersions', id: s.id, relationships: { build: il('builds', build.id) } } }, `App Store ${no} sürümüne build ${build.attributes.version} bağlanacak`);
  if (bilgi.yayinSekli === 'otomatik') { if (s.attributes.releaseType !== 'AFTER_APPROVAL') await b.yaz('PATCH', `v1/appStoreVersions/${s.id}`, { data: { type: 'appStoreVersions', id: s.id, attributes: { releaseType: 'AFTER_APPROVAL' } } }, 'Onaylanınca kendiliğinden yayına çıkacak'); }
  else if (s.attributes.releaseType !== 'MANUAL') await b.yaz('PATCH', `v1/appStoreVersions/${s.id}`, { data: { type: 'appStoreVersions', id: s.id, attributes: { releaseType: 'MANUAL' } } }, 'Onaylanınca kendiliğinden çıkmayacak; yayına sen alacaksın');
  if (kademeli && !ilk && !await b.tek(`v1/appStoreVersions/${s.id}/appStoreVersionPhasedRelease`)) await b.yaz('POST', 'v1/appStoreVersionPhasedReleases', { data: { type: 'appStoreVersionPhasedReleases', attributes: { phasedReleaseState: 'INACTIVE' }, relationships: { appStoreVersion: il('appStoreVersions', s.id) } } }, 'Güncelleme 7 güne yayılarak dağıtılacak');

  const bekleyen = await b.hepsi(`v1/apps/${u.id}/reviewSubmissions?filter[platform]=IOS&filter[state]=READY_FOR_REVIEW,WAITING_FOR_REVIEW,IN_REVIEW,UNRESOLVED_ISSUES&limit=50`), engel = bekleyen.find(x => x.attributes.state !== 'READY_FOR_REVIEW');
  // Reddedilen gönderimi Apple yalnızca kendi sitesinden yeniden yollatıyor; paket hazır, son düğme sahibinde.
  if (engel?.attributes.state === 'UNRESOLVED_ISSUES') { b.planla('App Store: reddedilen gönderimi App Store Connect’te sen yeniden yollayacaksın; adımları araç gösterir'); return b.sana('Apple’ın reddettiği gönderimi yeniden yolla: üç dakikalık iş, kılavuzda adım adım.', `https://appstoreconnect.apple.com/apps/${u.id}`, 'apple-yeniden-gonder'); }
  if (engel && !dolu) throw new Error('Apple’da süren başka bir gönderim var.');
  // Yarım kalmış gönderimdeki parçalar yeniden eklenmez.
  const taslakG = bekleyen.find(x => x.attributes.state === 'READY_FOR_REVIEW'), ekli = new Set((taslakG ? (await b.al(`v1/reviewSubmissions/${taslakG.id}/items?limit=200&include=${ICINDE}`)).data : []).flatMap(x => Object.values(x.relationships ?? {}).map(r => r.data?.id)).filter(Boolean));
  // Apple geri çekilen gönderimin parçalarını bir süre "incelemede" bırakabiliyor. Onlar olmadan gönderilirse oyun ürünsüz incelenir.
  const sayilir = dolu && b.kuru ? [...ACIK, ...BEKLIYOR] : ACIK; let takili = [];
  const sec = (liste, ad) => { const v = liste.find(x => sayilir.includes(x.attributes?.state) || ekli.has(x.id)); if (!v && liste.some(x => ['READY_FOR_REVIEW', 'WAITING_FOR_REVIEW', 'IN_REVIEW'].includes(x.attributes?.state))) takili.push(ad); return v; };
  // Geri çekmeden sonra Apple ürünleri birkaç dakika geç bırakabiliyor; hepsi dönene kadar beklenir.
  let parca, abonelik;
  for (let tur = 0; ; tur++) {
    takili = []; parca = [['appStoreVersion', 'appStoreVersions', s.id, `${no} sürümü`]]; abonelik = [];
    for (const p of await b.hepsi(`v1/apps/${u.id}/inAppPurchasesV2?limit=200`)) { const v = sec(await b.hepsi(`v2/inAppPurchases/${p.id}/versions`), p.attributes.productId); if (v) parca.push(['inAppPurchaseVersion', 'inAppPurchaseVersions', v.id, p.attributes.productId]); }
    for (const g of await b.hepsi(`v1/apps/${u.id}/subscriptionGroups?limit=200`)) {
      const v = sec(await b.hepsi(`v1/subscriptionGroups/${g.id}/versions`), g.attributes.referenceName); if (v) parca.push(['subscriptionGroupVersion', 'subscriptionGroupVersions', v.id, `abonelik grubu ${g.attributes.referenceName}`]);
      const uye = await b.hepsi(`v1/subscriptionGroups/${g.id}/subscriptions?limit=200`); abonelik.push(...uye.map(x => x.attributes.state));
      for (const x of uye) { const y = sec(await b.hepsi(`v1/subscriptions/${x.id}/versions`), x.attributes.productId); if (y) parca.push(['subscriptionVersion', 'subscriptionVersions', y.id, x.attributes.productId]); }
    }
    const oyunMerkezi = bilgi.ozellikler.siralama && await b.tek(`v1/apps/${u.id}/gameCenterDetail`);
    if (oyunMerkezi) for (const [tur, alan] of [['Leaderboard', 'gameCenterLeaderboardVersion'], ['Achievement', 'gameCenterAchievementVersion']]) for (const x of await b.hepsi(`v1/gameCenterDetails/${oyunMerkezi.id}/gameCenter${tur}sV2?limit=200`)) { const v = sec(await b.hepsi(`v2/gameCenter${tur}s/${x.id}/versions`), `Game Center ${x.attributes.referenceName}`); if (v) parca.push([alan, alan + 's', v.id, `Game Center ${x.attributes.referenceName}`]); }
    if (!takili.length || b.kuru || !dolu || tur >= 40) break; if (!tur) b.de('Apple ürünleri henüz bırakmadı, bekleniyor'); await bekle(b.ara * 5);
  }

  // Apple ilk aboneliğin web sayfasından, sürümle birlikte gönderilmesini istiyor.
  if (abonelik.length && !abonelik.some(x => ['APPROVED', 'DEVELOPER_REMOVED_FROM_SALE', 'REMOVED_FROM_SALE'].includes(x))) return b.sana(`Bu uygulamanın ilk aboneliği. Apple ilkini API ile kabul etmiyor: App Store Connect'te ${no} sürüm sayfasında "In-App Purchases and Subscriptions" bölümünden abonelikleri ekle ve "Add for Review" ile gönder. Build ve bilgiler hazır.`, `https://appstoreconnect.apple.com/apps/${u.id}/distribution/ios/version/inflight`);
  if (takili.length) throw new Error(`Apple ${takili.length} parçayı hâlâ önceki gönderimde gösteriyor: ${takili.join(', ')}. Bunlar olmadan gönderilirse oyun ürünsüz incelenir, bu yüzden gönderilmedi. Gönderimi yeni geri çektiysen 10-15 dakika sonra yeniden dene. Ertesi gün hâlâ aynıysa Apple’a yaz: https://developer.apple.com/contact/`);
  const g = taslakG ?? (await b.yaz('POST', 'v1/reviewSubmissions', { data: { type: 'reviewSubmissions', attributes: { platform: 'IOS' }, relationships: { app: il('apps', u.id) } } })).data;
  b.planla(`App Store incelemesine GÖNDERİLECEK: ${parca.map(p => p[3]).join(', ')}`);
  for (const [alan, tur, id, ad] of parca) if (!ekli.has(id)) try { await b.yaz('POST', 'v1/reviewSubmissionItems', { data: { type: 'reviewSubmissionItems', relationships: { reviewSubmission: il('reviewSubmissions', g.id), [alan]: il(tur, id) } } }); } catch (h) { throw new Error(`"${ad}" gönderime eklenemedi, inceleme başlatılmadı. Apple: ${h.message}`); }
  await b.yaz('PATCH', `v1/reviewSubmissions/${g.id}`, { data: { type: 'reviewSubmissions', id: g.id, attributes: { submitted: true } } }); b.de(b.kuru ? '' : `${no} App Store incelemesine gönderildi`);
}

export async function appleYayinla(b, { bilgi }) {
  const u = await appleUygulama(b, bilgi), s = (await b.hepsi(`v1/apps/${u.id}/appStoreVersions?filter[platform]=IOS&limit=50`)).find(x => surumDurumu(x) === 'PENDING_DEVELOPER_RELEASE');
  if (!s) throw new Error('App Store’da onaylanıp yayınlanmayı bekleyen sürüm yok.');
  await b.yaz('POST', 'v1/appStoreVersionReleaseRequests', { data: { type: 'appStoreVersionReleaseRequests', relationships: { appStoreVersion: il('appStoreVersions', s.id) } } }, `App Store'da ${s.attributes.versionString} sürümü HERKESE AÇILACAK`);
}

/** Google'a üretim sürümünü önden denetletir; hiçbir şey yazmaz. null: kabul ediyor, 'taslak': ilk sürüm yalnızca taslak olur, yoksa Google'ın sözü. */
export async function playProva(b, { bilgi, kodlar }) {
  const h = await b.playDene(bilgi.kimlik, async yaz => {
    const kod = kodlar ?? await (async () => { const l = ((await yaz('GET', 'tracks/internal')).releases ?? []).filter(r => r.versionCodes?.length).sort((a, z) => Math.max(...z.versionCodes) - Math.max(...a.versionCodes))[0]; if (!l) throw new Error('Dahili testte paket yok. Önce Android paketi al.'); return l.versionCodes; })();
    await yaz('PUT', 'tracks/production', { track: 'production', releases: [{ name: 'prova', versionCodes: kod, status: 'completed' }] });
  });
  return !h ? null : /draft app/i.test(h.message) ? 'taslak' : h.message;
}
export async function playGonder(b, { oyun, bilgi, paket, oran, yeniPaket, incelemeyiIptal }) {
  oran = Number(oran) || 1; if (oran <= 0 || oran > 1) throw new Error('Dağıtım oranı 0 ile 1 arasında olmalı.');
  if (bilgi.yayinSekli !== 'otomatik' && oyun && !yapilanlar(oyun.id)['play-yonetilen']) b.planla('DİKKAT: Yönetilen yayınlama açık görünmüyor. Google onaylayınca oyun beklemeden herkese açılabilir');
  // Hiç yayınlanmamış uygulamada Google ilk üretim sürümünü yalnızca taslak olarak kabul eder; son düğme Play Console'dadır.
  const ILK = 'Google Play: ilk sürüm üretime taslak olarak konur. İncelemeye son gönderme düğmesi Play Console’da ve sende.', son_ = () => { yapildiYaz(oyun.id, 'play-ilk-gerek', true); b.sana('Google Play’de ilk sürümü sen gönderiyorsun: iki dakikalık iş, kılavuzda adım adım.', 'https://play.google.com/console', 'play-ilk-gonder'); };
  const gonder = ilk => b.taslak(bilgi.kimlik, async e => {
    const test = (await b.play('GET', `${e}/tracks/internal`)).releases ?? [], son = test.filter(r => r.versionCodes?.length).sort((a, z) => Math.max(...z.versionCodes) - Math.max(...a.versionCodes))[0];
    if (!son) throw new Error('Dahili testte build yok. Önce Android build alıp gönder.');
    const uretim = (await b.play('GET', `${e}/tracks/production`).catch(h => { if (h.durum === 404) return {}; throw h; })).releases ?? [], kod = Math.max(...son.versionCodes), tam = uretim.find(r => r.status === 'completed'), suren = uretim.find(r => ['inProgress', 'halted'].includes(r.status));
    if (uretim.some(r => r.status === 'draft' && r.versionCodes?.some(v => Number(v) === kod)) && !yeniPaket) return 'hazir';
    if (!(b.kuru && yeniPaket) && uretim.some(r => r.status !== 'draft' && r.versionCodes?.some(v => Number(v) >= kod))) throw new Error(`Üretimde zaten ${kod} ya da daha yeni bir build var.`);
    if (suren) throw new Error(`Üretimde ${suren.name} kademeli dağıtımda. Önce onu tamamla ya da durdur.`);
    const oranli = oran < 1 && tam, notlar = bilgi.diller.map(d => ({ language: playDili(d), text: okuVarsa(join(paket, `metinler/${d}.json`))?.google?.yenilikler })).filter(n => n.text), ad = son.name ?? String(kod);
    if (oran < 1 && !tam) b.sana('İlk üretim sürümü kademeli açılamaz; herkese açık gönderilecek.');
    await b.play('PUT', `${e}/tracks/production`, { track: 'production', releases: [{ name: ad, versionCodes: son.versionCodes, status: ilk ? 'draft' : oranli ? 'inProgress' : 'completed', ...(oranli ? { userFraction: oran } : {}), ...(notlar.length ? { releaseNotes: notlar } : {}) }, ...(oranli ? [tam] : [])] }, `Google Play üretime GÖNDERİLECEK: ${ad}${oranli ? `, oyuncuların %${Math.round(oran * 100)}'ine` : ', bütün oyunculara'}`);
    // Açıklamalar da aynı taslakta gider: ayrı gönderilirse ilki incelemeye girer, Google ikincisini kabul etmez.
    const liste = (await b.play('GET', `${e}/listings`).catch(h => { if (h.durum === 404) return {}; throw h; })).listings ?? [];
    for (const dil of bilgi.diller) {
      const m = okuVarsa(join(paket, `metinler/${dil}.json`))?.google, d = playDili(dil), eski = liste.find(x => x.language === d); if (!m || !eski) continue;
      const yeni = { title: m.ad, shortDescription: m.kisaAciklama, fullDescription: m.aciklama };
      if (Object.keys(yeni).some(k => yeni[k] !== eski[k])) await b.play('PUT', `${e}/listings/${d}`, { ...eski, ...yeni }, `Google Play ${dil} metinleri güncellenecek`);
    }
    return 'gitti';
  }, { iptalEt: Boolean(incelemeyiIptal) });
  if (b.kuru && incelemeyiIptal) b.planla('Google Play: süren inceleme varsa iptal edilir, yerine yeni paket incelenir');
  let sonuc; try { sonuc = await gonder(false); } catch (h) { if (!oyun || !/draft app/i.test(h.message)) throw h; b.de(ILK); await gonder(true); return son_(); }
  if (sonuc === 'hazir') return oyun && son_();
  // Listede ne yazıyorsa o olsun: Google'ın ne diyeceği onaydan önce öğrenilir.
  if (b.kuru) { const s = await playProva(b, { bilgi }).catch(() => null); if (s === 'taslak') b.planla(ILK); else if (s) b.planla(`DİKKAT: Google önden denetlemede şunu söyledi: ${s}`); return; }
  b.sana('Play Console’da "Yönetilen yayınlama" kapalıysa sürüm onaylanınca kendiliğinden herkese açılır; açıksa Yayınlamaya genel bakış sayfasından sen yayınlarsın.', 'https://play.google.com/console');
}

export async function playKademe(b, { bilgi, oran, durdur }) {
  await b.taslak(bilgi.kimlik, async e => {
    const r = (await b.play('GET', `${e}/tracks/production`)).releases ?? [], s = r.find(x => ['inProgress', 'halted'].includes(x.status)); if (!s) throw new Error('Kademeli dağıtımda bir sürüm yok.');
    const n = Number(oran); if (!durdur && !(n > 0 && n <= 1)) throw new Error('Dağıtım oranı 0 ile 1 arasında olmalı.');
    if (!durdur && s.status === 'inProgress' && n < 1 && n <= s.userFraction) throw new Error(`Şu an %${Math.round(s.userFraction * 100)}. Oran yalnızca artırılabilir.`);
    const { userFraction, ...kalan } = s, yeni = durdur ? { ...s, status: 'halted' } : n === 1 ? { ...kalan, status: 'completed' } : { ...s, status: 'inProgress', userFraction: n };
    await b.play('PUT', `${e}/tracks/production`, { track: 'production', releases: [yeni, ...(n === 1 && !durdur ? [] : r.filter(x => x !== s))] }, durdur ? `${s.name} dağıtımı DURDURULACAK` : `${s.name} oyuncuların %${Math.round(n * 100)}'ine açılacak`);
  });
}

/** Son yorumlar; yalnızca okur. Google son yedi günü verir. */
export async function yorumlar(b, { bilgi }) {
  const dene = async is => { try { return { liste: await is() }; } catch (h) { return { hata: h.message, liste: [] }; } };
  const [apple, play] = await Promise.all([
    dene(async () => { const u = await appleUygulama(b, bilgi), v = await b.al(`v1/apps/${u.id}/customerReviews?sort=-createdDate&limit=50&include=response`); return v.data.map(y => ({ id: y.id, puan: y.attributes.rating, baslik: y.attributes.title, metin: y.attributes.body, kisi: y.attributes.reviewerNickname, yer: y.attributes.territory, zaman: y.attributes.createdDate, cevap: v.included?.find(i => i.id === y.relationships?.response?.data?.id)?.attributes.responseBody ?? null })); }),
    dene(async () => ((await b.play('GET', `${bilgi.kimlik}/reviews?maxResults=50`)).reviews ?? []).map(y => { const k = y.comments?.find(c => c.userComment)?.userComment ?? {}, c = y.comments?.find(z => z.developerComment)?.developerComment; return { id: y.reviewId, puan: k.starRating, metin: k.text, kisi: y.authorName, yer: k.reviewerLanguage, surum: k.appVersionName, zaman: k.lastModified && new Date(Number(k.lastModified.seconds) * 1000).toISOString(), cevap: c?.text ?? null }; })),
  ]); return { apple, play, zaman: new Date().toISOString() };
}
export async function yorumCevapla(b, { bilgi, magaza, yorum, cevap }) {
  const m = String(cevap ?? '').trim(); if (!m) throw new Error('Cevap boş.');
  if (magaza === 'play') { if ([...m].length > 350) throw new Error('Google Play cevabı en çok 350 karakter olabilir.'); return b.play('POST', `${bilgi.kimlik}/reviews/${encodeURIComponent(yorum)}:reply`, { replyText: m }, `Google Play yorumuna herkese açık cevap yazılacak: "${m}"`); }
  return b.yaz('POST', 'v1/customerReviewResponses', { data: { type: 'customerReviewResponses', attributes: { responseBody: m }, relationships: { review: il('customerReviews', yorum) } } }, `App Store yorumuna herkese açık cevap yazılacak: "${m}"`);
}

/** Oyunu kilitleyen sürüm dosyası mağazadaki sürümden ileri gitmemeli. */
export async function surumDosyasi({ bilgi, magaza }, getir = fetch) {
  const adres = `${ayarlar().site}/${bilgi.slug}/version.json`; let v;
  try { const c = await getir(adres, { signal: AbortSignal.timeout(10000) }); if (c.status === 404) return { adres, durum: 'yok' }; if (!c.ok) throw new Error(`HTTP ${c.status}`); v = JSON.parse(await c.text()); } catch (h) { return { adres, durum: 'okunamadi', not: h.message }; }
  const en = []; (function gez(o) { for (const [k, x] of Object.entries(o ?? {})) if (x && typeof x === 'object') gez(x); else if (/version/i.test(k) && /^\d+(\.\d+)+$/.test(String(x))) en.push(String(x)); })(v);
  const istenen = en.sort(surumKiyas).at(-1), yayinda = [magaza?.apple?.surumler?.find(s => s.kod === 'READY_FOR_DISTRIBUTION')?.surum, magaza?.play?.kanallar?.find(k => k.kanal === 'production' && k.kod === 'PUBLISHED')?.surum?.match(/\d+(\.\d+)+/)?.[0]];
  const geride = yayinda.map((s, i) => istenen && (!s || surumKiyas(s, istenen) < 0) ? ['App Store', 'Google Play'][i] : null).filter(Boolean);
  return { adres, istenen, durum: geride.length ? 'ileri' : 'uygun', not: geride.length ? `Site ${istenen} istiyor ama ${geride.join(' ve ')} henüz o sürümü sunmuyor; oyuncular güncelleme ekranında kalır.` : null };
}
