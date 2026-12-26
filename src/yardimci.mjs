// "Takıldım": sahibi sorusunu yazar, ekran görüntüsünü yapıştırır; bu Mac'teki Claude Code oyunu, panelin durumunu ve kılavuzu bilerek cevaplar.
// Yalnızca okur: dosya değiştiremez, komut çalıştıramaz, mağazaya bir şey gönderemez, anahtar klasörlerini göremez.
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { KOK, VERI, ev, kaydet, maskele, oku, okuVarsa, oyunBul, oyunlar, paketYolu, yaz } from './ortak.mjs';
import { guvenlik } from './claude.mjs';
import { hataAcikla } from './hatalar.mjs';
import { SSS, gorev } from './kilavuz.mjs';
import { komut } from './komut.mjs';
import { rapor, temizle } from './rapor.mjs';

const KLASOR = join(VERI, 'yardim'), GORSEL = join(KLASOR, 'gorsel'), yol = id => join(KLASOR, `${id}.json`), suren = new Map();
const TUR = { sahibi: 'Senin yapacağın bir adım', oyun: 'Oyunun kodunda düzeltilecek', arac: 'Yayın aracında düzeltilecek', magaza: 'Mağazayı beklemek gerekiyor' };
export function konusma(oyun) {
  const k = okuVarsa(yol(oyun.id), { mesajlar: [] });
  // Panel yeniden açıldıysa yarım kalan soru sonsuza dek "düşünüyor" görünmesin.
  if (k.suruyor && !suren.has(oyun.id)) { k.suruyor = null; k.mesajlar.push({ kim: 'claude', metin: 'Cevap yarıda kaldı. Soruyu yeniden sor.', zaman: new Date().toISOString() }); yaz(yol(oyun.id), k); }
  return { mesajlar: k.mesajlar.map(m => ({ ...m, turAdi: TUR[m.tur] })), suruyor: k.suruyor ?? null };
}
export function yardimGorseli(veri) {
  const png = veri.toString('latin1', 1, 4) === 'PNG', jpg = veri[0] === 0xff && veri[1] === 0xd8; if (!png && !jpg) throw new Error('Yalnızca PNG ya da JPEG ekleyebilirsin.'); if (veri.length > 15e6) throw new Error('Görüntü 15 MB’den büyük.');
  const ad = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}.${png ? 'png' : 'jpg'}`; mkdirSync(GORSEL, { recursive: true }); writeFileSync(join(GORSEL, ad), veri); return { ad };
}
export const yardimGorselYolu = ad => { if (!/^[a-z0-9]+-[a-f0-9]{6}\.(png|jpg)$/.test(ad ?? '') || !existsSync(join(GORSEL, ad))) throw new Error('Görüntü yok.'); return join(GORSEL, ad); };

/** Yapay zekâsız, anında cevap: bilinen hata ya da sık sorulan bir şeyse. */
export function hizliCevap(soru) {
  const m = String(soru ?? '').trim(); if (m.length < 4) return null; const h = hataAcikla(m); if (h.bilinen) return { baslik: h.baslik, adimlar: h.coz };
  const k = x => new Set(x.toLocaleLowerCase('tr').match(/[\p{L}\d]{4,}/gu)?.map(y => y.slice(0, 5)) ?? []), s = k(m), l = SSS.map(([a, c]) => { const t = [...k(a)]; return [t.filter(x => s.has(x)).length / t.length, a, c]; }).sort((x, z) => z[0] - x[0])[0]; return l && l[0] >= 0.6 ? { baslik: l[1], adimlar: l[2] } : null;
}

function istek(oyun, { soru, gorseller, yer }, ilk) {
  const g = /gorev\/([a-z0-9-]+)/.exec(yer ?? '')?.[1]; let adim = null; if (g) try { const x = gorev(oyun, g); adim = `## Sahibinin baktığı kılavuz: ${x.ad}\n${x.neden}\n${x.adimlar.map((a, i) => `${i + 1}. ${a.yaz}${a.uyari ? ` (Dikkat: ${a.uyari})` : ''}`).join('\n')}${x.cevaplar?.length ? `\nHazır form cevapları:\n${x.cevaplar.map(c => `${c.ad}: ${c.satirlar.map(s => `${s.soru} → ${s.cevap}`).join('; ')}`).join('\n')}` : ''}`; } catch { /* kılavuz yoksa rapor yeter */ }
  const goruntu = gorseller.length ? `## Ekran görüntüleri\nSahibi şunları ekledi; cevap vermeden önce hepsine Read ile bak:\n${gorseller.map(x => `- ${join(GORSEL, x)}`).join('\n')}` : '';
  return [ilk && `Bir oyun yayınlama aracının yardımcısısın. Aracı kullanan kişi yazılımdan ve mağaza işlerinden anlamaz; tek başına, sana soruyor. Türkçe, sade ve kısa cevap ver.

## Kurallar
- İlk cümle doğrudan cevap olsun: “Evet, …”, “Hayır, …”, “Şunu seç: …”. Sonra gerekiyorsa en çok 6 kısa, numaralı adım: hangi sayfa, hangi düğme (ekranda yazdığı gibi).
- Ekran görüntüsündeki soruya bakmadan genel bilgi verme. Görüntü yanlış oyunu, yanlış hesabı ya da yanlış sayfayı gösteriyorsa önce onu söyle.
- Emin değilsen tahmin etme; neye bakman gerektiğini söyle. Geri alınamayan bir adımsa (yayınlama, silme, kimlik) bunu açıkça yaz.
- Panelde bunu yapan bir düğme varsa onu göster. Panelin bölümleri: Seç, Hazırla, Kontrol et, Yayınla, Yayından sonra. Aracın kaynak kodunu (${join(KOK, 'src')}) ve oyunun klasörünü okuyabilirsin; hiçbir şeyi değiştiremezsin.
- Parola, anahtar ya da doğrulama kodu isteme. Hukuki beyanları (tacirlik gibi) onun yerine seçme; neye göre karar vereceğini anlat.
- Kod adları, dosya yolları ve teknik terimler kullanma; düzeltme kodda gerekiyorsa “oyunun kodunda düzeltilecek” de ve neyin yanlış olduğunu bir cümleyle anlat.
- En son satıra yalnızca şunlardan birini yaz: TUR: sahibi (kendi yapacağı adım) | TUR: oyun (oyunun kodu, metni ya da görseli düzeltilmeli) | TUR: arac (yayın aracında hata ya da eksik var) | TUR: magaza (beklemek gerekiyor)`,
    `## Panelin şu anki durumu\n${rapor(oyun).split('## İstediğim')[0].trim()}`, adim, goruntu, `## Soru\n${soru || 'Ekran görüntüsündeki yerde ne yapmalıyım?'}`].filter(Boolean).join('\n\n');
}
/** Soruyu başlatır ve hemen döner; cevap gelince konuşma dosyasına yazılır. */
export function sor(oyun, { soru, gorseller = [], yer }, { calistir = komut } = {}) {
  soru = String(soru ?? '').trim().slice(0, 6000); gorseller = gorseller.slice(0, 6); gorseller.forEach(yardimGorselYolu); if (!soru && !gorseller.length) throw new Error('Sorunu yaz ya da ekran görüntüsü ekle.');
  if (suren.has(oyun.id)) throw new Error('Önceki sorunun cevabı hazırlanıyor.');
  const k = okuVarsa(yol(oyun.id), { mesajlar: [] }), simdi = new Date().toISOString(), ilk = !k.oturum; k.mesajlar.push({ kim: 'sen', metin: soru, gorseller, yer, zaman: simdi }); k.suruyor = simdi; k.mesajlar = k.mesajlar.slice(-60); yaz(yol(oyun.id), k);
  // Okuma izni yalnızca oyunun klasörü, aracın kodu ve eklenen görüntüler içindir; dışarısı kendiliğinden reddedilir.
  const kok = ev(oyun.klasor), g = guvenlik(), kapali = [...g.permissions.deny, `Read(/${join(KOK, 'ayarlar.json')})`, `Read(/${join(KOK, '.veri', 'oturum.json')})`], bitti = suren.set(oyun.id, true) && (x => { const s = { ...okuVarsa(yol(oyun.id), { mesajlar: [] }), suruyor: null, ...(x.oturum !== undefined ? { oturum: x.oturum } : {}) }; s.mesajlar.push({ kim: 'claude', metin: x.metin, ...(x.tur ? { tur: x.tur } : {}), zaman: new Date().toISOString() }); yaz(yol(oyun.id), s); suren.delete(oyun.id); });
  const dene = async devam => {
    let sonuc = null; const arg = ['-p', istek(oyun, { soru, gorseller, yer }, !devam), '--output-format', 'stream-json', '--verbose', '--permission-mode', 'default', '--max-turns', '40', '--strict-mcp-config', '--tools', 'Read,Grep,Glob,WebSearch', '--allowedTools', 'WebSearch', '--disallowedTools', 'Bash,Edit,Write,NotebookEdit,WebFetch,Task,Agent', '--settings', JSON.stringify({ permissions: { deny: kapali } }), ...['src', 'panel', 'sablonlar'].flatMap(x => ['--add-dir', join(KOK, x)]), '--add-dir', GORSEL, ...(devam ? ['--resume', devam] : [])];
    mkdirSync(GORSEL, { recursive: true }); try { await calistir('claude', arg, { yer: kok, sessiz: true, sinir: 10 * 60000, yazdir: () => {} }).then(c => { for (const s of c.split('\n')) try { const o = JSON.parse(s); if (o.type === 'result') sonuc = o; } catch { /* yarım satır */ } }); } catch (h) { if (devam && /No conversation found/i.test(h.message)) return dene(null); throw h; }
    if (!sonuc) throw new Error('Claude cevap vermeden durdu.'); if (sonuc.is_error) { if (devam && /No conversation found/i.test(String(sonuc.result))) return dene(null); throw new Error(String(sonuc.result ?? sonuc.subtype)); }
    return sonuc;
  };
  const is = dene(k.oturum ?? null).then(s => { const ham = String(s.result ?? '').trim(), tur = /TUR:\s*(sahibi|oyun|arac|magaza)\s*$/i.exec(ham)?.[1]?.toLowerCase(); bitti({ metin: maskele(ham.replace(/\n*TUR:.*$/is, '').trim()) || 'Cevap boş geldi, yeniden sor.', tur, oturum: s.session_id ?? null }); kaydet(oyun, 'Yardımcıya soruldu', temizle(soru).slice(0, 200)); },
    h => bitti({ metin: /komutu bulunamadı/.test(h.message) ? 'Bu Mac’te Claude Code kurulu değil. Aşağıdaki “Raporu kopyala” ile soruyu herhangi bir yapay zekâya sorabilirsin.' : `Cevap alınamadı: ${hataAcikla(h.message).bilinen ? hataAcikla(h.message).baslik : maskele(h.message).split('\n')[0].slice(0, 200)}` }));
  return { basladi: true, bitince: is };
}
export function yardimTemizle(oyun) { if (suren.has(oyun.id)) throw new Error('Cevap hazırlanırken silinemez.'); const k = okuVarsa(yol(oyun.id)); for (const m of k?.mesajlar ?? []) for (const g of m.gorseller ?? []) rmSync(join(GORSEL, g), { force: true }); rmSync(yol(oyun.id), { force: true }); return { tamam: true }; }

