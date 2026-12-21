// Build frontend SELALU dalam mode production, apa pun isi .env.
//
// Kenapa perlu: .env laptop berisi NODE_ENV=development (untuk server dev).
// Vite ikut membaca baris itu saat `vite build` dan menghasilkan bundle mode
// DEV - React versi development (lambat, path file sumber ikut terbawa) dan
// import.meta.env.DEV = true, sehingga fitur khusus dev seperti dropdown
// "Lihat sebagai" ikut muncul di production.
//
// NODE_ENV harus di-set SEBELUM Vite start (Vite mengeceknya sebelum membaca
// vite.config.ts), makanya lewat skrip ini, bukan di config.
process.env.NODE_ENV = "production";

const { build } = await import("vite");
await build({ mode: "production" });
