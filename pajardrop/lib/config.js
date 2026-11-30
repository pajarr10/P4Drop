// lib/config.js
// Config terpusat. Sumber utama: public/img/conping.js.
// Environment variable (kalau diset di Vercel) hanya menimpa sebagai opsi.
const conping = require("../public/img/conping.js");

function num(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

module.exports = {
  supabaseUrl: String(process.env.SUPABASE_URL || conping.SUPABASE_URL || "").replace(/\/+$/, ""),
  supabaseKey: process.env.SUPABASE_KEY || conping.SUPABASE_KEY || "",
  bucket: process.env.SUPABASE_BUCKET || conping.SUPABASE_BUCKET || "pajardrop",
  adminSecret: process.env.ADMIN_SECRET || conping.ADMIN_SECRET || "",
  maxMediaMb: num(process.env.MAX_MEDIA_MB, num(conping.MAX_MEDIA_MB, 200)),
  maxFileMb: num(process.env.MAX_FILE_MB, num(conping.MAX_FILE_MB, 1024)),
  rateLimitPerMinute: num(process.env.RATE_LIMIT_PER_MINUTE, num(conping.RATE_LIMIT_PER_MINUTE, 100)),
};
