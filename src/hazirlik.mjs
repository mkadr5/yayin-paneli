import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { KOK, ayarlar, ev, kaydet, oku, okuVarsa, paketYolu, yaz } from './ortak.mjs';
import { OZELLIK_ADI, tara } from './proje.mjs';
import { kontrolEt } from './kontrol.mjs';
import { doldur, genelMi, sayfalariUret } from './yasal.mjs';
import { OZELLIKLER, REKLAM_TURLERI, bayraklar, firebaseGerek, secimOku, secimVar, sonOyun } from './secim.mjs';
import { csvUret, fark, sablonOku } from './veri-guvenligi.mjs';

const REKLAM_KURAL = { banner: '- Banner: oyun alanını ve düğmeleri kapatmaz; yüksekliği kadar yer bırakılır, güvenli alana uyar.', gecis: '- Geçiş: ilk oturumda ve ilk bölümlerde yok; iki reklam arasında en az süre ve bölüm sayısı ayarlanabilir olsun. Oyunun ortasında çıkmaz.', odullu: '- Ödüllü: ödül yalnızca SDK’nın ödül çağrısıyla verilir. Düğmede ne kazanılacağı yazar.', oduluGecis: '- Ödüllü geçiş: göstermeden önce ne kazanılacağını ve “Geç” seçeneğini anlatan kısa bir ekran çıkar; bu Google’ın şartı.', acilis: '- Uygulama açıkken: yalnızca oyuna geri dönünce; ilk açılışta, satın almadan ve başka reklamdan hemen sonra çıkmaz. 4 saatten eski reklam gösterilmez.', yerel: '- Yerel gelişmiş: “Reklam” etiketi ve AdChoices görünür; oyun düğmesine benzemez.' };

/** Seçimlerden üretilen tek istek. VS Code'a yapıştırılabilir ya da panelden çalıştırılabilir. */
export function hazirlikPromptu(oyun) {
  const s = secimOku(oyun); if (!s.proje) throw new Error(s.projeHatasi); const p = tara(oyun.klasor), k = kontrolEt(oyun), oz = bayraklar(s, okuVarsa(paketYolu(oyun, 'oyun.json'), {}).ozellikler), a = ayarlar(), unity = p.motor === 'unity', { ios, android } = s.platform, birim = s.reklamBirimleri, turAdi = t => REKLAM_TURLERI.find(x => x.id === t), logo = a.markaLogosu, ornek = a.ornekler?.[p.motor];
  const bayrak = { ...oz, ios, android, ikisi: ios && android, unity, flutter: !unity, firebase: firebaseGerek(s.ozellikler), olcum: oz.analiz || oz.cokme, kimlikli: oz.reklam || oz.siralama, izin: s.izinPenceresi !== 'yok' && (oz.analiz || oz.cokme || oz.reklam), dort: s.izinPenceresi === 'dort', tek: s.izinPenceresi === 'tek', logo: s.acilisLogosu };
  const d = { id: oyun.id, ad: s.ad, motor: unity ? 'Unity' : 'Flutter', klasor: ev(oyun.klasor), kimlik: s.kimlik, kimlikIos: s.kimlikIos || s.kimlik, slug: s.slug, site: a.site, platformlar: [ios && 'iPhone ve iPad', android && 'Android'].filter(Boolean).join(', '), dilSayisi: s.diller.length, dilListesi: s.diller.map(x => '`' + x + '`').join(', '), ornek: join(KOK, 'ornek', 'yayin'), cli: JSON.stringify(join(KOK, 'src', 'cli.mjs')),
    istenen: OZELLIKLER.filter(o => s.ozellikler[o.id]).map(o => `- ${o.ad} (${o.teknik})`).join('\n') || '- Hiçbiri; oyun yalın kalsın', istenmeyen: OZELLIKLER.filter(o => !s.ozellikler[o.id]).map(o => `- ${o.ad} (${o.teknik})`).join('\n') || '- Yok',
    bulunan: Object.entries(p.ozellikler).map(([x, v]) => `- ${OZELLIK_ADI[x]} (${v.kanit})`).join('\n') || '- Hiçbiri', eksik: k.sonuc.slice(0, 40).map(x => `- ${x.alan}: ${x.mesaj}`).join('\n') || '- Yok',
    birimler: birim.map(b => `- \`${b.id}\`: ${b.ad} (${turAdi(b.tur)?.teknik ?? b.tur})`).join('\n'), reklamKurallari: [...new Set(birim.map(b => REKLAM_KURAL[b.tur]).filter(Boolean))].join('\n') + '\n', girisler: [s.ozellikler.girisApple && 'Apple', s.ozellikler.girisGoogle && 'Google', s.ozellikler.girisEposta && 'e-posta ve parola'].filter(Boolean).join(', '),
    fiyatOrnegi: (() => { const o = sonOyun(oyun), l = o ? okuVarsa(paketYolu(o.o, 'urunler.json'), []) : []; return l.length ? `- Sahibinin son oyunundaki (${o.o.ad}) fiyatlar: ${l.slice(0, 20).map(x => `${x.ad?.en ?? x.id} $${x.usd}`).join(', ')}. Benzer ürünlerde bu düzeni koru; başka fiyat öneriyorsan \`yayin/sorular.json\` içine nedenini yaz.\n` : ''; })(),
    logo: logo?.yol && existsSync(ev(logo.yol)) ? ` Logo dosyası: \`${ev(logo.yol)}\`${logo.renk ? `, zemin rengi ${logo.renk}` : ''}. Projeye kopyala.` : ' Oyunun simgesini, simgenin ana rengindeki zeminin ortasında kullan.', ornekProje: ornek && existsSync(ev(ornek)) ? ` Sahibinin çalışan örneği: \`${ev(ornek)}\`. Yalnızca oku; olduğu gibi kopyalama, bu oyunun yapısına uydur.` : '' };
  return doldur(readFileSync(join(KOK, 'sablonlar', 'hazirlik.md'), 'utf8'), { bayrak, bul: x => { if (!(x in d)) throw new Error(`Şablonda tanınmayan alan: ${x}`); return String(d[x]); } }).replace(/\n{3,}/g, '\n\n');
}

