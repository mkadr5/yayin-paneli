// Claude Code'un konuştuğu taraf: standart giriş/çıkışta satır başına bir JSON-RPC iletisi.
// Mağaza sayfasına ya da yayına dokunan hiçbir araç yoktur; onlar yalnızca istenir, sahibi panelden onaylar.
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { KOK, maskele, oku, oyunBul, oyunYoldan, oyunlar, kaydet } from './ortak.mjs';
import { hazirMi } from './hazir.mjs';
import { hazirlikPromptu, yasalHazirla } from './hazirlik.mjs';
import { durumuYenile, oyunEkle } from './islem.mjs';
import { ISLER, isAc, isGunlugu, isOku, isler } from './isler.mjs';

const SURUMLER = ['2024-11-05', '2025-03-26', '2025-06-18', '2025-11-25'];
const oyunAlani = { oyun: { type: 'string', description: 'Oyunun kimliği. Boşsa açık olan proje klasöründen bulunur.' } };
const sec = a => {
  if (a?.oyun) return oyunBul(a.oyun);
  const klasor = process.env.CLAUDE_PROJECT_DIR || process.cwd(), oyun = oyunYoldan(klasor);
  if (!oyun) throw new Error(`Bu klasör listede yok: ${klasor}. Önce oyun_ekle aracını çalıştır ya da "oyun" ver. Var olanlar: ${oyunlar().map(o => o.id).join(', ')}`);
  return oyun;
};
const satir = s => `[${s.seviye === 'hata' ? 'HATA' : 'UYARI'}] ${s.alan}: ${s.mesaj}${s.dosya ? ` (yayin/${s.dosya})` : ''}`;

const DURUM = { bekliyor: 'panelde onay bekliyor', onay: 'onay penceresi açık', calisiyor: 'sürüyor', bitti: 'bitti', hata: 'hata verdi', iptal: 'iptal edildi', bosta: 'değişecek bir şey yok' };
const isYazisi = (i, gunluk) => [`${ISLER[i.tur].ad}${i.secenek?.asama ? `: ${i.secenek.asama}` : ''} (${i.id}): ${DURUM[i.durum]}`, i.hata && `Hata: ${i.hata}`, i.uyari, i.durum === 'bekliyor' && `Yapılacaklar:\n${i.plan.map(p => '- ' + p).join('\n')}`, i.kontrol?.length && `Geri okumada görünmeyenler:\n${i.kontrol.map(p => '- ' + p).join('\n')}`, i.kalan?.length && `Sahibine kalanlar:\n${i.kalan.map(k => `- ${k.is}${k.adres ? ' ' + k.adres : ''}`).join('\n')}`, gunluk && `Günlüğün sonu:\n${gunluk}`].filter(Boolean).join('\n');
const ISTENEN = Object.keys(ISLER).filter(k => ISLER[k].onay && !['zincir', 'pilot'].includes(k));

