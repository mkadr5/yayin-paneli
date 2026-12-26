# Yayın Paneli

Unity ve Flutter oyununu App Store ve Google Play'e çıkaran, kendi Mac'inde çalışan panel. Ne yapacağını tek tek söyler; yapabildiğini kendisi yapar, yapamadığını adım adım gösterir. Ücretsiz ve açık kaynak.

> **In English:** A local, zero-dependency macOS panel that takes a Unity or Flutter game to the App Store and Google Play: store pages, products, signing, builds, Firebase, AdMob, legal pages and submission. Your keys never leave your Mac. The interface and the legal templates are in Turkish.

- **Seç:** Reklam, satın alma, sıralama, Google ya da Apple girişi, bildirim… İstediğini açarsın. İstemediğin özelliğin adımı hiç görünmez. Reklam birimi sayısı ve türü serbesttir.
- **Hazırla:** Panel seçimlerine göre tek bir prompt yazar. Onu VS Code'daki Claude'a (ya da başka bir yardımcıya) yapıştırırsın. Yapay zekâ yalnızca burada gerekir.
- **Kontrol et:** App Store ve Google Play sayfanı, her dilde, mağazadaki gibi görürsün. Yazıya tıklayıp düzeltir, görseli sürükleyip değiştirirsin. Eksik belge, unutulan ayar varsa listede çıkar.
- **Yayınla:** “Hepsini hazırla” Firebase'i, Google Cloud'u, Apple kimliğini, imzayı, paketleri, mağaza sayfalarını ve ürünleri tek onayla yapar. Google'ın API vermediği işleri istersen Claude Code senin Chrome'unda yapar (Claude aboneliği, Claude Chrome eklentisi ve açık Google oturumları gerekir). İncelemeye göndermek ayrı düğmedir, ayrı onay ister.
- **Yayından sonra:** Yayına alma, yorumlar, yeni sürüm.

Tek başına kalma diye:
- **Prova yap:** Göndermeden önce mağazaların takılacağı yeri söyler.
- **Takıldım:** Ekran görüntünü yapıştırıp sorarsın; bilgisayarındaki Claude Code cevaplar. Kurulu değilse raporu kopyalayıp başka bir yapay zekâya sorabilirsin.
- **Mağaza reddetti:** Mesajı yapıştırırsın, ne düzeleceği adım adım çıkar.
- **Düzelt ve yeniden gönder:** Gönderdikten sonra hata bulursan tek onayla baştan gönderir.

