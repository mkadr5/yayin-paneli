import './ortam.mjs';
import test from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, readFileSync } from 'node:fs';
import { sayfalariUret, sitede, genelMi } from '../src/yasal.mjs'; import { oku } from '../src/ortak.mjs';
const oyun = oku('ornek/yayin/oyun.json'), yasal = oku('ornek/yayin/yasal.json');
const kopya = x => structuredClone(x);
for (const s of ['support', 'privacy', 'terms', 'data-protection'])
  test(`${s}: Örnek bilgilerle elle yazılmış sayfanın aynısı çıkar`, () => assert.equal(sayfalariUret(oyun, yasal)[s], readFileSync(`test/beklenen/${s}.html`, 'utf8')));
test('her özellik tek tek kapanınca izi kalmaz, yer tutucu kalmaz', () => {
  const izler = { siralama: /Game Center|Sıralama liste|leaderboard/i, satinAlma: /Restore Purchases|Satın alma onayları|Refunds/, uzakAyar: /Remote Config|uzaktan oyun ayar/i, surum: /Version Check|Sürüm Kontrol|Time to Update/, hatirlatma: /Reminders:|Hatırlatmalar:/, push: /Cloud Messaging|Announcements/ };
  for (const [ad, iz] of Object.entries(izler)) {
    const o = kopya(oyun); o.ozellikler[ad] = false; if (ad === 'satinAlma') o.ozellikler.reklamKaldirma = false;
    const y = kopya(yasal); y.analiz.oyun = []; y.cihazda.tr = ['ilerleme'];
    for (const [s, html] of Object.entries(sayfalariUret(o, y))) { assert.doesNotMatch(html, iz, `${ad} / ${s}`); assert.doesNotMatch(html, /\[\[|\{\{|undefined/); }
  }
});
test('başlık numaraları atlamaz', () => {
  const o = kopya(oyun); Object.assign(o.ozellikler, { satinAlma: false, reklamKaldirma: false, siralama: false });
  const h = sayfalariUret(o, yasal);
  for (const s of ['privacy', 'data-protection']) assert.deepEqual([...h[s].matchAll(/<h3>3\.(\d+)\./g)].map(m => +m[1]), [...h[s].matchAll(/<h3>3\.(\d+)\./g)].map((_, i) => i + 1));
  assert.deepEqual([...h.terms.matchAll(/<h2>(\d+)\./g)].map(m => +m[1]), Array.from({ length: 14 }, (_, i) => i + 1));
});
test('dört maddeli pencere metinde ayrı ayrı yazar', () => { const o = kopya(oyun); o.izinPenceresi = 'dort'; const h = sayfalariUret(o, yasal); assert.match(h['data-protection'], /dört maddeyi ayrı ayrı/); assert.doesNotMatch(h['data-protection'], /Veri paylaşmadan devam et/); assert.match(h.privacy, /four separate items/); });
test('her özellik birleşimi kendi metnini üretir, seçilmeyen özellik geçmez', () => {
  const kur = oz => { const o = kopya(oyun); o.ozellikler = oz; return Object.entries(sayfalariUret(o, yasal)); };
  const sade = kur({}); assert.equal(sade.length, 4); for (const [ad, h] of sade) assert.doesNotMatch(h, /AdMob|Analytics|Crashlytics|Firebase|Game Center|undefined|NaN/, ad); assert.match(sade[1][1], /does not collect analytics/);
  const hesapli = Object.fromEntries(kur({ analiz: true, cokme: true, reklam: true, hesap: true, girisGoogle: true, girisApple: true, girisEposta: true, bulutKayit: true, satinAlma: true, abonelik: true, siralama: true, push: true, hatirlatma: true, uzakAyar: true, odullu: true }));
  assert.equal(Object.keys(hesapli).length, 5); assert.match(hesapli.privacy, /sign in with Apple, Google or email and password/); assert.match(hesapli['delete-account'], /Settings → Delete account/); assert.match(hesapli['data-protection'], /Hesabı sil/); assert.doesNotMatch(Object.values(hesapli).join(), /No account is needed|undefined/);
  // 128 birleşimin hiçbirinde boş kalan yer ya da kırık madde olmaz.
  const k = ['analiz', 'cokme', 'reklam', 'satinAlma', 'push', 'siralama', 'hesap']; for (let n = 0; n < 128; n++) for (const [ad, h] of kur(Object.fromEntries(k.map((x, i) => [x, Boolean(n >> i & 1)])))) { assert.doesNotMatch(h, /undefined|<strong>[ :]*<\/strong>|<ul>\s*<\/ul>/, `${n} ${ad}`); for (const e of ['ul', 'li', 'p', 'h2', 'strong']) assert.equal(h.split(`<${e}>`).length + h.split(`<${e} `).length, h.split(`</${e}>`).length + 1, `${n} ${ad} ${e}`); }
});
test('eksik bilgi adıyla söylenir', () => { const y = kopya(yasal); delete y.siralama; assert.throws(() => sayfalariUret(oyun, y), /siralama\.en/); });
test('sitedeki sayfa: aynı, farklı, yok', async () => {
  const html = sayfalariUret(oyun, yasal).terms, sar = (g, s = 200) => async () => new Response('<nav>Menü</nav>' + g + '<footer>x</footer>', { status: s });
  assert.equal((await sitede(oyun, 'terms', html, sar(html))).durum, 'ayni');
  assert.equal((await sitede(oyun, 'terms', html, sar(html.replace('one-time payments', 'x')))).farkSayisi, 1);
  assert.equal((await sitede(oyun, 'terms', html, sar('', 404))).durum, 'yok');
  // Cloudflare'in gizlediği adres fark sayılmaz; başka bir adres sayılır.
  const cf = e => `<span class="__cf_email__" data-cfemail="${Buffer.from([0x5a, ...[...Buffer.from(e)].map(c => c ^ 0x5a)]).toString('hex')}">[email&#160;protected]</span>`, gizli = x => html.replace(/>([^<>\s]+@[^<>\s]+)</g, (_, e) => `>${cf(x ?? e)}<`);
  assert.notEqual(gizli(), html); assert.equal((await sitede(oyun, 'terms', html, sar(gizli()))).durum, 'ayni'); assert.equal((await sitede(oyun, 'terms', html, sar(gizli('baska@site.com')))).durum, 'farkli');
});
