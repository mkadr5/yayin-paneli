// Google Cloud tarafı: imza parmak izleri (Android OAuth istemcileri bunlarla açılır; Firebase kendisi açmıyor), gereken servisler ve
// Play Console hesabının projeye erişimi. Bir de Google'ın imzaladığı APK'yı indirip telefona kurar.
import { closeSync, existsSync, fstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { VERI, ayarlar, ev, okuVarsa, paketYolu, yaz } from './ortak.mjs';
import { yapildiYaz } from './yapildi.mjs';
import { komut } from './komut.mjs';
import { motor } from './proje.mjs';
import { anahtarDosyasi, firebaseProjeleri } from './servisler.mjs';

export const googleDosyasi = oyun => { const kok = ev(oyun.klasor); return join(kok, motor(kok) === 'unity' ? 'Assets/google-services.json' : 'android/app/google-services.json'); };
/** Firebase dosyasından Cloud projesi: kimlik, numara, Android uygulaması ve içindeki OAuth istemcileri. */
export function projeBilgisi(oyun) {
  if (!oyun.klasor) return null; let y; try { y = googleDosyasi(oyun); } catch { return null; } if (!existsSync(y)) return null;
  const g = JSON.parse(readFileSync(y, 'utf8')), c = (g.client ?? []).find(x => x.client_info?.android_client_info?.package_name === oyun.kimlik);
  const o = c?.oauth_client ?? [];
  return { proje: g.project_info?.project_id, numara: g.project_info?.project_number, uygulama: c?.client_info?.mobilesdk_app_id ?? null, parmakIzleri: o.filter(x => x.client_type === 1).map(x => x.android_info?.certificate_hash?.toLowerCase()).filter(Boolean), webIstemci: o.find(x => x.client_type === 3)?.client_id ?? null };
}
const ikiNokta = h => h.toUpperCase().match(/../g).join(':');
const satirlar = yol => Object.fromEntries(readFileSync(yol, 'utf8').split(/\r?\n/).map(s => s.match(/^\s*([\w.]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map(m => [m[1], m[2]]));

/** Yükleme anahtarının SHA-1'i; parola komut satırına yazılmaz. */
export async function yuklemeParmakIzi(oyun, calistir = komut) {
  const y = anahtarDosyasi(oyun); if (!existsSync(y)) return null; const o = satirlar(y); if (!o.storeFile) return null;
  const cikti = await calistir('keytool', ['-list', '-v', '-keystore', ev(o.storeFile), '-alias', o.keyAlias, '-storepass:env', 'DEPO_PAROLA'], { sessiz: true, sinir: 60000, ortam: { DEPO_PAROLA: o.storePassword, LC_ALL: 'C' } });
  return cikti.match(/SHA1:\s*([0-9A-F:]{59})/i)?.[1].replace(/:/g, '').toLowerCase() ?? null;
}

/** APK'nın imza bloğundaki sertifikanın SHA-1'i (APK Signature Scheme v2/v3). Dosyanın tamamı belleğe alınmaz. */
export function apkParmakIzi(yol) {
  const f = openSync(yol, 'r');
  try {
    const boy = fstatSync(f).size, oku = (yer, n) => { const b = Buffer.alloc(n); readSync(f, b, 0, n, yer); return b; };
    const son = oku(Math.max(0, boy - 66000), Math.min(boy, 66000)), i = son.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])); if (i < 0) return null;
    const cd = son.readUInt32LE(i + 16), alt = oku(cd - 24, 24); if (alt.toString('latin1', 8) !== 'APK Sig Block 42') return null;
    const n = Number(alt.readBigUInt64LE(0)), blok = oku(cd - n, n - 24); let v3 = null, v2 = null;
    for (let y = 0; y < blok.length;) { const u = Number(blok.readBigUInt64LE(y)), id = blok.readUInt32LE(y + 8), d = blok.subarray(y + 12, y + 8 + u); if (id === 0xf05368c0) v3 = d; if (id === 0x7109871a) v2 = d; y += 8 + u; }
    const b = v3 ?? v2; if (!b) return null;
    const parca = (x, y = 0) => x.subarray(y + 4, y + 4 + x.readUInt32LE(y)), imzalar = parca(b), imza = parca(imzalar), veri = parca(imza), ozet = 4 + veri.readUInt32LE(0), sertifika = parca(parca(veri, ozet));
    return createHash('sha1').update(sertifika).digest('hex');
  } finally { closeSync(f); }
}

/** Google Play'in imzaladığı evrensel APK'yı indirir. Yüklenmiş sürüm yoksa null döner. */
export async function apkIndir(b, oyun, build) {
  if (!build) { const l = (await b.play('GET', `${oyun.kimlik}/tracks/internal/releases`).catch(h => { if (h.durum === 404) return {}; throw h; })).releases ?? []; build = Math.max(0, ...l.flatMap(r => (r.activeArtifacts ?? []).map(a => Number(a.versionCode) || 0))); }
  if (!build) return null;
  const yol = join(VERI, 'apk', `${oyun.id}-${build}.apk`); if (existsSync(yol)) return { yol, build };
  const l = (await b.play('GET', `${oyun.kimlik}/generatedApks/${build}`).catch(h => { if (h.durum === 404) return {}; throw h; })).generatedApks ?? [], id = l.map(x => x.generatedUniversalApk?.downloadId).find(Boolean); if (!id) return null;
  b.de(`Google’ın imzaladığı APK indiriliyor (${build})`); await b.playIndir(`${oyun.kimlik}/generatedApks/${build}/downloads/${encodeURIComponent(id)}:download?alt=media`, yol); return { yol, build };
}

const IZLER = join(VERI, 'imza-izleri.json');
/** Parmak izi gizli değildir; Google Cloud'da Android istemcisi açarken kopyalanır. */
const izYaz = (kimlik, iz) => { const v = okuVarsa(IZLER, {}), yeni = { ...v[kimlik], ...Object.fromEntries(Object.entries(iz).filter(([, x]) => x)) }; if (JSON.stringify(yeni) !== JSON.stringify(v[kimlik] ?? {})) yaz(IZLER, { ...v, [kimlik]: yeni }); };
export const imzaIzleri = kimlik => { const v = { play: okuVarsa(join(VERI, 'play-imza.json'), {})[kimlik], ...okuVarsa(IZLER, {})[kimlik] }; return [['yükleme', v.yukleme], ['Google Play', v.play]].filter(x => /^[0-9a-f]{40}$/.test(x[1] ?? '')).map(([ad, x]) => ({ ad, sha1: ikiNokta(x) })); };

const FB = 'https://firebase.googleapis.com/v1beta1/';
/** Firebase projesinde Google Analytics açık mı? Değilse sahibinin öteki oyunlarının Analytics hesabında açar. */
export async function analitikAc(b, { oyun, proje, calistir = komut }) {
  const soz = 'Firebase: Google Analytics açılacak', elle = n => { b.sana(`Firebase’de Google Analytics’i araç açamadı (${n}). Kılavuz bir dakikada yaptırıyor.`, null, 'firebase-analytics'); };
  if (!proje) return b.planla(soz);
  const bilet = (await calistir('gcloud', ['auth', 'print-access-token', '--quiet'], { sessiz: true, sinir: 60000 })).trim().split(/\s+/).at(-1);
  const istek = async (yol, govde) => { const c = await b.getir(FB + yol, { method: govde ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + bilet, 'x-goog-user-project': proje, ...(govde ? { 'Content-Type': 'application/json' } : {}) }, ...(govde ? { body: JSON.stringify(govde) } : {}), signal: AbortSignal.timeout(60000) }), v = await c.json().catch(() => ({})); if (!c.ok) throw Object.assign(new Error(v.error?.message ?? `HTTP ${c.status}`), { durum: c.status }); return v; };
  const bak = p => istek(`projects/${p}/analyticsDetails`).then(x => x.analyticsProperty ?? null, h => { if (h.durum === 404) return null; throw h; });
  try {
    if (await bak(proje)) { yapildiYaz(oyun.id, 'firebase-analytics', true, 'Açık; araç doğruladı'); return; }
    let hesap = null; for (const p of firebaseProjeleri().filter(x => x.id !== proje).slice(0, 25)) { hesap = (await bak(p.id).catch(() => null))?.analyticsAccountId ?? null; if (hesap) break; }
    if (!hesap) return elle('hiçbir projende Analytics hesabı bulunamadı');
    b.planla(soz); if (b.kuru) return; b.de(soz);
    let is = await istek(`projects/${proje}:addGoogleAnalytics`, { analyticsAccountId: hesap });
    for (let i = 0; i < 40 && !is.done; i++) { await new Promise(t => setTimeout(t, b.ara)); is = await istek(is.name); }
    if (is.error) throw new Error(is.error.message); yapildiYaz(oyun.id, 'firebase-analytics', true, 'Araç açtı'); b.de('Google Analytics açıldı');
  } catch (h) { elle(h.message.split('\n')[0].slice(0, 160)); }
}

