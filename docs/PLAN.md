# DocsApp — Araştırma ve Uygulama Planı

> Kişisel kullanım için Android doküman görüntüleyici. v1: sadece görüntüleme. İleride: düzenleme.
> Tarih: 2026-10-17

---

## 1. Piyasa Araştırması (özet)

| Uygulama | Artı | Eksi |
|---|---|---|
| Microsoft 365 | En iyi format sadakati, düzenleme | Hesap, ağır, premium kilitleri |
| Google Docs/Sheets/Drive | Ücretsiz, ortak çalışma | Her tür için ayrı uygulama, bulut odaklı |
| WPS Office | Hepsi bir arada, PDF araçları | Free sürüm reklamlı, PDF/OCR ücretli |
| OfficeSuite | Geniş format desteği | Reklamlı free sürüm |
| Polaris Office | MS uyumluluğu | Reklam yoğun, abonelik |
| "All Document Reader" klonları | Basit, offline, tüm dosyaları listeler | Reklam, zayıf render, sadece görüntüleme |
| LibreOffice Viewer (açık kaynak) | Yüksek sadakat, MPL | ~100MB+, düzenleme deneysel |

**Ortak özellikler:** çoklu format, cihazdaki tüm dokümanları tarama, son açılanlar / favoriler / arama,
zoom + sayfa gezinme + doküman içi arama, paylaş / yeniden adlandır / sil, "Birlikte aç" desteği, offline.

**Bizim farkımız:** reklamsız, hafif, tamamen offline, hesap yok, hızlı açılış; düzenlemeye hazır altyapı.

---

## 2. Mimari Kararlar

### D1 — Kabuk: Kotlin + Jetpack Compose (native)
- Neden: düzenleme gelecekte eklenecek; dosya erişimi (SAF, MediaStore, intent), performans ve APK boyutu
  için native en iyisi. Render motoru WebView'da olduğu için ileride iOS istenirse web katmanı aynen taşınır.
