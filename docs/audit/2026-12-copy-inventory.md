# Kotion Arayüz Metni Envanteri

Kapsam: `src/` altında kullanıcının görebildiği tüm Türkçe metinler (JSX metni, placeholder, title, aria-label, alt, bildirimler, onay metinleri, düğme ve menü etiketleri, boş durumlar, API `error` alanları, sekme başlığı ve meta veriler). Şablon içerikleri (`src/lib/templates.ts`) bu dosyada yok; onlar için `/private/tmp/claude-501/s/573289142664/scratchpad/templates-report.md` dosyasına bakılır.

Yöntem: Metinler TypeScript derleyici API'si ile `src/` altındaki tüm `.ts` ve `.tsx` dosyalarından çıkarıldı (2716 dize ve JSX metni), sınıf adları, içe aktarmalar ve teknik sabitler elendi, kalanlar kaynak kodda yerinde okunarak sınıflandırıldı. Envanterdeki satır numaraları otomatik olarak kaynak dosyayla karşılaştırıldı. İnceleme salt okunurdur; projede hiçbir dosya değiştirilmedi, uygulama tarayıcıda çalıştırılmadı.

## 1. Yazım Kuralları

Envanterdeki düzeltmeler şu kurallara göre yapıldı:

1. **Hitap:** Her yerde "sen". "Yapın", "misiniz", "oturumunuz", "yetkiniz" gibi siz biçimleri kullanılmaz.
2. **Başlık düzeni (her kelimenin ilk harfi büyük):** Sayfa ve pencere başlıkları, bölüm başlıkları, düğmeler, menü öğeleri, sekmeler, ikon düğmelerinin ipuçları (title) ve erişilebilirlik etiketleri (aria-label). "ve", "ile", "veya", "ya da", "da/de", "ki" ve soru eki "mı/mi" küçük kalır ("Emin misin?"). "için" ve "olarak" bu istisnalara girmez ("HTML Olarak İndir").
3. **Cümle düzeni ve nokta:** Bildirimler, hata metinleri, onay soruları, boş durumlar, açıklama satırları ve yönergeler cümle düzeninde yazılır ve noktayla (soruysa soru işaretiyle) biter. Açıklama satırı tam cümle olmasa da noktayla biter (eğik çizgi menüsündeki mevcut kullanım: "Büyük başlık.").
4. **Yer tutucular (placeholder):** Cümle düzeni. Arama ve yazma çağrısı yapanlar üç noktayla biter ("Sayfa ara..."); örnek değer gösterenler noktalama almaz.
5. **Süren işlemler:** Üç noktayla biter ("Oluşturuluyor...", "Davet bekleniyor...").
6. **Sayı ve birim:** Arada boşluk bulunur, ek kesmeyle ayrılır ve okunuşa uyar: "5 MB'tan".
7. **Hata kalıpları:** İstemci bildirimi "X yapılamadı." ("Sayfa oluşturulamadı."), sunucu hatası "X sırasında bir hata oluştu." veya "X yapılırken bir hata oluştu.". "X başarısız." ve "İşlem başarısız." kalıpları kullanılmaz.
8. **Resmî ekler:** "gereklidir", "olmalıdır", "aittir" yerine "gerekli", "olmalı" gibi yalın biçimler.
9. **Emoji ve süs karakterleri:** Arayüzde emoji yok. "✦", "▸", "→" gibi yazı tipine göre değişen karakterler yerine lucide ikonları.
10. **Tire:** Uzun tire ve orta tire kullanılmaz. Envanterdeki kullanıcıya dönük metinlerde bu karakterler yok (doğrulandı); yalnızca kod yorumlarında var.
11. **Klavye kısayolları:** Platforma göre gösterilir (macOS: ⌘K, Windows ve Linux: Ctrl K). Tuş adları "Esc", "Enter" biçiminde yazılır.

## 2. Terim Sözlüğü

| Kavram | Kullanılacak Terim | Bırakılacak Kullanımlar | Not |
|---|---|---|---|
| Not sayfası, doküman | **Sayfa** | Doküman, Not Sayfası, Not, Belge | Arayüzde "Sayfa" ağırlıkta; API hata metinlerinin tamamı "Doküman" diyor. |
| Alt ve üst ilişki | **Alt Sayfa**, **Üst Sayfa** | | Mevcut kullanım doğru. |
| Karşılama ekranı | **Ana Sayfa** | Notlar | Sayfa yolundaki kök bağlantı. |
| Hazır içerik | **Şablon** | Taslak | Taslak "draft" anlamına gelir. |
| Başlıksız sayfa adı | **Adsız** | | Mevcut kullanım tutarlı. |
| Silinenler | **Çöp Kutusu** | | "Çöp Kutusuna Taşı", "Geri Yükle", "Kalıcı Olarak Sil" ("Kalıcı Sil" değil). |
| Paylaşılan kişi | **Kişi** (gerekirse "erişimi olan kişi") | İşbirlikçi | TDK yazımı "iş birlikçi" ve kelime olumsuz çağrışımlı. |
| Roller | **Sahip**, **Düzenleyici**, **Görüntüleyici** | İzleyici | "İzleyici" seyirci demektir. |
| Davet | **Davet** | | Eylemler: "Davet Gönder", "Kabul Et", "Reddet", "Daveti İptal Et". |
| Oturum | **Oturum**; eylemler **Giriş Yap**, **Çıkış Yap**, **Kayıt Ol** | | |
| Hesap bilgileri | **E-posta**, **Şifre** | | TDK "parola"yı önerir; "şifre" yaygın ve tutarlı kullanıldığı için korunuyor. |
| Resim | **Görsel** | Resim | "Kapak Görseli", "İkon Görseli". |
| Sayfa simgesi | **İkon** | Emoji İkon, Görsel İkon | Eylemler: "İkon Ekle", "İkon Görseli Yükle", "İkonu Kaldır". |
| Link | **Bağlantı** | URL (etiket olarak) | "URL" yalnızca adres alanını anlatırken: "URL ile Ekle". |
| Sidebar | **Kenar Çubuğu** | | "Kenar Çubuğunu Aç", "Kenar Çubuğunu Kapat" ("daralt" değil). |
| Export | **Dışa Aktar** | | "HTML Olarak İndir", "PDF Olarak Kaydet". |
| Tema | **Açık Tema**, **Koyu Tema** | Aydınlık Mod, Karanlık Mod | İsteğe bağlı. |
| Hizalama | **Hizala** | Yasla | "Sola Hizala", "Üste Hizala", "Dikeyde Ortala". |
| Bloklar | Metin, Başlık 1-3, Madde Listesi, **Numaralı Liste**, Yapılacaklar, Kod Bloğu, Alıntı, Ayırıcı, Görsel, Tablo, Sütunlar, Sayfa Bağlantısı | Sıralı Liste | Menü açıklaması zaten "Numaralı liste." diyor. |
| Bloğu kopyalama | **Çoğalt** | Kopyala (blok menüsünde) | "Kopyala" yalnızca panoya kopyalama için. |
| Silme fiilleri | **Sil** (içerik yok olur), **Kaldır** (bir şeyden ayırma: favori, ikon, kapak, kişi), **İptal Et** (davet), **Vazgeç** (pencereyi kapatma) | | Onay pencerelerinde "İptal" yerine "Vazgeç" kullanımı doğru ve tutarlı. |

## 3. Özet Sayılar

- Toplam kayıt: **437** (49 dosya).
- Değişmeli: **117**. Önerilir (isteğe bağlı tutarlılık iyileştirmesi): **69**. Değişmedi: **251**.
- Değişiklik gerektiren kayıtların (186) birincil nedene göre dağılımı (toplamı 186 eder): Hitap: 26, İmla ve noktalama: 11, Büyük küçük harf: 31, Terim: 38, Diğer: 80.
- Yalnızca "Değişmeli" kayıtların (117) birincil nedene göre dağılımı: Hitap: 26, İmla ve noktalama: 10, Büyük küçük harf: 28, Terim: 27, Diğer: 26.
- Yalnızca "Önerilir" kayıtların (69) birincil nedene göre dağılımı: Hitap: 0, İmla ve noktalama: 1, Büyük küçük harf: 3, Terim: 11, Diğer: 54.
- Bir kaydın birden çok nedeni olabilir. Nedenin geçtiği kayıt sayısı (örtüşmeli): Hitap: 27, İmla ve noktalama: 18, Büyük küçük harf: 33, Terim: 46, Diğer: 83.
- Emoji verisi (icon-picker.tsx 10-87, 570 karakter) tek kayıt olarak sayıldı.

Durum sütunu: **Değişmeli** kurallara veya sözlüğe aykırı; **Önerilir** yanlış değil ama tutarlılık için değiştirilmesi iyi olur; **Değişmedi** olduğu gibi kalır.

## 4. Dosya Dosya Envanter

### src/app/layout.tsx

Kayıt: 2. Değişmeli: 1. Önerilir: 0. Değişmedi: 1.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 7 | meta veri (title) | `Kotion` | (aynı) | Değişmedi |  |  |
| 8 | meta veri (description) | `Not defteriniz - Notion benzeri kişisel çalışma alanı` | `Notların, fikirlerin ve projelerin için kişisel çalışma alanın.` | Değişmeli | Hitap, İmla ve noktalama | "defteriniz" siz biçimi; kısa çizgi tire gibi kullanılmış; cümle sonunda nokta yok; başka bir ürünün adı açıklamadan çıkarıldı. |

### src/app/(auth)/login/page.tsx

Kayıt: 11. Değişmeli: 2. Önerilir: 2. Değişmedi: 7.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 31 | hata (form) | `Giriş başarısız.` | `Giriş yapılamadı.` | Önerilir | Diğer | Hata kalıbı birliği: "X yapılamadı." |
| 38 | hata (form) | `Bir hata oluştu. Lütfen tekrar deneyin.` | `Bir hata oluştu. Lütfen tekrar dene.` | Değişmeli | Hitap |  |
| 53 | başlık (h1) | `Tekrar Hoş Geldin` | (aynı) | Değişmedi |  |  |
| 56 | alt başlık (cümle) | `Hesabına giriş yap` | `Hesabına giriş yap.` | Değişmeli | İmla ve noktalama | Tam cümle, sonunda nokta olmalı. |
| 69 | form etiketi | `E-posta` | (aynı) | Değişmedi |  | CSS ile büyük harfe çevriliyor; html lang="tr" olduğu için "E-POSTA" doğru üretilir. |
| 76 | yer tutucu | `ornek@email.com` | `ad@ornek.com` | Önerilir | Diğer | email.com gerçek bir alan adı; nötr örnek tercih edilir. |
| 85 | form etiketi | `Şifre` | (aynı) | Değişmedi |  |  |
| 92 | yer tutucu | `••••••••` | (aynı) | Değişmedi |  |  |
| 108 | düğme | `Giriş Yap` | (aynı) | Değişmedi |  |  |
| 114 | cümle (soru) | `Hesabın yok mu?` | (aynı) | Değişmedi |  | Kayıt herkese açık olmayacağı için bu satır ve bağlantı kaldırılmalı veya davet akışına göre yeniden yazılmalı. |
| 119 | bağlantı | `Kayıt Ol` | (aynı) | Değişmedi |  | Aynı not: kapalı kayıt kararına bağlı. |

### src/app/(auth)/register/page.tsx

