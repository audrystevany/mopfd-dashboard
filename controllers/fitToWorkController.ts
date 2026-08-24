import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { broadcastChange } from "../lib/socket";


// Hanya field di daftar ini yang boleh masuk ke database. Field lain di body
// request DIABAIKAN - ini mencegah mass assignment, yaitu penyerang menyelipkan
// kolom sensitif (mis. id, createdAt, atau kolom keamanan) lewat body.
const FIELD_DIIZINKAN = ["entryId", "employeeId", "date", "items", "notes", "checkedBy", "isFit"] as const;

function saring(body: any) {
  const bersih: any = {};
  for (const k of FIELD_DIIZINKAN) {
    if (body?.[k] !== undefined) bersih[k] = body[k];
  }
  return bersih;
}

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

    broadcastChange("fit-to-work", "created", entry, req);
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
      data: saring(req.body),
    });

    broadcastChange("fit-to-work", "updated", entry, req);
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

    broadcastChange("fit-to-work", "deleted", { id: req.params.id }, req);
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