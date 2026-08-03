import { Request, Response } from "express";
import { prisma } from "../lib/prisma";

export async function getInsurance(req: Request, res: Response) {
  try {
    const data = await prisma.insuranceData.findMany();
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function createInsurance(req: Request, res: Response) {
  try {
    const entry = await prisma.insuranceData.create({ data: req.body });
    res.status(201).json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function updateInsurance(req: Request, res: Response) {
  try {
    const entry = await prisma.insuranceData.update({
      where: { employeeId: req.params.id },
      data: req.body,
    });
    res.json(entry);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Update failed" });
  }
}

export async function deleteInsurance(req: Request, res: Response) {
  try {
    await prisma.insuranceData.delete({ where: { employeeId: req.params.id } });
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Delete failed" });
  }
}