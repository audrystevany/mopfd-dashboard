import { prisma } from "../lib/prisma";

// ============================================================================
// Pemindahan nama peran: "C-Level / Direksi" -> "Admin"
//
// Skrip ini AMAN: hanya MEMPERBARUI kolom role pada akun yang memakai nama
// peran lama. Tidak ada penghapusan tabel, penghapusan baris, reset, maupun
// perubahan data lain. Akun, kata sandi, dan seluruh data operasional tetap
// utuh.
//
// Cara jalankan (sekali saja, setelah memasang kode baru):
//   npx tsx prisma/migrasiRole.ts
// ============================================================================

async function main() {
  const lama = "C-Level / Direksi";
  const baru = "Admin";

  const terdampak = await prisma.user.findMany({
    where: { role: lama },
    select: { id: true, email: true, name: true },
  });

  if (terdampak.length === 0) {
    console.log(`Tidak ada akun dengan peran "${lama}". Tidak ada yang perlu diubah.`);
    return;
  }

  console.log(`Ditemukan ${terdampak.length} akun dengan peran "${lama}":`);
  terdampak.forEach((u) => console.log(`  - ${u.name || "(tanpa nama)"} <${u.email}>`));

  const hasil = await prisma.user.updateMany({
    where: { role: lama },
    data: { role: baru },
  });

  console.log(`\nSelesai. ${hasil.count} akun dipindahkan ke peran "${baru}".`);

  // Matriks RBAC juga menyimpan nama peran sebagai kunci
  const rbacLama = await prisma.rbacSetting.findFirst({ where: { role: lama } });
  if (rbacLama) {
    const sudahAda = await prisma.rbacSetting.findFirst({ where: { role: baru } });
    if (sudahAda) {
      // Baris "Admin" sudah ada - baris lama cukup dilepas namanya saja
      console.log(`Matriks RBAC untuk "${baru}" sudah ada, baris lama dibiarkan tidak terpakai.`);
    } else {
      await prisma.rbacSetting.update({ where: { role: lama }, data: { role: baru } });
      console.log(`Matriks RBAC "${lama}" dipindahkan ke "${baru}".`);
    }
  }
}

main()
  .catch((e) => {
    console.error("Gagal memindahkan peran:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
