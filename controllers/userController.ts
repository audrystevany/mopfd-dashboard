import { Request, Response } from "express";
import { AuthenticatedRequest } from "../middleware/authMiddleware";
import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma";

// ============================================================================
// Manajemen Pengguna - dipakai admin buat menyetujui akun hasil pendaftaran
// mandiri, mengatur role, menonaktifkan, atau menghapus akun.
//
// passwordHash SENGAJA tidak pernah ikut dikirim ke frontend.
// ============================================================================

const bentukAman = (u: any) => ({
  id: u.id,
  email: u.email,
  name: u.name,
  employeeId: u.employeeId,
  role: u.role,
  isActive: u.isActive,
  emailVerified: u.emailVerified,
  lastLoginAt: u.lastLoginAt,
  createdAt: u.createdAt,
});

export async function getUsers(req: Request, res: Response) {
  try {
    const data = await prisma.user.findMany({ orderBy: { createdAt: 'desc' } });
    res.json(data.map(bentukAman));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

// Update role dan/atau status aktif. Dipakai buat "Setujui" (isActive:true)
// sekaligus nentuin role-nya.
const ROLE_SAH = [
  "Super Admin",
  "Admin",
  "HR & Payroll Mgr",
  "Project Manager",
  "Manpower / Staff",
];

export async function updateUser(req: AuthenticatedRequest, res: Response) {
  try {
    // Field diambil SATU PER SATU dari body - bukan disebar mentah ke Prisma.
    // Ini mencegah mass assignment: penyerang tidak bisa menyelipkan field lain
    // (mis. passwordHash, id, createdAt) lewat body request.
    const { role, isActive, name, employeeId, emailVerified } = req.body as {
      role?: string; isActive?: boolean; name?: string; employeeId?: string; emailVerified?: boolean;
    };

    const data: any = {};

    if (role !== undefined) {
      // Tolak role di luar daftar resmi
      if (!ROLE_SAH.includes(role)) {
        res.status(400).json({ error: "Role tidak dikenal." });
        return;
      }
      // Tidak boleh mengubah role DIRI SENDIRI - mencegah orang menaikkan
      // dirinya sendiri, sekaligus mencegah Super Admin terakhir tak sengaja
      // menurunkan dirinya dan mengunci semua orang dari pengaturan RBAC.
      if (req.user?.id === req.params.id) {
        res.status(403).json({ error: "Tidak dapat mengubah role akun Anda sendiri." });
        return;
      }
      data.role = role;
    }

    // Akun sendiri juga tidak boleh dinonaktifkan sendiri
    if (isActive === false && req.user?.id === req.params.id) {
      res.status(403).json({ error: "Tidak dapat menonaktifkan akun Anda sendiri." });
      return;
    }

    if (isActive !== undefined) data.isActive = isActive;
    // Verifikasi manual oleh admin - buat kasus email pendaftar nggak sampai
    // (SMTP bermasalah, email salah ketik, masuk spam, dll)
    if (emailVerified !== undefined) data.emailVerified = emailVerified;
    if (name !== undefined) data.name = name;
    if (employeeId !== undefined) data.employeeId = employeeId ? employeeId.trim().toUpperCase() : null;

    const user = await prisma.user.update({ where: { id: req.params.id }, data });
    res.json(bentukAman(user));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Update failed" });
  }
}

// Reset password user dari sisi admin (buat kasus user nggak bisa akses email)
export async function resetUserPassword(req: Request, res: Response) {
  try {
    const { password } = req.body as { password?: string };
    if (!password || password.length < 6) {
      res.status(400).json({ error: "Kata sandi baru minimal 6 karakter." });
      return;
    }
    const passwordHash = await bcrypt.hash(password, 10);
    await prisma.user.update({ where: { id: req.params.id }, data: { passwordHash } });
    res.json({ message: "Kata sandi pengguna berhasil diatur ulang." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Reset gagal" });
  }
}

export async function deleteUser(req: AuthenticatedRequest, res: Response) {
  try {
    if (req.user?.id === req.params.id) {
      res.status(403).json({ error: "Tidak dapat menghapus akun Anda sendiri." });
      return;
    }
    await prisma.user.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (err: any) {
    if (err?.code === 'P2025') {
      res.status(404).json({ error: "Not found", alreadyGone: true });
      return;
    }
    console.error(err);
    res.status(500).json({ error: "Delete failed" });
  }
}