const SERVIS = [['siralama', 'games.googleapis.com', 'Play Games'], ['siralama', 'gamesconfiguration.googleapis.com', 'Play Games ayarları'], ['hesap', 'identitytoolkit.googleapis.com', 'Oyuncu girişi'], ['bulutKayit', 'firestore.googleapis.com', 'Bulut kaydı']];
export async function bulutKur(b, { oyun, bilgi, calistir = komut }) {
  const oz = bilgi.ozellikler ?? {}, gerek = oz.siralama || oz.girisGoogle || oz.hesap || oz.bulutKayit; if (!gerek && !oz.analiz) return;
  const p = projeBilgisi({ ...oyun, kimlik: bilgi.kimlik }), json = m => { try { return JSON.parse(m.slice(m.indexOf('{'))); } catch { return {}; } };
  const android = bilgi.platform?.android !== false && (oz.siralama || oz.girisGoogle), h = ayarlar().hesaplar ?? {}, eposta = h.play, yetki = oz.siralama && eposta && h.firebase && eposta !== h.firebase;
  const SOZ = { yukleme: 'Google Cloud’a yükleme imzanın parmak izi eklenecek', play: 'Google Cloud’a Google Play imzasının parmak izi eklenecek', servis: a => `Google Cloud: ${a} servisi açılacak`, yetki: `Google Cloud: ${eposta} hesabına bu projede düzenleme yetkisi verilecek` };
  let gcloud = true; try { await calistir('gcloud', ['--version'], { sessiz: true, sinir: 30000 }); } catch { gcloud = false; }
  if (!p?.proje) { if (b.kuru) { if (android) b.planla(SOZ.yukleme); if (gcloud) { for (const [k, , adi] of SERVIS) if (oz[k]) b.planla(SOZ.servis(adi)); if (yetki) b.planla(SOZ.yetki); if (oz.analiz) await analitikAc(b, { oyun, proje: null }); } return; } return b.sana('Google Cloud ayarları için önce Firebase projesi gerekiyor. “Servisleri kur” bitince yeniden çalıştır.'); }
  // Proje numarası Play Games'in istediği kimliktir; elle yazdırmaya gerek yok.
  const sy = paketYolu(oyun, 'oyun-servisleri.json'), serv = okuVarsa(sy); if (serv && !String(serv.playProje ?? '').trim() && p.numara && !b.kuru) yaz(sy, { ...serv, playProje: String(p.numara) });
  if (gcloud && oz.analiz) await analitikAc(b, { oyun, proje: p.proje, calistir });
  if (!gerek) return;
  if (android && p.uygulama) {
    const fire = async (...a) => json(await calistir('firebase', [...a, '--project', p.proje, '--json'], { sessiz: true, sinir: 180000, yer: VERI })); mkdirSync(VERI, { recursive: true });
    const var_ = new Set(((await fire('apps:android:sha:list', p.uygulama)).result ?? []).map(x => String(x.shaHash ?? '').toLowerCase())); let eklendi = false;
    const ekle = async (sha, ad, soz) => { b.planla(soz); if (b.kuru || !sha) return; await fire('apps:android:sha:create', p.uygulama, sha); var_.add(sha); eklendi = true; b.de(`${ad}: ${ikiNokta(sha)}`); };
    const yukleme = await yuklemeParmakIzi(oyun, calistir); if (!yukleme && b.kuru) b.planla(SOZ.yukleme); if (yukleme && !var_.has(yukleme)) await ekle(yukleme, 'Yükleme imzası', SOZ.yukleme);
    let play = okuVarsa(join(VERI, 'play-imza.json'), {})[oyun.kimlik] ?? null;
    if (!play && !b.kuru) { const a = await apkIndir(b, oyun).catch(h => { b.de('APK indirilemedi: ' + h.message); return null; }); play = a && apkParmakIzi(a.yol); if (play) yaz(join(VERI, 'play-imza.json'), { ...okuVarsa(join(VERI, 'play-imza.json'), {}), [oyun.kimlik]: play }); }
    izYaz(oyun.kimlik, { yukleme, play });
    // Google kendi imzasını ancak ilk paket yüklenince üretir; öncesinde planda da görünmez.
    const paketVar = okuVarsa(join(VERI, 'magaza.json'), {})[oyun.id]?.play?.kanallar?.length;
    if (play ? !var_.has(play) : paketVar) { await ekle(play, 'Google Play imzası', SOZ.play); if (!play && !b.kuru) b.sana('Google Play imzasının parmak izi, ilk Android sürümü dahili teste girince eklenecek. Sonra “Google Cloud” adımını yeniden çalıştır.'); }
    if (eklendi) { const y = googleDosyasi(oyun), c = (await fire('apps:sdkconfig', 'ANDROID', p.uygulama)).result?.fileContents; if (c) { yaz(y, c); b.de('google-services.json yenilendi'); } }
  }
  if (!gcloud) return b.sana('Google Cloud servislerini ve hesap yetkisini araç açamadı; bilgisayarda gcloud yok. Kılavuz iki tıkla yaptırıyor.', `https://console.cloud.google.com/apis/library?project=${p.proje}`, 'cloud-servis');
  const g = (...a) => calistir('gcloud', [...a, '--project', p.proje, '--quiet'], { sessiz: true, sinir: 180000 });
  let acik; try { acik = new Set((await g('services', 'list', '--enabled', '--format=value(config.name)')).split(/\s+/).filter(Boolean)); } catch (h) { return b.sana(`gcloud bu projeyi görmüyor. Terminal’de “gcloud auth login” ile Firebase hesabına gir. (${h.message.split('\n')[0]})`, null, 'cloud-servis'); }
  for (const [k, ad, adi] of SERVIS) if (oz[k] && !acik.has(ad)) { b.planla(SOZ.servis(adi)); if (!b.kuru) await g('services', 'enable', ad); }
  // Play Console başka hesaptaysa projeyi listede göremez; düzenleme yetkisi verilince görür.
  if (yetki) {
    const i = json(await g('projects', 'get-iam-policy', p.proje, '--format=json').catch(() => '{}')), varMi = (i.bindings ?? []).some(x => ['roles/owner', 'roles/editor'].includes(x.role) && x.members?.includes(`user:${eposta}`));
    if (!varMi) { b.planla(SOZ.yetki); if (!b.kuru) await calistir('gcloud', ['projects', 'add-iam-policy-binding', p.proje, `--member=user:${eposta}`, '--role=roles/editor', '--condition=None', '--quiet'], { sessiz: true, sinir: 180000 }); }
  }
}

