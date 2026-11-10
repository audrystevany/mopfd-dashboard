import manpowerRoutes from "./routes/manpower";
import employeeRoutes from "./routes/employee";
import attendanceRoutes from "./routes/attendance";
import warningLetterRoutes from "./routes/warningLetter";
import sanctionRoutes from "./routes/sanction";
import invoiceRoutes from "./routes/invoice";
import paklaringRoutes from "./routes/paklaring";
import fitToWorkRoutes from "./routes/fitToWork";
import roleHistoryRoutes from "./routes/roleHistory";
import projectPlacementRoutes from "./routes/projectPlacement";
import salaryHistoryRoutes from "./routes/salaryHistory";
import kpiRoutes from "./routes/kpi";
import insuranceRoutes from "./routes/insurance";
import recruitmentRoutes from "./routes/recruitment";
import rateHistoryRoutes from "./routes/rateHistory";
import projectMetaRoutes from "./routes/projectMeta";
import referenceListRoutes from "./routes/referenceList";
import quotationRoutes from "./routes/quotation";
import authRoutes from "./routes/auth";
import userRoutes from "./routes/user";
import rbacRoutes from "./routes/rbac";
import certificationRoutes from "./routes/certification";
import express from 'express';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { createClient } from '@supabase/supabase-js';
import { initSocket } from './lib/socket';

// Setup Supabase (opsional jika butuh validasi token dari backend)
const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

async function startServer() {
  const app = express();
  const PORT = 80;

  // Limit dinaikkan dari default 100kb: Sanksi mengirim foto lampiran
  // (sudah dikompres di browser) di dalam body JSON.
  app.use(express.json({ limit: "15mb" }));

  // CATATAN KEAMANAN:
  // Middleware RBAC berbasis header 'x-user-role' SUDAH DIHAPUS. Header itu
  // dikirim dari browser sehingga siapa pun bisa memalsukannya (cukup kirim
  // 'x-user-role: Super Admin' lewat curl/Postman/Burp) - artinya bukan
  // pengaman sama sekali.
  //
  // Otorisasi sekarang HANYA lewat middleware/authMiddleware.ts, yang:
  //   1. memverifikasi tanda tangan JWT, lalu
  //   2. mengambil ulang data user (termasuk role) DARI DATABASE.
  // Jadi role tidak pernah dipercaya dari sisi client.

  // API Routes
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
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

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Socket.IO butuh nempel ke HTTP server mentah (bukan langsung ke Express
  // app) - REST API tetap jalan persis sama seperti sebelumnya, cuma sekarang
  // dibungkus http.createServer() biar Socket.IO bisa numpang di port yang sama.
  const httpServer = http.createServer(app);
  initSocket(httpServer);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
    console.log(`Socket.IO realtime aktif di port yang sama.`);
  });
}

startServer();