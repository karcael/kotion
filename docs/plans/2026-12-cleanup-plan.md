# Kotion Toparlama Planı: Kalan Fazlar İçin Uygulama Kılavuzu

Bu belge, işi devralan modelin başka hiçbir şeye ihtiyaç duymadan ilerleyebilmesi için yazıldı. Faz 1, 2 ve 3 tamamlandı; canlıda v1.6.2 çalışıyor.

## Nasıl Devam Edilir
Sahip "Selam, yenileme işine devam edelim" ya da benzerini dediğinde:
1. Bu dosyayı ve `memory.md` içindeki "Current state" ile "December 2026 audit and clean-up" bölümlerini oku. `git status` ve `git log --oneline -5` ile durumu gör; proje kökünde `.jarvis/` içinde not var mı bak.
2. `docs/report/data.js` içindeki `progress` listesinde işaretlenmemiş ilk adımı bul. Devam edilecek yer orasıdır.
3. Sahibe iki üç cümleyle nerede olduğumuzu ve neyle başladığını söyle, sonra başla. Teknik işler için izin sorma; iş yönetimi sende.
4. Yalnızca şu durumlarda dur ve sahibini bekle: Faz 4 ve Faz 5 başındaki tasarım taslağının onayı, ürünü değiştiren bir tercih, geri dönüşü olmayan ve planda yazmayan bir işlem.
5. Bir adım bittiğinde ilerleme listesini güncelle (aşağıda). Bir faz bittiğinde yayınla, `memory.md` dosyasını güncelle ve sıradaki faza geç.

## İlerleme Listesini Güncelleme
- Kaynak depoda: `docs/report/` (`index.html`, `data.js`, `img/`). Adımı bitirince `data.js` içinde o adımın `done` değerini `true` yap ve `progress.updated` tarihini güncelle. Faz biterse aynı dosyadaki `phases` dizisinde o faza `done: "<tarih>'te Yayımlandı"` ekle ve `meta.facts` ile `meta.verdict` satırlarını güncelle.
- Sonra raporu güncelle: artifact kimliği `69f3fb90-e082-4249-b528-251345f9a3d0` (başlık "Kotion Sağlık Raporu"). Artifact aracıyla önce güncel sürüm kimliğini al (`get_artifact`), sonra dosyadan yayınla (`publish_files`): `slug`, `base_version` ve `files: [{ as: "data.js", path: "<depo>/docs/report/data.js" }]`. `index.html` değiştiyse onu da ekle. Görseller değişmediyse gönderme.
- Sahibe "raporu güncelledim" de; "yayımladım" deme. Artifact aracı o oturumda yoksa bunu söyle ve `data.js` dosyasını yine de güncel tut.
- Değişikliği commit et (`docs: update the progress list`).

## Çalışma Üslubu
- Sahiple Türkçe ve "sen" diye konuş; kısa ve net yaz. Uzun işlerde arada bir iki cümlelik durum notu düş.
- Her fazın sonunda şu sırayla özetle: ne değişti, nasıl doğruladın, neyi doğrulayamadın, sahibin bilmesi gerekenler, sırada ne var. Doğrulayamadığın şeyi doğrulanmış gibi anlatma.
- Hata yaparsan açıkça söyle ve kök nedenini düzelt (örnek: v1.6.0 imajının kurulamaması `memory.md` içinde anlatılıyor).
- Kullanım limitine dikkat et: büyük dosyaları baştan sona yeniden okuma, komutları birleştir, ekran görüntülerini küçük ölçekte ve gerektiği kadar al, alt görevlendirmeyi yalnızca güvenlik incelemesi gibi gerçekten değer katan yerlerde kullan.
- Tarayıcı testinde: sahibin Chrome'undaki Bitwarden eklentisi giriş formundan sonra görünmez bir çubuk ekleyip tıklamaları yutar; uygulama hatası değildir (`bit-notification-bar-root` öğesini gizle ya da öğeye referansla tıkla).
- Uçtan uca kontroller: `scripts/e2e/README.md`. Yeni bir kural yazdığında ilgili betiğe kontrolünü de ekle.

