import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { scopeOf, scopedWhere, sendScoped, type ScopedRequest } from "../lib/access";
import { broadcastChange } from "../lib/socket";
import { AuthenticatedRequest } from "../middleware/authMiddleware";

export async function getAttendance(req: ScopedRequest, res: Response) {
  try {
    // Disaring sesuai cakupan peran (lib/access.ts): PM = proyeknya, Staff = dirinya.
    const where = scopedWhere(scopeOf(req), { person: 'employeeId', project: 'project' });
    if (!where) {
      res.json([]);
      return;
    }
    const data = await prisma.attendanceRecord.findMany({ where });
    sendScoped(req, res, "attendance", data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

// Nama yang dicatat sebagai "yang mengubah" - diambil dari user yang login
// (token), BUKAN dari body request, biar nggak bisa dipalsukan dari client.
const actorName = (req: AuthenticatedRequest) => req.user?.name || req.user?.email || "Tidak diketahui";

const fmt = (v: unknown) => (v === null || v === undefined || v === "" ? "-" : typeof v === "boolean" ? (v ? "Ya" : "Tidak") : String(v));

// Bandingkan record lama vs baru, hasilnya ringkasan teks perubahan, mis.
// "Status: Tidak Hadir → Hadir; Shift: - → Pagi". Record baru (belum pernah
// tersimpan) dibandingkan dengan default "Tidak Hadir".
function describeChanges(before: any | null, after: any): string {
  const base = before || { status: "Tidak Hadir", shift: null, overtimeHours: 0, allowanceGiven: false, role: after.role };
  const fields: [string, string][] = [
    ["status", "Status"],
    ["shift", "Shift"],
    ["overtimeHours", "Overtime (jam)"],
    ["allowanceGiven", "Allowance"],
    ["role", "Posisi"],
  ];
  return fields
    .filter(([k]) => fmt(base[k]) !== fmt(after[k]))
    .map(([k, label]) => `${label}: ${fmt(base[k])} → ${fmt(after[k])}`)
    .join("; ");
}

// Upsert: kalau record buat (date, employeeId, project) itu udah ada -> update,
// kalau belum -> bikin baru. SATU employeeId + SATU tanggal sekarang BISA
// punya lebih dari satu baris kalau karyawan itu megang lebih dari satu
// proyek sekaligus - makanya kuncinya include project juga (dulu cuma
// date+employeeId, jadi absensi di proyek ke-2 bakal numpuk/nimpa punya
// proyek pertama). Sekalian dicatat ke AttendanceLog kalau ada yang berubah.
async function saveOne(body: any, changedBy: string) {
  const { date, employeeId, name, role, project, employeeType, status, shift, overtimeHours, allowanceGiven, dailyRate, standbyRate, overtimeRate } = body;
  const key = { date_employeeId_project: { date, employeeId, project } };

  const before = await prisma.attendanceRecord.findUnique({ where: key });
  const fields = { name, role, employeeType, status, shift, overtimeHours, allowanceGiven, dailyRate, standbyRate, overtimeRate, updatedBy: changedBy };
  const record = await prisma.attendanceRecord.upsert({
    where: key,
    update: fields,
    create: { date, employeeId, project, ...fields },
  });

  const changes = describeChanges(before, record);
  const log = changes
    ? await prisma.attendanceLog.create({ data: { date, employeeId, name: name || employeeId, project, changes, changedBy } })
    : null;
  return { record, log };
}

export async function upsertAttendance(req: AuthenticatedRequest, res: Response) {
  try {
    const { record, log } = await saveOne(req.body, actorName(req));
    broadcastChange("attendance", "updated", record, req);
    if (log) broadcastChange("attendance-log", "created", log, req);
    res.status(200).json(record);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Database error",
    });
  }
}

// Simpan banyak absensi sekaligus (dipakai checklist "pilih semua -> Hadir").
// Body: { records: [...] } - tiap item formatnya sama kayak POST / biasa.
export async function bulkUpsertAttendance(req: AuthenticatedRequest, res: Response) {
  try {
    const items: any[] = Array.isArray(req.body?.records) ? req.body.records : [];
    if (items.length === 0) {
      res.status(400).json({ error: "records kosong" });
      return;
    }
    const changedBy = actorName(req);
    const results = [];
    for (const item of items) {
      const { record, log } = await saveOne(item, changedBy);
      broadcastChange("attendance", "updated", record, req);
      if (log) broadcastChange("attendance-log", "created", log, req);
      results.push(record);
    }
    res.status(200).json(results);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Database error",
    });
  }
}

// Riwayat perubahan absensi satu tanggal + project, terbaru duluan.
export async function getAttendanceLogs(req: ScopedRequest, res: Response) {
  try {
    const { date, project } = req.query as { date?: string; project?: string };
    const scope = scopedWhere(scopeOf(req), { person: 'employeeId', project: 'project' });
    if (!scope) {
      res.json([]);
      return;
    }
    const data = await prisma.attendanceLog.findMany({
      where: { AND: [scope, { ...(date ? { date } : {}), ...(project ? { project } : {}) }] },
      orderBy: { createdAt: "desc" },
      take: 500,
    });
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Database error",
    });
  }
}

export async function deleteAttendance(req: Request, res: Response) {
  try {
    const { date, employeeId, project } = req.params;
    await prisma.attendanceRecord.delete({
      where: {
        date_employeeId_project: { date, employeeId, project },
      },
    });

    broadcastChange("attendance", "deleted", { date, employeeId, project }, req);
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
