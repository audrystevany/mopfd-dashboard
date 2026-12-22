// ============================================================================
// Build khusus Vercel (dipanggil dari vercel.json). Menghasilkan folder
// .vercel/output sesuai "Vercel Build Output API v3":
//
//   .vercel/output/static/          -> hasil vite build (frontend)
//   .vercel/output/functions/api.func/  -> seluruh API Express (1 function)
//   .vercel/output/config.json      -> aturan URL:
//        /api/*   -> function
//        file ada -> file statis
//        lainnya  -> index.html (SPA: /manpower, /payroll, ... tidak 404)
//
// Build biasa (npm run build -> dist/ untuk server kantor) TIDAK terpengaruh.
// ============================================================================
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const out = path.join(root, ".vercel", "output");
const fnDir = path.join(out, "functions", "api.func");
const run = (cmd) => execSync(cmd, { stdio: "inherit", cwd: root });

// --- 1. Daftar route vercel/api.ts harus sama persis dengan server.ts --------
const routesOf = (file) =>
  [...fs.readFileSync(path.join(root, file), "utf8").matchAll(/app\.use\(\s*["'](\/api\/[^"']+)["']\s*,\s*(\w+Routes)\s*\)/g)]
    .map((m) => `${m[1]} -> ${m[2]}`)
    .sort();
const a = routesOf("server.ts");
const b = routesOf("vercel/api.ts");
const kurang = a.filter((r) => !b.includes(r));
const lebih = b.filter((r) => !a.includes(r));
if (kurang.length || lebih.length) {
  console.error("\n[vercel-build] Daftar route vercel/api.ts BEDA dengan server.ts:");
  kurang.forEach((r) => console.error("  belum ada di vercel/api.ts : " + r));
  lebih.forEach((r) => console.error("  tidak ada di server.ts     : " + r));
  console.error("Samakan dulu, lalu deploy ulang.\n");
  process.exit(1);
}
console.log(`[vercel-build] ${a.length} route cocok dengan server.ts`);

// --- 2. Bersihkan output lama -----------------------------------------------
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(fnDir, { recursive: true });

// --- 3. Frontend (selalu mode production, lihat scripts/vite-build.mjs) -----
run("node scripts/vite-build.mjs");
fs.cpSync(path.join(root, "dist"), path.join(out, "static"), { recursive: true });

// --- 4. API: bundel jadi 1 file. Prisma Client tidak bisa dibundel (punya
//        file engine native), jadi disalin utuh ke node_modules function. ----
run(
  [
    "npx esbuild vercel/entry.cjs",
    "--bundle --platform=node --target=node22 --format=cjs",
    "--outfile=.vercel/output/functions/api.func/index.cjs",
    "--external:@prisma/client --external:.prisma/client",
    // dependensi opsional ws/socket.io (dibungkus try/catch di library-nya)
    "--external:bufferutil --external:utf-8-validate",
    "--log-level=warning",
  ].join(" ")
);

const copyPkg = (rel) => {
  const src = path.join(root, "node_modules", rel);
  if (!fs.existsSync(src)) {
    console.error(`[vercel-build] node_modules/${rel} tidak ada - jalankan prisma generate dulu.`);
    process.exit(1);
  }
  fs.cpSync(src, path.join(fnDir, "node_modules", rel), {
    recursive: true,
    // file sisa rename engine yang gagal (Windows) tidak perlu ikut
    filter: (p) => !/\.tmp\d+$/.test(p),
  });
};
copyPkg("@prisma/client");
copyPkg(".prisma/client");

fs.writeFileSync(
  path.join(fnDir, ".vc-config.json"),
  JSON.stringify({ runtime: "nodejs22.x", handler: "index.cjs", launcherType: "Nodejs", shouldAddHelpers: false, maxDuration: 30 }, null, 2)
);

// --- 5. Aturan URL + header keamanan untuk file statis ----------------------
// (Respons API sudah diberi header oleh helmet di middleware/security.ts.)
const csp = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const config = {
  version: 3,
  routes: [
    {
      src: "^/(?!api(?:/|$)).*",
      headers: {
        "Content-Security-Policy": csp,
        "Strict-Transport-Security": "max-age=31536000",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "same-origin",
        "Cross-Origin-Opener-Policy": "same-origin",
        "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
      },
      continue: true,
    },
    { src: "^/assets/.*", headers: { "Cache-Control": "public, max-age=31536000, immutable" }, continue: true },
    // API & socket.io -> function Express (socket.io dijawab 404: realtime
    // tidak tersedia di serverless).
    { src: "^/(api|socket\\.io)(?:/.*)?$", dest: "/api" },
    { handle: "filesystem" },
    // SPA: semua URL lain -> index.html
    { src: "^/.*", dest: "/index.html" },
  ],
};
fs.writeFileSync(path.join(out, "config.json"), JSON.stringify(config, null, 2));

console.log("[vercel-build] selesai -> .vercel/output");
