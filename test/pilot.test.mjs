import { T, koy, paket, png, unity } from './ortam.mjs';
import { sahteMagaza } from './sahte.mjs';
import test from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, mkdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs'; import { join } from 'node:path';
const al = y => import('../src/' + y + '.mjs'), oku = y => JSON.parse(readFileSync(y, 'utf8'));
const { oyunEkle, admobKaydet } = await al('islem'), { TARAYICI, gorevler } = await al('kilavuz'), { tarayiciIstegi, claudeTarayici, tarayiciIsi, tarayiciSozu, CHROME_YOK } = await al('tarayici'), { pilot, pilotAdimlari } = await al('pilot'), { Baglam } = await al('baglanti'), { analitikAc } = await al('bulut'), { appleSayfa } = await al('sayfa'), { yapilanlar, yapildiYaz } = await al('yapildi'), is = await al('isler'), { yasalHazirla } = await al('hazirlik'), { baglam } = await al('kilavuz'), { akis } = await al('akis');
koy('oyunlar.json', []); const kok = unity(), y = paket(kok), oyun = oyunEkle(kok), bilgi = () => oku(join(y, 'oyun.json')); koy('veri/ortam.json', { liste: [] });
const olay = (son, araclar = ['mcp__claude-in-chrome__navigate']) => (ad, arg, { yazdir } = {}) => { yazdir?.(JSON.stringify({ type: 'system', subtype: 'init', tools: araclar })); yazdir?.(JSON.stringify({ type: 'result', result: typeof son === 'function' ? son(arg) : son })); return Promise.resolve(''); };

