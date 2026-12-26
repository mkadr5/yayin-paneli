// Ayarlar ekranı. Anahtarın kendisi hiçbir cevapta yer almaz; yalnızca yolu ve kullanılabilir olup olmadığı görünür.
import { execFile } from 'node:child_process';
import { createPrivateKey } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { VERI, ayarlar, ayarlariYaz, ev, kaydet, okuVarsa } from './ortak.mjs';
import { TANINAN, magazaDilleri } from './diller.mjs';
import { appleIssuer } from './magaza.mjs';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const denet = is => { try { return { tamam: true, not: is() }; } catch (h) { return { tamam: false, not: h.message }; } };
const oku = yol => {
  if (!yol?.trim()) throw new Error('Henüz seçilmedi');
  if (!existsSync(ev(yol))) throw new Error('Bu yolda dosya yok');
  try { return readFileSync(ev(yol), 'utf8'); } catch { throw new Error('Dosya okunamadı. macOS Terminal’e Belgeler izni istemiş olabilir.'); }
};
const appleDosyasi = yol => { const m = oku(yol); try { createPrivateKey(m); } catch { throw new Error('Bu geçerli bir .p8 anahtarı değil'); } return 'Dosya geçerli'; };
/** Bildirim anahtarı App Store Connect anahtarıyla aynı türden dosyadır; en sık karıştırılan budur. */
const apnsDosyasi = k => { const n = appleDosyasi(k.apnsAnahtar); if (k.appleAnahtarKimligi && k.apnsAnahtarKimligi === k.appleAnahtarKimligi || k.appleAnahtar && ev(k.apnsAnahtar) === ev(k.appleAnahtar)) throw new Error('Bu, App Store Connect anahtarın. Bildirim anahtarı ayrı bir dosyadır'); return n; };
const onHane = (x, yoksa) => { if (!/^[A-Z0-9]{10}$/.test(x ?? '')) throw new Error(yoksa); return 'Biçimi doğru'; };
export const appleTakim = () => ayarlar().anahtarlar?.apnsTakim || okuVarsa(join(VERI, 'apple-takim.json'))?.id || '';
const googleDosyasi = yol => { let v; try { v = JSON.parse(oku(yol)); } catch (h) { throw h instanceof SyntaxError ? new Error('Bu bir JSON dosyası değil') : h; } if (v.type !== 'service_account' || !v.client_email || !v.private_key) throw new Error('Bu bir servis hesabı dosyası değil'); return `Hesap: ${v.client_email}`; };

export function ayarDurumu() {
  const a = ayarlar(), k = a.anahtarlar ?? {};
  let issuer = ''; try { issuer = appleIssuer(k); } catch { /* aşağıda boş görünür */ }
  return { androidKlasor: a.androidAnahtarKlasoru ?? '~/Documents/Yayin', tacir: a.tacir ?? '', bildirim: a.bildirim !== false, yayinci: a.yayinci, eposta: a.eposta, site: a.site, magazaDilleri: magazaDilleri(a).join(', '), incelemeAd: a.inceleme?.ad ?? '', incelemeSoyad: a.inceleme?.soyad ?? '', incelemeTelefon: a.inceleme?.telefon ?? '', appleAnahtar: k.appleAnahtar ?? '', appleAnahtarKimligi: k.appleAnahtarKimligi ?? '', appleIssuer: issuer, googleServisHesabi: k.googleServisHesabi ?? '', apnsAnahtar: k.apnsAnahtar ?? '', apnsAnahtarKimligi: k.apnsAnahtarKimligi ?? '', apnsTakim: appleTakim(), hesapPlay: a.hesaplar?.play ?? '', hesapFirebase: a.hesaplar?.firebase ?? '', hesapAdmob: a.hesaplar?.admob ?? '', hesapGelistirici: a.hesaplar?.gelistirici?.id ?? '', playYeni: Boolean(a.hesaplar?.playYeni), logoYol: a.markaLogosu?.yol ?? '', logoRenk: a.markaLogosu?.renk ?? '',
    durum: { appleAnahtar: denet(() => appleDosyasi(k.appleAnahtar)), appleAnahtarKimligi: denet(() => { if (!/^[A-Z0-9]{10}$/.test(k.appleAnahtarKimligi ?? '')) throw new Error('10 karakter olmalı'); return 'Biçimi doğru'; }),
      appleIssuer: denet(() => { if (!UUID.test(issuer)) throw new Error('App Store Connect’teki Issuer ID’yi yaz'); return 'Biçimi doğru'; }), googleServisHesabi: denet(() => googleDosyasi(k.googleServisHesabi)),
      apnsAnahtar: denet(() => apnsDosyasi(k)), apnsAnahtarKimligi: denet(() => onHane(k.apnsAnahtarKimligi, '10 karakter olmalı')), apnsTakim: denet(() => onHane(appleTakim(), 'Apple Developer > Membership sayfasındaki 10 karakterli Team ID')) } };
}

