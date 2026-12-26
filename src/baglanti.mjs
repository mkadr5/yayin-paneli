// Mağazaya giden bütün istekler buradan geçer. "Kuru" kipte okur ama yazmaz: her yazma, plana bir cümle olarak düşer.
// Onay ekranında görünen liste bu plandır; aynı kod onaydan sonra gerçek kipte çalışır.
import { createReadStream, createWriteStream, mkdirSync, readFileSync, renameSync, statSync } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createHash } from 'node:crypto';
import { basename, dirname } from 'node:path';
import { appleBelirtec, playBelirtec } from './magaza.mjs';
import { maskele } from './ortak.mjs';

const APPLE = 'https://api.appstoreconnect.apple.com/', PLAY = 'https://androidpublisher.googleapis.com/androidpublisher/v3/', OYUN = 'https://gamesconfiguration.googleapis.com/games/v1configuration/';
export const bekle = ms => new Promise(t => setTimeout(t, ms));
export const ozetle = (yol, tur) => createHash(tur).update(readFileSync(yol)).digest('hex');

export class Baglam {
  constructor({ kuru = true, getir = fetch, yazdir = () => {}, ara = 3000 } = {}) { Object.assign(this, { kuru, getir, yazdir, ara, plan: [], kalan: [], sira: 0, belirtec: {} }); }
  de(m) { this.yazdir(maskele(m)); }
  /** Aracın yapamadığı, sahibine kalan iş. */
  sana(m, adres, kilavuz) { this.kalan.push({ is: m, adres, ...(kilavuz ? { kilavuz } : {}) }); this.de('SANA KALAN: ' + m); }
  planla(m) { this.plan.push(m); }

