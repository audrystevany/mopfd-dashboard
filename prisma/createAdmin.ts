import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma";

// ============================================================================
// Script sekali jalan buat bikin akun admin PERTAMA, karena tanpa ini nggak
// ada akun sama sekali di database dan kamu nggak bisa login.
//
// Cara pakai (dari folder proyek):
//   npx tsx prisma/createAdmin.ts
//
// Ganti nilai di bawah ini dulu sesuai kebutuhan, terutama PASSWORD-nya.
// ============================================================================

const EMAIL = "admin@ikagi.co.id";
const PASSWORD = "admin123";          // <-- GANTI setelah berhasil login pertama kali
const NAME = "Hendra";
const EMPLOYEE_ID = "EMP-00001";
const ROLE = "Super Admin";

async function main() {
  const passwordHash = await bcrypt.hash(PASSWORD, 10);

  const user = await prisma.user.upsert({
    where: { email: EMAIL },
    update: { passwordHash, name: NAME, employeeId: EMPLOYEE_ID, role: ROLE, isActive: true },
    create: { email: EMAIL, passwordHash, name: NAME, employeeId: EMPLOYEE_ID, role: ROLE },
  });

  console.log("Akun admin siap dipakai:");
  console.log("  Email       :", user.email);
  console.log("  ID Karyawan :", user.employeeId);
  console.log("  Password    :", PASSWORD);
  console.log("  Role        :", user.role);
  console.log("\nLogin bisa pakai email ATAU ID Karyawan di atas.");
  console.log("JANGAN LUPA ganti password ini setelah berhasil masuk.");
}

main()
  .catch((e) => {
    console.error("Gagal bikin akun admin:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());