Kayıt: 13. Değişmeli: 3. Önerilir: 2. Değişmedi: 8.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 32 | hata (form) | `Kayıt başarısız.` | `Kayıt tamamlanamadı.` | Önerilir | Diğer | Hata kalıbı birliği. |
| 39 | hata (form) | `Bir hata oluştu. Lütfen tekrar deneyin.` | `Bir hata oluştu. Lütfen tekrar dene.` | Değişmeli | Hitap |  |
| 54 | başlık (h1) | `Kotion'a Katıl` | (aynı) | Değişmedi |  | Kapalı kayıt kararına göre sayfanın kendisi değişebilir. |
| 57 | alt başlık (cümle) | `Ücretsiz hesap oluştur` | `Ücretsiz hesap oluştur.` | Değişmeli | İmla ve noktalama | Tam cümle, sonunda nokta olmalı. Kapalı kayıt kararıyla "Ücretsiz" vurgusu anlamsızlaşır; "Davetinle hesabını oluştur." düşünülebilir. |
| 70 | form etiketi | `Ad Soyad` | (aynı) | Değişmedi |  |  |
| 77 | yer tutucu | `Adınız Soyadınız` | `Adın ve soyadın` | Değişmeli | Hitap, Büyük küçük harf | Siz biçimi; yer tutucu cümle düzeninde yazılır. |
| 86 | form etiketi | `E-posta` | (aynı) | Değişmedi |  |  |
| 93 | yer tutucu | `ornek@email.com` | `ad@ornek.com` | Önerilir | Diğer | Giriş sayfasıyla aynı. |
| 102 | form etiketi | `Şifre` | (aynı) | Değişmedi |  |  |
| 109 | yer tutucu | `••••••••` | (aynı) | Değişmedi |  |  |
| 125 | düğme | `Kayıt Ol` | (aynı) | Değişmedi |  |  |
| 131 | cümle (soru) | `Zaten hesabın var mı?` | (aynı) | Değişmedi |  |  |
| 136 | bağlantı | `Giriş Yap` | (aynı) | Değişmedi |  |  |

### src/app/(main)/documents/page.tsx

Kayıt: 12. Değişmeli: 4. Önerilir: 0. Değişmedi: 8.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 53 | varsayılan sayfa adı | `Adsız` | (aynı) | Değişmedi |  |  |
| 59 | bildirim (hata) | `Sayfa oluşturulamadı.` | (aynı) | Değişmedi |  |  |
| 67 | bildirim (hata) | `Sayfa oluşturulamadı.` | (aynı) | Değişmedi |  |  |
| 82 | başlık (h2) | `Kotion'a Hoş Geldiniz` | `Kotion'a Hoş Geldin` | Değişmeli | Hitap | Giriş sayfası "Tekrar Hoş Geldin" derken karşılama ekranı siz biçiminde. |
| 85 | cümle | `Notlarınızı, fikirlerinizi ve projelerinizi tek bir yerde organize edin.` | `Notlarını, fikirlerini ve projelerini tek bir yerde topla.` | Değişmeli | Hitap | Siz biçimi; "organize etmek" yerine Türkçe fiil. |
| 96 | durum metni (düğme) | `Oluşturuluyor...` | (aynı) | Değişmedi |  |  |
| 96 | düğme | `Boş Sayfa Oluştur` | (aynı) | Değişmedi |  |  |
| 104 | başlık (h3) | `Kaldığın yerden devam et` | `Kaldığın Yerden Devam Et` | Değişmeli | Büyük küçük harf | Başlıkta her kelime büyük harfle başlar. |
| 116 | yedek metin (başlıksız sayfa) | `Adsız` | (aynı) | Değişmedi |  |  |
| 132 | başlık (h3) | `Taslaklar` | `Şablonlar` | Değişmeli | Terim | Taslak "draft" demektir; kastedilen hazır sayfa şablonları. |
| 145 | filtre düğmesi | `Tümü` | (aynı) | Değişmedi |  |  |
| 173 | durum metni (kart) | `Oluşturuluyor...` | (aynı) | Değişmedi |  |  |

### src/app/(main)/documents/[documentId]/page.tsx

Kayıt: 6. Değişmeli: 0. Önerilir: 1. Değişmedi: 5.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 83 | bildirim (başarı) | `Kaydedilmemiş değişiklikler kurtarıldı.` | `Kaydedilmemiş değişikliklerin geri yüklendi.` | Önerilir | Diğer | "Geri Yükle" terimiyle uyum. |
| 101 | sekme başlığı | `${document.title \|\| "Adsız"} - Kotion` | (aynı) | Değişmedi |  | Ayraç kısa çizgi (hyphen), tire değil; kural ihlali yok. |
| 104 | sekme başlığı | `Kotion` | (aynı) | Değişmedi |  |  |
| 132 | bildirim (hata) | `Değişiklikler kaydedilemedi.` | (aynı) | Değişmedi |  |  |
| 146 | bildirim (hata) | `Değişiklikler kaydedilemedi.` | (aynı) | Değişmedi |  |  |
| 183 | bildirim (başarı) | `Kaydedildi.` | (aynı) | Değişmedi |  |  |

### src/middleware.ts

Kayıt: 2. Değişmeli: 0. Önerilir: 1. Değişmedi: 1.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 47 | API hatası (401) | `Yetkisiz erişim.` | `Oturum bulunamadı. Lütfen tekrar giriş yap.` | Önerilir | Diğer | 401 "kimlik doğrulanmadı" demektir, yetkisizlik değil; /api/auth/me ile aynı ifade kullanılmalı. |
| 58 | API hatası (401) | `Oturum süresi doldu.` | (aynı) | Değişmedi |  |  |

### src/app/api/auth/login/route.ts

Kayıt: 3. Değişmeli: 0. Önerilir: 1. Değişmedi: 2.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 17 | API hatası (400) | `E-posta ve şifre gereklidir.` | `E-posta ve şifre gerekli.` | Önerilir | Diğer | Resmî "-dir" eki; ürün dili samimi. |
| 36 | API hatası (401) | `Geçersiz e-posta veya şifre.` | (aynı) | Değişmedi |  |  |
| 52 | API hatası (500) | `Giriş sırasında bir hata oluştu.` | (aynı) | Değişmedi |  |  |

### src/app/api/auth/me/route.ts

Kayıt: 2. Değişmeli: 0. Önerilir: 0. Değişmedi: 2.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 10 | API hatası (401) | `Oturum bulunamadı.` | (aynı) | Değişmedi |  |  |
| 19 | API hatası (500) | `Oturum kontrolü sırasında bir hata oluştu.` | (aynı) | Değişmedi |  |  |

### src/app/api/auth/register/route.ts

Kayıt: 5. Değişmeli: 2. Önerilir: 1. Değişmedi: 2.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 12 | API hatası (400) | `Tüm alanları doldurun.` | `Lütfen tüm alanları doldur.` | Değişmeli | Hitap |  |
| 21 | API hatası (400) | `Geçerli bir e-posta adresi girin.` | `Geçerli bir e-posta adresi gir.` | Değişmeli | Hitap |  |
| 28 | API hatası (400) | `Şifre en az 6 karakter olmalıdır.` | `Şifre en az 6 karakter olmalı.` | Önerilir | Diğer | Resmî "-dır" eki. |
| 39 | API hatası (409) | `Bu e-posta adresi zaten kullanılıyor.` | (aynı) | Değişmedi |  |  |
| 66 | API hatası (500) | `Kayıt sırasında bir hata oluştu.` | (aynı) | Değişmedi |  |  |

### src/app/api/documents/route.ts

Kayıt: 6. Değişmeli: 3. Önerilir: 2. Değişmedi: 1.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 12 | API hatası (401) | `Yetkisiz erişim.` | `Oturum bulunamadı. Lütfen tekrar giriş yap.` | Önerilir | Diğer | 401 "kimlik doğrulanmadı" demektir, yetkisizlik değil; /api/auth/me ile aynı ifade kullanılmalı. |
| 95 | API hatası (500) | `Dokümanlar alınırken bir hata oluştu.` | `Sayfalar yüklenirken bir hata oluştu.` | Değişmeli | Terim |  |
| 106 | API hatası (401) | `Yetkisiz erişim.` | `Oturum bulunamadı. Lütfen tekrar giriş yap.` | Önerilir | Diğer | 401 "kimlik doğrulanmadı" demektir, yetkisizlik değil; /api/auth/me ile aynı ifade kullanılmalı. |
| 119 | API hatası (403) | `Üst sayfaya erişim yetkiniz yok.` | `Üst sayfaya erişim yetkin yok.` | Değişmeli | Hitap |  |
| 127 | varsayılan sayfa adı | `Adsız` | (aynı) | Değişmedi |  |  |
| 139 | API hatası (500) | `Doküman oluşturulurken bir hata oluştu.` | `Sayfa oluşturulurken bir hata oluştu.` | Değişmeli | Terim |  |

### src/app/api/documents/[documentId]/route.ts

Kayıt: 12. Değişmeli: 8. Önerilir: 4. Değişmedi: 0.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 14 | API hatası (401) | `Yetkisiz erişim.` | `Oturum bulunamadı. Lütfen tekrar giriş yap.` | Önerilir | Diğer | 401 "kimlik doğrulanmadı" demektir, yetkisizlik değil; /api/auth/me ile aynı ifade kullanılmalı. |
| 22 | API hatası (404) | `Doküman bulunamadı.` | `Sayfa bulunamadı.` | Değişmeli | Terim |  |
| 32 | API hatası (500) | `Doküman alınırken bir hata oluştu.` | `Sayfa yüklenirken bir hata oluştu.` | Değişmeli | Terim |  |
| 43 | API hatası (401) | `Yetkisiz erişim.` | `Oturum bulunamadı. Lütfen tekrar giriş yap.` | Önerilir | Diğer | 401 "kimlik doğrulanmadı" demektir, yetkisizlik değil; /api/auth/me ile aynı ifade kullanılmalı. |
| 52 | API hatası (404) | `Doküman bulunamadı.` | `Sayfa bulunamadı.` | Değişmeli | Terim |  |
| 60 | API hatası (403) | `Düzenleme yetkiniz yok.` | `Bu sayfayı düzenleme yetkin yok.` | Değişmeli | Hitap |  |
| 71 | API hatası (403) | `Bu işlem için sahip olmanız gerekiyor.` | `Bu işlemi yalnızca sayfa sahibi yapabilir.` | Değişmeli | Hitap | "sahip olmanız" hem siz biçimi hem de iki anlamlı (bir şeye sahip olmak). |
| 136 | API hatası (500) | `Doküman güncellenirken bir hata oluştu.` | `Sayfa güncellenirken bir hata oluştu.` | Değişmeli | Terim |  |
| 147 | API hatası (401) | `Yetkisiz erişim.` | `Oturum bulunamadı. Lütfen tekrar giriş yap.` | Önerilir | Diğer | 401 "kimlik doğrulanmadı" demektir, yetkisizlik değil; /api/auth/me ile aynı ifade kullanılmalı. |
| 155 | API hatası (404) | `Doküman bulunamadı.` | `Sayfa bulunamadı.` | Değişmeli | Terim |  |
| 162 | API hatası (403) | `Silme yetkisi sadece sayfa sahibine aittir.` | `Sayfayı yalnızca sahibi silebilir.` | Önerilir | Diğer | Resmî ifade; anlam doğru. |
| 177 | API hatası (500) | `Doküman silinirken bir hata oluştu.` | `Sayfa silinirken bir hata oluştu.` | Değişmeli | Terim |  |

