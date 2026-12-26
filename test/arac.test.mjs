import { T, koy, paket, png, unity } from './ortam.mjs';
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { join } from 'node:path'; import { request } from 'node:http';
const { kontrolEt } = await import('../src/kontrol.mjs'), { hazirlikPromptu, yasalHazirla } = await import('../src/hazirlik.mjs'), { oyunEkle, durumuYenile, soruCevapla } = await import('../src/islem.mjs'), { tara } = await import('../src/proje.mjs'), { cevapla } = await import('../src/mcp.mjs'), { panel } = await import('../src/panel.mjs'), { maskele, oyunYoldan } = await import('../src/ortak.mjs');
const yasalModul = await import('../src/yasal.mjs');
koy('oyunlar.json', []);
const kok = unity(), y = paket(kok), oyun = oyunEkle(kok), dosya = x => join(y, x).slice(T.length + 1), oku = x => JSON.parse(readFileSync(join(y, x), 'utf8'));

test('proje taranır, kanıt satırı doğrudur, anahtar okunmaz', () => { const p = tara(kok); assert.equal(p.kimlik, 'com.ornek.dengeoyunu'); assert.match(p.ozellikler.siralama.kanit, /Oyun\.mm:2$/); assert.equal(Object.keys(p.ozellikler).length, 9); assert.doesNotMatch(JSON.stringify(p) + hazirlikPromptu(oyun), /COKGIZLI/); });
test('.unitypackage ile kurulan AdMob da görülür, test kimliği uyarılır', () => { const k = unity('paketli'); koy('paketli/Packages/manifest.json', { dependencies: {} }); assert.ok(!tara(k).ozellikler.reklam); koy('paketli/Assets/GoogleMobileAds/Resources/GoogleMobileAdsSettings.asset', 'adMobIOSAppId: ca-app-pub-3940256099942544~1458002511'); const p = tara(k); assert.equal(p.ozellikler.reklam.kanit, 'Assets/GoogleMobileAds'); assert.match(p.uyarilar.join(), /test kimliği/); });
test('aynı oyun iki kez eklenmez; üst klasörden bulunur', () => { assert.throws(() => oyunEkle(kok), /zaten var/); assert.equal(oyunYoldan(join(kok, 'Assets')).id, 'dengeoyunu'); assert.equal(oyunYoldan(T).id, 'dengeoyunu'); assert.equal(oyunYoldan(kok + '-baska'), null); });
test('hazır paket yalnız soruya takılır, cevaplanınca geçer', () => { assert.ok(kontrolEt(oyun).sonuc.some(s => s.alan === 'Yasal sayfa')); yasalHazirla(oyun); let k = kontrolEt(oyun); assert.deepEqual(k.sonuc.filter(s => s.seviye === 'hata').map(s => s.alan), ['Sorular']); soruCevapla(oyun, 'yas', '13-15'); k = kontrolEt(oyun); assert.ok(k.gecti, JSON.stringify(k.sonuc)); assert.ok(k.sonuc.some(s => s.alan === 'Açılış penceresi' && s.seviye === 'uyari')); });
const boz = (ad, degistir, desen) => test('yakalanır: ' + ad, () => { const [f, is] = degistir, once = readFileSync(join(y, f)); try { koy(dosya(f), is(once)); assert.match(kontrolEt(oyun).sonuc.filter(s => s.seviye === 'hata').map(s => s.mesaj).join('\n'), desen); } finally { koy(dosya(f), once); } });
const j = is => b => { const v = JSON.parse(b); is(v); return v; };
boz('uzun ad', ['metinler/tr.json', j(v => { v.apple.ad = 'x'.repeat(31); })], /31 karakter, sınır 30/);
boz('eksik kısa açıklama', ['metinler/de.json', j(v => { delete v.google.kisaAciklama; })], /kisaAciklama/);
boz('yanlış ekran boyutu', ['gorseller/apple-iphone/1.png', () => png(1000, 2000)], /1000x2000 kabul edilmez/);
boz('saydam görsel', ['gorseller/apple-ipad/1.png', () => png(2064, 2752, true)], /saydamlık/);
boz('gizlenen SDK', ['oyun.json', j(v => { v.ozellikler.reklam = false; })], /AdMob projede var/);
boz('yasak marka', ['oyun.json', j(v => { v.yasakKelimeler = ['DENGE']; })], /kullanılmaması gereken/);
boz('elle değişen yasal sayfa', ['yasal/terms.html', b => b + 'x'], /elle değişmiş/);
boz('CSV uyuşmazlığı', ['veri-guvenligi.csv', b => String(b).replace(',true,', ',false,')], /uyuşmuyor/);
boz('kanıtsız form cevabı', ['formlar.json', j(v => { v.yas[0].kanit = ''; })], /kanıtı yok/);
boz('yanlış kimlik', ['oyun.json', j(v => { v.kimlik = 'com.x'; })], /Kimlik projede/);
test('mağaza 11 dilde istenir; oyun daha az dilde olabilir', () => { const o = oku('oyun.json'), { sayfalariUret: uret } = yasalModul; koy(dosya('oyun.json'), { ...o, diller: ['en', 'tr'] }); assert.match(JSON.stringify(kontrolEt(oyun).sonuc), /11 dilde olmalı; eksik: de, fr, es, it, pt, ru, ja, ko, ar/); koy(dosya('oyun.json'), o); assert.match(hazirlikPromptu(oyun), /\*\*12 dilde\*\*/); const s = uret({ ...o, oyunDilleri: ['en', 'tr'] }, oku('yasal.json')).support; assert.match(s, /English and Turkish/); assert.doesNotMatch(s, /Japanese/); });
test('aydınlatmaya "kabul ediyorum" yazılırsa yakalanır', () => { const o = oku('oyun.json'); koy(dosya('oyun.json'), { ...o, izinPenceresi: 'dort' }); koy(dosya('izin-penceresi.json'), { tr: { aydinlatma: 'Okudum, kabul ediyorum', kosullar: 'a', analiz: 'b', reklam: 'c' } }); assert.match(JSON.stringify(kontrolEt(oyun).sonuc), /onay ya da kabul istiyor/); koy(dosya('izin-penceresi.json'), { tr: { aydinlatma: 'Okudum ve anladım', kosullar: 'a', analiz: 'b', reklam: 'c' } }); assert.doesNotMatch(JSON.stringify(kontrolEt(oyun).sonuc), /Kurul|kabul istiyor/); koy(dosya('oyun.json'), o); });

