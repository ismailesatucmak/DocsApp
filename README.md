<div align="center">

<a href="docs/tanitim/docsapp-tanitim.mp4"><img src="docs/tanitim/onizleme.gif" width="100%" alt="DocsApp tanıtım animasyonu: reklam ve üyelik pencereleri belgenin üstünden savrulur, belge telefonda açılır, arkasında uygulamanın açık kodu görünür"></a>

[Tanıtımı tam kalitede izle (26 sn)](docs/tanitim/docsapp-tanitim.mp4)

<img src="docs/images/logo.svg" width="88" alt="">

# DocsApp

**Android için reklamsız, belgeleri çevrimdışı açan okuyucu ve düzenleyici.**

Word, Excel, PowerPoint, PDF, EPUB ve daha fazlası tek uygulamada. Dosyaların telefondan çıkmaz.

![Android 8.0+](https://img.shields.io/badge/Android-8.0%2B-0F766E)
![Kotlin](https://img.shields.io/badge/Kotlin-Jetpack%20Compose-7C3AED)
![TypeScript](https://img.shields.io/badge/TypeScript-React-2563EB)
![Belgeler telefonda kalır](https://img.shields.io/badge/belgeler-telefonda%20kal%C4%B1r-16A34A)

<img src="docs/images/ana.png" width="19%" alt="Ana ekran: son açılanlar ve belge listesi">
<img src="docs/images/word.png" width="19%" alt="Açık bir Word belgesi">
<img src="docs/images/excel.png" width="19%" alt="Açık bir Excel tablosu">
<img src="docs/images/sunum.png" width="19%" alt="Açık bir PowerPoint sunumu">
<img src="docs/images/kitap.png" width="19%" alt="Açık bir EPUB kitap">

</div>

## İndir

APK dosyası [Releases](https://github.com/ismailesatucmak/DocsApp/releases) sayfasında. Telefonda açıp kur; Android sorarsa bu kaynaktan yüklemeye izin ver. Sonraki sürümleri uygulama haber verir; onayladığında indirip kurulum ekranını açar.

## Neler yapıyor?

**Okuma**
- Belgenin tamamında arama; büyük/küçük harf ve Türkçe karakter farkına takılmaz
- İçindekiler, sayfaya gitme ve kaldığın yerden devam
- Parmakla yakınlaştırma, gece modu, koyu tema
- PDF'te metin seçme, bağlantılar ve parolalı dosyalar
- Yazdırma ve PDF olarak kaydetme

**Düzenleme**
- Word belgeleri ve Excel hücreleri; dosyanın üzerine ya da kopya olarak kaydedilir

**PDF araçları**
- PDF'leri birleştirme, sayfa ayırma, resimlerden PDF yapma

**Düzen**
- Telefondaki belgeler tek listede; arama, tür filtresi, favoriler ve klasörler
- Basılı tutup birden çok dosya seçme: klasöre ekle, birleştir ya da telefondan kalıcı olarak sil

## Desteklenen biçimler

| Tür | Uzantılar | Düzenleme |
|---|---|:---:|
| Word | `docx` · `doc` `odt` `rtf` `docm` `dotx` | `docx` |
| Excel | `xlsx` · `xls` `xlsb` `xlsm` `ods` `csv` `tsv` | `xlsx` |
| PowerPoint | `pptx` `ppt` `ppsx` `pptm` `odp` | – |
| PDF | `pdf` | sayfa araçları |
| Kitap | `epub` | – |
| Resim | `jpg` `png` `webp` `gif` `svg` `avif` `heic` | – |
| Metin | `txt` `md` `html` `json` `xml` `log` ve kod dosyaları | – |

## Büyük dosyalar

2 GB bellekli emülatörde, denenen en büyük dosyaların yaklaşık açılış süreleri:

| Dosya | Süre |
|---|---|
| PDF, 208 MB | 3 sn |
| Excel, 100 bin satır | 5 sn |
| CSV, 50 MB | 4 sn |
| Word, 87 MB | 9 sn |
| PowerPoint, 87 MB | 6 sn |

## Gizlilik

Belgelerin telefondan çıkmaz. Hesap, reklam ve izleme yok.
İnternet izni yalnızca güncelleme içindir: uygulama günde en fazla bir kez GitHub'da yeni sürüm olup olmadığına bakar. Bunu ayarlardan kapatabilirsin. Belgeleri gösteren bölümün internete erişimi kapalıdır.
"Tüm dosyalara erişim" izni yalnızca belgeleri tek listede gösterebilmek için istenir; vermezsen dosyaları tek tek açabilirsin.

## Derleme

Gerekenler: JDK 17 veya üstü, Android SDK 36, Node.js 22.

```bash
git clone https://github.com/ismailesatucmak/DocsApp.git
cd DocsApp
npm --prefix web ci
./gradlew exportApk
```

APK, proje köküne `DocsApp-v<sürüm>.apk` adıyla kopyalanır. Testler:

```bash
./gradlew testDebugUnitTest
npm --prefix web test
```

> İmza anahtarı depoda yoktur. Kendi derlediğin APK, bilgisayarındaki hata ayıklama anahtarıyla imzalanır ve Releases'teki sürümün üzerine kurulamaz.

## Nasıl çalışıyor?

```text
app/      Kotlin + Jetpack Compose: dosya listesi, klasörler, kaydetme, PDF araçları
web/      TypeScript + React: her biçim için ayrı görüntüleyici
samples/  Denemeler için uydurma örnek belgeler
docs/     Tasarım sistemi ve sürüm notları
```

Android tarafı dosyayı bulur ve parça parça okur. Belgeyi, APK'nın içindeki görüntüleyici bir WebView'de çizer.
Kararlar ve gerekçeleri [docs/PLAN.md](docs/PLAN.md), görsel dil [docs/DESIGN.md](docs/DESIGN.md) dosyasında.

## Bilinen sınırlar

- Parolalı Word, Excel ve PowerPoint dosyaları ile kopya korumalı (DRM) kitaplar açılmaz.
- Çok büyük Excel dosyaları ile makrolu ve şablon dosyalar yalnızca görüntülenir.
- Çok uzun belgelerin yalnızca baş kısmı yazdırılır.
- Eski `ppt` dosyalarında arama ve yazdırma yoktur; slaytlarda kullanılan kütüphanenin filigranı görünür.

## Kullanılan başlıca projeler

[pdf.js](https://github.com/mozilla/pdf.js) · [PdfBox-Android](https://github.com/TomRoush/PdfBox-Android) · [ExcelJS](https://github.com/exceljs/exceljs) · [SheetJS](https://sheetjs.com) · [rtf.js](https://github.com/tbluemel/rtf.js) · [marked](https://github.com/markedjs/marked) · [DOMPurify](https://github.com/cure53/DOMPurify) · docx-editor · pptx-renderer · odf-kit · Flyfish File Viewer

Her biri kendi lisansına tabidir. Eski `ppt` görüntüleyicisi (`@file-viewer/ppt`) açık kaynak değildir, filigranlı ücretsiz sürümü kullanılır.

## Lisans

© 2026 İsmail Esat Uçmak. Tüm hakları saklıdır. Kod yalnızca incelenmesi için paylaşılmıştır; yazılı izin olmadan kopyalanamaz, değiştirilemez, dağıtılamaz veya başka projelerde kullanılamaz. Yayımlanan APK kişisel kullanım için ücretsiz indirilebilir. Kullanılan kütüphanelerin lisansları [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt) dosyasındadır.
