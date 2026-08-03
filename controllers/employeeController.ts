import { Request, Response } from "express";
import { prisma } from "../lib/prisma";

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
      data: req.body,
    });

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