export function ayarKaydet(g) {
  const a = structuredClone(ayarlar()), k = a.anahtarlar ??= {}, t = x => String(x ?? '').trim().replace(/^['"]|['"]$/g, '');
  if ('hesapPlay' in g) { const e = { play: t(g.hesapPlay), firebase: t(g.hesapFirebase), admob: t(g.hesapAdmob) }; for (const x of Object.values(e)) if (x && !/^\S+@\S+\.\S+$/.test(x)) throw new Error(`E-posta adresi hatalı: ${x}`); const gi = t(g.hesapGelistirici), eski = a.hesaplar?.gelistirici; if (gi && !/^\d{10,25}$/.test(gi)) throw new Error('Geliştirici hesabı kimliği yalnızca rakamdan oluşur.'); a.hesaplar = { ...e, playYeni: g.playYeni === true || g.playYeni === 'true', ...('hesapGelistirici' in g ? gi ? { gelistirici: { id: gi, ad: eski?.id === gi ? eski.ad : '' } } : {} : eski ? { gelistirici: eski } : {}) }; }
  if ('tacir' in g) { const x = t(g.tacir); if (x && !['evet', 'hayir'].includes(x)) throw new Error('Tacir durumu evet ya da hayır olmalı.'); if (x) a.tacir = x; else delete a.tacir; }
  if (t(g.androidKlasor)) a.androidAnahtarKlasoru = t(g.androidKlasor).replace(/\/+$/, '');
  if ('bildirim' in g) { if (g.bildirim === true || g.bildirim === 'true') delete a.bildirim; else a.bildirim = false; }
  if ('logoYol' in g) { const y = t(g.logoYol), r = t(g.logoRenk); if (y && !existsSync(ev(y))) throw new Error('Logo dosyası bulunamadı.'); if (r && !/^#[0-9a-f]{6}$/i.test(r)) throw new Error('Logo zemin rengi #112233 biçiminde olmalı.'); if (y) a.markaLogosu = { yol: y, ...(r ? { renk: r } : {}) }; else delete a.markaLogosu; }
  if ('appleAnahtar' in g) k.appleAnahtar = t(g.appleAnahtar); if ('googleServisHesabi' in g) k.googleServisHesabi = t(g.googleServisHesabi);
  // Apple dosyayı AuthKey_<kimlik>.p8 adıyla indirir; kimlik boşsa oradan alınır.
  if ('appleAnahtar' in g) k.appleAnahtarKimligi = t(g.appleAnahtarKimligi).toUpperCase() || basename(k.appleAnahtar ?? '').match(/^AuthKey_([A-Z0-9]{10})\.p8$/)?.[1] || '';
  if ('appleIssuer' in g) k.appleIssuer = t(g.appleIssuer);
  if ('apnsAnahtar' in g) { k.apnsAnahtar = t(g.apnsAnahtar); k.apnsAnahtarKimligi = t(g.apnsAnahtarKimligi).toUpperCase() || basename(k.apnsAnahtar).match(/^AuthKey_([A-Z0-9]{10})\.p8$/)?.[1] || ''; k.apnsTakim = t(g.apnsTakim).toUpperCase(); for (const x of ['apnsAnahtar', 'apnsAnahtarKimligi', 'apnsTakim']) if (!k[x]) delete k[x]; }
  for (const x of ['yayinci', 'eposta', 'site']) if (t(g[x])) a[x] = t(g[x]).replace(/\/+$/, '');
  if (t(g.magazaDilleri)) { const d = [...new Set(t(g.magazaDilleri).split(/[\s,;]+/).filter(Boolean))], tanimsiz = d.filter(x => !TANINAN.includes(x)); if (tanimsiz.length) throw new Error(`Dil kodu tanınmıyor: ${tanimsiz.join(', ')}. Olabilir: ${TANINAN.join(', ')}`); if (!d.includes('en')) throw new Error('Dillerin arasında en (İngilizce) olmalı.'); a.magazaDilleri = d; }
  if ('incelemeAd' in g) { a.inceleme = { ad: t(g.incelemeAd), soyad: t(g.incelemeSoyad), telefon: t(g.incelemeTelefon) }; if (a.inceleme.telefon && !/^\+\d[\d ]{7,}$/.test(a.inceleme.telefon)) throw new Error('Telefon ülke koduyla başlamalı, örneğin +90 555 000 00 00.'); }
  if (!/^https:\/\//.test(a.site ?? '')) throw new Error('Site adresi https:// ile başlamalı.');
  ayarlariYaz(a); kaydet(null, 'Ayarlar kaydedildi');
  return ayarDurumu();
}

const SECIM = { apple: ['file', 'Apple API anahtarını seç (.p8)'], google: ['file', 'Google servis hesabı dosyasını seç (.json)'], apns: ['file', 'iPhone bildirim anahtarını seç (.p8)'], android: ['file', 'Android imza bilgisini seç (key.properties)'], logo: ['file', 'Marka logonu seç (.png)'], androidKlasor: ['folder', 'Android imza anahtarlarının duracağı klasörü seç'], eski: ['folder', 'Aracın eski klasörünü seç'], proje: ['folder', 'Unity ya da Flutter projesinin klasörünü seç'] };
/** Finder'ın seçme penceresini açar; dosya kopyalanmaz, yalnızca yolu alınır. */
export function dosyaSec(tur) {
  if (process.platform !== 'darwin') throw new Error('Seçme penceresi yalnızca Mac’te açılır. Yolu elle yaz.');
  if (!Object.hasOwn(SECIM, tur)) throw new Error('Bilinmeyen seçim.'); const [ne, soru] = SECIM[tur];
  return new Promise((tamam, hata) => execFile('osascript', ['-e', 'activate', '-e', `POSIX path of (choose ${ne} with prompt "${soru}")`], { timeout: 300000 }, (h, cikti, yazi) => {
    if (h) return /-128/.test(yazi) ? tamam({ yol: null }) : hata(new Error('Pencere açılamadı. Yolu elle yaz.'));
    const yol = cikti.trim().replace(/(.)\/$/, '$1'); tamam({ yol: yol.startsWith(homedir() + '/') ? '~' + yol.slice(homedir().length) : yol });
  }));
}
