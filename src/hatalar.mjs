// Bilinen hataların düz Türkçesi: ne oldu, ne yapmalı. Gerçek mesaj da her zaman yanında gösterilir.
const S = [
  [/service is currently unavailable|HTTP 50[0234]|backend error|internal error encountered/i, 'Google ya da Apple’ın sunucusu şu an cevap vermiyor', ['Sende ya da oyunda sorun yok.', 'Birkaç dakika bekleyip “Kaldığı yerden devam et”e bas.']],
  [/quota exceeded|RATE_LIMIT|HTTP 429/i, 'Kısa sürede çok istek gönderildi', ['15 dakika bekle, sonra yeniden dene.']],
  [/Unity.*açık görünüyor|another Unity instance/i, 'Bu proje Unity’de açık', ['Unity’de projeyi kaydet ve kapat.', 'Sonra yeniden dene.']],
  [/Unity \S+ kurulu değil/i, 'Oyunun kullandığı Unity sürümü bu Mac’te yok', ['Unity Hub > Installs bölümünden mesajdaki sürümü kur.', 'iOS ve Android modüllerini de işaretle.']],
  [/project quota|proje hakkı dolu/i, 'Google hesabında yeni proje açma hakkı dolmuş', ['“Firebase projesi” kutusundan kullanmadığın eski bir projeyi seç.', 'Ya da Google’dan ek hak iste; genelde 2 iş günü sürüyor.']],
  [/dağıtım sertifikası yok|No signing certificate|no valid.*codesign/i, 'iPhone sürümünü imzalayacak sertifika yok', ['Xcode > Settings > Accounts bölümünü aç.', 'Hesabını seç, Manage Certificates’e bas.', '+ işaretinden “Apple Distribution” seç.']],
  [/defined multiple times|Manifest merger failed|Duplicate class/i, 'Android’de aynı parça iki kez eklenmiş', ['Bunu kodda düzeltmek gerekiyor.', '“Düzeltme promptunu kopyala”ya bas, VS Code’da Claude’a yapıştır.'], true],
  [/error CS\d{4}|Compilation failed|Gradle.*failed|derlemesi olmadı/i, 'Oyunun kodu derlenmiyor', ['Bunu kodda düzeltmek gerekiyor.', '“Düzeltme promptunu kopyala”ya bas, VS Code’da Claude’a yapıştır.'], true],
  [/xcodebuild hata verdi/i, 'Xcode derlemeyi bitiremedi', ['Xcode açıksa kapat ve yeniden dene; paket indirirken çakışabiliyor.', 'Yine olursa “Düzeltme promptunu kopyala”ya bas, VS Code’da Claude’a yapıştır.'], true],
  [/yayında olan .* sürümünden büyük değil/i, 'Sürüm numarası eski kalmış', ['“Yayından sonra” bölümünde yeni sürüm numarası gir. Örneğin 1.0.0 yerine 1.0.1.']],
  [/in review|süren bir inceleme var/i, 'Mağaza şu an önceki gönderimini inceliyor', ['İnceleme bitene kadar bekle. Araç, süren incelemen iptal olmasın diye hiçbir şey göndermedi.']],
  [/Onay verilmedi/i, 'Onay penceresi kapatıldı', ['Hiçbir şey değişmedi. Hazır olunca yeniden başlat.']],
  [/usage limit|kullanım (hakkı|sınırı)|hit your.*limit|session limit/i, 'Claude kullanım hakkın doldu', ['Hak yenilenince aynı düğmeye bas; kaldığı yerden sürer.', 'Beklemek istemezsen promptu kopyalayıp başka bir hesapta ya da editörde çalıştır.']],
  [/caller does not have permission|izin vermiyor|HTTP 403|FORBIDDEN/i, 'Aracın bağlandığı hesabın bu oyuna yetkisi yok', ['Kılavuzdaki “Google Play servis hesabı” ya da “App Store Connect anahtarı” adımında yetkileri kontrol et.']],
  [/NOT_AUTHORIZED|HTTP 401|Google girişi olmadı|invalid_grant/i, 'Anahtar kabul edilmedi', ['Ayarlar ekranında anahtar dosyasını ve kimliğini yeniden seç.', 'Mac’in saati yanlışsa düzelt; anahtarlar saate bakar.']],
  [/bağlantısı koptu|ENOTFOUND|ETIMEDOUT|fetch failed|ECONNRESET|network/i, 'İnternet bağlantısı koptu', ['Bağlantını kontrol et, yeniden dene.']],
  [/imza bilgisi yok|key\.properties yok/i, 'Android imza anahtarı bulunamadı', ['Yeni oyunsa “Kur ve yükle” bunu kendisi üretir.', 'Oyun daha önce yayınlandıysa Ayrıntılar bölümünde eski key.properties dosyanı göster. Yeni anahtar üretme; Google kabul etmez.']],
  [/imzasında .* izni yok/, 'iPhone paketinde bir izin eksik', ['Bu izin olmadan özellik çalışmaz ve Apple gönderimi kabul etmez. Paket mağazaya yüklenmedi.', '“Düzeltme promptunu kopyala” ile Claude’a düzelttir, sonra paketi yeniden al.'], 1],
  [/You must provide a value for the attribute|ageRatingDeclaration/i, 'Apple’ın yaş formunda cevabı eksik bir soru var', ['Stüdyo > Form cevapları bölümünde App Store yaş formuna bak; eksik cevap orada yazar.', 'Tamamlayınca “Yeniden dene”ye bas.']],
  [/Contract.*(expired|agreement)|agreements? (is|are) missing|Paid Applications/i, 'Apple’da kabul edilmemiş bir sözleşme var', ['App Store Connect > Business bölümünü aç.', 'Bekleyen sözleşmeyi kabul et; satın alma varsa banka ve vergi bilgisi de tamam olmalı.']],
];
/** Hata düz bir cümleye çevrilir; bilinmiyorsa olduğu gibi kalır. "Senin yapacakların" listesinde ham hata görünmesin. */
export const insanca = m => { const s = S.find(([d]) => d.test(m ?? '')); return s ? `${s[1]}. ${s[2][0]}` : String(m ?? ''); };
export function hataAcikla(mesaj) {
  if (!mesaj) return null; const s = S.find(([d]) => d.test(mesaj));
  return s ? { bilinen: true, baslik: s[1], coz: s[2], kod: Boolean(s[3]) } : { baslik: 'Beklenmeyen bir sorun çıktı', coz: ['Önce bir kez yeniden dene.', 'Yine olursa “Yardım raporunu kopyala”ya bas ve raporu Claude’a yapıştır. İçinde anahtar ya da parola bulunmaz.'], kod: false };
}
