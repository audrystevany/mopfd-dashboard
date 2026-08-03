import { Request, Response } from "express";
import { prisma } from "../lib/prisma";

export async function getSalaryHistory(req: Request, res: Response) {
  try {
    const data = await prisma.salaryHistoryEntry.findMany();
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function createSalaryHistory(req: Request, res: Response) {
  try {
    const entry = await prisma.salaryHistoryEntry.create({ data: req.body });
    res.status(201).json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function updateSalaryHistory(req: Request, res: Response) {
  try {
    const entry = await prisma.salaryHistoryEntry.update({
      where: { entryId: req.params.id },
      data: req.body,
    });
    res.json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Update failed" });
  }
}

export async function deleteSalaryHistory(req: Request, res: Response) {
  try {
    await prisma.salaryHistoryEntry.delete({ where: { entryId: req.params.id } });
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Delete failed" });
  }
}