## Başlamadan Önce Oku
- `memory.md`: bütün kararlar, yapılanlar, tuzaklar ve yayın yöntemi. En güncel kaynak budur.
- `architecture.md` bölüm 3.1, 3.1.1, 3.4.9, 3.5.0: oturum, erişim kuralları, çöp ve arama, kayıt kuyruğu.
- `docs/audit/2026-12-copy-inventory.md`: 437 arayüz metninin düzeltilmiş hali ve terim sözlüğü.
- `docs/audit/2026-12-templates-report.md`: 20 şablonun incelemesi ve ikon eşleşmesi.
- Denetim raporu (117 bulgu, faz etiketli): https://claude.ai/artifact/E5r1j1kVc7r4BLaN8PbeNB

## Değişmeyen Kurallar
- Hitap "sen". Başlık, düğme ve menü öğelerinde her kelime büyük harfle başlar ("ve", "ile", "da" küçük kalır). Cümleler noktayla biter. Uzun tire yok.
- Arayüzde emoji yok: düğme, menü, şablon kartı, yedek ikon ve boş durumlarda yalnızca Lucide ikonları. **İçerikte emoji serbest**: kullanıcı sayfa ikonu olarak ya da metin içinde emoji kullanabilir, ikon seçicideki emoji sekmesi kalır.
- Kod ve yorumlar İngilizce. Commit mesajları İngilizce, mevcut üslupta, yapay zekâ imzası yok.
- Her davranış değişikliği önce başarısız bir testle başlar (Vitest). Saf mantık `src/lib` altında, testiyle birlikte.
- Bir iş bitti demeden önce: `npx tsc --noEmit`, `npm test`, `npm run build` ve `JWT_SECRET="" npx next build`.
- Tekrar eden arayüz parçası ortak bileşene çıkarılır; kopyalanmaz.
- Proxy (`src/proxy.ts`) veritabanına dokunamaz. İstemci tarafındaki zamanlayıcılar `backgroundFetch` kullanır. 401 alan kod `reportUnauthorized()` çağırır.
- `CLAUDE.md` içindeki commit edilmemiş Jarvis bölümü sahibindir; dokunma, commit etme.

## Her Fazın Akışı
1. `main` üzerinden dal aç (`feat/...` ya da `fix/...`).
2. Görünümü değiştiren fazlarda (4 ve 5) önce etkileşimli bir tasarım taslağı artifact'ı hazırla, sahibine göster, onayını bekle.
3. Uygula; testler, tip denetimi, derleme.
4. Yerel sunucuda (`npm run dev`) gerçek isteklerle ve tarayıcıda doğrula. Test hesabı gerekiyorsa yerel veritabanında `@kotion.test` uzantılı yeni hesap aç; kayıt kapalı olduğu için önce bir sayfayı o adrese davet et ya da `REGISTRATION_OPEN=true` ile çalıştır.
5. Belgeleri güncelle: `architecture.md`, `api.md`, `database.md`, `memory.md`, `CHANGELOG.md`.
6. Dalı gönder ve **etiketlemeden önce** imajı sunucuda dene (aşağıda).
7. `Release vX.Y.Z` commit'i (`package.json`, `package-lock.json`, `CHANGELOG.md`), açıklamalı etiket, `main`'e ileri sarma, push (etiket ayrıca).
8. Yayın, sonra `memory.md` içindeki "Production" satırını güncelle.

## Yayın Yöntemi
- Sunucu: `ssh karcael@192.168.50.184`, klasör `~/kotion`. Komutlardan önce ne yapacağını sahibine yaz.
- Betikte `set -eo pipefail` kullan; yoksa başarısız bir kurulum fark edilmeden geçer.
- Deneme imajı: `git fetch origin <dal>`, `git worktree add --detach /tmp/kotion-build origin/<dal>`, `docker build -t kotion-app:test .`, sonra `image: kotion-app:test` içeren bir override dosyasıyla `docker compose run --rm --no-deps -T app` içinde `prisma db push` ve `node server.js` deneyip giriş sayfası ile bir veritabanı isteğini kontrol et. Bitince worktree ve override dosyasını sil.
- Yayın: yedek (`~/kotion-backups/<zaman>-before-<sürüm>/`), `docker tag kotion-app:latest kotion-app:<önceki sürüm>`, `git pull --ff-only`, `docker compose build app`, `docker compose up -d app`, sağlık bekle, dışarıdan `https://kotion.webcen.com.tr/login` kontrolü.
- Asla `docker compose down` kullanma. Yalnızca `app` servisi yenilenir. Şema değişiklikleri yalnızca ekleme olmalı (`db push` yıkıcı değişiklikte durur).

