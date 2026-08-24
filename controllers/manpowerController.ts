import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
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

export async function getManpower(req: Request, res: Response) {
  try {
    const data = await prisma.manpower.findMany();

    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Database error",
    });
  }
}

export async function createManpower(req: Request, res: Response) {
  try {
    const data = req.body;

    const manpower = await prisma.manpower.create({
      data,
    });

    broadcastChange("manpower", "created", manpower, req);
    res.status(201).json(manpower);
  } catch (err) {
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