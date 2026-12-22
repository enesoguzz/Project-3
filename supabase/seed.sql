-- Sitenin ilk içeriği (bir kez, boş veritabanında çalıştırılır).
insert into public.settings (title, tagline, url, categories) values ('Doktrinoloji', 'Genç düşünürlerin doktrinlerini yazı, görsel ve etkileşimli motorlarla yayımladığı açık platform.', 'https://enesoguzz.github.io/doktrinoloji/', array['Bilim', 'Teknoloji', 'Şehir', 'Toplum', 'Çevre']);

insert into public.authors (id, name, role, color, bio, photo) values
  ('ela', 'Ela Karaman', 'Gıda mühendisliği öğrencisi', '#e8553a', 'Mutfaktan laboratuvara uzanan sorular soruyor. Gıda güvenliğini herkesin anlayabileceği bir dille anlatmayı amaçlıyor.', ''),
  ('can', 'Can Aydın', 'Matematik ve yazılım', '#2a3bff', 'Algoritmaların arkasındaki sezgiyi görselleştirmeyi seviyor. Sayısal yöntemler üzerine yazıyor.', ''),
  ('defne', 'Defne Yurt', 'Şehir plancısı adayı', '#d99a17', 'Şehirleri yürüyerek okuyor. Yaya ölçeğinde planlama ve kamusal alan üzerine çalışıyor.', ''),
  ('arda', 'Arda Çelik', 'Hukuk ve teknoloji', '#0f8f8a', 'Algoritmik kararların hukuktaki yerini sorguluyor. Dijital haklar üzerine yazıyor.', '');

