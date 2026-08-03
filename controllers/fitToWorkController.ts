import { Request, Response } from "express";
import { prisma } from "../lib/prisma";

export async function getFitToWork(req: Request, res: Response) {
  try {
    const data = await prisma.fitToWorkEntry.findMany();
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Database error",
    });
  }
}

export async function createFitToWork(req: Request, res: Response) {
  try {
    const data = req.body;

    const entry = await prisma.fitToWorkEntry.create({
      data,
    });

    res.status(201).json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Database error",
    });
  }
}

export async function updateFitToWork(req: Request, res: Response) {
  try {
    const entry = await prisma.fitToWorkEntry.update({
      where: {
        entryId: req.params.id,
      },
      data: req.body,
    });

    res.json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Update failed",
    });
  }
}

export async function deleteFitToWork(req: Request, res: Response) {
  try {
    await prisma.fitToWorkEntry.delete({
      where: {
        entryId: req.params.id,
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