# Database MOPFD Dashboard

Panduan database untuk development (laptop) dan production (server Windows kantor,
PM2). Ditulis setelah insiden ransomware: database dan backup lama hilang karena
backup disimpan di server yang sama.

**Prinsip:**
- Development dan production **terpisah total**. Development memakai data **dummy** (`npm run db:seed`), bukan data karyawan asli.
- Di production **tidak ada yang memakai superuser `postgres`**. Aplikasi memakai `mopfd_app` (baca/tulis data saja), migrasi memakai `mopfd_migrator`, backup memakai `mopfd_backup` (hanya baca).
- Database **tidak bisa diakses dari luar server** (`listen_addresses = 'localhost'`, `pg_hba.conf` hanya `127.0.0.1`).
- Backup otomatis tiap malam, **disalin ke luar server**, dan **dites pemulihannya** secara rutin.

## Peta file

| File | Fungsi |
|---|---|
| `.env.example` | Contoh semua variabel lingkungan (nilai placeholder). |
| `.env.migrate.example` | Contoh kredensial migrasi production (`mopfd_migrator`). |
| `prisma/schema.prisma`, `prisma/migrations/` | Struktur database & riwayat migrasi. |
| `prisma/seed.ts` | Data dummy development. Ditolak di production / database berisi. |
| `prisma/createAdmin.ts` | Membuat/reset akun Super Admin (password acak). |
| `db/setup-production-roles.sql` | Membuat database & 3 akun production dengan hak minimal. |
| `db/after-first-migration.sql` | Merapikan kepemilikan & hak tabel setelah migrasi pertama / restore. |
| `db/pg_hba.conf.example` | Contoh `pg_hba.conf` production (hanya `127.0.0.1`). |
| `scripts/guard-not-production.cjs` | Pengaman script npm development. |
| `scripts/migrate-deploy.cjs` | Menjalankan `prisma migrate deploy` dengan kredensial dari `.env.migrate`. |
| `scripts/backup-db.ps1` | Backup harian + mingguan ke luar server. |
| `scripts/restore-test.ps1` | Tes pemulihan backup ke database percobaan. |
| `ecosystem.config.cjs` | Konfigurasi PM2 (hasil build, `NODE_ENV=production`). |
| `docker-compose.yml` | Opsional: PostgreSQL 18 development lewat Docker (`127.0.0.1:5433`). |

## Script npm

| Script | Untuk | Isi |
|---|---|---|
| `npm run db:migrate:dev` | Development | `prisma migrate dev` (buat & terapkan migrasi baru). |
| `npm run db:reset:dev` | Development | `prisma migrate reset` (kosongkan DB dev, terapkan ulang migrasi, jalankan seed). |
| `npm run db:seed` | Development | Isi data dummy (hanya ke database kosong). |
| `npm run db:migrate:deploy` | **Production** | `prisma migrate deploy` saja, pakai `.env.migrate`. |
| `npm run db:status` | Keduanya | Cek migrasi mana yang belum diterapkan. |
| `npm run db:generate` | Keduanya | `prisma generate`. |

Tiga script development ditolak kalau `NODE_ENV=production` atau nama database tidak
mengandung `dev`/`test`/`local`.

---

## 1. Setup development (laptop, PostgreSQL 18 native)

1. **PostgreSQL hanya untuk laptop sendiri.** Di `C:\Program Files\PostgreSQL\18\data\postgresql.conf`:
   ```
   listen_addresses = 'localhost'
   ```
   dan `pg_hba.conf` hanya berisi baris `127.0.0.1/32` / `::1/128` dengan `scram-sha-256`
   (bentuknya seperti `db/pg_hba.conf.example`). Restart: `Restart-Service postgresql-x64-18` (PowerShell Admin).

2. **Buat akun & database development** (sekali saja). Buka psql sebagai `postgres`:
   ```
   & "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -h localhost
   ```
   ```sql
   CREATE ROLE mopfd_dev WITH LOGIN NOSUPERUSER CREATEDB PASSWORD 'password-dev-acak';
   CREATE DATABASE mopfd_dashboard_development OWNER mopfd_dev;
   ```
   `CREATEDB` dibutuhkan `prisma migrate dev` untuk membuat database sementara (shadow database).
   Nama database **harus** mengandung `dev`/`test`/`local`.

   > Kalau database development lama (milik `postgres`) mau tetap dipakai, pindahkan
   > kepemilikannya: `ALTER DATABASE mopfd_dashboard_development OWNER TO mopfd_dev;` lalu
   > jalankan isi `db/after-first-migration.sql` dengan mengganti `mopfd_migrator` jadi `mopfd_dev`.

