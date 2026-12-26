# {{ad}} oyununu App Store ve Google Play yayınına hazırla

Motor: {{motor}}
Klasör: {{klasor}}
[[?android]]Android kimliği: {{kimlik}}
[[/android]][[?ios]]iPhone kimliği: {{kimlikIos}}
[[/ios]]
Bu isteği yayın paneli, oyunun sahibinin seçimlerine göre yazdı. Amaç: bu çalışma bitince geriye sana dönülecek hiçbir iş kalmasın. Kimlikler, hesaplar ve mağaza işleri panelde, senden sonra tamamlanacak.

## Sahibinin seçimleri
Platform: {{platformlar}}
Mağaza dilleri: {{dilListesi}}
İstenen özellikler:
{{istenen}}
İstenmeyenler (ekleme, önerme; kodda varsa sahibine sor):
{{istenmeyen}}

Projede şu an bulunanlar:
{{bulunan}}

Şu an eksik ya da hatalı olanlar:
{{eksik}}

## Çalışma kuralları
1. Önce kodu incele: oyun ne yapıyor, hangi ekranlar, ürünler, diller ve SDK'lar var? Kodda olmayan bir özelliği hiçbir metne yazma.
2. Yukarıda istenen özellikler için paket ekleme ve kod yazma iznin var; tek tek sorma. Bunların dışında oyunun davranışını değiştirme.
3. Yalnızca sahibinin bilebileceği şeyleri `yayin/sorular.json` dosyasına yaz, cevabı bekleme, kalan işi bitir. Kendin bulabileceğin ya da makul bir varsayılanı olan şeyi sorma; varsayımını özete yaz.
4. Anahtar dosyalarını (`key.properties`, `.env`, `*.p8`, `*.jks`, `*.keystore`) açma. Mağazaya bağlanma, build alma, commit ve push yapma.
5. `yayin/secimler.json`, `yayin/yasal/*.html`, `yayin/veri-guvenligi.csv` ve `yayin/oyun.json` içindeki `ozellikler`, `diller`, `platform`, `reklamBirimleri` alanlarını değiştirme; onları panel yazar.
6. Yeni kod yazmadan önce projede aynı işi yapan bir sınıf var mı bak.{{ornekProje}}
7. Oyunun içindeki yasal bağlantılar birebir şunlardır: {{site}}/{{slug}}/privacy, {{site}}/{{slug}}/terms, {{site}}/{{slug}}/support, {{site}}/{{slug}}/data-protection. `{{slug}}` yazımını değiştirme, tire ekleme.

[[?kimlikli]]## Kimlikler koda yazılmaz
Reklam, tablo ve başarım kimlikleri sonradan gelir. Araç bunları her build'den önce tek dosyaya koyar; kod yalnızca oradan okur.
[[?unity]]- Dosya: `Assets/Resources/yayin-kimlikleri.json`. Okuma: `Resources.Load<TextAsset>("yayin-kimlikleri")`.
[[?reklam]]- Reklam eklentisinin uygulama kimliği (`GoogleMobileAdsSettings.asset`) de araçtan gelir; şimdilik Google'ın test uygulama kimliğini bırak.
[[/reklam]][[/unity]][[?flutter]]- Dosya: `lib/yayin_kimlikleri.g.dart`. İçinde `const yayinKimlikleri` haritası var.
[[?reklam]]- `AndroidManifest.xml` ve `Info.plist` içindeki AdMob uygulama kimliği de araçtan gelir; şimdilik Google'ın test uygulama kimliğini bırak.
[[/reklam]][[/flutter]]- Biçimi: `{ "admob": { "ios": { "uygulama": "…", "<birim>": "…" }, "android": {…} }, "tablolar": { "ios": { "<id>": "…" }, "android": {…} }, "basarimlar": {…}, "playGames": { "android": { "proje": "…" } } }`
- Dosyayı şimdi boş değerlerle oluştur. Dosya, platform ya da kimlik yoksa oyun hata vermeden o özelliği kapalı saysın.
[[?reklam]]- Geliştirme sürümünde (Debug, Development Build, editör) her zaman Google'ın test reklam kimlikleri, yayın sürümünde bu dosyadaki kimlikler kullanılsın.
[[/reklam]]
[[/kimlikli]][[?izin]]## Açılış sırası (bozma)
[[?dort]]1. Türkiye'de dört ayrı maddelik pencere: KVKK metni ("okudum ve anladım"), koşullar (kabul)[[?olcum]], analiz ve çökme raporu (isteğe bağlı, kapalı gelir)[[/olcum]][[?reklam]], kişiselleştirilmiş reklam (isteğe bağlı, kapalı gelir)[[/reklam]]. Bitmeden hiçbir veri toplanmaz, reklam başlamaz. Metni `yayin/izin-penceresi.json`: `{ "tr": { "aydinlatma", "kosullar"[[?olcum]], "analiz"[[/olcum]][[?reklam]], "reklam"[[/reklam]] } }`. "aydinlatma" maddesinde kabul, onay ya da rıza kelimesi geçmez.
[[/dort]][[?tek]]1. Türkiye'de tek pencere: koşullar ve isteğe bağlı izinler. "Veri paylaşmadan devam et" seçeneği olsun.
[[/tek]][[?reklam]]2. Google UMP izin formu. `CanRequestAds` doğru olmadan reklam istenmez. Form hata döndürürse nedenini günlüğe yaz, oyunu durdurma.
[[?ios]]3. iPhone takip izni (ATT), UMP bittikten sonra. Reddedilirse oyun aynı çalışır. `NSUserTrackingUsageDescription` bütün oyun dillerinde.
[[/ios]]4. AdMob SDK başlatılır, ilk reklam yüklenir.
[[/reklam]]- Ayarlar'da "Gizlilik tercihleri" düğmesi olsun; oyuncu her seçimi sonradan değiştirebilsin.[[?reklam]] UMP gerekli dediğinde aynı yerden Google'ın formu da yeniden açılsın.[[/reklam]]

