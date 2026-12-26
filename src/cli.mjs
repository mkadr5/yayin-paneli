// Terminalden kullanım: node src/cli.mjs <komut> [oyun]. MCP bağlı değilken yapay zekâ yardımcısı da bununla denetler.
import { maskele, oyunBul, oyunYoldan, oyunlar } from './ortak.mjs';
import { yasalHazirla, hazirlikPromptu } from './hazirlik.mjs';
import { hazirMi } from './hazir.mjs';
const [komut, ad] = process.argv.slice(2), sec = () => { const o = ad ? oyunBul(ad) : oyunYoldan(process.cwd()); if (!o) throw new Error(`Oyunu yaz: ${oyunlar().map(x => x.id).join(', ')}`); return o; };
const KOMUT = {
  kontrol: () => { const h = hazirMi(sec()), k = h.kontrol; const l = [...k.sonuc.map(s => `[${s.seviye === 'hata' ? 'HATA' : 'UYARI'}] ${s.alan}: ${s.mesaj}${s.dosya ? ` (yayin/${s.dosya})` : ''}`), ...(h.kodIsi ?? []).map(s => `[EKSİK] ${s.ad}: ${s.not}`)]; console.log(l.join('\n') || 'Eksik yok.'); if (!k.gecti || h.kodIsi?.length) process.exitCode = 1; },
  yasal: () => { const s = yasalHazirla(sec()); console.log([...s.yapilan.map(x => 'Hazırlandı: ' + x), ...s.atlanan].join('\n')); },
  prompt: () => console.log(hazirlikPromptu(sec())), oyunlar: () => console.log(oyunlar().map(o => `${o.id}\t${o.ad}\t${o.klasor ?? ''}`).join('\n')),
};
try { if (!KOMUT[komut]) throw new Error('Kullanım: node src/cli.mjs kontrol|yasal|prompt|oyunlar [oyun]'); KOMUT[komut](); } catch (h) { console.error(maskele(h.message)); process.exit(2); }
