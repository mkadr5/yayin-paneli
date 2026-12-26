// Build alır ve test kanalına gönderir: Google Play dahili test, TestFlight. Mağaza sayfasına ve herkese açık sürüme dokunmaz.
import { copyFileSync, chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { KOK, VERI, ev, okuVarsa, paketYolu, yaz } from './ortak.mjs';
import { appleKimlik } from './magaza.mjs';
import { bekle } from './baglanti.mjs';
import { komut } from './komut.mjs';
import { tara } from './proje.mjs';
import { anahtarDosyasi, appleProfil } from './servisler.mjs';
import { surumDurumu } from './sayfa.mjs';
import { kimlikleriYaz } from './kimlik.mjs';
import { secimOku, secimVar } from './secim.mjs';
import { yapildiYaz } from './yapildi.mjs';
import { gizlilikCikar, plistOku } from './apple-gizlilik.mjs';
import { paketeBak } from './paket.mjs';

const sayi = s => String(s).split('.').map(Number);
export const surumKiyas = (a, b) => { const x = sayi(a), y = sayi(b); for (let i = 0; i < 4; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0); return 0; };
const ozellikDosyasi = yol => Object.fromEntries(readFileSync(yol, 'utf8').split(/\r?\n/).map(s => s.match(/^\s*([\w.]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map(m => [m[1], m[2]]));
const play404 = h => { if (h.durum === 404) return {}; throw h; };

/** İki mağazadaki en büyük build numarasının bir fazlası. */
export async function sonrakiBuild(b, { oyun, proje, surum }) {
  const sayac = join(VERI, 'build.json'), yerel = okuVarsa(sayac, {}), n = [Number(proje.build) || 0, yerel[oyun.id] ?? 0], kimlik = oyun.kimlikIos ?? oyun.kimlik;
  const u = (await b.hepsi(`v1/apps?filter[bundleId]=${encodeURIComponent(kimlik)}&limit=200`)).find(x => x.attributes.bundleId === kimlik);
  if (u) {
    n.push(...(await b.al(`v1/builds?filter[app]=${u.id}&sort=-uploadedDate&limit=50`)).data.map(x => Number(x.attributes.version)).filter(Number.isInteger));
    const yayinda = (await b.hepsi(`v1/apps/${u.id}/appStoreVersions?filter[platform]=IOS&limit=50`)).filter(s => ['READY_FOR_DISTRIBUTION', 'REPLACED_WITH_NEW_VERSION'].includes(surumDurumu(s))).map(s => s.attributes.versionString).sort(surumKiyas).at(-1);
    if (yayinda && surumKiyas(surum, yayinda) <= 0) throw new Error(`Sürüm ${surum}, App Store'da yayında olan ${yayinda} sürümünden büyük değil. Sürüm numarasını yükselt.`);
  }
  try {
    for (const k of ['production', 'beta', 'alpha', 'internal']) for (const y of (await b.play('GET', `${oyun.kimlik}/tracks/${k}/releases`).catch(play404)).releases ?? []) n.push(...(y.activeArtifacts ?? []).map(a => Number(a.versionCode) || 0));
  } catch (h) {
    // Google sürüm listesini kısa sürede az kez okutuyor; sınır dolunca aynı bilgi kaydedilmeyen bir taslaktan okunur.
    if (h.durum !== 429 && !/quota/i.test(h.message)) throw h;
    b.de('Google sürüm listesi sınırı doldu, numaralar başka yoldan okunuyor');
    const t = await b.taslak(oyun.kimlik, e => b.play('GET', `${e}/tracks`)).catch(play404);
    for (const k of t?.tracks ?? []) for (const y of k.releases ?? []) n.push(...(y.versionCodes ?? []).map(Number));
  }
  const build = Math.max(...n) + 1; yaz(sayac, { ...yerel, [oyun.id]: build }); return build;
}

const enYeni = (klasor, desen) => existsSync(klasor) ? readdirSync(klasor).filter(f => desen.test(f)).map(f => join(klasor, f)).sort((a, z) => statSync(z).mtimeMs - statSync(a).mtimeMs)[0] : null;

// Hata veren build kilit dosyasını geride bırakır; gerçekten açık mı diye çalışan süreçlere bakılır. Bakılamazsa açık sayılır.
const unityAcik = (kok, calistir) => calistir('ps', ['-axww', '-o', 'command='], { sessiz: true, sinir: 20000 }).then(c => c.split('\n').some(l => /\/MacOS\/Unity\s/.test(l) && l.toLowerCase().includes(kok.toLowerCase())), () => true);
/** Gradle asıl nedeni yüzlerce satırın arasına yazar; varsa yalnızca o söylenir. */
const gradleNedeni = l => { const i = l.findIndex(x => /What went wrong/.test(x)); if (i < 0) return null; const s = l.slice(i + 1), j = s.findIndex(x => /^\* Try/.test(x.trim())); return s.slice(0, j < 0 ? 12 : Math.min(j, 12)).map(x => x.trim()).filter(Boolean).join('\n'); };

async function unityBuild({ oyun, hedef, surum, build, cikti, yazdir, calistir }) {
  const kok = ev(oyun.klasor), ayar = okuVarsa(paketYolu(oyun, 'build.json'), {}).unity ?? {}, on = ayar.onEk ?? 'YAYIN_';
  if (existsSync(join(kok, 'Temp', 'UnityLockfile')) && await unityAcik(kok, calistir)) throw new Error('Unity bu projeyle açık görünüyor. Unity’yi kapatıp yeniden dene.');
  const unitySurumu = readFileSync(join(kok, 'ProjectSettings/ProjectVersion.txt'), 'utf8').match(/m_EditorVersion: (\S+)/)[1], unity = `/Applications/Unity/Hub/Editor/${unitySurumu}/Unity.app/Contents/MacOS/Unity`;
  if (!existsSync(unity)) throw new Error(`Unity ${unitySurumu} kurulu değil. Unity Hub’dan bu sürümü kur.`);
  const betik = join(kok, 'Assets/Editor/YayinPaneli.cs');
  // Aracın önceki adıyla eklenmiş betik kalırsa menüde iki kopya görünür; yalnızca aracın kendi yazdığı dosya kaldırılır.
  const editor = join(kok, 'Assets/Editor'), ESKI = /^\/\/ [\w-]+ aracının komut satırından çağırdığı build adımları/;
  if (existsSync(editor)) for (const f of readdirSync(editor).filter(x => /\.cs$/.test(x) && x !== 'YayinPaneli.cs')) if (ESKI.test(readFileSync(join(editor, f), 'utf8'))) { rmSync(join(editor, f)); rmSync(join(editor, f + '.meta'), { force: true }); yazdir(`Eski build betiği kaldırıldı: Assets/Editor/${f}`); }
  if (!ayar[hedef] && (!existsSync(betik) || (/yayin-paneli aracının/.test(readFileSync(betik, 'utf8')) && readFileSync(betik, 'utf8') !== readFileSync(join(KOK, 'sablonlar', 'YayinPaneli.cs'), 'utf8')))) { yaz(betik, readFileSync(join(KOK, 'sablonlar', 'YayinPaneli.cs'))); yazdir('Build betiği projeye eklendi: Assets/Editor/YayinPaneli.cs'); }
  const ortam = { [on + 'VERSION']: surum, [on + 'BUILD']: String(build), [on + 'OUT']: cikti };
  if (hedef === 'android') {
    const yol = anahtarDosyasi(oyun); if (!existsSync(yol)) throw new Error(`Android imza bilgisi yok: ${yol}. Önce "Servisleri kur" işini çalıştır ya da dosyanın yerini panelde göster.`);
    const o = ozellikDosyasi(yol); Object.assign(ortam, { [on + 'KEYSTORE']: ev(o.storeFile), [on + 'KEYSTORE_PASS']: o.storePassword, [on + 'KEY_ALIAS']: o.keyAlias, [on + 'KEY_PASS']: o.keyPassword });
  }
  mkdirSync(join(cikti, '..'), { recursive: true });
  yazdir(`Unity ${unitySurumu} derliyor; oyuna göre 10-30 dakika sürebilir.`);
  const satirlar = [];
  try { await calistir(unity, ['-batchmode', '-quit', '-projectPath', kok, '-buildTarget', hedef === 'android' ? 'Android' : 'iOS', '-executeMethod', ayar[hedef] ?? `YayinPaneli.${hedef === 'android' ? 'Android' : 'Ios'}`, '-logFile', '-'], { yer: kok, ortam, yazdir: m => { satirlar.push(m); yazdir(m); } }); }
  catch (h) { const n = gradleNedeni(satirlar); throw n ? new Error(`Android derlemesi olmadı:\n${n}`) : h; }
  return ayar[hedef + 'Cikti'] ? join(kok, ayar[hedef + 'Cikti']) : cikti;
}

async function sembolGonder({ oyun, klasor, yazdir, calistir }) {
  const zip = enYeni(klasor, /symbols.*\.zip$/i), g = join(ev(oyun.klasor), 'Assets/google-services.json'), app = existsSync(g) && JSON.parse(readFileSync(g, 'utf8')).client?.find(c => c.client_info?.android_client_info?.package_name === oyun.kimlik)?.client_info?.mobilesdk_app_id;
  if (!zip || !app) return yazdir('Crashlytics sembol dosyası bulunamadı, bu adım atlandı.');
  try { await calistir('firebase', ['crashlytics:symbols:upload', '--app=' + app, zip], { sessiz: true, sinir: 1200000 }); yazdir('Crashlytics sembolleri yüklendi.'); } catch { yazdir('UYARI: Crashlytics sembolleri yüklenemedi; build etkilenmedi.'); }
}

const kimlikKoy = (b, oyun, p) => { const s = secimVar(oyun) && secimOku(oyun), adm = okuVarsa(paketYolu(oyun, 'admob.json'), {})[p] ?? {}, yok = s && s.ozellikler.reklam ? s.reklamBirimleri.filter(x => !adm[x.id]).map(x => x.ad) : []; if (yok.length) b.sana(`Bu pakette şu reklamların gerçek kimliği yok: ${yok.join(', ')}. Oyuncu test reklamı görür; kimlikleri girip paketi yeniden al.`, null, 'admob-uygulama'); const d = kimlikleriYaz(oyun); if (d.length) b.de(`Servis kimlikleri oyuna yerleştirildi: ${d.join(', ')}`); };
export async function androidBuild(b, { oyun, surum, gonder, calistir = komut }) {
  kimlikKoy(b, oyun, 'android');
  const yazdir = m => b.de(m), proje = tara(oyun.klasor), kok = ev(oyun.klasor); surum ||= proje.surum;
  const build = await sonrakiBuild(b, { oyun, proje, surum }); b.de(`${oyun.ad} ${surum} (${build}) Android`);
  let aab;
  if (proje.motor === 'unity') { aab = await unityBuild({ oyun, hedef: 'android', surum, build, cikti: join(kok, 'Builds/yayin/android', oyun.id + '.aab'), yazdir, calistir }); await sembolGonder({ oyun, klasor: join(aab, '..'), yazdir, calistir }); }
  else {
    if (!existsSync(join(kok, 'android/key.properties'))) throw new Error('android/key.properties yok. Flutter imzayı oradan okur; dosyayı koyup android/app/build.gradle içinde kullanıldığından emin ol.');
    await calistir('flutter', ['build', 'appbundle', '--release', '--build-name', surum, '--build-number', String(build)], { yer: kok, yazdir }); aab = join(kok, 'build/app/outputs/bundle/release/app-release.aab');
  }
  if (!existsSync(aab)) throw new Error(`Build bitti ama dosya bulunamadı: ${aab}`);
  // Dün kalmış bir dosya yeni build sanılmasın.
  if (Date.now() - statSync(aab).mtimeMs > 6 * 36e5) throw new Error(`${aab} eski; bu build yeni dosya üretmemiş.`);
  await paketeBak(b, { oyun, dosya: aab, platform: 'android' }); b.de(`Hazır: ${aab}`); const yuklendi = gonder ? await playTest(b, { oyun, aab, surum }) ?? false : undefined; return { surum, build, dosya: aab, yuklendi };
}

/** Yüklenen sürümün durumunu döner: completed ya da draft. Uygulama yoksa boş döner. */
async function playTest(b, { oyun, aab, surum }) {
  const iz = () => yapildiYaz(oyun.id, 'aab-yuklendi', true, String(Math.round(statSync(aab).mtimeMs)));
  b.de('Google Play dahili teste yükleniyor'); const dene = durum => b.taslak(oyun.kimlik, async e => {
    const y = await b.playDosya(`${e}/bundles`, aab, 'application/octet-stream', `${surum} dahili teste yüklenecek`);
    await b.play('PUT', `${e}/tracks/internal`, { track: 'internal', releases: [{ name: `${surum} (${y.versionCode})`, versionCodes: [String(y.versionCode)], status: durum }] }); return y.versionCode; });
  try { b.de(`Dahili testte: sürüm kodu ${await dene('completed')}`); iz(); return 'completed'; }
  catch (h) {
    if (h.durum === 404) return b.sana(`Google Play bu uygulamayı araca göstermiyor. Play Console’da uygulama yoksa önce aç; varsa bu dosyayı bir kez Dahili test'e elle yükle: ${aab}`, 'https://play.google.com/console', 'play-ilk-yukleme'), null;
    // Mağaza sayfası bitmemiş yeni uygulama yalnızca taslak kabul eder.
    if (!/draft/i.test(h.message)) throw h; await dene('draft'); iz(); b.sana('Dahili test sürümü taslak olarak yüklendi; Play Console’da bir kez yayınlanması gerekiyor.', 'https://play.google.com/console', 'play-ic-yayin'); return 'draft';
  }
}

/** Xcode'un App Store Connect'e girebilmesi için gereken ayarlar. Belgeler klasöründeki anahtarı açamadığı için iş bitince silinen bir kopya kullanılır. */
async function appleGirisiyle(is) {
  const a = appleKimlik(), kopya = join(homedir(), '.appstoreconnect/private_keys', `AuthKey_${a.kimlik}.p8`), yeni = !existsSync(kopya), gecici = mkdtempSync(join(tmpdir(), 'yayin-ios-'));
  if (yeni) { mkdirSync(join(kopya, '..'), { recursive: true, mode: 0o700 }); copyFileSync(a.yol, kopya); chmodSync(kopya, 0o600); }
  const temizle = () => { if (yeni) rmSync(kopya, { force: true }); rmSync(gecici, { recursive: true, force: true }); }; process.once('exit', temizle);
  try { return await is(['-allowProvisioningUpdates', '-authenticationKeyIssuerID', a.issuer, '-authenticationKeyID', a.kimlik, '-authenticationKeyPath', kopya], gecici); }
  finally { temizle(); process.off('exit', temizle); }
}
const arsivIci = arsiv => { const uyg = join(arsiv, 'Products/Applications'), app = join(uyg, readdirSync(uyg).find(f => f.endsWith('.app'))), eklenti = join(app, 'PlugIns'); return { app, paketler: [app, ...(existsSync(eklenti) ? readdirSync(eklenti).filter(f => f.endsWith('.appex')).map(f => join(eklenti, f)) : [])] }; };
const plistDeger = calistir => (p, k) => calistir('/usr/libexec/PlistBuddy', ['-c', 'Print :' + k, join(p, 'Info.plist')], { sessiz: true }).then(x => x.trim());

/** Seçilen özelliklerin iPhone paketinde istediği izinler. Eksikse özellik çalışmaz ve Apple gönderimi kabul etmez. */
const gerekenYetki = oyun => { const oz = okuVarsa(paketYolu(oyun, 'oyun.json'), {}).ozellikler ?? {}; return [oz.siralama && ['com.apple.developer.game-center', 'Game Center'], oz.push && ['aps-environment', 'bildirim'], oz.girisApple && ['com.apple.developer.applesignin', 'Apple ile giriş']].filter(Boolean); };
/** Unity her seferinde Xcode projesini baştan üretir; oyunun kodu Game Center iznini eklemediyse arşivden önce burada eklenir. */
function yetkiTamamla(b, { oyun, xcode, sema }) {
  const pbx = join(xcode, `${sema}.xcodeproj/project.pbxproj`); if (!existsSync(pbx) || !gerekenYetki(oyun).some(([k]) => /game-center/.test(k))) return;
  for (const y of new Set([...readFileSync(pbx, 'utf8').matchAll(/CODE_SIGN_ENTITLEMENTS = "?([^";\n]+)"?;/g)].map(m => join(xcode, m[1])))) {
    if (!existsSync(y)) continue; const s = readFileSync(y, 'utf8').replace(/<dict\s*\/>/, '<dict>\n</dict>'); if (s.includes('com.apple.developer.game-center')) continue;
    yaz(y, s.replace(/<\/dict>\s*<\/plist>\s*$/, '\t<key>com.apple.developer.game-center</key>\n\t<true/>\n</dict>\n</plist>\n')); b.de('Game Center izni iPhone paketine eklendi');
  }
}
/** Yüklemeden önce paketin gerçek imzasına bakar. */
async function yetkiDenetle({ oyun, app, calistir }) {
  const gerek = gerekenYetki(oyun); if (!gerek.length) return; const c = String(await calistir('codesign', ['-d', '--entitlements', '-', '--xml', app], { sessiz: true, sinir: 60000 }).catch(() => '') ?? ''); if (!c.includes('<dict')) return;
  const v = plistOku(c) ?? {}, eksik = gerek.filter(([k]) => !v[k]); if (eksik.length) throw new Error(`iPhone paketinin imzasında ${eksik.map(x => x[1]).join(', ')} izni yok (${eksik.map(x => x[0]).join(', ')}). Paket yüklenmedi; oyunun Xcode projesine bu izin eklenmeli.`);
}

export async function iosBuild(b, { oyun, surum, gonder, calistir = komut }) {
  kimlikKoy(b, oyun, 'ios');
  const yazdir = m => b.de(m), proje = tara(oyun.klasor), kok = ev(oyun.klasor); surum ||= proje.surum;
  const build = await sonrakiBuild(b, { oyun, proje, surum }); b.de(`${oyun.ad} ${surum} (${build}) iOS`);
  let xcode, sema;
  if (proje.motor === 'unity') { xcode = await unityBuild({ oyun, hedef: 'ios', surum, build, cikti: join(kok, 'Builds/yayin/ios'), yazdir, calistir }); sema = 'Unity-iPhone'; yetkiTamamla(b, { oyun, xcode, sema }); }
  else { await calistir('flutter', ['build', 'ios', '--release', '--config-only', '--no-codesign', '--build-name', surum, '--build-number', String(build)], { yer: kok, yazdir }); if (existsSync(join(kok, 'ios/Podfile'))) await calistir('pod', ['install'], { yer: join(kok, 'ios'), yazdir }); xcode = join(kok, 'ios'); sema = 'Runner'; }
  const alan = join(xcode, sema + '.xcworkspace'), hangi = existsSync(alan) ? ['-workspace', alan] : ['-project', join(xcode, sema + '.xcodeproj')];
  const arsiv = join(VERI, 'arsiv', `${oyun.id}-${build}.xcarchive`); mkdirSync(join(arsiv, '..'), { recursive: true });
  // Ayrı derleme klasörü: aynı proje Xcode'da açıksa iki taraf paketleri aynı anda indirip birbirini bozuyor.
  b.de('Xcode arşivliyor'); await appleGirisiyle(giris => calistir('xcodebuild', [...hangi, '-scheme', sema, '-configuration', 'Release', '-destination', 'generic/platform=iOS', '-archivePath', arsiv, '-derivedDataPath', join(VERI, 'xcode', oyun.id), ...giris, 'archive'], { yer: kok, yazdir: m => { if (/error:|warning: .*(sign|provision)|ARCHIVE/i.test(m)) yazdir(m); } }));
  const oku = plistDeger(calistir), { app } = arsivIci(arsiv);
  const yazan = [await oku(app, 'CFBundleShortVersionString'), await oku(app, 'CFBundleVersion')]; if (yazan[0] !== surum || yazan[1] !== String(build)) throw new Error(`Arşivin içindeki sürüm ${yazan.join(' (')}), beklenen ${surum} (${build}). Info.plist sürümü sabit yazılmış olabilir.`);
  await yetkiDenetle({ oyun, app, calistir }); await paketeBak(b, { oyun, dosya: app, platform: 'ios', plist: k => oku(app, k) });
  await gizlilikCikar(oyun, { arsiv, build, calistir }).then(g => g && b.de(`App Store gizlilik cevapları oyunun içinden çıkarıldı: ${g.turler.length} veri türü`), h => b.de('Gizlilik cevapları çıkarılamadı: ' + h.message));
  if (!gonder) { b.de(`Hazır: ${arsiv}`); return { surum, build, dosya: arsiv }; }
  await arsivGonder(b, { oyun, arsiv, surum, build, calistir }); return { surum, build };
}
async function arsivGonder(b, { oyun, arsiv, surum, build, calistir }) {
  const oku = plistDeger(calistir), { app, paketler } = arsivIci(arsiv), profiller = {}; await yetkiDenetle({ oyun, app, calistir }); for (const p of paketler) { const k = await oku(p, 'CFBundleIdentifier'); profiller[k] = await appleProfil(b, k, basename(p).replace(/\.\w+$/, '')); }
  const takim = await oku(arsiv, 'ApplicationProperties:Team'), kac = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  b.de('App Store Connect’e yükleniyor');
  await appleGirisiyle(async (giris, gecici) => {
    const plist = join(gecici, 'cikis.plist');
    yaz(plist, `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>method</key><string>app-store-connect</string><key>destination</key><string>upload</string><key>teamID</key><string>${kac(takim)}</string><key>signingStyle</key><string>manual</string><key>signingCertificate</key><string>Apple Distribution</string><key>manageAppVersionAndBuildNumber</key><false/><key>uploadSymbols</key><true/><key>provisioningProfiles</key><dict>${Object.entries(profiller).map(([k, p]) => `<key>${kac(k)}</key><string>${kac(p)}</string>`).join('')}</dict></dict></plist>\n`);
    await calistir('xcodebuild', ['-exportArchive', '-archivePath', arsiv, '-exportOptionsPlist', plist, '-exportPath', join(gecici, 'cikis'), ...giris], { yer: ev(oyun.klasor), yazdir: m => { if (/error|upload|succeeded/i.test(m)) b.de(m); } });
  });
  await appleIslendi(b, { oyun, surum, build });
}
/** Alınmış ama yüklenmemiş son iPhone arşivi. Yeniden derlemeden yüklenebilir. */
export function sonArsiv(oyun) { const k = join(VERI, 'arsiv'); if (!existsSync(k)) return null; const n = readdirSync(k).map(f => f.startsWith(oyun.id + '-') && f.match(/-(\d+)\.xcarchive$/)?.[1]).filter(Boolean).map(Number); return n.length ? { build: Math.max(...n), yol: join(k, `${oyun.id}-${Math.max(...n)}.xcarchive`) } : null; }
export async function iosYukle(b, { oyun, calistir = komut }) {
  const a = sonArsiv(oyun); if (!a) throw new Error('Yüklenecek iPhone paketi yok. Önce iPhone build’i al.'); const surum = await plistDeger(calistir)(arsivIci(a.yol).app, 'CFBundleShortVersionString');
  b.de(`${oyun.ad} ${surum} (${a.build}) yeniden derlenmeden yükleniyor`); await arsivGonder(b, { oyun, arsiv: a.yol, surum, build: a.build, calistir }); return { surum, build: a.build };
}
/** Alınmış son Android paketini yeniden derlemeden dahili teste yükler. */
export async function androidYukle(b, { oyun }) {
  const aab = sonAab(oyun); if (!aab) throw new Error('Yüklenecek Android paketi yok. Önce Android paketini al.'); const surum = tara(oyun.klasor).surum;
  b.de(`${oyun.ad} ${surum} yeniden derlenmeden yükleniyor`); await paketeBak(b, { oyun, dosya: aab, platform: 'android' }); return { surum, dosya: aab, yuklendi: await playTest(b, { oyun, aab, surum }) ?? false };
}
/** Son alınan Android paketi. */
export const sonAab = oyun => { const kok = ev(oyun.klasor), ayar = okuVarsa(paketYolu(oyun, 'build.json'), {}).unity ?? {}; return [ayar.androidCikti && join(kok, ayar.androidCikti), join(kok, 'Builds/yayin/android', oyun.id + '.aab'), join(kok, 'build/app/outputs/bundle/release/app-release.aab')].filter(y => y && existsSync(y)).sort((a, z) => statSync(z).mtimeMs - statSync(a).mtimeMs)[0] ?? null; };

/** Apple yüklenen build'i 5-30 dakikada işler. */
async function appleIslendi(b, { oyun, surum, build }) {
  b.de('Apple build’i işliyor, 5-30 dakika sürebilir'); const kimlik = oyun.kimlikIos ?? oyun.kimlik, u = (await b.hepsi(`v1/apps?filter[bundleId]=${encodeURIComponent(kimlik)}&limit=200`)).find(x => x.attributes.bundleId === kimlik);
  for (let i = 0; i < 90; i++) {
    const s = (await b.al(`v1/builds?filter[app]=${u.id}&filter[version]=${build}&filter[preReleaseVersion.version]=${surum}&limit=1`)).data[0]?.attributes.processingState;
    if (s === 'VALID') return b.de('TestFlight’ta hazır'); if (s === 'FAILED' || s === 'INVALID') throw new Error('Apple build’i kabul etmedi. Nedenini Apple e-postayla yazar.');
    await bekle(b.ara * 7);
  }
  b.sana('Apple build’i hâlâ işliyor. Birazdan "Mağaza durumunu oku" ile kontrol et.');
}
