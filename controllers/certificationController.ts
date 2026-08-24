import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { broadcastChange } from "../lib/socket";


// Hanya field di daftar ini yang boleh masuk ke database. Field lain di body
// request DIABAIKAN - ini mencegah mass assignment, yaitu penyerang menyelipkan
// kolom sensitif (mis. id, createdAt, atau kolom keamanan) lewat body.
const FIELD_DIIZINKAN = ["certId", "employeeId", "employeeName", "jenis", "nomorSertifikat", "tanggalTerbit", "masaBerlaku", "catatan"] as const;

function saring(body: any) {
  const bersih: any = {};
  for (const k of FIELD_DIIZINKAN) {
    if (body?.[k] !== undefined) bersih[k] = body[k];
  }
  return bersih;
}

export async function getCertifications(req: Request, res: Response) {
  try {
    const data = await prisma.certification.findMany();
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function createCertification(req: Request, res: Response) {
  try {
    const entry = await prisma.certification.create({ data: saring(req.body) });
    broadcastChange("certification", "created", entry, req);
    res.status(201).json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function updateCertification(req: Request, res: Response) {
  try {
    const entry = await prisma.certification.update({
      where: { certId: req.params.id },
      data: saring(req.body),
    });
    broadcastChange("certification", "updated", entry, req);
    res.json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Update failed" });
  }
}

export async function deleteCertification(req: Request, res: Response) {
  try {
    await prisma.certification.delete({ where: { certId: req.params.id } });
    broadcastChange("certification", "deleted", { id: req.params.id }, req);
    res.json({ success: true });
  } catch (err: any) {
    if (err?.code === 'P2025') { res.status(404).json({ error: "Not found", alreadyGone: true }); return; }
    console.error(err);
    res.status(500).json({ error: "Delete failed" });
  }
}