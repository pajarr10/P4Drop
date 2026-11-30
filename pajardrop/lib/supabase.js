// lib/supabase.js
// Client Supabase minimal berbasis fetch (PostgREST + Storage REST + RPC).
// Tanpa dependency tambahan.
const cfg = require("./config");

function headers(extra) {
  return Object.assign(
    { apikey: cfg.supabaseKey, Authorization: `Bearer ${cfg.supabaseKey}` },
    extra || {}
  );
}

async function parse(res) {
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch (err) {
    body = text;
  }
  if (!res.ok) {
    const msg = (body && (body.message || body.error)) || res.statusText || "Supabase error";
    const e = new Error(`Supabase ${res.status}: ${msg}`);
    e.status = res.status;
    throw e;
  }
  return body;
}

// ---- Database (PostgREST) ----
function qs(params) {
  const p = new URLSearchParams();
  Object.keys(params || {}).forEach((k) => p.append(k, params[k]));
  const s = p.toString();
  return s ? `?${s}` : "";
}

async function dbSelect(table, params) {
  const res = await fetch(`${cfg.supabaseUrl}/rest/v1/${table}${qs(params)}`, {
    headers: headers(),
    cache: "no-store",
  });
  return parse(res);
}

async function dbInsert(table, row, { upsert = false } = {}) {
  const res = await fetch(`${cfg.supabaseUrl}/rest/v1/${table}`, {
    method: "POST",
    headers: headers({
      "Content-Type": "application/json",
      Prefer: upsert ? "resolution=merge-duplicates,return=minimal" : "return=minimal",
    }),
    body: JSON.stringify(row),
  });
  return parse(res);
}

async function dbUpdate(table, match, patch) {
  const res = await fetch(`${cfg.supabaseUrl}/rest/v1/${table}${qs(match)}`, {
    method: "PATCH",
    headers: headers({ "Content-Type": "application/json", Prefer: "return=minimal" }),
    body: JSON.stringify(patch),
  });
  return parse(res);
}

async function dbDelete(table, match) {
  const res = await fetch(`${cfg.supabaseUrl}/rest/v1/${table}${qs(match)}`, {
    method: "DELETE",
    headers: headers({ Prefer: "return=minimal" }),
  });
  return parse(res);
}

async function rpc(fn, args) {
  const res = await fetch(`${cfg.supabaseUrl}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: headers({ "Content-Type": "application/json" }),
    body: JSON.stringify(args || {}),
  });
  return parse(res);
}

// ---- Storage ----
function encodePath(p) {
  return p.split("/").map(encodeURIComponent).join("/");
}

function publicUrl(pathname) {
  return `${cfg.supabaseUrl}/storage/v1/object/public/${cfg.bucket}/${encodePath(pathname)}`;
}

async function storageUpload(pathname, body, contentType) {
  const res = await fetch(`${cfg.supabaseUrl}/storage/v1/object/${cfg.bucket}/${encodePath(pathname)}`, {
    method: "POST",
    headers: headers({
      "Content-Type": contentType || "application/octet-stream",
      "x-upsert": "true",
      "cache-control": "max-age=3600",
    }),
    body,
  });
  await parse(res);
  return publicUrl(pathname);
}

async function storageRemove(pathnames) {
  const res = await fetch(`${cfg.supabaseUrl}/storage/v1/object/${cfg.bucket}`, {
    method: "DELETE",
    headers: headers({ "Content-Type": "application/json" }),
    body: JSON.stringify({ prefixes: pathnames }),
  });
  return parse(res);
}

module.exports = { dbSelect, dbInsert, dbUpdate, dbDelete, rpc, storageUpload, storageRemove, publicUrl };
