// ============================================================================
// Pengaman: hentikan perintah KHUSUS DEVELOPMENT (migrate dev, migrate reset,
// db push, seed) kalau dijalankan di production.
//
// Dipanggil dari script npm sebelum perintah Prisma, mis.:
//   "db:reset:dev": "node scripts/guard-not-production.cjs && prisma migrate reset"
//
// Ditolak kalau NODE_ENV=production (dari environment ATAU dari file .env),
// atau kalau nama database di DATABASE_URL tidak mengandung dev/test/local.
//
// Catatan: pengaman ini cuma berlaku lewat `npm run ...`. Pengaman utama di
// production adalah akun database: aplikasi memakai mopfd_app yang TIDAK
// punya hak mengubah/menghapus struktur tabel, jadi `npx prisma migrate reset`
// atau `npx prisma db push` dengan .env aplikasi akan gagal di server.
// ============================================================================
require("dotenv").config({ quiet: true });

const command = process.argv.slice(2).join(" ") || "perintah development";

if (process.env.NODE_ENV === "production") {
  console.error(`\n[DITOLAK] ${command} tidak boleh dijalankan saat NODE_ENV=production.`);
  console.error("          Di production hanya boleh: npm run db:migrate:deploy\n");
  process.exit(1);
}

const url = (process.env.DATABASE_URL || "").replace(/^"|"$/g, "");
let dbName = "";
try {
  dbName = decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
} catch {
  console.error("\n[DITOLAK] DATABASE_URL di .env kosong atau formatnya tidak valid.\n");
  process.exit(1);
}

if (!/dev|test|local/i.test(dbName)) {
  console.error(`\n[DITOLAK] ${command}: database "${dbName}" bukan database development.`);
  console.error("          Nama database development harus mengandung dev/test/local (mis. mopfd_dashboard_development).\n");
  process.exit(1);
}
