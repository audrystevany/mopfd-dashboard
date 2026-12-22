// Titik masuk serverless function Vercel (dibundel oleh scripts/vercel-build.mjs).
// Vercel memanggil module.exports(req, res) - aplikasi Express memang fungsi
// (req, res), jadi cukup diekspor langsung.
module.exports = require("./api.ts").default;
