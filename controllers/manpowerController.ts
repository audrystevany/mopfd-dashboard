import { Request, Response } from "express";
import { prisma } from "../lib/prisma";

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
      data: req.body,
    });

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