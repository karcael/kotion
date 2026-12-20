# Kotion Sayfa Şablonları Raporu

Kaynak: `/Users/karcael/Desktop/Kotion/src/lib/templates.ts` (534 satır, 20 şablon, 5 kategori). İnceleme salt okunurdur; projede hiçbir dosya değiştirilmedi, uygulama tarayıcıda çalıştırılmadı.

## 1. Neyi Doğruladım, Neyi Varsaydım

**Doğrulananlar (komut çalıştırılarak):**

- 20 şablonun tamamı, `getEditorExtensions()` ile kurulan gerçek editör şemasına karşı denetlendi: `getSchema(getEditorExtensions())` ile şema üretildi, her şablon `schema.nodeFromJSON(content).check()` ile sınandı. **20 şablonun 20'si geçti; şema hatası yok.**
- Aynı betik ayrıca şunları tek tek denetledi ve hiçbir sorun bulmadı: bilinmeyen düğüm türü, bilinmeyen işaret (mark), bilinmeyen nitelik, boş metin düğümü, `columns` dışında `column`, `columns.count` ile sütun sayısı uyumu (3 blokta 2 ve 2), `columns` alt öğe sayısının 2 ile 4 arasında olması, `widths` uyumu (hiçbir şablon `widths` kullanmıyor), tablolarda satır başına eşit hücre sayısı (11 tablo), ilk satırın tümüyle `tableHeader` ve diğer satırların tümüyle `tableCell` olması, başlık düzeyleri (yalnızca 2 ve 3 kullanılıyor).
- Şablon gövdelerinde emoji yok, uzun tire veya orta tire yok (278 metin düğümü, ad ve açıklamalar tarandı).
- Şablon kimlikleri ve adları benzersiz (20 ve 20).
- Tiptap 3.20.4 StarterKit `TrailingNode` eklentisini varsayılan olarak içeriyor (paket kaynağında görüldü); bu yüzden tabloyla biten şablonlarda (Hedefler, Okuma Listesi, Seyahat Planı) imlecin tablodan sonraya geçememe sorunu beklenmez.
- Önerilen 20 ikon adının tamamı kurulu `lucide-react` 0.577.0 paketinin `icons` haritasında var ve önerilen 5 rengin tamamı `ICON_COLORS` içinde.

**Varsayımlar (kod okunarak çıkarıldı, ekranda görülmedi):**

- Görsel sonuçlar (çift numaralandırma, mobilde yatay kaydırma, başlık tekrarı) kaynak koddan çıkarım; tarayıcıda bakılmadı.
- Türkçe yazım önerileri TDK yazım kurallarına dair bilgime dayanıyor; internetten ayrıca teyit edilmedi. Emin olduklarım: "mekân", "yeme içme", "iş birliği". Daha az kesin olan gün kısaltmaları ayrıca işaretlendi.

## 2. Şablon Nasıl Sayfaya Dönüşüyor

1. Karşılama ekranı (`src/app/(main)/documents/page.tsx`) `templates` dizisini kategori süzgeciyle kart olarak listeler.
2. Karta tıklanınca `handleCreate` (satır 43-71) `POST /api/documents` isteği atar: `title` olarak şablon adı, `content` olarak şablonun Tiptap JSON'u, `icon` olarak şablonun ikonu.
3. Sunucu (`src/app/api/documents/route.ts:109-133`) içeriği doğrulamadan kaydeder, düz metnini `contentText` alanına çıkarır.
4. Kullanıcı yeni sayfaya yönlendirilir; editör içeriği `initialContent` olarak yükler.

Akışla ilgili bulgular:

| No | Bulgu | Yer | Etki |
|---|---|---|---|
| A1 | Şablon kartı ikonu düz metin olarak basıyor: `<span className="mb-2 text-2xl">{template.icon}</span>`. | `documents/page.tsx:171` | İkonlar `lucide:Ad:#renk` biçimine çevrildiğinde kartta bu ham metin görünür. `<PageIcon icon={template.icon} size={24} />` kullanılmalı. İkon geçişinin ön koşulu. |
| A2 | Bölüm başlığı "Taslaklar". | `documents/page.tsx:132` | Taslak "draft" demektir; doğrusu "Şablonlar". |
| A3 | Şablonlara yalnızca karşılama ekranından ulaşılıyor. Kenar çubuğundaki "Yeni Sayfa" ve "Alt sayfa ekle" hep boş sayfa açıyor. | `sidebar.tsx:73-88`, `document-list.tsx:71-91` | Şablondan alt sayfa oluşturulamıyor; boş bir sayfaya sonradan şablon uygulanamıyor. |
| A4 | Şablonun ön izlemesi yok; kart yalnızca ad ve tek satır açıklama gösteriyor. | `documents/page.tsx:164-179` | Kullanıcı içeriği görmek için sayfayı oluşturmak zorunda. |
| A5 | Yer tutucu metinler gerçek metin. "Projenin kısa bir açıklamasını buraya yazın..." gibi yönergeler silinmeden kalırsa sayfanın ve arama dizininin parçası olur. | `templates.ts:138, 197, 474, 484` | Yönerge cümleleri en aza indirilmeli; boş paragraf zaten editörün kendi yer tutucusunu gösteriyor. |
| A6 | Daha önce şablondan oluşturulmuş sayfaların ikonu veritabanında emoji olarak duruyor. | veritabanı | İkon geçişinde bu sayfalar için ayrı bir veri dönüşümü gerekir (genel emoji geçişinin parçası). |
| A7 | Kategori anahtarları Türkçe ("is", "kisisel", "planlama", "egitim", "yaratici") ve bölüm yorumları Türkçe. | `templates.ts:3, 109, 216, 292, 404, 465` | Proje kuralı kodun İngilizce olmasını istiyor; isteğe bağlı temizlik. |

