import './ortam.mjs';
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { csvUret, ozet, ayristir, fark, sablonOku } from '../src/veri-guvenligi.mjs'; import { oku } from '../src/ortak.mjs';
const oyun = oku('ornek/yayin/oyun.json'), gercek = readFileSync('test/beklenen/veri-guvenligi.csv', 'utf8');
test('Örnek oyun için üretilen CSV, Play Console’dan indirilenle aynı', () => { assert.deepEqual(fark(gercek, csvUret(oyun)), []); assert.equal(csvUret(oyun).trimEnd(), gercek.trimEnd()); });
test('yalnız cevap sütunu değişir', () => { const s = sablonOku(), y = ayristir(csvUret(oyun)); assert.equal(s.length, y.length); s.forEach((r, i) => i && assert.deepEqual([r[0], r[1], r[3], r[4]], [y[i][0], y[i][1], y[i][3], y[i][4]])); });
test('özet 8 veri türü gösterir', () => { const o = ozet(csvUret(oyun)); assert.equal(o.length, 8); assert.ok(o.find(x => x.tur === 'PSL_DEVICE_ID').paylasiliyor); assert.ok(!o.find(x => x.tur === 'PSL_PURCHASE_HISTORY').paylasiliyor); });
test('hesaplı uygulama: yöntem ve silme adresi olmadan üretmez', () => {
  const u = structuredClone(oyun); u.tur = 'uygulama'; u.ozellikler.hesap = true;
  assert.throws(() => csvUret(u), /yontemler/); u.hesap = { yontemler: ['oauth'] }; assert.throws(() => csvUret(u), /silme/);
  u.hesap.silmeAdresi = 'https://example.com/x/delete'; u.ekVeriler = [{ tur: 'PSL_EMAIL', toplama: ['PSL_ACCOUNT_MANAGEMENT'] }];
  assert.ok(ozet(csvUret(u)).some(x => x.tur === 'PSL_EMAIL')); u.ekVeriler[0].tur = 'YOK'; assert.throws(() => csvUret(u), /karşılığı olmayan/);
});
test('hiç veri toplamayan oyun', () => { const u = structuredClone(oyun); for (const k in u.ozellikler) u.ozellikler[k] = false; assert.equal(ayristir(csvUret(u)).filter(s => s[2] === 'false').length, 1); });
