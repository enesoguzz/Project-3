# Project-3
We created a program which solves system of linear equations. Two files are being created as in and out. The program gives a warning that the File couldn’t be opened if the in or out file is empty. By reading the data in the In file, the program solves the matrix. The determinant of the matrix is being found. If the value of X is equal to 0, The program gives the system of linear equations has no solutions warning. In matrices, the upper triangle is being used. In order to find the value of X, the coefficients of other unknown variables are equalized and subtracted from each other. If the variable is not zero, the row is being replacedand and the same operation is being performed for other unknown values. System of linear equations’ result being found this way and the found values are saved in the out file.

---

## Doktrinoloji web sitesi

`docs/` klasörü, Doktrinoloji yayın platformunun sitesidir ve GitHub Pages ile yayımlanır (Settings → Pages → "Deploy from a branch" → `main` / `/docs`).

- **Okuma** herkese açıktır, üyelik gerekmez.
- **Üyelik** (`/uye/`): ziyaretçi talep gönderir, yönetici onaylayınca hesap yazı yazabilir. Üyeler yalnızca kendi yazılarını yazar ve onaya gönderir.
- **Yönetim paneli** (`/admin/`): üyelik talepleri, üyeler, yazı onayı ve düzenleme, yazarlar, site ayarları.
- **Veritabanı:** hesaplar, yazılar ve görseller Supabase'dedir. Yetkiler satır düzeyi güvenlik kurallarıyla korunur (`supabase/migrations/`). `supabase/seed.sql` ilk içeriktir. Bağlantı bilgisi `docs/assets/db.config.js` dosyasındadır, buraya yalnızca herkese açık "publishable" anahtar yazılır.
- **Eşitleme:** `.github/workflows/icerik.yml` yarım saatte bir yayındaki içeriği `docs/content/` içine kopyalar ve sayfaları (`docs/yazi/*`), site haritasını ve RSS'i yeniden üretir. Site güncel içeriği veritabanından okur, veritabanına ulaşamazsa bu kopyayı gösterir. `docs/content/` içeriği elle düzenlenmemelidir.
- **Kod değişince:** `docs/assets/gen.js` içindeki `V` ve dosyalardaki `?v=` sayıları artırılıp `node scripts/build.mjs` çalıştırılmalıdır.

### Kurulum

1. Boş bir Supabase projesinde `supabase/migrations/` dosyasını, sonra `supabase/seed.sql` dosyasını çalıştırın.
2. Authentication ayarlarında "Confirm email" seçeneğini kapatın (kendi SMTP sunucunuz yoksa Supabase üyelere e-posta gönderemez) ve en kısa şifreyi 10 yapın.
3. Proje adresini ve publishable anahtarı `docs/assets/db.config.js` dosyasına yazın.
4. Siteden üyelik oluşturun, sonra ilk yöneticiyi SQL ile atayın:
   `update public.profiles set role='admin', status='approved' where email='…'; select private.ensure_author(id) from public.profiles where email='…';`
