import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { sendScoped, type ScopedRequest } from "../lib/access";
import { broadcastChange } from "../lib/socket";


// Hanya field di daftar ini yang boleh masuk ke database. Field lain di body
// request DIABAIKAN - ini mencegah mass assignment, yaitu penyerang menyelipkan
// kolom sensitif (mis. id, createdAt, atau kolom keamanan) lewat body.
const FIELD_DIIZINKAN = ["kpiId", "name", "score", "trend"] as const;

function saring(body: any) {
  const bersih: any = {};
  for (const k of FIELD_DIIZINKAN) {
    if (body?.[k] !== undefined) bersih[k] = body[k];
  }
  return bersih;
}

export async function getKpi(req: ScopedRequest, res: Response) {
  try {
    const data = await prisma.kpiData.findMany();
    sendScoped(req, res, "kpi", data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function createKpi(req: Request, res: Response) {
  try {
    const entry = await prisma.kpiData.create({ data: saring(req.body) });
    broadcastChange("kpi", "created", entry, req);
    res.status(201).json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function updateKpi(req: Request, res: Response) {
  try {
    const entry = await prisma.kpiData.update({
      where: { kpiId: req.params.id },
      data: saring(req.body),
    });
    broadcastChange("kpi", "updated", entry, req);
    res.json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Update failed" });
  }
}

export async function deleteKpi(req: Request, res: Response) {
  try {
    await prisma.kpiData.delete({ where: { kpiId: req.params.id } });
    broadcastChange("kpi", "deleted", { id: req.params.id }, req);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Delete failed" });
  }
}