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

// Upsert: kalau record buat (date, employeeId) itu udah ada -> update, kalau
// belum -> bikin baru. Ini sengaja SATU endpoint aja, soalnya di frontend
// pola pemakaiannya emang selalu "cek ada apa nggak, terus set nilainya",
// jadi upsert paling pas.
export async function upsertAttendance(req: Request, res: Response) {
  try {
    const { date, employeeId, name, role, project, employeeType, status, shift, overtimeHours, allowanceGiven, dailyRate, standbyRate, overtimeRate } = req.body;

    const record = await prisma.attendanceRecord.upsert({
      where: {
        date_employeeId: { date, employeeId },
      },
      update: {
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
    const { date, employeeId } = req.params;
    await prisma.attendanceRecord.delete({
      where: {
        date_employeeId: { date, employeeId },
      },
    });

    broadcastChange("attendance", "deleted", { date, employeeId }, req);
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