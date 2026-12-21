// ============================================================================
// Jalankan migrasi PRODUCTION: `prisma migrate deploy` SAJA.
//
// Kredensial migrasi dibaca dari file .env.migrate (akun mopfd_migrator,
// pemilik schema) - BUKAN dari .env aplikasi. Jadi proses aplikasi yang
// berjalan sehari-hari tidak pernah memegang password migrator; kalau
// aplikasi dibobol, struktur database tetap tidak bisa diubah/dihapus.
//
// Pakai: npm run db:migrate:deploy
// Contoh isi .env.migrate ada di .env.migrate.example.
// ============================================================================
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const dotenv = require("dotenv");

const file = path.join(__dirname, "..", ".env.migrate");
if (!fs.existsSync(file)) {
  console.error("\n[GAGAL] File .env.migrate tidak ditemukan. Salin dari .env.migrate.example lalu isi kredensial mopfd_migrator.\n");
  process.exit(1);
}

const migrateEnv = dotenv.parse(fs.readFileSync(file));
const url = migrateEnv.MIGRATE_DATABASE_URL;
if (!url) {
  console.error("\n[GAGAL] MIGRATE_DATABASE_URL belum diisi di .env.migrate.\n");
  process.exit(1);
}

let user = "";
try {
  user = decodeURIComponent(new URL(url).username);
} catch {
  console.error("\n[GAGAL] MIGRATE_DATABASE_URL di .env.migrate formatnya tidak valid.\n");
  process.exit(1);
}
if (user === "postgres") {
  console.error("\n[DITOLAK] Jangan migrasi pakai superuser postgres. Pakai akun mopfd_migrator (lihat db/setup-production-roles.sql).\n");
  process.exit(1);
}

console.log(`Menjalankan prisma migrate deploy sebagai "${user}"...`);
// Prisma memakai DIRECT_URL untuk migrasi. Variabel yang di-set di sini
// menang atas isi .env (Prisma tidak menimpa variabel yang sudah ada).
const result = spawnSync("npx", ["prisma", "migrate", "deploy"], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
});
process.exit(result.status ?? 1);
