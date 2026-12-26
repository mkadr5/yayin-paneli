// Aracı başka bir klasörden buraya taşır: ayarlar, oyun listesi ve iş geçmişi kopyalanır. Eski klasörde hiçbir şey değişmez ya da silinmez;
// anahtar dosyaları zaten araçta durmaz, yalnızca yerleri taşınır.
import { constants, cpSync, existsSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative } from 'node:path';
import { KOK, VERI, ayarlar, ayarlariYaz, ev, kaydet, oku, okuVarsa, oyunlar, oyunlariYaz, yaz } from './ortak.mjs';
import { komut } from './komut.mjs';

// Yeniden üretilebilen ya da yalnızca eski sürüme ait olanlar gelmez.
const GELMEZ = new Set(['xcode', 'gecici', 'komut', 'tarayici', 'ortam.json', 'oturum.json']);
/** Ayarda yazmıyorsa imza anahtarlarının klasörü Belgeler'in altında oyunların adından bulunur; bulunmazsa güncelleme çıkarılamaz. */
function anahtarKlasoru(liste, belgeler) {
  if (!existsSync(belgeler)) return null; const say = k => liste.filter(o => existsSync(join(k, o.id, 'key.properties'))).length, l = readdirSync(belgeler, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => join(belgeler, e.name)).map(k => [say(k), k]).sort((a, z) => z[0] - a[0])[0]; return l?.[0] ? l[1].replace(homedir(), '~') : null;
}
export function tasi(klasor, { belgeler = join(homedir(), 'Documents') } = {}) {
  const eski = ev(klasor ?? ''); if (eski === KOK) throw new Error('Bu, aracın şu anki klasörü. Eskisini seç.'); if (!existsSync(join(eski, 'src/panel.mjs')) || !existsSync(join(eski, 'ayarlar.json'))) throw new Error('Bu klasörde aracın eski ayarları yok. İçinde “Paneli-Ac” ve “ayarlar.json” olan klasörü seç.');
  if (oyunlar().length) throw new Error('Burada zaten oyun var; karışmasın diye taşınmadı.');
  const suren = existsSync(join(eski, '.veri/isler')) && readdirSync(join(eski, '.veri/isler')).filter(f => f.endsWith('.json')).map(f => okuVarsa(join(eski, '.veri/isler', f))).find(i => { if (i?.durum !== 'calisiyor' || !i.pid) return false; try { process.kill(i.pid, 0); return true; } catch { return false; } }); if (suren) throw new Error('Eski klasörde bir iş sürüyor. Bitince yeniden dene.');
  const a = oku(join(eski, 'ayarlar.json')), l = okuVarsa(join(eski, 'oyunlar.json'), []), v = join(eski, '.veri');
  if (!a.androidAnahtarKlasoru) { const k = anahtarKlasoru(l, belgeler); if (k) a.androidAnahtarKlasoru = k; }
  // Aynı diskte kopya yer kaplamaz (APFS). Aracın eski sürüm yedekleri gelmez.
  if (existsSync(v)) cpSync(v, VERI, { recursive: true, preserveTimestamps: true, verbatimSymlinks: true, mode: constants.COPYFILE_FICLONE, filter: y => { const r = relative(v, y); return !r || !(GELMEZ.has(r.split('/')[0]) || /^yedek\/[^/]+$/.test(r) && (/^yedek\/arac-/.test(r) || statSync(y).isDirectory() && existsSync(join(y, 'src')))); } });
  ayarlariYaz(a); oyunlariYaz(l); yaz(join(VERI, 'tasindi.json'), { eski, zaman: new Date().toISOString() }); kaydet(null, 'Eski klasörden taşındı', `${l.length} oyun`); return { oyun: l.length, anahtarKlasoru: ayarlar().androidAnahtarKlasoru ?? null };
}
/** Panelin denetimini VS Code'daki Claude Code'a açar; taşınmış eski klasörün bağlantısını kaldırır. */
export async function mcpBagla(calistir = komut) {
  const c = (...a) => calistir('claude', ['mcp', ...a], { sessiz: true, sinir: 90000 }), eski = okuVarsa(join(VERI, 'tasindi.json'))?.eski;
  if (eski) for (const s of (await c('list').catch(() => '')).split('\n')) { const ad = /^([\w-]+):\s/.exec(s)?.[1]; if (ad && s.includes(join(eski, 'src/mcp.mjs'))) await c('remove', '--scope', 'user', ad).catch(() => {}); }
  await c('remove', '--scope', 'user', 'yayin-paneli').catch(() => {});
  try { await c('add', '--scope', 'user', 'yayin-paneli', '--', process.execPath, join(KOK, 'src/mcp.mjs')); } catch (h) { throw /bulunamadı/.test(h.message) ? new Error('Bu Mac’te Claude Code komutu bulunamadı. Kurunca yeniden dene; bu bağlantı olmadan da panel çalışır.') : h; }
  return { tamam: true, not: 'Bağlandı. VS Code’da Claude’u yeniden aç.' };
}
