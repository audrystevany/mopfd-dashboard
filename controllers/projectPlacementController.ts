import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { scopeOf, scopedWhere, sendScoped, type ScopedRequest } from "../lib/access";
import { broadcastChange } from "../lib/socket";


// Hanya field di daftar ini yang boleh masuk ke database. Field lain di body
// request DIABAIKAN - ini mencegah mass assignment, yaitu penyerang menyelipkan
// kolom sensitif (mis. id, createdAt, atau kolom keamanan) lewat body.
const FIELD_DIIZINKAN = ["entryId", "employeeId", "project", "dateStart", "dateEnd", "isActive", "dailyRate", "standbyRate", "overtimeRate", "allowance", "basicSalary"] as const;

function saring(body: any) {
  const bersih: any = {};
  for (const k of FIELD_DIIZINKAN) {
    if (body?.[k] !== undefined) bersih[k] = body[k];
  }
  return bersih;
}

export async function getProjectPlacements(req: ScopedRequest, res: Response) {
  try {
    // Disaring sesuai cakupan peran (lib/access.ts): PM = proyeknya, Staff = dirinya.
    const where = scopedWhere(scopeOf(req), { person: 'employeeId', project: 'project' });
    if (!where) {
      res.json([]);
      return;
    }
    const data = await prisma.projectPlacementEntry.findMany({ where });
    sendScoped(req, res, "project-placement", data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function createProjectPlacement(req: Request, res: Response) {
  try {
    const entry = await prisma.projectPlacementEntry.create({ data: saring(req.body) });
    broadcastChange("project-placement", "created", entry, req);
    res.status(201).json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function updateProjectPlacement(req: Request, res: Response) {
  try {
    const entry = await prisma.projectPlacementEntry.update({
      where: { entryId: req.params.id },
      data: saring(req.body),
    });
    broadcastChange("project-placement", "updated", entry, req);
    res.json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Update failed" });
  }
}

export async function deleteProjectPlacement(req: Request, res: Response) {
  try {
    await prisma.projectPlacementEntry.delete({ where: { entryId: req.params.id } });
    broadcastChange("project-placement", "deleted", { id: req.params.id }, req);
    res.json({ success: true });
  } catch (err: any) {
    // P2025 = record yang mau dihapus emang udah nggak ada di database -
    // anggap aja ini "berhasil" (hasil akhirnya sama: datanya nggak ada),
    // bukan error beneran. Biar frontend nggak nampilin error nakutin buat
    // kasus yang sebenernya cuma "sudah kehapus/nggak pernah tersimpan".
    if (err?.code === 'P2025') {
      res.status(404).json({ error: "Not found", alreadyGone: true });
      return;
    }
    console.error(err);
    res.status(500).json({ error: "Delete failed" });
  }
}