# Deploy ke Vercel + Supabase

Server kantor (PM2, `npm run build` / `npm start`) **tidak berubah**. Deploy
Vercel memakai file tambahan:

| File | Fungsi |
|---|---|
| `vercel.json` | memberi tahu Vercel cara install & build |
| `scripts/vercel-build.mjs` | build frontend + bundel API jadi 1 serverless function (`.vercel/output`) |
| `vercel/api.ts` | API Express yang sama dengan `server.ts`, tanpa `listen`/Vite/Socket.IO |
| `.vercelignore` | `.env`, backup, dll tidak ikut ter-upload |

Kalau menambah route di `server.ts`, tambahkan juga di `vercel/api.ts`.
Build Vercel sengaja gagal kalau daftarnya beda.

## Yang tidak bisa di Vercel

- **Realtime (Socket.IO) mati.** Data tetap tersimpan, tapi perubahan dari
  user lain baru terlihat setelah halaman di-refresh. Browser akan terus
  mencoba konek ke `/socket.io` (error di console, tidak merusak aplikasi).
- **Body request maks 4,5 MB** (batas Vercel). Lampiran Sanksi yang total
  lebih besar dari itu akan gagal diunggah.
- **Pembatas percobaan per IP** (rate limit) disimpan di memori tiap instance,
  jadi lebih longgar. Kunci akun 5x salah password / kode 2FA tetap berlaku
  penuh (disimpan di database).

## 1. Supabase

1. Buat project. Catat password database.
2. **Matikan akses REST publik ke tabel** - Supabase otomatis membuka schema
   `public` lewat Data API dengan anon key. Tabel buatan Prisma tidak punya
   RLS, jadi tanpa langkah ini siapa pun yang tahu anon key bisa membaca tabel
   `User` (termasuk hash password). Lakukan **keduanya**:
   - Project Settings -> Data API -> matikan Data API, atau hapus `public` dari
     *Exposed schemas*.
   - SQL Editor, jalankan:
     ```sql
     revoke all on all tables    in schema public from anon, authenticated;
     revoke all on all sequences in schema public from anon, authenticated;
     revoke all on all functions in schema public from anon, authenticated;
     alter default privileges in schema public revoke all on tables    from anon, authenticated;
     alter default privileges in schema public revoke all on sequences from anon, authenticated;
     alter default privileges in schema public revoke all on functions from anon, authenticated;
     ```
3. Ambil connection string (tombol **Connect**):
   - **Transaction pooler** (port 6543) -> `DATABASE_URL`, tambahkan
     `?pgbouncer=true&connection_limit=1` di belakang.
   - **Session pooler / Direct** (port 5432) -> `DIRECT_URL` (dipakai migrasi).
4. Buat tabel (dari laptop, **backup dulu kalau sudah ada data**). Isi
   `DATABASE_URL` & `DIRECT_URL` Supabase di terminal itu saja (jangan di
   `.env` laptop), lalu:
   ```
   npx prisma migrate deploy
   ```
5. Buat akun Super Admin pertama: `npm run create-admin` dengan env yang sama.

Disarankan: buat role terbatas `mopfd_app` (lihat `db/setup-production-roles.sql`
dan `docs/DATABASE.md`) lalu pakai user itu di `DATABASE_URL` Vercel, bukan
`postgres`. Di pooler Supabase formatnya `mopfd_app.<project-ref>`.

## 2. Vercel

1. Import repo dari GitHub. Framework Preset: **Other** (sudah diatur
   `vercel.json`, Build/Output command biarkan default).
2. Settings -> Environment Variables (Production):

   | Nama | Isi |
   |---|---|
   | `DATABASE_URL` | transaction pooler Supabase + `?pgbouncer=true&connection_limit=1` |
   | `DIRECT_URL` | session pooler / direct Supabase |
   | `JWT_SECRET` | string acak >= 32 karakter |
   | `TOTP_ENC_KEY` | string acak >= 32 karakter, **beda** dari JWT_SECRET, **jangan pernah diganti** |
   | `COOKIE_SECURE` | `true` |
   | `TRUST_PROXY` | `1` |
   | `APP_URL` | `https://<nama-project>.vercel.app` (atau domain sendiri) |
   | `SMTP_*` | kalau pakai email verifikasi / lupa password |

   Membuat string acak:
   `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`
3. Deploy. Cek `https://<domain>/api/health` -> harus `{"status":"ok"}`.

## Kalau masih error

| Gejala | Penyebab |
|---|---|
| Semua halaman 404 | Framework Preset bukan "Other", atau Output Directory diisi manual - kosongkan. |
| `/api/...` 500, log: `KONFIGURASI SALAH` | env var kurang/salah - baca daftar di log function. |
| `/api/...` 500, log: `Can't reach database` | `DATABASE_URL` salah / belum pakai pooler. |
| Login sukses tapi langsung keluar | `COOKIE_SECURE` belum `true`. |
| Semua orang kena "terlalu banyak percobaan" | `TRUST_PROXY` belum `1`. |
