// Satın alma ürünleri ve abonelikler, iki mağazada. Var olanı korur; yalnızca eksik ya da farklı olanı yazar.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { okuVarsa } from './ortak.mjs';
import { il } from './baglanti.mjs';
import { appleDili, playDili } from './diller.mjs';
import { appleUygulama, yerel } from './sayfa.mjs';

const SURE = { P1W: 'ONE_WEEK', P1M: 'ONE_MONTH', P2M: 'TWO_MONTHS', P3M: 'THREE_MONTHS', P6M: 'SIX_MONTHS', P1Y: 'ONE_YEAR' };
const DENEME = { P3D: 'THREE_DAYS', P1W: 'ONE_WEEK', P2W: 'TWO_WEEKS', P1M: 'ONE_MONTH', P2M: 'TWO_MONTHS', P3M: 'THREE_MONTHS', P6M: 'SIX_MONTHS', P1Y: 'ONE_YEAR' };
export const SURELER = Object.keys(SURE), DENEMELER = Object.keys(DENEME);
const ACIK = ['PREPARE_FOR_SUBMISSION', 'REJECTED', 'DEVELOPER_REJECTED'], SIRADA = ['READY_FOR_REVIEW', 'WAITING_FOR_REVIEW', 'IN_REVIEW', 'ACCEPTED'];
const kurus = usd => ({ currencyCode: 'USD', units: String(Math.trunc(usd)), nanos: Math.round((usd - Math.trunc(usd)) * 100) * 1e7 });
export const urunListesi = paket => okuVarsa(join(paket, 'urunler.json'), []);

/** Apple'da ürün metni bir "metin sürümüne" yazılır; onaylanan değişmez, yenisi açılır. */
async function metinler(b, { tur, ustAlan, ustTur, ustId, versiyonYolu, yazTur, alanlar, ad }) {
  const v = await b.hepsi(versiyonYolu), acik = v.find(x => ACIK.includes(x.attributes.state));
  if (!acik && v.some(x => SIRADA.includes(x.attributes.state))) return b.de(`${ad}: metni Apple incelemesinde, dokunulmadı`);
  const son = v.sort((x, y) => (y.attributes.version ?? 0) - (x.attributes.version ?? 0))[0];
  if (!acik && son) {
    const m = await b.hepsi(`v1/${tur}/${son.id}/localizations?limit=200`);
    if (Object.entries(alanlar).every(([d, a]) => { const x = m.find(y => y.attributes.locale === d); return x && Object.entries(a).every(([k, z]) => (x.attributes[k] ?? null) === z); })) return;
  }
  const hedef = acik ?? (await b.yaz('POST', 'v1/' + tur, { data: { type: tur, relationships: { [ustAlan]: il(ustTur, ustId) } } }, son && `${ad}: yeni metin sürümü açılacak`)).data;
  for (const [d, a] of Object.entries(alanlar)) await yerel(b, { okuYolu: `v1/${tur}/${hedef.id}/localizations?limit=200`, yazYolu: 'v2/' + yazTur, tur: yazTur, ust: { version: il(tur, hedef.id) }, dil: d, alanlar: a, soz: `${ad} (${d})` });
}
const cevir = (x, cevirici) => Object.fromEntries(Object.keys(x.ad).map(d => [cevirici(d), { name: x.ad[d], description: x.aciklama?.[d] ?? x.aciklama?.en }]));

/** Reddedilmiş görsel silinip yenisi konur; iyi durumdakine dokunulmaz. */
async function incelemeGorseli(b, okuYolu, tur, iliski, dosya, ad) {
  const g = await b.tek(okuYolu);
  if (g && g.attributes.assetDeliveryState?.state !== 'FAILED') return;
  if (!dosya) return b.sana(`${ad}: Apple satın alma ekranının görüntüsünü istiyor. Claude Code "yayin/gorseller/satin-alma.png" dosyasını üretsin, sonra bu işi yeniden çalıştır.`);
  if (g) await b.yaz('DELETE', `v1/${tur}/${g.id}`);
  const y = await b.yukle('v1', tur, iliski, dosya, `${ad}: inceleme görseli yüklenecek`); await b.islendi(`v1/${tur}/${y.id}`, 'inceleme görseli');
}

