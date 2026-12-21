import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { scopeOf, scopedWhere, sendScoped, type ScopedRequest } from "../lib/access";
import { broadcastChange } from "../lib/socket";


// Hanya field di daftar ini yang boleh masuk ke database. Field lain di body
// request DIABAIKAN - ini mencegah mass assignment, yaitu penyerang menyelipkan
// kolom sensitif (mis. id, createdAt, atau kolom keamanan) lewat body.
const FIELD_DIIZINKAN = ["employeeId", "nik", "fullName", "birthDate", "phone", "email", "address", "emergencyContactPhone", "role", "project", "employeeType", "basicSalary", "dailyRate", "standbyRate", "overtimeRate", "allowance"] as const;

function saring(body: any) {
  const bersih: any = {};
  for (const k of FIELD_DIIZINKAN) {
    if (body?.[k] !== undefined) bersih[k] = body[k];
  }
  return bersih;
}

export async function getEmployees(req: ScopedRequest, res: Response) {
  try {
    // Disaring sesuai cakupan peran (lib/access.ts): PM = proyeknya, Staff = dirinya.
    const where = scopedWhere(scopeOf(req), { person: 'employeeId' });
    if (!where) {
      res.json([]);
      return;
    }
    const data = await prisma.employee.findMany({ where });
    sendScoped(req, res, "employee", data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function createEmployee(req: Request, res: Response) {
  try {
    // Cuma field di FIELD_DIIZINKAN yang disimpan - sisa isi body diabaikan.
    const data = saring(req.body);

    const employee = await prisma.employee.create({
      data,
    });

    broadcastChange("employee", "created", employee, req);
    res.status(201).json(employee);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Database error",
    });
  }
}

export async function updateEmployee(req: Request, res: Response) {
  try {
    const employee = await prisma.employee.update({
      where: {
        employeeId: req.params.id,
      },
      data: saring(req.body),
    });

    broadcastChange("employee", "updated", employee, req);
    res.json(employee);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Update failed",
    });
  }
}

export async function deleteEmployee(req: Request, res: Response) {
  try {
    await prisma.employee.delete({
      where: {
        employeeId: req.params.id,
      },
    });

    broadcastChange("employee", "deleted", { id: req.params.id }, req);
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

// ---- Import massal (Import Excel) ----
const MAX_IMPORT_ROWS = 2000;
const isYmd = (s: unknown) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const str = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const digits = (v: unknown) => str(v).replace(/\D/g, "");

// Import banyak karyawan sekaligus. Body: { rows: [...] }. Data dicek ulang
// di server (nggak cuma percaya browser). NIK yang sudah terdaftar dilewati,
// bukan ditimpa. ID karyawan (EMP-xxx) dibuat di server, lanjut dari nomor
// tertinggi yang ada, biar nggak bentrok.
export async function bulkCreateEmployees(req: Request, res: Response) {
  const rows: any[] = Array.isArray(req.body?.rows) ? req.body.rows : [];
  if (rows.length === 0 || rows.length > MAX_IMPORT_ROWS) {
    res.status(400).json({ error: `Jumlah baris harus 1-${MAX_IMPORT_ROWS}.` });
    return;
  }
  try {
    const existing = await prisma.employee.findMany({ select: { employeeId: true, nik: true } });
    const nikTerpakai = new Set(existing.map((e) => e.nik));
    let maxNum = existing.reduce((max, e) => {
      const m = e.employeeId.match(/^EMP-(\d+)$/);
      return m ? Math.max(max, parseInt(m[1], 10)) : max;
    }, 0);

    const toCreate: any[] = [];
    const skipped: { label: string; reason: string }[] = [];
    for (const r of rows) {
      const nik = digits(r?.nik);
      const fullName = str(r?.fullName);
      const phone = digits(r?.phone);
      const label = `${fullName || "(tanpa nama)"} - ${nik || "tanpa NIK"}`;
      if (!nik || !fullName || !phone || !isYmd(r?.birthDate)) { skipped.push({ label, reason: "Data wajib tidak lengkap/tidak valid" }); continue; }
      if (nikTerpakai.has(nik)) { skipped.push({ label, reason: "NIK sudah terdaftar di Database Karyawan" }); continue; }
      const employeeType = r?.employeeType === "Harian" || r?.employeeType === "Bulanan" ? r.employeeType : null;
      maxNum += 1;
      nikTerpakai.add(nik);
      toCreate.push({
        employeeId: `EMP-${String(maxNum).padStart(3, "0")}`,
        nik,
        fullName,
        birthDate: r.birthDate,
        phone,
        email: str(r?.email) || null,
        address: str(r?.address) || null,
        emergencyContactPhone: digits(r?.emergencyContactPhone) || null,
        employeeType,
      });
    }

    if (toCreate.length > 0) await prisma.employee.createMany({ data: toCreate });
    const created = toCreate.length > 0
      ? await prisma.employee.findMany({ where: { employeeId: { in: toCreate.map((e) => e.employeeId) } } })
      : [];
    created.forEach((e) => broadcastChange("employee", "created", e, req));
    res.status(201).json({ created, skipped });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}