### src/app/api/documents/[documentId]/collaborators/route.ts

Kayıt: 8. Değişmeli: 6. Önerilir: 2. Değişmedi: 0.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 13 | API hatası (401) | `Yetkisiz erişim.` | `Oturum bulunamadı. Lütfen tekrar giriş yap.` | Önerilir | Diğer | 401 "kimlik doğrulanmadı" demektir, yetkisizlik değil; /api/auth/me ile aynı ifade kullanılmalı. |
| 21 | API hatası (404) | `Doküman bulunamadı.` | `Sayfa bulunamadı.` | Değişmeli | Terim |  |
| 29 | API hatası (403) | `Bu işlem için sahip olmanız gerekiyor.` | `Bu işlemi yalnızca sayfa sahibi yapabilir.` | Değişmeli | Hitap |  |
| 61 | API hatası (500) | `İşbirlikçiler alınırken bir hata oluştu.` | `Paylaşılan kişiler yüklenirken bir hata oluştu.` | Değişmeli | Terim, İmla ve noktalama | TDK yazımı "iş birlikçi" (ayrı); kelimenin olumsuz çağrışımı da var. Sözlükteki karşılık: "kişi". |
| 72 | API hatası (401) | `Yetkisiz erişim.` | `Oturum bulunamadı. Lütfen tekrar giriş yap.` | Önerilir | Diğer | 401 "kimlik doğrulanmadı" demektir, yetkisizlik değil; /api/auth/me ile aynı ifade kullanılmalı. |
| 81 | API hatası (400) | `Kaldırılacak kullanıcı ID gerekli.` | `Kaldırılacak kullanıcının kimliği gerekli.` | Değişmeli | İmla ve noktalama, Terim | Tamlama eki eksik; "ID" yerine "kimlik". |
| 93 | API hatası (403) | `Yetkiniz yok.` | `Bu işlem için yetkin yok.` | Değişmeli | Hitap |  |
| 117 | API hatası (500) | `İşbirlikçi kaldırılırken bir hata oluştu.` | `Kişi kaldırılırken bir hata oluştu.` | Değişmeli | Terim, İmla ve noktalama |  |

### src/app/api/documents/reorder/route.ts

Kayıt: 3. Değişmeli: 1. Önerilir: 2. Değişmedi: 0.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 10 | API hatası (401) | `Yetkisiz erişim.` | `Oturum bulunamadı. Lütfen tekrar giriş yap.` | Önerilir | Diğer | 401 "kimlik doğrulanmadı" demektir, yetkisizlik değil; /api/auth/me ile aynı ifade kullanılmalı. |
| 20 | API hatası (400) | `orderedIds bir string dizisi olmalı.` | `Geçersiz sıralama verisi.` | Değişmeli | Diğer | Kod tanımlayıcısı ve İngilizce "string" kullanıcıya dönük metinde. |
| 39 | API hatası (500) | `Sıralama güncellenirken hata oluştu.` | `Sıralama güncellenirken bir hata oluştu.` | Önerilir | Diğer | Diğer tüm 500 mesajları "bir hata oluştu" kalıbında. |

### src/app/api/files/[...path]/route.ts

Kayıt: 4. Değişmeli: 0. Önerilir: 1. Değişmedi: 3.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 28 | API hatası (401) | `Yetkisiz erişim.` | `Oturum bulunamadı. Lütfen tekrar giriş yap.` | Önerilir | Diğer | 401 "kimlik doğrulanmadı" demektir, yetkisizlik değil; /api/auth/me ile aynı ifade kullanılmalı. |
| 39 | API hatası (403) | `Erişim reddedildi.` | (aynı) | Değişmedi |  |  |
| 47 | API hatası (404) | `Dosya bulunamadı.` | (aynı) | Değişmedi |  |  |
| 70 | API hatası (404) | `Dosya bulunamadı.` | (aynı) | Değişmedi |  |  |

### src/app/api/invitations/route.ts

Kayıt: 9. Değişmeli: 4. Önerilir: 3. Değişmedi: 2.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 10 | API hatası (401) | `Yetkisiz erişim.` | `Oturum bulunamadı. Lütfen tekrar giriş yap.` | Önerilir | Diğer | 401 "kimlik doğrulanmadı" demektir, yetkisizlik değil; /api/auth/me ile aynı ifade kullanılmalı. |
| 17 | API hatası (400) | `Doküman ID ve e-posta gereklidir.` | `Sayfa kimliği ve e-posta adresi gerekli.` | Değişmeli | Terim, İmla ve noktalama | "Doküman" ve "ID"; tamlama eki eksik. |
| 24 | API hatası (400) | `Geçersiz rol.` | (aynı) | Değişmedi |  |  |
| 33 | API hatası (400) | `Kendinizi davet edemezsiniz.` | `Kendini davet edemezsin.` | Değişmeli | Hitap | Paylaş penceresinde bildirim olarak kullanıcıya gösterilir. |
| 45 | API hatası (404) | `Doküman bulunamadı veya yetkiniz yok.` | `Sayfa bulunamadı veya yetkin yok.` | Değişmeli | Terim, Hitap |  |
| 64 | API hatası (409) | `Bu kişi zaten işbirlikçi.` | `Bu kişinin sayfaya zaten erişimi var.` | Değişmeli | Terim, İmla ve noktalama | Paylaş penceresinde bildirim olarak gösterilir. |
| 90 | API hatası (500) | `Davet gönderilirken bir hata oluştu.` | (aynı) | Değişmedi |  |  |
| 101 | API hatası (401) | `Yetkisiz erişim.` | `Oturum bulunamadı. Lütfen tekrar giriş yap.` | Önerilir | Diğer | 401 "kimlik doğrulanmadı" demektir, yetkisizlik değil; /api/auth/me ile aynı ifade kullanılmalı. |
| 120 | API hatası (500) | `Davetler alınırken bir hata oluştu.` | `Davetler yüklenirken bir hata oluştu.` | Önerilir | Diğer | Okuma hatalarında tek fiil: "yüklenirken". |

### src/app/api/invitations/[invitationId]/route.ts

Kayıt: 7. Değişmeli: 1. Önerilir: 2. Değişmedi: 4.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 12 | API hatası (401) | `Yetkisiz erişim.` | `Oturum bulunamadı. Lütfen tekrar giriş yap.` | Önerilir | Diğer | 401 "kimlik doğrulanmadı" demektir, yetkisizlik değil; /api/auth/me ile aynı ifade kullanılmalı. |
| 20 | API hatası (400) | `Geçersiz durum. ACCEPTED veya DECLINED olmalı.` | `Geçersiz davet yanıtı.` | Değişmeli | Diğer | İngilizce enum adları kullanıcıya dönük metinde. |
| 35 | API hatası (404) | `Davet bulunamadı.` | (aynı) | Değişmedi |  |  |
| 73 | API hatası (500) | `Davet güncellenirken bir hata oluştu.` | (aynı) | Değişmedi |  |  |
| 84 | API hatası (401) | `Yetkisiz erişim.` | `Oturum bulunamadı. Lütfen tekrar giriş yap.` | Önerilir | Diğer | 401 "kimlik doğrulanmadı" demektir, yetkisizlik değil; /api/auth/me ile aynı ifade kullanılmalı. |
| 99 | API hatası (404) | `Davet bulunamadı veya iptal edilemez.` | (aynı) | Değişmedi |  |  |
| 112 | API hatası (500) | `Davet iptal edilirken bir hata oluştu.` | (aynı) | Değişmedi |  |  |

### src/app/api/search/route.ts

Kayıt: 2. Değişmeli: 0. Önerilir: 1. Değişmedi: 1.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 10 | API hatası (401) | `Yetkisiz erişim.` | `Oturum bulunamadı. Lütfen tekrar giriş yap.` | Önerilir | Diğer | 401 "kimlik doğrulanmadı" demektir, yetkisizlik değil; /api/auth/me ile aynı ifade kullanılmalı. |
| 61 | API hatası (500) | `Arama sırasında bir hata oluştu.` | (aynı) | Değişmedi |  |  |

### src/app/api/upload/route.ts

Kayıt: 5. Değişmeli: 1. Önerilir: 2. Değişmedi: 2.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 14 | API hatası (401) | `Yetkisiz erişim.` | `Oturum bulunamadı. Lütfen tekrar giriş yap.` | Önerilir | Diğer | 401 "kimlik doğrulanmadı" demektir, yetkisizlik değil; /api/auth/me ile aynı ifade kullanılmalı. |
| 22 | API hatası (400) | `Dosya bulunamadı.` | `Yüklenecek dosya seçilmedi.` | Önerilir | Diğer | İstekte dosya yok; 404 anlamındaki "bulunamadı" ile karışıyor. |
| 41 | API hatası (400) | `Desteklenmeyen dosya türü. Sadece JPEG, PNG, GIF ve WebP desteklenir.` | (aynı) | Değişmedi |  |  |
| 50 | API hatası (400) | `Dosya boyutu 5MB'dan büyük olamaz.` | `Dosya boyutu 5 MB'tan büyük olamaz.` | Değişmeli | İmla ve noktalama | Sayı ile birim arasında boşluk; "megabayt" sert ünsüzle bittiği için ek "-tan". |
| 69 | API hatası (500) | `Dosya yüklenirken bir hata oluştu.` | (aynı) | Değişmedi |  |  |

### src/components/banner.tsx

Kayıt: 8. Değişmeli: 3. Önerilir: 2. Değişmedi: 3.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 27 | bildirim (hata) | `Silme başarısız.` | `Sayfa silinemedi.` | Önerilir | Diğer | Hata kalıbı birliği. |
| 30 | bildirim (başarı) | `Sayfa kalıcı olarak silindi.` | (aynı) | Değişmedi |  |  |
| 34 | bildirim (hata) | `Silme başarısız.` | `Sayfa silinemedi.` | Önerilir | Diğer |  |
| 41 | cümle (uyarı bandı) | `Bu sayfa çöp kutusunda.` | (aynı) | Değişmedi |  |  |
| 47 | düğme | `Geri Yükle` | (aynı) | Değişmedi |  |  |
| 54 | düğme | `Kalıcı Sil` | `Kalıcı Olarak Sil` | Değişmeli | Terim | Çöp kutusu penceresindeki ipucu "Kalıcı Olarak Sil"; tek biçim kullanılmalı. |
| 59 | onay metni | `Bu sayfayı kalıcı olarak silmek istediğinize emin misiniz? Bu işlem geri alınamaz.` | `Bu sayfayı kalıcı olarak silmek istediğine emin misin? Bu işlem geri alınamaz.` | Değişmeli | Hitap |  |
| 60 | düğme (onay) | `Kalıcı Sil` | `Kalıcı Olarak Sil` | Değişmeli | Terim |  |

### src/components/breadcrumb.tsx

