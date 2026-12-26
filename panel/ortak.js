// Bütün ekranların kullandığı küçük parçalar.
export function el(ad, ozellik, ...cocuk) {
  const [tur, ...sinif] = ad.split('.'), e = document.createElement(tur || 'div'); if (sinif.length) e.className = sinif.join(' ');
  if (ozellik != null && (typeof ozellik !== 'object' || ozellik instanceof Node || Array.isArray(ozellik))) { cocuk.unshift(ozellik); ozellik = null; }
  for (const [k, v] of Object.entries(ozellik ?? {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'sinif') e.className += ' ' + v; else if (k === 'stil') e.style.cssText = v; else if (k in e && !['list', 'type', 'form', 'role'].includes(k)) e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  ekle(e, cocuk); return e;
}
export function ekle(e, ...cocuk) { for (const c of cocuk.flat(9)) if (c != null && c !== false) e.append(c instanceof Node ? c : String(c)); return e; }
export const koy = (e, ...cocuk) => { e.replaceChildren(); return ekle(e, cocuk); };

async function istek(yol, ayar) { let c; try { c = await fetch('/api/' + yol, ayar); } catch { throw new Error('Panel kapalı görünüyor. Paneli-Ac dosyasına yeniden çift tıkla.'); } const v = await c.json().catch(() => ({ hata: 'Panelden beklenmeyen bir cevap geldi.' })); if (!c.ok) throw new Error(v.hata ?? 'Olmadı.'); return v; }
const sorgu = p => Object.keys(p ?? {}).length ? '?' + new URLSearchParams(Object.entries(p).filter(([, v]) => v != null)) : '';
export const al = (yol, p) => istek(yol + sorgu(p));
export const yolla = (yol, g = {}) => istek(yol, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Panel': '1' }, body: JSON.stringify(g) });
export const dosyaYolla = (yol, p, veri) => istek(yol + sorgu(p), { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-Panel': '1' }, body: veri });

let sayac; export function bildir(m, tur = 'iyi') { const b = document.getElementById('bildirim'); b.textContent = m; b.className = 'acik ' + tur; clearTimeout(sayac); sayac = setTimeout(() => { b.className = ''; }, tur === 'kotu' ? 9000 : 3500); }
export async function kopyala(m, ne = 'Kopyalandı') { try { await navigator.clipboard.writeText(m); } catch { const t = el('textarea', { value: m, stil: 'position:fixed;opacity:0' }); document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); } bildir(ne); }
/** Basılınca iş bitene kadar kilitlenir; hata olursa söyler. */
export function dugme(ad, is, { tur = '', sinif = '', kapali = false, baslik, bekle = 'Bekle…' } = {}) {
  const d = el('button', { type: 'button', sinif: [tur, sinif].filter(Boolean).join(' '), disabled: kapali, title: baslik }, ad);
  d.addEventListener('click', async o => { o.stopPropagation(); if (d.disabled) return; const eski = [...d.childNodes]; d.disabled = true; const s = setTimeout(() => koy(d, bekle), 250); try { await is(o); } catch (h) { bildir(h.message, 'kotu'); } finally { clearTimeout(s); if (d.isConnected) { koy(d, eski); d.disabled = kapali; } } }); return d;
}
export const baglanti = (ad, adres, sinif = '') => el('a', { href: adres, target: '_blank', rel: 'noopener', sinif }, ad);
export const git = yol => { location.hash = '#/' + yol; };
/** Kullanıcının açtığı son bölüm: “geri” onu geldiği bölüme götürür. */
export const sonBolum = {}; export const oyunYolu = id => `oyun/${id}${sonBolum[id] ? '/' + sonBolum[id] : ''}`;
export const gecBag = (ad, yol, sinif = '') => el('a', { href: '#/' + yol, sinif }, ad);
export const tarih = t => { const d = new Date(t), g = Math.floor((Date.now() - d) / 6e4); return Number.isNaN(+d) ? '' : g < 1 ? 'şimdi' : g < 60 ? `${g} dk önce` : g < 1440 && d.getDate() === new Date().getDate() ? d.toLocaleTimeString('tr', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleString('tr', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }); };

const DILAD = {}; export const dilAdi = d => DILAD[d] ??= (() => { try { const a = new Intl.DisplayNames(['tr'], { type: 'language' }).of(d); return a.charAt(0).toLocaleUpperCase('tr') + a.slice(1); } catch { return d; } })();
export const IKON = { tamam: 'M5 12.5 10 17 19 7', yapilmadi: '', hata: 'M12 6v7M12 17v.5', kilit: 'M8 11V8a4 4 0 0 1 8 0v3M6 11h12v8H6z', istege: 'M7 12h10', hazir: 'M9 6l8 6-8 6z' };
/** Durum işareti: renk tek başına bırakılmaz, biçim de değişir. */
export function isaret(durum) { const i = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); i.setAttribute('viewBox', '0 0 24 24'); i.setAttribute('class', 'isaret ' + durum); i.setAttribute('role', 'img'); i.setAttribute('aria-label', { tamam: 'Tamam', yapilmadi: 'Yapılmadı', hata: 'Hata', kilit: 'Henüz kapalı', istege: 'İsteğe bağlı', calisiyor: 'Sürüyor', onay: 'Onay bekliyor', eksik: 'Eksik', dikkat: 'Dikkat', hazir: 'Hazır', atlandi: 'Atlandı' }[durum] ?? durum); const y = IKON[durum] ?? { eksik: IKON.hata, dikkat: IKON.hata, atlandi: IKON.istege, onay: IKON.hata }[durum]; if (y) { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', y); i.append(p); } return i; }

let sozluk = []; export const sozlukKur = l => { sozluk = l.map(([k, v]) => [k.split(' /')[0].split(' (')[0], v]); };
/** Metindeki terimlerin üstüne gelince ne demek olduğu görünür. */
export function zengin(m) { m = String(m ?? ''); let en = null; for (const [k, v] of sozluk) { const i = m.indexOf(k); if (i >= 0 && (!en || i < en[0]) && !/[\p{L}\d]/u.test(m[i - 1] ?? ' ')) en = [i, k, v]; } if (!en) return [m]; const [i, k, v] = en; return [m.slice(0, i), el('abbr', { title: v, tabIndex: 0 }, k), m.slice(i + k.length)]; }
export const oyunSimgesi = (o, sinif = '') => o.simge ? el('img.simge', { src: `/api/gorsel?id=${o.id}&yol=google-ikon.png`, alt: '', sinif }) : el('span.simge.harf', { sinif, 'aria-hidden': 'true' }, (o.ad ?? '?').charAt(0));
