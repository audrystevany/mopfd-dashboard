# Panduan Menyiapkan Server MOPFD Dashboard dengan Aman

Panduan ini untuk tim IT yang menyiapkan server baru setelah insiden ransomware.
Urutannya penting: **amankan server dulu, baru pasang aplikasi, baru buka ke pengguna.**

Contoh perintah ditulis untuk **Windows** dan **Linux (Ubuntu/Debian)**. Pakai yang sesuai.

---

## 0. Ringkasan: yang wajib terpenuhi

- [ ] Server di-install ulang bersih (bukan dipulihkan dari server lama yang terinfeksi).
- [ ] Database PostgreSQL **tidak bisa diakses dari internet** (port 5432 tertutup).
- [ ] Aplikasi memakai akun database **khusus aplikasi**, bukan superuser `postgres`.
- [ ] Semua password baru, panjang, acak, tidak dipakai di tempat lain.
- [ ] Akses remote (RDP, AnyDesk, TeamViewer, SSH) **tidak terbuka bebas** ke internet.
- [ ] Aplikasi jalan dalam mode production (`npm run build` lalu `npm start`).
- [ ] Ada HTTPS.
- [ ] Ada backup database otomatis, disimpan **di luar server**.

---

## 1. Server & akses remote

1. Install ulang sistem operasi, lalu install semua update keamanan.
2. **Remote Desktop / AnyDesk / TeamViewer / SSH**:
   - Jangan buka langsung ke internet. Akses lewat **VPN kantor**, atau batasi ke IP kantor saja di firewall.
   - Password akun administrator panjang & acak. Matikan akun yang tidak dipakai.
   - Linux (SSH): pakai SSH key, matikan login password (`PasswordAuthentication no`) dan login root (`PermitRootLogin no`) di `/etc/ssh/sshd_config`.
3. Jangan pakai server ini untuk membuka email, browsing, atau menjalankan software bajakan.

---

## 2. PostgreSQL

### 2.1 Hanya terima koneksi dari server itu sendiri

File `postgresql.conf` (Windows: `C:\Program Files\PostgreSQL\<versi>\data\`, Linux: `/etc/postgresql/<versi>/main/`):

```
listen_addresses = 'localhost'
password_encryption = scram-sha-256
```

File `pg_hba.conf` di folder yang sama. Hapus/komentari semua baris lain, sisakan:

```
local   all   all                    scram-sha-256
host    all   all   127.0.0.1/32     scram-sha-256
host    all   all   ::1/128          scram-sha-256
```

**Jangan pernah** ada baris dengan `0.0.0.0/0` atau metode `trust`.

Restart PostgreSQL setelah mengubah kedua file:
- Windows (PowerShell Admin): `Restart-Service postgresql-x64-<versi>`
- Linux: `sudo systemctl restart postgresql`

### 2.2 Akun database & migrasi

Ikuti **`docs/DATABASE.md` bagian 2.1**: password `postgres` yang kuat, lalu `db/setup-production-roles.sql`
untuk membuat database dan tiga akun tanpa superuser (`mopfd_migrator`, `mopfd_app`, `mopfd_backup`).
Akun `postgres` **hanya** untuk admin database, **tidak** dipakai aplikasi, migrasi, maupun backup.

> **Sebelum memulihkan backup dari server lama:** periksa dulu isinya. Penyerang bisa
> menyisipkan akun admin palsu (tabel `User`), fungsi aneh (`CREATE FUNCTION`), atau
> perintah `COPY ... TO PROGRAM`. Setelah dipulihkan, **reset password semua akun** di
> tabel `User` dan hapus akun yang tidak dikenal. Langkahnya di `docs/DATABASE.md` bagian 2.4.

---

## 3. Firewall

Yang boleh terbuka ke luar **hanya** port aplikasi (443 untuk HTTPS). Kalau memakai
Cloudflare Tunnel (bagian 5), **tidak perlu membuka port apa pun**.

- **Port 5432 (PostgreSQL): tutup** di firewall server **dan** di router kantor.
- Windows (PowerShell Admin), blokir 5432 dari luar:
  ```powershell
  New-NetFirewallRule -DisplayName "Blokir PostgreSQL dari luar" -Direction Inbound -Protocol TCP -LocalPort 5432 -RemoteAddress Internet -Action Block
  ```
- Linux (ufw):
  ```bash
  sudo ufw default deny incoming
  sudo ufw allow from <IP-VPN-KANTOR> to any port 22   # SSH hanya dari VPN/kantor
  sudo ufw allow 443                                   # kalau tidak pakai tunnel
  sudo ufw enable
  ```
- Cek dari **luar jaringan kantor** (mis. dari HP pakai data seluler) bahwa port 5432
  **tidak** bisa diakses.

---

## 4. Aplikasi

Ikuti **`docs/DATABASE.md` bagian 2.2**. Intinya:

- `.env` memakai akun **`mopfd_app`** dan `NODE_ENV="production"`; password migrator ada di file terpisah `.env.migrate`.
- Migrasi **hanya** dengan `npm run db:migrate:deploy`.
- Jalankan hasil build dengan PM2: `pm2 start ecosystem.config.cjs` (**jangan** `npm run dev`).
- Akun Super Admin: `npx tsx prisma/createAdmin.ts email-admin@kantor.co.id` (password acak, ganti setelah login).
- PM2 dijalankan dengan **akun sistem biasa**, bukan Administrator.

---

## 5. HTTPS

Pilihan yang disarankan: **Cloudflare Tunnel** (gratis, butuh domain di Cloudflare).
- Install `cloudflared`, buat tunnel yang mengarah ke `http://localhost:80` (atau port di `.env`).
- Tidak perlu membuka port apa pun di router/firewall.
- Set `TRUST_PROXY=1` di `.env`.

Alternatif: Nginx/Caddy sebagai reverse proxy dengan sertifikat Let's Encrypt.

---

## 6. Backup otomatis

Ikuti **`docs/DATABASE.md` bagian 4**: `scripts/backup-db.ps1` dijalankan Task Scheduler tiap malam dengan
akun `mopfd_backup` (hanya baca), menyimpan 7 backup harian + 4 mingguan **di luar server** (NAS/cloud
dengan snapshot atau riwayat versi), dan dites pemulihannya sebulan sekali dengan `scripts/restore-test.ps1`.
Backup yang hanya ada di server itu sendiri akan ikut terenkripsi kalau server kena ransomware lagi.

---

## 7. Pemeliharaan rutin

- Update sistem operasi, PostgreSQL, dan Node.js secara berkala.
- Simpan dan pantau log: login Windows (Event Viewer → Security, ID 4624/4625), log PostgreSQL, log aplikasi.
- Tinjau akun pengguna aplikasi (menu Manajemen Pengguna) sebulan sekali; nonaktifkan yang sudah tidak bekerja.
- Ganti `JWT_SECRET` kalau ada dugaan kebocoran (semua pengguna otomatis harus login ulang).
