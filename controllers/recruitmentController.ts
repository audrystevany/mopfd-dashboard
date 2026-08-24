import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { broadcastChange } from "../lib/socket";


// Hanya field di daftar ini yang boleh masuk ke database. Field lain di body
// request DIABAIKAN - ini mencegah mass assignment, yaitu penyerang menyelipkan
// kolom sensitif (mis. id, createdAt, atau kolom keamanan) lewat body.
const FIELD_DIIZINKAN = ["reqId", "project", "role", "target", "fulfilled", "status", "priority", "requestedDate"] as const;

function saring(body: any) {
  const bersih: any = {};
  for (const k of FIELD_DIIZINKAN) {
    if (body?.[k] !== undefined) bersih[k] = body[k];
  }
  return bersih;
}

export async function getRecruitment(req: Request, res: Response) {
  try {
    const data = await prisma.projectRecruitment.findMany();
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function createRecruitment(req: Request, res: Response) {
  try {
    const entry = await prisma.projectRecruitment.create({ data: saring(req.body) });
    broadcastChange("recruitment", "created", entry, req);
    res.status(201).json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function updateRecruitment(req: Request, res: Response) {
  try {
    const entry = await prisma.projectRecruitment.update({
      where: { reqId: req.params.id },
      data: saring(req.body),
    });
    broadcastChange("recruitment", "updated", entry, req);
    res.json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Update failed" });
  }
}

export async function deleteRecruitment(req: Request, res: Response) {
  try {
    await prisma.projectRecruitment.delete({ where: { reqId: req.params.id } });
    broadcastChange("recruitment", "deleted", { id: req.params.id }, req);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Delete failed" });
  }
}