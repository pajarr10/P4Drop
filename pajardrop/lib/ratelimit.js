// lib/ratelimit.js
// Rate limit per client per menit, dihitung atomic di Postgres
// (fungsi hit_rate_limit) sehingga konsisten di semua instance serverless.

const cfg = require("./config");
const { rpc } = require("./supabase");

const LIMIT = cfg.rateLimitPerMinute;

function getClientKey(req) {
  const fwd = req.headers["x-forwarded-for"];
  const ip = (fwd ? fwd.split(",")[0] : req.socket && req.socket.remoteAddress) || "unknown";
  return ip.trim().replace(/[^a-zA-Z0-9.:_-]/g, "_");
}

async function checkRateLimit(req) {
  try {
    const client = getClientKey(req);
    const bucket = Math.floor(Date.now() / 60000);
    const current = Number(await rpc("hit_rate_limit", { p_client: client, p_bucket: bucket })) || 0;
    return {
      allowed: current <= LIMIT,
      remaining: Math.max(0, LIMIT - current),
      limit: LIMIT,
    };
  } catch (err) {
    // Fail-open: kalau pengecekan gagal, jangan blokir semua upload.
    return { allowed: true, remaining: LIMIT, limit: LIMIT };
  }
}

module.exports = { checkRateLimit, getClientKey, LIMIT };