Kayıt: 5. Değişmeli: 1. Önerilir: 1. Değişmedi: 3.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 28 | erişilebilirlik etiketi (nav) | `Sayfa yolu` | `Sayfa Yolu` | Önerilir | Büyük küçük harf | Etiket; başlık düzeni. |
| 30 | bağlantı (kök) | `Notlar` | `Ana Sayfa` | Değişmeli | Terim | Karşılama ekranına gider; "Not" terimi sözlükte yok. |
| 37 | kısaltma işareti | `…` | (aynı) | Değişmedi |  |  |
| 46 | yedek metin (başlıksız sayfa) | `Adsız` | (aynı) | Değişmedi |  |  |
| 53 | yedek metin (başlıksız sayfa) | `Adsız` | (aynı) | Değişmedi |  |  |

### src/components/confirm-modal.tsx

Kayıt: 3. Değişmeli: 1. Önerilir: 0. Değişmedi: 2.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 21 | pencere başlığı (varsayılan) | `Emin misiniz?` | `Emin misin?` | Değişmeli | Hitap |  |
| 22 | düğme (varsayılan) | `Onayla` | (aynı) | Değişmedi |  |  |
| 23 | düğme (varsayılan) | `Vazgeç` | (aynı) | Değişmedi |  |  |

### src/components/cover.tsx

Kayıt: 2. Değişmeli: 0. Önerilir: 0. Değişmedi: 2.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 15 | alt metin | `Kapak görseli` | (aynı) | Değişmedi |  |  |
| 25 | düğme | `Kapağı Kaldır` | (aynı) | Değişmedi |  |  |

### src/components/title.tsx

Kayıt: 1. Değişmeli: 0. Önerilir: 0. Değişmedi: 1.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 42 | yer tutucu (sayfa başlığı) | `Adsız` | (aynı) | Değişmedi |  |  |

### src/components/session-expired-dialog.tsx

Kayıt: 3. Değişmeli: 2. Önerilir: 0. Değişmedi: 1.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 27 | pencere başlığı | `Oturumunuz sona erdi` | `Oturumun Sona Erdi` | Değişmeli | Hitap, Büyük küçük harf |  |
| 30 | cümle | `Oturumunuzun süresi dolmuş veya başka bir yerden çıkış yapılmış. Kaydetmediğiniz değişiklikler kaybolmuş olabilir. Lütfen tekrar giriş yapın.` | `Oturumunun süresi dolmuş veya başka bir yerden çıkış yapılmış. Kaydetmediğin değişiklikler kaybolmuş olabilir. Lütfen tekrar giriş yap.` | Değişmeli | Hitap | Kod, açık sayfanın son içeriğini tarayıcıda saklayıp girişten sonra geri yüklüyor; metin bu güvenceyi vermiyor. Oturum akışı düzeltilirken metin de buna göre yeniden yazılabilir. |
| 42 | düğme | `Giriş Yap` | (aynı) | Değişmedi |  |  |

### src/components/share-dialog.tsx

Kayıt: 29. Değişmeli: 12. Önerilir: 6. Değişmedi: 11.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 55 | pencere başlığı | `Emin misiniz?` | `Emin misin?` | Değişmeli | Hitap | Ortak ConfirmModal bileşeninin yerel kopyası; ortak bileşen kullanılmalı. |
| 66 | düğme | `Vazgeç` | (aynı) | Değişmedi |  |  |
| 72 | düğme (onay) | `Kaldır` | `Kişi kaldırmada "Kaldır", davet iptalinde "Daveti İptal Et"` | Değişmeli | Diğer | Aynı düğme davet iptalinde de "Kaldır" yazıyor; eyleme göre etiket verilmeli. |
| 91 | seçenek (rol) | `Düzenleyici` | (aynı) | Değişmedi |  |  |
| 91 | açıklama (rol) | `Görüntüleyebilir ve düzenleyebilir` | `Görüntüleyebilir ve düzenleyebilir.` | Değişmeli | İmla ve noktalama | Tam cümle, nokta eksik. |
| 92 | seçenek (rol) | `İzleyici` | `Görüntüleyici` | Değişmeli | Terim | "İzleyici" seyirci demek; açıklama da "görüntüleyebilir" diyor. |
| 92 | açıklama (rol) | `Sadece görüntüleyebilir` | `Sadece görüntüleyebilir.` | Değişmeli | İmla ve noktalama |  |
| 200 | bildirim (hata, yedek) | `Davet gönderilemedi.` | (aynı) | Değişmedi |  |  |
| 204 | bildirim (başarı) | `${email} adresine davet gönderildi.` | (aynı) | Değişmedi |  |  |
| 208 | bildirim (hata) | `Davet gönderilirken hata oluştu.` | `Davet gönderilemedi.` | Önerilir | Diğer | Aynı işlev için iki farklı hata metni (satır 200). |
| 216 | onay metni | `${name} kişisini bu nottan kaldırmak istediğinize emin misiniz?` | `${name} adlı kişiyi bu sayfadan kaldırmak istediğine emin misin?` | Değişmeli | Hitap, Terim | "nottan" yerine "sayfadan". |
| 224 | bildirim (hata) | `Kaldırma başarısız.` | `Kişi kaldırılamadı.` | Önerilir | Diğer |  |
| 227 | bildirim (başarı) | `${name} kaldırıldı.` | (aynı) | Değişmedi |  |  |
| 230 | bildirim (hata) | `Kaldırma başarısız.` | `Kişi kaldırılamadı.` | Önerilir | Diğer |  |
| 239 | onay metni | `${invEmail} adresine gönderilen daveti iptal etmek istediğinize emin misiniz?` | `${invEmail} adresine gönderilen daveti iptal etmek istediğine emin misin?` | Değişmeli | Hitap |  |
| 246 | bildirim (hata) | `İptal başarısız.` | `Davet iptal edilemedi.` | Önerilir | Diğer |  |
| 249 | bildirim (başarı) | `${invEmail} daveti iptal edildi.` | `${invEmail} adresine gönderilen davet iptal edildi.` | Değişmeli | İmla ve noktalama | "e-posta daveti" tamlaması bozuk. |
| 252 | bildirim (hata) | `İptal başarısız.` | `Davet iptal edilemedi.` | Önerilir | Diğer |  |
| 269 | pencere başlığı | `Not Sayfasını Paylaş` | `Sayfayı Paylaş` | Değişmeli | Terim |  |
| 285 | yer tutucu | `E-posta adresi` | (aynı) | Değişmedi |  |  |
| 301 | düğme | `Davet Gönder` | (aynı) | Değişmedi |  |  |
| 340 | rozet (rol) | `Düzenleyici` | (aynı) | Değişmedi |  |  |
| 344 | rozet (rol) | `İzleyici` | `Görüntüleyici` | Değişmeli | Terim |  |
| 364 | avatar yer tutucu | `?` | `(lucide Mail veya UserRound ikonu)` | Önerilir | Diğer | Soru işareti karakteri yerine ikon. |
| 369 | durum metni | `Davet bekleniyor...` | (aynı) | Değişmedi |  |  |
| 374 | rozet (rol) | `Düzenleyici` | (aynı) | Değişmedi |  |  |
| 374 | rozet (rol) | `İzleyici` | `Görüntüleyici` | Değişmeli | Terim |  |
| 380 | ipucu (title) | `Daveti iptal et` | `Daveti İptal Et` | Değişmeli | Büyük küçük harf |  |
| 391 | boş durum | `Henüz kimseyle paylaşılmadı.` | (aynı) | Değişmedi |  |  |

### src/components/search-command.tsx

Kayıt: 4. Değişmeli: 1. Önerilir: 1. Değişmedi: 2.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 150 | yer tutucu | `Sayfa ara...` | (aynı) | Değişmedi |  |  |
| 155 | klavye ipucu | `ESC` | `Esc` | Önerilir | Büyük küçük harf | Tuş adı; kenar çubuğundaki kısayol gösterimiyle aynı biçimde. |
| 162 | boş durum | `Sonuç bulunamadı.` | (aynı) | Değişmedi |  |  |
| 167 | ipucu cümlesi | `Aramak için yazmaya başlayın...` | `Aramak için yazmaya başla...` | Değişmeli | Hitap |  |

### src/components/toolbar.tsx

Kayıt: 13. Değişmeli: 6. Önerilir: 3. Değişmedi: 4.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 42 | erişilebilirlik etiketi | `Dışa aktar` | `Dışa Aktar` | Önerilir | Büyük küçük harf | Görünen metinle aynı olduğu için aria-label gereksiz; kalacaksa görünen metinle birebir aynı olmalı. |
| 46 | düğme | `Dışa Aktar` | (aynı) | Değişmedi |  |  |
| 59 | bildirim (hata) | `Dışa aktarma başarısız.` | `Sayfa dışa aktarılamadı.` | Önerilir | Diğer |  |
| 67 | menü öğesi | `HTML olarak indir` | `HTML Olarak İndir` | Değişmeli | Büyük küçük harf |  |
| 76 | bildirim (hata) | `Dışa aktarma başarısız.` | `Sayfa dışa aktarılamadı.` | Önerilir | Diğer |  |
| 84 | menü öğesi | `PDF olarak kaydet` | `PDF Olarak Kaydet` | Değişmeli | Büyük küçük harf |  |
| 96 | düğme | `Paylaş` | (aynı) | Değişmedi |  |  |
| 120 | erişilebilirlik etiketi | `İkonu kaldır` | `İkonu Kaldır` | Değişmeli | Büyük küçük harf | İkon seçicideki düğme "İkonu Kaldır". |
| 137 | düğme | `Emoji İkon` | `İkon Ekle` | Değişmeli | Terim, Diğer | Emoji kaldırılıyor; düğme zaten ikon seçiciyi açıyor. |
| 144 | düğme | `Görsel İkon` | `İkon Görseli Yükle` | Değişmeli | Terim | Eylem belirtmiyor; "Kapak Ekle" ile aynı kalıpta fiil içermeli. |
| 154 | düğme | `Kapak Ekle` | (aynı) | Değişmedi |  |  |
| 180 | pencere başlığı | `Görsel İkon Yükle` | `İkon Görseli Yükle` | Değişmeli | Terim | Düğmeyle aynı ad. |
| 192 | pencere başlığı | `Kapak Görseli Ekle` | (aynı) | Değişmedi |  |  |

### src/components/icon-picker.tsx

