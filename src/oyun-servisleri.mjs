// Game Center ve Play Games: sıralama tabloları ve başarımlar. Liste yayin/oyun-servisleri.json içindedir.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { okuVarsa, yaz } from './ortak.mjs';
import { il } from './baglanti.mjs';
import { appleDili, playDili } from './diller.mjs';
import { DUZENLENIR, appleUygulama, surumDurumu, yerel } from './sayfa.mjs';

const kimlikYolu = paket => join(paket, 'oyun-servisleri-kimlikleri.json');
export const satici = (bilgi, tur, id) => `${bilgi.kimlikIos ?? bilgi.kimlik}.${tur}.${id}`;
const liste = paket => { const l = okuVarsa(join(paket, 'oyun-servisleri.json')); if (!l) throw new Error('yayin/oyun-servisleri.json yok. Claude Code hazırlasın.'); return l; };

export async function gameCenter(b, { bilgi, paket, surum, asama }) {
  const l = liste(paket), u = await appleUygulama(b, bilgi), kimlikler = okuVarsa(kimlikYolu(paket), {});
  const d = await b.tek(`v1/apps/${u.id}/gameCenterDetail`) ?? (await b.yaz('POST', 'v1/gameCenterDetails', { data: { type: 'gameCenterDetails', relationships: { app: il('apps', u.id) } } }, 'Game Center bu uygulama için açılacak')).data;
  const kur = async (tur, x, ekAlan, metin, gorsel) => {
    const cogul = `gameCenter${tur}s`, vt = `gameCenter${tur}Versions`, yt = `gameCenter${tur}Localizations`, gt = `gameCenter${tur}Images`, kimlik = x.apple ?? satici(bilgi, tur === 'Leaderboard' ? 'board' : 'goal', x.id), ad = `Game Center ${tur === 'Leaderboard' ? 'tablosu' : 'başarımı'} ${x.id}`;
    let o = (await b.hepsi(`v1/gameCenterDetails/${d.id}/${cogul}V2?limit=200`)).find(y => y.attributes.vendorIdentifier === kimlik);
    o ??= (await b.yaz('POST', 'v2/' + cogul, { data: { type: cogul, attributes: { vendorIdentifier: kimlik, referenceName: x.id, ...ekAlan }, relationships: { gameCenterDetail: il('gameCenterDetails', d.id), versions: { data: [{ type: vt, id: '${v}' }] } } }, included: [{ type: vt, id: '${v}' }] }, `${ad} açılacak`)).data;
    (kimlikler[tur === 'Leaderboard' ? 'tablolar' : 'basarimlar'] ??= {})[x.id] = { ...kimlikler[tur === 'Leaderboard' ? 'tablolar' : 'basarimlar']?.[x.id], apple: kimlik };
    const v = (await b.hepsi(`v2/${cogul}/${o.id}/versions`)).sort((a, z) => (z.attributes?.version ?? 0) - (a.attributes?.version ?? 0))[0] ?? { id: 'kuru-v' };
    if (v.attributes?.state && !['PREPARE_FOR_SUBMISSION', 'REJECTED', 'DEVELOPER_REJECTED'].includes(v.attributes.state)) return;
    for (const dil of Object.keys(x.ad)) {
      const y = await yerel(b, { okuYolu: `v2/${vt}/${v.id}/localizations?limit=200`, yazYolu: 'v2/' + yt, tur: yt, ust: { version: il(vt, v.id) }, dil: appleDili(dil), alanlar: metin(dil), soz: `${ad} (${dil})` });
      if (gorsel && !await b.tek(`v2/${yt}/${y.id}/image`)) await b.yukle('v2', gt, { localization: il(yt, y.id) }, gorsel, undefined, false);
    }
  };
  for (const x of l.tablolar ?? []) await kur('Leaderboard', x, { defaultFormatter: 'INTEGER', submissionType: 'BEST_SCORE', scoreSortType: x.kucukIyi ? 'ASC' : 'DESC' }, dil => ({ name: x.ad[dil] }));
  for (const x of l.basarimlar ?? []) {
    const g = join(paket, 'gorseller', 'basarim', x.id + '.png');
    if (!existsSync(g)) b.sana(`Başarım görseli yok: yayin/gorseller/basarim/${x.id}.png (1024x1024, saydam olmayan). Apple görselsiz kabul etmiyor.`);
    await kur('Achievement', x, { points: x.puan, showBeforeEarned: !x.gizli, repeatable: false }, dil => ({ name: x.ad[dil], beforeEarnedDescription: x.aciklama[dil], afterEarnedDescription: x.sonra?.[dil] ?? x.aciklama[dil] }), existsSync(g) ? g : null);
  }
  const s = (await b.hepsi(`v1/apps/${u.id}/appStoreVersions?filter[platform]=IOS&limit=50`)).find(y => DUZENLENIR.includes(surumDurumu(y)));
  if (s) {
    const k = await b.tek(`v1/appStoreVersions/${s.id}/gameCenterAppVersion`) ?? (await b.yaz('POST', 'v1/gameCenterAppVersions', { data: { type: 'gameCenterAppVersions', relationships: { appStoreVersion: il('appStoreVersions', s.id) } } })).data;
    if (!k.attributes?.enabled) await b.yaz('PATCH', `v1/gameCenterAppVersions/${k.id}`, { data: { type: 'gameCenterAppVersions', id: k.id, attributes: { enabled: true } } }, `App Store ${s.attributes.versionString} sürümünde Game Center açılacak`);
  }
  // Zincirde sürümü bir önceki adım açar; plan bunu baştan söyler.
  else if (b.kuru && asama && surum) b.planla(`App Store ${surum} sürümünde Game Center açılacak`);
  if (!b.kuru) yaz(kimlikYolu(paket), kimlikler);
}

