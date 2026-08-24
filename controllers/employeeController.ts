import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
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

export async function getEmployees(req: Request, res: Response) {
  try {
    const data = await prisma.employee.findMany();
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Database error",
    });
  }
}

export async function createEmployee(req: Request, res: Response) {
  try {
    const data = req.body;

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