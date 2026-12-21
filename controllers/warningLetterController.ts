import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { scopeOf, scopedWhere, sendScoped, type ScopedRequest } from "../lib/access";
import { broadcastChange } from "../lib/socket";


// Hanya field di daftar ini yang boleh masuk ke database. Field lain di body
// request DIABAIKAN - ini mencegah mass assignment, yaitu penyerang menyelipkan
// kolom sensitif (mis. id, createdAt, atau kolom keamanan) lewat body.
const FIELD_DIIZINKAN = ["letterId", "employeeId", "employeeName", "project", "role", "type", "dateIssued", "reason", "status", "notes", "authorizedBy"] as const;

function saring(body: any) {
  const bersih: any = {};
  for (const k of FIELD_DIIZINKAN) {
    if (body?.[k] !== undefined) bersih[k] = body[k];
  }
  return bersih;
}

export async function getWarningLetters(req: ScopedRequest, res: Response) {
  try {
    // Disaring sesuai cakupan peran (lib/access.ts): PM = proyeknya, Staff = dirinya.
    const where = scopedWhere(scopeOf(req), { person: 'employeeId', project: 'project' });
    if (!where) {
      res.json([]);
      return;
    }
    const data = await prisma.warningLetter.findMany({ where });
    sendScoped(req, res, "warning-letter", data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
}

export async function createWarningLetter(req: Request, res: Response) {
  try {
    // Cuma field di FIELD_DIIZINKAN yang disimpan - sisa isi body diabaikan.
    const data = saring(req.body);

    const letter = await prisma.warningLetter.create({
      data,
    });

    broadcastChange("warning-letter", "created", letter, req);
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
      data: saring(req.body),
    });

    broadcastChange("warning-letter", "updated", letter, req);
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

    broadcastChange("warning-letter", "deleted", { id: req.params.id }, req);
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