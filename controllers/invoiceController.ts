import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { sendScoped, type ScopedRequest } from "../lib/access";
import { broadcastChange } from "../lib/socket";


// Hanya field di daftar ini yang boleh masuk ke database. Field lain di body
// request DIABAIKAN - ini mencegah mass assignment, yaitu penyerang menyelipkan
// kolom sensitif (mis. id, createdAt, atau kolom keamanan) lewat body.
const FIELD_DIIZINKAN = ["invoiceId", "tanggal", "kodeProject", "rekTujuan", "fixCost", "varCost", "remark", "status", "subtotalPayroll", "managementFee", "grandTotalInvoice", "budget", "realisasi", "selisihBudget"] as const;

function saring(body: any) {
  const bersih: any = {};
  for (const k of FIELD_DIIZINKAN) {
    if (body?.[k] !== undefined) bersih[k] = body[k];
  }
  return bersih;
}

export async function getInvoices(req: ScopedRequest, res: Response) {
  try {
    const data = await prisma.invoice.findMany();
    sendScoped(req, res, "invoice", data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function createInvoice(req: Request, res: Response) {
  try {
    // Cuma field di FIELD_DIIZINKAN yang disimpan - sisa isi body diabaikan.
    const data = saring(req.body);

    const invoice = await prisma.invoice.create({
      data,
    });

    broadcastChange("invoice", "created", invoice, req);
    res.status(201).json(invoice);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Database error",
    });
  }
}

export async function updateInvoice(req: Request, res: Response) {
  try {
    const invoice = await prisma.invoice.update({
      where: {
        invoiceId: req.params.id,
      },
      data: saring(req.body),
    });

    broadcastChange("invoice", "updated", invoice, req);
    res.json(invoice);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Update failed",
    });
  }
}

export async function deleteInvoice(req: Request, res: Response) {
  try {
    await prisma.invoice.delete({
      where: {
        invoiceId: req.params.id,
      },
    });

    broadcastChange("invoice", "deleted", { id: req.params.id }, req);
    res.json({
      success: true,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Delete failed",
    });
  }
}