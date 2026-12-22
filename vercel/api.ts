// ============================================================================
// ADAPTER VERCEL - API Express yang sama dengan server.ts, tapi dalam bentuk
// serverless function (tanpa app.listen, tanpa Vite, tanpa Socket.IO).
//
// server.ts TIDAK diubah dan tetap dipakai untuk server kantor / PM2
// (npm run dev, npm start). File ini hanya dipakai oleh build Vercel
// (scripts/vercel-build.mjs).
//
// PENTING: kalau menambah route di server.ts, tambahkan juga di sini.
// Build Vercel sengaja GAGAL kalau daftar route keduanya beda.
// ============================================================================
import { trustProxySetting } from "../lib/env";
import express from "express";
import manpowerRoutes from "../routes/manpower";
import employeeRoutes from "../routes/employee";
import attendanceRoutes from "../routes/attendance";
import warningLetterRoutes from "../routes/warningLetter";
import sanctionRoutes from "../routes/sanction";
import invoiceRoutes from "../routes/invoice";
import paklaringRoutes from "../routes/paklaring";
import fitToWorkRoutes from "../routes/fitToWork";
import roleHistoryRoutes from "../routes/roleHistory";
import projectPlacementRoutes from "../routes/projectPlacement";
import salaryHistoryRoutes from "../routes/salaryHistory";
import kpiRoutes from "../routes/kpi";
import insuranceRoutes from "../routes/insurance";
import recruitmentRoutes from "../routes/recruitment";
import rateHistoryRoutes from "../routes/rateHistory";
import projectMetaRoutes from "../routes/projectMeta";
import referenceListRoutes from "../routes/referenceList";
import quotationRoutes from "../routes/quotation";
import authRoutes from "../routes/auth";
import userRoutes from "../routes/user";
import rbacRoutes from "../routes/rbac";
import certificationRoutes from "../routes/certification";
import { apiLimiter } from "../middleware/rateLimit";
import { securityHeaders, permissionsPolicy, cors } from "../middleware/security";

const app = express();

// Di Vercel, IP asli pengunjung ada di X-Forwarded-For yang DITIMPA oleh
// Vercel sendiri (tidak bisa dipalsukan pengunjung) -> isi TRUST_PROXY=1 di
// Environment Variables Vercel. Tanpa itu semua pengunjung terlihat satu IP
// dan pembatas percobaan login berlaku untuk semua orang sekaligus.
app.set("trust proxy", trustProxySetting());
app.disable("x-powered-by");

app.use(securityHeaders());
app.use(permissionsPolicy);
app.use("/api", cors);

// Catatan: Vercel membatasi body request maks 4,5 MB, jadi lampiran Sanksi
// di atas itu ditolak Vercel sebelum sampai ke sini.
app.use("/api/sanctions", express.json({ limit: "15mb" }));
app.use(express.json({ limit: "1mb" }));

app.use("/api", apiLimiter);

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/manpower", manpowerRoutes);
app.use("/api/employees", employeeRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/warning-letters", warningLetterRoutes);
app.use("/api/sanctions", sanctionRoutes);
app.use("/api/invoices", invoiceRoutes);
app.use("/api/paklaring", paklaringRoutes);
app.use("/api/fit-to-work", fitToWorkRoutes);
app.use("/api/role-history", roleHistoryRoutes);
app.use("/api/project-placements", projectPlacementRoutes);
app.use("/api/salary-history", salaryHistoryRoutes);
app.use("/api/kpi", kpiRoutes);
app.use("/api/insurance", insuranceRoutes);
app.use("/api/recruitment", recruitmentRoutes);
app.use("/api/rate-history", rateHistoryRoutes);
app.use("/api/project-meta", projectMetaRoutes);
app.use("/api/reference-list", referenceListRoutes);
app.use("/api/quotations", quotationRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/rbac", rbacRoutes);
app.use("/api/certifications", certificationRoutes);

// Selain itu (termasuk /socket.io - realtime tidak tersedia di Vercel) -> 404 JSON.
app.use((_req, res) => {
  res.status(404).json({ error: "Endpoint tidak ditemukan" });
});

app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (res.headersSent) return next(err);
  if (err?.type === "entity.too.large") {
    res.status(413).json({ error: "Data yang dikirim terlalu besar" });
    return;
  }
  if (err?.type === "entity.parse.failed") {
    res.status(400).json({ error: "Format JSON tidak valid" });
    return;
  }
  console.error(`[error] ${req.method} ${req.originalUrl}:`, err);
  res.status(500).json({ error: "Terjadi kesalahan di server" });
});

export default app;