/** VS Code'daki Claude Code'a yapıştırılacak düzeltme isteği: oyunun ya da aracın kendisi için. */
export function duzeltIstegi(oyun, ne, sira) {
  const k = okuVarsa(yol(oyun.id), { mesajlar: [] }), i = Number.isInteger(sira) ? sira : k.mesajlar.length - 1, cevap = k.mesajlar[i]?.metin ?? '', soru = k.mesajlar.slice(0, i).reverse().find(m => m.kim === 'sen'), ek = (soru?.gorseller ?? []).filter(x => existsSync(join(GORSEL, x))).map(x => `- ${join(GORSEL, x)}`).join('\n'), ne_ = `## Sahibinin söylediği\n${soru?.metin || '(yalnızca ekran görüntüsü)'}${ek ? `\n\nEkran görüntüleri (önce bunlara bak):\n${ek}` : ''}\n\n## İlk teşhis\n${cevap}`;
  if (ne === 'arac') return { klasor: KOK, metin: `Bu klasör, oyunları App Store ve Google Play’e çıkaran yerel bir araç (Node, paketsiz). Aşağıdaki sorunu araçta düzelt.\n\n${ne_}\n\n${rapor(oyun)}\n\n## Nasıl çalışacaksın\n- Önce sorunu yaratan yeri bul, sonra onu yakalayan bir test ekle (test/), sonra düzelt. \`node --test\` tamamen geçmeli.\n- Mağazaya yazan hiçbir işi çalıştırma, build alma, paneli kapatma. ayarlar.json, oyunlar.json ve .veri klasörüne yazma; anahtar dosyalarını açma.\n- Onay penceresini, planın sahibine gösterilmesini ve “gönderme ayrı onay ister” kuralını zayıflatma.\n- Düzeltme yalnızca bu oyuna değil her oyuna uysun. package.json sürümünü bir artır, SURUM-NOTLARI.md’ye bir cümle yaz.\n- Bitince ne düzeldiğini iki cümleyle, sade Türkçe anlat. Sonra panelde “Paneli yenile” düğmesi çıkar.` };
  return { klasor: ev(oyun.klasor), metin: `Bu oyunu mağazaya hazırlarken şu sorun çıktı; oyunda düzelt.\n\n${ne_}\n\n## Nasıl çalışacaksın\n- Önce nedenini bul, tahminle değiştirme. Yalnızca bu sorunu düzelt; başka yere dokunma.\n- \`yayin/\` klasöründeki kurallar geçerli: kimlikler \`yayin-kimlikleri\` dosyasından okunur, metinler \`yayin/metinler\` içindedir.\n- Aynı hatanın benzeri başka yerde var mı bak. Derleme hatası kalmasın. Commit atma, build alma, mağazaya gönderme.\n- Bitince ne değiştirdiğini ve telefonda neyi denemem gerektiğini sade Türkçe yaz.` };
}
/** Bütün oyunlarda sorulanlar: aracı bir sonraki sürümde neyin geliştireceği buradan görülür. */
export function takildiklarim() {
  const l = oyunlar().flatMap(o => { const m = okuVarsa(yol(o.id), { mesajlar: [] }).mesajlar; return m.map((x, i) => x.kim === 'sen' ? { oyun: o.ad, soru: x.metin || '(ekran görüntüsü)', yer: x.yer ?? '', zaman: x.zaman, tur: m[i + 1]?.tur ?? null, cevap: m[i + 1]?.metin ?? '' } : null).filter(Boolean); }).sort((a, z) => z.zaman.localeCompare(a.zaman));
  return { liste: l.map(x => ({ ...x, turAdi: TUR[x.tur] })), metin: temizle(`# Aracı kullanırken takıldığım yerler (araç ${oku(join(KOK, 'package.json')).version})\n\n${l.map(x => `- [${x.tur ?? '?'}] ${x.oyun}, ${x.yer || 'ana ekran'}: ${x.soru.replace(/\s+/g, ' ')}\n  Cevap: ${x.cevap.replace(/\s+/g, ' ').slice(0, 300)}`).join('\n')}\n\n## İstediğim\nBu listeye bak: aynı yerde birden çok soru varsa araç orada kendisi anlatmalı ya da işi kendisi yapmalı. Her madde için aracı nasıl değiştireceğini söyle, sonra testleriyle yap.`) };
}