export async function playGames(b, { bilgi, paket, asama }) {
  const l = liste(paket), kimlikler = okuVarsa(kimlikYolu(paket), {}), proje = String(l.playProje ?? '').trim();
  if (!/^\d+$/.test(proje)) return b.sana('Play Console’da Play Games Hizmetleri, Kurulum ve yönetim bölümünde projeyi bir kez aç; proje numarasını yayin/oyun-servisleri.json içine "playProje" olarak yaz.', 'https://play.google.com/console', 'play-oyun-proje');
  // Google yalnızca Play Console'da oyuna eklenmiş dilleri kabul eder; kalanlar sonraki çalıştırmaya kalır.
  // Zincir, daha önce kabul edilmeyen dilleri her seferinde yeniden önermez; bu işi tek başına çalıştırınca yeniden denenir.
  const olmayan = new Set(asama ? kimlikler.atlananDiller ?? [] : []), sozler = m => ({ translations: Object.keys(m).map(d => ({ locale: playDili(d), value: m[d] })).filter(t => !olmayan.has(t.locale)) });
  const gonder = async (yontem, yol, govde, soz) => { for (let ilk = true; ; ilk = false) try { return await b.oyun(yontem, yol, govde(), ilk ? soz : undefined); } catch (h) { const d = /The locale (\S+) in the .* not supported by the application/.exec(h.message)?.[1]; if (!d || d === 'en-US' || olmayan.has(d)) throw h; olmayan.add(d); } };
  const esit = (x, y) => ['name', 'description'].every(a => !y[a] || y[a].translations.every(t => x?.[a]?.translations?.some(z => z.locale === t.locale && z.value === t.value)));
  for (const [tur, alan, kayitlar] of [['leaderboards', 'tablolar', l.tablolar ?? []], ['achievements', 'basarimlar', l.basarimlar ?? []]]) {
    const var_ = (await b.oyun('GET', `applications/${proje}/${tur}?maxResults=200`)).items ?? [];
    for (const [i, x] of kayitlar.entries()) {
      const kutu = kimlikler[alan] ??= {}, bilinen = x.google ?? kutu[x.id]?.google, tablo = tur === 'leaderboards', metin = () => ({ name: sozler(x.ad), ...(tablo ? {} : { description: sozler(x.aciklama) }) });
      let o = var_.find(y => y.id === bilinen) ?? var_.find(y => (y.draft ?? y.published)?.name?.translations?.some(t => t.value === x.ad.en));
      if (!o) o = await gonder('POST', `applications/${proje}/${tur}`, () => tablo ? { scoreOrder: x.kucukIyi ? 'SMALLER_IS_BETTER' : 'LARGER_IS_BETTER', draft: { ...metin(), sortRank: i + 1, scoreFormat: { numberFormatType: 'NUMERIC', numDecimalPlaces: 0 } } } : { achievementType: 'STANDARD', initialState: x.gizli ? 'HIDDEN' : 'REVEALED', draft: { ...metin(), pointValue: x.puan, sortRank: i + 1 } }, `Play Games ${tablo ? 'tablosu' : 'başarımı'} açılacak: ${x.id}`);
      else if (!esit(o.draft ?? o.published, metin())) { const eski = o; o = await gonder('PUT', `${tur}/${eski.id}`, () => ({ ...eski, draft: { ...(eski.draft ?? eski.published), ...metin() } }), `Play Games metni güncellenecek: ${x.id}`); }
      kutu[x.id] = { ...kutu[x.id], google: o.id ?? bilinen };
    }
  }
  if (olmayan.size) kimlikler.atlananDiller = [...olmayan]; else delete kimlikler.atlananDiller;
  if (olmayan.size) b.sana(`Play Games’e eklenmemiş diller atlandı: ${[...olmayan].join(', ')}. İstersen Play Console’da bu dilleri ekle, sonra “Game Center ve Play Games” işini tek başına yeniden çalıştır.`, 'https://play.google.com/console');
  if (!b.kuru) yaz(kimlikYolu(paket), kimlikler);
  b.sana(l.basarimlar?.length ? 'Play Console’da başarım görsellerini ekle ve Play Games ayarlarını yayınla; bunların API’si yok.' : 'Play Console’da Play Games ayarlarını bir kez yayınla; Google bunu araca açmıyor.', 'https://play.google.com/console', 'play-oyun-simge');
}
