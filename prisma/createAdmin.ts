import "dotenv/config";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma";

// ============================================================================
// Script sekali jalan buat bikin (atau reset) akun Super Admin.
//
// Password TIDAK lagi ditulis di file ini (dulu "admin123" - ikut ke GitHub,
// jadi siapa pun yang lihat repo bisa login jadi Super Admin).
//
// Cara pakai (dari folder proyek):
//   npx tsx prisma/createAdmin.ts EMAIL [PASSWORD]
//
//   - PASSWORD dikosongkan  -> dibuatkan password acak yang kuat, ditampilkan
//                              SEKALI di layar. Catat, lalu ganti setelah login.
//   - PASSWORD diisi        -> minimal 12 karakter.
//
// Contoh:
//   npx tsx prisma/createAdmin.ts admin@ikagi.co.id
// ============================================================================

const NAME = "Hendra";
const EMPLOYEE_ID = "EMP-00001";
const ROLE = "Super Admin";
const MIN_PASSWORD = 12;

async function main() {
  const [emailArg, passwordArg] = process.argv.slice(2);
  const email = (emailArg || process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  if (!email || !email.includes("@")) {
    console.error("Pakai: npx tsx prisma/createAdmin.ts EMAIL [PASSWORD]");
    process.exit(1);
  }

  let password = passwordArg || process.env.ADMIN_PASSWORD || "";
  const generated = !password;
  console.log("  2FA         : direset - pasang ulang Google Authenticator saat login berikutnya");
  if (generated) {
    // 18 byte acak -> 24 karakter base64url, susah ditebak.
    password = crypto.randomBytes(18).toString("base64url");
  } else if (password.length < MIN_PASSWORD) {
    console.error(`Password minimal ${MIN_PASSWORD} karakter. Atau kosongkan biar dibuatkan password acak.`);
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 12); // cost 12, sama dengan aplikasi
  const user = await prisma.user.upsert({
    where: { email },
    // Akun sudah ada = password direset: buka kunci & cabut semua sesi lama.
    update: {
      passwordHash, role: ROLE, isActive: true, emailVerified: true,
      failedLoginCount: 0, lockedUntil: null, tokenVersion: { increment: 1 },
      refreshTokens: { updateMany: { where: { revokedAt: null }, data: { revokedAt: new Date() } } },
      // Jalur darurat kalau HP authenticator hilang: 2FA direset, wajib
      // dipasang ulang saat login berikutnya.
      totpEnabled: false, totpSecret: null, totpPendingSecret: null, totpLastStep: null,
      recoveryCodes: { deleteMany: {} },
    },
    create: { email, passwordHash, name: NAME, employeeId: EMPLOYEE_ID, role: ROLE, isActive: true, emailVerified: true },
  });

  console.log("Akun Super Admin siap dipakai:");
  console.log("  Email       :", user.email);
  console.log("  ID Karyawan :", user.employeeId ?? "-");
  if (generated) {
    console.log("  Password    :", password);
    console.log("\nPassword di atas cuma ditampilkan SEKALI ini. Catat sekarang,");
    console.log("lalu ganti lewat menu Profil setelah berhasil login.");
  } else {
    console.log("  Password    : (sesuai yang kamu ketik)");
  }
}

main()
  .catch((e) => {
    console.error("Gagal bikin akun admin:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
