import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { sendScoped, type ScopedRequest } from "../lib/access";
import { broadcastChange } from "../lib/socket";


// Hanya field di daftar ini yang boleh masuk ke database. Field lain di body
// request DIABAIKAN - ini mencegah mass assignment, yaitu penyerang menyelipkan
// kolom sensitif (mis. id, createdAt, atau kolom keamanan) lewat body.
const FIELD_DIIZINKAN = ["quotationId", "quotationNo", "companyName", "companyAddress", "projectName", "tanggal", "attention", "email", "telephone", "currency", "validity", "salesName", "sectionATitle", "items", "caraPembayaran", "jamKerja", "jamLembur", "exclude", "signName", "signCompany", "signPhone"] as const;

function saring(body: any) {
  const bersih: any = {};
  for (const k of FIELD_DIIZINKAN) {
    if (body?.[k] !== undefined) bersih[k] = body[k];
  }
  return bersih;
}

export async function getQuotations(req: ScopedRequest, res: Response) {
  try {
    const data = await prisma.quotation.findMany();
    sendScoped(req, res, "quotation", data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function createQuotation(req: Request, res: Response) {
  try {
    const quotation = await prisma.quotation.create({ data: saring(req.body) });
    broadcastChange("quotation", "created", quotation, req);
    res.status(201).json(quotation);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function updateQuotation(req: Request, res: Response) {
  try {
    const quotation = await prisma.quotation.update({
      where: { quotationId: req.params.id },
      data: saring(req.body),
    });
    broadcastChange("quotation", "updated", quotation, req);
    res.json(quotation);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Update failed" });
  }
}

export async function deleteQuotation(req: Request, res: Response) {
  try {
    await prisma.quotation.delete({ where: { quotationId: req.params.id } });
    broadcastChange("quotation", "deleted", { id: req.params.id }, req);
    res.json({ success: true });
  } catch (err: any) {
    // P2025 = record-nya emang udah nggak ada, hasil akhirnya sama aja
    if (err?.code === 'P2025') {
      res.status(404).json({ error: "Not found", alreadyGone: true });
      return;
    }
    console.error(err);
    res.status(500).json({ error: "Delete failed" });
  }
}