## Faz 4: Arayüz Temeli ve Mobil (v1.7.0)
- **Tasarım taslağı 21 Aralık 2026'da onaylandı.** Tuval: https://claude.ai/artifact/1cB4Emnt11DXo6qByCrsBn (kimlik `04e93aa4-3545-468a-a4ca-e0cedc247f51`). Kaynağı depoda: `docs/design/2026-12-phase4/`. Uygulamadan önce bu dosyaları oku; ölçüler ve metinler oradan alınır.
- Sahibin kararları: mobilde **A** (üst çubuk ve çekmece; `MobileB.dc.html` yalnızca karşılaştırma içindi, uygulanmaz). Kayıt göstergesinin hata metni cümle biçiminde: "Kaydedilemedi, yeniden denenecek." İkon seçicide "Sık Kullanılanlar" satırının altında **bütün ikonlar kategorilere ayrılmış** olarak da görülebilmeli (kategori süzgeci, kaydırılan liste); arama Türkçe adlarla çalışır.
- Taslaktaki değerler: ikincil metin `#6f6e69` (koyu temada `#a3a29e`), vurgu metni ve birincil düğme `#1a6ec0` (koyu temada `#74b3e8`), yumuşak vurgu zemini `#e7f0fa`, giriş kutusu kenarlığı `#918f8a`, tehlike `#c2362b`, koyu tema kenarlığı `#373737`, odak halkası `#2383e2`. Satır yüksekliği masaüstünde 30, dokunmatikte 44 piksel; düğmeler 32 ve 36 piksel; köşe yarıçapı 6 (düğme, satır), 8 ile 10 (menü, kart), 12 (pencere). Yazı tipi değişmez.
- Hesap Ayarları tek sütunlu bir penceredir (Profil, Şifre, Görünüm, Oturumlar); sekme yok, mobilde aynı düzen kullanılır.
- **Stil katmanı:** `src/app/globals.css` içindeki katmansız üç kuralı (`* { border-color }`, `button { cursor }`, `:focus-visible`) `@layer base` içine al, odak kuralından `border-radius` satırını çıkar. Bu, Tailwind sınıflarını ezen kök nedendir.
- **Ortak bileşenler:** `Modal` (odak tuzağı, Escape, odak iadesi, `role="dialog"`), `Menu`/`Popover`, `Button`, `IconButton` (zorunlu `aria-label`, en az 32 piksel), `Input`. Mevcut `DialogFrame` ve `ConfirmModal` bunların üzerine taşınır. Arama, paylaşım, çöp kutusu, görsel, sayfa bağlantısı pencereleri ve bütün menüler bunları kullanır; `share-dialog.tsx` içindeki kopya onay penceresi silinir. Onay penceresinde ilk odak Vazgeç düğmesinde olur.
- **Mobil:** `main-layout.tsx` içinde mobilde `marginLeft` sıfır; çekmece kapalı başlar; menü, sayfa yolu ve eylemleri taşıyan sabit bir üst çubuk; `.ProseMirror` yan boşluğu dar ekranda küçülür; yalnızca üzerine gelince görünen düğmeler dokunmatikte kalıcı, klavye odağında görünür; `h-screen` yerine `h-dvh`.
- **Hizalama ve kontrast:** başlık, ikon ve metin tek sütunda; `--muted-fg` açık temada en az 4,5'e 1; metinde saydamlık yok; karanlık temada kenarlık zeminden ayrışır; bildirimler temayı izler (`Toaster`).
- **Metinler:** döküm dosyasındaki "değişmeli" ve "önerilir" satırlarının hepsini uygula; sözlüğü tek kaynak yap; "Adsız" gibi tekrarları tek yardımcıdan üret; API hata mesajlarındaki kod adlarını kaldır.
- **İkonlar:** şablon ikonlarını rapordaki Lucide eşleşmesine çevir. Önce şablon kartı, çöp kutusu satırı ve dışa aktarma başlığını `PageIcon` kullanır hale getir. İkon seçicinin ikon sekmesine elle seçilmiş "Sık Kullanılanlar" bölümü ve Türkçe anahtar kelime araması ekle, listeyi kaydırdıkça çiz. Emoji sekmesi kalır.
- **Kenar çubuğu:** etkin sayfanın üst sayfaları kendiliğinden açılır ve satır vurgulanır; açık dallar hatırlanır; satır gerçek bağlantı olur, eylem düğmeleri kardeş öğe; paylaşılan sayfalar açılabilir; "Yeni Sayfa" tek yardımcıdan, hata bildirimiyle.
- **Şablonlar:** rapordaki yazım ve kurgu düzeltmeleri; dar tablolu şablonlar Faz 5'teki tablo düzeninden sonra yeniden kurulur, burada yalnızca metin ve ikon.
- **Hesap Ayarları:** kullanıcı menüsünden açılan pencere: ad değiştirme, şifre değiştirme (mevcut şifre sorulur), üç seçenekli tema, tüm cihazlardan çıkış. Sunucu: `Session` tablosu (`id`, `userId`, `createdAt`, `lastSeenAt`), token içinde oturum kimliği, `getSession` kaydı doğrular, çıkış kaydı siler, şifre değişimi diğer oturumları siler. Eski tokenlar (kimliksiz) süreleri dolana kadar geçerli kalır.
- **Hata sayfaları ve küçükler:** arama yükleniyor durumu ve seçili satırın kaydırılması; çöp kutusunda arama boş durumu; başlığı boş sayfalar için yedek; `⌘K` ipucu platforma göre.

