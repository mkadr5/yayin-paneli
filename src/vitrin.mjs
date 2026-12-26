// Mağaza önizlemesi: App Store ve Google Play sayfasının, yüklenecek dosyalarla ve seçilen dilde nasıl görüneceği.
// Metinler yerinde düzeltilir, görseller sürüklenip bırakılır; ikisi de mağaza kuralına uymuyorsa kaydedilmez.
import { existsSync, readFileSync, readdirSync, renameSync, rmSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { basename, extname, join } from 'node:path';
import { VERI, ayarlar, kaydet, okuVarsa, paketYolu, yaz } from './ortak.mjs';
import { KURAL, gorselHatasi, pngBilgi } from './kontrol.mjs';
import { TANINAN } from './diller.mjs';
import { komut } from './komut.mjs';
import { yapilanlar, yapildiYaz } from './yapildi.mjs';
import { sonOyun } from './secim.mjs';

const RESIM = /\.(png|jpe?g)$/i, KLASOR = ['apple-iphone', 'apple-ipad', 'google-telefon', 'google-tablet'], TEK = ['google-ikon.png', 'google-one-cikan.png', 'satin-alma.png', 'apple-vitrin/apple-header.png', 'apple-vitrin/apple-search.png'];
// Sıra: al, uygulama içi satın alma, puan, yaş, kategori, geliştirici, dil, boyut, yenilikler, önizleme, hakkında, daha fazla, bilgi, gizlilik, yükle, reklam içerir, uygulama içi (Play), indirme, veri güvenliği, düzenle/diğer
const ETIKET = {
  en: ['Get', 'In-App Purchases', 'Ratings', 'Age', 'Category', 'Developer', 'Language', 'Size', 'What’s New', 'Preview', 'About this game', 'more', 'Information', 'App Privacy', 'Install', 'Contains ads', 'In-app purchases', 'Downloads', 'Data safety', 'Version'],
  tr: ['Al', 'Uygulama İçi Satın Alımlar', 'Puanlar', 'Yaş', 'Kategori', 'Geliştirici', 'Dil', 'Boyut', 'Yenilikler', 'Önizleme', 'Bu oyun hakkında', 'devamı', 'Bilgi', 'Uygulama Gizliliği', 'Yükle', 'Reklam içerir', 'Uygulama içi satın alma', 'İndirme', 'Veri güvenliği', 'Sürüm'],
  de: ['Laden', 'In-App-Käufe', 'Bewertungen', 'Alter', 'Kategorie', 'Entwickler', 'Sprache', 'Größe', 'Neue Funktionen', 'Vorschau', 'Über dieses Spiel', 'mehr', 'Informationen', 'App-Datenschutz', 'Installieren', 'Enthält Werbung', 'In-App-Käufe', 'Downloads', 'Datensicherheit', 'Version'],
  fr: ['Obtenir', 'Achats intégrés', 'Notes', 'Âge', 'Catégorie', 'Développeur', 'Langue', 'Taille', 'Nouveautés', 'Aperçu', 'À propos de ce jeu', 'plus', 'Informations', 'Confidentialité de l’app', 'Installer', 'Contient des annonces', 'Achats via l’application', 'Téléchargements', 'Sécurité des données', 'Version'],
  es: ['Obtener', 'Compras dentro de la app', 'Valoraciones', 'Edad', 'Categoría', 'Desarrollador', 'Idioma', 'Tamaño', 'Novedades', 'Vista previa', 'Acerca de este juego', 'más', 'Información', 'Privacidad de la app', 'Instalar', 'Contiene anuncios', 'Compras en la aplicación', 'Descargas', 'Seguridad de los datos', 'Versión'],
  it: ['Ottieni', 'Acquisti in‑app', 'Valutazioni', 'Età', 'Categoria', 'Sviluppatore', 'Lingua', 'Dimensioni', 'Novità', 'Anteprima', 'Informazioni su questo gioco', 'altro', 'Informazioni', 'Privacy dell’app', 'Installa', 'Contiene annunci', 'Acquisti in-app', 'Download', 'Sicurezza dei dati', 'Versione'],
  pt: ['Obter', 'Compras dentro do app', 'Avaliações', 'Idade', 'Categoria', 'Desenvolvedor', 'Idioma', 'Tamanho', 'Novidades', 'Pré‑visualização', 'Sobre este jogo', 'mais', 'Informações', 'Privacidade do app', 'Instalar', 'Contém anúncios', 'Compras no app', 'Downloads', 'Segurança dos dados', 'Versão'],
  ru: ['Загрузить', 'Встроенные покупки', 'Оценки', 'Возраст', 'Категория', 'Разработчик', 'Язык', 'Размер', 'Что нового', 'Предпросмотр', 'Об этой игре', 'ещё', 'Информация', 'Конфиденциальность приложения', 'Установить', 'Есть реклама', 'Покупки в приложении', 'Скачивания', 'Безопасность данных', 'Версия'],
  ja: ['入手', 'アプリ内課金', '評価', '年齢', 'カテゴリ', 'デベロッパ', '言語', 'サイズ', '新機能', 'プレビュー', 'このゲームについて', 'さらに表示', '情報', 'アプリのプライバシー', 'インストール', '広告を含む', 'アプリ内購入', 'ダウンロード', 'データ セーフティ', 'バージョン'],
  ko: ['받기', '앱 내 구입', '평가', '연령', '카테고리', '개발자', '언어', '크기', '새로운 기능', '미리보기', '게임 정보', '더 보기', '정보', '앱이 수집하는 개인정보', '설치', '광고 포함', '인앱 구매', '다운로드', '데이터 보안', '버전'],
  ar: ['تنزيل', 'عمليات شراء داخل التطبيق', 'التقييمات', 'العمر', 'الفئة', 'المطور', 'اللغة', 'الحجم', 'ما الجديد', 'معاينة', 'حول هذه اللعبة', 'المزيد', 'معلومات', 'خصوصية التطبيق', 'تثبيت', 'يحتوي على إعلانات', 'عمليات شراء داخل التطبيق', 'عمليات التنزيل', 'أمان البيانات', 'الإصدار'],
  'zh-Hans': ['获取', 'App 内购买项目', '评分', '年龄', '类别', '开发者', '语言', '大小', '新功能', '预览', '关于此游戏', '更多', '信息', 'App 隐私', '安装', '包含广告', '应用内购商品', '次下载', '数据安全', '版本'],
  'zh-Hant': ['取得', 'App 內購買', '評分', '年齡', '類別', '開發者', '語言', '大小', '新功能', '預覽', '關於這個遊戲', '更多', '資訊', 'App 隱私權', '安裝', '含廣告內容', '應用程式內購', '次下載', '資料安全性', '版本'],
  nl: ['Download', 'In-app-aankopen', 'Beoordelingen', 'Leeftijd', 'Categorie', 'Ontwikkelaar', 'Taal', 'Grootte', 'Wat is er nieuw', 'Voorvertoning', 'Over deze game', 'meer', 'Informatie', 'App-privacy', 'Installeren', 'Bevat advertenties', 'In-app-aankopen', 'Downloads', 'Gegevensveiligheid', 'Versie'],
  pl: ['Pobierz', 'Zakupy w aplikacji', 'Oceny', 'Wiek', 'Kategoria', 'Deweloper', 'Język', 'Rozmiar', 'Co nowego', 'Podgląd', 'O tej grze', 'więcej', 'Informacje', 'Prywatność aplikacji', 'Zainstaluj', 'Zawiera reklamy', 'Zakupy w aplikacji', 'Pobrania', 'Bezpieczeństwo danych', 'Wersja'],
  id: ['Dapatkan', 'Pembelian Dalam App', 'Penilaian', 'Usia', 'Kategori', 'Pengembang', 'Bahasa', 'Ukuran', 'Yang Baru', 'Pratinjau', 'Tentang game ini', 'lainnya', 'Informasi', 'Privasi App', 'Instal', 'Berisi iklan', 'Pembelian dalam aplikasi', 'Download', 'Keamanan data', 'Versi'],
  hi: ['पाएँ', 'इन-ऐप ख़रीदारी', 'रेटिंग', 'उम्र', 'श्रेणी', 'डेवलपर', 'भाषा', 'आकार', 'नया क्या है', 'प्रीव्यू', 'इस गेम के बारे में जानकारी', 'और', 'जानकारी', 'ऐप निजता', 'इंस्टॉल करें', 'विज्ञापन शामिल हैं', 'इन-ऐप्लिकेशन खरीदारी', 'डाउनलोड', 'डेटा की सुरक्षा', 'संस्करण'],
  uk: ['Отримати', 'Покупки в додатку', 'Оцінки', 'Вік', 'Категорія', 'Розробник', 'Мова', 'Розмір', 'Що нового', 'Перегляд', 'Про цю гру', 'більше', 'Інформація', 'Конфіденційність', 'Установити', 'Містить рекламу', 'Покупки в додатку', 'Завантаження', 'Безпека даних', 'Версія'],
  vi: ['Nhận', 'Mua trong ứng dụng', 'Xếp hạng', 'Tuổi', 'Danh mục', 'Nhà phát triển', 'Ngôn ngữ', 'Kích cỡ', 'Có gì mới', 'Xem trước', 'Giới thiệu về trò chơi này', 'thêm', 'Thông tin', 'Quyền riêng tư', 'Cài đặt', 'Chứa quảng cáo', 'Mua hàng trong ứng dụng', 'Lượt tải xuống', 'An toàn dữ liệu', 'Phiên bản'],
  th: ['รับ', 'การซื้อภายในแอป', 'คะแนน', 'อายุ', 'หมวดหมู่', 'ผู้พัฒนา', 'ภาษา', 'ขนาด', 'มีอะไรใหม่', 'ตัวอย่าง', 'เกี่ยวกับเกมนี้', 'เพิ่มเติม', 'ข้อมูล', 'ความเป็นส่วนตัวของแอป', 'ติดตั้ง', 'มีโฆษณา', 'การซื้อในแอป', 'ดาวน์โหลด', 'ความปลอดภัยของข้อมูล', 'เวอร์ชัน'],
  sv: ['Hämta', 'Köp inuti app', 'Betyg', 'Ålder', 'Kategori', 'Utvecklare', 'Språk', 'Storlek', 'Nyheter', 'Förhandsvisning', 'Om det här spelet', 'mer', 'Information', 'Appintegritet', 'Installera', 'Innehåller annonser', 'Köp i appen', 'Nedladdningar', 'Datasäkerhet', 'Version'],
};
const ALAN = ['al', 'iap', 'puan', 'yas', 'kategori', 'gelistirici', 'dil', 'boyut', 'yenilikler', 'onizleme', 'hakkinda', 'daha', 'bilgi', 'gizlilik', 'yukle', 'reklam', 'playIap', 'indirme', 'veri', 'surum'];
const TURLER = 'GAMES,GAMES_PUZZLE,GAMES_WORD,GAMES_CASUAL,GAMES_ACTION,GAMES_ADVENTURE,GAMES_BOARD,GAMES_CARD,GAMES_RACING,GAMES_SPORTS,GAMES_STRATEGY,GAMES_TRIVIA,GAMES_SIMULATION,GAMES_FAMILY'.split(',');
const KATEGORI = Object.fromEntries(Object.entries({
  en: 'Games,Puzzle,Word,Casual,Action,Adventure,Board,Card,Racing,Sports,Strategy,Trivia,Simulation,Family',
  tr: 'Oyunlar,Bulmaca,Kelime,Gündelik,Aksiyon,Macera,Masa,Kart,Yarış,Spor,Strateji,Bilgi,Simülasyon,Aile',
  de: 'Spiele,Puzzle,Wörter,Casual,Action,Abenteuer,Brettspiele,Karten,Rennspiele,Sport,Strategie,Quiz,Simulation,Familie',
  fr: 'Jeux,Réflexion,Lettres,Occasionnels,Action,Aventure,Plateau,Cartes,Course,Sports,Stratégie,Culture générale,Simulation,Famille',
  es: 'Juegos,Puzles,Palabras,Ocasionales,Acción,Aventura,Mesa,Cartas,Carreras,Deportes,Estrategia,Preguntas,Simulación,Familia',
  it: 'Giochi,Puzzle,Parole,Casual,Azione,Avventura,Da tavolo,Carte,Corse,Sport,Strategia,Quiz,Simulazione,Famiglia',
  pt: 'Jogos,Quebra-cabeça,Palavras,Casual,Ação,Aventura,Tabuleiro,Cartas,Corrida,Esportes,Estratégia,Perguntas,Simulação,Família',
  ru: 'Игры,Головоломки,Словесные,Казуальные,Экшен,Приключения,Настольные,Карточные,Гонки,Спорт,Стратегии,Викторины,Симуляторы,Семейные',
  ja: 'ゲーム,パズル,単語,カジュアル,アクション,アドベンチャー,ボード,カード,レース,スポーツ,ストラテジー,トリビア,シミュレーション,ファミリー',
  ko: '게임,퍼즐,단어,캐주얼,액션,어드벤처,보드,카드,레이싱,스포츠,전략,퀴즈,시뮬레이션,가족',
  ar: 'الألعاب,الألغاز,الكلمات,عادية,الحركة,المغامرات,الألواح,الورق,السباقات,الرياضة,الإستراتيجية,المعلومات,المحاكاة,العائلة',
}).map(([d, y]) => [d, Object.fromEntries(y.split(',').map((a, i) => [TURLER[i], a]))]));
const RTL = new Set(['ar']);

const dosyalar = (oyun, goreli) => { const k = paketYolu(oyun, 'gorseller', goreli); if (!existsSync(k)) return []; return readdirSync(k).filter(f => RESIM.test(f)).sort().map(f => bilgi(oyun, `${goreli}/${f}`)); };
const bilgi = (oyun, goreli) => { const y = paketYolu(oyun, 'gorseller', goreli); if (!existsSync(y)) return null; const b = pngBilgi(y), kl = goreli.replace(/^[a-z]{2}(-\w+)?\/(?=apple-|google-)/, ''), kural = KLASOR.find(k => kl.startsWith(k + '/')) ?? kl; return { yol: goreli, ad: basename(goreli), en: b?.en, boy: b?.boy, hata: gorselHatasi(kural, b), v: Math.round(statSync(y).mtimeMs) }; };

export function vitrin(oyun) {
  const b = okuVarsa(paketYolu(oyun, 'oyun.json')); if (!b) return { hazir: false }; const diller = b.diller ?? ['en'], a = ayarlar();
  const gorseller = Object.fromEntries(diller.map(d => [d, Object.fromEntries(KLASOR.map(k => { const ozel = dosyalar(oyun, `${d}/${k}`); return [k, ozel.length ? { ozel: true, liste: ozel } : { ozel: false, liste: dosyalar(oyun, k) }]; }))]));
  const kod = b.kategori?.apple?.find(x => x !== 'GAMES') ?? b.kategori?.apple?.[0], yas = okuVarsa(paketYolu(oyun, 'formlar.json'), {}).appleYas, sayfa = { diller, metin: Object.fromEntries(diller.map(d => [d, okuVarsa(paketYolu(oyun, `metinler/${d}.json`), {})])), gorseller, tek: Object.fromEntries(TEK.map(t => [t, bilgi(oyun, t)])) };
  return { hazir: true, ad: b.ad, magazaAdi: b.magazaAdi, renkler: b.renkler ?? [], gelistirici: a.yayinci, site: a.site, slug: b.slug, tur: b.tur, platform: { ios: b.platform?.ios !== false, android: b.platform?.android !== false }, reklam: Boolean(b.ozellikler?.reklam), satinAlma: Boolean(b.ozellikler?.satinAlma), fiyat: b.fiyat ?? 0, ...sayfa,
    etiket: Object.fromEntries(diller.map(d => [d, { ...Object.fromEntries(ALAN.map((k, i) => [k, (ETIKET[d] ?? ETIKET.en)[i]])), kategoriAdi: (KATEGORI[d] ?? KATEGORI.en)[kod] ?? KATEGORI.en[kod] ?? '', rtl: RTL.has(d) }])),
    urunler: (okuVarsa(paketYolu(oyun, 'urunler.json'), []) ?? []).map(u => ({ id: u.id, tur: u.tur, usd: u.usd, ad: u.ad ?? {}, aciklama: u.aciklama ?? {}, onceki: oncekiFiyat(oyun, u) })), basarimlar: (okuVarsa(paketYolu(oyun, 'oyun-servisleri.json'), {}).basarimlar ?? []).map(x => ({ id: x.id, puan: x.puan, ad: x.ad, aciklama: x.aciklama, gorsel: bilgi(oyun, `basarim/${x.id}.png`) })),
    tablolar: okuVarsa(paketYolu(oyun, 'oyun-servisleri.json'), {}).tablolar ?? [], izinPenceresi: okuVarsa(paketYolu(oyun, 'izin-penceresi.json'))?.tr ?? null,
    gizlilik: okuVarsa(paketYolu(oyun, 'apple-gizlilik.json'))?.turler ?? (okuVarsa(paketYolu(oyun, 'formlar.json'), {}).appleGizlilik ?? []).map(x => ({ ad: x.soru, takip: /Takip: Evet/i.test(x.cevap), bagli: /bağlı: Evet/i.test(x.cevap) })), yasFormu: Boolean(yas), sinir: KURAL.metin, zorunlu: KURAL.zorunluMetin, kural: KURAL.gorsel, onay: yapilanlar(oyun.id)['vitrin-onay']?.not === iz(oyun) };
}
/** Sahibinin baktığı sayfanın özeti; sonradan metin ya da görsel değişirse onay kendiliğinden düşer. */
export function iz(oyun) {
  const h = createHash('sha1'), gez = k => { if (existsSync(k)) for (const e of readdirSync(k, { withFileTypes: true }).sort((x, y) => x.name < y.name ? -1 : 1)) { const y = join(k, e.name); if (e.isDirectory()) { if (!['ham', 'basarim-google'].includes(e.name)) gez(y); } else if (/\.(png|jpe?g|json)$/i.test(e.name)) { const s = statSync(y); h.update(`${e.name}:${s.size}:${/json$/.test(e.name) ? createHash('md5').update(readFileSync(y)).digest('hex') : ''}`); } } };
  gez(paketYolu(oyun, 'metinler')); gez(paketYolu(oyun, 'gorseller')); return h.digest('hex').slice(0, 16);
}
export const vitrinOnayla = (oyun, deger) => { yapildiYaz(oyun.id, 'vitrin-onay', deger, iz(oyun)); return { onay: Boolean(deger) }; };

/** Son oyunundaki aynı adlı ürünün fiyatı: "geçen sefer kaça satmıştım?" sorusunun cevabı. */
let _son = null; const oncekiFiyat = (oyun, u) => { if (_son?.id !== oyun.id || Date.now() - _son.z > 5000) { const s = sonOyun(oyun); _son = { id: oyun.id, z: Date.now(), ad: s?.o.ad, l: s ? okuVarsa(paketYolu(s.o, 'urunler.json'), []) : [] }; } const son = x => String(x).split('.').at(-1), y = _son.l.find(x => son(x.id) === son(u.id)); return y ? { oyun: _son.ad, usd: y.usd } : null; };
export function urunFiyat(oyun, { urun, usd }) {
  const y = paketYolu(oyun, 'urunler.json'), l = okuVarsa(y, []), u = l.find(x => x.id === urun); if (!u) throw new Error('Ürün bulunamadı.'); const n = Math.round(Number(String(usd ?? '').replace(',', '.')) * 100) / 100;
  if (!(n >= 0.29 && n <= 999.99)) throw new Error('Fiyat 0.29 ile 999.99 dolar arasında olmalı. Örnek: 2.99'); const eski = u.usd; u.usd = n; yaz(y, l); kaydet(oyun, 'Ürün fiyatı değişti', `${urun}: $${eski} > $${n}. Mağazaya henüz yazılmadı`); return { usd: n };
}
export function metinYaz(oyun, { dil, magaza, alan, deger }) {
  if (!TANINAN.includes(dil)) throw new Error('Dil tanınmıyor.'); const sinir = KURAL.metin[magaza]?.[alan]; if (!sinir) throw new Error('Alan tanınmıyor.');
  const m = String(deger ?? '').replace(/\r\n/g, '\n').trim(), n = [...m].length; if (n > sinir) throw new Error(`En çok ${sinir} karakter olabilir; şu an ${n}.`);
  if (!m && KURAL.zorunluMetin[magaza].includes(alan)) throw new Error('Bu alan boş bırakılamaz.');
  if (magaza === 'google' && alan === 'ad') { const y = KURAL.googleBasliktaYasak.find(x => ` ${m.toLowerCase()} `.includes(` ${x} `)); if (y) throw new Error(`Google adında “${y}” kabul etmiyor.`); }
  const y = paketYolu(oyun, `metinler/${dil}.json`), v = okuVarsa(y, {}); (v[magaza] ??= {})[alan] = m; yaz(y, v); return { uzunluk: n };
}

const goreliCoz = g => { const p = String(g ?? '').split('/'); if (p.some(x => !x || x.startsWith('.') || /[\\:\0]/.test(x)) || p.length > 3 || !RESIM.test(p.at(-1))) throw new Error('Görsel yolu geçersiz.'); return p.join('/'); };
export function gorselYolu(oyun, goreli) { const y = paketYolu(oyun, 'gorseller', goreliCoz(goreli)); if (!existsSync(y)) throw new Error('Görsel yok.'); return y; }
const TUR = extname;
/** Sürüklenen görseli kurala göre denetleyip yerine koyar. Saydamlık varsa Mac'te kendisi giderir. */
export async function gorselKoy(oyun, { hedef, ad, veri, dil }, calistir = komut) {
  const tek = TEK.includes(hedef) || /^basarim\/[\w.-]+\.png$/.test(hedef), klasor = KLASOR.includes(hedef) ? hedef : null; if (!tek && !klasor) throw new Error('Görselin yeri tanınmıyor.');
  if (dil && !TANINAN.includes(dil)) throw new Error('Dil tanınmıyor.'); if (!veri?.length || veri.length > 25e6) throw new Error('Dosya boş ya da 25 MB’den büyük.');
  const png = veri.toString('latin1', 1, 4) === 'PNG', jpg = veri[0] === 0xff && veri[1] === 0xd8; if (!png && !jpg) throw new Error('Yalnızca PNG ya da JPEG yükleyebilirsin.'); if (tek && !png) throw new Error('Bu görsel PNG olmalı.');
  const gecici = join(VERI, 'gecici', `g-${process.pid}-${Date.now()}.${png ? 'png' : 'jpg'}`); mkdirSync(join(VERI, 'gecici'), { recursive: true }); writeFileSync(gecici, veri);
  try {
    const kural = klasor ?? (hedef.startsWith('basarim/') ? 'basarim' : hedef); let b = pngBilgi(gecici), son = gecici, h = gorselHatasi(kural, b);
    if (h && /saydam/.test(h) && klasor && process.platform === 'darwin') { son = gecici.replace(/png$/, 'jpg'); await calistir('/usr/bin/sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '95', gecici, '--out', son], { sessiz: true, sinir: 60000 }); b = pngBilgi(son); h = gorselHatasi(kural, b); }
    if (h) throw new Error(h.charAt(0).toUpperCase() + h.slice(1));
    let goreli = hedef; if (klasor) { const k = dil ? `${dil}/${klasor}` : klasor, var_ = dosyalar(oyun, k), en = KURAL.gorsel[klasor].enCok; if (var_.length >= en) throw new Error(`En çok ${en} görsel olabilir. Önce birini sil.`); const govde = basename(String(ad ?? 'ekran'), TUR(String(ad ?? ''))).replace(/^\d+[_-]/, '').replace(/[^\w-]+/g, '-').slice(0, 40) || 'ekran'; goreli = `${k}/${String(var_.length + 1).padStart(2, '0')}_${govde}${TUR(son)}`; }
    const y = paketYolu(oyun, 'gorseller', goreli); mkdirSync(join(y, '..'), { recursive: true }); writeFileSync(y, readFileSync(son)); if (son !== gecici) rmSync(son, { force: true }); kaydet(oyun, 'Görsel eklendi', goreli); return bilgi(oyun, goreli);
  } finally { rmSync(gecici, { force: true }); }
}
/** Silinen görsel yok olmaz; .veri/silinen altına taşınır. */
export function gorselSil(oyun, goreli) { const y = gorselYolu(oyun, goreli), h = join(VERI, 'silinen', oyun.id, `${Date.now()}-${basename(y)}`); mkdirSync(join(h, '..'), { recursive: true }); writeFileSync(h, readFileSync(y)); rmSync(y); kaydet(oyun, 'Görsel çıkarıldı', goreli); return { tamam: true }; }
export function gorselSirala(oyun, { klasor, dil, sira }) {
  if (!KLASOR.includes(klasor) || (dil && !TANINAN.includes(dil))) throw new Error('Klasör tanınmıyor.'); const k = paketYolu(oyun, 'gorseller', ...(dil ? [dil] : []), klasor), var_ = readdirSync(k).filter(f => RESIM.test(f)); if (sira.length !== var_.length || sira.some(f => !var_.includes(f))) throw new Error('Liste değişmiş; sayfayı yenile.');
  sira.forEach((f, i) => renameSync(join(k, f), join(k, `__${i}__${f}`))); sira.forEach((f, i) => renameSync(join(k, `__${i}__${f}`), join(k, `${String(i + 1).padStart(2, '0')}_${f.replace(/^\d+[_-]/, '')}`))); return { tamam: true };
}
