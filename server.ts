// .env WAJIB dimuat & divalidasi paling awal - kalau ada yang salah, server
// berhenti di sini dengan pesan jelas (lihat lib/env.ts).
import { env, IS_PRODUCTION, trustProxySetting } from "./lib/env";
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
import { initSocket } from './lib/socket';
import { apiLimiter } from './middleware/rateLimit';
import { securityHeaders, permissionsPolicy, cors } from './middleware/security';

// Catatan: hasil build (dist/server.cjs, PM2 / npm start) otomatis dianggap
// production walaupun NODE_ENV lupa diisi - diatur di lib/env.ts.

async function startServer() {
  const app = express();
  // Port dari .env (default 80), sudah divalidasi di lib/env.ts.
  const PORT = env.PORT;

  if (!IS_PRODUCTION) {
    console.warn('\n[PERINGATAN] Server jalan dalam MODE DEVELOPMENT (npm run dev).');
    console.warn('             JANGAN dipakai untuk server yang bisa diakses dari internet.');
    console.warn('             Untuk server kantor/production: npm run build lalu npm start (NODE_ENV=production).\n');
  }

  // IP pengunjung asli (dipakai pembatas percobaan login). Default: TIDAK
  // percaya header X-Forwarded-For sama sekali - benar untuk akses langsung /
  // port forwarding router. Kalau di belakang Nginx/Caddy/Cloudflare Tunnel di
  // mesin yang sama, isi TRUST_PROXY=loopback. Lihat .env.example.
  app.set('trust proxy', trustProxySetting());

  // Jangan kasih tahu ke pengunjung kalau server ini pakai Express.
  app.disable('x-powered-by');

  // Header keamanan (helmet: CSP, X-Frame-Options, nosniff, dll) untuk semua
  // respons. Lihat middleware/security.ts.
  app.use(securityHeaders());
  app.use(permissionsPolicy);

  // CORS hanya untuk origin di ALLOWED_ORIGINS (default: tidak ada - frontend
  // disajikan server ini sendiri, jadi memang nggak butuh CORS).
  app.use('/api', cors);

  // Batas ukuran body: 15 MB KHUSUS Sanksi (kirim foto lampiran yang sudah
  // dikompres), sisanya 1 MB - biar server nggak gampang dibanjiri request
  // raksasa. Parser Sanksi harus dipasang SEBELUM parser umum.
  app.use("/api/sanctions", express.json({ limit: "15mb" }));
  app.use(express.json({ limit: "1mb" }));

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

  // Batas frekuensi umum untuk seluruh API (login, email, dll punya batas
  // sendiri yang lebih ketat di routes/auth.ts).
  app.use('/api', apiLimiter);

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

  // Endpoint API yang nggak ada -> JSON 404 (bukan halaman HTML SPA).
  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'Endpoint tidak ditemukan' });
  });

  // Penangan error terakhir. Detail error (stack trace, pesan database) cuma
  // dicatat di log server - client hanya dapat pesan umum.
  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) return next(err);
    if (err?.type === 'entity.too.large') {
      res.status(413).json({ error: 'Data yang dikirim terlalu besar' });
      return;
    }
    if (err?.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Format JSON tidak valid' });
      return;
    }
    console.error(`[error] ${req.method} ${req.originalUrl}:`, err);
    res.status(500).json({ error: 'Terjadi kesalahan di server' });
  });

  // Vite middleware for development
  if (!IS_PRODUCTION) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    // Semua URL lain (/dashboard, /manpower, ...) -> index.html (SPA).
    // Catatan: Express 4 pakai '*' (sintaks '*all' itu Express 5 dan di sini
    // cuma cocok untuk URL yang berakhiran "all").
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Socket.IO butuh nempel ke HTTP server mentah (bukan langsung ke Express
  // app) - REST API tetap jalan persis sama seperti sebelumnya, cuma sekarang
  // dibungkus http.createServer() biar Socket.IO bisa numpang di port yang sama.
  const httpServer = http.createServer(app);
  initSocket(httpServer);
  const HOST = env.HOST || (IS_PRODUCTION ? '0.0.0.0' : '127.0.0.1');

  httpServer.listen(PORT, HOST, () => {
    console.log(`Server running on http://${HOST}:${PORT}`);
    console.log(`Socket.IO realtime aktif di port yang sama.`);
  });
}

startServer();