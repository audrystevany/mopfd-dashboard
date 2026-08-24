import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { broadcastChange } from "../lib/socket";


// Hanya field di daftar ini yang boleh masuk ke database. Field lain di body
// request DIABAIKAN - ini mencegah mass assignment, yaitu penyerang menyelipkan
// kolom sensitif (mis. id, createdAt, atau kolom keamanan) lewat body.
const FIELD_DIIZINKAN = ["entryId", "employeeId", "role", "dateStart", "dateEnd", "isActive"] as const;

function saring(body: any) {
  const bersih: any = {};
  for (const k of FIELD_DIIZINKAN) {
    if (body?.[k] !== undefined) bersih[k] = body[k];
  }
  return bersih;
}

export async function getRoleHistory(req: Request, res: Response) {
  try {
    const data = await prisma.roleHistoryEntry.findMany();
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function createRoleHistory(req: Request, res: Response) {
  try {
    const entry = await prisma.roleHistoryEntry.create({ data: saring(req.body) });
    broadcastChange("role-history", "created", entry, req);
    res.status(201).json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function updateRoleHistory(req: Request, res: Response) {
  try {
    const entry = await prisma.roleHistoryEntry.update({
      where: { entryId: req.params.id },
      data: saring(req.body),
    });
    broadcastChange("role-history", "updated", entry, req);
    res.json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Update failed" });
  }
}

export async function deleteRoleHistory(req: Request, res: Response) {
  try {
    await prisma.roleHistoryEntry.delete({ where: { entryId: req.params.id } });
    broadcastChange("role-history", "deleted", { id: req.params.id }, req);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Delete failed" });
  }
}