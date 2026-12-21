import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { scopeOf, scopedWhere, sendScoped, type ScopedRequest } from "../lib/access";
import { broadcastChange } from "../lib/socket";


// Hanya field di daftar ini yang boleh masuk ke database. Field lain di body
// request DIABAIKAN - ini mencegah mass assignment, yaitu penyerang menyelipkan
// kolom sensitif (mis. id, createdAt, atau kolom keamanan) lewat body.
const FIELD_DIIZINKAN = ["suratId", "nomorSurat", "nama", "nik", "jabatan", "tanggal", "gelar", "namaPT", "kota", "tanggalMulai", "tanggalSelesai", "namaTTD", "jabatanTTD"] as const;

function saring(body: any) {
  const bersih: any = {};
  for (const k of FIELD_DIIZINKAN) {
    if (body?.[k] !== undefined) bersih[k] = body[k];
  }
  return bersih;
}

export async function getPaklaring(req: ScopedRequest, res: Response) {
  try {
    // Disaring sesuai cakupan peran (lib/access.ts): PM = proyeknya, Staff = dirinya.
    const where = scopedWhere(scopeOf(req), { nik: 'nik' });
    if (!where) {
      res.json([]);
      return;
    }
    const data = await prisma.paklaring.findMany({ where });
    sendScoped(req, res, "paklaring", data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function createPaklaring(req: Request, res: Response) {
  try {
    // Cuma field di FIELD_DIIZINKAN yang disimpan - sisa isi body diabaikan.
    const data = saring(req.body);

    const surat = await prisma.paklaring.create({
      data,
    });

    broadcastChange("paklaring", "created", surat, req);
    res.status(201).json(surat);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Database error",
    });
  }
}

export async function updatePaklaring(req: Request, res: Response) {
  try {
    const surat = await prisma.paklaring.update({
      where: {
        suratId: req.params.id,
      },
      data: saring(req.body),
    });

    broadcastChange("paklaring", "updated", surat, req);
    res.json(surat);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Update failed",
    });
  }
}

export async function deletePaklaring(req: Request, res: Response) {
  try {
    await prisma.paklaring.delete({
      where: {
        suratId: req.params.id,
      },
    });

    broadcastChange("paklaring", "deleted", { id: req.params.id }, req);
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