## Faz 5: Editör ve Tablolar (v1.8.0)
- **Tasarım taslağı 21 Aralık 2026'da onaylandı.** Tuval: https://claude.ai/artifact/GvWc844L3CVfYoQ9dQUR85 (kimlik `80f1bea9-9440-409b-be0b-6721873bd5a2`). Kaynağı: `docs/design/2026-12-phase5/`. Sahibin kararı: tabloda **B (kutulu: bütün hücre kenarlıkları, gri başlık satırı)**; A yalnızca karşılaştırma içindi. İçindekiler listesi sağ kenarda, telefonda üst çubuktaki düğmeyle açılır. Geri kalan çizimler olduğu gibi uygulanır.
- Faz 6 için sahibin isteği: onay gerektiren bir şey varsa ona sunulsun. Tek konu dosya temizliği: önce silinecek dosyaların listesi çıkarılır ve sahibine gösterilir, onaydan sonra silinir.
- **Tablolar:** `.tableWrapper` metin sütununa hizalanır ve varsayılan olarak sütunu doldurur; taşınca sütunun içinde yana kayar. Başlık hücreleri sola hizalı; zebra yerine satır vurgusu. Altta ve sağda artı düğmeleri; satır ve sütun başında tutamaç (yazılı menü: ekle, sil, taşı); hücre birleştirme ve ayırma, başlık sütunu; ekleme sırasında boyut seçimi; sayı hücreleri sağa hizalı. Dışa aktarma aynı stili kullanır.
- **Yüzen menüler:** biçim, tablo ve sütun menüleri Floating UI tabanlı tek bileşende; kaydırmayı izler, içeriği örtmez; düğmeler editörün odağını almaz; etkin durumlar `useEditorState` ile.
- **Slash menüsü:** konum gerçek yüksekliğe göre; sonuç yokken tuşlar editöre kalır; anahtar kelimeler ve `foldForSearch` ile Türkçe arama; pencere iptalinde eğik çizgi metni kalmaz.
- **Kod bloğu:** Tab girinti ekler, Shift ve Tab geri alır; `hljs` renkleri açık ve koyu temada; dil listesinde arama.
- **Sütunlar:** imleç ilk sütuna; boş sütunda ipucu; blok metin sütununa hizalı.
- **Başlıklar:** ölçek 30, 24, 20; dördüncü düzey ya belirgin stil ya üçüncüye çevirme; ilk blokta üst boşluk yok.
- **Görsel:** yapıştırma ve sürükleyip bırakma (ortak `uploadImage`), köşeden boyutlandırma, hizalama, alt yazı.
- **Bağlantı:** tarayıcı penceresi yerine uygulama içi küçük pencere; adres düzeltme, düzenleme, kaldırma.
- **Sürükleme tutamacı:** bloğu editörün konum bilgisinden bul; işlemler hedefli; dosyayı üçe böl; "Kopyala" yerine "Çoğalt".
- **Salt okunur mod:** tek bir `canEdit` değeri başlık, araç çubuğu, kapak ve boyutlandırıcılara uygulanır; görüntüleyiciye rozet.
- **Yeni bloklar:** Bilgi Kutusu, Açılır Liste, Alt Sayfa Bloğu (yeni alt sayfa açar ve bağlantısını koyar), Metin ve Vurgu Rengi. Hepsi slash menüsünde, dönüştürme menüsünde ve dışa aktarmada yer alır; `getEditorExtensions()` tek şema kaynağı olarak kalır.
- **Sayfa Taslağı ve İçindekiler:** sayfanın kenarında başlıklardan üretilen liste; sayfa başına açılıp kapatılabilir (`Document` üzerinde ek bir alan).
- Bu fazdan sonra tablolu şablonları yeni düzenle yeniden kur.