Kayıt: 22. Değişmeli: 15. Önerilir: 1. Değişmedi: 6.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 9 | kategori adı (emoji sekmesi) | `Sık Kullanılan` | `(emoji sekmesiyle birlikte kaldırılır)` | Değişmeli | Diğer | Emoji kararı: sekme kaldırılırsa bu ad da gider. |
| 14 | kategori adı (emoji sekmesi) | `Yüzler` | `(emoji sekmesiyle birlikte kaldırılır)` | Değişmeli | Diğer | Emoji kararı: sekme kaldırılırsa bu ad da gider. |
| 26 | kategori adı (emoji sekmesi) | `El Hareketleri` | `(emoji sekmesiyle birlikte kaldırılır)` | Değişmeli | Diğer | Emoji kararı: sekme kaldırılırsa bu ad da gider. |
| 32 | kategori adı (emoji sekmesi) | `Hayvanlar` | `(emoji sekmesiyle birlikte kaldırılır)` | Değişmeli | Diğer | Emoji kararı: sekme kaldırılırsa bu ad da gider. |
| 40 | kategori adı (emoji sekmesi) | `Doğa` | `(emoji sekmesiyle birlikte kaldırılır)` | Değişmeli | Diğer | Emoji kararı: sekme kaldırılırsa bu ad da gider. |
| 45 | kategori adı (emoji sekmesi) | `Yiyecek` | `(emoji sekmesiyle birlikte kaldırılır)` | Değişmeli | Diğer | Emoji kararı: sekme kaldırılırsa bu ad da gider. |
| 53 | kategori adı (emoji sekmesi) | `Aktiviteler` | `(emoji sekmesiyle birlikte kaldırılır)` | Değişmeli | Diğer | Emoji kararı: sekme kaldırılırsa bu ad da gider. |
| 59 | kategori adı (emoji sekmesi) | `Seyahat` | `(emoji sekmesiyle birlikte kaldırılır)` | Değişmeli | Diğer | Emoji kararı: sekme kaldırılırsa bu ad da gider. |
| 66 | kategori adı (emoji sekmesi) | `Nesneler` | `(emoji sekmesiyle birlikte kaldırılır)` | Değişmeli | Diğer | Emoji kararı: sekme kaldırılırsa bu ad da gider. |
| 76 | kategori adı (emoji sekmesi) | `Semboller` | `(emoji sekmesiyle birlikte kaldırılır)` | Değişmeli | Diğer | Emoji kararı: sekme kaldırılırsa bu ad da gider. |
| 84 | kategori adı (emoji sekmesi) | `Bayraklar` | `(emoji sekmesiyle birlikte kaldırılır)` | Değişmeli | Diğer | Emoji kararı: sekme kaldırılırsa bu ad da gider. |
| 10-87 | veri (570 emoji karakteri) | `EMOJI_CATEGORIES içindeki emoji listeleri` | `(kaldırılır)` | Değişmeli | Diğer | Arayüzde emoji kullanılmayacak; sayfa ikonu olarak yalnızca lucide ikonları ve yüklenen görseller kalmalı. Mevcut sayfalarda kayıtlı emoji ikonlar için geçiş planı gerekir. |
| 153 | sekme | `😀 Emoji` | `(sekme kaldırılır)` | Değişmeli | Diğer | Etikette emoji var. |
| 163 | sekme | `✦ İkonlar` | `İkonlar` | Değişmeli | Diğer | Süs karakteri (U+2726) cihaza göre değişir; gerekirse lucide ikonu. |
| 164 | rozet | `1700+` | `(Object.keys(icons).length değerinden üretilir)` | Önerilir | Diğer | Elle yazılmış sayı; kurulu pakette 1703 ikon var. |
| 174 | yer tutucu (emoji sekmesi) | `Kategori ara (örn. yüz, hayvan)...` | `(emoji sekmesiyle birlikte kaldırılır)` | Değişmeli | Diğer |  |
| 174 | yer tutucu (ikon sekmesi) | `İkon ara (örn. home, star, lock)...` | (aynı) | Değişmedi |  | Arama yalnızca İngilizce ikon adlarında ve Türkçe kategori adlarında çalışıyor; örnekler bu yüzden İngilizce. |
| 183 | etiket | `Renk:` | (aynı) | Değişmedi |  |  |
| 242 | sayaç | `({iconNames.length})` | (aynı) | Değişmedi |  |  |
| 261 | boş durum | `Sonuç bulunamadı.` | (aynı) | Değişmedi |  |  |
| 274 | düğme | `İkonu Kaldır` | (aynı) | Değişmedi |  |  |
| 250 | ipucu (title) | `{iconName}` | (aynı) | Değişmedi |  | İpucu İngilizce lucide adını gösteriyor (ör. BookOpen); Türkçe karşılığı yok, bilinen sınırlama. |

### src/components/page-icon.tsx

Kayıt: 28. Değişmeli: 0. Önerilir: 4. Değişmedi: 24.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 8 | ipucu (renk adı) | `Gri` | (aynı) | Değişmedi |  |  |
| 9 | ipucu (renk adı) | `Kahverengi` | (aynı) | Değişmedi |  |  |
| 10 | ipucu (renk adı) | `Turuncu` | (aynı) | Değişmedi |  |  |
| 11 | ipucu (renk adı) | `Sarı` | (aynı) | Değişmedi |  |  |
| 12 | ipucu (renk adı) | `Yeşil` | (aynı) | Değişmedi |  |  |
| 13 | ipucu (renk adı) | `Mavi` | (aynı) | Değişmedi |  |  |
| 14 | ipucu (renk adı) | `Mor` | (aynı) | Değişmedi |  |  |
| 15 | ipucu (renk adı) | `Pembe` | (aynı) | Değişmedi |  |  |
| 16 | ipucu (renk adı) | `Kırmızı` | (aynı) | Değişmedi |  |  |
| 20 | kategori adı (ikon) | `Oklar ve Yönler` | (aynı) | Değişmedi |  |  |
| 21 | kategori adı (ikon) | `Dosya ve Belge` | (aynı) | Değişmedi |  | Buradaki "Belge" ikon türünü anlatır, sayfa kavramını değil. |
| 22 | kategori adı (ikon) | `İletişim` | (aynı) | Değişmedi |  |  |
| 23 | kategori adı (ikon) | `Medya` | (aynı) | Değişmedi |  |  |
| 24 | kategori adı (ikon) | `Hava ve Doğa` | (aynı) | Değişmedi |  |  |
| 25 | kategori adı (ikon) | `Araçlar` | `Ulaşım ve Seyahat` | Önerilir | Terim | "Araçlar" alet anlamına da gelir; içerik taşıt, harita ve pusula ikonları. |
| 26 | kategori adı (ikon) | `Şekiller` | (aynı) | Değişmedi |  |  |
| 27 | kategori adı (ikon) | `Cihazlar` | (aynı) | Değişmedi |  |  |
| 28 | kategori adı (ikon) | `Ev ve Bina` | (aynı) | Değişmedi |  |  |
| 29 | kategori adı (ikon) | `Yiyecek ve İçecek` | (aynı) | Değişmedi |  |  |
| 30 | kategori adı (ikon) | `Sağlık` | (aynı) | Değişmedi |  |  |
| 31 | kategori adı (ikon) | `Finans` | (aynı) | Değişmedi |  |  |
| 32 | kategori adı (ikon) | `Güvenlik` | (aynı) | Değişmedi |  |  |
| 33 | kategori adı (ikon) | `Düzenleme` | (aynı) | Değişmedi |  |  |
| 34 | kategori adı (ikon) | `Grafik ve Veri` | `Grafik ve Zaman` | Önerilir | Terim | İçeriğin yarısı takvim, saat ve zamanlayıcı ikonları. |
| 35 | kategori adı (ikon) | `Navigasyon` | `Arayüz ve Düzen` | Önerilir | Terim | İçerik menü, panel, ızgara ve filtre ikonları; yol bulma değil. |
| 36 | kategori adı (ikon) | `Sosyal ve İnsan` | `Kişiler ve Paylaşım` | Önerilir | Terim | Bozuk tamlama. |
| 37 | kategori adı (ikon) | `Eğitim` | (aynı) | Değişmedi |  |  |
| 44 | kategori adı (ikon) | `Diğer` | (aynı) | Değişmedi |  |  |

### src/components/image-upload-dialog.tsx

Kayıt: 11. Değişmeli: 3. Önerilir: 1. Değişmedi: 7.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 15 | pencere başlığı (varsayılan) | `Görsel Ekle` | (aynı) | Değişmedi |  |  |
| 53 | hata (form) | `Sadece JPEG, PNG, GIF ve WebP desteklenir.` | (aynı) | Değişmedi |  |  |
| 57 | hata (form) | `Dosya boyutu 5MB'dan büyük olamaz.` | `Dosya boyutu 5 MB'tan büyük olamaz.` | Değişmeli | İmla ve noktalama |  |
| 76 | hata (form, yedek) | `Yükleme başarısız.` | `Görsel yüklenemedi.` | Önerilir | Diğer |  |
| 79 | hata (form) | `Yükleme sırasında bir hata oluştu.` | (aynı) | Değişmedi |  |  |
| 138 | sekme | `Dosya Yükle` | (aynı) | Değişmedi |  |  |
| 152 | sekme | `URL ile Ekle` | (aynı) | Değişmedi |  |  |
| 190 | yönerge cümlesi | `Tıklayın veya sürükleyin` | `Dosya seçmek için tıkla veya dosyayı buraya sürükle.` | Değişmeli | Hitap, İmla ve noktalama | Siz biçimi, nokta yok; neyin sürükleneceği belirsiz. |
| 193 | açıklama | `PNG, JPG, GIF, WebP (maks 5MB)` | `JPEG, PNG, GIF veya WebP (en fazla 5 MB)` | Değişmeli | İmla ve noktalama | "maks" noktasız kısaltma; "5MB" bitişik; hata metni "JPEG" derken burada "JPG". |
| 216 | yer tutucu | `https://ornek.com/gorsel.png` | (aynı) | Değişmedi |  |  |
| 225 | düğme | `Görseli Ekle` | (aynı) | Değişmedi |  |  |

### src/components/page-link-dialog.tsx

Kayıt: 4. Değişmeli: 0. Önerilir: 0. Değişmedi: 4.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 104 | pencere başlığı | `Sayfa Bağlantısı Ekle` | (aynı) | Değişmedi |  |  |
| 121 | yer tutucu | `Sayfa ara...` | (aynı) | Değişmedi |  |  |
| 140 | boş durum (arama) | `Sonuç bulunamadı.` | (aynı) | Değişmedi |  |  |
| 140 | boş durum | `Henüz sayfa yok.` | (aynı) | Değişmedi |  |  |

### src/components/sidebar/sidebar.tsx

Kayıt: 11. Değişmeli: 5. Önerilir: 0. Değişmedi: 6.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 78 | varsayılan sayfa adı | `Adsız` | (aynı) | Değişmedi |  |  |
| 117 | marka | `Kotion` | (aynı) | Değişmedi |  |  |
| 121 | erişilebilirlik etiketi | `Kenar çubuğunu daralt` | `Kenar Çubuğunu Kapat` | Değişmeli | Büyük küçük harf, Terim | Düğme çubuğu daraltmıyor, kapatıyor; karşılığı "Kenar Çubuğunu Aç". |
| 138 | düğme | `Ara` | (aynı) | Değişmedi |  |  |
| 140 | klavye ipucu | `⌘K` | `macOS: ⌘K, Windows ve Linux: Ctrl K` | Değişmeli | Diğer | Kısayol kodda hem ⌘ hem Ctrl ile çalışıyor ama gösterim yalnızca Mac simgesi; platforma göre üretilmeli. |
| 149 | düğme | `Yeni Sayfa` | (aynı) | Değişmedi |  |  |
| 162 | bölüm başlığı | `Favoriler` | (aynı) | Değişmedi |  |  |
| 170 | bölüm başlığı | `Not Sayfaları` | `Sayfalar` | Değişmeli | Terim |  |
| 181 | sürüm bilgisi | `Kotion v1.5.0` | `Kotion v${version} (package.json değerinden)` | Değişmeli | Diğer | Sürüm elle yazılmış; proje kuralı tek merkezden okunmasını istiyor. |
| 192 | düğme | `Çöp Kutusu` | (aynı) | Değişmedi |  |  |
| 210 | erişilebilirlik etiketi | `Kenar çubuğunu aç` | `Kenar Çubuğunu Aç` | Değişmeli | Büyük küçük harf |  |

### src/components/sidebar/document-list.tsx