## 3. Ortak İçerik Kuralları

Şablonlarda uygulanması önerilen kurallar (arayüz metni envanteriyle aynı):

- Hitap "sen". Bugün iki yerde "siz" var (satır 138 ve 484).
- Başlıklar (H2, H3) başlık düzeninde; liste öğeleri, tablo hücreleri ve görev maddeleri cümle düzeninde. Mevcut başlıkların hepsi bu kurala uyuyor (denetlendi).
- Yönerge cümleleri tam cümle olmalı ve noktayla bitmeli; "..." ile biten yarım ifadeler kullanılmamalı (satır 138, 197, 474).
- Ayırıcı çizgi (`hr`) kullanımı tutarsız: 5 şablonda var (Toplantı Notları 3, Ders Notları 1, Cornell Notları 2, Blog Yazısı 1, SWOT Analizi 2), 15 şablonda yok. Öneri: başlıklar zaten bölüm ayırdığı için çizgiler yalnızca sütun bloklarının üstünde ve altında kalsın.
- Şablon açıklamaları (kart altındaki satır) uygulamanın sesidir, kullanıcıya "sen" diye seslenir; sayfa içindeki başlıklar kullanıcının kendi sesidir ("Bugün Nasıl Hissediyorum?", "Okuduklarım"). Bu ayrım korunmalı.

## 4. Kategori Etiketleri

| Anahtar | Etiket | Şablon Sayısı | Değerlendirme |
|---|---|---|---|
| is | İş | 5 | Doğru. |
| kisisel | Kişisel | 4 | Doğru. |
| planlama | Planlama | 5 | Doğru. |
| egitim | Eğitim | 3 | Doğru. |
| yaratici | Yaratıcı | 3 | Tek başına sıfat; diğerleri ad. İsteğe bağlı: "Yaratıcılık". |

- Süzgeçteki "Tümü" etiketi doğru.
- "SWOT Analizi" yaratıcı bir çalışma değil, iş ve strateji aracı; "İş" kategorisine taşınmalı. Bu durumda dağılım 6, 4, 5, 3, 2 olur.
- "Hedefler" (Kişisel) ile "Yapılacaklar Listesi" (Planlama) birbirine yakın; yerleri savunulabilir.

## 5. İkon Önerileri

Bugün 20 şablonun 20'si emoji ikon kullanıyor. Üçü ek olarak görünüm seçici (U+FE0F) içeriyor ve cihaza göre renkli ya da tek renk çıkabiliyor: ✏️ (satır 297), ✈️ (satır 334), ✍️ (satır 470).

Renk mantığı: her kategoriye tek renk. İş: Mavi, Kişisel: Yeşil, Planlama: Turuncu, Eğitim: Mor, Yaratıcı: Pembe. Böylece karşılama ekranında renk kategoriyi de gösterir.

