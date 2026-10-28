import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { broadcastChange } from "../lib/socket";


// Hanya field di daftar ini yang boleh masuk ke database. Field lain di body
// request DIABAIKAN - ini mencegah mass assignment, yaitu penyerang menyelipkan
// kolom sensitif (mis. id, createdAt, atau kolom keamanan) lewat body.
const FIELD_DIIZINKAN = ["entryId", "employeeId", "amount", "standbyRate", "overtimeRate", "allowance", "project", "position", "effectiveFrom", "effectiveTo", "isActive", "reason", "changedBy", "changedAt"] as const;

function saring(body: any) {
  const bersih: any = {};
  for (const k of FIELD_DIIZINKAN) {
    if (body?.[k] !== undefined) bersih[k] = body[k];
  }
  return bersih;
}

export async function getSalaryHistory(req: Request, res: Response) {
  try {
    const data = await prisma.salaryHistoryEntry.findMany();
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function createSalaryHistory(req: Request, res: Response) {
  try {
    const entry = await prisma.salaryHistoryEntry.create({ data: saring(req.body) });
    broadcastChange("salary-history", "created", entry, req);
    res.status(201).json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function updateSalaryHistory(req: Request, res: Response) {
  try {
    const entry = await prisma.salaryHistoryEntry.update({
      where: { entryId: req.params.id },
      data: saring(req.body),
    });
    broadcastChange("salary-history", "updated", entry, req);
    res.json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Update failed" });
  }
}

export async function deleteSalaryHistory(req: Request, res: Response) {
  try {
    await prisma.salaryHistoryEntry.delete({ where: { entryId: req.params.id } });
    broadcastChange("salary-history", "deleted", { id: req.params.id }, req);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Delete failed" });
  }
}