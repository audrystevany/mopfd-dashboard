// ============================================================================
// Konfigurasi PM2 untuk PRODUCTION (server kantor).
//
// Menjalankan HASIL BUILD (dist/server.cjs) dengan NODE_ENV=production -
// BUKAN `npm run dev` / Vite dev server.
//
// Pakai (dari folder project, setelah `npm run build`):
//   pm2 start ecosystem.config.cjs
//   pm2 save
// Lihat log: pm2 logs mopfd
//
// File .cjs (bukan .js) karena package.json memakai "type": "module".
// Rahasia (password database, JWT_SECRET, SMTP) TETAP di file .env - jangan
// ditulis di sini, karena file ini ikut ke Git.
// ============================================================================
module.exports = {
  apps: [
    {
      name: "mopfd",
      script: "dist/server.cjs",
      cwd: __dirname,
      // WAJIB 1 instance: koneksi realtime (Socket.IO) & pembatas percobaan
      // login disimpan di memori proses, jadi tidak boleh dipecah ke banyak
      // proses (cluster).
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      max_restarts: 10,
      restart_delay: 5000,
      max_memory_restart: "1G",
      env: {
        NODE_ENV: "production",
      },
      out_file: "logs/mopfd-out.log",
      error_file: "logs/mopfd-error.log",
      time: true,
    },
  ],
};