export async function appleUrunler(b, { bilgi, paket }) {
  const liste = urunListesi(paket), u = await appleUygulama(b, bilgi), gorselYol = join(paket, 'gorseller', 'satin-alma.png'), gorsel = existsSync(gorselYol) ? gorselYol : null;
  const ulke = (await b.hepsi('v1/territories?limit=200')).map(t => ({ type: 'territories', id: t.id }));
  const var_ = await b.hepsi(`v1/apps/${u.id}/inAppPurchasesV2?limit=200`);
  for (const x of liste.filter(x => x.tur !== 'abonelik')) {
    const tur = x.tur === 'tuketilir' ? 'CONSUMABLE' : 'NON_CONSUMABLE'; let p = var_.find(y => y.attributes.productId === x.id);
    if (p && p.attributes.inAppPurchaseType !== tur) throw new Error(`${x.id} Apple'da başka türde açılmış. Tür sonradan değişmez; yeni bir kimlik kullan.`);
    p ??= (await b.yaz('POST', 'v2/inAppPurchases', { data: { type: 'inAppPurchases', attributes: { productId: x.id, name: x.ad.en, inAppPurchaseType: tur }, relationships: { app: il('apps', u.id) } } }, `App Store ürünü açılacak: ${x.id}, $${x.usd}`)).data;
    await metinler(b, { tur: 'inAppPurchaseVersions', ustAlan: 'inAppPurchase', ustTur: 'inAppPurchases', ustId: p.id, versiyonYolu: `v2/inAppPurchases/${p.id}/versions`, yazTur: 'inAppPurchaseLocalizations', alanlar: cevir(x, appleDili), ad: `App Store ${x.id}` });
    if (!await b.tek(`v2/inAppPurchases/${p.id}/inAppPurchaseAvailability`)) await b.yaz('POST', 'v1/inAppPurchaseAvailabilities', { data: { type: 'inAppPurchaseAvailabilities', attributes: { availableInNewTerritories: true }, relationships: { inAppPurchase: il('inAppPurchases', p.id), availableTerritories: { data: ulke } } } });
    const plan = await b.tek(`v2/inAppPurchases/${p.id}/iapPriceSchedule`), eski = plan && Number((await b.al(`v1/inAppPurchasePriceSchedules/${plan.id}/manualPrices?filter[territory]=USA&include=inAppPurchasePricePoint`)).included?.find(i => i.type === 'inAppPurchasePricePoints')?.attributes.customerPrice);
    if (eski !== x.usd) {
      const n = b.kuru && p.id.startsWith('kuru-') ? { id: 'kuru-fiyat' } : (await b.hepsi(`v2/inAppPurchases/${p.id}/pricePoints?filter[territory]=USA&limit=8000`)).find(y => Number(y.attributes.customerPrice) === x.usd);
      if (!n) throw new Error(`App Store'da $${x.usd} fiyat noktası yok (${x.id}).`);
      await b.yaz('POST', 'v1/inAppPurchasePriceSchedules', { data: { type: 'inAppPurchasePriceSchedules', relationships: { inAppPurchase: il('inAppPurchases', p.id), baseTerritory: il('territories', 'USA'), manualPrices: { data: [{ type: 'inAppPurchasePrices', id: '${f}' }] } } }, included: [{ type: 'inAppPurchasePrices', id: '${f}', attributes: { startDate: null }, relationships: { inAppPurchasePricePoint: il('inAppPurchasePricePoints', n.id) } }] }, eski ? `App Store ${x.id} fiyatı $${eski} yerine $${x.usd} olacak` : undefined);
    }
    await incelemeGorseli(b, `v2/inAppPurchases/${p.id}/appStoreReviewScreenshot`, 'inAppPurchaseAppStoreReviewScreenshots', { inAppPurchaseV2: il('inAppPurchases', p.id) }, gorsel, `App Store ${x.id}`);
  }
  await appleAbonelikler(b, { liste: liste.filter(x => x.tur === 'abonelik'), u, ulke, gorsel, bilgi });
}

