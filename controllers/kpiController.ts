import { Request, Response } from "express";
import { prisma } from "../lib/prisma";

export async function getKpi(req: Request, res: Response) {
  try {
    const data = await prisma.kpiData.findMany();
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function createKpi(req: Request, res: Response) {
  try {
    const entry = await prisma.kpiData.create({ data: req.body });
    res.status(201).json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function updateKpi(req: Request, res: Response) {
  try {
    const entry = await prisma.kpiData.update({
      where: { kpiId: req.params.id },
      data: req.body,
    });
    res.json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Update failed" });
  }
}

export async function deleteKpi(req: Request, res: Response) {
  try {
    await prisma.kpiData.delete({ where: { kpiId: req.params.id } });
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Delete failed" });
  }
}