const ARACLAR = {
  hazirlik: { aciklama: 'Bu oyunu yayına hazırlamak için sabit kuralları ve şu anki eksikleri verir. Yayın hazırlığına başlarken ilk bunu çağır.', alan: oyunAlani, salt: true, is: a => hazirlikPromptu(sec(a)) },
  kontrol_et: { aciklama: 'yayin/ klasörünü ve projeyi mağaza kurallarına göre denetler. Hata kalmayana kadar düzeltip yeniden çalıştır.', alan: oyunAlani, salt: true, is: a => {
    const o = sec(a), h = hazirMi(o), k = h.kontrol, e = h.kodIsi ?? []; kaydet(o, k.gecti && !e.length ? 'Kontrolden geçti' : 'Kontrolden geçmedi', `${k.hatalar} hata, ${e.length} eksik, ${k.uyarilar} uyarı`);
    return `${o.ad}: ${k.gecti && !e.length ? 'geçti' : 'geçmedi'}. ${k.hatalar} hata, ${e.length} eksik, ${k.uyarilar} uyarı.\n` + [...k.sonuc.map(satir), ...e.map(s => `[EKSİK] ${s.ad}: ${s.not}`)].join('\n');
  } },
  yasal_hazirla: { aciklama: 'yayin/oyun.json ve yayin/yasal.json bilgilerinden dört yasal sayfayı (HTML) ve Google Play veri güvenliği CSV’sini üretir.', alan: oyunAlani, is: a => {
    const s = yasalHazirla(sec(a));
    return [`Hazırlandı: ${s.yapilan.join(', ')}`, ...s.atlanan.map(x => `Yasal sayfalar üretilmedi: ${x}`), ...(s.csvDegisen.length ? [`CSV’de ${s.csvDegisen.length} cevap değişti:`, ...s.csvDegisen.slice(0, 15).map(d => `- ${d.soru}: ${d.eski || 'boş'} > ${d.yeni || 'boş'}`)] : []), 'Sahibi sayfaları ve CSV’yi panelden alacak.'].join('\n');
  } },
  durum: { aciklama: 'Oyunların App Store ve Google Play inceleme durumunu mağazadan okur. Hiçbir şeyi değiştirmez.', alan: { oyun: { type: 'string', description: 'Tek bir oyun. Boşsa hepsi okunur.' } }, salt: true, dis: true, is: async a => {
    const liste = a?.oyun ? [oyunBul(a.oyun)] : oyunlar(), d = await durumuYenile(liste), yazi = x => x?.hata ? `okunamadı (${x.hata})` : [x?.surum, x?.metin].filter(Boolean).join(' ');
    return liste.map(o => `${o.ad}\n  App Store: ${yazi(d[o.id].apple)}\n  Google Play: ${yazi(d[o.id].play)}`).join('\n');
  } },
  oyun_ekle: { aciklama: 'Bir Unity ya da Flutter projesini listeye ekler. Motoru, kimliği ve SDK’ları kendisi bulur.', alan: { klasor: { type: 'string', description: 'Projenin tam yolu' }, ad: { type: 'string', description: 'Panelde görünecek ad' } }, zorunlu: ['klasor'], is: a => { const o = oyunEkle(a.klasor, a.ad); return `${o.ad} eklendi (${o.kimlik}). Şimdi hazirlik aracını çalıştır.`; } },
  build_al: { aciklama: 'Android ya da iOS build alır ve test kanalına (Play dahili test, TestFlight) yükler. Herkese açık yayına dokunmaz. İş arka planda sürer; is_durumu ile izle. Yalnızca sahibi isteyince çağır.', alan: { ...oyunAlani, platform: { type: 'string', enum: ['android', 'ios'] }, surum: { type: 'string', description: 'Örneğin 1.2.0. Boşsa projedeki sürüm.' }, gonder: { type: 'boolean', description: 'false ise yalnızca build alır, yüklemez.' } }, zorunlu: ['platform'], dis: true, is: async a => { if (!['android', 'ios'].includes(a.platform)) throw new Error('platform android ya da ios olmalı.'); return isYazisi(await isAc(sec(a).id, a.platform, a, { kim: 'Claude Code' })) + '\nPanelden de izlenir.'; } },
  is_iste: { aciklama: `Mağazaya yazan bir işi ister. Araç ne değişeceğini çıkarıp panele koyar; sahibi okuyup kendi onaylayana kadar hiçbir şey yazılmaz. Türler: ${ISTENEN.map(k => `${k} (${ISLER[k].ad})`).join(', ')}.`, alan: { ...oyunAlani, tur: { type: 'string', enum: ISTENEN }, secenek: { type: 'object', description: 'İsteğe bağlı: magaza (apple|play), kademeli (applegonder), oran 0-1 (playgonder, playkademe), durdur, yorum, cevap' } }, zorunlu: ['tur'], dis: true, is: async a => { if (!ISTENEN.includes(a.tur)) throw new Error('Böyle bir iş yok.'); return isYazisi(await isAc(sec(a).id, a.tur, a.secenek ?? {}, { kim: 'Claude Code' })); } },
  is_durumu: { aciklama: 'Süren ve biten işleri, hatalarını ve günlüklerinin sonunu gösterir.', alan: { ...oyunAlani, id: { type: 'string', description: 'Tek bir işin kimliği' } }, salt: true, is: a => { if (a.id) return isYazisi(isOku(a.id), isGunlugu(a.id, 40)); const l = isler(sec(a).id).slice(0, 8); return l.map(i => isYazisi(i)).join('\n\n') || 'Henüz iş yok.'; } },
};
const ISTEM = [{ name: 'hazirlik', description: 'Bu oyunu yayına hazırla', arguments: [{ name: 'oyun', description: 'Oyunun kimliği (boş bırakılabilir)', required: false }] }];

export async function cevapla(ileti) {
  const { method, params = {} } = ileti;
  switch (method) {
    case 'initialize': return { protocolVersion: SURUMLER.includes(params.protocolVersion) ? params.protocolVersion : SURUMLER.at(-1), capabilities: { tools: {}, prompts: {} }, serverInfo: { name: 'yayin-paneli', version: oku(join(KOK, 'package.json')).version }, instructions: 'Unity ve Flutter oyunlarını mağaza yayınına hazırlar. Yayın hazırlığı istenince önce hazirlik aracını çağır. Mağazaya kendin bağlanma, anahtar dosyalarını açma, onayı kendin vermeye çalışma.' };
    case 'ping': return {};
    case 'tools/list': return { tools: Object.entries(ARACLAR).map(([name, a]) => ({ name, description: a.aciklama, inputSchema: { type: 'object', properties: a.alan, ...(a.zorunlu ? { required: a.zorunlu } : {}) }, annotations: { readOnlyHint: Boolean(a.salt), destructiveHint: false, openWorldHint: Boolean(a.dis) } })) };
    case 'tools/call': {
      const arac = Object.hasOwn(ARACLAR, params.name) ? ARACLAR[params.name] : null;
      if (!arac) throw Object.assign(new Error(`Araç yok: ${params.name}`), { kod: -32602 });
      try { return { content: [{ type: 'text', text: await arac.is(params.arguments ?? {}) }] }; }
      catch (h) { return { isError: true, content: [{ type: 'text', text: maskele(h.message) }] }; }
    }
    case 'prompts/list': return { prompts: ISTEM };
    case 'prompts/get':
      if (params.name !== 'hazirlik') throw Object.assign(new Error('Prompt yok.'), { kod: -32602 });
      return { description: ISTEM[0].description, messages: [{ role: 'user', content: { type: 'text', text: hazirlikPromptu(sec(params.arguments)) } }] };
    default: throw Object.assign(new Error(`Bilinmeyen istek: ${method}`), { kod: -32601 });
  }
}

const gonder = x => process.stdout.write(JSON.stringify(x) + '\n');
if (process.argv[1] && import.meta.url.endsWith('/mcp.mjs') && process.argv[1].endsWith('mcp.mjs')) {
  createInterface({ input: process.stdin }).on('line', async s => {
    if (!s.trim()) return;
    let ileti; try { ileti = JSON.parse(s); } catch { return gonder({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON okunamadı' } }); }
    if (ileti.id === undefined || !ileti.method) return;
    try { gonder({ jsonrpc: '2.0', id: ileti.id, result: await cevapla(ileti) }); }
    catch (h) { gonder({ jsonrpc: '2.0', id: ileti.id, error: { code: h.kod ?? -32603, message: maskele(h.message) } }); }
  });
}