async function appleAbonelikler(b, { liste, u, ulke, gorsel, bilgi }) {
  if (!liste.length) return;
  const gruplar = await b.hepsi(`v1/apps/${u.id}/subscriptionGroups?limit=200`);
  for (const ad of new Set(liste.map(x => x.grup ?? 'Premium'))) {
    const uyeler = liste.filter(x => (x.grup ?? 'Premium') === ad);
    const g = gruplar.find(y => y.attributes.referenceName === ad) ?? (await b.yaz('POST', 'v1/subscriptionGroups', { data: { type: 'subscriptionGroups', attributes: { referenceName: ad }, relationships: { app: il('apps', u.id) } } }, `App Store abonelik grubu açılacak: ${ad}`)).data;
    const adlar = uyeler[0].grupAdi ?? Object.fromEntries(Object.keys(uyeler[0].ad).map(d => [d, ad]));
    await metinler(b, { tur: 'subscriptionGroupVersions', ustAlan: 'subscriptionGroup', ustTur: 'subscriptionGroups', ustId: g.id, versiyonYolu: `v1/subscriptionGroups/${g.id}/versions`, yazTur: 'subscriptionGroupLocalizations', alanlar: Object.fromEntries(Object.entries(adlar).map(([d, m]) => [appleDili(d), { name: m }])), ad: `App Store grubu ${ad}` });
    const var_ = await b.hepsi(`v1/subscriptionGroups/${g.id}/subscriptions?limit=200`);
    for (const [i, x] of uyeler.entries()) {
      let s = var_.find(y => y.attributes.productId === x.id);
      s ??= (await b.yaz('POST', 'v1/subscriptions', { data: { type: 'subscriptions', attributes: { name: x.ad.en, productId: x.id, familySharable: false, subscriptionPeriod: SURE[x.sure], groupLevel: x.duzey ?? i + 1 }, relationships: { group: il('subscriptionGroups', g.id) } } }, `App Store aboneliği açılacak: ${x.id}, $${x.usd}, süre ${x.sure}`)).data;
      await metinler(b, { tur: 'subscriptionVersions', ustAlan: 'subscription', ustTur: 'subscriptions', ustId: s.id, versiyonYolu: `v1/subscriptions/${s.id}/versions`, yazTur: 'subscriptionLocalizations', alanlar: cevir(x, appleDili), ad: `App Store ${x.id}` });
      if (!await b.tek(`v1/subscriptions/${s.id}/subscriptionAvailability`)) await b.yaz('POST', 'v1/subscriptionAvailabilities', { data: { type: 'subscriptionAvailabilities', attributes: { availableInNewTerritories: true }, relationships: { subscription: il('subscriptions', s.id), availableTerritories: { data: ulke } } } });
      // Yarım kalan fiyatlar tamamlanır; var olan fiyata dokunulmaz, çünkü mevcut abonelere zam anlamına gelebilir.
      const fiyatli = new Set((await b.al(`v1/subscriptions/${s.id}/prices?include=territory&limit=200`)).data?.map(y => y.relationships?.territory?.data?.id));
      if (fiyatli.size < ulke.length) {
        b.planla(`App Store ${x.id}: ${ulke.length - fiyatli.size} ülkeye fiyat yazılacak ($${x.usd} karşılığı)`);
        if (!b.kuru) {
          const n = (await b.hepsi(`v1/subscriptions/${s.id}/pricePoints?filter[territory]=USA&limit=8000`)).find(y => Number(y.attributes.customerPrice) === x.usd);
          if (!n) throw new Error(`App Store'da $${x.usd} abonelik fiyat noktası yok (${x.id}).`);
          const noktalar = [['USA', n.id], ...(await b.hepsi(`v1/subscriptionPricePoints/${n.id}/equalizations?include=territory&limit=8000`)).map(y => [y.relationships.territory.data.id, y.id])].filter(([t]) => !fiyatli.has(t));
          for (const [t, id] of noktalar) await b.yaz('POST', 'v1/subscriptionPrices', { data: { type: 'subscriptionPrices', attributes: { preserveCurrentPrice: false }, relationships: { subscription: il('subscriptions', s.id), subscriptionPricePoint: il('subscriptionPricePoints', id), territory: il('territories', t) } } });
          b.de(`${x.id}: ${noktalar.length} ülkeye fiyat yazıldı`);
        }
      }
      if (x.deneme) {
        const o = new Set((await b.al(`v1/subscriptions/${s.id}/introductoryOffers?include=territory&limit=200`)).data?.map(y => y.relationships?.territory?.data?.id)), kalan = ulke.filter(t => !o.has(t.id));
        if (kalan.length) { b.planla(`App Store ${x.id}: ${kalan.length} ülkede ücretsiz deneme (${x.deneme})`);
          for (const t of kalan) await b.yaz('POST', 'v1/subscriptionIntroductoryOffers', { data: { type: 'subscriptionIntroductoryOffers', attributes: { offerMode: 'FREE_TRIAL', duration: DENEME[x.deneme], numberOfPeriods: 1 }, relationships: { subscription: il('subscriptions', s.id), territory: il('territories', t.id) } } }); }
      }
      await incelemeGorseli(b, `v1/subscriptions/${s.id}/appStoreReviewScreenshot`, 'subscriptionAppStoreReviewScreenshots', { subscription: il('subscriptions', s.id) }, gorsel, `App Store ${x.id}`);
    }
  }
}

