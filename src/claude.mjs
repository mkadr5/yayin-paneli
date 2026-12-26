// "Oyunu hazırla": Claude Code'u oyunun klasöründe arka planda çalıştırır. VS Code gerekmez; soruları panele düşer.
import { existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { KOK, VERI, ayarlar, ev, okuVarsa, paketYolu, yaz } from './ortak.mjs';
import { hazirlikPromptu } from './hazirlik.mjs';
import { komut } from './komut.mjs';
import { motor } from './proje.mjs';

const OTURUM = join(VERI, 'oturum.json'), arac = l => l.map(x => 'mcp__yayin-paneli__' + x);
// Anahtar dosyalarının durduğu klasörler ayarlardan bulunur; hepsi Claude'a kapatılır.
const gizli = () => [...new Set(['~/.appstoreconnect', '~/.ssh', '~/.config', ...Object.values(ayarlar().anahtarlar ?? {}).filter(x => typeof x === 'string' && x.includes('/')).map(x => dirname(x))])].filter(k => !['~', '/', '~/Documents', '~/Desktop', '~/Downloads'].includes(k));
// Komutlar yalıtılmış çalışır: proje dışına yazamaz, listede olmayan siteye bağlanamaz, anahtar klasörünü okuyamaz.
export const guvenlik = (GIZLI = gizli()) => ({
  permissions: { deny: [...GIZLI.flatMap(k => [`Read(${k}/**)`, `Edit(${k}/**)`]), 'Read(**/key.properties)', ...Object.values(ayarlar().anahtarlar ?? {}).filter(x => typeof x === 'string' && x.includes('/')).map(x => `Read(${x})`), 'Read(**/*.jks)', 'Read(**/*.p8)', 'Read(**/.env*)', 'Bash(git push *)', 'Bash(git commit *)'] },
  sandbox: { enabled: true, autoAllowBashIfSandboxed: true, allowUnsandboxedCommands: false, failIfUnavailable: true, filesystem: { allowWrite: ['~/.pub-cache'] }, credentials: { files: [...GIZLI, ...Object.values(ayarlar().anahtarlar ?? {}).filter(x => typeof x === 'string' && x.includes('/'))].map(path => ({ path, mode: 'deny' })) },
    network: { strictAllowlist: true, allowedDomains: ['pub.dev', '*.pub.dev', 'package.openupm.com', 'packages.unity.com', 'dl.google.com'] } },
});

// Unity açıksa Claude derleme hatasını görebilsin. Editörde doğrudan kod çalıştıran araçlar listede yok.
const EDITOR = ['read_console', 'refresh_unity', 'manage_editor', 'execute_menu_item', 'run_tests', 'get_test_job'].map(x => 'mcp__UnityMCP__' + x);
const UNITY_EK = `
- Unity açıksa UnityMCP araçlarını kullan: C# değiştirince projeyi yenile, konsolda derleme hatası kalmadığını gör, varsa EditMode testlerini çalıştır. Unity kapalıysa derlemeyi denemediğini özete yaz.
- Projede ekranları kendisi gezip görüntü alan bir araç varsa mağaza görüntüleri için onu kullan; menüsü yoksa küçük bir Editor menüsü ekleyip çalıştırabilirsin. Çıktı \`yayin/gorseller/ham\` klasörüne gitsin. Oyuncu kaydını değiştiriyorsa önce yedekle, sonra geri koy.
- Projenin kendi build metodu Editör penceresine bağlıysa \`build.json\` yazma.`;

const EK = `## Bu çalıştırma
Seni sahibinin yayın paneli arka planda başlattı; karşında kimse yok, onay penceresi açılmaz.
- Sahibine soracağın her şeyi yalnızca \`yayin/sorular.json\` dosyasına yaz. Bir cevabı uyguladığında o soruya \`"islendi": true\` ekle.
- Gerçek ekran görüntülerine kendin ulaşamıyorsan sorularda, oyundan alınmış görüntüleri \`yayin/gorseller/ham\` klasörüne koymasını iste; hangi ekranların gerektiğini yaz. Klasör doluysa mağaza görsellerini onlardan üret.
- Projede gerçek AdMob kimlikleri zaten varsa \`yayin/admob.json\` dosyasına yaz: \`{ "ios": { "uygulama", "<birim>" }, "android": {…} }\`.`;

/** Akıştaki her olayı bir cümleye çevirir. */
export function cevir(olay, kok) {
  if (olay.type !== 'assistant') return [];
  const kisa = y => { const r = relative(kok, String(y ?? '')); return r.startsWith('..') ? String(y) : r; };
  return (olay.message?.content ?? []).flatMap(p => {
    if (p.type === 'text' && p.text?.trim()) return [p.text.trim()];
    if (p.type !== 'tool_use') return [];
    const g = p.input ?? {};
    return [{ Read: `Okuyor: ${kisa(g.file_path)}`, Write: `Yazıyor: ${kisa(g.file_path)}`, Edit: `Değiştiriyor: ${kisa(g.file_path)}`, Bash: `Çalıştırıyor: ${g.description ?? String(g.command).split('\n')[0].slice(0, 100)}`, Grep: `Arıyor: ${g.pattern}`, Glob: `Arıyor: ${g.pattern}` }[p.name] ?? (p.name.startsWith('mcp__yayin-paneli__') ? `Yayın aracı: ${p.name.slice(18)}` : null)].filter(Boolean);
  });
}

export async function oyunuHazirla(b, { oyun, not, calistir = komut }) {
  const kok = ev(oyun.klasor), oturumlar = okuVarsa(OTURUM, {}), eski = oturumlar[oyun.id], degisen = new Set(), unity = motor(kok) === 'unity'; let sonuc = null;
  const istek = [eski ? 'Yayın hazırlığına kaldığın yerden devam et. Güncel kurallar ve durum aşağıda; panelde verilen cevapları `yayin/sorular.json` içinden al.' : '', hazirlikPromptu(oyun), EK + (unity ? UNITY_EK : ''), not ? `## Sahibinin notu\n${not}` : ''].filter(Boolean).join('\n\n');
  const satir = s => {
    let o; try { o = JSON.parse(s); } catch { return b.de(s); }
    if (o.session_id && o.type === 'system' && o.subtype === 'init') yaz(OTURUM, { ...okuVarsa(OTURUM, {}), [oyun.id]: o.session_id });
    if (o.type === 'system' && o.subtype === 'permission_denied') b.de(`İzin verilmedi: ${o.tool_name ?? ''}`);
    if (o.type === 'system' && o.subtype === 'init' && o.model) b.de(`Model: ${o.model}`);
    if (o.type === 'result') sonuc = o;
    for (const p of o.type === 'assistant' ? o.message?.content ?? [] : []) if (p.type === 'tool_use' && ['Write', 'Edit'].includes(p.name)) { const y = relative(kok, p.input?.file_path ?? ''); if (!y.startsWith('yayin/')) degisen.add(y); }
    cevir(o, kok).forEach(m => b.de(m));
  };
  const arg = devam => ['-p', istek, '--output-format', 'stream-json', '--verbose', '--permission-mode', 'acceptEdits', '--allowedTools', arac(['hazirlik', 'kontrol_et', 'yasal_hazirla', 'is_durumu']).concat(unity ? EDITOR : []).join(','), '--disallowedTools', arac(['build_al', 'is_iste', 'oyun_ekle']).join(','),
    ...(unity ? [] : ['--strict-mcp-config']), '--mcp-config', JSON.stringify({ mcpServers: { 'yayin-paneli': { type: 'stdio', command: process.execPath, args: [join(KOK, 'src', 'mcp.mjs')] } } }), '--settings', JSON.stringify(guvenlik()), ...(devam ? ['--resume', devam] : [])];
  const dene = devam => calistir('claude', arg(devam), { yer: kok, yazdir: satir, sinir: 4 * 36e5 });
  b.de(eski ? 'Claude kaldığı yerden devam ediyor' : 'Claude oyunu inceliyor; ilk hazırlık uzun sürebilir');
  try { await dene(eski); }
  catch (h) {
    if (/bulunamadı/.test(h.message)) throw new Error('Claude Code komutu bulunamadı. Terminal’de "claude" yazınca açılıyor mu bak.');
    // Eski oturum silinmişse baştan başlanır.
    if (eski && !sonuc && /No conversation found|session/i.test(h.message)) { b.de('Eski oturum bulunamadı, yeniden başlanıyor'); await dene(null); }
    else if (!sonuc) throw h;
  }
  if (!sonuc) throw new Error('Claude sonuç bildirmeden durdu.');
  if (sonuc.is_error) throw new Error(`Claude durdu: ${sonuc.result ?? sonuc.subtype}`);
  const acik = okuVarsa(paketYolu(oyun, 'sorular.json'), []).filter(s => !String(s.cevap ?? '').trim()).length;
  if (acik) b.sana(`${acik} soru cevabını bekliyor. "Sorular" sekmesine geç.`);
  return { ozet: sonuc.result ?? '', degisen: [...degisen] };
}
