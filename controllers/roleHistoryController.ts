import { Request, Response } from "express";
import { prisma } from "../lib/prisma";

export async function getRoleHistory(req: Request, res: Response) {
  try {
    const data = await prisma.roleHistoryEntry.findMany();
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function createRoleHistory(req: Request, res: Response) {
  try {
    const entry = await prisma.roleHistoryEntry.create({ data: req.body });
    res.status(201).json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function updateRoleHistory(req: Request, res: Response) {
  try {
    const entry = await prisma.roleHistoryEntry.update({
      where: { entryId: req.params.id },
      data: req.body,
    });
    res.json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Update failed" });
  }
}

export async function deleteRoleHistory(req: Request, res: Response) {
  try {
    await prisma.roleHistoryEntry.delete({ where: { entryId: req.params.id } });
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Delete failed" });
  }
}