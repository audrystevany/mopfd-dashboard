-- ============================================================================
-- Setup akun & database PRODUCTION dengan hak minimal - PostgreSQL 14+ (dibuat
-- untuk PostgreSQL 18). Dijalankan SEKALI di server baru, oleh admin database,
-- sebagai superuser postgres:
--
--   psql -U postgres -h localhost -f db/setup-production-roles.sql
--
-- Sebelum menjalankan: ganti ketiga password placeholder di bawah dengan
-- password acak yang panjang (mis. hasil
--   node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
-- ). Skrip BERHENTI kalau masih ada placeholder "GANTI_".
-- Setelah selesai, HAPUS password dari salinan file ini (jangan disimpan).
--
-- Akun yang dibuat (TIDAK ADA yang superuser):
--   mopfd_migrator : pemilik database & schema public. Dipakai HANYA untuk
--                    `npm run db:migrate:deploy` (prisma migrate deploy).
--   mopfd_app      : dipakai aplikasi. Hanya SELECT/INSERT/UPDATE/DELETE pada
--                    tabel + USAGE/SELECT pada sequence. Tidak bisa membuat,
--                    mengubah, atau menghapus tabel.
--   mopfd_backup   : hanya baca semua data (pg_read_all_data), untuk pg_dump.
-- ============================================================================

\set ON_ERROR_STOP on

-- ---- GANTI NILAI DI BAWAH INI ---------------------------------------------
\set db_name 'mopfd_dashboard'
\set migrator_password 'GANTI_PASSWORD_MIGRATOR'
\set app_password 'GANTI_PASSWORD_APP'
\set backup_password 'GANTI_PASSWORD_BACKUP'
-- ---------------------------------------------------------------------------

-- Pengaman: berhenti kalau password masih placeholder atau terlalu pendek.
SELECT (:'migrator_password' LIKE 'GANTI_%' OR :'app_password' LIKE 'GANTI_%' OR :'backup_password' LIKE 'GANTI_%'
        OR length(:'migrator_password') < 20 OR length(:'app_password') < 20 OR length(:'backup_password') < 20) AS password_belum_siap \gset
\if :password_belum_siap
  \echo 'DIBATALKAN: ganti ketiga password placeholder (minimal 20 karakter acak) sebelum menjalankan skrip ini.'
  \quit
\endif

-- Pastikan password disimpan dengan hash yang kuat.
SET password_encryption = 'scram-sha-256';

-- ---- 1. Akun ----------------------------------------------------------------
CREATE ROLE mopfd_migrator WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS
  CONNECTION LIMIT 5 PASSWORD :'migrator_password';
CREATE ROLE mopfd_app WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS
  CONNECTION LIMIT 50 PASSWORD :'app_password';
CREATE ROLE mopfd_backup WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS
  CONNECTION LIMIT 3 PASSWORD :'backup_password';

-- Backup: boleh membaca semua data, tidak boleh menulis.
GRANT pg_read_all_data TO mopfd_backup;

-- ---- 2. Database (pemiliknya migrator, bukan postgres) ----------------------
CREATE DATABASE :"db_name" OWNER mopfd_migrator ENCODING 'UTF8' TEMPLATE template0;
REVOKE ALL ON DATABASE :"db_name" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"db_name" TO mopfd_app, mopfd_backup;

\connect :"db_name"

-- ---- 3. Schema public --------------------------------------------------------
ALTER SCHEMA public OWNER TO mopfd_migrator;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO mopfd_app, mopfd_backup;

-- Tabel/sequence yang (mungkin) sudah ada.
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO mopfd_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO mopfd_app;

-- Tabel/sequence BARU hasil migrasi (dibuat oleh mopfd_migrator) otomatis bisa
-- diakses aplikasi - tanpa perlu GRANT ulang tiap ada migrasi.
ALTER DEFAULT PRIVILEGES FOR ROLE mopfd_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO mopfd_app;
ALTER DEFAULT PRIVILEGES FOR ROLE mopfd_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO mopfd_app;

-- Jaga-jaga: akun aplikasi & backup tidak boleh membuat objek di schema.
REVOKE CREATE ON SCHEMA public FROM mopfd_app, mopfd_backup;

\echo ''
\echo 'Selesai. Akun mopfd_migrator, mopfd_app, mopfd_backup sudah dibuat.'
\echo 'Langkah berikutnya (lihat docs/DATABASE.md):'
\echo '  1. Isi .env (mopfd_app) dan .env.migrate (mopfd_migrator) di folder aplikasi.'
\echo '  2. npm run db:migrate:deploy'
\echo '  3. Setelah migrasi pertama, jalankan db/after-first-migration.sql (sebagai postgres).'
\echo '  4. Hapus password dari salinan file ini.'
