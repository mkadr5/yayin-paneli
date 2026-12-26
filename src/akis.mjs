// Oyunun yayın yolculuğu: beş bölüm ve her an tek bir "Şimdi bunu yap" kartı.
// Bir adımı bitiren şey dosyanın, kodun, sitenin ya da mağazanın kendisidir; aracın göremediği yerde "Yaptım" sorulur.
import { provaKaydi } from './prova.mjs';
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { VERI, ev, okuVarsa, paketYolu } from './ortak.mjs';
import { ASAMA, ISLER, isler, zincirAdimlari } from './isler.mjs';
import { hazirMi } from './hazir.mjs';
import { baglam, gorevler } from './kilavuz.mjs';
import { hataAcikla } from './hatalar.mjs';
import { secimOku, secimVar } from './secim.mjs';
import { iz } from './vitrin.mjs';
import { sonArsiv } from './derle.mjs';
import { yapilanlar } from './yapildi.mjs';
import { surumTuru } from './surum.mjs';

export const BOLUM = [['sec', 'Seç', 'Oyunda ne olacağını seç'], ['hazirla', 'Hazırla', 'Kod, metin, görsel ve siten hazırlanır'], ['kontrol', 'Kontrol et', 'Mağazada nasıl görüneceğine bak'], ['yayinla', 'Yayınla', 'Araç kurar, derler, doldurur, gönderir'], ['sonra', 'Yayından sonra', 'Yayına al, yorumlar, güncelleme']];
export const sureTahmini = { servisler: '2-5 dk', bulut: '1-3 dk', android: '10-30 dk', ios: '15-40 dk', magaza: '3-8 dk', urunler: '2-5 dk', oyunservisleri: '1-3 dk', applegonder: '1 dk', playgonder: '1 dk' };
/** "Hepsini hazırla"nın kendisi yaptığı ya da gerekince istediği işler; elle yapmak isteyen için listede ayrı durur. */
const ELLE = new Set(['admob-appads', 'play-ilk-yukleme', 'cloud-servis']);
const SURER = ['calisiyor', 'onay'], mt = y => existsSync(y) ? statSync(y).mtimeMs : 0;
const isBitti = (l, tur) => l.find(i => (i.tur === tur && i.durum === 'bitti') || (i.tur === 'zincir' && i.asamalar?.[tur] === 'bitti') || (i.tur === 'pilot' && i.adimlar?.some(a => a.id === tur && a.durum === 'bitti')));

/** Başlat ekranındaki kutular: hangi adım, neden, seçili mi gelsin? */
export function zincirSecenekleri(oyun, asama, { bilgi, magaza, son }) {
  const kimlik = Math.max(mt(paketYolu(oyun, 'admob.json')), mt(paketYolu(oyun, 'oyun-servisleri-kimlikleri.json')), mt(paketYolu(oyun, 'secimler.json')));
  const guncel = (tur, var_) => { const i = isBitti(son, tur); return var_ && i && Date.parse(i.bitis ?? i.zaman) > kimlik ? i : null; };
  return zincirAdimlari(bilgi, asama).map(tur => {
    let secili = true, neden = '';
    if (asama === 'yeniden') return { tur, ad: ISLER[tur].ad, aciklama: { android: 'Düzeltmen yeni pakete girsin diye baştan alınır, dahili teste yüklenir.', ios: 'Düzeltmen yeni pakete girsin diye baştan alınır, App Store Connect’e yüklenir.', applegonder: 'İncelemedeki gönderim geri çekilir, yeni paket ürünlerle birlikte yollanır.', playgonder: 'Süren inceleme varsa iptal edilir, yeni paket yollanır.' }[tur], sure: sureTahmini[tur], secili, neden };
    if (tur === 'android' && asama === 'kur') { secili = !magaza.play?.kanallar?.length; neden = secili ? 'Play Console’daki kaydı açmak için ilk paket gerekiyor. Bitince elle yükleyeceksin.' : 'Play Console’da zaten paketin var, gerek yok.'; }
    else if (['android', 'ios'].includes(tur)) { const g = guncel(tur, tur === 'ios' ? magaza.apple?.build : magaza.play?.kanallar?.length); secili = !g; neden = g ? 'Son paketten sonra kimlikler ve seçimler değişmedi. Kodu değiştirdiysen işaretle.' : 'Bütün kimlikler artık yerinde; asıl paket bu.'; }
    return { tur, ad: ISLER[tur].ad, aciklama: ISLER[tur].aciklama, sure: sureTahmini[tur], secili, neden };
  });
}

