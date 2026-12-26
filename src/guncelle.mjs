// Aracın kendi güncellemesi: depo git ile indirildiyse yeni sürüm tek düğmeyle alınır. Sahibinin ayarları, oyunları ve anahtarları depoda değildir, dokunulmaz.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { KOK, kaydet, oku } from './ortak.mjs';
import { komut } from './komut.mjs';

const g = (calistir, ...a) => calistir('git', ['-C', KOK, ...a], { sessiz: true, sinir: 60000 }).then(x => x.trim());
export async function guncellemeBak(calistir = komut, kok = KOK) {
  const surum = oku(join(KOK, 'package.json')).version; if (!existsSync(join(kok, '.git'))) return { surum, git: false };
  try {
    if (!await g(calistir, 'remote')) return { surum, git: false }; await g(calistir, 'fetch', '--quiet'); const uzak = JSON.parse(await g(calistir, 'show', '@{u}:package.json')).version, geride = Number(await g(calistir, 'rev-list', '--count', 'HEAD..@{u}'));
    return { surum, git: true, yeni: geride > 0 ? uzak : null, degismis: Boolean(await g(calistir, 'status', '--porcelain', '--untracked-files=no')) };
  } catch (h) { return { surum, git: true, hata: h.message.split('\n')[0] }; }
}
export async function guncelle(calistir = komut, kok = KOK) {
  const d = await guncellemeBak(calistir, kok); if (!d.git) throw new Error('Araç git ile indirilmemiş; yeni sürümü elle indirmen gerekiyor.'); if (!d.yeni) throw new Error(d.hata ?? 'Araç zaten güncel.');
  if (d.degismis) throw new Error('Aracın dosyalarında sana ait değişiklik var. Kaybolmasın diye güncellenmedi; VS Code’da Claude’a “değişikliklerimi koruyup git pull yap” de.');
  await g(calistir, 'pull', '--ff-only', '--quiet'); kaydet(null, 'Araç güncellendi', `${d.surum} > ${d.yeni}`); return { surum: d.yeni };
}