## Kurulum
Mac gerekir. [Node.js](https://nodejs.org) 20.11 ya da üstü kurulu olsun; başka paket gerekmez.

1. Bu sayfadaki yeşil **Code** düğmesinden adresi kopyala, Terminal'e yapıştır:
   ```bash
   git clone <kopyaladığın adres> yayin-paneli
   ```
   Böyle indirirsen Ayarlar'daki “Aracı güncelle” düğmesi çalışır. **Download ZIP** ile de indirebilirsin; o zaman yeni sürümü elle indirirsin.
2. Klasördeki `Paneli-Ac.command` dosyasına çift tıkla. macOS “açılamıyor” derse Sistem Ayarları > Gizlilik ve Güvenlik bölümünde “Yine de Aç”a bas.
3. Açılan sayfada üç adımı izle: bilgisayarını denetle, Ayarlar'ı doldur, oyununun klasörünü seç.

Panel yalnızca kendi bilgisayarından açılır: http://localhost:4747

Daha önce başka bir klasörde kullandıysan ilk ekrandaki “Eski klasörü göster, taşı” düğmesi ayarlarını, oyunlarını ve geçmişini getirir.

## Projene nasıl bağlanır?
Aracı oyununun içine kopyalama; yanında durur, oyununun klasörünü okur. Projede yalnızca şunlar oluşur:

| Dosya | Ne işe yarar |
|---|---|
| `yayin/` | Mağaza metinleri, görseller, ürünler, form cevapları, yasal sayfalar. Oyunla birlikte sürüm kontrolüne koyabilirsin |
| Unity: `Assets/Resources/yayin-kimlikleri.json`<br>Flutter: `lib/yayin_kimlikleri.g.dart` | Reklam birimi, sıralama ve başarım kimlikleri. Araç her paketten önce yazar, oyunun kodu buradan okur |
| Unity: `Assets/Editor/YayinPaneli.cs` | Unity'yi komut satırından derleten küçük betik |

İzlenecek yol:
1. Panelde **Oyun ekle** ile projenin klasörünü seç, seçimleri yap.
2. Panelin yazdığı promptu kopyala, oyununun klasöründe VS Code'daki Claude'a (ya da kullandığın başka bir yapay zekâya) yapıştır. Eksik SDK'ları ekler, metinleri ve görselleri hazırlar.
3. **Kontrol et** yeşile dönünce **Hepsini hazırla**'ya bas.

Kendi build metodun varsa `yayin/build.json` içine yaz: `{ "unity": { "android": "Sinif.Metod", "ios": "Sinif.Metod" } }`. Örnek dosyalar: `ornek/yayin`.

### Claude Code'a bağlamak (isteğe bağlı)
Ayarlar'da “Claude Code'a bağla”ya bas. Claude, panelin denetimini kendisi çalıştırabilir.

Araçlar: `hazirlik`, `kontrol_et`, `yasal_hazirla`, `durum`, `oyun_ekle`, `build_al`, `is_iste`, `is_durumu`. Claude mağazaya yazan bir işi isteyebilir ama onaylayamaz.

## Güvenlik
- “Hepsini hazırla” onayı yalnızca o çalıştırmanın belleğinde durur, en çok 12 saat sürer, başka oyunda geçmez. İncelemeye gönderme, yayınlama ve silme bu onayın dışındadır. Onaydan sonra metin ya da görsel değişirse Stüdyo'da yeniden bakman istenir.
- “Takıldım”daki Claude yalnızca okur: komut çalıştıramaz, dosya değiştiremez, oyunun klasörü ve aracın kodu dışına bakamaz.
- Chrome'daki Claude yalnızca Google konsollarında çalışır; terminali, dosya yazması ve sayfada kod çalıştırması kapalıdır. Parola, doğrulama kodu, ödeme ya da sözleşme ekranında durur. Apple, sitesinde otomatik araca izin vermediği için orada kullanılmaz.
- Mağazaya yazan her işte önce liste çıkar, sonra macOS'in kendi penceresi açılır (Touch ID ya da Mac parolası). Onaylamazsan hiçbir şey yazılmaz. Listede görmediğin yeni bir değişiklik çıkarsa araç durur ve yeniden sorar.
- Anahtar dosyaların yerinden kıpırdamaz. `ayarlar.json` içine yalnızca yolları yazılır; içerikleri ekrana, günlüğe ya da rapora girmez.
- Panelden çalıştırılan Claude anahtar klasörlerini okuyamaz, proje dışına yazamaz, commit atamaz, mağazaya iş gönderemez.
- `ayarlar.json`, `oyunlar.json` ve `.veri/` depoya girmez.

## Senin yapacağın işler
Apple ve Google bazı işleri araçlara kapalı tutuyor. Panel bunların her birinde sayfayı açar, basılacak yeri çizer, yazılacak değerleri kopyalatır:
hesap açma, App Store Connect ve Play Console'da oyunun ilk kaydı, ilk Android paketi, AdMob uygulaması ve izin mesajı, Firebase'de istatistik ve giriş yöntemleri, Google izin ekranı, Play Oyun Hizmetleri, App Store gizlilik cevapları, Google Play formları, telefonda deneme.

## Gerekenler
| Ne için | Program |
|---|---|
| iPhone paketi | Xcode ve "Apple Distribution" sertifikası |
| Unity oyunu | Projenin Unity sürümü, iOS ve Android modülleriyle. Paket alınırken Unity kapalı olmalı |
| Flutter oyunu | `flutter`, `android/key.properties` |
| Firebase | `npm install -g firebase-tools`, sonra `firebase login` |
| Google Cloud (isteğe bağlı) | `gcloud`; yoksa kılavuz elle yaptırır |

Panelde "Bilgisayarımı denetle" hepsine bakar, eksikse nasıl kurulacağını yazar.

## Bilinmesi gerekenler
- Yasal metinler bir hukukçunun onayı yerine geçmez. Türkiye'de yerleşik bireysel geliştiriciye göre yazılmıştır; durumun farklıysa `sablonlar/yasal` ve `sablonlar/yasal-genel` klasörlerini kendine uyarla.
- Mağazaların ekranları ve soruları değişebilir. Kılavuz çizimi eskiyse “Takıldım”a ekran görüntünü yapıştır.
- Google veri güvenliği formuna soru eklerse Play Console'dan yeni CSV'yi indir, projeye `yayin/veri-guvenligi-sablon.csv` adıyla koy.

## Değiştirmek istersen
| Neyi | Nerede |
|---|---|
| Karakter ve görsel sınırları | `src/kurallar.json` |
| Hazırlık promptu | `sablonlar/hazirlik.md` |
| Kılavuz adımları | `src/kilavuz.mjs` |
| Seçilebilen özellikler | `src/secim.mjs` |
| Yasal metinler | `sablonlar/yasal`, `sablonlar/yasal-genel` |
| Hata açıklamaları | `src/hatalar.mjs` |

Terminalden: `node src/cli.mjs kontrol <oyun>`, `yasal`, `prompt`, `oyunlar`. Testler: `npm test`

## Lisans
[MIT](LICENSE). Araç hiçbir mağazayla, Google, Apple ya da Unity ile bağlantılı değildir. Mağazaya gönderdiğin her şeyin sorumluluğu sende.