Kayıt: 6. Değişmeli: 0. Önerilir: 2. Değişmedi: 4.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 76 | varsayılan sayfa adı | `Adsız` | (aynı) | Değişmedi |  |  |
| 80 | bildirim (hata) | `Sayfa oluşturulamadı.` | (aynı) | Değişmedi |  |  |
| 89 | bildirim (hata) | `Sayfa oluşturulamadı.` | (aynı) | Değişmedi |  |  |
| 109 | bildirim (hata) | `Sıralama kaydedilemedi.` | (aynı) | Değişmedi |  |  |
| 166 | boş durum | `Favori sayfa yok.` | `Henüz favori sayfan yok.` | Önerilir | Diğer | Diğer boş durumlar "Henüz ..." kalıbında. |
| 166 | boş durum | `Sayfa yok.` | `Henüz sayfa yok.` | Önerilir | Diğer | Sayfa bağlantısı penceresinde aynı durum "Henüz sayfa yok." |

### src/components/sidebar/invitation-list.tsx

Kayıt: 8. Değişmeli: 2. Önerilir: 2. Değişmedi: 4.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 51 | bildirim (hata) | `İşlem başarısız.` | `Davet yanıtlanamadı.` | Önerilir | Diğer | Neyin başarısız olduğu belli değil. |
| 55 | bildirim (başarı) | `Davet kabul edildi.` | (aynı) | Değişmedi |  |  |
| 58 | bildirim (başarı) | `Davet reddedildi.` | (aynı) | Değişmedi |  |  |
| 62 | bildirim (hata) | `İşlem başarısız.` | `Davet yanıtlanamadı.` | Önerilir | Diğer |  |
| 72 | bölüm başlığı | `Davetler ({invitations.length})` | (aynı) | Değişmedi |  |  |
| 84 | açıklama | `{inviter.name} tarafından` | `Davet eden: {inviter.name}` | Değişmeli | İmla ve noktalama | Yüklemsiz, yarım kalmış ifade. |
| 92 | düğme | `Kabul` | `Kabul Et` | Değişmeli | Diğer | Yanındaki düğme fiil ("Reddet"), bu ad; ikisi de fiil olmalı. |
| 99 | düğme | `Reddet` | (aynı) | Değişmedi |  |  |

### src/components/sidebar/item.tsx

Kayıt: 9. Değişmeli: 2. Önerilir: 2. Değişmedi: 5.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 72 | bildirim (hata) | `Sayfa çöp kutusuna taşınamadı.` | (aynı) | Değişmedi |  |  |
| 82 | bildirim (hata) | `Sayfa çöp kutusuna taşınamadı.` | (aynı) | Değişmedi |  |  |
| 96 | bildirim (hata) | `İşlem başarısız.` | `Favoriler güncellenemedi.` | Önerilir | Diğer |  |
| 102 | bildirim (hata) | `İşlem başarısız.` | `Favoriler güncellenemedi.` | Önerilir | Diğer |  |
| 168 | erişilebilirlik etiketi | `Sayfa menüsü` | `Sayfa Menüsü` | Değişmeli | Büyük küçük harf |  |
| 185 | menü öğesi | `Favorilerden Kaldır` | (aynı) | Değişmedi |  |  |
| 185 | menü öğesi | `Favorilere Ekle` | (aynı) | Değişmedi |  |  |
| 192 | menü öğesi | `Çöp Kutusuna Taşı` | (aynı) | Değişmedi |  |  |
| 203 | erişilebilirlik etiketi | `Alt sayfa ekle` | `Alt Sayfa Ekle` | Değişmeli | Büyük küçük harf |  |

### src/components/sidebar/shared-list.tsx

Kayıt: 1. Değişmeli: 0. Önerilir: 0. Değişmedi: 1.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 38 | bölüm başlığı | `Paylaşılanlar` | (aynı) | Değişmedi |  |  |

### src/components/sidebar/trash-box.tsx

Kayıt: 17. Değişmeli: 6. Önerilir: 4. Değişmedi: 7.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 64 | bildirim (hata) | `Geri yükleme başarısız.` | `Sayfa geri yüklenemedi.` | Önerilir | Diğer |  |
| 67 | bildirim (başarı) | `Sayfa geri yüklendi.` | (aynı) | Değişmedi |  |  |
| 71 | bildirim (hata) | `Geri yükleme başarısız.` | `Sayfa geri yüklenemedi.` | Önerilir | Diğer |  |
| 80 | bildirim (hata) | `Silme başarısız.` | `Sayfa silinemedi.` | Önerilir | Diğer |  |
| 83 | bildirim (başarı) | `Sayfa kalıcı olarak silindi.` | (aynı) | Değişmedi |  |  |
| 91 | bildirim (hata) | `Silme başarısız.` | `Sayfa silinemedi.` | Önerilir | Diğer |  |
| 107 | pencere başlığı | `Çöp Kutusu` | (aynı) | Değişmedi |  |  |
| 110 | erişilebilirlik etiketi | `Çöp kutusunu kapat` | `Çöp Kutusunu Kapat` | Değişmeli | Büyük küçük harf |  |
| 124 | yer tutucu | `Silinen sayfaları ara...` | (aynı) | Değişmedi |  |  |
| 145 | boş durum | `Çöp kutusu boş.` | (aynı) | Değişmedi |  | Arama sonuç vermediğinde de bu metin çıkıyor; o durumda "Sonuç bulunamadı." gösterilmeli. |
| 155 | yedek ikon | `📄` | `(PageIcon bileşeni, lucide FileText)` | Değişmeli | Diğer | Emoji. Ayrıca ikon ham metin olarak basılıyor: lucide ikonlu sayfa "lucide:Ad:#renk", görsel ikonlu sayfa URL olarak görünür. |
| 160 | erişilebilirlik etiketi | `Geri yükle` | `Geri Yükle` | Değişmeli | Büyük küçük harf | Aynı düğmenin title değeri "Geri Yükle". |
| 162 | ipucu (title) | `Geri Yükle` | (aynı) | Değişmedi |  |  |
| 168 | erişilebilirlik etiketi | `Kalıcı olarak sil` | `Kalıcı Olarak Sil` | Değişmeli | Büyük küçük harf |  |
| 170 | ipucu (title) | `Kalıcı Olarak Sil` | (aynı) | Değişmedi |  |  |
| 182 | onay metni | `Bu sayfayı kalıcı olarak silmek istediğinize emin misiniz? Bu işlem geri alınamaz.` | `Bu sayfayı kalıcı olarak silmek istediğine emin misin? Bu işlem geri alınamaz.` | Değişmeli | Hitap |  |
| 183 | düğme (onay) | `Kalıcı Sil` | `Kalıcı Olarak Sil` | Değişmeli | Terim |  |

### src/components/sidebar/user-item.tsx

Kayıt: 3. Değişmeli: 0. Önerilir: 2. Değişmedi: 1.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 69 | menü öğesi | `Aydınlık Mod` | `Açık Tema` | Önerilir | Terim | Yerleşik Türkçe arayüz terimi "Açık Tema / Koyu Tema". |
| 69 | menü öğesi | `Karanlık Mod` | `Koyu Tema` | Önerilir | Terim |  |
| 76 | menü öğesi | `Çıkış Yap` | (aynı) | Değişmedi |  |  |

### src/components/editor/extensions/index.ts

Kayıt: 2. Değişmeli: 1. Önerilir: 0. Değişmedi: 1.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 45 | yer tutucu (başlık bloğu) | `Başlık ${node.attrs.level}` | (aynı) | Değişmedi |  |  |
| 46 | yer tutucu (boş blok) | `Yazmaya başlayın veya '/' tuşuna basın...` | `Yazmaya başla veya komutlar için "/" tuşuna bas...` | Değişmeli | Hitap, İmla ve noktalama | Siz biçimi; Türkçede alıntı için çift tırnak kullanılır. |

### src/components/editor/extensions/page-link.tsx

Kayıt: 6. Değişmeli: 1. Önerilir: 2. Değişmedi: 3.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 16 | yedek metin (başlıksız sayfa) | `Adsız` | (aynı) | Değişmedi |  |  |
| 29 | ok karakteri | `→` | `(lucide ArrowRight ikonu)` | Önerilir | Diğer | Yazı tipine göre değişen karakter. |
| 43 | varsayılan nitelik değeri | `Adsız` | (aynı) | Değişmedi |  |  |
| 59 | yedek ikon (dışa aktarım) | `📄` | `(satır içi SVG veya ikonsuz)` | Değişmeli | Diğer | Emoji. lucide ikonlu sayfalar dışa aktarımda bu emojiyle çıkıyor. |
| 89 | yedek metin (dışa aktarım) | `Adsız` | (aynı) | Değişmedi |  |  |
| 90 | ok karakteri (dışa aktarım) | `→` | `(satır içi SVG veya kaldırılır)` | Önerilir | Diğer |  |

### src/components/editor/editor.tsx

Kayıt: 1. Değişmeli: 0. Önerilir: 0. Değişmedi: 1.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 451 | pencere başlığı | `Görsel Ekle` | (aynı) | Değişmedi |  |  |

### src/components/editor/bubble-menu-bar.tsx

Kayıt: 8. Değişmeli: 1. Önerilir: 1. Değişmedi: 6.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 24 | tarayıcı penceresi (window.prompt) | `URL:` | `Bağlantı adresi` | Değişmeli | Diğer, Terim | Tarayıcının yerel penceresi; uygulama içi pencereye taşınmalı ve etiket Türkçe olmalı. |
| 35 | ipucu (title) | `Kalın` | (aynı) | Değişmedi |  |  |
| 41 | ipucu (title) | `İtalik` | (aynı) | Değişmedi |  |  |
| 47 | ipucu (title) | `Altı Çizili` | (aynı) | Değişmedi |  |  |
| 53 | ipucu (title) | `Üstü Çizili` | (aynı) | Değişmedi |  |  |
| 59 | ipucu (title) | `Kod` | (aynı) | Değişmedi |  |  |
| 65 | ipucu (title) | `Vurgula` | `Vurgu` | Önerilir | Diğer | Diğer altı öğe ad veya sıfat, yalnızca bu fiil. |
| 71 | ipucu (title) | `Bağlantı` | (aynı) | Değişmedi |  |  |

### src/components/editor/code-block-component.tsx

