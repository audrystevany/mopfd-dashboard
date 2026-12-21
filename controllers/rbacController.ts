import { Response } from "express";
import { prisma } from "../lib/prisma";
import { broadcastChange } from "../lib/socket";
import { invalidateRbacCache } from "../lib/access";
import { AuthenticatedRequest } from "../middleware/authMiddleware";

// Matriks RBAC. Semua user login boleh BACA - tapi cuma baris perannya
// sendiri (frontend butuh ini untuk menampilkan menu yang benar). Super Admin
// dapat semua baris (untuk Konfigurator & "Lihat sebagai").
export async function getRbacSettings(req: AuthenticatedRequest, res: Response) {
  try {
    const role = req.user!.role;
    const data = await prisma.rbacSetting.findMany(role === "Super Admin" ? undefined : { where: { role } });
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

// Upsert per role - dipanggil tiap Super Admin ngubah satu toggle.
// Batas keras (HARD_DENY) tetap berlaku di backend walau dicentang di sini.
export async function upsertRbacSetting(req: AuthenticatedRequest, res: Response) {
  try {
    const { role, access } = req.body as { role: string; access: Record<string, boolean> };
    const entry = await prisma.rbacSetting.upsert({
      where: { role },
      update: { access },
      create: { role, access },
    });
    invalidateRbacCache();
    broadcastChange("rbac", "updated", entry, req);
    res.json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

// Kembalikan ke bawaan: hapus semua override yang tersimpan.
export async function resetRbacSettings(req: AuthenticatedRequest, res: Response) {
  try {
    await prisma.rbacSetting.deleteMany({});
    invalidateRbacCache();
    broadcastChange("rbac", "deleted", { all: true }, req);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Reset failed" });
  }
}