[[/izin]][[?firebase]]## Firebase
Projeyi ve `google-services.json` ile `GoogleService-Info.plist` dosyalarını panel sonradan koyar. Kodu, dosyalar gelince çalışacak, yokken oyunu bozmayacak biçimde yaz; konsoldan indirilmesini isteme.
[[?izin]]- Otomatik veri toplama iki platformda da kapalı gelsin; oyuncu izin verince kodla açılsın.
[[/izin]][[?analiz]]- Analytics: olayları bu oyunun akışından çıkar (bölüm başladı, bitti, kaybedildi; eğitim adımı; ürün görüldü, alındı; reklam teklif edildi, izlendi). Kişisel veri ya da serbest metin gönderme.
[[/analiz]][[?cokme]]- Crashlytics: yakalanan önemli hatalar da "ölümcül olmayan" olarak gitsin.
[[/cokme]][[?uzakAyar]]- Remote Config: [[?reklam]]reklam sıklığı, [[/reklam]]zorluk ve ödüller. Aynı adlarla oyunun içinde varsayılan değer bulunsun; internet yoksa onlar kullanılır.
[[/uzakAyar]][[?push]]- Messaging: izin açılışta sorulmaz; oyuncu yararını gördüğü bir anda sorulur.[[?hatirlatma]] Hatırlatma ve duyuru iki ayrı seçimdir.[[/hatirlatma]]
[[/push]]- Android'de Messaging servisi yalnızca bir kez tanımlı olsun; iki manifest aynı servisi ekliyorsa birini kaldır (`tools:node="remove"`).
[[?ios]]- Bir SDK'yı iPhone'a hem CocoaPods hem Swift paketi olarak ekleme; tek yol kalsın.
[[/ios]]
[[/firebase]][[?hatirlatma]]## Telefonun kendi hatırlatması
Yerel bildirimle planlanır, sunucu kullanmaz. İzin verilmezse planlama yapılmaz. Metinler oyunun bütün dillerinde.

