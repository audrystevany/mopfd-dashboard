import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { sendScoped, type ScopedRequest } from "../lib/access";
import { broadcastChange } from "../lib/socket";

export async function getReferenceList(req: ScopedRequest, res: Response) {
  try {
    const data = await prisma.referenceList.findMany();
    sendScoped(req, res, "reference-list", data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function createReferenceList(req: Request, res: Response) {
  try {
    const { type, value } = req.body;
    const entry = await prisma.referenceList.create({ data: { type, value } });
    broadcastChange("reference-list", "created", entry, req);
    res.status(201).json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

// Hapus by type+value (bukan id) - lebih gampang dipanggil dari frontend yang
// cuma nyimpen daftar string, nggak nyimpen id backend-nya.
export async function deleteReferenceList(req: Request, res: Response) {
  try {
    const { type, value } = req.params;
    await prisma.referenceList.deleteMany({ where: { type, value: decodeURIComponent(value) } });
    broadcastChange("reference-list", "deleted", { type, value: decodeURIComponent(value) }, req);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Delete failed" });
  }
}