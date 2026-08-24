import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { broadcastChange } from "../lib/socket";

export async function getRbacSettings(req: Request, res: Response) {
  try {
    const data = await prisma.rbacSetting.findMany();
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

// Upsert per role - dipanggil tiap Super Admin ngubah satu toggle.
export async function upsertRbacSetting(req: Request, res: Response) {
  try {
    const { role, access } = req.body as { role?: string; access?: any };
    if (!role || !access) {
      res.status(400).json({ error: "role dan access wajib diisi." });
      return;
    }
    const entry = await prisma.rbacSetting.upsert({
      where: { role },
      update: { access },
      create: { role, access },
    });
    broadcastChange("rbac", "updated", entry, req);
    res.json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

// Kembalikan ke bawaan: hapus semua override yang tersimpan.
export async function resetRbacSettings(req: Request, res: Response) {
  try {
    await prisma.rbacSetting.deleteMany({});
    broadcastChange("rbac", "deleted", { all: true }, req);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Reset failed" });
  }
}