3. **Isi `.env`** (salin dari `.env.example`):
   ```
   NODE_ENV="development"
   DATABASE_URL="postgresql://mopfd_dev:password-dev-acak@localhost:5432/mopfd_dashboard_development"
   DIRECT_URL="postgresql://mopfd_dev:password-dev-acak@localhost:5432/mopfd_dashboard_development"
   JWT_SECRET="<hasil node -e ...randomBytes(48)...>"
   ```

4. **Buat tabel, isi data dummy, buat admin, jalankan:**
   ```
   npm run db:migrate:dev
   npm run db:seed
   npx tsx prisma/createAdmin.ts admin@contoh.test
   npm run dev
   ```

5. **Mengosongkan & mengisi ulang** database development:
   ```
   npm run db:reset:dev
   ```
   Prisma akan minta konfirmasi, lalu menghapus **semua** data di database development,
   menerapkan ulang migrasi, dan menjalankan seed otomatis.

**Opsional - Docker:** isi `DEV_DB_PASSWORD` di `.env`, jalankan `docker compose up -d`, lalu
arahkan `DATABASE_URL`/`DIRECT_URL` ke `postgresql://mopfd_dev:<DEV_DB_PASSWORD>@localhost:5433/mopfd_dashboard_development`.

---

## 2. Setup production pertama kali (server Windows baru)

Server harus **bersih** (install ulang), sudah di-update, dan akses remote-nya tidak terbuka
bebas ke internet (lihat `docs/PANDUAN-SERVER-AMAN.md`).

### 2.1 PostgreSQL

1. Install PostgreSQL 18. Pilih password `postgres` yang panjang & acak (simpan di password manager admin).
2. Ganti `pg_hba.conf` dengan isi `db/pg_hba.conf.example`, dan di `postgresql.conf`:
   ```
   listen_addresses = 'localhost'
   password_encryption = scram-sha-256
   ```
   Restart: `Restart-Service postgresql-x64-18`.
3. Blokir port 5432 dari luar (PowerShell Admin), dan pastikan router kantor **tidak** meneruskan port 5432:
   ```powershell
   New-NetFirewallRule -DisplayName "Blokir PostgreSQL dari luar" -Direction Inbound -Protocol TCP -LocalPort 5432 -RemoteAddress Internet -Action Block
   ```
4. Buat database & akun: salin `db/setup-production-roles.sql` ke tempat sementara, isi **3 password acak**
   (`node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"`), lalu:
   ```
   & "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -h localhost -f C:\temp\setup-production-roles.sql
   ```
   **Hapus salinan file berisi password itu** setelah selesai. Simpan ketiga password di password manager.

### 2.2 Aplikasi

1. Clone repo ke mis. `D:\apps\mopfd-dashboard`, lalu `npm ci`.
2. **`.env`** (dari `.env.example`) - pakai akun **`mopfd_app`**:
   ```
   NODE_ENV="production"
   DATABASE_URL="postgresql://mopfd_app:<password-app>@localhost:5432/mopfd_dashboard"
   DIRECT_URL="postgresql://mopfd_app:<password-app>@localhost:5432/mopfd_dashboard"
   JWT_SECRET="<acak, minimal 32 karakter>"
   ```
   plus SMTP (password **baru**), `APP_URL`, dan `TRUST_PROXY=1` kalau lewat Cloudflare Tunnel/Nginx.
3. **`.env.migrate`** (dari `.env.migrate.example`) - akun **`mopfd_migrator`**. Batasi aksesnya
   supaya hanya Administrators yang bisa membaca (PowerShell Admin):
   ```powershell
   icacls D:\apps\mopfd-dashboard\.env.migrate /inheritance:r /grant:r "Administrators:F"
   ```
   Lakukan hal serupa untuk `.env` (Administrators + akun yang menjalankan PM2).
4. Migrasi, rapikan hak tabel, build:
   ```
   npm run db:migrate:deploy
   & "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -h localhost -d mopfd_dashboard -f db\after-first-migration.sql
   npm run db:generate
   npm run build
   ```
5. Akun Super Admin (password acak tampil sekali - catat, lalu ganti setelah login):
   ```
   npx tsx prisma/createAdmin.ts email-admin@kantor.co.id
   ```
