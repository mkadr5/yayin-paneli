// Prova: göndermeden önce iki mağazaya da bakılır. Google'a geçici bir taslak denetletilir (kaydedilmez); Apple tarafı okunarak denetlenir,
// çünkü Apple'da gönderim taslağı açmak görselleri kilitler. Bu dosya mağazada hiçbir şeyi değiştirmez.
import { join } from 'node:path';
import { VERI, okuVarsa, yaz } from './ortak.mjs';
import { Baglam } from './baglanti.mjs';
import { appleBuild, playProva } from './gonder.mjs';
import { sonArsiv } from './derle.mjs';
import { insanca } from './hatalar.mjs';
import { gorevler } from './kilavuz.mjs';
import { INCELEMEDE, DUZENLENIR, appleSayfa, appleUygulama, playSayfa, surumDurumu } from './sayfa.mjs';
import { appleUrunler, playUrunler } from './urunler.mjs';

const YOL = join(VERI, 'prova.json');
export const provaKaydi = oyun => okuVarsa(YOL, {})[oyun.id] ?? null;
// durum: tamam, engel (göndermeyi durdurur), arac (gönderirken ya da mağazayı doldururken araç yapar), sende (yalnızca sahibi bilir)
export async function prova(b, c) {
  const { oyun, bilgi } = c, liste = [], oz = bilgi.ozellikler ?? {}, g = new Map(gorevler(oyun).map(x => [x.id, x])), kuru = () => new Baglam({ kuru: true, getir: b.getir, ara: b.ara });
  const ek = (magaza, ad, durum, not = '', yer = {}) => { liste.push({ magaza, ad, durum, not, ...yer }); b.de(`${magaza}, ${ad}: ${{ tamam: 'tamam', engel: 'ENGEL', arac: 'araç yapacak', sende: 'sen bakmalısın' }[durum]}${not ? `. ${not}` : ''}`); };
  const bak = async (magaza, ad, is) => { try { const s = await is(); if (s) ek(magaza, ad, ...s); } catch (h) { ek(magaza, ad, 'engel', insanca(h.message)); } };
  // Mağazadaki ile paketteki aynı mı? Fark varsa hangi işin çalışacağı söylenir.
  const fark = async (is, tur, kac = 2) => { const k = kuru(); await is(k, { ...c, atlanan: undefined }); return k.plan.length ? ['arac', `${k.plan.length} değişiklik henüz mağazada değil: ${k.plan.slice(0, kac).join('; ')}`, { is: tur }] : ['tamam', '']; };
  const formlar = (magaza, idler) => { for (const id of idler) { const x = g.get(id); if (x && !x.istege) ek(magaza, x.ad, x.tamam ? 'tamam' : 'sende', x.tamam ? '' : 'Bunu mağaza araca göstermiyor; yaptıysan kılavuzda “Yaptım”a bas.', { kilavuz: id }); } };

  if (bilgi.platform?.ios !== false) {
    const A = 'App Store'; let u = null, s = null, inceleme = false;
    await bak(A, 'Uygulama kaydı', async () => { u = await appleUygulama(b, bilgi); const l = await b.hepsi(`v1/apps/${u.id}/appStoreVersions?filter[platform]=IOS&limit=50`), d = l.find(x => INCELEMEDE.includes(surumDurumu(x))); s = l.find(x => DUZENLENIR.includes(surumDurumu(x))); inceleme = Boolean(d); return d ? ['tamam', `${d.attributes.versionString} zaten gönderilmiş`] : s ? ['tamam', `${s.attributes.versionString} gönderilebilir`] : ['engel', 'Gönderilecek sürüm yok. Önce mağaza sayfasını doldur.', { is: 'magaza' }]; });
    if (u && s && !inceleme) {
      await bak(A, 'iPhone paketi', async () => { const y = await appleBuild(b, u, s.attributes.versionString), a = sonArsiv(oyun); return !y ? ['engel', 'App Store Connect’te bu sürüm için hazır paket yok.', { is: 'ios' }] : a && a.build > Number(y.attributes.version) ? ['engel', `Son aldığın paket (${a.build}) yüklenmemiş; mağazadaki ${y.attributes.version}.`, { is: 'iosyukle' }] : ['tamam', `Build ${y.attributes.version}`]; });
      await bak(A, 'Mağaza sayfası', () => fark(appleSayfa, 'magaza'));
      if (oz.satinAlma) {
        await bak(A, 'Ürünler', () => fark(appleUrunler, 'urunler'));
        await bak(A, 'Ürün bilgileri', async () => { const l = (await b.hepsi(`v1/apps/${u.id}/inAppPurchasesV2?limit=200`)).filter(p => p.attributes.state === 'MISSING_METADATA'); return l.length ? ['engel', `Eksik bilgisi olan ürün: ${l.map(p => p.attributes.productId.split('.').at(-1)).join(', ')}. En sık neden satın alma ekranı görselinin olmaması.`, { is: 'urunler' }] : ['tamam', '']; });
      }
      await bak(A, 'Uygulama fiyatı', async () => { const p = await b.tek(`v1/apps/${u.id}/appPriceSchedule`), n = p ? await b.hepsi(`v1/appPriceSchedules/${p.id}/manualPrices?limit=50`).catch(() => []) : []; return n.length ? ['tamam', ''] : ['arac', 'Gönderirken ayarlanacak']; });
      if (!u.attributes.contentRightsDeclaration) ek(A, 'İçerik hakları sorusu', 'sende', 'App Store Connect > App Information > Content Rights bölümünde “içerik üçüncü taraf mı?” sorusuna cevap ver.');
      formlar(A, ['apple-gizlilik']);
    }
  }
  if (bilgi.platform?.android !== false) {
    const P = 'Google Play';
    await bak(P, 'Sürümü kabul eder mi?', async () => { const h = await playProva(b, { bilgi }); return h === null ? ['tamam', 'Google denetledi, sorun yok'] : h === 'taslak' ? ['tamam', 'İlk sürüm: araç taslağı koyar, son düğmeye sen basarsın'] : ['engel', insanca(h)]; });
    await bak(P, 'Mağaza sayfası', () => fark(playSayfa, 'magaza'));
    if (oz.satinAlma) await bak(P, 'Ürünler', () => fark(playUrunler, 'urunler'));
    formlar(P, ['play-icerik', 'play-magaza-ayar', 'play-ulkeler']);
  }
  const s = { zaman: new Date().toISOString(), liste, engel: liste.filter(x => x.durum === 'engel').length, sende: liste.filter(x => x.durum === 'sende').length }; yaz(YOL, { ...okuVarsa(YOL, {}), [oyun.id]: s });
  b.de(s.engel ? `${s.engel} engel var; önce onları çöz.` : 'Göndermeyi durduracak bir şey görünmüyor.'); return s;
}
