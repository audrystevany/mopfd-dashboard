import { Request, Response } from "express";
import { AuthenticatedRequest } from "../middleware/authMiddleware";
import { prisma } from "../lib/prisma";
import { revokeAllSessions } from "../lib/session";
import { disconnectUserSockets } from "../lib/socket";
import { hashPassword } from "./authController";
import { disableMfa, mfaRequiredFor } from "../lib/mfa";

// ============================================================================
// Manajemen Pengguna - HANYA Super Admin (dibatasi di routes/user.ts).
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
  lockedUntil: u.lockedUntil && u.lockedUntil > new Date() ? u.lockedUntil : null,
  totpEnabled: !!u.totpEnabled,
  mfaRequired: mfaRequiredFor(u.role),
  createdAt: u.createdAt,
  projects: Array.isArray(u.projects) ? u.projects.map((p: any) => p.projectName) : [],
});

export async function getUsers(req: Request, res: Response) {
  try {
    const data = await prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      include: { projects: { select: { projectName: true }, orderBy: { projectName: "asc" } } },
    });
    res.json(data.map(bentukAman));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

// Update role / status / data akun. Body sudah divalidasi (strict) di route,
// jadi field lain (passwordHash, id, tokenVersion, ...) tidak mungkin lewat.
export async function updateUser(req: AuthenticatedRequest, res: Response) {
  try {
    const { role, isActive, name, employeeId, emailVerified, unlock } = req.body as {
      role?: string; isActive?: boolean; name?: string | null; employeeId?: string | null;
      emailVerified?: boolean; unlock?: boolean;
    };
    const self = req.user?.id === req.params.id;

    // Tidak boleh mengubah role / menonaktifkan DIRI SENDIRI - mencegah
    // Super Admin terakhir tak sengaja mengunci semua orang.
    if (role !== undefined && self) {
      res.status(403).json({ error: "Tidak dapat mengubah role akun Anda sendiri." });
      return;
    }
    if (isActive === false && self) {
      res.status(403).json({ error: "Tidak dapat menonaktifkan akun Anda sendiri." });
      return;
    }

    const before = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!before) {
      res.status(404).json({ error: "Pengguna tidak ditemukan." });
      return;
    }

    const data: Record<string, any> = {};
    if (role !== undefined) data.role = role;
    if (isActive !== undefined) data.isActive = isActive;
    if (emailVerified !== undefined) data.emailVerified = emailVerified;
    if (name !== undefined) data.name = name?.trim() || null;
    if (employeeId !== undefined) {
      const empId = employeeId?.trim() ? employeeId.trim().toUpperCase() : null;
      if (empId) {
        const dipakai = await prisma.user.findUnique({ where: { employeeId: empId } });
        if (dipakai && dipakai.id !== before.id) {
          res.status(409).json({ error: "ID Karyawan ini sudah dipakai akun lain." });
          return;
        }
      }
      data.employeeId = empId;
    }
    if (unlock) Object.assign(data, { failedLoginCount: 0, lockedUntil: null });

    const user = await prisma.user.update({
      where: { id: req.params.id },
      data,
      include: { projects: { select: { projectName: true } } },
    });

    // Hak akses berubah -> sesi lama dicabut supaya hak baru langsung berlaku
    // (dan user nonaktif langsung terlempar keluar).
    const hakBerubah =
      (role !== undefined && role !== before.role) ||
      (isActive === false && before.isActive) ||
      (employeeId !== undefined && data.employeeId !== before.employeeId);
    if (hakBerubah) await revokeAllSessions(user.id);

    res.json(bentukAman(user));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Update failed" });
  }
}

// Atur daftar proyek yang dipegang user (dipakai untuk Project Manager).
export async function setUserProjects(req: Request, res: Response) {
  try {
    const { projects } = req.body as { projects: string[] };
    const user = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!user) {
      res.status(404).json({ error: "Pengguna tidak ditemukan." });
      return;
    }
    const bersih = [...new Set(projects.map((p) => p.trim()).filter(Boolean))];
    await prisma.$transaction([
      prisma.userProject.deleteMany({ where: { userId: user.id } }),
      prisma.userProject.createMany({ data: bersih.map((projectName) => ({ userId: user.id, projectName })) }),
    ]);
    // Koneksi realtime-nya diputus biar konek ulang dengan room proyek baru.
    // (REST API langsung pakai daftar baru di request berikutnya.)
    disconnectUserSockets(user.id);
    res.json({ id: user.id, projects: bersih.sort() });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal menyimpan proyek." });
  }
}

// Reset password user dari sisi admin. Semua sesi user itu dicabut.
export async function resetUserPassword(req: Request, res: Response) {
  try {
    const { password } = req.body as { password: string };
    await prisma.user.update({
      where: { id: req.params.id },
      data: { passwordHash: await hashPassword(password), failedLoginCount: 0, lockedUntil: null },
    });
    await revokeAllSessions(req.params.id);
    res.json({ message: "Kata sandi pengguna berhasil diatur ulang." });
  } catch (err: any) {
    if (err?.code === "P2025") {
      res.status(404).json({ error: "Pengguna tidak ditemukan." });
      return;
    }
    console.error(err);
    res.status(500).json({ error: "Reset gagal" });
  }
}

// Reset 2FA (mis. HP user hilang dan kode cadangan juga hilang). User harus
// memasang ulang: peran wajib 2FA akan diminta memasang saat login berikutnya.
export async function resetUserMfa(req: AuthenticatedRequest, res: Response) {
  try {
    if (req.user?.id === req.params.id) {
      res.status(403).json({ error: "Tidak dapat mereset 2FA akun Anda sendiri dari sini." });
      return;
    }
    const user = await prisma.user.findUnique({ where: { id: req.params.id }, select: { id: true } });
    if (!user) {
      res.status(404).json({ error: "Pengguna tidak ditemukan." });
      return;
    }
    await disableMfa(user.id);
    await revokeAllSessions(user.id);
    res.json({ message: "Verifikasi 2 langkah pengguna direset." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Reset 2FA gagal" });
  }
}

export async function deleteUser(req: AuthenticatedRequest, res: Response) {
  try {
    if (req.user?.id === req.params.id) {
      res.status(403).json({ error: "Tidak dapat menghapus akun Anda sendiri." });
      return;
    }
    await prisma.user.delete({ where: { id: req.params.id } }); // refresh token & proyek ikut terhapus (cascade)
    disconnectUserSockets(req.params.id);
    res.json({ success: true });
  } catch (err: any) {
    if (err?.code === "P2025") {
      res.status(404).json({ error: "Not found", alreadyGone: true });
      return;
    }
    console.error(err);
    res.status(500).json({ error: "Delete failed" });
  }
}
