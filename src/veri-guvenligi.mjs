// Play Console'un "Veri güvenliği" CSV'si. Yalnızca üçüncü sütunu ("Response value") doldurur; kimlikler, sıra ve etiketler şablondan gelir.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { KOK, ayarlar } from './ortak.mjs';

export function ayristir(metin) {
  const satirlar = []; let satir = [], alan = '', tirnak = false;
  metin = metin.replace(/^\uFEFF/, '');
  for (let i = 0; i < metin.length; i++) {
    const c = metin[i];
    if (tirnak) { if (c !== '"') alan += c; else if (metin[i + 1] === '"') { alan += '"'; i++; } else tirnak = false; }
    else if (c === '"') tirnak = true;
    else if (c === ',') { satir.push(alan); alan = ''; }
    else if (c === '\n') { satir.push(alan); satirlar.push(satir); satir = []; alan = ''; }
    else if (c !== '\r') alan += c;
  }
  if (alan || satir.length) { satir.push(alan); satirlar.push(satir); }
  if (satirlar[0]?.length !== 5 || !/Question ID/.test(satirlar[0][0])) throw new Error('Bu dosya Play Console veri güvenliği CSV’si değil.');
  return satirlar;
}
const birlestir = satirlar => satirlar.map(s => s.map(a => /[",\r\n]/.test(a) ? `"${a.replace(/"/g, '""')}"` : a).join(',')).join('\r\n') + '\r\n';

const REKLAM = ['PSL_ANALYTICS', 'PSL_FRAUD_PREVENTION_SECURITY', 'PSL_ADVERTISING'];
const HESAP = { sifre: 'PSL_ACM_USER_ID_PASSWORD', diger_dogrulama: 'PSL_ACM_USER_ID_OTHER_AUTH', sifre_ve_diger: 'PSL_ACM_USER_ID_PASSWORD_OTHER_AUTH', oauth: 'PSL_ACM_OAUTH', diger: 'PSL_ACM_OTHER' };

/** Hangi veri, neden, paylaşılıyor mu, isteğe bağlı mı. Birden çok kaynak aynı veriyi alıyorsa en geniş beyan kalır. */
export function beyanlar(oyun) {
  const o = oyun.ozellikler, hepsi = new Map();
  const ekle = (tur, neden, { toplama = [], paylasma = [], zorunlu = false, gecici = false }) => {
    const b = hepsi.get(tur) ?? { tur, toplama: new Set(), paylasma: new Set(), zorunlu: false, gecici: true, nedenler: [] };
    toplama.forEach(x => b.toplama.add(x)); paylasma.forEach(x => b.paylasma.add(x));
    b.zorunlu ||= zorunlu; b.gecici &&= gecici; b.nedenler.push(neden); hepsi.set(tur, b);
  };
  if (o.reklam) for (const tur of ['PSL_APPROX_LOCATION', 'PSL_CRASH_LOGS', 'PSL_PERFORMANCE_DIAGNOSTICS', 'PSL_USER_INTERACTION', 'PSL_DEVICE_ID']) ekle(tur, 'AdMob', { toplama: REKLAM, paylasma: REKLAM, zorunlu: true });
  if (o.analiz) for (const tur of ['PSL_APPROX_LOCATION', 'PSL_USER_INTERACTION', 'PSL_DEVICE_ID']) ekle(tur, 'Firebase Analytics', { toplama: ['PSL_ANALYTICS'], zorunlu: Boolean(o.izinsizAnaliz) });
  if (o.cokme) for (const tur of ['PSL_CRASH_LOGS', 'PSL_PERFORMANCE_DIAGNOSTICS', 'PSL_DEVICE_ID']) ekle(tur, 'Crashlytics', { toplama: ['PSL_ANALYTICS'] });
  if (o.push) ekle('PSL_DEVICE_ID', 'Push bildirim', { toplama: ['PSL_DEVELOPER_COMMUNICATIONS'] });
  if (o.satinAlma) ekle('PSL_PURCHASE_HISTORY', 'Satın alma', { toplama: ['PSL_APP_FUNCTIONALITY', ...(o.analiz ? ['PSL_ANALYTICS'] : [])] });
  if (o.siralama) {
    ekle('PSL_USER_ACCOUNT', 'Play Games', { toplama: ['PSL_APP_FUNCTIONALITY'] });
    ekle('PSL_OTHER_APP_ACTIVITY', 'Play Games', { toplama: ['PSL_APP_FUNCTIONALITY', ...(o.analiz ? ['PSL_ANALYTICS'] : [])] });
  }
  if (o.hesap) ekle('PSL_USER_ACCOUNT', 'Oyuncu hesabı', { toplama: ['PSL_APP_FUNCTIONALITY', 'PSL_ACCOUNT_MANAGEMENT'], zorunlu: Boolean(oyun.hesap?.zorunlu) });
  for (const e of oyun.ekVeriler ?? []) ekle(e.tur, e.neden ?? 'Oyunun kendisi', { toplama: e.toplama ?? [], paylasma: e.paylasma ?? [], zorunlu: Boolean(e.zorunlu), gecici: Boolean(e.gecici) });
  return [...hepsi.values()];
}

export function cevaplar(oyun) {
  const o = oyun.ozellikler, b = beyanlar(oyun), c = new Map(), site = ayarlar().site;
  const koy = (soru, cevap, deger) => c.set(soru + '|' + cevap, String(deger));
  koy('PSL_DATA_COLLECTION_COLLECTS_PERSONAL_DATA', '', b.length > 0);
  if (!b.length) return c;
  koy('PSL_DATA_COLLECTION_ENCRYPTED_IN_TRANSIT', '', oyun.sifreliAktarim !== false);
  if (o.hesap) {
    const y = oyun.hesap?.yontemler ?? [];
    if (!y.length) throw new Error('Oyunda hesap var ama oyun.json içinde hesap.yontemler boş.');
    for (const x of y) { if (!HESAP[x]) throw new Error(`Hesap yöntemi tanınmıyor: ${x}`); koy('PSL_SUPPORTED_ACCOUNT_CREATION_METHODS', HESAP[x], true); }
    if (y.includes('diger')) koy('PSL_ACM_SPECIFY', '', oyun.hesap.aciklama ?? '');
    if (!oyun.hesap?.silmeAdresi) throw new Error('Oyunda hesap var ama hesap silme adresi yok (hesap.silmeAdresi).');
    koy('PSL_ACCOUNT_DELETION_URL', '', oyun.hesap.silmeAdresi);
  } else koy('PSL_SUPPORTED_ACCOUNT_CREATION_METHODS', 'PSL_ACM_NONE', true);
  koy('PSL_SUPPORT_DATA_DELETION_BY_USER', 'DATA_DELETION_YES', true);
  koy('PSL_DATA_DELETION_URL', '', oyun.veriSilmeAdresi ?? `${site}/${oyun.slug}/privacy`);
  if (!o.hesap) koy('PSL_HAS_OUTSIDE_APP_ACCOUNTS', '', Boolean(o.siralama));
  if (!o.hesap && o.siralama) {
    koy('PSL_OUTSIDE_APP_ACCOUNT_TYPES', 'PSL_OUTSIDE_APP_ACCOUNT_TYPE_OTHER', true);
    koy('PSL_OUTSIDE_APP_ACCOUNT_TYPE_SPECIFY', '', 'Google Play Games (optional leaderboards and achievements)');
  }
  for (const v of b) {
    const s = `PSL_DATA_USAGE_RESPONSES:${v.tur}:`;
    koy('*', v.tur, true);
    if (v.toplama.size) koy(s + 'PSL_DATA_USAGE_COLLECTION_AND_SHARING', 'PSL_DATA_USAGE_ONLY_COLLECTED', true);
    if (v.paylasma.size) koy(s + 'PSL_DATA_USAGE_COLLECTION_AND_SHARING', 'PSL_DATA_USAGE_ONLY_SHARED', true);
    if (v.toplama.size) {
      koy(s + 'PSL_DATA_USAGE_EPHEMERAL', '', v.gecici);
      koy(s + 'DATA_USAGE_USER_CONTROL', v.zorunlu ? 'PSL_DATA_USAGE_USER_CONTROL_REQUIRED' : 'PSL_DATA_USAGE_USER_CONTROL_OPTIONAL', true);
    }
    v.toplama.forEach(a => koy(s + 'DATA_USAGE_COLLECTION_PURPOSE', a, true));
    v.paylasma.forEach(a => koy(s + 'DATA_USAGE_SHARING_PURPOSE', a, true));
  }
  return c;
}

/** Projede Play Console'dan indirilmiş güncel şablon varsa o kullanılır; Google soru ekleyebilir. */
export function sablonOku(paket) {
  const kendi = paket && join(paket, 'veri-guvenligi-sablon.csv');
  return ayristir(readFileSync(kendi && existsSync(kendi) ? kendi : join(KOK, 'sablonlar', 'veri-guvenligi.csv'), 'utf8'));
}

export function csvUret(oyun, sablon = sablonOku()) {
  const c = cevaplar(oyun), kullanilan = new Set();
  const satirlar = sablon.map((s, i) => {
    if (!i) return s;
    let anahtar = s[0] + '|' + s[1];
    if (/^PSL_DATA_TYPES_/.test(s[0])) anahtar = '*|' + s[1];
    if (c.has(anahtar)) kullanilan.add(anahtar);
    return [s[0], s[1], c.get(anahtar) ?? '', s[3], s[4]];
  });
  const acikta = [...c.keys()].filter(k => !kullanilan.has(k));
  if (acikta.length) throw new Error('Şablonda karşılığı olmayan cevap: ' + acikta.join(', '));
  return birlestir(satirlar);
}

/** 782 satır yerine okunur özet. Adlar CSV'nin kendi Türkçe etiketlerinden gelir. */
export function ozet(csv) {
  const satirlar = ayristir(csv).slice(1), son = s => s.split('/').at(-1);
  const turler = satirlar.filter(s => /^PSL_DATA_TYPES_/.test(s[0]) && /^true$/i.test(s[2]));
  return turler.map(t => {
    const ilgili = satirlar.filter(s => s[0].startsWith(`PSL_DATA_USAGE_RESPONSES:${t[1]}:`) && s[2]);
    const var_ = c => ilgili.some(s => s[1] === c);
    const amac = k => ilgili.filter(s => s[0].endsWith(k)).map(s => son(s[4]));
    return { tur: t[1], ad: son(t[4]), toplaniyor: var_('PSL_DATA_USAGE_ONLY_COLLECTED'), paylasiliyor: var_('PSL_DATA_USAGE_ONLY_SHARED'), istegeBagli: var_('PSL_DATA_USAGE_USER_CONTROL_OPTIONAL'), toplama: amac('COLLECTION_PURPOSE'), paylasma: amac('SHARING_PURPOSE') };
  });
}
export function fark(eski, yeni) {
  const a = new Map(ayristir(eski).slice(1).map(s => [s[0] + '|' + s[1], s]));
  return ayristir(yeni).slice(1).filter(s => (a.get(s[0] + '|' + s[1])?.[2] ?? '').toLowerCase() !== s[2].toLowerCase()).map(s => ({ soru: s[4], eski: a.get(s[0] + '|' + s[1])?.[2] ?? '', yeni: s[2] }));
}
