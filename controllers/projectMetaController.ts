import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { broadcastChange } from "../lib/socket";

export async function getProjectMeta(req: Request, res: Response) {
  try {
    const data = await prisma.projectMeta.findMany();
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

// Upsert by projectName - satu baris per proyek, jadi kalau belum ada bikin
// baru, kalau udah ada update aja.
export async function upsertProjectMeta(req: Request, res: Response) {
  try {
    const { projectName, manager, divisi, status, dateStart, dateEnd, budget } = req.body;
    const entry = await prisma.projectMeta.upsert({
      where: { projectName },
      update: { manager, divisi, status, dateStart, dateEnd, budget },
      create: { projectName, manager, divisi, status, dateStart, dateEnd, budget },
    });
    broadcastChange("project-meta", "updated", entry, req);
    res.status(200).json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function deleteProjectMeta(req: Request, res: Response) {
  try {
    await prisma.projectMeta.delete({ where: { projectName: req.params.name } });
    broadcastChange("project-meta", "deleted", { projectName: req.params.name }, req);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Delete failed" });
  }
}