const adbBul = () => { const h = '/Applications/Unity/Hub/Editor'; const u = existsSync(h) ? readdirSync(h).map(s => join(h, s, 'PlaybackEngines/AndroidPlayer/SDK/platform-tools/adb')).find(existsSync) : null; return u ?? [join(homedir(), 'Library/Android/sdk/platform-tools/adb')].find(existsSync) ?? 'adb'; };
/** APK'yı indirir; USB ile bağlı Android telefon varsa doğrudan kurar, yoksa dosyayı gösterir. */
export async function telefonaKur(b, { oyun, calistir = komut }) {
  const a = await apkIndir(b, oyun); if (!a) throw new Error('Dahili testte sürüm yok. Önce Android build al.');
  let telefon = []; try { telefon = (await calistir(adbBul(), ['devices'], { sessiz: true, sinir: 30000 })).split('\n').slice(1).filter(s => /\tdevice$/.test(s)); } catch { /* adb yoksa dosya gösterilir */ }
  if (telefon.length) { b.de('Telefona kuruluyor'); await calistir(adbBul(), ['install', '-r', a.yol], { yazdir: m => b.de(m), sinir: 600000 }); b.de('Kuruldu. Telefonda oyunu aç.'); return { kuruldu: true, ...a }; }
  if (process.platform === 'darwin') await calistir('open', ['-R', a.yol], { sessiz: true }).catch(() => {});
  b.sana('Bağlı telefon görülmedi. APK dosyası Finder’da açıldı; telefona gönderip aç, “bilinmeyen kaynak” sorarsa izin ver.'); return { kuruldu: false, ...a };
}