[[/hatirlatma]][[?reklam]]## Reklam
Bu birimler için kod yaz. Koddaki ad soldaki kimliktir:
{{birimler}}
{{reklamKurallari}}[[?reklamKaldirma]]- "Reklamları kaldır" ürünü alınınca banner, geçiş ve uygulama açılış reklamları kapanır; oyuncunun isteyerek izlediği ödüllü reklamlar kalır.
[[/reklamKaldirma]]- Reklam yoksa ya da yüklenemediyse oyun beklemez, düğme bunu söyler. Kendi reklamına tıklatma.
[[?ios]]- Info.plist: `SKAdNetworkItems` (Google'ın güncel listesi).
[[/ios]]
[[/reklam]][[?satinAlma]]## Satın alma
- Ürünleri `yayin/urunler.json` içine yaz; kimlikleri koddakiyle birebir aynı olsun. Fiyat ekranda mağazadan gelen yazıyla gösterilir, koda yazılmaz.
{{fiyatOrnegi}}- Tüketilir üründe önce oyuncuya ver ve kaydet, sonra işlemi tamamla. Aynı işlem iki kez verilmesin.
- "Satın alımları geri yükle" düğmesi Ayarlar'da ve mağaza ekranında olsun.
[[?abonelik]]- Abonelik ekranında fiyat, süre, kendiliğinden yenilendiği, nasıl iptal edileceği, Kullanım Koşulları ve Gizlilik bağlantısı görünsün; yoksa Apple reddeder.
[[/abonelik]]- `yayin/gorseller/satin-alma.png`: mağaza ekranının gerçek görüntüsü (en az 640x920).

[[/satinAlma]][[?siralama]]## Sıralama ve başarımlar
- [[?ios]]iPhone'da Game Center[[/ios]][[?ikisi]], [[/ikisi]][[?android]]Android'de Google Play Games v2[[/android]]. Oyuncu istemeden bağlanma ekranı açılmasın; bağlanmazsa oyun aynı sürsün, puan yerelde tutulup sonra gönderilsin.
- Tablo ve başarım kimlikleri yalnızca `yayin-kimlikleri` dosyasının `tablolar` ve `basarimlar` bölümlerinden okunur; başka bir dosya bekleme.[[?android]] Play Games proje numarası aynı dosyada `playGames.android.proje`.[[/android]]
[[?ios]]- iPhone paketine `com.apple.developer.game-center` izni her zaman eklensin; kimlik dosyası boşken de.
[[/ios]]- `yayin/oyun-servisleri.json`: `{ "playProje": "", "tablolar": [{ "id", "ad": {dil: metin} }], "basarimlar": [{ "id", "puan", "ad": {…}, "aciklama": {…} }] }`. Puan 5'in katı, en çok 100, toplam en çok 1000. Bütün mağaza dillerinde.
- Her başarım için `yayin/gorseller/basarim/<id>.png` (1024x1024, saydam değil).

[[/siralama]][[?hesap]]## Oyuncu hesabı
- Giriş yöntemleri: {{girisler}}. Firebase Authentication kullan. Hesap zorunlu olmasın; girmeden de oynanabilsin.
[[?girisApple]]- Apple ile giriş düğmesi, iPhone'da diğerleriyle en az aynı büyüklükte ve görünürlükte olsun.
[[/girisApple]]- Ayarlar'da "Hesabı sil": onay sorar, buluttaki kayıtları ve hesabı siler, tamamlanınca söyler. Yeniden giriş gerekiyorsa istesin. Siteye yönlendirmek yetmez.
[[?bulutKayit]]- Bulut kaydı: Firestore `users/{uid}` altında. Çakışmada daha ileri olan ilerlemeyi koru, ne yaptığını oyuncuya söyle. Kural dosyasını panel veriyor; başka koleksiyon kullanma.
[[/bulutKayit]]
[[/hesap]][[?logo]]## Açılış ekranı
Simgeye dokunduktan sonra, oyun yüklenmeden önce görünen ilk ekranda motorun boş ekranı değil marka logosu olsun.{{logo}}
[[?unity]]- iPhone: Player Settings > Launch Screen (iPhone ve iPad). Android: Splash Image, Static Splash Image. Unity logosu kapalı.
[[/unity]][[?flutter]]- iPhone: `LaunchImage` ve `LaunchScreen.storyboard`. Android: `launch_background.xml` ve Android 12+ `windowSplashScreen…` ayarları.
[[/flutter]]
[[/logo]]## Ekranlar
Pencereler ve düğmeler çentiğin, Dinamik Ada'nın ve alttaki çizginin altında kalmasın; güvenli alanı bütün pencerelerde uygula. iPad ve tablette taşma olmasın.

## `yayin/` klasörüne yazılacaklar
Biçim için `{{ornek}}` klasöründeki örneğe bak.
- `oyun.json` hazır; yalnızca şunları tamamla: `renkler` (2 renk), `oyunDilleri` (oyunun içindeki diller), [[?ios]]`kategori`: `{ "apple": ["GAMES", "GAMES_PUZZLE", "GAMES_CASUAL"] }`, [[/ios]]varsa `yasakKelimeler`. SDK'ların dışında toplanan veri varsa `ekVeriler`.
- `metinler/<dil>.json`: mağaza sayfası **{{dilSayisi}} dilde**: {{dilListesi}}. Kelimesi kelimesine çevirme; her dilde o ülkede aranan kelimeleri seç. Oyunun içi o dilde değilse açıklamanın sonunda oyunun hangi dillerde oynandığını o dilde yaz.
[[?ios]]  `apple`: ad 30, altBaslik 30, anahtarKelimeler 100 (virgülle, boşluksuz, başlıktaki kelimeyi tekrarlama), tanitimMetni 170, aciklama 4000, yenilikler 4000 karakter.
[[/ios]][[?android]]  `google`: ad 30, kisaAciklama 80, aciklama 4000, yenilikler 500 karakter. Adda "free", "best", "#1", "top", "new", "sale" gibi kelimeler olmaz.
[[/android]]  Her açıklamanın sonunda gizlilik ({{site}}/{{slug}}/privacy) ve koşullar ({{site}}/{{slug}}/terms) bağlantısı, o dildeki adlarıyla.
- `gorseller/`: [[?ios]]`apple-iphone` (1320x2868), `apple-ipad` (2064x2752), [[/ios]][[?android]]`google-telefon` (1080x1920), `google-tablet` (1620x2880), `google-ikon.png` (512x512), `google-one-cikan.png` (1024x500), [[/android]]her klasörde 6-8 görsel, saydamlık yok. Oyunun gerçek ekranlarından üret; üstlerine kısa, satan başlıklar koy. En iyi ekran ilk sırada olsun. Dile özel görseller `gorseller/<dil>/apple-iphone` gibi bir alt klasöre gider.
  Gerçek ekran görüntüsüne ulaşamıyorsan sahte ekran çizme; `yayin/gorseller/ham` klasörüne hangi ekranların konması gerektiğini sorularda yaz.
[[?ios]]  İsteğe bağlı: `apple-vitrin/apple-header.png` (3840x1646; önemli içerik ortadaki 1646x661 alanda) ve `apple-vitrin/apple-search.png` (3840x2560; önemli içerik ortadaki 2168x1030 alanda), saydamlık yok.
[[/ios]][[?satinAlma]]- `urunler.json`: `[{ "id", "tur": "tuketilir|kalici|abonelik", "usd", "ad": {dil: metin}, "aciklama": {…}, "sure" }]`; ad 30, açıklama 45 karakter, bütün mağaza dillerinde.[[?abonelik]] Abonelikte `sure`: P1W, P1M, P2M, P3M, P6M, P1Y; `grup`, `grupAdi`, `duzey`, varsa `deneme`: P3D, P1W, P2W, P1M.[[/abonelik]]
[[/satinAlma]]- `yasal.json`: yasal sayfalarda oyuna göre değişen cümleler; alanlar örnektekiyle aynı, seçilmeyen özelliğin alanını yazma. Metin, kodun gerçekten yaptığıyla aynı olsun: ne saklanıyor, ne zaman, nereye gidiyor? Yazdıktan sonra her cümleyi kodla karşılaştır.
- `formlar.json`: `{ "appleGizlilik": [{ "soru", "cevap", "kanit" }], "yas": [{ "soru", "cevap", "kanit" }], "sifreleme": false, "appleIcerikHakki": "DOES_NOT_USE_THIRD_PARTY_CONTENT", "appleYas": {…} }`. `appleYas` içinde örnekteki alanların HEPSİ olsun (`socialMedia`, `sharedLocation`, `datingAndRelationships` dahil); biri eksikse Apple formu reddeder. Her değeri oyunun gerçek içeriğine göre ver. Her cevabın kanıtı bir dosya ya da SDK olsun.
- `inceleme.json`: `{ "not", "testHesabi" }`. Not İngilizce ve kısa: oyun nasıl oynanır, satın alma ve özel özellikler nerede.
- `sorular.json`: `[{ "id", "soru", "neden", "secenekler", "cevap": "" }]`. Soru yoksa boş liste.
[[?unity]]- Projenin kendi build metodu varsa ve komut satırından penceresiz çalışıyorsa `build.json`: `{ "unity": { "android": "Ad.Sinif.Metot", "ios": "…", "onEk": "WM_", "androidCikti": "Builds/x.aab", "iosCikti": "Builds/iOS" } }`. Yoksa yazma; araç kendi betiğini ekler.
[[/unity]]
## Bitirme
1. [[?unity]]Unity açıksa projeyi yenile, konsolda derleme hatası kalmadığını gör, varsa testleri çalıştır.[[/unity]][[?flutter]]`flutter analyze` ve varsa testleri çalıştır.[[/flutter]] Deneyemediğini özete yaz.
2. Yasal sayfaları ürettir, sonra denetle. `yasal_hazirla` ve `kontrol_et` araçların varsa onları, yoksa şu komutları kullan:
```
node {{cli}} yasal {{id}}
node {{cli}} kontrol {{id}}
```
3. "HATA" ve "EKSİK" satırları bitene kadar düzelt ve yeniden denetle. Yalnızca cevap bekleyen sorular kalabilir.
4. Sahibine sade Türkçeyle kısa özet yaz: ne ekledin, ne değişti, hangi varsayımları yaptın, neyi deneyemedin.
