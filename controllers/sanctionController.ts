import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { scopeOf, scopedWhere, sendScoped, type ScopedRequest } from "../lib/access";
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

export async function getSanctions(req: ScopedRequest, res: Response) {
  try {
    const where = scopedWhere(scopeOf(req), { person: "employeeId", project: "project" });
    if (!where) {
      res.json([]);
      return;
    }
    const data = await prisma.sanction.findMany({ where, orderBy: [{ date: "desc" }, { createdAt: "desc" }] });
    sendScoped(req, res, "sanction", await withAttachmentCount(data));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function getSanctionAttachments(req: ScopedRequest, res: Response) {
  try {
    // Lampiran hanya boleh dibuka kalau sanksinya sendiri masuk cakupan user.
    const where = scopedWhere(scopeOf(req), { person: "employeeId", project: "project" });
    const boleh = where && (await prisma.sanction.findFirst({ where: { AND: [where, { sanctionId: req.params.id }] }, select: { id: true } }));
    if (!boleh) {
      res.status(404).json({ error: "Not found" });
      return;
    }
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

// ---- Import massal (Import Excel) ----
const MAX_IMPORT_ROWS = 2000;
const isYmd = (s: unknown) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const str = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const digits = (v: unknown) => str(v).replace(/\D/g, "");

// Import banyak sanksi sekaligus (dari Excel "Sanksi Manpower"). Body:
// { rows: [...] }. Foto lampiran tidak ikut (ditambah lewat Edit). Orangnya
// otomatis disambungkan ke Database Karyawan kalau NIK-nya cocok.
export async function bulkCreateSanctions(req: AuthenticatedRequest, res: Response) {
  const rows: any[] = Array.isArray(req.body?.rows) ? req.body.rows : [];
  if (rows.length === 0 || rows.length > MAX_IMPORT_ROWS) {
    res.status(400).json({ error: `Jumlah baris harus 1-${MAX_IMPORT_ROWS}.` });
    return;
  }
  try {
    const employees = await prisma.employee.findMany({ select: { employeeId: true, nik: true } });
    const byNik = new Map(employees.map((e) => [e.nik.replace(/\D/g, ""), e.employeeId]));
    const createdBy = req.user?.name || req.user?.email || null;
    const stamp = Date.now();

    const toCreate: any[] = [];
    const skipped: { label: string; reason: string }[] = [];
    rows.forEach((r, i) => {
      const name = str(r?.name);
      const label = `${name || "(tanpa nama)"} - ${str(r?.date) || "tanpa tanggal"}`;
      if (!name || !str(r?.project) || !isYmd(r?.date) || !str(r?.category) || !str(r?.chronology) || !str(r?.adminSanction)) {
        skipped.push({ label, reason: "Data wajib tidak lengkap/tidak valid" });
        return;
      }
      const nik = digits(r?.nik) || null;
      const fine = typeof r?.fine === "number" && r.fine > 0 ? Math.round(r.fine) : null;
      const status = ["Aktif", "Selesai", "Batal"].includes(r?.status) ? r.status : "Aktif";
      toCreate.push({
        sanctionId: `SNK-${stamp}-${i}`,
        employeeId: nik ? byNik.get(nik) ?? null : null,
        name,
        nik,
        project: str(r.project),
        position: str(r?.position) || null,
        date: r.date,
        category: str(r.category),
        chronology: str(r.chronology),
        adminSanction: str(r.adminSanction),
        fine,
        division: str(r?.division) || null,
        status,
        createdBy,
      });
    });

    if (toCreate.length > 0) await prisma.sanction.createMany({ data: toCreate });
    const created = toCreate.length > 0
      ? (await prisma.sanction.findMany({ where: { sanctionId: { in: toCreate.map((s) => s.sanctionId) } } })).map((s) => ({ ...s, attachmentCount: 0 }))
      : [];
    created.forEach((s) => broadcastChange("sanction", "created", s, req));
    res.status(201).json({ created, skipped });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}
