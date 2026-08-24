import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { broadcastChange } from "../lib/socket";

export async function getAttendance(req: Request, res: Response) {
  try {
    const data = await prisma.attendanceRecord.findMany();
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Database error",
    });
  }
}

// Upsert: kalau record buat (date, employeeId, project) itu udah ada -> update,
// kalau belum -> bikin baru. SATU employeeId + SATU tanggal sekarang BISA
// punya lebih dari satu baris kalau karyawan itu megang lebih dari satu
// proyek sekaligus - makanya kuncinya include project juga (dulu cuma
// date+employeeId, jadi absensi di proyek ke-2 bakal numpuk/nimpa punya
// proyek pertama).
export async function upsertAttendance(req: Request, res: Response) {
  try {
    const { date, employeeId, name, role, project, employeeType, status, shift, overtimeHours, allowanceGiven, dailyRate, standbyRate, overtimeRate } = req.body;

    const record = await prisma.attendanceRecord.upsert({
      where: {
        date_employeeId_project: { date, employeeId, project },
      },
      update: {
        name,
        role,
        employeeType,
        status,
        shift,
        overtimeHours,
        allowanceGiven,
        dailyRate,
        standbyRate,
        overtimeRate,
      },
      create: {
        date,
        employeeId,
        name,
        role,
        project,
        employeeType,
        status,
        shift,
        overtimeHours,
        allowanceGiven,
        dailyRate,
        standbyRate,
        overtimeRate,
      },
    });

    broadcastChange("attendance", "updated", record, req);
    res.status(200).json(record);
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