insert into public.articles (slug, title, dek, cat, author, date, minutes, engine, cover, status, featured, sample, body) values
  ('gida-guvenligi', 'Tehlike bölgesi: mutfağımızdaki görünmez saat', 'Gıda güvenliği yalnızca fabrikaların değil, her mutfağın meselesi. Bir tabak yemeğin oda sıcaklığında geçirdiği saatleri birlikte ölçelim.', 'Bilim', 'ela', '2026-12-12', 1, 'Tehlike bölgesi simülatörü', 'builtin:food', 'published', true, true, 'Akşam yemeğinden kalan pilav tezgâhta soğumaya bırakılır, sonra unutulur. Sabah buzdolabına kaldırılır ve öğlen yeniden ısıtılır. Çoğumuz için sıradan bir gün. Mikrobiyoloji için ise bakterilerin saatlerce katlanarak çoğaldığı bir fırsat.

Gıda güvenliğinde sık kullanılan kavramlardan biri *tehlike bölgesi*dir: yaklaşık 5 °C ile 60 °C arasındaki sıcaklık aralığı. Bu aralıkta pek çok bakteri hızla çoğalabilir ve uygun koşullarda bazı türlerin sayısı yaklaşık 20 dakikada iki katına çıkar.

> Yemeği bozan şey çoğu zaman tarif değil, saattir.

İki katına çıkmak masum görünür. Ama 100 bakteri 20 dakikada 200, bir saatte 800, dört saatte yüz binlerce olur. Aşağıdaki motor bu büyümeyi basitleştirilmiş bir modelle canlandırıyor. Sıcaklığı ve süreyi değiştirip sonucun nasıl değiştiğini izleyin.

[[motor:tehlike-bolgesi]]

Yaygın öneri, bozulabilir gıdaların oda sıcaklığında iki saatten, ortam 32 °C''nin üzerindeyse bir saatten fazla bekletilmemesidir. Büyük tencereler küçük kaplara bölünerek daha hızlı soğutulabilir. Yeniden ısıtırken yemeğin her noktasının iyice ısındığından emin olmak gerekir.

Bu yazının doktrini basit: gıda güvenliği bir laboratuvar bilgisi olarak kalmamalı, her mutfağın gündelik alışkanlığına dönüşmeli. Görünmez saati görünür kılmak, bunun ilk adımı.
'),
  ('matrisin-duzeni', 'Matrisin sessiz düzeni: denklemleri adım adım çözmek', 'Üç bilinmeyenli bir sistemi çözen yüz satırlık bir C programı, sayısal analizin en zarif fikirlerinden birini saklıyor.', 'Teknoloji', 'can', '2026-12-09', 1, 'Gauss eliminasyonu motoru', 'builtin:matrix', 'published', true, true, 'Lisede öğrendiğimiz yok etme yöntemi aslında bir algoritmadır. Bilgisayarlar onu her gün milyarlarca kez çalıştırır: köprülerin yük hesabında, hava tahmininde, oyunların fizik motorlarında.

Gauss eliminasyonu, bir denklem sistemini genişletilmiş bir matris olarak yazar ve satır işlemleriyle onu üst üçgen bir biçime indirir. Sonra son satırdan yukarı doğru çözüm tek tek bulunur. Kısmi pivotlama ise her adımda sütundaki mutlak değeri en büyük elemanı öne alarak yuvarlama hatalarını azaltır.

> Karmaşık görünen bir sistem, doğru sırayla sorulan basit sorulara bölünebilir.

Aşağıdaki motor, Project-3 deposundaki C programının yaptığını tarayıcıda yapıyor. Katsayıları değiştirin ve her satır işlemini adım adım izleyin.

[[motor:gauss]]

Orijinal programda determinant sıfır olduğunda bir uyarı yok. Pivot sıfıra yaklaştığında sonuç anlamsızlaşır. Yukarıdaki motor bu durumu yakalıyor ve sistemin tek bir çözümü olmadığını söylüyor. İyi bir algoritma yalnızca doğru cevabı bulmaz, cevap olmadığında da bunu dürüstçe söyler.
'),
  ('on-bes-dakika', 'On beş dakikalık şehir bir lüks mü, bir hak mı?', 'Gündelik ihtiyaçlarımızın yürüme mesafesinde olması, planlamanın yeni pusulası olabilir mi?', 'Şehir', 'defne', '2026-12-05', 1, '', 'builtin:city', 'published', true, true, 'Bir sabah ekmek almak, çocuğu okula bırakmak ve bir parkta oturmak için arabaya ihtiyaç duymadığınızı düşünün. On beş dakikalık şehir fikri tam olarak bunu sorar: gündelik hayatın temel ihtiyaçları yürüme ya da bisiklet mesafesinde olabilir mi?

Ortalama yürüme hızıyla on beş dakika, bir kilometreden biraz fazla bir yarıçap demek. Bu çemberin içine okul, sağlık ocağı, pazar ve yeşil alan sığdırmak, planlamanın ölçeğini otomobilden insana çevirmeyi gerektirir.

> Şehri ölçmenin en adil birimi adımdır.

Bu yazı, yaya ölçeğinin bir tercih değil bir hak olarak ele alınması gerektiğini savunuyor.
'),
  ('algoritmik-adalet', 'Algoritmik adalet: karar veren kodu kim denetler?', 'Kredi başvurusundan iş ilanına kadar, görünmeyen kurallar hayatımıza yön veriyor. Şeffaflık bir lütuf değil, bir zorunluluk.', 'Toplum', 'arda', '2026-12-01', 1, '', 'builtin:law', 'published', true, true, 'Bir başvurunun reddedildiğini öğrenirsiniz, ama nedenini kimse açıklayamaz. Çünkü kararı bir insan değil, eğitildiği verinin izlerini taşıyan bir model vermiştir.

Algoritmik kararların hukuktaki yeri hâlâ tartışmalı. Bu yazı, etkilenen herkesin kararın gerekçesini öğrenme hakkı olması gerektiğini savunuyor.

> Açıklanamayan bir karar, itiraz edilemeyen bir karardır.

Şeffaflık, denetlenebilirlik ve itiraz yolu: genç bir hukuk doktrininin üç sütunu.
'),
  ('dijital-yalnizlik', 'Bağlantılı ama yalnız: ekranın öbür yüzü', 'Hiç bu kadar çok bağlantımız olmamıştı. Peki neden bu kadar yalnız hissediyoruz?', 'Toplum', 'arda', '2026-11-26', 1, '', 'builtin:alone', 'published', false, true, 'Telefonumuz cebimizde titreşir, bildirimler akar, ama akşamın sonunda konuştuğumuz insan sayısı azalır.

Bu yazı, dijital bağlantının yüz yüze ilişkinin yerine değil yanına konması gerektiğini tartışıyor.

> Bağlantı bir altyapıdır, yakınlık ise bir emektir.
'),
  ('su-ayak-izi', 'Bir fincan kahvenin görünmeyen suyu', 'Tükettiğimiz her ürün, üretim zincirinde fark etmediğimiz kadar su taşır. Su ayak izi kavramına yakından bakış.', 'Çevre', 'ela', '2026-11-20', 1, '', 'builtin:water', 'published', false, true, 'Su ayak izi, bir ürünün tüm üretim zinciri boyunca kullanılan tatlı suyun toplamıdır. Bardaktaki birkaç yüz mililitrenin arkasında çok daha büyük bir hacim saklıdır.

Bu yazı, tüketim tercihlerimizi su üzerinden yeniden düşünmeyi öneriyor.

> Görmediğimiz suyu da harcıyoruz.
');