## Faz 6: Temizlik ve Süreç (v1.8.1)
- Bütün Türkçe kod yorumlarını İngilizceye çevir; ölü kodu sil (`collaboration-cursor` stilleri, kullanılmayan `isPublished` kullanımı Faz 8'e kadar dokunulmaz).
- ESLint kur (`react-hooks` dahil), bulduklarını düzelt.
- Prisma geçiş dosyalarına geç: mevcut şemayı başlangıç noktası al, konteyner açılışında `migrate deploy`.
- Kalıcı silinen sayfaların dosya temizliği: bir dosya yalnızca hiçbir sayfanın içeriğinde, kapağında ya da ikonunda geçmiyorsa ve 30 günden eskiyse silinir.
- `updatedAt` yerine yalnızca içerik ve başlık değişiminde güncellenen ayrı bir alanla "son sayfalar" sıralaması.
- Belgeleri baştan sona kodla eşitle; `CLAUDE.md` içindeki Proje başlığını doldur.

## Faz 7: Yeni Modüller, Birinci Grup (v1.9.0)
- **Dosya Eki:** yükleme ucu görsel dışı türleri de kabul eder (izin listesi, boyut sınırı, içerik imzası kontrolü); dosya bir sayfaya bağlanır ve erişim o sayfanın yetkisiyle verilir; editörde ad, tür ve boyut gösteren ek bloğu.
- **Bağlantı Kartı:** yapıştırılan adresin başlık, açıklama ve görselini sunucu getirir. Yalnızca `http` ve `https`, özel ağ adresleri reddedilir, yönlendirme ve boyut sınırı, zaman aşımı.
- **Video ve Gömme:** izin listesindeki sağlayıcılar (YouTube, Vimeo, harita); `iframe` için sandbox ve CSP `frame-src`.
- **Tarih ve Anma:** metin içinde tarih, sayfa ve kişi anma; anılan sayfa adı güncel kalır.

- **Durum:** 21 Aralık 2026'da v1.9.0 olarak yayına girdi. Bağımsız inceleme yapıldı; açık kalan küçük işler `memory.md` içinde "Open follow-ups" altında.

## Faz 8: Yeni Modüller, İkinci Grup (v1.10.0)
- **Etiketler:** `Tag` ve bağlantı tablosu; ad ve renk; sayfaya etiket verme; kenar çubuğunda ve aramada etikete göre süzme.
- **Herkese Açık Bağlantı:** paylaşım penceresinde aç ve kapat. Açınca rastgele bir belirteç üretilir, `/p/<belirteç>` salt okunur ve girişsiz açılır; kapatınca belirteç silinir, yeniden açınca yenisi üretilir. Alt sayfalar dahil edilmez. Proxy bu yolu oturumsuz geçirir.

- **Durum:** 21 Aralık 2026'da v1.10.0 olarak yayına girdi. Sekiz fazın hepsi tamamlandı. Açık kalanlar: bilerek ertelenen veritabanı geçiş dosyaları ve `memory.md` içindeki küçük takip işleri. Sahibin tablolarla ilgili bir isteği var; ayrıntısını kendisi söyleyecek.

## Rafa Kaldırılanlar
- Yorumlar, kendi şablonun, günlük not, Markdown aktarma, matematik ve diyagram.
- Tablo görünümlü veritabanı ve pano, gerçek zamanlı ortak düzenleme, sürüm geçmişi.
- Sayfa çoğaltma ve taşıma (sahibin listesinde yoktu).

## Model Değişse de Dikkat Edilecekler
- Oturum, yetki ve kayıt mantığına (Faz 1 ile 3) dokunan bir değişiklik gerekirse önce ilgili testleri oku; bu kısımlar bilinçli kurallarla yazıldı ve gerekçeleri `memory.md` içinde.
- Güvenlik gerektiren işlerde (Hesap Ayarları, Dosya Eki, Bağlantı Kartı, Herkese Açık Bağlantı) yayından önce bağımsız bir kod incelemesi çalıştır.
- Emin olmadığın bir ürün kararında dur ve sahibine sor; teknik kararları kendin ver.