test('tarayıcı istekleri: değerler içinde, Apple adresi ve silme izni yok, her işin onay cümlesi var', () => {
  for (const id of TARAYICI) { const m = tarayiciIstegi(oyun, id); assert.ok(tarayiciSozu(baglam(oyun), id).length > 15, id); assert.match(m, /Asla yapma: silme/); assert.match(m, /com\.ornek\.dengeoyunu/); assert.doesNotMatch(m, /appstoreconnect|developer\.apple|undefined|\[object|COKGIZLI/, id); }
  assert.match(tarayiciIstegi(oyun, 'play-kayit'), /Paket adı: com\.ornek\.dengeoyunu/); for (const id of ['apple-kayit', 'firebase-apns', 'apple-gizlilik']) assert.throws(() => tarayiciIstegi(oyun, id), /tarayıcıda yapmıyor/);
});
test('Claude yalnızca tarayıcı araçlarıyla çalışır; Chrome yoksa ne yapılacağı söylenir', async () => {
  let arg; const b = new Baglam({ kuru: false }), j = await claudeTarayici(b, { oyun, istek: 'x', calistir: olay(a => { arg = a; return 'Bitti.\n{"durum":"zaten","not":"vardı","veri":{}}'; }) }); assert.equal(j.durum, 'zaten');
  const dis = arg[arg.indexOf('--disallowedTools') + 1], izin = arg[arg.indexOf('--allowedTools') + 1]; assert.ok(arg.includes('--chrome') && !arg.includes('--dangerously-skip-permissions')); assert.match(dis, /Bash/); assert.match(dis, /navigate\(url:\*localhost\*\)/); assert.match(dis, /navigate\(url:\*apple\.com\*\)/); assert.match(dis, /javascript_tool/); assert.doesNotMatch(izin, /Bash|Write|javascript|batch/);
  await assert.rejects(claudeTarayici(b, { oyun, istek: 'x', calistir: olay('olmadı', []) }), new RegExp(CHROME_YOK.slice(0, 30)));
});
test('AdMob kimlikleri denetimden geçmeden yazılmaz', async () => {
  const b = new Baglam({ kuru: false }), v = p => Object.fromEntries([['uygulama', `ca-app-pub-1234567890123456~${p}000000001`], ...baglam(oyun).secim.reklamBirimleri.map((x, i) => [x.id, `ca-app-pub-1234567890123456/${p}00000001${i}`])]);
  const eksik = await tarayiciIsi(b, { oyun, gorevId: 'admob-uygulama', calistir: olay(JSON.stringify({ durum: 'tamam', not: '', veri: { ios: { uygulama: 'x' } } })) }); assert.equal(eksik.durum, 'olmadi'); assert.ok(!existsSync(join(y, 'admob.json')));
  await assert.rejects(tarayiciIsi(b, { oyun, gorevId: 'admob-uygulama', calistir: olay(JSON.stringify({ durum: 'tamam', not: '', veri: { ios: v(1), android: { ...v(2), uygulama: 'ca-app-pub-3940256099942544~1458002511' } } })) }), /test kimliği/);
  assert.equal((await tarayiciIsi(b, { oyun, gorevId: 'admob-uygulama', calistir: olay(JSON.stringify({ durum: 'tamam', not: '', veri: { ios: v(1), android: v(2) } })) })).durum, 'tamam'); assert.match(oku(join(y, 'admob.json')).ios.uygulama, /~1000000001/);
});
test('Analytics: öteki projenin hesabıyla açılır, açıksa dokunulmaz', async () => {
  koy('veri/firebase-projeler.json', [{ id: 'eski' }, { id: 'yeni-p' }]); let acildi = false; const giden = [], getir = async (u, a) => { giden.push([a.method, u]); const c = (x, s = 200) => new Response(JSON.stringify(x), { status: s }); if (u.includes('eski/')) return c({ analyticsProperty: { analyticsAccountId: '77' } }); if (u.endsWith(':addGoogleAnalytics')) { assert.equal(JSON.parse(a.body).analyticsAccountId, '77'); acildi = true; return c({ name: 'operations/1', done: false }); } if (u.includes('operations/')) return c({ name: 'operations/1', done: true }); return acildi ? c({ analyticsProperty: { id: '1' } }) : c({ error: { message: 'yok' } }, 404); };
  const calistir = async () => 'ya29.GIZLI\n', kuru = new Baglam({ kuru: true, getir }); await analitikAc(kuru, { oyun, proje: 'yeni-p', calistir }); assert.deepEqual(kuru.plan, ['Firebase: Google Analytics açılacak']); assert.ok(!acildi);
  const yazi = [], b = new Baglam({ kuru: false, getir, ara: 1, yazdir: m => yazi.push(m) }); await analitikAc(b, { oyun, proje: 'yeni-p', calistir }); assert.ok(acildi && yapilanlar(oyun.id)['firebase-analytics']); assert.doesNotMatch(yazi.join(), /GIZLI/);
  const s = new Baglam({ kuru: true, getir }); await analitikAc(s, { oyun, proje: 'yeni-p', calistir }); assert.equal(s.plan.length, 0);
});
test('App Store başlık ve arama görselleri API ile konur, ikinci sefer dokunulmaz, değişince yenilenir', async () => {
  koy('oyun/yayin/gorseller/apple-vitrin/apple-header.png', png(3840, 1646)); koy('oyun/yayin/gorseller/apple-vitrin/apple-search.png', png(1920, 1280)); const m = sahteMagaza(), c = { oyun, bilgi: bilgi(), paket: y, surum: '1.0.0' }, kur = async kuru => { const b = new Baglam({ kuru, getir: m.getir, ara: 1 }); await appleSayfa(b, c); return b; };
  const n = c.bilgi.diller.filter(d => existsSync(join(y, `metinler/${d}.json`))).length; assert.ok((await kur(true)).plan.some(x => x === `App Store başlık görseli: yüklenecek ve ${n} dile konacak`)); await kur(false); assert.ok(yapilanlar(oyun.id)['apple-vitrin']);
  const yaz = () => m.yazilan.filter(([yo, u]) => yo === 'POST' && /appAssetLibraryPlacements/.test(u)).length; assert.equal(yaz(), n * 2); assert.ok(!(await kur(true)).plan.some(x => /başlık|arama görseli/.test(x)));
  koy('oyun/yayin/gorseller/apple-vitrin/apple-header.png', Buffer.concat([png(3840, 1646), Buffer.from('x')])); await kur(false); assert.equal(yaz(), n * 3); assert.equal(m.yazilan.filter(([yo, u]) => yo === 'DELETE' && /Placements/.test(u)).length, n);
});

// Bütün yolculuk: araç işleri sahte, sıra ve bekleme gerçek.
const kur = ({ cevap = () => '{"durum":"tamam","not":"","veri":{}}', komutlar = () => [], patla = {}, yapayzeka = true, ios = () => true } = {}) => {
  const sira = [], durumlar = []; let son; const sahteIs = id => ({ is: async (b, c) => { if (b.kuru) return void b.planla(id); sira.push(id + (c.magaza ? '-' + c.magaza : '')); const p = patla[id]?.shift?.(); if (p) throw new Error(p); if (id === 'android') { mkdirSync(join(kok, 'Builds/yayin/android'), { recursive: true }); const f = join(kok, 'Builds/yayin/android', oyun.id + '.aab'); writeFileSync(f, 'x'); const z = Date.now() / 1000 + 5; utimesSync(f, z, z); if (c.gonder) yapildiYaz(oyun.id, 'aab-yuklendi', true, String(Math.round(z * 1000))); return { yuklendi: 'completed' }; } } });
  const ISLER = Object.fromEntries(['servisler', 'bulut', 'magaza', 'urunler', 'oyunservisleri', 'android', 'ios'].map(k => [k, sahteIs(k)])), m = sahteMagaza(), getir = async (u, a) => { const s = String(u); if (!ios() && /\/v1\/apps\?/.test(s)) return new Response(JSON.stringify({ data: [] })); return m.getir(u, a); };
  ISLER.prova = { is: async () => { sira.push('prova'); return { engel: 0, liste: [] }; } };
  const c = { oyun, bilgi: bilgi(), paket: y, surum: '1.0.0', ISLER, ara: 1, yapayzeka, komutlar, adimYaz: x => { son = x; durumlar.push(x); }, calistir: (ad, arg, o) => { assert.equal(ad, 'claude'); const id = [...TARAYICI].find(t => arg[1].includes(`## İş: ${gorevler(oyun).find(g => g.id === t)?.ad ?? '\0'}\n`)) ?? 'chrome'; sira.push('claude:' + id); return olay(cevap(id))(ad, arg, o); } };
  return { c, sira, son: () => son, b: new Baglam({ kuru: false, getir, ara: 1 }) };
};
test('hepsini hazırla: tek onay listesi gönderme içermez, sahibinin işi bitince kendi sürer', async () => {
  yapildiYaz(oyun.id, 'admob-izin', true); yapildiYaz(oyun.id, 'admob-appads', true); let apple = false, tur = 0; const k = kur({ ios: () => apple, komutlar: () => { if (++tur === 30) apple = true; return []; } }), kuru = new Baglam({ kuru: true }); await pilot(kuru, k.c);
  assert.ok(kuru.plan.some(x => /İncelemeye gönderme/.test(x)) && kuru.plan.some(x => /beyanları senin adına/.test(x))); assert.deepEqual(kuru.gruplar.map(g => g.ad), ['Araç yapar', 'Claude senin Chrome’unda yapar', 'Senden istenecek', 'Bu onayla yapılmayacak']);
  await pilot(k.b, k.c); const s = k.sira; assert.equal(s[0], 'servisler'); assert.equal(s[1], 'claude:chrome'); assert.ok(s.indexOf('claude:play-kayit') < s.indexOf('magaza-play')); assert.ok(s.indexOf('magaza-apple') > 0 && s.lastIndexOf('ios') > s.indexOf('oyunservisleri-apple')); assert.ok(s.indexOf('claude:play-oyun-proje') < s.indexOf('oyunservisleri-play'));
  const BEKLETMEZ = 'firebase-apns'; assert.ok(k.son().adimlar.every(a => a.durum === 'bitti' || a.id === BEKLETMEZ), JSON.stringify(k.son().adimlar.filter(a => a.durum !== 'bitti'))); assert.equal(k.son().adimlar.find(a => a.id === BEKLETMEZ).durum, 'sen'); assert.ok(k.b.kalan.some(x => x.kilavuz === BEKLETMEZ)); assert.ok(!s.some(x => /gonder|yayinla$/.test(x) && x !== 'claude:play-ic-yayin')); assert.ok(k.b.kalan.some(x => x.kilavuz === 'apple-gizlilik') && !k.b.kalan.some(x => TARAYICI.has(x.kilavuz)));
});
test('hepsini hazırla: takılan adım ötekileri durdurmaz; yeniden dene, not ve atla çalışır', async () => {
  for (const id of TARAYICI) if (!['admob-uygulama', 'admob-izin'].includes(id)) yapildiYaz(oyun.id, id, false);
  let sor = 0, tur = 0; const notlar = []; const k = kur({ patla: { urunler: ['Ürün adı uzun', null], servisler: ['HTTP 503'] }, cevap: id => id === 'play-icerik' && !sor++ ? '{"durum":"sende","not":"Yeni soru: kumar var mı?","veri":{}}' : '{"durum":"tamam","not":"","veri":{}}', komutlar: () => { const a = k.son()?.adimlar ?? []; if (k.son()?.simdi || ++tur < 60) return []; const h = a.filter(x => ['sen', 'hata'].includes(x.durum)); notlar.push(...h.map(x => x.not)); return h.map(x => ({ adim: x.id, ne: x.id.startsWith('urunler') ? 'yeniden' : 'yeniden', not: 'Yok' })); } });
  await pilot(k.b, k.c); assert.ok(notlar.includes('Ürün adı uzun') && notlar.some(x => /kumar/.test(x))); assert.ok(k.sira.filter(x => x === 'servisler').length === 2); assert.ok(k.sira.indexOf('ios') > 0); assert.ok(k.son().adimlar.every(a => a.durum === 'bitti' || a.id === 'firebase-apns'));
});
test('hepsini hazırla: Stüdyo’da sonradan değişen metin onaysız mağazaya gitmez', async () => {
  for (const id of TARAYICI) if (!['admob-uygulama', 'admob-izin'].includes(id)) yapildiYaz(oyun.id, id, false); const { iz, vitrinOnayla } = await al('vitrin'); let degisti = false, engel = false;
  const k = kur({ cevap: id => { if (id === 'chrome') { const f = join(y, 'metinler/en.json'), m = oku(f); m.apple.tanitimMetni = 'Yeni ' + Date.now(); writeFileSync(f, JSON.stringify(m)); degisti = true; } return '{"durum":"tamam","not":"","veri":{}}'; }, komutlar: () => { if (!k.son()?.simdi && k.son()?.adimlar.some(a => a.durum === 'engel')) { engel = true; assert.ok(!k.sira.some(x => x.startsWith('magaza'))); vitrinOnayla(oyun, true); } return []; } });
  await pilot(k.b, k.c); assert.ok(degisti && engel && k.sira.includes('magaza-apple')); assert.ok(iz(oyun));
});
test('onay bir kez istenir, dosyaya yazılmaz; komut yalnızca süren işe gider', async () => {
  koy('oyun/yayin/sorular.json', []); yasalHazirla(oyun); const m = sahteMagaza(), i = await is.isAc(oyun.id, 'pilot', { yapayzeka: false }, { getir: m.getir }); assert.equal(i.durum, 'bekliyor'); assert.ok(i.plan.length > 8); assert.ok(!pilotAdimlari({ oyun, bilgi: bilgi(), yapayzeka: false }).some(a => a.tur === 'claude'));
  assert.throws(() => is.isKomut(i.id, { adim: 'servisler', ne: 'yeniden' }), /çalışmıyor/); let kez = 0; await is.isYurut(i.id, { getir: m.getir, onayla: async n => { kez++; assert.match(n, /incelemeye kadar tek onay/); throw new Error('Onay verilmedi; hiçbir şey değişmedi.'); } }); assert.equal(kez, 1); assert.equal(is.isOku(i.id).durum, 'hata'); assert.equal(m.yazilan.length, 0);
  const a = akis(oyun), p = a.bolumler[3].isler.find(x => x.id === 'pilot'); assert.equal(p.durum, 'hata'); assert.ok(a.bolumler[3].isler.find(x => x.id === 'zincir-kur').elle);
});
test('birden çok Chrome: araç seçmez, panelde sorar, seçileni her işte kullanır', async () => {
  const { tarayiciDene, tarayiciSec } = await al('tarayici'), { ayarlar } = await al('ortak'), id = 'b648f898-f320-4fb2-b6f5-7370b00dad80', id2 = '2955f66e-7b13-480a-a7de-5af352e05b23', b = new Baglam({ kuru: false }); let m;
  const calistir = (ad, arg, o) => { m = arg[1]; return olay(m.includes(`deviceId “${id}”`) ? '{"durum":"tamam","not":"","veri":{}}' : JSON.stringify({ durum: 'sende', not: `iki tane (${id})`, veri: { tarayicilar: [{ id, ad: 'Mac' }, { id: id2, ad: 'Browser 2' }, { id: 'x', ad: 'bozuk' }] } }))(ad, arg, o); };
  const j = await tarayiciDene(b, { oyun, siteler: ['play'], calistir }); assert.equal(j.durum, 'sende'); assert.deepEqual(j.veri.tarayicilar.map(x => x.ad), ['Mac', 'Browser 2']); assert.doesNotMatch(j.not, /b648/); assert.match(m, /hiçbirini seçme/);
  assert.throws(() => tarayiciSec({ id: '00000000-0000-0000-0000-000000000000' }), /listede yok/); tarayiciSec({ id }); assert.equal(ayarlar().tarayici.ad, 'Mac'); assert.ok(ayarlar().anahtarlar);
  assert.equal((await tarayiciDene(b, { oyun, siteler: ['play'], calistir })).durum, 'tamam'); tarayiciSec({}); assert.equal(ayarlar().tarayici, undefined);
  let sec = 0; const k = kur({ cevap: x => x === 'chrome' && !sec ? JSON.stringify({ durum: 'sende', not: '', veri: { tarayicilar: [{ id, ad: 'Mac' }, { id: id2, ad: 'İki' }] } }) : '{"durum":"tamam","not":"","veri":{}}', komutlar: () => { const a = k.son()?.adimlar.find(x => x.id === 'chrome'); if (a?.durum !== 'sen' || k.son().simdi) return []; assert.equal(a.secenekler.length, 2); sec++; return [{ adim: 'chrome', ne: 'yeniden' }]; } }); yapildiYaz(oyun.id, 'play-icerik', false); await pilot(k.b, k.c); assert.equal(sec, 1);
});
test('hesap seçimi: benzer adlı iki geliştirici hesabında araç seçmez, seçilen kimlik her Play işine girer', async () => {
  const { tarayiciDene, hesapSec } = await al('tarayici'), { ayarlar, ayarlariYaz } = await al('ortak'), b = new Baglam({ kuru: false }), g1 = '1000000000000000001', g2 = '1111111111111111111'; ayarlariYaz({ ...ayarlar(), hesaplar: { play: 'eski@x.com', firebase: 'a@x.com', admob: 'a@x.com' } });
  const cevap = JSON.stringify({ durum: 'tamam', not: '', veri: { hesaplar: ['a@x.com', 'b@x.com', 'bozuk'], gelistiriciler: [{ id: g2, ad: 'Ornek Studyo', uygulamalar: [] }, { id: g1, ad: 'OrnekStudyo', uygulamalar: ['Başka Oyun'] }] } }), j = await tarayiciDene(b, { oyun, siteler: ['play', 'cloud'], calistir: olay(cevap) });
  assert.equal(j.durum, 'sende'); assert.deepEqual(j.veri.hesapSec.hesaplar, ['a@x.com', 'b@x.com', 'eski@x.com']); assert.equal(j.veri.hesapSec.gelistiriciler.length, 2); assert.match(tarayiciIstegi(oyun, 'play-kayit'), /kendin seçme/);
  assert.throws(() => hesapSec({ play: 'baska@x.com' }), /listede yok/); assert.throws(() => hesapSec({ gelistirici: '222' }), /listede yok/); hesapSec({ play: 'a@x.com', gelistirici: g1 }); assert.deepEqual(ayarlar().hesaplar.gelistirici, { id: g1, ad: 'OrnekStudyo' });
  const m = tarayiciIstegi(oyun, 'play-kayit'); assert.match(m, new RegExp(`developers/${g1}/create-new-app\\?authuser=a%40x\\.com`)); assert.match(m, /ada güvenme/); assert.doesNotMatch(tarayiciIstegi(oyun, 'admob-izin'), /geliştirici hesabı “/);
  assert.equal((await tarayiciDene(b, { oyun, siteler: ['play'], calistir: olay('{"durum":"tamam","not":"","veri":{}}') })).durum, 'tamam');
  const { ayarKaydet, ayarDurumu } = await al('anahtarlar'); ayarKaydet({ hesapPlay: 'a@x.com', hesapFirebase: 'a@x.com', hesapAdmob: 'a@x.com', hesapGelistirici: ayarDurumu().hesapGelistirici }); assert.equal(ayarlar().hesaplar.gelistirici.ad, 'OrnekStudyo');
});
test('bildirim anahtarı: başta seçilir, App Store anahtarıyla karışmaz, içeriği hiçbir yere yazılmaz', async () => {
  const { ayarKaydet, ayarDurumu } = await al('anahtarlar'), { ayarlar } = await al('ortak'), { gorev } = await al('kilavuz'), { hazirMi } = await al('hazir'), { guvenlik } = await al('claude'), { generateKeyPairSync } = await import('node:crypto'), pem = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' });
  const f = koy('gizli/AuthKey_ABCDE12345.p8', pem), satir = () => hazirMi(oyun).gruplar.find(g => g.id === 'anahtar').satirlar.find(x => /bildirim/.test(x.ad)); assert.equal(satir().durum, 'eksik'); assert.equal(satir().coz.hedef, 'hesap-apns');
  ayarKaydet({ apnsAnahtar: ayarlar().anahtarlar.appleAnahtar, apnsAnahtarKimligi: '', apnsTakim: '' }); assert.match(ayarDurumu().durum.apnsAnahtar.not, /ayrı bir dosyadır/);
  ayarKaydet({ apnsAnahtar: f, apnsAnahtarKimligi: '', apnsTakim: '' }); assert.equal(ayarlar().anahtarlar.apnsAnahtarKimligi, 'ABCDE12345'); assert.equal(satir().durum, 'tamam'); koy('veri/apple-takim.json', { id: 'TAKIM12345' }); assert.equal(ayarDurumu().apnsTakim, 'TAKIM12345');
  const g = gorev(oyun, 'firebase-apns'); assert.deepEqual(g.adimlar.flatMap(a => a.kopya ?? []), [['Key ID', 'ABCDE12345'], ['Team ID', 'TAKIM12345']]); assert.doesNotMatch(JSON.stringify([g, ayarDurumu()]), /PRIVATE KEY/); assert.ok(guvenlik().permissions.deny.some(x => x.includes('AuthKey_ABCDE12345'))); assert.ok(gorevler(oyun).find(x => x.id === 'hesap-apns').tamam);
});
test('sahibinden istenen iş: kısa adımlarla gelir, şart kabul eden düğmeye izinsiz basılmaz, izin ekranı bitmeden Play Oyun Hizmetleri denenmez', async () => {
  const b = new Baglam({ kuru: false }), c = await claudeTarayici(b, { oyun, istek: 'x', calistir: olay(JSON.stringify({ durum: 'sende', not: 'Google form istiyor.', yapman: ['Get started’a bas', 5, '', ...Array(9).fill('x')], veri: {} })) }); assert.equal(c.yapman[0], 'Get started’a bas'); assert.equal(c.yapman.length, 6); assert.ok(c.yapman.every(x => typeof x === 'string'));
  assert.match(tarayiciIstegi(oyun, 'play-ulkeler'), /basarak şartları kabul edersiniz/); assert.match(tarayiciSozu(baglam(oyun), 'play-oyun-proje'), /şartları senin adına kabul/);
  yapildiYaz(oyun.id, 'cloud-oauth', false); yapildiYaz(oyun.id, 'play-oyun-proje', false); const l = pilotAdimlari({ oyun, bilgi: bilgi() }), p = l.find(x => x.id === 'play-oyun-proje'); if (p) assert.ok(p.gerek.includes('cloud-oauth'));
  const { hataAcikla } = await al('hatalar'); assert.match(hataAcikla("App Store: You must provide a value for the attribute 'socialMedia' with this request").baslik, /yaş formunda/);
});
test('takılan araç adımı, eksik belge tamamlanınca kendiliğinden yeniden denenir', async () => {
  for (const x of ['play-kayit', 'cloud-oauth', 'play-oyun-proje']) yapildiYaz(oyun.id, x, true); const f = join(y, 'formlar.json'), eski = existsSync(f) ? readFileSync(f, 'utf8') : '{}'; writeFileSync(f, eski); utimesSync(f, 1e9, 1e9); let tur = 0;
  const k = kur({ patla: { magaza: ["You must provide a value for the attribute 'socialMedia'"] }, komutlar: () => { if (++tur === 20) { const z = Date.now() / 1000 + 60; utimesSync(f, z, z); } return []; } }); await pilot(k.b, k.c); assert.ok(k.sira.filter(x => x === 'magaza-apple').length >= 1); assert.equal(k.son().adimlar.find(a => a.id === 'magaza-apple').durum, 'bitti');
});
test('App Store ülkeleri: kapalı ülke de yazılır; Android istemcileri parmak iziyle hazır gelir', async () => {
  const m = sahteMagaza(); m.ekle('territories', { currency: 'CNY' }, {}, 'CHN'); const b = new Baglam({ kuru: false, getir: m.getir, ara: 1 }); await appleSayfa(b, { oyun, bilgi: { ...bilgi(), cinHaric: true, ulkeler: undefined }, paket: y, surum: '1.0.0' });
  const g = m.yazilan.find(([yo, u]) => yo === 'POST' && u === '/v2/appAvailabilities')[2], ac = Object.fromEntries(g.included.map(x => [x.relationships.territory.data.id, x.attributes.available])); assert.deepEqual(ac, { USA: true, TUR: true, DEU: true, CHN: false }); assert.equal(g.data.relationships.territoryAvailabilities.data.length, 4);
  koy('veri/imza-izleri.json', { [oyun.kimlik]: { yukleme: 'ab'.repeat(20), play: 'cd'.repeat(20) } }); const s = tarayiciIstegi(oyun, 'cloud-istemci'); assert.match(s, /SHA-1 certificate fingerprint: AB:AB:/); assert.match(s, /CD:CD:/); assert.match(s, /yenisini açma/);
  yapildiYaz(oyun.id, 'cloud-istemci', false); yapildiYaz(oyun.id, 'play-oyun-proje', false); const l = pilotAdimlari({ oyun, bilgi: bilgi() }).map(x => x.id); assert.ok(l.includes('cloud-istemci')); if (l.includes('play-oyun-proje')) assert.ok(l.indexOf('cloud-istemci') < l.indexOf('play-oyun-proje'));
});
test('tacir beyanı sahibinindir; yönetilen yayınlama açılmazsa iş bekletmez, gönderirken uyarır', async () => {
  const { ayarKaydet } = await al('anahtarlar'), { playGonder } = await al('gonder'); assert.match(tarayiciIstegi(oyun, 'play-icerik'), /geçerli mi\? → Bu beyanı yalnızca sahibi verir/); assert.throws(() => ayarKaydet({ tacir: 'belki' }), /evet ya da hayır/);
  ayarKaydet({ tacir: 'evet' }); assert.match(tarayiciIstegi(oyun, 'play-icerik'), /geçerli mi\? → Evet, geçerli/); assert.match(tarayiciSozu(baglam(oyun), 'play-icerik'), /IARC Kullanım Şartları.*Evet, geçerli/);
  for (const x of ['play-yonetilen', 'play-icerik']) yapildiYaz(oyun.id, x, false); const k = kur({ cevap: id => id === 'play-yonetilen' ? '{"durum":"olmadi","not":"Şu anda etkinleştirilemiyor","veri":{}}' : '{"durum":"tamam","not":"","veri":{}}' }), l = pilotAdimlari({ oyun, bilgi: bilgi() }).map(x => x.id);
  if (l.includes('play-yonetilen')) { assert.ok(l.indexOf('play-yonetilen') > l.indexOf('android')); await pilot(k.b, k.c); assert.equal(k.son().adimlar.find(a => a.id === 'play-yonetilen').durum, 'sonra'); }
  const m = sahteMagaza(), b = new Baglam({ kuru: true, getir: m.getir }); await playGonder(b, { oyun, bilgi: bilgi(), paket: y }); assert.ok(b.plan.some(x => /DİKKAT: Yönetilen/.test(x))); yapildiYaz(oyun.id, 'play-yonetilen', true); const b2 = new Baglam({ kuru: true, getir: m.getir }); await playGonder(b2, { oyun, bilgi: bilgi(), paket: y }); assert.ok(!b2.plan.some(x => /DİKKAT/.test(x)));
});
test('App Store gizlilik kılavuzu formun sırasıyla gider: ilk soru, kutular, her tür için üç cevap', async () => {
  const { gorev } = await al('kilavuz'); koy('oyun/yayin/apple-gizlilik.json', { build: 1, turler: [{ ad: 'Device ID', amaclar: ['Analytics', 'Third-Party Advertising'], bagli: true, takip: true, kaynak: ['Google AdMob'] }, { ad: 'Crash Data', amaclar: ['Analytics'], bagli: false, takip: false, kaynak: ['Crashlytics'] }] });
  const g = gorev(oyun, 'apple-gizlilik'), yazi = JSON.stringify(g.adimlar); assert.match(yazi, /Yes, we collect data from this app/); assert.match(yazi, /bu 2 kutuyu/); assert.match(yazi, /\[x\] Device ID/);
  assert.deepEqual(g.cevaplar.map(x => [x.ad, ...x.satirlar.map(s => s.cevap)]), [['Device ID (Identifiers)', 'Third-Party Advertising, Analytics', 'Yes', 'Yes'], ['Crash Data (Diagnostics)', 'Analytics', 'No', 'No']]);
});
test('oyunun kodundaki yanlış yasal bağlantı yakalanır, doğrusu ve başka oyunun mağaza yönlendirmesi geçer', async () => {
  const { kontrolEt } = await al('kontrol'), { ayarlar } = await al('ortak'), s = ayarlar().site, g = bilgi().slug, bak = () => kontrolEt(oyun).sonuc.filter(x => /bağlantı yanlış/.test(x.mesaj)), yaz = t => koy('oyun/Assets/Scripts/Site.cs', `class Site { const string A = "${t}"; }`), tireli = g.slice(0, 3) + '-' + g.slice(3);
  yaz(`${s}/${g}/`); assert.equal(bak().length, 0); yaz(`${s}/${tireli}/`); assert.equal(bak().length, 1); assert.match(bak()[0].mesaj, /Site\.cs:1/); assert.equal(bak()[0].seviye, 'hata');
  yaz(`${s}/baskaoyun/privacy`); assert.equal(bak().length, 1); yaz(`${s}/baskaoyun/redirect`); assert.equal(bak().length, 0); yaz(`${s}/${g}/terms`); assert.match((await al('hazirlik')).hazirlikPromptu(oyun), new RegExp(`${g}/data-protection`));
});
test('kod ile mağaza uyuşmazsa paket alınmadan söylenir: sıralama kimliği, ürün adı, Play Games numarası', async () => {
  const { kontrolEt } = await al('kontrol'), { kimlikIcerigi } = await al('kimlik'), { readFileSync: r } = await import('node:fs'), f = join(kok, 'Assets/Kod/Oyun.mm'), eski = r(f, 'utf8'), os = oku(join(y, 'oyun-servisleri.json')), sonuc = () => kontrolEt(oyun).sonuc;
  const siralama = () => sonuc().filter(x => /yayin-kimlikleri/.test(x.mesaj)), urun = () => sonuc().filter(x => /kodunda adı geçmeyen/.test(x.mesaj)); koy('oyun/yayin/oyun-servisleri.json', { ...os, playProje: '654', tablolar: [{ id: 'levels', ad: { en: 'Levels' } }] }); const secim = join(y, 'secimler.json'), vardi = existsSync(secim); if (!vardi) koy('oyun/yayin/secimler.json', { surum: 2, tamam: true });
  try { assert.equal(siralama().length, 0); assert.equal(urun().length, 0); writeFileSync(f, eski.replace('tablolar "coins"', '')); assert.equal(siralama()[0]?.seviye, 'hata'); assert.match(urun()[0].mesaj, /coins/); } finally { writeFileSync(f, eski); if (!vardi) (await import('node:fs')).rmSync(secim); }
  assert.deepEqual(kimlikIcerigi(oyun).playGames, { android: { proje: '654' } }); koy('oyun/yayin/oyun-servisleri.json', os);
});
test('App Store fiyatı: boş takvim fiyat sayılmaz; göndermeden önce seçilir, ikinci kez yazılmaz', async () => {
  const { appleFiyat } = await al('sayfa'), m = sahteMagaza(), b = new Baglam({ kuru: false, getir: m.getir, ara: 1 }), n = () => m.yazilan.filter(([, u]) => u === '/v1/appPriceSchedules').length;
  await appleFiyat(b, { id: '1' }, { fiyat: 0 }); assert.equal(n(), 1); assert.ok(b.plan.includes('App Store fiyatı: ücretsiz')); await appleFiyat(b, { id: '1' }, { fiyat: 0 }); assert.equal(n(), 1);
});
test('reklam: kodda olup panelde olmayan tür yakalanır, tek tıkla eklenir; aynı türden ikincisi de eklenir', async () => {
  const { kontrolEt } = await al('kontrol'), { birimDegistir, secimOku } = await al('secim'), f = 'oyun/Assets/Kod/Reklam.cs', bak = () => kontrolEt(oyun).sonuc.filter(x => x.alan === 'Reklam' && x.seviye === 'hata'), secim = join(y, 'secimler.json'), vardi = existsSync(secim) ? readFileSync(secim, 'utf8') : null, oj = readFileSync(join(y, 'oyun.json'), 'utf8');
  try {
    koy(f, 'AppOpenAd a; InterstitialAd b; RewardedAd c; BannerView d;'); birimDegistir(oyun, { sil: 'acilis' }); koy('oyun/yayin/secimler.json', { ...oku(secim), tamam: true });
    for (const t of ['gecis', 'odullu', 'banner']) if (!secimOku(oyun).reklamBirimleri.some(b => b.tur === t)) birimDegistir(oyun, { ekle: t });
    assert.equal(bak().length, 1); assert.match(bak()[0].mesaj, /Uygulama açıkken.*Reklam\.cs/); birimDegistir(oyun, { ekle: 'acilis' }); assert.equal(bak().length, 0);
    birimDegistir(oyun, { ekle: 'acilis' }); assert.ok(secimOku(oyun).reklamBirimleri.some(b => b.id === 'acilis_2')); assert.throws(() => birimDegistir(oyun, { ekle: 'yok' }), /tanınmıyor/);
  } finally { koy(f, ''); if (vardi) writeFileSync(secim, vardi); else (await import('node:fs')).rmSync(secim, { force: true }); writeFileSync(join(y, 'oyun.json'), oj); }
});
test('Google Play: hiç yayınlanmamış oyunda ilk sürüm taslak konur, kalan iki dakikalık iş gösterilir, ikinci basışta yinelenmez', async () => {
  const { playGonder } = await al('gonder'), m = sahteMagaza(), b = () => new Baglam({ kuru: false, getir: m.getir, ara: 1 }); m.play.yeniUygulama = true; let x = b(); await playGonder(x, { oyun, bilgi: bilgi(), paket: y });
  assert.equal(m.play.tracks.production[0].status, 'draft'); assert.ok(x.kalan.some(k => k.kilavuz === 'play-ilk-gonder')); const g = gorevler(oyun).find(q => q.id === 'play-ilk-gonder'); assert.equal(g.tamam, false); const n = m.play.commit.length;
  x = b(); await playGonder(x, { oyun, bilgi: bilgi(), paket: y }); assert.equal(m.play.commit.length, n); assert.ok(x.kalan.some(k => k.kilavuz === 'play-ilk-gonder')); yapildiYaz(oyun.id, 'play-ilk-gerek', false);
});