| No | Kimlik | Ad | Kategori | Bugünkü Emoji | Önerilen İkon | Renk | Yazılacak Değer |
|---|---|---|---|---|---|---|---|
| 1 | meeting-notes | Toplantı Notları | İş | 📋 | ClipboardList | Mavi | `lucide:ClipboardList:#337EA9` |
| 2 | project-plan | Proje Planı | İş | 🎯 | Target | Mavi | `lucide:Target:#337EA9` |
| 3 | weekly-report | Haftalık Rapor | İş | 📊 | ChartColumn | Mavi | `lucide:ChartColumn:#337EA9` |
| 4 | retrospective | Retrospektif | İş | 🔄 | RefreshCw | Mavi | `lucide:RefreshCw:#337EA9` |
| 5 | product-requirements | Ürün Gereksinimleri | İş | 📝 | ListChecks | Mavi | `lucide:ListChecks:#337EA9` |
| 6 | daily-journal | Günlük | Kişisel | 📔 | NotebookPen | Yeşil | `lucide:NotebookPen:#448361` |
| 7 | goals | Hedefler | Kişisel | 🏆 | Trophy | Yeşil | `lucide:Trophy:#448361` |
| 8 | habit-tracker | Alışkanlık Takibi | Kişisel | ✅ | CalendarCheck | Yeşil | `lucide:CalendarCheck:#448361` |
| 9 | reading-list | Okuma Listesi | Kişisel | 📚 | LibraryBig | Yeşil | `lucide:LibraryBig:#448361` |
| 10 | todo-list | Yapılacaklar Listesi | Planlama | ✏️ | ListTodo | Turuncu | `lucide:ListTodo:#D9730D` |
| 11 | weekly-planner | Haftalık Planlayıcı | Planlama | 📅 | CalendarDays | Turuncu | `lucide:CalendarDays:#D9730D` |
| 12 | travel-plan | Seyahat Planı | Planlama | ✈️ | Plane | Turuncu | `lucide:Plane:#D9730D` |
| 13 | budget | Bütçe Planı | Planlama | 💰 | Wallet | Turuncu | `lucide:Wallet:#D9730D` |
| 14 | event-planning | Etkinlik Planı | Planlama | 🎉 | PartyPopper | Turuncu | `lucide:PartyPopper:#D9730D` |
| 15 | study-notes | Ders Notları | Eğitim | 📖 | BookOpen | Mor | `lucide:BookOpen:#9065B0` |
| 16 | research-notes | Araştırma Notları | Eğitim | 🔍 | Microscope | Mor | `lucide:Microscope:#9065B0` |
| 17 | cornell-notes | Cornell Notları | Eğitim | 🎓 | GraduationCap | Mor | `lucide:GraduationCap:#9065B0` |
| 18 | blog-post | Blog Yazısı | Yaratıcı | ✍️ | PenLine | Pembe | `lucide:PenLine:#C14C8A` |
| 19 | brainstorm | Beyin Fırtınası | Yaratıcı | 💡 | Lightbulb | Pembe | `lucide:Lightbulb:#C14C8A` |
| 20 | swot-analysis | SWOT Analizi | Yaratıcı | 📈 | Grid2x2 | Pembe | `lucide:Grid2x2:#C14C8A` |

SWOT Analizi "İş" kategorisine taşınırsa rengi Mavi olur: `lucide:Grid2x2:#337EA9`.

**İkon adı tuzağı (doğrulandı):** `PageIcon` bileşeni adı `lucide-react` paketinin `icons` haritasında arıyor (`src/components/page-icon.tsx:97`). Bu haritada yalnızca asıl adlar var, takma adlar yok. Örneğin `BarChart3`, `CheckSquare`, `Grid2X2` ve `CircleHelp` paketten içe aktarılabiliyor ama haritada bulunmuyor; bu adlar yazılırsa hata vermeden varsayılan belge ikonu (`FileText`) çıkar. Tablodaki 20 ad haritada tek tek sınandı.

## 6. Şablon Şablon İnceleme

Her şablonda "Şema" satırı gerçek şemayla yapılan denetimin sonucudur. Satır numaraları `templates.ts` dosyasına aittir.

### 6.1 Toplantı Notları (`meeting-notes`, satır 110-129, İş)

- **Açıklama:** "Gündem, katılımcılar ve aksiyon maddeleri." Doğru.
- **Yapı:** 4 H2, madde listesi (Tarih, Katılımcılar, Süre), numaralı gündem, boş not alanı, 3 görev, 3 ayırıcı çizgi.
- **Şema:** Sorunsuz.
- **İçerik:**
  - Satır 126 "Aksiyon Maddeleri": iş dilinde yaygın ama yabancı kökenli. İsteğe bağlı karşılık: "Görevler ve Sorumlular". Aynı başlık Retrospektif şablonunda da var (satır 185); biri değişirse ikisi birlikte değişmeli.
  - Satır 127 "Görev 1, Sorumlu: ": görev ile sorumluyu aynı satıra sıkıştırıyor. Öneri: Görev, Sorumlu, Son Tarih sütunlu tablo.
  - "Alınan Kararlar" bölümü yok; toplantı notunun en çok aranan kısmı.
  - Ayırıcı çizgi yalnızca bu şablonda her bölüm arasında var (3 adet).
- **Yararlılık:** İyi bir başlangıç; karar bölümü ve görev tablosuyla güçlenir.

### 6.2 Proje Planı (`project-plan`, satır 130-154, İş)

