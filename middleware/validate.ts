import { Request, Response, NextFunction } from "express";
import { z, ZodType } from "zod";

// ============================================================================
// Validasi input pakai zod. Field yang tidak dikenal DITOLAK (schema dibuat
// strict), tipe/panjang/format dicek, dan hasil parse (yang sudah dibersihkan)
// menggantikan req.body / req.params / req.query.
//
//   validate(schemaBody)                      -> cek body saja
//   validate({ body, params, query })         -> cek beberapa bagian
// ============================================================================

type Parts = { body?: ZodType; params?: ZodType; query?: ZodType };

function isZod(x: unknown): x is ZodType {
  return !!x && typeof (x as any).safeParse === "function";
}

function formatIssues(err: z.ZodError) {
  return err.issues.slice(0, 20).map((i) => ({
    field: i.path.join(".") || "(body)",
    message: i.code === "unrecognized_keys" ? `field tidak dikenal: ${(i as any).keys?.join(", ")}` : i.message,
  }));
}

export const validate = (schemaOrParts: ZodType | Parts) => {
  const parts: Parts = isZod(schemaOrParts) ? { body: schemaOrParts } : schemaOrParts;
  return (req: Request, res: Response, next: NextFunction) => {
    for (const key of ["params", "query", "body"] as const) {
      const schema = parts[key];
      if (!schema) continue;
      const result = schema.safeParse(req[key] ?? {});
      if (!result.success) {
        res.status(400).json({ error: "Input tidak valid", details: formatIssues(result.error) });
        return;
      }
      if (key === "query") {
        // req.query cuma getter di Express 5; di Express 4 aman ditimpa,
        // tapi disimpan juga di res.locals biar konsisten.
        res.locals.query = result.data;
        try {
          Object.defineProperty(req, "query", { value: result.data, writable: true, configurable: true });
        } catch {
          /* abaikan */
        }
      } else {
        (req as any)[key] = result.data;
      }
    }
    next();
  };
};
