import { Request, Response } from "express";
import { prisma } from "../lib/prisma";

export async function getInvoices(req: Request, res: Response) {
  try {
    const data = await prisma.invoice.findMany();
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Database error",
    });
  }
}

export async function createInvoice(req: Request, res: Response) {
  try {
    const data = req.body;

    const invoice = await prisma.invoice.create({
      data,
    });

    res.status(201).json(invoice);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Database error",
    });
  }
}

export async function updateInvoice(req: Request, res: Response) {
  try {
    const invoice = await prisma.invoice.update({
      where: {
        invoiceId: req.params.id,
      },
      data: req.body,
    });

    res.json(invoice);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Update failed",
    });
  }
}

export async function deleteInvoice(req: Request, res: Response) {
  try {
    await prisma.invoice.delete({
      where: {
        invoiceId: req.params.id,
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