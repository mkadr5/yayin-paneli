// "Takıldım" raporu: yapay zekâya ya da birine yapıştırılacak özet. Anahtar, parola, e-posta ve kullanıcı adı içermez.
import { homedir, release } from 'node:os';
import { KOK, maskele, oku } from './ortak.mjs';
import { join } from 'node:path';
import { isGunlugu, isler } from './isler.mjs';
import { akis } from './akis.mjs';
import { ortamKaydi } from './ortam.mjs';
import { OZELLIKLER, secimOku } from './secim.mjs';
export const temizle = m => maskele(m).split(homedir()).join('~').replace(/\/Users\/[^/\s"']+/g, '~').replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[e-posta]').replace(/\b[A-Z0-9]{10}\b(?=\.p8|\)|")/g, '[kimlik]').replace(/((?:pass|parola|secret|token)\w*\s*[:=]\s*)\S+/gi, '$1[gizli]');
export function rapor(oyun, not) {
  const a = akis(oyun), s = secimOku(oyun), son = isler(oyun.id).slice(0, 4), hatali = son.find(i => i.durum === 'hata'), o = ortamKaydi(), x = a.simdi;
  return temizle([`# Yayın aracında takıldım`, not && `Benim notum: ${not}`, `Araç ${oku(join(KOK, 'package.json')).version}, ${process.platform} ${release()}, Node ${process.version}`, `Oyun: ${s.ad} (${s.proje?.motor ?? 'motor okunamadı'}), kimlik ${s.kimlik}, sürüm ${s.proje?.surum ?? '?'}`, `Seçilenler: ${OZELLIKLER.filter(z => s.ozellikler[z.id]).map(z => z.ad).join(', ') || 'yok'}`, `Panelin şu an istediği: ${x?.adim?.ad ?? x?.baslik ?? x?.tur ?? 'yok'}${x?.adim?.kilit ? ` (kilitli: ${x.adim.kilit})` : ''}`,
    `Mağaza: App Store ${a.magaza?.apple?.metin ?? 'okunmadı'}; Google Play ${a.magaza?.play?.metin ?? 'okunmadı'}`, o && `Bilgisayarda eksik: ${o.liste.filter(z => !z.tamam).map(z => `${z.ad} (${z.not})`).join('; ') || 'yok'}`, `## Son işler\n${son.map(i => `- ${i.tur}${i.secenek?.asama ? ' ' + i.secenek.asama : ''}: ${i.durum}${i.hata ? ` — ${i.hata}` : ''}`).join('\n') || '- yok'}`, hatali && `## Hatanın günlüğü\n\`\`\`\n${isGunlugu(hatali.id, 80)}\n\`\`\``,
    '## İstediğim\nNe olduğunu sade Türkçeyle, tek cümlede söyle. Sonra ne yapacağımı numaralı ve kısa adımlarla yaz.'].filter(Boolean).join('\n\n'));
}
