import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { broadcastChange } from "../lib/socket";
import { AuthenticatedRequest } from "../middleware/authMiddleware";

// Hanya field di daftar ini yang boleh masuk ke database. Field lain di body
// request DIABAIKAN - ini mencegah mass assignment, yaitu penyerang menyelipkan
// kolom sensitif (mis. id, createdAt, atau kolom keamanan) lewat body.
const FIELD_DIIZINKAN = ["sanctionId", "employeeId", "name", "nik", "project", "position", "date", "category", "chronology", "adminSanction", "fine", "division", "status"] as const;

function saring(body: any) {
  const bersih: any = {};
  for (const k of FIELD_DIIZINKAN) {
    if (body?.[k] !== undefined) bersih[k] = body[k];
  }
  return bersih;
}

// Lampiran = foto yang sudah dikompres di browser, dikirim sebagai data URL.
// Dibatasi jumlah & ukurannya biar database nggak kebanjiran file besar.
const MAX_LAMPIRAN = 5;
const MAX_LAMPIRAN_BYTES = 2 * 1024 * 1024; // 2 MB per foto (ukuran gambar asli, bukan teks base64)

// Ukuran asli gambar dari data URL base64 (base64 = 4 karakter per 3 byte).
const decodedBytes = (dataUrl: string) => {
  const b64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  return Math.floor((b64.length * 3) / 4) - (b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0);
};

function validLampiran(list: unknown): string[] | null {
  if (list === undefined) return null;
  if (!Array.isArray(list)) throw new Error("attachments harus array");
  if (list.length > MAX_LAMPIRAN) throw new Error(`Maksimal ${MAX_LAMPIRAN} foto lampiran`);
  return list.map((x) => {
    if (typeof x !== "string" || !/^data:image\/(jpeg|png|webp|gif);base64,/.test(x)) {
      throw new Error("Lampiran harus berupa foto (JPG/PNG/WEBP/GIF)");
    }
    if (decodedBytes(x) > MAX_LAMPIRAN_BYTES) throw new Error("Ukuran foto lampiran maksimal 2 MB");
    return x;
  });
}

// Tambahin jumlah lampiran ke tiap sanksi (fotonya sendiri nggak ikut dikirim).
async function withAttachmentCount<T extends { sanctionId: string }>(rows: T[]) {
  if (rows.length === 0) return [];
  const counts = await prisma.sanctionAttachment.groupBy({
    by: ["sanctionId"],
    where: { sanctionId: { in: rows.map((r) => r.sanctionId) } },
    _count: { _all: true },
  });
  const map = new Map(counts.map((c) => [c.sanctionId, c._count._all]));
  return rows.map((r) => ({ ...r, attachmentCount: map.get(r.sanctionId) || 0 }));
}

export async function getSanctions(req: Request, res: Response) {
  try {
    const data = await prisma.sanction.findMany({ orderBy: [{ date: "desc" }, { createdAt: "desc" }] });
    res.json(await withAttachmentCount(data));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function getSanctionAttachments(req: Request, res: Response) {
  try {
    const data = await prisma.sanctionAttachment.findMany({
      where: { sanctionId: req.params.id },
      orderBy: { createdAt: "asc" },
      select: { id: true, dataUrl: true },
    });
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function createSanction(req: AuthenticatedRequest, res: Response) {
  let lampiran: string[] | null;
  try {
    lampiran = validLampiran(req.body?.attachments);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
    return;
  }
  try {
    const data = saring(req.body);
    const sanction = await prisma.$transaction(async (tx) => {
      const created = await tx.sanction.create({
        data: { ...data, createdBy: req.user?.name || req.user?.email || null },
      });
      if (lampiran && lampiran.length > 0) {
        await tx.sanctionAttachment.createMany({
          data: lampiran.map((dataUrl) => ({ sanctionId: created.sanctionId, dataUrl })),
        });
      }
      return created;
    });
    const [withCount] = await withAttachmentCount([sanction]);
    broadcastChange("sanction", "created", withCount, req);
    res.status(201).json(withCount);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

// Update field sanksi. Kalau body berisi `attachments`, lampiran lama
// DIGANTI seluruhnya dengan daftar baru itu (kosong = hapus semua foto).
export async function updateSanction(req: Request, res: Response) {
  let lampiran: string[] | null;
  try {
    lampiran = validLampiran(req.body?.attachments);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
    return;
  }
  try {
    const sanction = await prisma.$transaction(async (tx) => {
      const updated = await tx.sanction.update({
        where: { sanctionId: req.params.id },
        data: saring(req.body),
      });
      if (lampiran) {
        await tx.sanctionAttachment.deleteMany({ where: { sanctionId: updated.sanctionId } });
        if (lampiran.length > 0) {
          await tx.sanctionAttachment.createMany({
            data: lampiran.map((dataUrl) => ({ sanctionId: updated.sanctionId, dataUrl })),
          });
        }
      }
      return updated;
    });
    const [withCount] = await withAttachmentCount([sanction]);
    broadcastChange("sanction", "updated", withCount, req);
    res.json(withCount);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Update failed" });
  }
}

export async function deleteSanction(req: Request, res: Response) {
  try {
    await prisma.$transaction([
      prisma.sanctionAttachment.deleteMany({ where: { sanctionId: req.params.id } }),
      prisma.sanction.delete({ where: { sanctionId: req.params.id } }),
    ]);
    broadcastChange("sanction", "deleted", { id: req.params.id }, req);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Delete failed" });
  }
}
