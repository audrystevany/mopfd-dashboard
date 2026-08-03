import { Request, Response } from "express";
import { prisma } from "../lib/prisma";

export async function getProjectPlacements(req: Request, res: Response) {
  try {
    const data = await prisma.projectPlacementEntry.findMany();
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function createProjectPlacement(req: Request, res: Response) {
  try {
    const entry = await prisma.projectPlacementEntry.create({ data: req.body });
    res.status(201).json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function updateProjectPlacement(req: Request, res: Response) {
  try {
    const entry = await prisma.projectPlacementEntry.update({
      where: { entryId: req.params.id },
      data: req.body,
    });
    res.json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Update failed" });
  }
}

export async function deleteProjectPlacement(req: Request, res: Response) {
  try {
    await prisma.projectPlacementEntry.delete({ where: { entryId: req.params.id } });
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Delete failed" });
  }
}