export function akis(oyun) {
  if (!oyun.klasor || !existsSync(ev(oyun.klasor))) return { hata: oyun.klasor ? `Oyunun klasörü bulunamadı: ${oyun.klasor}` : 'Bu oyunun klasörü tanımlı değil.', bolumler: [], simdi: null };
  const secim = secimOku(oyun), bilgi = okuVarsa(paketYolu(oyun, 'oyun.json')), magaza = okuVarsa(join(VERI, 'magaza.json'), {})[oyun.id] ?? {}, tur = surumTuru(oyun), son = isler(oyun.id).filter(i => !tur || i.zaman >= tur.zaman), c = baglam(oyun), kilavuz = gorevler(oyun, c), y = yapilanlar(oyun.id);
  const secildi = secimVar(oyun) ? secim.tamam : Boolean(bilgi?.ozellikler), h = secildi ? hazirMi(oyun) : null, ios = secim.platform.ios, android = secim.platform.android;
  const k = magaza.apple?.kod, p = magaza.play, uretim = p?.kanallar?.find(x => x.kanal === 'production'), gonderildi = { apple: ['WAITING_FOR_REVIEW', 'IN_REVIEW', 'ACCEPTED', 'PENDING_DEVELOPER_RELEASE', 'PENDING_APPLE_RELEASE', 'PROCESSING_FOR_DISTRIBUTION', 'READY_FOR_DISTRIBUTION'].includes(k), play: ['IN_REVIEW', 'APPROVED_NOT_PUBLISHED', 'PUBLISHED'].includes(uretim?.kod) };
  // Güncelleme turunda mağazadaki eski sürüm "gönderildi" sayılmaz.
  if (tur) { if (magaza.apple?.surum !== tur.surum) gonderildi.apple = false; if (!uretim?.surum?.includes(tur.surum)) gonderildi.play = false; }
  const yayinda = { apple: Boolean(magaza.apple?.surumler?.some(s => s.kod === 'READY_FOR_DISTRIBUTION')), play: uretim?.kod === 'PUBLISHED' }, ikisi = d => (!ios || d.apple) && (!android || d.play);
  const kil = yer => kilavuz.filter(g => g.yer === yer).map(g => ({ id: g.id, tur: 'kilavuz', ...((g.tarayici || ELLE.has(g.id)) && !g.tamam ? { elle: true } : {}), ad: g.ad, aciklama: g.neden, sure: g.sure, durum: g.tamam ? 'tamam' : g.istege ? 'istege' : 'yapilmadi', not: g.kanit, deneme: g.deneme && { toplam: g.deneme.length, tamam: g.deneme.filter(d => d.tamam).length } }));

  // 1 Seç
  const sec = [{ id: 'secim', tur: 'sihirbaz', ad: 'Oyunun seçimleri', aciklama: 'Platform, diller, özellikler ve reklam birimleri. İstemediğin hiçbir şey sonradan karşına çıkmaz.', sure: '3 dk', durum: secildi ? 'tamam' : 'yapilmadi', not: secildi && !secimVar(oyun) ? 'Eski düzenden alındı' : null }, ...kil('hesap')];
  // 2 Hazırla
  const hj = son.find(i => i.tur === 'hazirla' && i.durum !== 'iptal'), kodEksik = h ? h.kodIsi.length + (h.kontrol.sonuc.filter(s => s.seviye === 'hata' && s.alan !== 'Sorular').length ? 1 : 0) : 1, soru = okuVarsa(paketYolu(oyun, 'sorular.json'), []).filter(s => !String(s.cevap ?? '').trim()).length, bosPaket = secildi && !existsSync(paketYolu(oyun, 'metinler'));
  const hazirla = [
    { id: 'hazirla', tur: 'hazirla', ad: 'Oyunu hazırlat', aciklama: 'Panel, seçimlerine göre ayrıntılı bir prompt yazar. Onu VS Code’daki Claude’a yapıştırırsın ya da panelden çalıştırırsın. Bir kez yapılır.', sure: '20-90 dk', durum: hj && SURER.includes(hj.durum) ? 'calisiyor' : hj?.durum === 'hata' && kodEksik ? 'hata' : !kodEksik ? 'tamam' : 'yapilmadi', not: hj && SURER.includes(hj.durum) ? 'Claude çalışıyor' : bosPaket ? null : kodEksik ? `${h?.kodIsi.length || 1} eksik kaldı` : 'Kod, metinler ve görseller yerinde', eksik: !bosPaket && kodEksik > 0, is: hj?.id, kilit: secildi ? null : 'Önce seçimleri tamamla' },
    ...(soru ? [{ id: 'sorular', tur: 'sorular', ad: 'Soruları cevapla', aciklama: 'Yalnızca senin bildiğin şeyler.', sure: '2 dk', durum: 'yapilmadi', not: `${soru} soru bekliyor` }] : []),
    ...kil('hazirla'),
  ];
  // 3 Kontrol
  const onayli = secildi && y['vitrin-onay']?.not === iz(oyun), kontrol = [
    { id: 'vitrin', tur: 'vitrin', ad: 'Stüdyoda gözden geçir', aciklama: 'Mağaza sayfanı, görselleri, bütün dillerdeki metinleri, ürünleri ve yasal sayfaları gör. Metni yerinde düzelt, görseli sürükleyip değiştir.', sure: '5 dk', durum: onayli ? 'tamam' : 'yapilmadi', not: onayli ? 'Beğendiğini söyledin' : y['vitrin-onay'] ? 'Sen baktıktan sonra bir şey değişti' : null, kilit: bosPaket || !secildi ? 'Önce oyunu hazırlat' : null },
    { id: 'hazir', tur: 'hazir', ad: 'Eksik kalmadığından emin ol', aciklama: 'Belgeler, görseller, kod ve hesaplar tek listede.', sure: '1 dk', durum: h && h.eksik <= h.aracIsi ? 'tamam' : 'yapilmadi', not: h ? (h.eksik > h.aracIsi ? `${h.eksik - h.aracIsi} eksik` : `${h.tamam} madde tamam${h.aracIsi ? `, ${h.aracIsi} maddeyi araç tamamlayacak` : ''}`) : null, kilit: secildi ? null : 'Önce seçimleri tamamla' },
  ];
  // 4 Yayınla
  const zin = (asama, ad, aciklama, tamam, notT, kilit, uyari) => { const i = son.find(x => x.tur === 'zincir' && x.secenek?.asama === asama && x.durum !== 'iptal'), d = i && SURER.includes(i.durum) ? 'calisiyor' : i?.durum === 'bekliyor' ? 'onay' : i?.durum === 'hata' && !tamam ? 'hata' : tamam || ['bitti', 'bosta'].includes(i?.durum) ? 'tamam' : 'yapilmadi'; return { id: 'zincir-' + asama, tur: 'zincir', asama, ad, aciklama, durum: d, not: d === 'tamam' ? notT ?? 'Tamamlandı' : null, is: i?.id, kilit: d === 'calisiyor' || d === 'onay' ? null : kilit, uyari, adimlar: secildi ? zincirSecenekleri(oyun, asama, { bilgi: bilgi ?? secim, magaza, son }) : [] }; };
  const gec = h && !h.kontrol.gecti ? 'Önce “Kontrol et” bölümündeki eksikler tamamlansın' : null, pi = son.find(x => x.tur === 'pilot' && x.durum !== 'iptal'), piBitti = pi?.durum === 'bitti', kurBitti = Boolean(isBitti(son, 'servisler')) || ikisi(gonderildi) || Boolean(tur), dolBitti = ikisi(gonderildi) || piBitti || (!tur && Boolean(isBitti(son, 'magaza')) && (!ios || Boolean(magaza.apple?.build)) && (!android || Boolean(p?.kanallar?.length)) && !son.some(i => i.tur === 'zincir' && i.secenek?.asama === 'doldur' && i.durum !== 'iptal'));
  const prv = provaKaydi(oyun), kirmizi = magaza.apple?.tur === 'hata' && !magaza.apple.hata || p?.tur === 'hata' && !p.hata;
  const elleYap = x => ({ ...x, elle: x.durum === 'yapilmadi' || x.durum === 'hata' });
  const yayinla = [
    { id: 'pilot', tur: 'pilot', ad: 'Hepsini hazırla', aciklama: 'Bir kez onaylarsın; oyun incelemeye gönderilecek hâle gelene kadar araç kendisi yürür. Göndermeyi sen yaparsın.', sure: '1-2 saat', durum: pi && SURER.includes(pi.durum) ? 'calisiyor' : pi?.durum === 'bekliyor' ? 'onay' : ikisi(gonderildi) || piBitti || dolBitti ? 'tamam' : pi?.durum === 'hata' ? 'hata' : 'yapilmadi', not: pi?.durum === 'hata' ? 'Yarım kaldı; yeniden başlatınca bitenler atlanır' : null, is: pi && ['calisiyor', 'onay', 'bekliyor', 'hata'].includes(pi.durum) ? pi.id : null, kilit: pi && (SURER.includes(pi.durum) || pi.durum === 'bekliyor') ? null : secildi ? gec : 'Önce seçimleri tamamla' },
    elleYap(zin('kur', 'Kurulumu başlat', 'Firebase, Google Cloud, Apple kimliği, imza anahtarı ve ilk Android paketi. Tek onayla araç yapar.', kurBitti, null, secildi ? null : 'Önce seçimleri tamamla', h?.eksik ? `${h.eksik} eksik var. Kurulumu yine de başlatabilirsin; mağazaya bir şey gitmez.` : null)),
    ...kil('once'),
    elleYap(zin('doldur', 'Mağazayı doldur ve paketleri al', 'Metinler, görseller, ürünler, başarımlar ve iki platformun asıl paketi. Tek onayla araç yapar.', dolBitti, null, gec ?? (kurBitti ? null : 'Önce kurulum bitsin'), null)),
    ...(ios && sonArsiv(oyun) && !gonderildi.apple && magaza.apple?.build && Number(magaza.apple.build.numara) < sonArsiv(oyun).build ? [{ id: 'iosyukle', tur: 'is', is_: 'iosyukle', ad: 'Alınmış iPhone paketini yükle', aciklama: `Build ${sonArsiv(oyun).build} bilgisayarında hazır ama App Store Connect’te yok. Yeniden derlemeden yüklenir.`, durum: 'istege', sure: '10 dk' }] : []),
    ...kil('sonra'), ...kil('gonder'),
    { id: 'prova', tur: 'is', is_: 'prova', ad: 'Prova yap: mağazalar kabul eder mi?', aciklama: 'Göndermeden önce iki mağazaya bakar, takılacağı yeri söyler. Hiçbir şey göndermez.', sure: '2 dk', durum: 'istege', not: prv ? `${prv.engel ? `${prv.engel} engel bulundu` : 'Engel yok'}${prv.sende ? `, ${prv.sende} iş sana bakıyor` : ''}` : null },
    zin('gonder', 'İncelemeye gönder', 'İki mağazaya birden ya da seçtiğine gönderir. Onaylandığında oyunu yayına sen alırsın.', ikisi(gonderildi), 'Gönderildi', gec ?? ((ios && !magaza.apple?.build) || (android && !p?.kanallar?.length) ? 'Önce paketler alınıp mağazaya yüklensin' : dolBitti || son.some(i => i.tur === 'zincir' && i.secenek?.asama === 'doldur' && i.durum === 'bitti') ? null : 'Önce mağaza sayfası dolsun'), kilavuz.filter(g => ['once', 'sonra', 'gonder'].includes(g.yer) && !g.tamam && !g.istege).length ? `Senin yapacağın ${kilavuz.filter(g => ['once', 'sonra', 'gonder'].includes(g.yer) && !g.tamam && !g.istege).length} iş duruyor.` : null),
  ];
  // Gönderdikten sonra hata bulunursa ya da mağaza reddederse: tek onayla yeni paket, geri çekme ve yeniden gönderme.
  if ((gonderildi.apple || gonderildi.play || kirmizi) && !ikisi(yayinda)) { const x = zin('yeniden', 'Düzelt ve yeniden gönder', 'Gönderdikten sonra hata bulduysan ya da mağaza reddettiyse: yeni paketleri alır, eski gönderimi geri çeker, yenisini yollar.', false, null, gec, null); yayinla.push(['calisiyor', 'onay', 'hata'].includes(x.durum) ? x : { ...x, durum: 'istege' }); }
  // Mağazaya gönderilmiş oyunda, öncesindeki elle yapılan işler yapılmış demektir.
  if (ikisi(gonderildi)) for (const a of [...hazirla, ...kontrol]) if (['hazirla', 'vitrin', 'hazir'].includes(a.id) && a.durum === 'yapilmadi') Object.assign(a, { durum: 'tamam', not: 'İncelemeye gönderildi', kilit: null });
  if (ikisi(gonderildi)) for (const a of yayinla) if (a.tur === 'kilavuz' && a.durum === 'yapilmadi') Object.assign(a, { durum: 'tamam', not: 'İncelemeye gönderildiği için tamam sayıldı' });
  if (yayinda.apple || yayinda.play || ikisi(gonderildi)) for (const a of sec) if (a.tur === 'kilavuz' && a.durum === 'yapilmadi' && (a.id.includes('play') || a.id.includes('google') ? gonderildi.play || yayinda.play : a.id.includes('apple') || a.id.includes('sertifika') ? gonderildi.apple || yayinda.apple : false)) Object.assign(a, { durum: 'tamam', not: 'Mağazada oyunun olduğu için tamam sayıldı' });
  if (tur) for (const a of [...sec, ...hazirla, ...yayinla]) if (a.tur === 'kilavuz' && a.durum === 'yapilmadi' && a.id !== 'telefon-deneme') Object.assign(a, { durum: 'tamam', not: 'Önceki sürümde yapıldı' });
  for (const a of [...hazirla, ...yayinla]) if (a.durum === 'tamam') delete a.elle;
  // 5 Yayından sonra
  const sonra = [
    k === 'PENDING_DEVELOPER_RELEASE' && { id: 'appleyayinla', tur: 'is', is_: 'appleyayinla', ad: 'App Store’da yayınla', aciklama: `${magaza.apple.surum} onaylandı. Bu düğme oyunu herkese açar; ne zaman basacağın sana kalmış.`, durum: 'hazir', sure: '1 dk' },
    ...kil('yayin').map(g => g.id === 'play-yayinla' && g.durum !== 'tamam' ? { ...g, durum: 'hazir' } : g),
    p?.kanallar?.length && { id: 'playkademe', tur: 'is', is_: 'playkademe', ad: 'Google Play dağıtım oranı', aciklama: 'Güncellemeyi önce oyuncuların bir bölümüne açtıysan oranı buradan artırırsın.', durum: 'istege' },
    (yayinda.apple || yayinda.play) && { id: 'yorumlar', tur: 'yorumlar', ad: 'Yorumları oku ve cevapla', aciklama: 'İki mağazanın son yorumları tek yerde.', durum: 'istege' },
    (yayinda.apple || yayinda.play || ikisi(gonderildi)) && { id: 'guncelleme', tur: 'guncelleme', ad: 'Yeni sürüm çıkar', aciklama: 'Sürüm numarasını yaz, yenilikleri gir, paketleri al ve gönder.', durum: 'istege' },
  ].filter(Boolean);

  const icerik = { sec, hazirla, kontrol, yayinla, sonra }, bolumler = BOLUM.map(([id, ad, alt]) => { const l = icerik[id], z = l.filter(a => !a.elle && !['istege', 'hazir'].includes(a.durum)), t = z.filter(a => a.durum === 'tamam').length; return { id, ad, alt, isler: l, toplam: z.length, tamam: t, durum: l.some(a => ['calisiyor', 'onay'].includes(a.durum)) ? 'suruyor' : z.length && t === z.length ? 'tamam' : t ? 'yarim' : 'bos' }; });
  return { oyun: { id: oyun.id, ad: oyun.ad, kimlik: oyun.kimlik, klasor: ev(oyun.klasor) }, secildi, unityAcik: existsSync(join(ev(oyun.klasor), 'Temp/UnityLockfile')), platform: secim.platform, surumTuru: tur, surum: secim.proje?.surum ?? null, motor: secim.proje?.motor ?? null, magaza, bolumler, simdi: simdiYap(), hazir: h && { eksik: h.eksik, dikkat: h.dikkat, tamam: h.tamam }, gonderildi, yayinda };

  function simdiYap() {
    const bolumu = id => bolumler.find(b => b.isler.some(a => a.id === id))?.id, yap = (a, x = {}) => ({ tur: 'adim', bolum: bolumu(a.id), adim: a, ...x }), elle = [...yayinla, ...hazirla].find(a => a.tur === 'kilavuz' && a.durum === 'yapilmadi' && !a.elle);
    const suren = son.find(i => SURER.includes(i.durum)); if (suren) return { tur: 'is', is: suren.id, bolum: suren.tur === 'hazirla' ? 'hazirla' : 'yayinla', buArada: elle && elle.id !== 'telefon-deneme' ? elle : null };
    const bekleyen = son.find(i => i.durum === 'bekliyor'); if (bekleyen) return { tur: 'is', is: bekleyen.id, bolum: 'yayinla' };
    const ilk = son.find(i => !['iptal'].includes(i.durum)); if (ilk?.durum === 'hata' && !y['gorulen-' + ilk.id] && Date.now() - Date.parse(ilk.bitis ?? ilk.zaman) < 6048e5) return { tur: 'is', is: ilk.id, bolum: ilk.tur === 'hazirla' ? 'hazirla' : 'yayinla', aciklama: hataAcikla(ilk.hata) };
    if (!secildi) { if (yayinda.apple || yayinda.play || gonderildi.apple || gonderildi.play) return { tur: 'yayinda', baslik: yayinda.apple || yayinda.play ? 'Bu oyun yayında' : 'Bu oyun mağazaya gönderilmiş', metin: 'Şu an yapman gereken bir şey yok. Panelden güncelleme çıkarmak ya da eksiklerini görmek istersen seçimlerden başla.', adim: sec[0], bolum: 'sec' }; return yap(sec[0]); }
    const red = [ios && magaza.apple?.tur === 'hata' && !magaza.apple.hata && 'Apple', android && p?.tur === 'hata' && !p.hata && 'Google'].filter(Boolean); if (red.length) return { tur: 'red', baslik: `${red.join(' ve ')} reddetti`, metin: 'Olağan bir şey; çoğu oyun ilk seferde bir kez geri döner. Mağazadaki mesajı kopyala, buraya yapıştır; ne düzeleceğini adım adım göstereyim.', adres: red[0] === 'Apple' ? magaza.apple.adres : 'https://play.google.com/console' };
    if (ikisi(gonderildi)) {
      const izin = [...hazirla].find(a => ['admob-izin'].includes(a.id) && a.durum === 'yapilmadi'); if (izin) return yap(izin);
      if (!ikisi(yayinda)) { const hzr = [k === 'PENDING_DEVELOPER_RELEASE' && 'App Store', uretim?.kod === 'APPROVED_NOT_PUBLISHED' && 'Google Play'].filter(Boolean), bek = [ios && ['WAITING_FOR_REVIEW', 'IN_REVIEW'].includes(k) && 'Apple', android && uretim?.kod === 'IN_REVIEW' && 'Google'].filter(Boolean); return { tur: 'bekle', baslik: bek.length ? `${bek.join(' ve ')} inceliyor` : 'Onaylandı, sıra sende', metin: [bek.length && 'Şu an yapman gereken bir şey yok; genelde 1-3 gün sürer.', hzr.length && `${hzr.join(' ve ')} onayladı. Oyun sen yayınlayana kadar bekler; ne zaman istersen “Yayından sonra” bölümünden açarsın.`].filter(Boolean).join(' '), bolum: 'sonra' }; }
      const kalan = sonra.find(a => a.durum === 'yapilmadi'); if (kalan) return yap(kalan); return { tur: 'bitti', baslik: 'Oyun yayında', metin: 'Yorumları okuyabilir ya da yeni sürüm hazırlayabilirsin.', bolum: 'sonra' };
    }
    for (const b of bolumler) for (const a of b.isler) if (!a.elle && !a.kilit && ['yapilmadi', 'hata', 'onay'].includes(a.durum)) return yap(a);
    const kilitli = bolumler.flatMap(b => b.isler).find(a => !a.elle && a.kilit && a.durum === 'yapilmadi'); return kilitli ? yap(kilitli) : { tur: 'bitti', baslik: 'Hepsi tamam', metin: '' };
  }
}
export const asamaAdi = a => ASAMA[a]?.ad;
