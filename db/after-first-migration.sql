-- ============================================================================
-- Jalankan SETELAH `npm run db:migrate:deploy` yang pertama (dan aman diulang
-- kapan saja), sebagai superuser postgres:
--
--   psql -U postgres -h localhost -d mopfd_dashboard -f db/after-first-migration.sql
--
-- Isinya:
-- 1. Tabel riwayat migrasi Prisma (_prisma_migrations) hanya boleh diubah
--    migrator - aplikasi cukup tidak menyentuhnya sama sekali.
-- 2. Kalau database dipulihkan dari backup lama yang tabelnya dimiliki
--    postgres, kepemilikan dipindah ke mopfd_migrator & hak aplikasi
--    dipasang ulang.
-- ============================================================================

\set ON_ERROR_STOP on

-- Pindahkan kepemilikan tabel/sequence yang BUKAN milik mopfd_migrator
-- (mis. hasil pg_restore dengan akun postgres).
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.relname, c.relkind
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm', 'S')
      AND pg_get_userbyid(c.relowner) <> 'mopfd_migrator'
      AND NOT (c.relkind = 'S' AND EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.deptype IN ('a', 'i')))
  LOOP
    IF r.relkind = 'S' THEN
      EXECUTE format('ALTER SEQUENCE public.%I OWNER TO mopfd_migrator', r.relname);
    ELSE
      EXECUTE format('ALTER TABLE public.%I OWNER TO mopfd_migrator', r.relname);
    END IF;
  END LOOP;
END $$;

-- Hak aplikasi untuk semua tabel/sequence yang ada sekarang.
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO mopfd_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO mopfd_app;

-- Riwayat migrasi: aplikasi tidak perlu dan tidak boleh mengubahnya.
DO $$
BEGIN
  IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
    REVOKE ALL ON public._prisma_migrations FROM mopfd_app;
  END IF;
END $$;

\echo 'Selesai: kepemilikan & hak akses tabel sudah dirapikan.'