- **Açıklama:** "Hedefler, zaman çizelgesi ve görev takibi." Doğru.
- **Yapı:** 5 H2, yönerge paragrafı, hedef listesi, 4 sütun ve 5 satırlık tablo, 3 görev, boş risk alanı.
- **Şema:** Sorunsuz.
- **İçerik:**
  - Satır 138 `Projenin kısa bir açıklamasını buraya yazın...`: siz biçimi ve "..." ile bitiyor. Düzeltme: `Projenin kısa bir açıklamasını buraya yaz.`
  - Satır 147 "Yayınlama": isteğe bağlı olarak "Yayına Alma" (aşama adı olarak daha doğal; TDK'nin önerdiği fiil "yayımlamak").
  - Satır 151 "Riskler ve Çözümler" altında yalnızca boş paragraf var. Öneri: Risk, Olasılık, Etki, Önlem sütunlu tablo ve başlık olarak "Riskler ve Önlemler".
- **Yararlılık:** İyi.

### 6.3 Haftalık Rapor (`weekly-report`, satır 155-171, İş)

- **Açıklama:** `Tamamlananlar, devam edenler ve gelecek plan.` "gelecek plan" bozuk bir ifade. Düzeltme: `Tamamlananlar, devam edenler ve gelecek haftanın planı.`
- **Yapı:** 4 H2, 2 görev listesi, boş paragraf, madde listesi.
- **Şema:** Sorunsuz.
- **İçerik:**
  - Satır 163: "Bu Hafta Tamamlananlar" altındaki maddeler işaretlenmemiş görev kutusu (`checked: false`). Tamamlanan iş, boş onay kutusuyla gösteriliyor. Düzeltme: madde listesi kullanmak veya `checked: true` vermek.
  - Satır 166 "Engeller / Sorunlar": doğru.
- **Yararlılık:** Yeterli ama ince; hafta aralığı için "Hafta: " satırı eklenebilir.

### 6.4 Retrospektif (`retrospective`, satır 172-188, İş)

- **Açıklama:** `Neler iyi gitti, neler geliştirilebilir.` Başlıklar "Ne İyi Gitti?" ve "Ne Geliştirilebilir?" diyor; açıklama "Neler". Tek biçim seçilmeli. Öneri: başlıklar "Neler İyi Gitti?" ve "Neler Geliştirilebilir?".
- **Yapı:** 4 H2, 3 madde listesi, 2 görev.
- **Şema:** Sorunsuz.
- **İçerik:**
  - Satır 183 "Denemeler / Yeni Fikirler": iki ayrı kavram gibi duruyor. Düzeltme: "Denenecek Yeni Fikirler".
  - Ad "Retrospektif" jargon; açıklama anlamı veriyor, kalabilir.
- **Yararlılık:** İyi.

### 6.5 Ürün Gereksinimleri (`product-requirements`, satır 189-214, İş)

- **Açıklama:** "Problem, çözüm ve gereksinimler." Doğru.
- **Yapı:** 6 H2, yönerge paragrafı, 3 boş bölüm, 3 sütun ve 4 satırlık tablo, madde listesi.
- **Şema:** Sorunsuz.
- **İçerik:**
  - Satır 197 `Ürün gereksinimlerinin kısa bir özeti...`: yarım ifade, "..." ile bitiyor. Düzeltme: `Ürünün ne olduğunu ve neden yapıldığını birkaç cümleyle özetle.`
- **Yararlılık:** İyi; "Kapsam Dışı" bölümü eklenebilir.

### 6.6 Günlük (`daily-journal`, satır 217-233, Kişisel)

- **Açıklama:** `Günlük yansımalar, minnettarlık ve notlar.` "Yansımalar" çeviri kokuyor (İngilizce "reflections"). Düzeltme: `Günün değerlendirmesi, minnettar oldukların ve notların.`
- **Yapı:** 4 H2, 2 boş bölüm, madde listesi, 2 görev.
- **Şema:** Sorunsuz.
- **İçerik:**
  - Satır 226 "Minnettarlıklar": Türkçede çoğulu kullanılmayan bir kelime (İngilizce "gratitudes" çevirisi). Düzeltme: "Minnettar Olduklarım".
  - Satır 227 "Minnettarlık 1", "Minnettarlık 2", "Minnettarlık 3": Düzeltme: "Minnettar olduğum şey 1" ve devamı.
  - Tarih alanı yok; günlük için ilk satıra "Tarih: " eklenmeli.
- **Yararlılık:** İyi; çeviri izleri giderilmeli.

### 6.7 Hedefler (`goals`, satır 234-252, Kişisel)

- **Açıklama:** "Kısa ve uzun vadeli hedefler, aksiyon planı." Doğru; "aksiyon planı" yerine isteğe bağlı "eylem planı".
- **Yapı:** 3 H2, 2 görev listesi, 3 sütun ve 3 satırlık tablo.
- **Şema:** Sorunsuz.
- **İçerik:**
  - Satır 247 "Teslim Tarihi": teslim, bir işin başkasına verilmesidir; kişisel hedef için "Hedef Tarih" doğru.
  - Satır 248-249: iki satır da aynı ("İlk adım"), "Hedef" hücreleri boş. İkinci satır "İkinci adım" olabilir.
  - Satır 245 "Aksiyon Planı": isteğe bağlı "Eylem Planı".
- **Yararlılık:** Yeterli.

### 6.8 Alışkanlık Takibi (`habit-tracker`, satır 253-271, Kişisel)

- **Açıklama:** "Haftalık alışkanlık izleme tablosu." Doğru.
- **Yapı:** 2 H2, 8 sütun ve 5 satırlık tablo, boş not alanı.
- **Şema:** Sorunsuz (8 başlık hücresi, 4 satırda 8'er hücre).
- **İçerik:**
  - Satır 260: İlk H2 "Alışkanlık Takibi" sayfa başlığının aynısı; sayfa açılınca aynı metin alt alta iki kez görünür. Düzeltme: başlığı kaldırmak veya "Bu Hafta" yapmak.
  - Satır 262 gün kısaltmaları "Pzt, Sal, Çar, Per, Cum, Cmt, Paz": harf olarak doğru. TDK kısaltmalar dizininde noktalı yazılırlar ("Pzt.", "Sal."); dar tablo başlığında noktasız kullanım yaygın. Varsayım, isteğe bağlı.
  - Hücreler boş ve işaretleme aracı yok; kullanıcı elle "x" yazmak zorunda.
  - 8 sütunlu tablo, en dar hücre genişliği 80 piksel olduğu için (`extensions/index.ts:69`) en az 640 piksel ister; telefonda yatay kaydırma gerekir (koddan çıkarım, ekranda görülmedi).
- **Yararlılık:** Orta. Haftalık Planlayıcı ile aynı fikir (hafta ızgarası), eksenler ters.

### 6.9 Okuma Listesi (`reading-list`, satır 272-290, Kişisel)

- **Açıklama:** `Okuduklarım, okuyacaklarım ve notlar.` Açıklama uygulamanın sesi olduğu için birinci kişi olmamalı. Düzeltme: `Okudukların, okuyacakların ve notların.`
- **Yapı:** 3 H2, 2 görev listesi, 4 sütun ve 3 satırlık tablo (veri satırları boş).
- **Şema:** Sorunsuz.
- **İçerik:**
  - Satır 280 ve 282 `Kitap adı, Yazar`: "Yazar" gereksiz büyük harfle. Düzeltme: `Kitap adı, yazar`.
  - Satır 279 "Şu An Okuduklarım": yazımı doğru ("şu an" ayrı yazılır).
- **Yararlılık:** İyi.

### 6.10 Yapılacaklar Listesi (`todo-list`, satır 293-307, Planlama)

- **Açıklama:** `Öncelikli görevler ve takip listesi.` Belirsiz. Düzeltme: `Önceliğe göre ayrılmış görev listesi.`
- **Yapı:** 3 H2, 3 görev listesi.
- **Şema:** Sorunsuz.
- **İçerik:**
  - Satır 300, 302, 304 başlıkları "Öncelikli", "Normal", "Düşük Öncelik": üçü farklı kalıpta. Düzeltme: "Yüksek Öncelik", "Orta Öncelik", "Düşük Öncelik" (Ürün Gereksinimleri tablosundaki Yüksek, Orta, Düşük ile de uyumlu).
- **Yararlılık:** İnce ama amacı bu. Editörde tek tuşla yapılabilen bir içerik; en az değer katan şablonlardan.

### 6.11 Haftalık Planlayıcı (`weekly-planner`, satır 308-329, Planlama)

- **Açıklama:** "Günlere ayrılmış haftalık program." Doğru.
- **Yapı:** 2 H2, 4 sütun ve 8 satırlık tablo, boş not alanı.
- **Şema:** Sorunsuz.
- **İçerik:**
  - Satır 315: İlk H2 "Haftalık Plan", sayfa başlığı "Haftalık Planlayıcı" ile neredeyse aynı. Düzeltme: başlığı kaldırmak veya "Program" yapmak.
  - Gün adları ve "Sabah", "Öğle", "Akşam" doğru.
- **Yararlılık:** İyi.

### 6.12 Seyahat Planı (`travel-plan`, satır 330-353, Planlama)

- **Açıklama:** "Gezi programı, bavul listesi ve bütçe." Doğru.
- **Yapı:** 4 H2, madde listesi, numaralı liste, 4 görev, 3 sütun ve 6 satırlık tablo.
- **Şema:** Sorunsuz.
- **İçerik:**
  - **Satır 340 (görünür hata):** Numaralı liste öğeleri kendi içinde de numara taşıyor: `"1. Gün: Varış ve yerleşme"`. Editörde "1. 1. Gün: Varış ve yerleşme" olarak çift numarayla görünür (koddan çıkarım). Düzeltme: `ordered` yerine `bullet` kullanmak.
  - Satır 338 "Hedef: ": bu bağlamda "amaç" diye de okunuyor. Düzeltme: "Gidilecek Yer: ".
  - Satır 348 "Yeme-içme": ikilemeler ayrı ve kısa çizgisiz yazılır. Düzeltme: "Yeme içme".
  - Satır 345 "Tahmini", "Gerçek": Düzeltme: "Tahmini", "Gerçekleşen".
  - Satır 349 "Aktiviteler": isteğe bağlı "Etkinlikler".
- **Yararlılık:** İyi; en dolu şablonlardan.

### 6.13 Bütçe Planı (`budget`, satır 354-380, Planlama)

- **Açıklama:** "Gelir, gider ve tasarruf takibi." Doğru.
- **Yapı:** 3 H2, 2 tablo (2 sütun ve 3 satır, 3 sütun ve 7 satır), 2 görev.
- **Şema:** Sorunsuz.
- **İçerik:**
  - Satır 369 "Tahmini", "Gerçek": Seyahat Planı ile aynı düzeltme ("Gerçekleşen").
  - İki tabloda da "Toplam" satırı yok; Seyahat Planı bütçesinde var (satır 350). Tutarlılık için eklenmeli.
  - Dönem bilgisi yok; "Dönem: " satırı eklenebilir.
- **Yararlılık:** İyi. Gider tablosu Seyahat Planı bütçesiyle aynı kalıp; ortak bir yardımcı işlevden üretilebilir.

### 6.14 Etkinlik Planı (`event-planning`, satır 381-402, Planlama)

- **Açıklama:** "Etkinlik detayları, yapılacaklar ve davetliler." Doğru.
- **Yapı:** 4 H2, madde listesi, 3 görev, 3 sütun ve 4 satırlık tablo, boş not alanı.
- **Şema:** Sorunsuz.
- **İçerik:**
  - **Satır 391 "Mekan ayarlama":** doğru yazım "Mekân ayarlama" (düzeltme işaretli).
  - Satır 394 "İsim": kayıt formundaki etiket "Ad Soyad". Düzeltme: "Ad Soyad".
- **Yararlılık:** İyi.

### 6.15 Ders Notları (`study-notes`, satır 405-424, Eğitim)

- **Açıklama:** "Anahtar kavramlar, notlar ve sorular." Doğru.
- **Yapı:** 5 H2, 3 madde listesi, 2 boş bölüm, 1 ayırıcı çizgi.
- **Şema:** Sorunsuz.
- **İçerik:** Yazım sorunu yok. Tek ayırıcı çizgi yalnızca ilk bölümden sonra (satır 414); ya hepsinde olmalı ya hiçbirinde.
- **Yararlılık:** İyi. Cornell Notları ile büyük ölçüde örtüşüyor (Anahtar Kavramlar, Notlar, Özet).

### 6.16 Araştırma Notları (`research-notes`, satır 425-443, Eğitim)

- **Açıklama:** "Araştırma sorusu, kaynaklar ve bulgular." Doğru.
- **Yapı:** 5 H2, 4 boş bölüm, 1 madde listesi (2 öğe). En az içerikli üç şablondan biri (7 metin düğümü, 5'i başlık; Cornell Notları ve Blog Yazısı da 7).
- **Şema:** Sorunsuz.
- **İçerik:** Yazım sorunu yok.
- **Yararlılık:** İnce; beş başlıktan ibaret. Öneri: "Yöntem" bölümü ve Kaynak, Yazar, Yıl, Not sütunlu kaynak tablosu.

### 6.17 Cornell Notları (`cornell-notes`, satır 444-463, Eğitim)

- **Açıklama:** "İki sütunlu akademik not sistemi." Doğru.
- **Yapı:** 2 H2, 2 sütunlu blok (sol: H3 ve 3 maddeli liste; sağ: H3 ve 3 boş paragraf), 2 ayırıcı çizgi.
- **Şema:** Sorunsuz (`count: 2`, 2 sütun, her sütunda blok içerik).
- **İçerik:**
  - Satır 456 "Anahtar Noktalar" başlığının altındaki öğeler "Soru / ipucu 1". Başlık ile içerik uyuşmuyor; Cornell yönteminde bu sütun ipucu ve soru sütunudur. Düzeltme: "İpuçları ve Sorular".
  - Sütunlar eşit genişlikte. Cornell düzeninde ipucu sütunu dar, not sütunu geniştir. `columns` düğümü `widths` niteliğini destekliyor (yüzde dizisi, `extensions/columns.ts:21-34`); `widths: [30, 70]` verilebilir. Bunun için `columns()` yardımcı işlevine `widths` parametresi eklenmeli (satır 92-99).
- **Yararlılık:** İyi; sütun özelliğini gösteren iki şablondan biri.

### 6.18 Blog Yazısı (`blog-post`, satır 466-486, Yaratıcı)

- **Açıklama:** `Giriş, gelişme, sonuç yapısı.` Sıralamada "ve" yok ve sayfadaki başlık "Gelişme" değil "Ana Bölüm". Düzeltme: açıklama `Giriş, gelişme ve sonuç bölümleri.`, satır 475 başlığı "Gelişme".
- **Yapı:** 3 H2, 2 H3, yönerge paragrafı, 4 boş bölüm, ayırıcı çizgi, alıntı.
- **Şema:** Sorunsuz.
- **İçerik:**
  - Satır 474 `Okuyucunun dikkatini çekecek bir giriş paragrafı...`: yarım ifade. Düzeltme: `Okuyucunun dikkatini çekecek bir giriş paragrafı yaz.`
  - **Satır 484** `Yazınızdan akılda kalmasını istediğiniz en önemli mesaj.`: siz biçimi. Düzeltme: `Yazından akılda kalmasını istediğin en önemli mesaj.`
- **Yararlılık:** Yeterli; çoğu boş başlık.

### 6.19 Beyin Fırtınası (`brainstorm`, satır 487-508, Yaratıcı)

- **Açıklama:** "Fikirler, değerlendirme ve seçim." Doğru.
- **Yapı:** 4 H2, 2 boş bölüm, 5 maddeli liste, 4 sütun ve 4 satırlık tablo.
- **Şema:** Sorunsuz.
- **İçerik:** Yazım sorunu yok. "Konu / Problem" ve "Sonuç / Karar" başlıkları doğru; isteğe bağlı olarak "Problem" yerine "Sorun".
- **Yararlılık:** İyi.

### 6.20 SWOT Analizi (`swot-analysis`, satır 509-533, Yaratıcı)

- **Açıklama:** "Güçlü ve zayıf yönler, fırsatlar ve tehditler." Doğru.
- **Yapı:** 2 H2, alt alta iki adet 2 sütunlu blok (dört H3 ve dört liste), 2 ayırıcı çizgi.
- **Şema:** Sorunsuz (iki blokta da `count: 2` ve 2 sütun).
- **İçerik:** Yazım sorunu yok.
- **Kategori:** "Yaratıcı" yerine "İş" olmalı.
- **Yararlılık:** İyi; sütun bloğunu en iyi kullanan şablon.

## 7. Şablonlar Arası Tekrar ve Örtüşme

| Tekrar | Yer | Öneri |
|---|---|---|
| "Notlar" başlığı altında boş paragraf | Toplantı Notları 123, Alışkanlık Takibi 268, Etkinlik Planı 399, Ders Notları 417, Cornell Notları 457 | Sorun değil; bilgi amaçlı. |
| "Aksiyon Maddeleri" başlığı | Toplantı Notları 126, Retrospektif 185 | Terim değişirse birlikte değişmeli. |
| "Kalem veya Kategori, Tahmini, Gerçek" bütçe tablosu | Seyahat Planı 344-351, Bütçe Planı 368-376 | Aynı kalıp; sütun adları birlikte düzeltilmeli. |
| "Konu" başlığı, ayırıcı, sütunlar, ayırıcı, kapanış başlığı iskeleti | Cornell Notları 451-461, SWOT Analizi 516-531 | Sorun değil; aynı düzen kalıbı. |
| Anahtar kavramlar, notlar, özet | Ders Notları, Cornell Notları | İki şablon aynı işi görüyor; Ders Notları sade, Cornell sütunlu. Kalabilir ama açıklamalar farkı vurgulamalı. |
| Hafta ızgarası tablosu | Alışkanlık Takibi 261-267, Haftalık Planlayıcı 316-325 | Farklı amaç; kalabilir. |
| "Hedef 1, Hedef 2, Hedef 3" | Proje Planı 140, Hedefler 242 ve 244, Bütçe Planı 378 | Sorun değil. |
| Önceliklere ayrılmış görev listeleri | Yapılacaklar Listesi, Haftalık Rapor, Hedefler | Yapılacaklar Listesi en az özgün olan. |

## 8. Değişiklik Listesi (Satır Satır)

Kesin düzeltmeler:

| Satır | Mevcut | Düzeltilmiş | Neden |
|---|---|---|---|
| 114, 134, 159, 176, 193, 221, 238, 257, 276, 297, 312, 334, 358, 385, 409, 429, 448, 470, 491, 513 | emoji ikonlar | Bölüm 5'teki `lucide:...` değerleri | Emoji kararı |
| 138 | `Projenin kısa bir açıklamasını buraya yazın...` | `Projenin kısa bir açıklamasını buraya yaz.` | Hitap, noktalama |
| 158 | `Tamamlananlar, devam edenler ve gelecek plan.` | `Tamamlananlar, devam edenler ve gelecek haftanın planı.` | Bozuk ifade |
| 163 | `tasks("Tamamlanan iş 1", "Tamamlanan iş 2")` | `bullet(...)` | Tamamlanan iş boş onay kutusuyla gösteriliyor |
| 175, 179, 181 | `Neler iyi gitti, neler geliştirilebilir.` ile "Ne İyi Gitti?", "Ne Geliştirilebilir?" | Başlıklar: "Neler İyi Gitti?", "Neler Geliştirilebilir?" | Tutarlılık |
| 183 | `Denemeler / Yeni Fikirler` | `Denenecek Yeni Fikirler` | Anlatım |
| 197 | `Ürün gereksinimlerinin kısa bir özeti...` | `Ürünün ne olduğunu ve neden yapıldığını birkaç cümleyle özetle.` | Yarım ifade |
| 220 | `Günlük yansımalar, minnettarlık ve notlar.` | `Günün değerlendirmesi, minnettar oldukların ve notların.` | Çeviri kokusu |
| 226 | `Minnettarlıklar` | `Minnettar Olduklarım` | Çeviri kokusu |
| 227 | `Minnettarlık 1`, `Minnettarlık 2`, `Minnettarlık 3` | `Minnettar olduğum şey 1`, `2`, `3` | Çeviri kokusu |
| 247 | `Teslim Tarihi` | `Hedef Tarih` | Yanlış kelime |
| 260 | H2 `Alışkanlık Takibi` | `Bu Hafta` | Sayfa başlığının tekrarı |
| 275 | `Okuduklarım, okuyacaklarım ve notlar.` | `Okudukların, okuyacakların ve notların.` | Hitap |
| 280, 282 | `Kitap adı, Yazar` | `Kitap adı, yazar` | Büyük harf |
| 296 | `Öncelikli görevler ve takip listesi.` | `Önceliğe göre ayrılmış görev listesi.` | Belirsiz |
| 300, 302 | `Öncelikli`, `Normal` | `Yüksek Öncelik`, `Orta Öncelik` | Tutarlılık |
| 315 | H2 `Haftalık Plan` | `Program` | Sayfa başlığının tekrarı |
| 338 | `Hedef: ` | `Gidilecek Yer: ` | İki anlamlı |
| 340 | `ordered("1. Gün: ...", "2. Gün: ...", "3. Gün: ...")` | `bullet(...)` | Çift numaralandırma |
| 345, 369 | `Gerçek` | `Gerçekleşen` | Anlatım |
| 348 | `Yeme-içme` | `Yeme içme` | Yazım |
| 391 | `Mekan ayarlama` | `Mekân ayarlama` | Yazım |
| 394 | `İsim` | `Ad Soyad` | Terim birliği |
| 456 | `Anahtar Noktalar` | `İpuçları ve Sorular` | Başlık ile içerik uyumsuz |
| 469 | `Giriş, gelişme, sonuç yapısı.` | `Giriş, gelişme ve sonuç bölümleri.` | Noktalama, tutarlılık |
| 474 | `Okuyucunun dikkatini çekecek bir giriş paragrafı...` | `Okuyucunun dikkatini çekecek bir giriş paragrafı yaz.` | Yarım ifade |
| 475 | `Ana Bölüm` | `Gelişme` | Açıklamayla uyum |
| 484 | `Yazınızdan akılda kalmasını istediğiniz en önemli mesaj.` | `Yazından akılda kalmasını istediğin en önemli mesaj.` | Hitap |
| 514 | `category: "yaratici"` | `category: "is"` | Yanlış kategori |

İsteğe bağlı iyileştirmeler:

| Satır | Mevcut | Öneri |
|---|---|---|
| 19 | Kategori etiketi `Yaratıcı` | `Yaratıcılık` |
| 126, 185 | `Aksiyon Maddeleri` | Satır 126: `Görevler ve Sorumlular`. Satır 185: `Yapılacaklar`. |
| 127 | Görev ve sorumlu aynı satırda | Görev, Sorumlu, Son Tarih tablosu; ayrıca "Alınan Kararlar" bölümü |
| 147 | `Yayınlama` | `Yayına Alma` |
| 151-152 | `Riskler ve Çözümler` ve boş paragraf | `Riskler ve Önlemler` ve Risk, Olasılık, Etki, Önlem tablosu |
| 245 | `Aksiyon Planı` | `Eylem Planı` |
| 248-249 | İki satır da `İlk adım` | İkinci satır `İkinci adım` |
| 262 | `Pzt, Sal, Çar, Per, Cum, Cmt, Paz` | Noktalı biçim (`Pzt.` ve devamı); varsayım |
| 349 | `Aktiviteler` | `Etkinlikler` |
| 362-366, 368-376 | Toplam satırı yok | `Toplam` satırı |
| 431-441 | Beş boş başlık | `Yöntem` bölümü ve kaynak tablosu |
| 454-458 | Eşit iki sütun | `widths: [30, 70]` |
| 119, 122, 125, 414 | Tutarsız ayırıcı çizgiler | Kaldırmak |
| 3, 14-20 | Türkçe kategori anahtarları | `work`, `personal`, `planning`, `education`, `creative` |

## 9. Sayılarla Özet

- Şablon: 20. Şema sorunu olan: 0.
- Emoji ikon: 20 (3'ü görünüm seçicili). Gövdede emoji: 0.
- "Siz" hitabı: 2 yer (satır 138, 484). Birinci kişi açıklama: 1 yer (satır 275).
- Yazım hatası: 2 (satır 348 "Yeme-içme", satır 391 "Mekan").
- Noktalama ve yarım ifade: 4 (satır 138, 197, 469, 474).
- Çeviri kokan veya bozuk ifade: 5 (satır 158, 220, 226, 227, 247).
- Görünür yapı kusuru: 4 (satır 340 çift numara, satır 163 tamamlanan işte boş onay kutusu, satır 260 ve 315 başlık tekrarı).
- Başlık ile içerik uyumsuzluğu: 3 (satır 175-181, 456, 469-475).
- Yanlış kategori: 1 (SWOT Analizi).
- İnce şablon: 2 (Araştırma Notları, Yapılacaklar Listesi).
