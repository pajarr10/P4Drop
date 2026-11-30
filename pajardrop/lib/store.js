// lib/store.js
// Lapisan data P4Drop di atas Supabase (Postgres + Storage).
// Metadata file ada di tabel `files`; counter, settings, error log dan
// rate limit juga di tabel masing-masing. Operasi counter/download/rate
// limit memakai fungsi SQL atomic (lihat supabase/schema.sql), jadi tidak
// ada lagi race condition read-modify-write seperti di versi Blob.

const db = require("./supabase");

// ---------- Mapping row <-> record ----------

function rowToRecord(r) {
  if (!r) return null;
  return {
    id: r.id,
    kind: r.kind,
    status: r.status,
    displayName: r.display_name,
    ext: r.ext,
    mime: r.mime,
    size: Number(r.size) || 0,
    description: r.description || "",
    fileUrl: r.file_url,
    filePath: r.file_path,
    uploadedAt: r.uploaded_at,
    expiresAt: r.expires_at,
    downloads: Number(r.downloads) || 0,
  };
}

function recordToRow(rec) {
  return {
    id: rec.id,
    kind: rec.kind,
    status: rec.status || "ok",
    display_name: rec.displayName,
    ext: rec.ext || "",
    mime: rec.mime || "application/octet-stream",
    size: rec.size || 0,
    description: rec.description || "",
    file_url: rec.fileUrl,
    file_path: rec.filePath,
    uploaded_at: rec.uploadedAt || new Date().toISOString(),
    expires_at: rec.expiresAt || null,
    downloads: rec.downloads || 0,
  };
}

// ---------- File records ----------

async function saveFileRecord(record) {
  await db.dbInsert("files", recordToRow(record));
  try {
    await db.rpc("bump_upload", { p_ok: record.status === "ok" });
  } catch (err) {
    // statistik boleh gagal diam-diam
  }
  return record;
}

async function getFileRecord(id) {
  if (!id || !/^[A-Za-z0-9_-]{1,32}$/.test(id)) return null;
  const rows = await db.dbSelect("files", { select: "*", id: `eq.${id}`, limit: "1" });
  return rowToRecord(rows && rows[0]);
}

async function registerDownload(id, sizeBytes) {
  try {
    await db.rpc("register_download", { p_id: id, p_size: sizeBytes || 0 });
  } catch (err) {
    // jangan sampai gagal hitung download membuat download gagal
  }
}

async function deleteFileRecord(id) {
  try {
    const record = await getFileRecord(id);
    if (record && record.filePath) {
      try {
        await db.storageRemove([record.filePath]);
      } catch (err) {
        // objek storage sudah tidak ada — lanjut hapus metadata
      }
    }
    if (record) await db.dbDelete("files", { id: `eq.${id}` });
  } catch (err) {
    // abaikan, bukan fatal
  }
}

async function updateFileRecord(id, patch) {
  const row = {};
  if ("displayName" in patch) row.display_name = patch.displayName;
  if ("description" in patch) row.description = patch.description;
  if ("expiresAt" in patch) row.expires_at = patch.expiresAt;
  if (!Object.keys(row).length || !id) return;
  await db.dbUpdate("files", { id: `eq.${id}` }, row);
}

async function deleteExpiredFiles() {
  const rows = await db.dbSelect("files", {
    select: "id,file_path",
    expires_at: `lt.${new Date().toISOString()}`,
    limit: "1000",
  });
  const list = rows || [];
  if (!list.length) return 0;
  try {
    await db.storageRemove(list.map((r) => r.file_path).filter(Boolean));
  } catch (err) {
    // lanjut hapus metadata walau storage gagal
  }
  for (const r of list) {
    try {
      await db.dbDelete("files", { id: `eq.${r.id}` });
    } catch (err) {
      // lewati yang gagal
    }
  }
  return list.length;
}

async function clearErrors() {
  await db.dbDelete("error_logs", { id: "gt.0" });
}

async function pingDb() {
  const t = Date.now();
  try {
    await db.dbSelect("settings", { select: "id", limit: "1" });
    return { ok: true, ms: Date.now() - t };
  } catch (err) {
    return { ok: false, ms: Date.now() - t, error: String(err.message || err) };
  }
}

