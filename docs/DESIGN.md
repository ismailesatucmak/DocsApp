# DocsApp — Tasarım Sistemi

> Kaynak: ui-ux-pro-max (`--design-system`, `--stack jetpack-compose`), doküman okuyucuya uyarlandı.

## Yön: "Kâğıt ve Mürekkep"
Sakin bir okuma aracı. Düz (flat) stil, gölgesiz; hiyerarşi tipografi ve boşlukla kurulur.
**Renk sadece anlam taşır:** dosya türü rozetleri ve tek bir birincil aksiyon. Arayüzün geri kalanı nötr.

## Renkler

| Token | Açık | Koyu |
|---|---|---|
| background | `#F7F6F2` (sıcak kâğıt) | `#121311` |
| surface | `#FFFFFF` | `#1B1C1A` |
| surfaceVariant | `#EFEDE6` | `#262724` |
| onBackground / onSurface | `#1C1B19` | `#ECEAE4` |
| onSurfaceVariant (ikincil metin) | `#5C5A55` | `#A8A59D` |
| outline | `#DAD7CE` | `#3A3B37` |
| primary | `#0F766E` | `#2DD4BF` |
| onPrimary | `#FFFFFF` | `#042F2E` |
| error | `#B42318` | `#F97066` |

### Dosya türü renkleri (rozet zemini %12–16 opaklık, metin/ikon tam renk)

| Tür | Açık | Koyu |
|---|---|---|
| Word (doc, docx, odt, rtf) | `#2563EB` | `#60A5FA` |
| Excel (xls, xlsx, csv, ods) | `#16A34A` | `#4ADE80` |
| PowerPoint (ppt, pptx, odp) | `#EA580C` | `#FB923C` |
| PDF | `#DC2626` | `#F87171` |
| Kitap | `#A16207` | `#EAB308` |
| Resim | `#DB2777` | `#F472B6` |
| Metin (txt, md, json, xml, log) | `#64748B` | `#94A3B8` |
| Diğer | `#7C3AED` | `#A78BFA` |

Renk tek başına gösterge değildir: rozet her zaman uzantıyı da yazar (`DOCX`, `PDF`).

## Tipografi
- Font: **Plus Jakarta Sans** (400/500/600/700), APK içine gömülü (offline).
- Ölçek: displaySmall 32/40 Bold (ekran başlığı) · titleLarge 22/28 SemiBold · titleMedium 16/24 SemiBold
  (dosya adı) · bodyLarge 16/24 · bodyMedium 14/20 · labelMedium 12/16 Medium (meta, rozet).

## Şekil ve boşluk
- Köşe: rozet 10dp, kart 16dp, arama çubuğu ve chip tam yuvarlak, FAB 20dp.
- Boşluk ızgarası 4dp; ekran yan boşluğu 20dp; liste satırı min 64dp; dokunma hedefi ≥ 48dp.

## Ekranlar
**Ana ekran (Belgeler)**
- Büyük başlık "Belgeler" + sağda "PDF araçları" ve ayarlar ikonu (alt sayfa: sürüm, güncelleme, otomatik denetim).
- Yeni sürüm varsa başlığın altında güncelleme kartı.
- Hap şeklinde arama çubuğu.
- Yatay filtre chip'leri: Tümü · Word · Excel · PowerPoint · PDF · Kitap · Metin (sayılarla).
- "Son açılanlar" yatay kartlar (rozet + ad + zaman).
- Dosya listesi: rozet karo | ad (1 satır, ellipsis) + "boyut · tarih" | favori yıldızı.
- FAB (genişletilmiş): "Dosya aç" → sistem dosya seçici.
- Alt gezinme: Belgeler · Son · Favoriler · Klasörler.
- Yatay/tablet (≥600dp): alt gezinme yerine yan menü (rail). Kısa ekranda (<480dp) üst çubuk 48dp.
- Uzun basma → seçim modu: üstte "N seçildi" çubuğu; PDF birleştir, klasöre ekle ve sil (kırmızı) ikonları; satırda yıldız/menü yerine onay kutusu, FAB gizli.

**Klasörler**
- Liste: klasör karosu (44dp, rozetlerle hizalı) + ad + "N dosya · zaman" + ok. FAB: "Yeni klasör".
- Klasör içi: geri + menü (yeniden adlandır, sil), büyük başlık, dosya satırları (menüde "Klasörden çıkar"). FAB: "Dosya ekle".

**Görüntüleyici**
- Üst çubuk: geri, tür rozeti + dosya adı, aksiyonlar: ara · paylaş · menü (başka uygulamada aç, bilgi).
- İçerik WebView'da; web tarafı aynı tokenları CSS değişkeni olarak alır (tema senkronu).
- Excel: alt kısımda sayfa (sheet) sekmeleri. PDF/PPTX: sayfa göstergesi "3 / 12".
- Yükleme: iskelet + ince ilerleme çubuğu; hata: ikon + açıklama + "Başka uygulamada aç".

## Etkileşim ve hareket
- Geçişler 150–250 ms, `FastOutSlowIn`; sistem animasyonları kapalıysa devre dışı.
- Basma geri bildirimi: Material ripple; ölçek animasyonu yok (layout kayması yok).
- İkonlar: tek set, Material Symbols Rounded. Emoji ikon yok.

## Compose kuralları (stack rehberi)
- Tüm renk/tip `MaterialTheme` tokenlarından; sabit renk yok.
- Lazy listelerde `key = id`; ağır iş ViewModel'da; UI state immutable (`ImmutableList`).
- Tip güvenli rotalar (sealed / @Serializable); gezinme olayları ViewModel'dan Channel ile.

## Teslim öncesi kontrol
- [ ] Kontrast ≥ 4.5:1 (her iki tema) · [ ] dokunma hedefleri ≥ 48dp · [ ] TalkBack etiketleri
- [ ] Açık + koyu temada emülatör ekran görüntüsü · [ ] 360dp ve tablet genişliğinde taşma yok
