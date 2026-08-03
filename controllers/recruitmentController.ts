import { Request, Response } from "express";
import { prisma } from "../lib/prisma";

export async function getRecruitment(req: Request, res: Response) {
  try {
    const data = await prisma.projectRecruitment.findMany();
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function createRecruitment(req: Request, res: Response) {
  try {
    const entry = await prisma.projectRecruitment.create({ data: req.body });
    res.status(201).json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function updateRecruitment(req: Request, res: Response) {
  try {
    const entry = await prisma.projectRecruitment.update({
      where: { reqId: req.params.id },
      data: req.body,
    });
    res.json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Update failed" });
  }
}

export async function deleteRecruitment(req: Request, res: Response) {
  try {
    await prisma.projectRecruitment.delete({ where: { reqId: req.params.id } });
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Delete failed" });
  }
}