Kayıt: 27. Değişmeli: 0. Önerilir: 0. Değişmedi: 27.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 9 | seçenek (dil) | `Otomatik` | (aynı) | Değişmedi |  |  |
| 10 | seçenek (dil, özel ad) | `JavaScript` | (aynı) | Değişmedi |  |  |
| 11 | seçenek (dil, özel ad) | `TypeScript` | (aynı) | Değişmedi |  |  |
| 12 | seçenek (dil, özel ad) | `Python` | (aynı) | Değişmedi |  |  |
| 13 | seçenek (dil, özel ad) | `HTML` | (aynı) | Değişmedi |  |  |
| 14 | seçenek (dil, özel ad) | `CSS` | (aynı) | Değişmedi |  |  |
| 15 | seçenek (dil, özel ad) | `JSON` | (aynı) | Değişmedi |  |  |
| 16 | seçenek (dil, özel ad) | `Bash` | (aynı) | Değişmedi |  |  |
| 17 | seçenek (dil, özel ad) | `SQL` | (aynı) | Değişmedi |  |  |
| 18 | seçenek (dil, özel ad) | `Java` | (aynı) | Değişmedi |  |  |
| 19 | seçenek (dil, özel ad) | `C` | (aynı) | Değişmedi |  |  |
| 20 | seçenek (dil, özel ad) | `C++` | (aynı) | Değişmedi |  |  |
| 21 | seçenek (dil, özel ad) | `C#` | (aynı) | Değişmedi |  |  |
| 22 | seçenek (dil, özel ad) | `Go` | (aynı) | Değişmedi |  |  |
| 23 | seçenek (dil, özel ad) | `Rust` | (aynı) | Değişmedi |  |  |
| 24 | seçenek (dil, özel ad) | `PHP` | (aynı) | Değişmedi |  |  |
| 25 | seçenek (dil, özel ad) | `Ruby` | (aynı) | Değişmedi |  |  |
| 26 | seçenek (dil, özel ad) | `Swift` | (aynı) | Değişmedi |  |  |
| 27 | seçenek (dil, özel ad) | `Kotlin` | (aynı) | Değişmedi |  |  |
| 28 | seçenek (dil, özel ad) | `YAML` | (aynı) | Değişmedi |  |  |
| 29 | seçenek (dil, özel ad) | `XML` | (aynı) | Değişmedi |  |  |
| 30 | seçenek (dil, özel ad) | `Markdown` | (aynı) | Değişmedi |  |  |
| 31 | seçenek (dil, özel ad) | `Dockerfile` | (aynı) | Değişmedi |  |  |
| 32 | seçenek (dil, özel ad) | `GraphQL` | (aynı) | Değişmedi |  |  |
| 45 | düğme (dil yok) | `Otomatik` | (aynı) | Değişmedi |  |  |
| 110 | durum metni | `Kopyalandı` | (aynı) | Değişmedi |  |  |
| 115 | düğme | `Kopyala` | (aynı) | Değişmedi |  |  |

### src/components/editor/columns-menu.tsx

Kayıt: 6. Değişmeli: 3. Önerilir: 0. Değişmedi: 3.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 86 | ipucu (title) | `2 Sütun` | (aynı) | Değişmedi |  |  |
| 87 | ipucu (title) | `3 Sütun` | (aynı) | Değişmedi |  |  |
| 88 | ipucu (title) | `4 Sütun` | (aynı) | Değişmedi |  |  |
| 124 | ipucu (title) | `Sütun ekle` | `Sütun Ekle` | Değişmeli | Büyük küçük harf |  |
| 138 | ipucu (title) | `Sütun çıkar` | `Sütun Çıkar` | Değişmeli | Büyük küçük harf |  |
| 154 | ipucu (title) | `Sütunları kaldır` | `Sütun Düzenini Kaldır` | Değişmeli | Büyük küçük harf, Diğer | İçerik silinmiyor, yalnızca sütun düzeni açılıyor; kırmızı düğme ve "Sütunları kaldır" içerik silinecekmiş gibi okunuyor. |

### src/components/editor/drag-handle-react.tsx

Kayıt: 28. Değişmeli: 1. Önerilir: 2. Değişmedi: 25.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 45 | blok etiketi (yedek) | `Blok` | (aynı) | Değişmedi |  |  |
| 48 | blok etiketi | `Başlık ${level}` | (aynı) | Değişmedi |  |  |
| 50 | blok etiketi | `Metin` | (aynı) | Değişmedi |  |  |
| 52 | blok etiketi | `Madde Listesi` | (aynı) | Değişmedi |  |  |
| 54 | blok etiketi | `Sıralı Liste` | `Numaralı Liste` | Önerilir | Terim | Eğik çizgi menüsündeki açıklama "Numaralı liste."; tek terim. |
| 56 | blok etiketi | `Yapılacaklar` | (aynı) | Değişmedi |  |  |
| 58 | blok etiketi | `Kod Bloğu` | (aynı) | Değişmedi |  |  |
| 60 | blok etiketi | `Alıntı` | (aynı) | Değişmedi |  |  |
| 62 | blok etiketi | `Tablo` | (aynı) | Değişmedi |  |  |
| 64 | blok etiketi | `Sütunlar` | (aynı) | Değişmedi |  |  |
| 66 | blok etiketi | `Ayırıcı` | (aynı) | Değişmedi |  |  |
| 68 | blok etiketi | `Görsel` | (aynı) | Değişmedi |  |  |
| 70 | blok etiketi | `Sayfa Bağlantısı` | (aynı) | Değişmedi |  |  |
| 72 | blok etiketi (yedek) | `Blok` | (aynı) | Değişmedi |  |  |
| 79 | menü öğesi (dönüştür) | `Metin` | (aynı) | Değişmedi |  |  |
| 80 | menü öğesi (dönüştür) | `Başlık 1` | (aynı) | Değişmedi |  |  |
| 81 | menü öğesi (dönüştür) | `Başlık 2` | (aynı) | Değişmedi |  |  |
| 82 | menü öğesi (dönüştür) | `Başlık 3` | (aynı) | Değişmedi |  |  |
| 83 | menü öğesi (dönüştür) | `Madde Listesi` | (aynı) | Değişmedi |  |  |
| 84 | menü öğesi (dönüştür) | `Sıralı Liste` | `Numaralı Liste` | Önerilir | Terim |  |
| 85 | menü öğesi (dönüştür) | `Yapılacaklar` | (aynı) | Değişmedi |  |  |
| 86 | menü öğesi (dönüştür) | `Kod Bloğu` | (aynı) | Değişmedi |  |  |
| 87 | menü öğesi (dönüştür) | `Alıntı` | (aynı) | Değişmedi |  |  |
| 543 | menü öğesi | `Sil` | (aynı) | Değişmedi |  |  |
| 550 | menü öğesi | `Kopyala` | `Çoğalt` | Değişmeli | Diğer | Eylem panoya kopyalamıyor, bloğun bir kopyasını hemen altına ekliyor. |
| 558 | menü öğesi | `Yukarı Taşı` | (aynı) | Değişmedi |  |  |
| 566 | menü öğesi | `Aşağı Taşı` | (aynı) | Değişmedi |  |  |
| 575 | bölüm başlığı (menü) | `Dönüştür` | (aynı) | Değişmedi |  |  |

### src/components/editor/slash-command.tsx

Kayıt: 34. Değişmeli: 0. Önerilir: 6. Değişmedi: 28.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 48 | menü öğesi | `Metin` | (aynı) | Değişmedi |  |  |
| 49 | açıklama | `Normal metin paragrafı.` | (aynı) | Değişmedi |  |  |
| 56 | menü öğesi | `Başlık 1` | (aynı) | Değişmedi |  |  |
| 57 | açıklama | `Büyük başlık.` | (aynı) | Değişmedi |  |  |
| 64 | menü öğesi | `Başlık 2` | (aynı) | Değişmedi |  |  |
| 65 | açıklama | `Orta başlık.` | (aynı) | Değişmedi |  |  |
| 72 | menü öğesi | `Başlık 3` | (aynı) | Değişmedi |  |  |
| 73 | açıklama | `Küçük başlık.` | (aynı) | Değişmedi |  |  |
| 80 | menü öğesi | `Madde Listesi` | (aynı) | Değişmedi |  |  |
| 81 | açıklama | `Sırasız madde listesi.` | `Madde işaretli liste.` | Önerilir | Terim | "Sırasız" çeviri kokuyor. |
| 88 | menü öğesi | `Sıralı Liste` | `Numaralı Liste` | Önerilir | Terim | Kendi açıklaması "Numaralı liste." |
| 89 | açıklama | `Numaralı liste.` | `Sıra numaralı maddeler.` | Önerilir | Terim | Başlık "Numaralı Liste" olursa açıklama onu tekrar etmemeli. |
| 96 | menü öğesi | `Yapılacaklar` | (aynı) | Değişmedi |  |  |
| 97 | açıklama | `Onay kutusu listesi.` | `Onay kutulu görev listesi.` | Önerilir | İmla ve noktalama | "Onay kutusu listesi" onay kutularının listesi diye okunuyor. |
| 104 | menü öğesi | `Kod Bloğu` | (aynı) | Değişmedi |  |  |
| 105 | açıklama | `Söz dizimi vurgulu kod.` | (aynı) | Değişmedi |  |  |
| 112 | menü öğesi | `Alıntı` | (aynı) | Değişmedi |  |  |
| 113 | açıklama | `Alıntı bloğu.` | (aynı) | Değişmedi |  |  |
| 120 | menü öğesi | `Ayırıcı` | (aynı) | Değişmedi |  |  |
| 121 | açıklama | `Yatay ayırıcı çizgi.` | (aynı) | Değişmedi |  |  |
| 128 | menü öğesi | `Görsel` | (aynı) | Değişmedi |  |  |
| 129 | açıklama | `Dosya yükle veya URL ile ekle.` | (aynı) | Değişmedi |  |  |
| 135 | tarayıcı penceresi (window.prompt, yedek yol) | `Görsel URL'si:` | `(kaldırılır)` | Önerilir | Diğer | Editör her zaman onImageRequest verdiği için bu dal çalışmıyor; ölü kod. |
| 143 | menü öğesi | `Sayfa Bağlantısı` | (aynı) | Değişmedi |  |  |
| 144 | açıklama | `Başka bir sayfaya bağlantı ekle.` | (aynı) | Değişmedi |  |  |
| 153 | menü öğesi | `Tablo` | (aynı) | Değişmedi |  |  |
| 154 | açıklama | `3x3 tablo ekle.` | (aynı) | Değişmedi |  |  |
| 161 | menü öğesi | `Sütunlar` | (aynı) | Değişmedi |  |  |
| 162 | açıklama | `İçeriği sütunlara böl.` | (aynı) | Değişmedi |  |  |
| 180 | alt menü öğesi | `2 Sütun` | (aynı) | Değişmedi |  |  |
| 181 | alt menü öğesi | `3 Sütun` | (aynı) | Değişmedi |  |  |
| 182 | alt menü öğesi | `4 Sütun` | (aynı) | Değişmedi |  |  |
| 272 | boş durum | `Sonuç bulunamadı.` | (aynı) | Değişmedi |  |  |
| 319 | alt menü işareti | `▸` | `(lucide ChevronRight ikonu)` | Önerilir | Diğer | Yazı tipine göre değişen karakter. |

### src/components/editor/table-menu.tsx