6. Jalankan dengan PM2:
   ```
   npm install -g pm2
   pm2 start ecosystem.config.cjs
   pm2 save
   ```
   Supaya PM2 otomatis jalan saat Windows restart, pasang sebagai service (mis. paket `pm2-installer`
   atau `pm2-windows-startup`), dijalankan dengan akun Windows biasa (bukan Administrator).
   Cek: `pm2 status`, `pm2 logs mopfd`. Log tersimpan di folder `logs/`.

### 2.3 Backup (wajib sebelum aplikasi dipakai)

Lihat [bagian 4](#4-backup--restore).

### 2.4 Kalau ada backup lama yang mau dipulihkan

1. **Periksa dulu** isinya di komputer lain (`scripts/restore-test.ps1`), termasuk tabel `User`:
   penyerang bisa menyisipkan akun admin palsu.
2. Pulihkan sebagai `mopfd_migrator` ke database yang sudah dibuat skrip roles (sebelum `db:migrate:deploy`):
   ```
   & "C:\Program Files\PostgreSQL\18\bin\pg_restore.exe" -U mopfd_migrator -h localhost -d mopfd_dashboard --no-owner --no-privileges D:\backup-lama.dump
   ```
3. Jalankan `db/after-first-migration.sql`, lalu `npm run db:migrate:deploy` (menambah migrasi yang belum ada).
4. **Reset password semua akun** di aplikasi dan hapus akun yang tidak dikenal.

---

## 3. Alur perubahan schema: laptop -> production

1. **Laptop:** ubah `prisma/schema.prisma`, lalu buat migrasi:
   ```
   npm run db:migrate:dev -- --name deskripsi_singkat
   ```
2. **Periksa SQL migrasinya** di `prisma/migrations/<tanggal>_deskripsi_singkat/migration.sql`.
   Waspadai `DROP TABLE`, `DROP COLUMN`, `ALTER COLUMN ... TYPE`, atau peringatan "data loss" dari Prisma.
   Perubahan yang menghapus data sebaiknya dipecah: tambah kolom baru -> pindahkan data -> hapus kolom lama
   di rilis berikutnya.
3. Tes aplikasi di laptop (`npm run dev`), lalu commit **`schema.prisma` dan folder migrasi baru** bersama
   kode yang memakainya, dan push.
4. **Server production** (urutan ini penting):
   ```
   git pull
   npm ci
   powershell -ExecutionPolicy Bypass -File scripts\backup-db.ps1 -Destination "\\NAS-KANTOR\backup\mopfd"
   npm run db:migrate:deploy
   npm run db:generate
   npm run build
   pm2 restart mopfd
   ```
   **Backup dulu sebelum migrasi.** Kalau migrasi gagal, aplikasi lama masih jalan; laporkan errornya,
   jangan "dipaksa".
5. **Jangan pernah mengedit atau menghapus file migrasi yang sudah diterapkan di production.**
   Untuk memperbaiki, buat migrasi baru.

---

## 4. Backup & restore

### 4.1 Persiapan (sekali)

1. **Tujuan backup di luar server**: share NAS, folder yang disinkron ke cloud (Google Drive/OneDrive),
   atau disk eksternal. Sebaiknya yang punya **snapshot / riwayat versi**, karena tujuan yang selalu bisa
   ditulis oleh server juga bisa ikut terenkripsi ransomware.
2. **Akun Windows khusus backup** (mis. `svc-backup`, bukan Administrator) yang punya akses tulis ke tujuan.
3. **Password `mopfd_backup` di pgpass** milik akun itu - masuk sebagai `svc-backup`, buat file
   `%APPDATA%\postgresql\pgpass.conf` berisi:
   ```
   localhost:5432:mopfd_dashboard:mopfd_backup:<password-backup>
   ```
   lalu batasi aksesnya:
   ```powershell
   icacls "$env:APPDATA\postgresql\pgpass.conf" /inheritance:r /grant:r "$($env:USERNAME):R"
   ```
4. **Tes manual sekali** (sebagai `svc-backup`):
   ```
   powershell -ExecutionPolicy Bypass -File D:\apps\mopfd-dashboard\scripts\backup-db.ps1 -Destination "\\NAS-KANTOR\backup\mopfd"
   ```
   Log di `C:\mopfd-backup\backup.log`.

### 4.2 Jadwal otomatis (Task Scheduler, tiap malam 01.00)

PowerShell Admin:
```powershell
$cred = Get-Credential -Message "Akun Windows yang menjalankan backup (mis. SERVER\svc-backup)"
$action = New-ScheduledTaskAction -Execute "powershell.exe" `
  -Argument '-NoProfile -ExecutionPolicy Bypass -File "D:\apps\mopfd-dashboard\scripts\backup-db.ps1" -Destination "\\NAS-KANTOR\backup\mopfd"'
$trigger = New-ScheduledTaskTrigger -Daily -At 1:00am
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 2)
Register-ScheduledTask -TaskName "MOPFD Backup Database" -Action $action -Trigger $trigger -Settings $settings `
  -User $cred.UserName -Password $cred.GetNetworkCredential().Password -RunLevel Limited
```
Yang disimpan: **7 backup harian** (`<tujuan>\daily`) dan **4 backup mingguan** (`<tujuan>\weekly`, tiap Minggu).
Backup lama hanya dihapus kalau backup baru berhasil. Cek log & isi folder tujuan **tiap minggu**.

