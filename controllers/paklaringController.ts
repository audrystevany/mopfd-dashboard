import { Request, Response } from "express";
import { prisma } from "../lib/prisma";

export async function getPaklaring(req: Request, res: Response) {
  try {
    const data = await prisma.paklaring.findMany();
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Database error",
    });
  }
}

export async function createPaklaring(req: Request, res: Response) {
  try {
    const data = req.body;

    const surat = await prisma.paklaring.create({
      data,
    });

    res.status(201).json(surat);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Database error",
    });
  }
}

export async function updatePaklaring(req: Request, res: Response) {
  try {
    const surat = await prisma.paklaring.update({
      where: {
        suratId: req.params.id,
      },
      data: req.body,
    });

    res.json(surat);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Update failed",
    });
  }
}

export async function deletePaklaring(req: Request, res: Response) {
  try {
    await prisma.paklaring.delete({
      where: {
        suratId: req.params.id,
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