  async #belirtec(kim) {
    const b = this.belirtec[kim];
    if (b && Date.now() - b.an < 600000) return b.deger;
    const deger = kim === 'apple' ? appleBelirtec() : await playBelirtec(this.getir);
    this.belirtec[kim] = { deger, an: Date.now() }; return deger;
  }
  async istek(kim, yontem, adres, govde, tur = 'application/json') {
    for (let deneme = 0; ; deneme++) {
      const akis = govde && typeof govde === 'object' && 'dosya' in govde;
      let cevap; try { cevap = await this.getir(adres, { method: yontem, duplex: 'half', signal: AbortSignal.timeout(akis ? 1800000 : 90000),
        headers: { Authorization: 'Bearer ' + await this.#belirtec(kim), ...(govde ? { 'Content-Type': tur } : {}), ...(akis ? { 'Content-Length': String(statSync(govde.dosya).size) } : {}) },
        body: akis ? createReadStream(govde.dosya) : govde ? JSON.stringify(govde) : undefined }); } catch (h) {
        if (h.name !== 'TimeoutError' && !/fetch failed|ENOTFOUND|ECONN|ETIMEDOUT|EAI_AGAIN|socket|network|aborted/i.test(`${h.message} ${h.cause?.code ?? ''}`)) throw h;
        // Okurken bağlantı koparsa sessizce yeniden denenir; yazma iki kez gitmesin diye denenmez.
        if (yontem === 'GET' && deneme < 4) { await bekle(this.ara * 2 ** deneme); continue; }
        throw Object.assign(new Error(`İnternet bağlantısı koptu, ${kim === 'apple' ? 'Apple' : 'Google'} cevap vermedi. (${h.cause?.code ?? h.message})`), { kopuk: true });
      }
      const metin = await cevap.text(); let veri; try { veri = metin ? JSON.parse(metin) : {}; } catch { veri = {}; }
      if (cevap.ok) return veri;
      // Yalnızca "yavaşla" cevabında ve okumada yeniden denenir; yazma iki kez gitmesin.
      if ((cevap.status === 429 || (yontem === 'GET' && cevap.status >= 500)) && deneme < 4) { await bekle(this.ara * 2 ** deneme); continue; }
      const h = veri?.errors?.[0], mesaj = h ? [h.detail || h.title, ...Object.values(h.meta?.associatedErrors ?? {}).flat().map(x => x.detail)].filter(Boolean).join(' ') : veri?.error?.message ?? `HTTP ${cevap.status}`;
      throw Object.assign(new Error(maskele(mesaj)), { durum: cevap.status });
    }
  }

  // Apple
  async al(yol) {
    // Kuru kipte henüz var olmayan bir şeyin altı da boştur.
    if (yol.includes('/kuru-')) return { data: [] };
    return this.istek('apple', 'GET', yol.startsWith('http') ? yol : APPLE + yol);
  }
  async hepsi(yol) { const c = []; for (let s = await this.al(yol); ; s = await this.al(s.links.next)) { c.push(...(s.data ?? [])); if (!s.links?.next) return c; } }
  /** Tek kayıt dönen adres; kayıt yoksa null. */
  async tek(yol) { try { const v = (await this.al(yol)).data; return Array.isArray(v) ? v[0] ?? null : v ?? null; } catch (h) { if (h.durum === 404) return null; throw h; } }
  async yaz(yontem, yol, govde, soz) {
    if (soz) this.planla(soz);
    if (this.kuru) return { data: { type: govde?.data?.type, id: `kuru-${++this.sira}`, attributes: govde?.data?.attributes ?? {} } };
    if (soz) this.de(soz);
    return this.istek('apple', yontem, APPLE + yol, govde);
  }
  /** Apple dosya yükleme: yer ayır, parçaları gönder, bitir, işlendiğini gör. */
  async yukle(surum, tur, iliski, dosya, soz, ozetli = true) {
    const veri = readFileSync(dosya);
    const kayit = (await this.yaz('POST', `${surum}/${tur}`, { data: { type: tur, attributes: { fileName: basename(dosya), fileSize: veri.length }, relationships: iliski } }, soz)).data;
    if (this.kuru) return kayit;
    for (const p of kayit.attributes.uploadOperations) {
      const c = await this.getir(p.url, { method: p.method, headers: Object.fromEntries(p.requestHeaders.map(h => [h.name, h.value])), body: veri.subarray(p.offset, p.offset + p.length), signal: AbortSignal.timeout(180000) });
      if (!c.ok) throw new Error(`${basename(dosya)} yüklenemedi (HTTP ${c.status})`);
    }
    await this.yaz('PATCH', `${surum}/${tur}/${kayit.id}`, { data: { type: tur, id: kayit.id, attributes: { uploaded: true, ...(ozetli ? { sourceFileChecksum: createHash('md5').update(veri).digest('hex') } : {}) } } });
    return kayit;
  }
  async islendi(yol, ad) {
    if (this.kuru) return;
    for (let i = 0; i < 80; i++) {
      const d = (await this.al(yol)).data.attributes.assetDeliveryState;
      if (d?.state === 'COMPLETE') return;
      if (d?.state === 'FAILED') throw new Error(`Apple ${ad} dosyasını kabul etmedi: ${(d.errors ?? []).map(x => x.description).join(' ')}`);
      await bekle(this.ara);
    }
    this.sana(`Apple ${ad} dosyasını hâlâ işliyor; birazdan App Store Connect'te kontrol et.`);
  }

  // Google Play
  play(yontem, yol, govde, soz) {
    if (yontem !== 'GET') { if (soz) this.planla(soz); if (this.kuru) return Promise.resolve({}); if (soz) this.de(soz); }
    return this.istek('play', yontem, PLAY + 'applications/' + yol, govde);
  }
  /** Büyük dosyayı belleğe almadan diske indirir; yarım kalan dosya yerine konmaz. */
  async playIndir(yol, hedef) {
    const c = await this.getir(PLAY + 'applications/' + yol, { headers: { Authorization: 'Bearer ' + await this.#belirtec('play') }, signal: AbortSignal.timeout(1800000) });
    if (!c.ok) throw Object.assign(new Error(`HTTP ${c.status}`), { durum: c.status });
    mkdirSync(dirname(hedef), { recursive: true }); const g = hedef + '.gecici'; await pipeline(Readable.fromWeb(c.body), createWriteStream(g)); renameSync(g, hedef); return hedef;
  }
  playDosya(yol, dosya, tur, soz) {
    if (soz) this.planla(soz); if (this.kuru) return Promise.resolve({}); if (soz) this.de(soz);
    return this.istek('play', 'POST', PLAY.replace('.com/', '.com/upload/') + 'applications/' + yol + '?uploadType=media', { dosya }, tur);
  }
  oyun(yontem, yol, govde, soz) {
    if (yontem !== 'GET') { if (soz) this.planla(soz); if (this.kuru) return Promise.resolve({ id: `kuru-${++this.sira}` }); if (soz) this.de(soz); }
    return this.istek('play', yontem, OYUN + yol, govde);
  }
  /** Google'a “bunu kabul eder misin?” diye sorar: geçici taslağa yazar, denetletir, taslağı siler. Mağazada hiçbir şey değişmez. */
  async playDene(kimlik, is) {
    const kok = `${PLAY}applications/${kimlik}/edits`, id = (await this.istek('play', 'POST', kok, {})).id, yaz = (yontem, yol, govde) => this.istek('play', yontem, `${kok}/${id}/${yol}`, govde);
    try { await is(yaz); await this.istek('play', 'POST', `${kok}/${id}:validate`); return null; } catch (h) { if (h.kopuk) throw h; return h; } finally { await this.istek('play', 'DELETE', `${kok}/${id}`).catch(() => {}); }
  }
  /** Play değişiklikleri bir taslakta toplanır; hata olursa ya da kuru kipte taslak silinir, mağazaya yansımaz. */
  async taslak(kimlik, is, { iptalEt = false } = {}) {
    const yol = kimlik + '/edits', id = (await this.istek('play', 'POST', PLAY + 'applications/' + yol, {})).id, once = this.plan.length;
    const sil = () => this.istek('play', 'DELETE', `${PLAY}applications/${yol}/${id}`).catch(() => {});
    let sonuc; try { sonuc = await is(`${yol}/${id}`); } catch (h) { await sil(); throw h; }
    if (this.kuru || this.plan.length === once) { await sil(); return sonuc; }
    // Google'ın varsayılanı süren incelemeyi iptal etmektir; burada onun yerine hata istenir.
    const bitir = (ek = '') => this.istek('play', 'POST', `${PLAY}applications/${yol}/${id}:commit?changesInReviewBehavior=${iptalEt ? 'CANCEL_IN_REVIEW_AND_SUBMIT' : 'ERROR_IF_IN_REVIEW'}${ek}`);
    try { await bitir(); } catch (h) {
      if (/changesNotSentForReview/i.test(h.message)) {
        await bitir('&changesNotSentForReview=true');
        this.sana('Google bu değişikliği kendiliğinden incelemeye almıyor. Play Console’da Yayınlamaya genel bakış sayfasından gönder.', 'https://play.google.com/console');
      } else { await sil(); throw /in review/i.test(h.message) ? Object.assign(new Error('Google Play’de süren bir inceleme var. İptal olmaması için hiçbir şey gönderilmedi; bitince yeniden dene.'), { durum: h.durum }) : h; }
    }
    return sonuc;
  }
}
export const il = (type, id) => ({ data: { type, id } });