### 4.3 Tes pemulihan (sebulan sekali, sebaiknya di komputer lain)

```
.\scripts\restore-test.ps1 -BackupFile "\\NAS-KANTOR\backup\mopfd\daily\mopfd_2026-12-18_0100.dump"
```
Script membuat database `mopfd_restore_test`, me-restore backup, dan menampilkan jumlah baris tabel utama.
Bandingkan dengan data di aplikasi. Hapus database percobaan setelah selesai.

### 4.4 Pemulihan darurat di production

Jangan menimpa database yang sedang dipakai. Pulihkan ke database **baru**, cek, baru pindahkan aplikasi:
1. `pm2 stop mopfd`
2. Sebagai `postgres`: `CREATE DATABASE mopfd_dashboard_pulih OWNER mopfd_migrator;` dan berikan
   `GRANT CONNECT ON DATABASE mopfd_dashboard_pulih TO mopfd_app, mopfd_backup;`
3. `pg_restore -U mopfd_migrator -h localhost -d mopfd_dashboard_pulih --no-owner --no-privileges <file.dump>`
4. Jalankan `db/after-first-migration.sql` ke `mopfd_dashboard_pulih`.
5. Ubah nama database di `DATABASE_URL`/`DIRECT_URL` (`.env`) dan `.env.migrate`, juga baris `pg_hba.conf`
   dan argumen `-Database` jadwal backup, lalu `npm run db:migrate:deploy` dan `pm2 restart mopfd`.

---

## 5. Perintah yang DILARANG di production

| Perintah | Kenapa |
|---|---|
| `npx prisma migrate dev` / `npm run db:migrate:dev` | Bisa membuat migrasi baru dan **mereset database** kalau ada selisih schema. |
| `npx prisma migrate reset` / `npm run db:reset:dev` | **Menghapus seluruh data.** |
| `npx prisma db push` (apalagi `--accept-data-loss` / `--force-reset`) | Mengubah struktur tanpa riwayat migrasi; bisa **menghapus kolom & data**. |
| `npx prisma db seed` / `npm run db:seed` | Mengisi data dummy ke database asli. |
| `npx prisma migrate resolve` | Mengubah catatan riwayat migrasi; hanya dengan pemahaman penuh & backup. |
| `npx prisma studio` | Membuka editor data di browser; risiko salah ubah/hapus data. |
| `npm run dev` di server | Menjalankan Vite dev server (mode development). Pakai PM2 + hasil build. |
| `DROP DATABASE`, `DROP TABLE`, `TRUNCATE`, `DELETE` tanpa `WHERE` (manual di psql) | Menghapus data. |
| Memakai akun `postgres` di `.env` aplikasi | Superuser bisa menjalankan perintah di sistem operasi (jalan masuk ransomware). |
| `pg_hba.conf` dengan `0.0.0.0/0` atau `trust`, `listen_addresses = '*'`, membuka port 5432 di router | Database bisa diserang dari internet. |
| Menyimpan backup **hanya** di disk server | Ikut terenkripsi kalau server kena ransomware lagi. |

**Lapisan pengaman yang ada:**
1. Script npm development menolak jalan kalau `NODE_ENV=production` atau nama database bukan development.
2. Seed menolak production, database non-development, dan database yang sudah berisi.
3. **Yang paling kuat:** di production, `.env` aplikasi memakai `mopfd_app` yang **tidak punya hak**
   membuat/mengubah/menghapus tabel. Jadi `npx prisma migrate reset` atau `npx prisma db push` yang
   dijalankan dengan `.env` aplikasi akan **gagal** walaupun lolos dari script npm.
   Password `mopfd_migrator` hanya ada di `.env.migrate` dan hanya dipakai `npm run db:migrate:deploy`.