- Reddedilen: Flutter / React Native (Office render yine WebView'a düşüyor; ekstra katman, fayda yok).

### D2 — Render motoru: WebView + yerel paketlenmiş web bundle
- Web tarafı ayrı bir **Vite + React + TypeScript** projesi (`web/`), build çıktısı `app/src/main/assets/viewer/`.
- Yükleme: `WebViewAssetLoader` → `https://appassets.androidplatform.net/viewer/` (file:// YOK).
- Dosya baytları: özel `PathHandler` (`/doc/current`) → ContentResolver URI'den **stream**. JS tarafı `fetch('/doc/current')`.
  base64 + evaluateJavascript YOK (büyük dosyada OOM).
- Gelecekte kaydetme: aynı handler'a düzenlenmiş baytların POST edilmesi / JS köprüsü.
- Her format için renderer **lazy-load** edilir (PDF açınca DOCX motoru yüklenmez).
- İnternet izni yok; WebView'da ağ erişimi kapalı → tamamen offline.

### D3 — Format → Kütüphane eşlemesi (Context7 ile doğrulandı)

| Format | Kütüphane | Lisans | Düzenleme yolu |
|---|---|---|---|
| DOCX | `@docx-editor.dev/react` + `core` (`mode="view"`) | Apache 2.0 | Aynı bileşen `mode="edit"` + `save()` → ArrayBuffer |
| XLSX | **ExcelJS** (stil, birleşik hücre, font/dolgu/kenarlık okur) → kendi HTML tablo render'ımız | MIT | `writeBuffer()` stilleri koruyarak yazar |
| XLS, ODS, CSV | SheetJS CE (CDN tarball `xlsx-0.20.3`; npm `xlsx` eski) | Apache 2.0 | Sınırlı (CE stil desteklemez) |
| PPTX | `pptx-preview` | **Faz 0'da doğrulanacak** | v1+ sadece görüntüleme |
| PDF | `pdfjs-dist` (canvas + text layer) | Apache 2.0 | — (tek motor → tüm formatlarda aynı arama UI) |
| TXT, MD, JSON, XML, kod | Basit metin görüntüleyici | — | Kolay |
| **DOC, PPT (eski ikili)** | **v1'de desteklenmez** → net mesaj + "Başka uygulamada aç" | — | İleride değerlendirilir |

Not: SheetJS CE `sheet_to_html` stilleri kaybeder; bu yüzden XLSX için ExcelJS seçildi.
Not: docx-editor bundle boyutu ve mobil dokunma davranışı Faz 0'da ölçülecek. Kötü çıkarsa yedek: `docx-preview`
(henüz doğrulanmadı).

### D4 — Android tarafı
- `minSdk 26`, `targetSdk 36`, Kotlin, Compose Material 3, Navigation Compose.
- Dosya erişimi: kişisel kullanım → `MANAGE_EXTERNAL_STORAGE` (tüm dokümanları tarama ekranı için).
  Ek olarak SAF `OpenDocument` seçici.
- `ACTION_VIEW` + `ACTION_SEND` intent filtreleri (MIME türleri) → "Birlikte aç" / "Paylaş" ile açılır.
- Son açılanlar / favoriler: Room.
- Mimari: tek modül, feature bazlı paketler (`browser/`, `viewer/`, `data/`), ViewModel + StateFlow.

---

## 3. v1 Özellik Listesi (MVP)
1. "Birlikte aç" ile gelen dosyayı açma
2. Format renderer'ları: DOCX, XLSX/XLS/CSV/ODS, PPTX, PDF, TXT ailesi
3. Cihazdaki tüm dokümanları tarama, tür sekmeleri (Tümü / Word / Excel / PowerPoint / PDF / Metin)
4. Son açılanlar + favoriler
5. Dosya adına göre arama, sıralama (ad / tarih / boyut)
6. Doküman içi metin arama, zoom, sayfa/sayfa (sheet) geçişi
7. Paylaş, yeniden adlandır, sil, "başka uygulamada aç"
8. Açık / koyu tema
9. Desteklenmeyen / bozuk dosyada anlaşılır hata ekranı

## 4. Fazlar

| Faz | İçerik | Bitti sayılır |
|---|---|---|
| **0 — Kurulum + dikey dilim** | Gradle projesi, JAVA_HOME (Android Studio jbr), local.properties; `web/` Vite projesi; AssetLoader + stream handler; **bir DOCX'i "Birlikte aç" ile gerçek telefonda açma**. docx-editor boyutu ve pptx-preview lisansı ölçülür. | Telefonda DOCX doğru görünüyor |
| **1 — Tüm renderer'lar** | XLSX (ExcelJS), XLS/CSV/ODS (SheetJS), PPTX, PDF (pdf.js), metin; desteklenmeyen format ekranı | Örnek dosya seti telefonda açılıyor |
| **2 — Dosya yöneticisi** | İzin akışı, tarama, sekmeler, son açılanlar, favoriler, arama/sıralama, dosya işlemleri | Ana ekrandan her dosya açılabiliyor |
| **3 — Cilalama** | Doküman içi arama, zoom, tema, hata durumları, performans (büyük dosyalar) | Günlük kullanıma hazır |
| **Sonra** | DOCX/XLSX düzenleme + kaydetme, PDF→ dönüştürme, DOC/PPT desteği | — |

### Faz 0 sonuçları (2026-10-17) — TAMAMLANDI
- "Birlikte aç" → AssetLoader → `/doc/current` stream → docx-editor zinciri emülatörde çalışıyor (açık + koyu tema).
- Ortam: AGP 8.13.0, Gradle 8.14.3 (wrapper), Kotlin 2.2.20, Compose BOM 2025.10.00, compileSdk 36, JDK = Android Studio jbr.
- docx-editor: DOCX chunk ~4 MB (1.2 MB gzip) + Carlito/Liberation metrik fontları (~7 MB, yalnızca belgenin
  kullandığı aileler yüklenir). APK içinde, lazy-load; kabul edilebilir.
- Öğrenilenler:
  - `@docx-editor.dev/fonts` (`packagedFonts()` + `useFonts`) **zorunlu**; yoksa satırlar üst üste biner.
  - WebView `minimumFontSize`/`minimumLogicalFontSize` = 1 **zorunlu**; varsayılan 8px, ekrana sığdırılmış
    küçük metni büyütüp düzeni bozar.
  - SheetJS npm `xlsx` paketi eski → CDN tarball kullanılacak. pptx-preview lisansı ISC (uygun).
- Ölçüm (emülatör, 10 KB DOCX): release aktivite açılışı 0.9–1.6 s (kurulum sonrası ilk açılış 2.9 s);
  sayfa içi bundle → ilk sayfa çizimi 1.9–3.0 s (debug). Release APK 6.8 MB.
- Yükleme iskeleti renderer `onReady` + ilk `.docx-page` çizilene kadar üstte kalır (20 s güvenlik zaman aşımı).
- Viewer bundle Gradle `buildViewer` görevi ile `preBuild` öncesi otomatik derlenir.
- Açık konular:
  - (Faz 3) Telefonda sayfa genişliğine sığdırılan metin küçük; pinch-zoom / "metne sığdır" modu gerekecek.
  - Koyu temada belge sayfası beyaz kalıyor; `colorMode="dark"` `chrome={false}` ile sayfayı koyulaştırmıyor
    gibi — kasıtlı mı, ayar mı eksik, henüz doğrulanmadı.

### Faz 1 sonuçları (2026-10-17) — TAMAMLANDI (v0.2.0)
- XLSX (ExcelJS, stil/birleşik hücre/sayı biçimi), XLS/ODS/CSV (SheetJS), PPTX (pptx-preview, liste modu),
  PDF (pdf.js, tembel sayfa çizimi + "n / N" göstergesi), TXT/MD/JSON/XML/LOG — release derlemesinde emülatörde doğrulandı.
- Ortak tablo modeli (`web/src/sheet/sheetModel.ts`) iki motoru tek görünümde birleştirir; 2000 satır / 100 sütun sınırı.
- Öğrenilenler:
  - **WebView `layoutParams` MATCH_PARENT zorunlu**: AndroidView varsayılanı WRAP_CONTENT → html yüksekliği 0,
    tüm `height:100%` kaydırma kapları çöker (yalnızca sticky öğeler görünür).
  - SSF `dd.mm.yyyy`'yi çözemez (nokta = ondalık) → tarih biçimlerinde nokta kaçışlanır; sayılar Türkçe ayırıcıyla.
  - SheetJS BOM'suz UTF-8 CSV'yi Latin-1 okur → CSV kendi çözücümüzle (UTF-8 → Windows-1254) okunur, `;` ayraç tespiti.
  - pptx-preview ayrıştırma hatalarını yutar (0 slayt) → 0 slaytta hata ekranı. pptxgenjs çıktısı okunamıyor;
    gerçek PowerPoint dosyaları sorunsuz. `samples/sunum.pptx` bu hata yolunun örneği olarak kaldı.
  - Debug derlemede aktivite açılışı ~7 s (derlenmemiş Compose); release ~1–1.6 s. Performansı release ile ölç.
- Geliştirme: `cd web && npm run dev` → `http://localhost:5173/?type=xlsx&sample=satislar.xlsx` (dev sunucusu
  `/doc/current`'ı `samples/`'dan verir; özel dosyalar git-dışı `samples/local/`).

### Faz 2 sonuçları (2026-10-17) — TAMAMLANDI (v0.3.0)
- "Tüm dosyalara erişim" izin kartı → MediaStore taraması (gizli/Android/data hariç), tür çipleri + sayılar,
  Türkçe katlamalı arama ("butce" → "Bütçe"), sıralama (son değiştirilen / ad (tr collation) / boyut).
- Son açılanlar (yatay kartlar + "Son" sekmesi) ve Favoriler — DataStore'da JSON; görüntüleyici açılışta kaydeder.
- Satır menüsü: paylaş, başka uygulamada aç, yeniden adlandır (doğrulamalı, uzantı korunur), sil (onaylı).
- Geri tuşu: önce arama/filtre temizlenir, ikincil sekmeden Belgeler'e dönülür.
- Emülatörde uçtan uca doğrulandı (izin, liste, filtre, arama, favori, son, yeniden adlandır, sil, koyu tema).
- Öğrenilenler:
  - `adb push` ile konan dosyalar MediaStore'da `is_pending=1` ve boyutsuz kalır → listede görünmez. Gerçek cihazda
    olmaz; emülatörde `adb shell content call --uri content://media --method scan_volume --arg external_primary`.
  - Aynı dosya iki farklı URI ile (MediaStore vs. sistem seçici) açılırsa iki ayrı "son" kaydı oluşur; yeniden
    adlandırma yalnızca MediaStore URI'sini günceller. Bilinen sınırlama.

### Faz 3 sonuçları (2026-10-17) — TAMAMLANDI (v0.4.0)
- Yakınlaştırma: görüntüleyicide −/+ kontrolü (WebView sayfa yakınlaştırması; parmakla yakınlaştırma da aynı yol).
- Belge içi arama: WebView `findAllAsync` — DOCX/Excel/PowerPoint/metin; "n/N" sayacı, önceki/sonraki.
  PDF'te yok (sayfalar canvas) → arama düğmesi PDF'te gizli.
- Performans (debug, emülatör; gerçek dosyalar `samples/local/`, git dışı):
  | Dosya | Önce | Sonra |
  |---|---|---|
  | XLSX 20 bin satır | 9,2 s (DOM 5,2 s) | 5,6 s (DOM 0,7 s; 200 satır + kaydırdıkça 300'er) |
  | PDF 21,6 MB / 21 sayfa | 6,6 s | sayfa boyutu yalnız ekrana yaklaşınca; kaydırmada yeniden çizim yok |
  | DOCX 5,9 MB | 7,0 s | 7,0 s (docx-editor ayrıştırması; değiştirilmedi) |
- "Birlikte aç" ile gelen geçici URI'ler artık son açılanlara yazılmıyor; okunamayan kayıt otomatik düşüyor.
- Gerçek izin akışı (Ayarlar → anahtar → geri) uygulamayı yeniden başlatmadan listeyi dolduruyor.
- Açık konular / sonraki adımlar:
  - PDF metin katmanı (pdf.js TextLayer) → PDF'te arama ve metin seçimi.
  - 22 MB PDF'i okumak 3 s sürüyor (tek parça stream); aralıklı (Range) okuma ile ilk sayfa hızlanabilir.
  - docx-editor sayfaları sanallaştırıyorsa arama yalnızca çizilmiş sayfaları görür — doğrulanmadı.
  - Koyu temada belge sayfası beyaz kalıyor (`colorMode` chrome=false ile sayfayı koyulaştırmıyor).
  - Sonra: DOCX/XLSX düzenleme + kaydetme.

### Faz 4 sonuçları (2026-10-18) — Word düzenleme TAMAMLANDI (v0.5.0)
- DOCX: görüntüleyicide "Düzenle" → docx-editor `mode="edit"` (yeniden yüklemeden), mobil araç çubuğu
  (geri al/yinele, kalın/italik/altı çizili, madde/numaralı liste), klavyenin üstünde (`imePadding`).
- Kaydetme: "Kaydet" (üzerine) + "Kopya olarak kaydet" (orijinalin klasörüne `ad (kopya).docx`, olmazsa İndirilenler);
  kopya kaydedilince görüntüleyici kopyaya geçer. Yazma izni yoksa yalnızca "Kopya kaydet".
- Üzerine kaydetme güvenliği: zip/`word/document.xml` kontrolü (web) → orijinal önbelleğe yedek → `"wt"` ile yaz →
  geri okuyup boyut doğrula → hata olursa yedeği geri yükle.
- Köprü: `WebViewCompat.addWebMessageListener` (yalnız asset origin), ArrayBuffer ile bayt aktarımı (base64 yedek).
- "Kaydedilmemiş değişiklikler" uyarısı (geri / düzenlemeyi bitir): Kaydet · Kopya olarak kaydet · Kaydetmeden çık · Vazgeç.
- Doğrulama:
  - Düzenlemeden kaydet → 3 gerçek belge (biri 13 görselli) içerik birebir; MS Word (COM) ile açılıp paragraf/tablo/
    görsel/sayfa sayıları orijinalle aynı.
  - Emülatörde gerçek Gboard ile yazma (çok kelime, boşluk), kalın düğmesi klavyeyi kapatmıyor, cihazda kaydedilen
    dosya Word'de açılıyor ve kalın biçim korunuyor.
- Öğrenilenler:
  - CDP `Input.imeSetComposition` simülasyonu docx-editor'da yanlış "her harf ayrı" sonucu veriyor; gerçek Gboard'da
    sorun yok. IME'yi gerçek klavyeyle test et (AVD `hw.keyboard = no` → tam Gboard).
  - Değişiklik olaylarında `source` (load/refresh/recovery) yalnız düzenleme dışı geçişlerde dolu → "kirli" takibinde
    yalnızca `source === undefined` sayılır (font sonrası yeniden sayfalama yanlış alarm vermez).
  - docx-editor sayfaları sanallaştırıyor → belge içi arama yalnız çizilmiş sayfaları görür.
- Sonraki: Excel düzenleme (yalnız hücre değeri, kopya olarak kaydet).

### Faz 5 sonuçları (2026-10-18) — Eski/OpenDocument formatlar TAMAMLANDI (v0.6.0)
| Format | Motor | Lisans | Not |
|---|---|---|---|
| DOC | `@file-viewer/doc` 3.2.1 | MIT | Ekrana akan sayfa; gövde görselleri var, üst/alt bilgi çizilmez |
| RTF | `rtf.js` 3.0.9 | MIT | WMF/EMF görseller; Word'ün ikili görsel yedeği atlanır |
| ODT | `odf-kit/reader` 0.14.4 | Apache 2.0 | `odtToHtml` + DOMPurify |
| ODP | kendi ayrıştırıcımız (`web/src/odp`) | — | Basitleştirilmiş görünüm: başlık, metin, görsel, tablo |
| PPT | `@file-viewer/ppt` 0.3.6 (sabit) | Tescilli, ücretsiz + **filigran** | WASM + 16 MB zorunlu CJK font; dosyalar `public/vendor`'dan değiştirilmeden yüklenir |
- DOC/RTF/ODT HTML'i DOMPurify'dan geçer (köprüyle aynı origin). PPT'de arama yok (çizim), Düzenle yalnız DOCX.
- Release APK 11,1 → 26,4 MB (çoğu PPT fontu). Testler Office'in ürettiği örneklerle (`samples/make-office-samples.ps1`);
  makinede gerçek eski dosya bulunamadı.
- Öğrenilen: PowerShell 5.1, BOM'suz UTF-8 betikleri ANSI okur → COM'a giden Türkçe metin bozulur (betik BOM'lu kaydedildi).

### Faz 6 sonuçları (2026-10-18) — Excel düzenleme TAMAMLANDI (v0.7.0)
- Kapsam: .xlsx hücre değeri (sayı, metin, boşaltma, `gg.aa.yyyy` tarih). Kaydet (üzerine) + Kopya olarak kaydet, Word ile aynı akış.
- **Karar: ExcelJS ile yeniden yazma reddedildi.** Excel'in oluşturduğu tabloyu (ListObject) bozuk yazıyor (Excel dosyayı açamadı),
  grafik/çizimleri düşürüyor, sayı biçimi kaçışlarını (`\ `) siliyor. Yerine `web/src/sheet/xlsxPatch.ts`: özgün paket açılır,
  yalnız düzenlenen sayfa XML'indeki hücreler ve `workbook.xml` (`fullCalcOnLoad`) değişir, diğer tüm parçalar bayt bayt aynı kalır.
  Bu sayede grafikli/pivotlu dosyalarda da üzerine kaydetme güvenli. ExcelJS yalnız okuma/görüntüleme için.
- Kilitli hücreler: formül, dizi formülü aralığı, tablo başlığı, zengin veri (`cm`/`vm`), saat-only, 1904 tarih sistemi.
  Önekli ad alanlı (`<x:c>`) sayfalar salt okunur.
- Doğrulama: Excel COM ile gerçek kitap (₺ biçimi, tablo, koşullu biçim, doğrulama, ad, yorum, gizli sayfa, grafik) → açılıyor,
  farklar yalnız düzenlenen hücre + bağımlı formüller; emülatörde gerçek Gboard ile düzenle/kaydet/kopya; 20 bin satırda kayıt ≈3 sn.
- Kutuda kalan (Enter'a basılmamış) değer kaydet/bitir/geri iletişim kutusunda önce uygulanır ve kaydedilmemiş sayılır.
  Word yeniden test edildi (üzerine + kopya, Word'de açılıyor).
- Sınırlama: uygulama formülleri yeniden hesaplamaz; düzenlemeden sonra (ve yeniden açınca) formül sonuçları eski görünür,
  Excel açınca günceller (düzenleme çubuğunda uyarı var). CSV/XLS/ODS düzenleme yok. Sadece görüntülenen 2000 satır × 100 sütun düzenlenebilir.
- Öğrenilen: `tsc -b` `src/` içine `.js` üretir ve Vite `.tsx` yerine onları çözümler → eski kod paketlenir. Tür denetimi `npm run typecheck`.
  PowerShell COM'da sayı biçimi `NumberFormatLocal` ile verilmeli (tr-TR'de `NumberFormat` bozuluyor).

### v0.7.1 (2026-10-18) — DOC sayfa düzeni ve tablo yakınlaştırma
- Kullanıcı geri bildirimi: DOC metni "kaymış" görünüyordu (telefona yeniden akıtma: iki yana yaslı metinde dev boşluklar,
  `width:auto !important` ile daralan tablo sütunları, `overflow-wrap:anywhere` ile kelime ortasından kırılma).
- Karar: DOC/RTF/ODT artık Word'ün sayfa düzeni gibi 794 px (A4) sayfada, belgenin kendi tablo genişlikleriyle çizilir ve
  ekrana sığdırılır. Times New Roman/Arial/Calibri/Cambria/Courier New için ölçü uyumlu Liberation/Carlito/Caladea yazıları
  (docx-editor ile aynı dosyalar, APK büyümedi).
- Uygulama içi yakınlaştırma (`web/src/zoom`): iki parmak (hareket sırasında transform, bitince CSS zoom) ve +/− düğmeleri
  (`window.__docsappZoom`; yoksa WebView zoom). Excel %100 açılır, tüm tablo genişliği görünene kadar küçülür (en az %10).
- Bilinen: RTF tabloları rtf.js'te desteklenmiyor (satır içi metne dönüşüyor).

### v0.7.2 (2026-10-18) — DOCX sayfa kayması ve yatay sayfalar
- Kayma: Word 2023+ varsayılanı Aptos Android'de yok; yerine Carlito (≈%6 dar, satır kısa) kullanılıyordu → sayfaya fazla metin
  sığıyor, sonraki sayfanın başı yukarı kayıyordu. Çözüm: "DocsApp Metric Sans" (Liberation Sans, OFL; her harf Aptos genişliğine
  ölçeklenmiş, satır kutusu Word'ün Aptos için kullandığı typo ölçüsü 1,2207 em) — `web/scripts/make-aptos-metrics.py`,
  editöre `useFonts(packagedFonts(), aptosFonts())` ile "Aptos/Aptos Display → yedek" eşlemesi.
- Doğrulama: Word COM ile paragraf başına sayfa (Information(3)) ↔ görüntüleyici; Aptos, Calibri, Arial, Times ve antetli
  belgelerde sayfa başları birebir aynı. Öğrenilen: Word kat aralığında satır = tek satır × kat (doğrusal).
- Yatay: editörün "sayfa genişliğine sığdır"ı ilk sayfaya bakıyor; dikey+yatay karışık belgede yatay sayfa taşıyordu.
  `pageWidths` (w:pgSz) ile en geniş sayfaya göre sabit yakınlaştırma; dönmede yeniden hesaplanır.

### v0.7.3 (2026-10-18) — Yatay DOC/RTF/ODT
- DOC dönüştürücüsü sayfa boyutunu vermiyor; sayfa her zaman dikey A4'tü ve yatay belgelerin geniş tabloları sayfadan taşıyordu.
  Sayfa genişliği artık sabit genişlikli içerikten (tablo/görsel) seçiliyor: dikey A4'e sığıyorsa dikey, değilse yatay A4,
  o da yetmezse içerik kadar (`flow/pageSize.ts`). Metin her genişliğe akabildiği için ölçüme katılmıyor.

### v0.8.0 (2026-10-22) — Yeni PPTX motoru
- Kullanıcı sunumu (ds_lec01_giris.pptx, 23 slayt): görseller yok, yerler bozuk, metin kayıyordu. pptx-preview EMF görselleri,
  büyük harf başlıkları, düzen süslerini ve desen dolgularını çizmiyordu.
- Karar: `@aiden0z/pptx-renderer` 1.4.0 (Apache-2.0, PowerPoint çıktısıyla görsel regresyon testli). EMF içindeki bitmap/PDF
  önizlemeleri pdf.js ile çiziliyor; slaytlar kaydırdıkça yükleniyor; dış medya engelli. Bonus: pptxgenjs örneği artık açılıyor.
- Yerel yamalar (`web/patches`, patch-package): EMF görsellere duotone/gri efektleri; yüzdeli satır aralığında sabit 1,19 yerine
  yazı tipinin Office satır kutusu; normAutofit kutularında kayıtlı fontScale'e güven (ikinci küçültme yok, taşma görünür).
- Yazı tipleri: "Tw Cen MT" ve "Tw Cen MT Condensed" için ölçü-uyumlu yedekler (`make-metric-fonts.py twcen`; Tw Cen'de ğ/Ğ/İ yok,
  temel harf genişliği). Sunumda geçen Aptos/Tw Cen/Calibri/Arial/Times/Cambria için yedekler yalnızca gerekince yüklenir.
- Wingdings/Wingdings 3/Symbol madde işaretleri Unicode'a çevriliyor (Ø→➢ vb.); işaret girintiden genişse ilk satır itiliyor.
- Doğrulama: PowerPoint COM ile slayt PNG'leri ↔ tarayıcı ve emülatör. APK +0,3 MB.

### v0.9.0 (2026-10-22) — Klasörler
- Kullanıcı isteği: bir dersin notlarını seçip klasöre koymak, açık klasöre dosya eklemek.
- Karar: uygulama içi (sanal) klasörler. Dosyalar telefondaki yerinde kalır; klasör favoriler gibi URI listesi tutar
  (DataStore "folders" JSON). Bir dosya birden çok klasörde olabilir; klasör silmek dosyaları silmez. Dosya silinir/
  yeniden adlandırılırsa klasörlerden de düşer/güncellenir. Gerçek dizin taşıma reddedildi (MediaStore yazma izni, geri
  alınamaz taşıma, diğer uygulamaların yollarını bozma riski).
- Arayüz: alt gezinmeye "Klasörler" sekmesi; Belgeler'de uzun basınca çoklu seçim + "Klasöre ekle" (mevcut ya da yeni
  klasör); satır menüsünde "Klasöre ekle"; klasör içinde "Dosya ekle" (aramalı çoklu seçim), "Klasörden çıkar",
  yeniden adlandır, sil. `library/Folders.kt` saf fonksiyonları birim testli.

### v0.10.0 (2026-12-27) — Tek parmakla gezinme, dönmede konum, Excel stilleri
- Üstü çizili Excel: JasperReports dosyaları kapalı stilleri de yazıyor (`<strike val="false"/>`); ExcelJS etiketin varlığını
  "açık" sayıyordu. `sheet/normalizeStyles.ts` yalnızca okuma kopyasını temizler; kayıt özgün dosyayı yamamaya devam eder.
  exceljs'i yamamak reddedildi (testler `lib`, uygulama `dist` kullanıyor). Ayrıca 6 haneli renk, kenarlık, satır yüksekliği,
  dikey hizalama ve gizli satır/sütun desteği.
- Dönme: `configChanges` ile aktivite korunuyor; ekranın üstündeki yer kaydırırken kaydedilip yeni düzende geri yükleniyor
  (`zoom/anchor.ts`; resize anında tarayıcı kaydırmayı çoktan değiştirmiş oluyor). Tema değişimi belgeyi yeniden yüklemiyor.
- İki parmak sorunu: WebView sayfa zoom'u + iç kaydırıcı birlikte tek parmağı kilitliyordu. Sayfa zoom'u kapatıldı; her biçim
  kendi kaydırıcısında yakınlaşıyor (`zoom/pinchGesture.ts`). DOCX editörün `zoom` özelliğini kullanır (CSS zoom imleci bozar);
  düz metin yakınlaşınca satırları yeniden kırar; PDF yeni ölçekte keskin çizilir, uzak sayfaların belleği bırakılır.
- Tarama: açık belgenin üstüne ikinci dosya açılmıyordu (launchSingleTop); silinmiş dosya "desteklenmiyor" görünüyordu;
  WebView çökerse uygulama kapanmıyor; "Rapor v1.2" gibi adlarda MIME türü; PPTX metin içi Wingdings okları.
- Yatay ekran: yan menü, kısa üst çubuk, kamera çentiği payı.

### v0.11.0 (2026-12-27) — Büyük dosyalar
- PDF artık bütün olarak yüklenmiyor: pdf.js istediği parçayı `/doc/range/<baş>/<son>` ile diskten okur (`DocumentBytes.kt`,
  `pdf/diskRange.ts`). HTTP `Range` başlığı kullanılmadı; WebView onu yakalanan akışlara kendisi de uyguluyor.
- RTF: Word her görseli bir de sıkıştırılmamış WMF olarak yazıyor (`\nonshppict`, dosyanın %90'ı). Okurken atılıyor.
- Tablolar: yalnız ekrana yakın satırlar çizilir (`rowWindow.ts`, `useRowWindow.ts`); 2.000 satır sınırı kalktı. 12 MB'tan büyük sayfa
  XML'i ExcelJS'e verilmez, `bigXlsx.ts` satırları gerektikçe çözer (yalnız görüntüleme). CSV için `bigCsv.ts`.
- Metin: 2 MB sınırı kalktı; `content-visibility` ile yalnız görünen bloklar yerleştirilir.
- Chromium bir sayfayı 2^25 fiziksel pikselde kesiyor → çok uzun içerik bölümlere ayrılır (`zoom/parts.ts`, `PartBar`).
- Emülatörde (2 GB RAM, debug) ilk görüntü: 208 MB PDF 2,7 sn · 139 MB RTF 16 sn · 100 bin satır XLSX 5 sn · 50 MB CSV 4 sn ·
  55 MB TXT 5 sn · 48 MB JSON 8 sn · 87 MB DOCX 9 sn · 87 MB PPTX 6 sn. Önceki sürüm PDF ve XLSX'i 45 sn'de açamıyordu.

### v0.12.0 (2026-12-27) — Okuma özellikleri
- Piyasa taraması (WPS, Acrobat, Collabora, Librera, MobiOffice, Xodo) sonrası eksikler. Bilerek dışarıda: bulut, hesap, yapay zekâ, OCR.
- Sayfa ile uygulama arasında `reader/readerApi.ts`: her görüntüleyici sunduğu özelliği kaydeder (`features` mesajı), menü ona göre oluşur.
- Arama belge modeli üzerinde (`reader/find.ts`): WebView'in kendi araması yalnız ekrandaki satır/sayfa/slaytı görüyordu. Metin
  katlanmaz, sorgudan desen üretilir (`searchPattern.ts`); "sinif" → "SINIF/Sınıf". Vurgular CSS Highlight API ile, DOM'a dokunmadan.
- PDF: metin katmanı (seçme, kopyalama), bağlantılar, içindekiler, sayfaya git, parola formu. Gece modu CSS süzgeciyle.
- Kaldığın yerden devam (`ReadingStore.kt`): anahtar ad+boyut, çünkü sohbetten açılan dosyanın URI'si her seferinde değişir.
- Yazdır / PDF olarak kaydet: PDF dosyadan, diğerleri sayfadan. Önizleme her şeyi bellekte tutuyor (15 bin hücre 2 GB'lık
  emülatörü dondurdu) → tablo en çok 7.500 hücre (not basılır), metin 300 bin karakter, Word 200 sayfa, sunum 150 slayt.
- Bağlantılar: yalnız dokununca ve yalnız http/https/mailto/tel dış uygulamada açılır.

### v0.13.0 (2026-12-27) — Yeni biçimler ve PDF araçları
- EPUB (`epub/`): bölümler tek sayfada, kitabın CSS'inden yalnız biçim özellikleri alınır (renk/yazı tipi okuyucunun), resimler
  ekrana yaklaşınca açılır. DRM'li kitapta açık ileti. Markdown `marked` ile; HTML kendi stiliyle ama betiksiz (`scopeCss.ts`).
- Resimler (HEIC'i Android JPEG'e çevirir), şablon/makro/slayt gösterisi uzantıları (yalnız görüntüleme), TSV, kod dosyaları.
- Adı ve türü belirsiz dosyada biçim içerikten bulunur (`ContentSniffer.kt`). Resim ve kod dosyaları ana listede gösterilmez.
- RTF tabloları: rtf.js tablo komutlarını bilmiyor → `markTables.ts` hücre sonlarını işaretler, `buildTables.ts` tabloyu kurar.
  İç içe tablo tek hücrede sekmeli metin olarak kalır.
- PDF birleştir / sayfa ayır / resimlerden PDF: PdfBox-Android (yerel, geçici dosyayla; bellek değil boş alan sınırlar, kaynağın
  yaklaşık 3 katı). Android'in kendi API'si yalnız görüntü olarak kopyalayabiliyor. 70 MB birleştirme emülatörde 14 sn.
- EPUB/RTF/DOC/ODT yazdırma da 300 bin karakterle sınırlı (`limitForPrint.ts`).

### v0.14.0 (2026-12-27) — Seçilenleri silme
- Uzun basınca açılan seçim çubuğunda "Sil": dosyalar çöp kutusuna gitmeden diskten silinir, onayda ve sonuçta açılan yer yazar.
  Eski Android sürümleri yalnız MediaStore kaydını silebildiği için dosyanın gerçekten gittiği ayrıca denetlenir.

### v0.15.0 (2026-12-27) — GitHub üzerinden güncelleme
- `update/`: `releases/latest` günde en fazla bir kez okunur (ayarlardan kapanır), yeni sürüm ana ekranda kartla duyurulur. İndirme
  yalnız kullanıcı isteyince başlar; boyut, SHA-256, paket adı, sürüm ve imza denetlenir, kurulumu Android'in ekranı yapar.
- INTERNET izni geldi → görüntüleyici ağdan ayrıldı: APK'da olmayan her web isteğine `DocumentWebView` 403 döner; WebView
  istatistikleri ve adres denetimi (Safe Browsing) kapalı.
- Kalıcı imza anahtarı: `~/.docsapp-signing/` (depo dışında, yedeklenmeli; kaybolursa güncelleme yapılamaz). Yoksa debug anahtarı.
- Yayın: `versionCode` + `versionName` artır → `gradlew exportApk` → `v<sürüm>` etiketli release'e APK'yı ekle. APK'sız release yok sayılır.

### v0.15.1 (2026-12-27) — Ayarlar metni
- Otomatik denetim açıklaması kısaldı. Uygulama içi güncellemenin ilk gerçek denemesi.

### v1.0.1 (2026-12-28) — Deneme sürümü, 1.0.x numaralarına geçiş
- Yalnız sürüm numarası değişti (0.15.1 → 1.0.1); uygulama içi güncellemeyi denemek için. Sonraki sürümler 1.0.x diye sürer.

## 5. Test Stratejisi
- Kotlin: JUnit (format tespiti, repository, ViewModel'lar).
- Web: Vitest (format yönlendirici, XLSX→HTML dönüştürücü).
- **Emülatör** (`Medium_Phone_API_35`): `adb install` + `samples/` dosyalarını `adb push` ile yükleme,
  "Birlikte aç" intent'i ile açma, açık/koyu tema ekran görüntüsü. Gerçek cihaz gerekmiyor.

## 7. Arayüz
- Tasarım sistemi: [DESIGN.md](DESIGN.md) (ui-ux-pro-max ile üretildi).
- Her ekran sonrası UI skill'leri ile denetim: `ui-ux-pro-max` (kurallar), `impeccable` (cilalama/denetim),
  web renderer'lar için `frontend-design`.

## 6. Riskler
| Risk | Önlem |
|---|---|
| docx-editor büyük / mobilde hantal | Faz 0'da ölç; yedek renderer |
| Çok büyük XLSX → WebView bellek | Satır sanallaştırma, sayfalı render |
| pptx-preview kalitesi/lisansı | Faz 0'da kontrol; gerekirse alternatif |
| Eski DOC/PPT dosyaları | v1'de net mesaj + harici uygulamaya yönlendirme |
