import { Request, Response } from "express";
import { prisma } from "../lib/prisma";

export async function getWarningLetters(req: Request, res: Response) {
  try {
    const data = await prisma.warningLetter.findMany();
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Database error",
    });
  }
}

export async function createWarningLetter(req: Request, res: Response) {
  try {
    const data = req.body;

    const letter = await prisma.warningLetter.create({
      data,
    });

    res.status(201).json(letter);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Database error",
    });
  }
}

export async function updateWarningLetter(req: Request, res: Response) {
  try {
    const letter = await prisma.warningLetter.update({
      where: {
        letterId: req.params.id,
      },
      data: req.body,
    });

    res.json(letter);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Update failed",
    });
  }
}

export async function deleteWarningLetter(req: Request, res: Response) {
  try {
    await prisma.warningLetter.delete({
      where: {
        letterId: req.params.id,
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