async function listFiles({ type, search, limit = 100 } = {}) {
  try {
    const params = { select: "*", order: "uploaded_at.desc", limit: String(Math.min(limit, 1000)) };
    if (type) params.kind = `eq.${type}`;
    if (search) {
      // Buang karakter yang bermakna di sintaks filter PostgREST.
      const q = String(search).replace(/[(),*%\\]/g, " ").trim();
      if (q) params.or = `(display_name.ilike.*${q}*,id.ilike.*${q}*)`;
    }
    const rows = await db.dbSelect("files", params);
    return (rows || []).map(rowToRecord);
  } catch (err) {
    return [];
  }
}

// ---------- Counter & statistik ----------

async function getCounters() {
  try {
    const rows = await db.dbSelect("counters", { select: "*", id: "eq.1", limit: "1" });
    const c = (rows && rows[0]) || {};
    return {
      totalUploadsOk: Number(c.total_uploads_ok) || 0,
      totalUploadsFail: Number(c.total_uploads_fail) || 0,
      totalDownloads: Number(c.total_downloads) || 0,
      totalBandwidthBytes: Number(c.total_bandwidth_bytes) || 0,
      onlineSince: c.online_since || new Date().toISOString(),
    };
  } catch (err) {
    return {
      totalUploadsOk: 0,
      totalUploadsFail: 0,
      totalDownloads: 0,
      totalBandwidthBytes: 0,
      onlineSince: new Date().toISOString(),
    };
  }
}

async function getStats() {
  const [files, counters] = await Promise.all([listFiles({ limit: 1000 }), getCounters()]);
  const totalSize = files.reduce((sum, f) => sum + (f.size || 0), 0);
  const expiredFiles = files.filter((f) => isExpired(f)).length;
  return {
    onlineSince: counters.onlineSince,
    totalFiles: files.length,
    totalSizeBytes: totalSize,
    totalUploadsOk: counters.totalUploadsOk,
    totalUploadsFail: counters.totalUploadsFail,
    totalDownloads: counters.totalDownloads,
    totalBandwidthBytes: counters.totalBandwidthBytes,
    activeFiles: files.length - expiredFiles,
    expiredFiles,
    averageFileSizeBytes: files.length ? Math.round(totalSize / files.length) : 0,
  };
}

function isExpired(record) {
  if (!record || !record.expiresAt) return false;
  return Date.now() > new Date(record.expiresAt).getTime();
}

// ---------- Error log ----------

async function logError(scope, message) {
  try {
    await db.dbInsert("error_logs", { scope: String(scope).slice(0, 100), message: String(message).slice(0, 500) });
  } catch (err) {
    // jangan sampai logging error malah bikin request utama gagal
  }
}

async function getErrors() {
  try {
    const rows = await db.dbSelect("error_logs", { select: "*", order: "at.desc", limit: "200" });
    return (rows || []).map((e) => ({ scope: e.scope, message: e.message, at: e.at }));
  } catch (err) {
    return [];
  }
}

// ---------- Settings ----------

function defaultSettings() {
  return { maintenanceMode: false, allowMediaUpload: true, allowFileUpload: true };
}

async function getSettings() {
  try {
    const rows = await db.dbSelect("settings", { select: "*", id: "eq.1", limit: "1" });
    const s = rows && rows[0];
    if (!s) return defaultSettings();
    return {
      maintenanceMode: !!s.maintenance_mode,
      allowMediaUpload: !!s.allow_media_upload,
      allowFileUpload: !!s.allow_file_upload,
    };
  } catch (err) {
    return defaultSettings();
  }
}

async function updateSettings(patch) {
  const row = {};
  if ("maintenanceMode" in patch) row.maintenance_mode = !!patch.maintenanceMode;
  if ("allowMediaUpload" in patch) row.allow_media_upload = !!patch.allowMediaUpload;
  if ("allowFileUpload" in patch) row.allow_file_upload = !!patch.allowFileUpload;
  await db.dbUpdate("settings", { id: "eq.1" }, row);
  return getSettings();
}

module.exports = {
  saveFileRecord,
  getFileRecord,
  registerDownload,
  deleteFileRecord,
  updateFileRecord,
  deleteExpiredFiles,
  clearErrors,
  pingDb,
  listFiles,
  getStats,
  getCounters,
  isExpired,
  logError,
  getErrors,
  getSettings,
  updateSettings,
};