/** Yasal sayfaları ve CSV'yi üretip yayin/ içine koyar. */
export function yasalHazirla(oyun) {
  const bilgi = oku(paketYolu(oyun, 'oyun.json')), yapilan = [], atlanan = genelMi(bilgi) && !secimVar(oyun) && !existsSync(paketYolu(oyun, 'yasal.json')) ? ['Bu oyunun sayfaları elle hazırlanmış. Araçla üretmek için panelde seçimleri kaydet.'] : [];
  // Başarımı olmayan oyunun sayfalarında "başarımlar" yazmasın. Sayfaları daha önce üretilmiş oyunda sitedekiyle ayrışmasın diye dokunulmaz.
  if (!atlanan.length) { const y = paketYolu(oyun, 'yasal.json'), v = oku(y), l = okuVarsa(paketYolu(oyun, 'oyun-servisleri.json')), yok = Boolean(bilgi.ozellikler?.siralama && l && !l.basarimlar?.length); if (v.basarimYok ? !yok : yok && !existsSync(paketYolu(oyun, 'yasal', 'privacy.html'))) { if (yok) v.basarimYok = true; else delete v.basarimYok; yaz(y, v); } }
  if (!atlanan.length) for (const [id, html] of Object.entries(sayfalariUret(bilgi, oku(paketYolu(oyun, 'yasal.json'))))) { yaz(paketYolu(oyun, 'yasal', id + '.html'), html); yapilan.push(`yasal/${id}.html`); }
  let degisen = [];
  if (bilgi.platform?.android !== false) {
    const yol = paketYolu(oyun, 'veri-guvenligi.csv'), csv = csvUret(bilgi, sablonOku(paketYolu(oyun)));
    if (existsSync(yol)) { const eski = readFileSync(yol, 'utf8'); degisen = fark(eski, csv); if (degisen.length) copyFileSync(yol, paketYolu(oyun, 'veri-guvenligi.onceki.csv')); }
    yaz(yol, csv); yapilan.push('veri-guvenligi.csv');
  }
  kaydet(oyun, 'Yasal sayfalar ve CSV hazırlandı', yapilan.join(', '));
  return { yapilan, atlanan, csvDegisen: degisen };
}