Kayıt: 17. Değişmeli: 14. Önerilir: 0. Değişmedi: 3.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 64 | ipucu (title) | `Üste satır ekle` | `Üste Satır Ekle` | Değişmeli | Büyük küçük harf |  |
| 69 | ipucu (title) | `Alta satır ekle` | `Alta Satır Ekle` | Değişmeli | Büyük küçük harf |  |
| 74 | ipucu (title) | `Satırı sil` | `Satırı Sil` | Değişmeli | Büyük küçük harf |  |
| 85 | ipucu (title) | `Sola sütun ekle` | `Sola Sütun Ekle` | Değişmeli | Büyük küçük harf |  |
| 90 | ipucu (title) | `Sağa sütun ekle` | `Sağa Sütun Ekle` | Değişmeli | Büyük küçük harf |  |
| 95 | ipucu (title) | `Sütunu sil` | `Sütunu Sil` | Değişmeli | Büyük küçük harf |  |
| 104 | ipucu (title) | `Sola yasla` | `Sola Hizala` | Değişmeli | Büyük küçük harf, Terim |  |
| 105 | ipucu (title) | `Ortala` | (aynı) | Değişmedi |  |  |
| 106 | ipucu (title) | `Sağa yasla` | `Sağa Hizala` | Değişmeli | Büyük küçük harf, Terim |  |
| 110 | ipucu (title) | `Yukarı yasla` | `Üste Hizala` | Değişmeli | Büyük küçük harf, Terim | "Yukarı yasla" Türkçede kullanılmayan bir kalıp. |
| 111 | ipucu (title) | `Ortala (dikey)` | `Dikeyde Ortala` | Değişmeli | Büyük küçük harf |  |
| 112 | ipucu (title) | `Aşağı yasla` | `Alta Hizala` | Değişmeli | Büyük küçük harf, Terim |  |
| 153 | ipucu (title) | `Başlık satırı ekle/kaldır` | `Başlık Satırını Aç/Kapat` | Değişmeli | Büyük küçük harf, Diğer | Satır eklenmiyor veya silinmiyor; ilk satırın başlık biçimi açılıp kapanıyor. |
| 226 | ipucu (title) | `Tabloyu sil` | `Tabloyu Sil` | Değişmeli | Büyük küçük harf |  |
| 239 | onay metni | `Tabloyu silmek istediğinize emin misiniz?` | `Tabloyu silmek istediğine emin misin?` | Değişmeli | Hitap |  |
| 246 | düğme | `Vazgeç` | (aynı) | Değişmedi |  |  |
| 256 | düğme (onay) | `Sil` | (aynı) | Değişmedi |  |  |

### src/lib/export.ts

Kayıt: 3. Değişmeli: 1. Önerilir: 0. Değişmedi: 2.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 21 | dosya adı (yedek) | `kotion-sayfa` | (aynı) | Değişmedi |  |  |
| 66 | yedek metin (başlıksız sayfa) | `Adsız` | (aynı) | Değişmedi |  |  |
| 64 | dışa aktarılan başlık öneki | `${doc.icon} (ham metin)` | `(lucide ikonlar için önek yazılmaz veya satır içi SVG üretilir)` | Değişmeli | Diğer | lucide ikonlu sayfanın dışa aktarılan başlığı "lucide:Ad:#renk Başlık" olarak çıkıyor. |

### src/lib/format-relative-time.ts

Kayıt: 5. Değişmeli: 0. Önerilir: 0. Değişmedi: 5.

| Satır | Tür | Mevcut Metin | Düzeltilmiş Metin | Durum | Neden | Not |
|---|---|---|---|---|---|---|
| 13 | göreli zaman | `az önce` | (aynı) | Değişmedi |  |  |
| 14 | göreli zaman | `${min} dakika önce` | (aynı) | Değişmedi |  |  |
| 15 | göreli zaman | `${hour} saat önce` | (aynı) | Değişmedi |  |  |
| 16 | göreli zaman | `dün` | (aynı) | Değişmedi |  |  |
| 17 | göreli zaman | `${day} gün önce` | (aynı) | Değişmedi |  |  |


## 5. Eksik Metinler (Eklenmesi Gerekenler)

Bunlar bugün kodda hiç bulunmayan, kullanıcının bir şey göremediği yerlerdir. Hepsi kaynak kod okunarak saptandı.

### 5.1 Sessiz Hatalar

| Yer | Durum | Eklenecek Metin |
|---|---|---|
| `src/components/sidebar/sidebar.tsx:73-88` | "Yeni Sayfa" başarısız olursa hiçbir şey gösterilmiyor (diğer iki oluşturma yolu bildirim veriyor). | `Sayfa oluşturulamadı.` |
| `src/components/sidebar/user-item.tsx:32-36` | Çıkış isteğinde hata yönetimi yok; istek başarısız olsa da giriş sayfasına gidiliyor. | `Çıkış yapılamadı. Lütfen tekrar dene.` |
| `src/app/(main)/documents/[documentId]/page.tsx:93-95` | Sayfa yüklenemezse kullanıcı açıklama görmeden karşılama ekranına atılıyor. | `Sayfa bulunamadı veya bu sayfaya erişimin yok.` |
| `src/components/share-dialog.tsx:157-170` | Paylaşım bilgileri yüklenemezse pencere "Henüz kimseyle paylaşılmadı." diyor; bu yanlış bilgi. | `Paylaşım bilgileri yüklenemedi.` |
| `src/components/editor/code-block-component.tsx:47-53` | Panoya kopyalama reddedilirse hata yakalanmıyor. | `Kod kopyalanamadı.` |
| `src/components/sidebar/trash-box.tsx:141-146` | Arama sonuç vermediğinde "Çöp kutusu boş." çıkıyor. | `Sonuç bulunamadı.` |
| `src/components/search-command.tsx:86-89` | Arama isteği hata verirse "Sonuç bulunamadı." gösteriliyor. | `Arama yapılamadı. Lütfen tekrar dene.` |

### 5.2 Başlıksız Sayfada Boş Görünen Yerler

Başlık alanı boşaltılabiliyor (PATCH boş başlığı olduğu gibi kaydediyor, `src/app/api/documents/[documentId]/route.ts:89-92`). Aşağıdaki yerlerde "Adsız" yedeği yok; satır boş görünür:

- `src/components/sidebar/document-list.tsx:191` (kenar çubuğu satırı)
- `src/components/sidebar/shared-list.tsx:58`
- `src/components/sidebar/invitation-list.tsx:81`
- `src/components/sidebar/trash-box.tsx:157`
- `src/components/search-command.tsx:182`
- `src/components/page-link-dialog.tsx:157` ve `:90` (üst sayfa yolu)

Öneri: "Adsız" sabiti tek yerde tanımlanıp (şu an 13 ayrı yerde elle yazılı) hepsinde kullanılmalı.

### 5.3 Adı Olmayan İkon Düğmeleri

Yalnızca ikon içeren ve ne title ne aria-label taşıyan düğmeler:

| Yer | Eklenecek Etiket |
|---|---|
| `src/components/share-dialog.tsx:270` (pencereyi kapatma) | `Kapat` |
| `src/components/share-dialog.tsx:348` (kişiyi kaldırma) | `Kişiyi Kaldır` |
| `src/components/image-upload-dialog.tsx:116` (pencereyi kapatma) | `Kapat` |
| `src/components/page-link-dialog.tsx:105` (pencereyi kapatma) | `Kapat` |
| `src/components/toolbar.tsx:105` (sayfa ikonuna tıklama) | `İkonu Değiştir` |
| `src/components/sidebar/item.tsx:135` (alt sayfaları açma oku) | `Alt Sayfaları Göster` ve `Alt Sayfaları Gizle` |

Çöp kutusu penceresindeki kapatma etiketi "Çöp Kutusunu Kapat"; dört pencerenin hepsinde tek biçim ("Kapat") kullanılması daha tutarlı olur.

## 6. Metinle Bağlantılı İşlev Bulguları

Hepsi kaynak kod okunarak saptandı; tarayıcıda denenmedi.

1. **İkonun ham metin olarak basıldığı yerler.** Emoji ikonlar lucide ikonlara çevrildiğinde şu üç yer bozuk görünür:
   - `src/app/(main)/documents/page.tsx:171` şablon kartı `{template.icon}` değerini düz metin basıyor. `PageIcon` kullanılmalı.
   - `src/components/sidebar/trash-box.tsx:155` `{doc.icon || "📄"}` düz metin basıyor. Bugün de lucide veya görsel ikonlu bir sayfa çöp kutusunda "lucide:Ad:#renk" ya da URL olarak görünür.
   - `src/lib/export.ts:62-65` dışa aktarılan başlığın önüne ikon değerini düz metin ekliyor; yalnızca "/" ve "http" ile başlayanlar eleniyor, "lucide:" elenmiyor.
   - `src/components/editor/extensions/page-link.tsx:56-59` dışa aktarımda lucide ikonlu sayfa bağlantısı için "📄" emojisine düşüyor.
2. **Türkçe büyük küçük harf duyarlılığı.** `toLowerCase()` Türkçe "İ" ve "I" harflerini yanlış çevirir ("İstanbul" yazan sayfa "istanbul" aramasında bulunmaz). Eğik çizgi menüsü doğrusunu yapıyor (`toLocaleLowerCase("tr")`, `slash-command.tsx:399`), şu yerler yapmıyor: `src/components/page-link-dialog.tsx:46-47`, `src/components/sidebar/trash-box.tsx:95-96`, `src/components/icon-picker.tsx:121, 125, 208, 211`. Arama sonucundaki vurgulama (`src/components/search-command.tsx:27-28`) ve özet üretimi (`src/lib/search-snippet.ts:13-14`) de aynı durumda.
3. **Elle yazılmış sürüm.** `src/components/sidebar/sidebar.tsx:181` "Kotion v1.5.0" sabit metin. `package.json` içindeki sürümle şu an aynı (1.5.0, doğrulandı) ama bir sonraki sürümde ayrışır.
4. **Elle yazılmış ikon sayısı.** `src/components/icon-picker.tsx:164` "1700+"; kurulu lucide-react 0.577.0 içinde `icons` haritasında 1703 ikon var (doğrulandı).
5. **Kısayol gösterimi.** `src/components/sidebar/sidebar.tsx:140` yalnızca "⌘K" gösteriyor; kısayol `search-command.tsx:59` içinde hem ⌘ hem Ctrl ile çalışıyor.
6. **İki ayrı onay penceresi.** `src/components/share-dialog.tsx:37-79` ortak `ConfirmModal` bileşeninin yerel bir kopyasını içeriyor (Escape ile kapanmıyor, onay düğmesi hep "Kaldır"). Ortak bileşen kullanılmalı. Tablo menüsü de (`table-menu.tsx:232-258`) kendi küçük onay kutusunu çiziyor.
7. **Tarayıcının yerel penceresi.** `src/components/editor/bubble-menu-bar.tsx:24` bağlantı eklerken `window.prompt("URL:")` kullanıyor; uygulamanın geri kalanı uygulama içi pencere kullanıyor.
8. **Aynı düğmede iki farklı etiket.** `trash-box.tsx:160-162` ve `:168-170` aria-label ve title değerleri farklı harf düzeninde. `toolbar.tsx:42` aria-label, görünen metinle aynı içerikte olduğu için gereksiz.
9. **Kapalı kayıt kararı.** Giriş sayfasındaki "Hesabın yok mu? Kayıt Ol" satırı ile kayıt sayfasındaki "Kotion'a Katıl" ve "Ücretsiz hesap oluştur" metinleri, kayıt kapatıldığında anlamını yitirir; kayıt akışı kararına göre yeniden yazılmalı.

## 7. Kapsam Dışı Bırakılanlar

- `console.error` iletileri (İngilizce, yalnızca geliştirici görür) ve `throw new Error("Not found")`, `"reorder failed"`, `jwt-secret.ts` içindeki sunucu başlangıç hatası.
- Kod yorumları. Not: Yorumların büyük bölümü Türkçe ve 12 satırda uzun tire var (11 satır `.ts` ve `.tsx` dosyalarında, 1 satır `globals.css` içinde); proje kuralı kod içi açıklamaların İngilizce olmasını istiyor. Bu envanterin konusu değil, ayrı bir temizlik işi.
- Test dosyaları.
- `src/lib/templates.ts` (ayrı rapor).
- Kullanıcının kendi verisi (sayfa başlıkları, kişi adları, e-posta adresleri).