const bul404 = h => { if (h.durum === 404) return null; throw h; };
const usdFiyat = p => p && Number(p.units ?? 0) + Number(p.nanos ?? 0) / 1e9;
export async function playUrunler(b, { bilgi, paket }) {
  const k = bilgi.kimlik;
  for (const x of urunListesi(paket)) {
    const metin = Object.keys(x.ad).map(d => ({ languageCode: playDili(d), title: x.ad[d], description: x.aciklama?.[d] ?? x.aciklama?.en }));
    const ayni = eski => metin.every(m => { const e = eski?.find(y => y.languageCode === m.languageCode); return e && e.title === m.title && e.description === m.description; });
    const fiyatlar = () => b.istek('play', 'POST', `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${k}/pricing:convertRegionPrices`, { price: kurus(x.usd) });
    if (x.tur !== 'abonelik') {
      const e = await b.play('GET', `${k}/oneTimeProducts/${x.id}`).catch(bul404), sec = e?.purchaseOptions?.find(y => y.buyOption), fiyat = usdFiyat(sec?.regionalPricingAndAvailabilityConfigs?.find(r => r.regionCode === 'US')?.price);
      // Metin değişince panelde ülkeye özel girilmiş fiyatlar silinmesin diye fiyat yalnızca farklıysa gönderilir.
      const fiyatDegisti = !sec || Math.abs(fiyat - x.usd) > 0.001, alan = [!ayni(e?.listings) && 'listings', fiyatDegisti && 'purchaseOptions'].filter(Boolean);
      if (alan.length) {
        const f = await fiyatlar(), id = sec?.purchaseOptionId ?? 'buy', q = new URLSearchParams({ updateMask: alan.join(','), allowMissing: 'true', 'regionsVersion.version': f.regionVersion.version });
        await b.play('PATCH', `${k}/onetimeproducts/${x.id}?${q}`, { packageName: k, productId: x.id, ...(alan.includes('listings') ? { listings: metin } : {}), ...(fiyatDegisti ? { purchaseOptions: [{ purchaseOptionId: id, buyOption: { legacyCompatible: true, multiQuantityEnabled: false },
          regionalPricingAndAvailabilityConfigs: Object.values(f.convertedRegionPrices).map(r => ({ regionCode: r.regionCode, price: r.price, availability: 'AVAILABLE' })), newRegionsConfig: { availability: 'AVAILABLE', usdPrice: f.convertedOtherRegionsPrice.usdPrice, eurPrice: f.convertedOtherRegionsPrice.eurPrice } }, ...(e?.purchaseOptions ?? []).filter(y => y !== sec)] } : {}) },
          e ? `Google Play ${x.id}: ${[alan.includes('listings') && 'metin', fiyatDegisti && `fiyat ${fiyat ? '$' + fiyat + ' yerine ' : ''}$${x.usd}`].filter(Boolean).join(' ve ')} güncellenecek` : `Google Play ürünü açılacak: ${x.id}, $${x.usd}`);
      }
      if (sec?.state !== 'ACTIVE') await b.play('POST', `${k}/oneTimeProducts/${x.id}/purchaseOptions:batchUpdateStates`, { requests: [{ activatePurchaseOptionRequest: { packageName: k, productId: x.id, purchaseOptionId: sec?.purchaseOptionId ?? 'buy' } }] }, e && `Google Play ${x.id}: satışa açılacak`);
      continue;
    }
    const plan = 'p-' + x.sure.toLowerCase(), e = await b.play('GET', `${k}/subscriptions/${x.id}`).catch(bul404), var_ = e?.basePlans?.find(p => p.autoRenewingBasePlanType?.billingPeriodDuration === x.sure), id = var_?.basePlanId ?? plan;
    if (!e || !var_) {
      const f = await fiyatlar(), yeni = { basePlanId: plan, autoRenewingBasePlanType: { billingPeriodDuration: x.sure, gracePeriodDuration: x.sure === 'P1W' ? 'P3D' : 'P7D', resubscribeState: 'RESUBSCRIBE_STATE_ACTIVE', legacyCompatible: true },
        regionalConfigs: Object.values(f.convertedRegionPrices).map(r => ({ regionCode: r.regionCode, price: r.price, newSubscriberAvailability: true })), otherRegionsConfig: { usdPrice: f.convertedOtherRegionsPrice.usdPrice, eurPrice: f.convertedOtherRegionsPrice.eurPrice, newSubscriberAvailability: true } };
      const surum = '&regionsVersion.version=' + f.regionVersion.version;
      if (!e) await b.play('POST', `${k}/subscriptions?productId=${x.id}${surum}`, { packageName: k, productId: x.id, listings: metin, basePlans: [yeni] }, `Google Play aboneliği açılacak: ${x.id}, $${x.usd}, süre ${x.sure}`);
      else await b.play('PATCH', `${k}/subscriptions/${x.id}?updateMask=basePlans${surum}`, { packageName: k, productId: x.id, basePlans: [...(e.basePlans ?? []), yeni] }, `Google Play ${x.id}: ${x.sure} planı eklenecek`);
    } else {
      const f = usdFiyat(var_.regionalConfigs?.find(r => r.regionCode === 'US')?.price);
      if (f && Math.abs(f - x.usd) > 0.001) b.sana(`${x.id}: Google Play fiyatı $${f}, urunler.json'da $${x.usd}. Abonelik fiyatını mevcut aboneleri etkilememesi için Play Console'da kendin değiştir.`, 'https://play.google.com/console');
    }
    if (e && !ayni(e.listings)) await b.play('PATCH', `${k}/subscriptions/${x.id}?updateMask=listings&regionsVersion.version=${(await fiyatlar()).regionVersion.version}`, { packageName: k, productId: x.id, listings: metin }, `Google Play ${x.id}: metin güncellenecek`);
    if (var_?.state !== 'ACTIVE') await b.play('POST', `${k}/subscriptions/${x.id}/basePlans/${id}:activate`, { packageName: k, productId: x.id, basePlanId: id }, e && `Google Play ${x.id}: plan satışa açılacak`);
    if (x.deneme) {
      const o = var_ ? (await b.play('GET', `${k}/subscriptions/${x.id}/basePlans/${id}/offers`).catch(bul404))?.subscriptionOffers ?? [] : [], ucretsiz = o.find(y => y.phases?.some(p => p.regionalConfigs?.some(r => r.free) || p.otherRegionsConfig?.free));
      if (!ucretsiz) {
        const f = await fiyatlar(), bolge = Object.values(f.convertedRegionPrices).map(r => r.regionCode), oid = 'deneme-' + x.deneme.toLowerCase();
        await b.play('POST', `${k}/subscriptions/${x.id}/basePlans/${id}/offers?offerId=${oid}&regionsVersion.version=${f.regionVersion.version}`, { packageName: k, productId: x.id, basePlanId: id, offerId: oid,
          phases: [{ duration: x.deneme, recurrenceCount: 1, regionalConfigs: bolge.map(r => ({ regionCode: r, free: {} })), otherRegionsConfig: { free: {} } }], regionalConfigs: bolge.map(r => ({ regionCode: r, newSubscriberAvailability: true })), otherRegionsConfig: { otherRegionsNewSubscriberAvailability: true }, targeting: { acquisitionRule: { scope: { thisSubscription: {} } } } }, `Google Play ${x.id}: ücretsiz deneme (${x.deneme}) eklenecek`);
        await b.play('POST', `${k}/subscriptions/${x.id}/basePlans/${id}/offers/${oid}:activate`, { packageName: k, productId: x.id, basePlanId: id, offerId: oid });
      }
    }
  }
}
