import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { scopeOf, scopedWhere, sendScoped, type ScopedRequest } from "../lib/access";
import { broadcastChange } from "../lib/socket";


// Hanya field di daftar ini yang boleh masuk ke database. Field lain di body
// request DIABAIKAN - ini mencegah mass assignment, yaitu penyerang menyelipkan
// kolom sensitif (mis. id, createdAt, atau kolom keamanan) lewat body.
const FIELD_DIIZINKAN = ["entryId", "employeeId", "dailyRate", "standbyRate", "overtimeRate", "allowance", "project", "position", "effectiveFrom", "effectiveTo", "isActive", "changedBy", "changedAt"] as const;

function saring(body: any) {
  const bersih: any = {};
  for (const k of FIELD_DIIZINKAN) {
    if (body?.[k] !== undefined) bersih[k] = body[k];
  }
  return bersih;
}

export async function getRateHistory(req: ScopedRequest, res: Response) {
  try {
    // Disaring sesuai cakupan peran (lib/access.ts): PM = proyeknya, Staff = dirinya.
    const where = scopedWhere(scopeOf(req), { person: 'employeeId' });
    if (!where) {
      res.json([]);
      return;
    }
    const data = await prisma.rateHistoryEntry.findMany({ where });
    sendScoped(req, res, "rate-history", data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function createRateHistory(req: Request, res: Response) {
  try {
    const entry = await prisma.rateHistoryEntry.create({ data: saring(req.body) });
    broadcastChange("rate-history", "created", entry, req);
    res.status(201).json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function updateRateHistory(req: Request, res: Response) {
  try {
    const entry = await prisma.rateHistoryEntry.update({
      where: { entryId: req.params.id },
      data: saring(req.body),
    });
    broadcastChange("rate-history", "updated", entry, req);
    res.json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Update failed" });
  }
}

export async function deleteRateHistory(req: Request, res: Response) {
  try {
    await prisma.rateHistoryEntry.delete({ where: { entryId: req.params.id } });
    broadcastChange("rate-history", "deleted", { id: req.params.id }, req);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Delete failed" });
  }
}