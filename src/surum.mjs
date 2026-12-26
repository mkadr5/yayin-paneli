// Yeni sürüm: numarayı projeye yazar, güncelleme turunu başlatır. Önceki turun işleri ve deneme işaretleri sıfırlanır.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { VERI, ev, kaydet, okuVarsa, yaz } from './ortak.mjs';
import { surumKiyas } from './derle.mjs';
import { tara } from './proje.mjs';
import { yapilanlar, yapildiYaz } from './yapildi.mjs';
const YOL = join(VERI, 'surum.json');
export const surumTuru = oyun => okuVarsa(YOL, {})[oyun.id] ?? null;
export function yeniSurum(oyun, surum) {
  surum = String(surum ?? '').trim(); if (!/^\d+\.\d+\.\d+$/.test(surum)) throw new Error('Sürüm 1.0.1 biçiminde olmalı.');
  const p = tara(oyun.klasor), kok = ev(oyun.klasor), m = okuVarsa(join(VERI, 'magaza.json'), {})[oyun.id] ?? {}, yayinda = [m.apple?.surumler?.find(s => s.kod === 'READY_FOR_DISTRIBUTION')?.surum, m.play?.kanallar?.find(k => k.kanal === 'production' && k.kod === 'PUBLISHED')?.surum?.match(/\d+(\.\d+)+/)?.[0]].filter(Boolean).sort(surumKiyas).at(-1);
  if (yayinda && surumKiyas(surum, yayinda) <= 0) throw new Error(`Yayında ${yayinda} var; yeni sürüm ondan büyük olmalı.`);
  if (p.motor === 'unity' && existsSync(join(kok, 'Temp/UnityLockfile'))) throw new Error('Unity bu projeyle açık görünüyor. Kapatıp yeniden dene; açıkken yazılan sürüm numarası geri alınabilir.');
  const y = join(kok, p.motor === 'unity' ? 'ProjectSettings/ProjectSettings.asset' : 'pubspec.yaml'), eski = readFileSync(y, 'utf8'), yeni = p.motor === 'unity' ? eski.replace(/^(\s*bundleVersion:).*$/m, `$1 ${surum}`) : eski.replace(/^(version:\s*)[^\s+]+/m, `$1${surum}`);
  if (yeni !== eski) yaz(y, yeni); if (tara(oyun.klasor).surum !== surum) throw new Error('Sürüm numarası projeye yazılamadı.');
  yaz(YOL, { ...okuVarsa(YOL, {}), [oyun.id]: { surum, zaman: new Date().toISOString() } });
  for (const k of Object.keys(yapilanlar(oyun.id))) if (k.startsWith('deneme-') || ['vitrin-onay', 'telefon-deneme'].includes(k)) yapildiYaz(oyun.id, k, false);
  kaydet(oyun, 'Yeni sürüm başlatıldı', surum); return { surum };
}
