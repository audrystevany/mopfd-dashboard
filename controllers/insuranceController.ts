import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { broadcastChange } from "../lib/socket";


// Hanya field di daftar ini yang boleh masuk ke database. Field lain di body
// request DIABAIKAN - ini mencegah mass assignment, yaitu penyerang menyelipkan
// kolom sensitif (mis. id, createdAt, atau kolom keamanan) lewat body.
const FIELD_DIIZINKAN = ["employeeId", "employeeName", "bpjsKetenagakerjaan", "bpjsKesehatan", "lastChecked"] as const;

function saring(body: any) {
  const bersih: any = {};
  for (const k of FIELD_DIIZINKAN) {
    if (body?.[k] !== undefined) bersih[k] = body[k];
  }
  return bersih;
}

export async function getInsurance(req: Request, res: Response) {
  try {
    const data = await prisma.insuranceData.findMany();
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function createInsurance(req: Request, res: Response) {
  try {
    const entry = await prisma.insuranceData.create({ data: saring(req.body) });
    broadcastChange("insurance", "created", entry, req);
    res.status(201).json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function updateInsurance(req: Request, res: Response) {
  try {
    const entry = await prisma.insuranceData.update({
      where: { employeeId: req.params.id },
      data: saring(req.body),
    });
    broadcastChange("insurance", "updated", entry, req);
    res.json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Update failed" });
  }
}

export async function deleteInsurance(req: Request, res: Response) {
  try {
    await prisma.insuranceData.delete({ where: { employeeId: req.params.id } });
    broadcastChange("insurance", "deleted", { id: req.params.id }, req);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Delete failed" });
  }
}