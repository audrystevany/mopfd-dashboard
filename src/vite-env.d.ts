/// <reference types="vite/client" />

// File ini ngasih tau TypeScript soal tipe-tipe bawaan Vite, termasuk cara
// nangani impor aset seperti `import "./index.css"`, gambar, SVG, dll.
// Tanpa file ini, TypeScript ngeluh "Cannot find module ... './index.css'"
// padahal Vite sendiri nggak masalah dan aplikasinya tetap jalan normal.