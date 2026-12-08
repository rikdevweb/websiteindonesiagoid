# Direktori Erik — Vercel Assets Guard

Versi ini menambahkan pencegahan directory listing dan proses build untuk menghasilkan aset publik yang lebih ringkas.

## Cara kerja

- Source HTML/CSS/JS disimpan di folder `src/`.
- `npm run build` menghasilkan website siap deploy ke `dist/`.
- CSS dikompresi menjadi `style.min.css`.
- `data.js` dan `app.js` digabung menjadi satu `app.bundle.js`; saat dependency Terser terpasang, bundle juga di-minify dan nama variabel lokal di-mangle.
- Setiap folder assets memiliki `index.html` netral untuk mencegah tampilan daftar file pada server lokal yang mengaktifkan directory listing.
- Vercel hanya menerbitkan `dist/` melalui `outputDirectory`.
- `X-Robots-Tag` meminta mesin pencari tidak mengindeks URL di bawah `/assets/`.

## Deploy ke Vercel

1. Simpan perubahan ini ke repository GitHub yang terhubung ke Vercel.
2. Jika ingin source asli tidak dapat dilihat publik di GitHub, ubah repository menjadi **Private** (pastikan akun Vercel masih memiliki akses).
3. Pastikan Root Directory di Vercel menunjuk ke root repository.
4. Build Command: `npm run build`.
5. Output Directory: `dist`.
6. Deploy ulang. Setiap push berikutnya akan menjalankan build otomatis.

`vercel.json` sudah menetapkan build command dan output directory. Jika dashboard memiliki override, sesuaikan dengan nilai di atas.

## Uji lokal

```bash
npm install
npm run build
```

Lalu jalankan server statis dari folder `dist` (bukan dari root repository), misalnya:

```bash
npx http-server dist
```

## Batasan keamanan

- `index.html` di folder assets hanya mencegah daftar direktori; ia **tidak** melindungi file dari akses langsung.
- File CSS/JS yang dikirim ke browser tetap dapat dilihat atau disimpan melalui DevTools/Network. Bundling, minifikasi, dan mangling hanya mempersulit pembacaan, bukan enkripsi.
- File source di `src/` tetap terlihat oleh siapa pun jika repository GitHub bersifat Public. Gunakan repository Private jika source perlu dibatasi kepada pemilik dan kolaborator.
- Jangan menyimpan API key, token, password, atau secret di frontend maupun repository.
- CSP masih mengizinkan Tailwind Play CDN dan `unsafe-eval`; ini bukan CSP paling ketat. Langkah hardening berikutnya adalah mengompilasi Tailwind menjadi CSS lokal dan menghapus izin tersebut setelah kompatibilitas diuji.
- Tidak ada proteksi yang membuat website kebal dari semua pentester/red team. Uji keamanan harus dilakukan hanya pada aset dan domain yang kamu miliki atau diizinkan.