const istekler = [], cevap = (x, s = 200) => new Response(JSON.stringify(x), { status: s });
const sahte = play => async (adres, a = {}) => { istekler.push([a.method, String(adres)]); const u = String(adres);
  if (u.includes('oauth2')) return cevap({ access_token: 'ya29.gizli' });
  if (u.includes('/v1/apps?')) return cevap({ data: [{ id: '9', attributes: { bundleId: 'com.ornek.dengeoyunu.dev', name: 'Y' } }, { id: '1', attributes: { bundleId: 'com.ornek.dengeoyunu', name: 'denge' } }] });
  if (u.includes('/apps/1/appStoreVersions')) return cevap({ data: [{ attributes: { platform: 'IOS', versionString: '0.9', createdDate: '2026-01-01', appVersionState: 'READY_FOR_DISTRIBUTION' } }, { attributes: { platform: 'IOS', versionString: '1.0.0', createdDate: '2026-12-24', appVersionState: 'WAITING_FOR_REVIEW' } }] });
  if (u.includes('/builds')) return cevap({ data: [{ attributes: { version: '10', processingState: 'VALID' } }] });
  return play(u); };
test('mağaza durumu okunur, yalnız okuma yapılır', async () => { const d = (await durumuYenile([oyun], sahte(u => u.includes('/production/') ? cevap({ releases: [{ releaseName: '1.0.0', releaseLifecycleState: 'RELEASE_LIFECYCLE_STATE_IN_REVIEW' }] }) : cevap({ releases: [] }))))[oyun.id]; assert.equal(d.apple.kod, 'WAITING_FOR_REVIEW'); assert.equal(d.apple.uygulamaKimligi, '1'); assert.equal(d.play.metin, 'İnceleniyor'); assert.ok(istekler.every(([m, u]) => m === 'GET' || u.includes('oauth2.googleapis.com/token')), JSON.stringify(istekler)); });
test('iOS kimliği farklıysa Apple’da o aranır', async () => { istekler.length = 0; const d = await durumuYenile([{ ...oyun, id: 'z', kimlik: 'com.a.x_mobile', kimlikIos: 'com.ornek.dengeoyunu' }], sahte(() => cevap({ releases: [] }))); assert.equal(d.z.apple.var, true); assert.ok(istekler.some(([, u]) => u.includes('com.a.x_mobile'))); });
test('bir mağaza bozulsa da diğeri görünür, belirteç sızmaz; önceki durum kaybolmaz', async () => { const { rmSync } = await import('node:fs'); assert.match((await durumuYenile([oyun], sahte(() => cevap({ error: { message: 'x' } }, 403))))[oyun.id].play.okunamadi, /x/); rmSync(process.env.YAYIN_VERI + '/magaza.json'); const d = (await durumuYenile([oyun], sahte(() => cevap({ error: { message: 'Bearer ya29.gizli reddedildi' } }, 403))))[oyun.id]; assert.equal(d.apple.kod, 'WAITING_FOR_REVIEW'); assert.equal(d.play.tur, 'hata'); assert.doesNotMatch(JSON.stringify(d), /ya29/); assert.equal(maskele('a ya29.abc b'), 'a [gizli] b'); });
test('ayarlar: durum gösterir, anahtarı sızdırmaz, bağlantıyı yalnız okuyarak dener', async () => {
  const { ayarDurumu, ayarKaydet } = await import('../src/anahtarlar.mjs'), { baglantiDene } = await import('../src/magaza.mjs'), eski = readFileSync(process.env.YAYIN_AYAR, 'utf8');
  try {
    const a = ayarDurumu(); assert.ok(a.durum.appleAnahtar.tamam); assert.equal(a.durum.appleIssuer.tamam, false); assert.doesNotMatch(JSON.stringify(a), /PRIVATE KEY/);
    const yeni = koy('AuthKey_ABCDE12345.p8', readFileSync(join(T, 'a.p8'))), y = ayarKaydet({ ...a, appleAnahtar: `'${yeni}' `.trim(), appleAnahtarKimligi: '', appleIssuer: '12345678-1234-1234-1234-123456789abc', site: 'https://example.com/' });
    assert.equal(y.appleAnahtarKimligi, 'ABCDE12345'); assert.ok(y.durum.appleIssuer.tamam); assert.equal(y.site, 'https://example.com');
    assert.match(ayarKaydet({ ...y, appleAnahtar: join(T, 'yok.p8') }).durum.appleAnahtar.not, /dosya yok/); assert.match(ayarKaydet({ ...y, appleAnahtar: join(T, 'i.txt') }).durum.appleAnahtar.not, /geçerli bir \.p8/);
    assert.throws(() => ayarKaydet({ ...y, site: 'http://x' }), /https/); assert.throws(() => ayarKaydet({ ...y, magazaDilleri: 'en, xx' }), /tanınmıyor: xx/); assert.equal(ayarKaydet({ ...y, magazaDilleri: 'en tr' }).magazaDilleri, 'en, tr'); ayarKaydet(y); istekler.length = 0;
    const b = await baglantiDene(oyun, sahte(() => cevap({ releases: [] }))); assert.ok(b.apple.tamam && b.google.tamam, JSON.stringify(b)); assert.ok(istekler.every(([m, u]) => m === 'GET' || u.includes('/token')));
    assert.match((await baglantiDene(oyun, sahte(() => cevap({ error: { message: 'Package not found: x' } }, 404)))).google.mesaj, /erişimi ver/);
  } finally { koy('ayarlar.json', eski); }
});
test('MCP: araçlar, hata ve bilinmeyen istek', async () => { const i = (await cevapla({ method: 'initialize', params: { protocolVersion: '2025-06-18' } })); assert.equal(i.protocolVersion, '2025-06-18'); assert.equal((await cevapla({ method: 'tools/list' })).tools.length, 8); assert.ok((await cevapla({ method: 'tools/call', params: { name: 'is_iste', arguments: { oyun: 'dengeoyunu', tur: 'android' } } })).isError); assert.ok(!(await cevapla({ method: 'tools/list' })).tools.some(t => /onay|basla|calistir/.test(t.name)), 'onaylama aracı olmamalı'); const k = await cevapla({ method: 'tools/call', params: { name: 'kontrol_et', arguments: { oyun: 'dengeoyunu' } } }); assert.match(k.content[0].text, /0 hata/); assert.ok((await cevapla({ method: 'tools/call', params: { name: 'kontrol_et', arguments: { oyun: 'yok' } } })).isError); await assert.rejects(cevapla({ method: 'server/discover' }), e => e.kod === -32601); });
test('panel: başka adresten ve başka siteden gelen istek reddedilir', async () => {
  const s = await panel(0).catch(() => null), port = s.address().port; s.close(); const p = await panel(port);
  const at = (yol, { method = 'GET', headers = {}, govde } = {}) => new Promise((t, h) => { const r = request({ host: '127.0.0.1', port, path: yol, method, headers: { host: `localhost:${port}`, ...headers } }, c => { let b = ''; c.on('data', d => b += d).on('end', () => t({ s: c.statusCode, b, h: c.headers })); }); r.on('error', h); r.end(govde); });
  try {
    assert.equal((await at('/')).s, 200); assert.equal((await at('/', { headers: { host: 'kotu.com' } })).s, 403);
    assert.equal((await at('/api/yasal-uret', { method: 'POST', govde: '{"id":"dengeoyunu"}' })).s, 403);
    assert.equal((await at('/api/yasal-uret', { method: 'POST', headers: { 'x-panel': '1', origin: 'https://kotu.com' }, govde: '{"id":"dengeoyunu"}' })).s, 403);
    assert.equal((await at('/api/yasal-uret', { method: 'POST', headers: { 'x-panel': '1' }, govde: '{"id":"dengeoyunu"}' })).s, 200);
    assert.equal((await at('/api/yasal?id=dengeoyunu&sayfa=../../oyun')).s, 400); assert.match((await at('/api/csv?id=dengeoyunu')).h['content-disposition'], /dengeoyunu-veri/);
    const a = JSON.parse((await at('/api/akis?id=dengeoyunu')).b); assert.equal(a.bolumler.length, 5); assert.ok(a.simdi.tur); assert.equal((await at('/api/gorsel?id=dengeoyunu&yol=../../ProjectSettings/x.png')).s, 400); assert.equal((await at('/api/gorsel?id=dengeoyunu&yol=google-ikon.png')).h['content-type'], 'image/png');
    for (const y of ['genel', 'ayarlar', 'oyunlar', 'secim?id=dengeoyunu', 'hazir?id=dengeoyunu', 'vitrin?id=dengeoyunu', 'gorevler?id=dengeoyunu', 'isler?id=dengeoyunu', 'prompt?id=dengeoyunu', 'ayrinti?id=dengeoyunu', 'rapor?id=dengeoyunu']) { const c = await at('/api/' + y); assert.equal(c.s, 200, y + c.b); assert.doesNotMatch(c.b, /COKGIZLI|PRIVATE KEY/, y); } assert.equal((await at('/api/is-basla', { method: 'POST', govde: '{"is":"a"}' })).s, 403);
  } finally { p.close(); }
});
