import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { scopeOf, scopedWhere, sendScoped, type ScopedRequest } from "../lib/access";
import { broadcastChange } from "../lib/socket";


// Hanya field di daftar ini yang boleh masuk ke database. Field lain di body
// request DIABAIKAN - ini mencegah mass assignment, yaitu penyerang menyelipkan
// kolom sensitif (mis. id, createdAt, atau kolom keamanan) lewat body.
const FIELD_DIIZINKAN = ["employeeId", "name", "role", "project", "employeeType", "status", "shift", "overtimeHours", "allowanceGiven", "dailyRate", "standbyRate", "basicSalary", "allowance", "overtimeRate"] as const;

function saring(body: any) {
  const bersih: any = {};
  for (const k of FIELD_DIIZINKAN) {
    if (body?.[k] !== undefined) bersih[k] = body[k];
  }
  return bersih;
}

export async function getManpower(req: ScopedRequest, res: Response) {
  try {
    // Disaring sesuai cakupan peran (lib/access.ts): PM = proyeknya, Staff = dirinya.
    const where = scopedWhere(scopeOf(req), { person: 'employeeId' });
    if (!where) {
      res.json([]);
      return;
    }
    const data = await prisma.manpower.findMany({ where });
    sendScoped(req, res, "manpower", data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function createManpower(req: Request, res: Response) {
  try {
    const manpower = await prisma.manpower.create({
      data: saring(req.body),
    });

    broadcastChange("manpower", "created", manpower, req);
    res.status(201).json(manpower);
  } catch (err: any) {
    // P2002 = pelanggaran unique constraint. Manpower.employeeId itu @unique,
    // artinya satu karyawan cuma boleh punya SATU baris Manpower aktif -
    // kalau frontend nyoba nambahin karyawan yang employeeId-nya udah ada
    // (misal: dia lagi ditugaskan di proyek lain terus dicoba "ditambah" lagi
    // ke proyek baru lewat create, bukan update/pindah), Prisma nolak di sini.
    // Sebelumnya ini ketutup jadi 500 generik "Database error" yang nggak
    // jelas sumbernya - sekarang dibedain biar frontend tahu ini soal
    // duplikat, bukan error database beneran.
    if (err?.code === 'P2002') {
      res.status(409).json({
        error: "Karyawan ini sudah punya data Manpower (sudah ditugaskan di proyek lain). Gunakan update/pindah proyek, bukan tambah baru.",
        alreadyExists: true,
      });
      return;
    }
    console.error(err);
    res.status(500).json({
      error: "Database error",
    });
  }
}

export async function updateManpower(req: Request, res: Response) {
  try {
    const manpower = await prisma.manpower.update({
      where: {
        employeeId: req.params.id,
      },
      data: saring(req.body),
    });

    broadcastChange("manpower", "updated", manpower, req);
    res.json(manpower);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Update failed",
    });
  }
}

export async function deleteManpower(req: Request, res: Response) {
  try {
    await prisma.manpower.delete({
      where: {
        employeeId: req.params.id,
      },
    });

    broadcastChange("manpower", "deleted", { id: req.params.id }, req);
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