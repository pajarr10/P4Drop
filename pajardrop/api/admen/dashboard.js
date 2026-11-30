// api/admen/dashboard.js — Admin dashboard P4Drop (server-rendered + sedikit JS)
const cfg = require("../../lib/config");
const { escapeHtml } = require("../../lib/render");
const { formatBytes, formatDateID, formatRemaining } = require("../../lib/format");
const { isAdminAuthed } = require("../../lib/security");
const {
  listFiles,
  getCounters,
  getSettings,
  updateSettings,
  deleteFileRecord,
  updateFileRecord,
  deleteExpiredFiles,
  clearErrors,
  getErrors,
  getFileRecord,
  pingDb,
  isExpired,
} = require("../../lib/store");
const { sanitizeDisplayName } = require("../../lib/id");
const { EXPIRY_OPTIONS, MEDIA_EXTENSIONS } = require("../../lib/validate");
const { parseMultipart, firstValue } = require("../../lib/parse-form");

// ---------- Konstanta ----------
const SECTIONS = [
  { key: "dashboard", label: "Dashboard", icon: "home", tab: "Home" },
  { key: "files", label: "File Manager", icon: "folder", tab: "File" },
  { key: "media", label: "Galeri Media", icon: "image", tab: "Galeri" },
  { key: "archive", label: "File & Arsip", icon: "box" },
  { key: "expired", label: "Kadaluarsa", icon: "clock", badge: true },
  { key: "storage", label: "Storage", icon: "db" },
  { key: "errors", label: "Error Logs", icon: "alert" },
  { key: "settings", label: "Pengaturan", icon: "gear", tab: "Setelan" },
  { key: "system", label: "Sistem & API", icon: "pulse" },
];

const ICONS = {
  home: '<path d="M3 11 12 3l9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  folder: '<path d="M3 6h7l2 2h9v11H3z"/>',
  image: '<rect x="3" y="4" width="18" height="16"/><circle cx="9" cy="10" r="2"/><path d="m3 18 6-5 4 3 3-3 5 5"/>',
  box: '<path d="M3 7h18v13H3zM3 7l2-3h14l2 3"/><path d="M10 11h4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  db: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  alert: '<path d="M12 3 2 21h20z"/><path d="M12 10v5M12 18v.5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  pulse: '<path d="M2 12h5l3-8 4 16 3-8h5"/>',
  logout: '<path d="M10 4H4v16h6"/><path d="M16 8l4 4-4 4M20 12H9"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/>',
  copy: '<rect x="8" y="8" width="12" height="12"/><path d="M4 16V4h12"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5M4 20h16"/>',
  open: '<path d="M14 4h6v6M20 4 10 14M18 14v6H4V6h6"/>',
  x: '<path d="M5 5l14 14M19 5 5 19"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  play: '<path d="M7 4v16l13-8z" fill="currentColor"/>',
  upload: '<path d="M12 20V9M7 13l5-5 5 5M4 4h16"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  file: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8l-5-5Z"/><path d="M14 3v5h5"/>',
  audio: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2 6"/><path d="M20 4v7h-7"/>',
};

const IMG_EXT = new Set(["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "ico", "avif"]);
const VID_EXT = new Set(["mp4", "webm", "mov", "m4v"]);
const AUD_EXT = new Set(["mp3", "wav", "ogg", "oga", "m4a", "flac", "aac", "weba"]);

const FLASH_OK = {
  deleted: "File berhasil dihapus.",
  deleted_many: "File terpilih berhasil dihapus.",
  renamed: "Nama dan deskripsi diperbarui.",
  extended: "Masa aktif file diperpanjang.",
  cleaned: "File kadaluarsa dibersihkan.",
  errors_cleared: "Error log dikosongkan.",
  setting: "Pengaturan disimpan.",
};
const FLASH_ERR = { failed: "Aksi gagal. Coba lagi.", notfound: "File tidak ditemukan.", invalid: "Input tidak valid." };

const PER_PAGE_GRID = 24;
const PER_PAGE_LIST = 30;

// ---------- Helper ----------
const icon = (name, cls = "") => `<svg class="ad-ico ${cls}" viewBox="0 0 24 24">${ICONS[name] || ""}</svg>`;

function safeUrl(u) {
  return /^https?:\/\//i.test(String(u || "")) ? String(u) : "";
}

function fileType(f) {
  if (f.kind === "media") {
    if (IMG_EXT.has(f.ext)) return "image";
    if (VID_EXT.has(f.ext)) return "video";
    if (AUD_EXT.has(f.ext)) return "audio";
  }
  return "file";
}

function publicPath(f) {
  return f.kind === "media" ? `/pajar/${encodeURIComponent(f.id)}.${encodeURIComponent(f.ext)}` : `/pjr/${encodeURIComponent(f.id)}`;
}

function shortDate(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
}

function jktDay(iso) {
  return new Date(new Date(iso).getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10);
}

function itemData(f) {
  const data = {
    id: f.id,
    name: f.displayName,
    kind: f.kind,
    ext: f.ext || "",
    mime: f.mime || "-",
    size: formatBytes(f.size),
    up: formatDateID(f.uploadedAt),
    exp: f.expiresAt ? `${formatDateID(f.expiresAt)} (${formatRemaining(f.expiresAt)})` : "",
    dl: f.downloads || 0,
    desc: f.description || "",
    url: publicPath(f),
    direct: safeUrl(f.fileUrl),
    state: isExpired(f) ? "expired" : "ok",
    type: fileType(f),
  };
  return escapeHtml(JSON.stringify(data));
}

function thumb(f) {
  const t = fileType(f);
  const direct = safeUrl(f.fileUrl);
  if (t === "image" && direct) return `<div class="ad-thumb checker"><img loading="lazy" decoding="async" alt="" src="${escapeHtml(direct)}"></div>`;
  if (t === "video" && direct)
    return `<div class="ad-thumb"><video muted playsinline preload="metadata" src="${escapeHtml(direct)}#t=0.5"></video><span class="ad-play">${icon("play")}</span></div>`;
  const ic = t === "audio" ? "audio" : "file";
  return `<div class="ad-thumb"><div class="ad-ext">${icon(ic)}<b>${escapeHtml(f.ext || "file")}</b></div></div>`;
}

function miniThumb(f) {
  const t = fileType(f);
  const direct = safeUrl(f.fileUrl);
  if (t === "image" && direct) return `<div class="ad-mini"><img loading="lazy" alt="" src="${escapeHtml(direct)}"></div>`;
  return `<div class="ad-mini">${escapeHtml((f.ext || "file").slice(0, 4))}</div>`;
}

function pill(f) {
  if (isExpired(f)) return `<span class="ad-pill bad">Expired</span>`;
  return f.kind === "media" ? `<span class="ad-pill info">Media</span>` : `<span class="ad-pill warn">File</span>`;
}

function safeBack(v) {
  const s = String(v || "");
  return s.startsWith("/admen/dashboard") ? s : "/admen/dashboard";
}

function redirect(res, target) {
  res.statusCode = 302;
  res.setHeader("Location", target);
  res.end();
}

function withFlash(back, kind, code) {
  const u = new URL(back, "http://x");
  u.searchParams.delete("open");
  u.searchParams.delete("ok");
  u.searchParams.delete("err");
  u.searchParams.set(kind, code);
  return u.pathname + u.search;
}

// ---------- Handler ----------
module.exports = async (req, res) => {
  if (!isAdminAuthed(req)) return redirect(res, "/admen");

  if (req.method === "POST") {
    let back = "/admen/dashboard";
    try {
      const { fields } = await parseMultipart(req, {});
      back = safeBack(firstValue(fields.back));
      const action = firstValue(fields.action);
      const id = firstValue(fields.id);

      if (action === "delete-file") {
        await deleteFileRecord(id);
        return redirect(res, withFlash(back, "ok", "deleted"));
      }
      if (action === "delete-many") {
        const ids = [].concat(fields.ids || []).slice(0, 200);
        for (const x of ids) await deleteFileRecord(x);
        return redirect(res, withFlash(back, "ok", "deleted_many"));
      }
      if (action === "rename") {
        const name = sanitizeDisplayName(firstValue(fields.displayName) || "");
        const desc = sanitizeDisplayName(firstValue(fields.description) || "").slice(0, 300);
        if (!id) return redirect(res, withFlash(back, "err", "invalid"));
        await updateFileRecord(id, { displayName: name, description: desc === "file" ? "" : desc });
        return redirect(res, withFlash(back, "ok", "renamed"));
      }
      if (action === "extend") {
        const ms = EXPIRY_OPTIONS[firstValue(fields.expiry)];
        const rec = await getFileRecord(id);
        if (!rec) return redirect(res, withFlash(back, "err", "notfound"));
        if (!ms || rec.kind !== "file") return redirect(res, withFlash(back, "err", "invalid"));
        await updateFileRecord(id, { expiresAt: new Date(Date.now() + ms).toISOString() });
        return redirect(res, withFlash(back, "ok", "extended"));
      }
      if (action === "cleanup-expired") {
        await deleteExpiredFiles();
        return redirect(res, withFlash(back, "ok", "cleaned"));
      }
      if (action === "clear-errors") {
        await clearErrors();
        return redirect(res, withFlash(back, "ok", "errors_cleared"));
      }
      if (action === "toggle-setting") {
        const key = firstValue(fields.key);
        if (!["maintenanceMode", "allowMediaUpload", "allowFileUpload"].includes(key)) {
          return redirect(res, withFlash(back, "err", "invalid"));
        }
        const cur = await getSettings();
        await updateSettings({ [key]: !cur[key] });
        return redirect(res, withFlash(back, "ok", "setting"));
      }
      return redirect(res, withFlash(back, "err", "invalid"));
    } catch (err) {
      return redirect(res, withFlash(back, "err", "failed"));
    }
  }

  const q = req.query || {};
  const section = SECTIONS.some((s) => s.key === q.section) ? q.section : "dashboard";

  let all = [];
  let counters = {};
  let settings = {};
  try {
    [all, counters, settings] = await Promise.all([listFiles({ limit: 1000 }), getCounters(), getSettings()]);
  } catch (err) {
    // tetap render
  }
  const ctx = { all, counters, settings, q, back: `/admen/dashboard?section=${section}` };
  const expiredCount = all.filter(isExpired).length;

  let content;
  try {
    content = await renderSection(section, ctx);
  } catch (err) {
    content = `<div class="ad-card"><h2>Terjadi kesalahan</h2><p class="muted">${escapeHtml(err && err.message)}</p></div>`;
  }

  res.statusCode = 200;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(shell({ section, content, q, expiredCount, settings }));
};

// ---------- Shell ----------
function shell({ section, content, q, expiredCount, settings }) {
  const cur = SECTIONS.find((s) => s.key === section);
  const href = (k) => `/admen/dashboard?section=${k}`;
  const nav = SECTIONS.map(
    (s) =>
      `<a href="${href(s.key)}" class="${s.key === section ? "active" : ""}">${icon(s.icon)}<span>${s.label}</span>${
        s.badge && expiredCount ? `<span class="badge">${expiredCount}</span>` : ""
      }</a>`
  ).join("");
  const tabs = SECTIONS.filter((s) => s.tab)
    .map((s) => `<a href="${href(s.key)}" class="${s.key === section ? "on" : ""}">${icon(s.icon)}${s.tab}</a>`)
    .join("");
  const brand = `<svg width="30" height="30" viewBox="0 0 48 48" fill="none"><rect x="3" y="3" width="42" height="42" fill="#F8DCC0" stroke="#000" stroke-width="3"/><path d="M24 10V29M24 29L16 21M24 29L32 21" stroke="#2B0F0A" stroke-width="4" stroke-linecap="square" fill="none"/><rect x="13" y="34" width="22" height="4" fill="#F0C020"/></svg>`;
  const flash = q.ok && FLASH_OK[q.ok]
    ? `<div class="ad-flash">${icon("check")}${escapeHtml(FLASH_OK[q.ok])}</div>`
    : q.err && FLASH_ERR[q.err]
    ? `<div class="ad-flash err">${icon("alert")}${escapeHtml(FLASH_ERR[q.err])}</div>`
    : "";
  const maint = settings && settings.maintenanceMode ? `<span class="ad-pill bad" style="margin-left:8px">Maintenance</span>` : "";

  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="robots" content="noindex,nofollow" />
<meta name="theme-color" content="#2A0502" />
<title>${escapeHtml(cur.label)} - Admen P4Drop</title>
<link rel="icon" href="/img/favicon.svg" type="image/svg+xml" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Anton&family=Space+Grotesk:wght@400;500;600;700&display=swap" rel="stylesheet" />
<link rel="stylesheet" href="/css/admin.css" />
</head>
<body>
<div class="ad-shell">
  <aside class="ad-side">
    <a href="${href("dashboard")}" class="ad-brand">${brand}<div>P4Drop<small>Admin Panel</small></div></a>
    <nav class="ad-nav">${nav}</nav>
    <a href="/" class="ad-logout" style="margin-bottom:8px">${icon("open")}Lihat Situs</a>
    <a href="/admen/logout" class="ad-logout">${icon("logout")}Logout</a>
  </aside>
  <div class="ad-scrim"></div>
  <div class="ad-wrap">
    <header class="ad-top">
      <a href="${href("dashboard")}" class="ad-brand">${brand}<div>P4Drop</div></a>
      <button class="ad-btn yellow" data-nav-toggle aria-label="Menu">${icon("menu")}Menu</button>
    </header>
    <main class="ad-main">
      ${flash}
      <div class="ad-pagehead"><div><h1>${escapeHtml(cur.label)}${maint}</h1></div></div>
      ${content}
    </main>
  </div>
</div>
<nav class="ad-tabs">${tabs}<button data-nav-toggle>${icon("menu")}Menu</button></nav>
${modalHtml()}
<script src="/js/common.js"></script>
<script src="/js/admin.js"></script>
</body>
</html>`;
}

function modalHtml() {
  const expOpts = Object.keys(EXPIRY_OPTIONS)
    .map((k) => `<option value="${k}">${k === "1h" ? "1 jam" : k === "24h" ? "24 jam" : k === "5d" ? "5 hari" : "15 hari"} dari sekarang</option>`)
    .join("");
  return `
<div class="ad-modal" id="adModal" role="dialog" aria-modal="true">
  <div class="ad-dialog">
    <button class="ad-x" data-modal-close aria-label="Tutup">${icon("x")}</button>
    <div class="ad-stage" id="adStage">
      <div class="ad-nav-arrows">
        <button class="ad-btn sm yellow" data-modal-prev aria-label="Sebelumnya">${icon("left")}</button>
        <button class="ad-btn sm yellow" data-modal-next aria-label="Berikutnya">${icon("right")}</button>
      </div>
    </div>
    <div class="ad-info">
      <h3 id="adName">-</h3>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><span class="ad-pill info" id="adKind">-</span><span class="ad-pill ok" id="adState">-</span></div>
      <div class="ad-acts">
        <a class="ad-btn yellow" id="adOpen" target="_blank" rel="noopener">${icon("eye")}Lihat File</a>
        <a class="ad-btn" id="adDownload" target="_blank" rel="noopener">${icon("download")}Download</a>
        <button class="ad-btn" id="adCopy" type="button">${icon("copy")}Copy Link</button>
        <form method="POST" action="/admen/dashboard" data-confirm="Hapus file ini secara permanen?" style="display:contents">
          <input type="hidden" name="action" value="delete-file" /><input type="hidden" name="id" /><input type="hidden" name="back" />
          <button class="ad-btn red" type="submit">${icon("trash")}Hapus</button>
        </form>
      </div>
      <dl class="ad-kv">
        <dt>ID</dt><dd class="mono" id="adId">-</dd>
        <dt>Link</dt><dd><a class="mono" id="adLink" target="_blank" rel="noopener" style="text-decoration:underline">-</a></dd>
        <dt>Ukuran</dt><dd id="adSize">-</dd>
        <dt>Tipe</dt><dd class="mono" id="adMime">-</dd>
        <dt>Diunggah</dt><dd id="adUp">-</dd>
        <dt>Masa aktif</dt><dd id="adExp">-</dd>
        <dt>Download</dt><dd id="adDl">0</dd>
        <dt>Deskripsi</dt><dd id="adDesc">-</dd>
      </dl>
      <details class="ad-details"><summary>Ubah nama &amp; deskripsi</summary><div>
        <form method="POST" action="/admen/dashboard">
          <input type="hidden" name="action" value="rename" /><input type="hidden" name="id" /><input type="hidden" name="back" />
          <label class="ad-label">Nama</label><input class="ad-in" id="adRenameName" name="displayName" maxlength="150" required />
          <label class="ad-label">Deskripsi</label><textarea class="ad-ta" id="adRenameDesc" name="description" maxlength="300"></textarea>
          <button class="ad-btn dark block" style="margin-top:10px" type="submit">Simpan</button>
        </form>
      </div></details>
      <details class="ad-details" id="adExtendBox"><summary>Perpanjang masa aktif</summary><div>
        <form method="POST" action="/admen/dashboard">
          <input type="hidden" name="action" value="extend" /><input type="hidden" name="id" /><input type="hidden" name="back" />
          <label class="ad-label">Aktif sampai</label><select class="ad-sel" name="expiry">${expOpts}</select>
          <button class="ad-btn dark block" style="margin-top:10px" type="submit">Perpanjang</button>
        </form>
      </div></details>
    </div>
  </div>
</div>`;
}

// ---------- Sections ----------
async function renderSection(section, ctx) {
  switch (section) {
    case "files":
      return sectionFiles(ctx, { base: "files", title: "Semua File" });
    case "media":
      return sectionFiles(ctx, { base: "media", forceKind: "media", title: "Galeri Media" });
    case "archive":
      return sectionFiles(ctx, { base: "archive", forceKind: "file", title: "File & Arsip" });
    case "expired":
      return sectionFiles(ctx, { base: "expired", forceStatus: "expired", title: "File Kadaluarsa", cleanup: true });
    case "storage":
      return sectionStorage(ctx);
    case "errors":
      return sectionErrors();
    case "settings":
      return sectionSettings(ctx);
    case "system":
      return sectionSystem(ctx);
    default:
      return sectionDashboard(ctx);
  }
}

function statCard(label, value, sub, ico, tone = "") {
  return `<div class="ad-stat ${tone}"><span class="ico">${icon(ico)}</span><span class="lbl">${label}</span><strong>${value}</strong>${sub ? `<div class="sub">${sub}</div>` : ""}</div>`;
}

function donut(parts) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  const colors = ["#C81E12", "#F0C020", "#1F5FBF", "#1E7A3C", "#7A5C46"];
  if (!total) return `<p class="muted">Belum ada data.</p>`;
  let offset = 25;
  const segs = parts
    .map((p, i) => {
      const pct = (p.value / total) * 100;
      const el = `<circle cx="21" cy="21" r="15.9155" fill="none" stroke="${colors[i % colors.length]}" stroke-width="8" stroke-dasharray="${pct} ${100 - pct}" stroke-dashoffset="${offset}"/>`;
      offset -= pct;
      return el;
    })
    .join("");
  const legend = parts
    .map((p, i) => `<li><i style="background:${colors[i % colors.length]}"></i>${escapeHtml(p.label)}<em>${p.value} (${Math.round((p.value / total) * 100)}%)</em></li>`)
    .join("");
  return `<div class="ad-donut-wrap">
    <svg class="ad-donut" viewBox="0 0 42 42"><circle cx="21" cy="21" r="19.8" fill="#fff" stroke="#2B0F0A" stroke-width=".7"/>${segs}<circle cx="21" cy="21" r="11.5" fill="#FFFDF8" stroke="#2B0F0A" stroke-width=".7"/><text x="21" y="23.5" text-anchor="middle" font-family="Anton,sans-serif" font-size="8" fill="#2B0F0A">${total}</text></svg>
    <ul class="ad-legend">${legend}</ul></div>`;
}

function lastDaysChart(all, days = 14) {
  const map = {};
  all.forEach((f) => {
    if (f.uploadedAt) {
      const d = jktDay(f.uploadedAt);
      map[d] = (map[d] || 0) + 1;
    }
  });
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() + 7 * 3600 * 1000 - i * 86400000);
    const key = d.toISOString().slice(0, 10);
    out.push({ key, label: key.slice(8, 10) + "/" + key.slice(5, 7), v: map[key] || 0 });
  }
  const max = Math.max(1, ...out.map((o) => o.v));
  return `<div class="ad-bars">${out
    .map((o) => `<div class="ad-bar" title="${o.key}: ${o.v} upload"><b>${o.v || ""}</b><i style="height:${Math.max(2, (o.v / max) * 100)}%"></i><span>${o.label}</span></div>`)
    .join("")}</div>`;
}

function activityList(files) {
  if (!files.length) return `<p class="muted">Belum ada data.</p>`;
  return `<ul class="ad-act">${files
    .map(
      (f) => `<li class="js-item" data-f="${itemData(f)}">${miniThumb(f)}<div class="t"><b>${escapeHtml(f.displayName)}</b><span>${formatBytes(f.size)} &middot; ${escapeHtml(shortDate(f.uploadedAt))}</span></div>${pill(f)}</li>`
    )
    .join("")}</ul>`;
}

function sectionDashboard({ all, counters, settings }) {
  const totalSize = all.reduce((s, f) => s + (f.size || 0), 0);
  const expired = all.filter(isExpired);
  const active = all.length - expired.length;
  const tries = counters.totalUploadsOk + counters.totalUploadsFail;
  const rate = tries ? Math.round((counters.totalUploadsOk / tries) * 100) : 100;
  const today = jktDay(new Date().toISOString());
  const todayCount = all.filter((f) => f.uploadedAt && jktDay(f.uploadedAt) === today).length;
  const byType = { image: 0, video: 0, audio: 0, file: 0 };
  all.forEach((f) => (byType[fileType(f)] += 1));
  const typeParts = [
    { label: "Gambar", value: byType.image },
    { label: "Video", value: byType.video },
    { label: "Audio", value: byType.audio },
    { label: "File / Arsip", value: byType.file },
  ].filter((p) => p.value > 0);
  const soon = all
    .filter((f) => f.expiresAt && !isExpired(f))
    .sort((a, b) => new Date(a.expiresAt) - new Date(b.expiresAt))
    .slice(0, 5);
  const biggest = [...all].sort((a, b) => (b.size || 0) - (a.size || 0)).slice(0, 5);
  const quota = 1024 * 1024 * 1024;
  const pct = Math.min(100, (totalSize / quota) * 100);

  return `
<div class="ad-hero">
  <div>
    <h2>Halo, Pajar</h2>
    <p>${todayCount} upload hari ini &middot; ${all.length} file tersimpan &middot; ${settings.maintenanceMode ? "Situs sedang MAINTENANCE" : "Situs berjalan normal"}</p>
  </div>
  <div class="ad-hero-actions">
    <a class="ad-btn yellow" href="/admen/dashboard?section=files">${icon("folder")}Kelola File</a>
    <a class="ad-btn" href="/upload" target="_blank" rel="noopener">${icon("upload")}Upload Baru</a>
    <a class="ad-btn" href="/admen/dashboard?section=dashboard">${icon("refresh")}Refresh</a>
  </div>
</div>

<div class="ad-grid ad-g4 ad-mt">
  ${statCard("Total File", all.length, `${active} aktif &middot; ${expired.length} expired`, "folder")}
  ${statCard("Total Ukuran", formatBytes(totalSize), `Rata-rata ${formatBytes(all.length ? Math.round(totalSize / all.length) : 0)}`, "db", "blue")}
  ${statCard("Upload Sukses", counters.totalUploadsOk, `Tingkat sukses ${rate}%`, "check", "green")}
  ${statCard("Upload Gagal", counters.totalUploadsFail, "Sejak sistem online", "alert", "red")}
  ${statCard("Total Download", counters.totalDownloads, "Akses file publik", "download")}
  ${statCard("Bandwidth", formatBytes(counters.totalBandwidthBytes), "Perkiraan terpakai", "chart", "blue")}
  ${statCard("Upload Hari Ini", todayCount, "Zona waktu WIB", "upload", "green")}
  ${statCard("Kadaluarsa", expired.length, expired.length ? `<a href="/admen/dashboard?section=expired" style="text-decoration:underline">Bersihkan</a>` : "Semua aman", "clock", "dark")}
</div>

<div class="ad-grid ad-g21 ad-mt">
  <div class="ad-card"><h2>Upload 14 Hari Terakhir</h2>${lastDaysChart(all)}</div>
  <div class="ad-card"><h2>Komposisi File</h2>${donut(typeParts)}</div>
</div>

<div class="ad-grid ad-g3 ad-mt">
  <div class="ad-card"><h2>Terbaru <a href="/admen/dashboard?section=files">Semua &rarr;</a></h2>${activityList(all.slice(0, 6))}</div>
  <div class="ad-card"><h2>Terbesar</h2>${activityList(biggest)}</div>
  <div class="ad-card"><h2>Segera Kadaluarsa</h2>${soon.length ? activityList(soon) : `<p class="muted">Tidak ada file yang akan kadaluarsa.</p>`}</div>
</div>

<div class="ad-card ad-mt">
  <h2>Pemakaian Storage (kuota Free 1 GB)</h2>
  <div class="ad-meter"><i style="width:${pct.toFixed(1)}%"></i></div>
  <p class="muted" style="margin:8px 0 0">${formatBytes(totalSize)} dari 1 GB terpakai (${pct.toFixed(1)}%). Angka ini dihitung dari file yang tercatat.</p>
</div>`;
}

function sectionFiles(ctx, opt) {
  const { all, q } = ctx;
  const kind = opt.forceKind || (["media", "file"].includes(q.type) ? q.type : "");
  const status = opt.forceStatus || (["active", "expired"].includes(q.status) ? q.status : "");
  const view = q.view === "list" ? "list" : "grid";
  const sort = ["new", "old", "big", "small", "name", "dl"].includes(q.sort) ? q.sort : "new";
  const search = String(q.q || "").trim().slice(0, 80);

  let items = all.slice();
  if (kind) items = items.filter((f) => f.kind === kind);
  if (status === "expired") items = items.filter(isExpired);
  if (status === "active") items = items.filter((f) => !isExpired(f));
  if (search) {
    const s = search.toLowerCase();
    items = items.filter((f) => (f.displayName || "").toLowerCase().includes(s) || (f.id || "").toLowerCase().includes(s) || (f.ext || "").toLowerCase() === s);
  }
  const sorters = {
    new: (a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt),
    old: (a, b) => new Date(a.uploadedAt) - new Date(b.uploadedAt),
    big: (a, b) => (b.size || 0) - (a.size || 0),
    small: (a, b) => (a.size || 0) - (b.size || 0),
    name: (a, b) => String(a.displayName).localeCompare(String(b.displayName)),
    dl: (a, b) => (b.downloads || 0) - (a.downloads || 0),
  };
  items.sort(sorters[sort]);

  const per = view === "list" ? PER_PAGE_LIST : PER_PAGE_GRID;
  const pages = Math.max(1, Math.ceil(items.length / per));
  const page = Math.min(pages, Math.max(1, parseInt(q.page, 10) || 1));
  const slice = items.slice((page - 1) * per, page * per);

  const params = (over) => {
    const p = new URLSearchParams({ section: opt.base });
    const cur = { q: search, type: opt.forceKind ? "" : kind, status: opt.forceStatus ? "" : status, sort, view, page: "" };
    Object.assign(cur, over);
    Object.keys(cur).forEach((k) => cur[k] && cur[k] !== "new" && p.set(k, cur[k]));
    if (cur.sort === "new") p.delete("sort");
    if (!p.get("page")) p.delete("page");
    return "/admen/dashboard?" + p.toString();
  };
  const backUrl = params({ page: page > 1 ? String(page) : "" });

  const chips = opt.forceKind || opt.forceStatus
    ? ""
    : `<div class="ad-chips">
        <a class="${!kind && !status ? "on" : ""}" href="${params({ type: "", status: "" })}">Semua (${all.length})</a>
        <a class="${kind === "media" ? "on" : ""}" href="${params({ type: "media", status: "" })}">Media (${all.filter((f) => f.kind === "media").length})</a>
        <a class="${kind === "file" ? "on" : ""}" href="${params({ type: "file", status: "" })}">File (${all.filter((f) => f.kind === "file").length})</a>
        <a class="${status === "active" ? "on" : ""}" href="${params({ type: "", status: "active" })}">Aktif</a>
        <a class="${status === "expired" ? "on" : ""}" href="${params({ type: "", status: "expired" })}">Expired</a>
      </div>`;

  const sortOpts = [
    ["new", "Terbaru"],
    ["old", "Terlama"],
    ["big", "Terbesar"],
    ["small", "Terkecil"],
    ["name", "Nama A-Z"],
    ["dl", "Terbanyak diunduh"],
  ]
    .map(([v, l]) => `<option value="${v}" ${sort === v ? "selected" : ""}>${l}</option>`)
    .join("");

  const toolbar = `
<form method="GET" action="/admen/dashboard" class="ad-tools">
  <input type="hidden" name="section" value="${opt.base}" />
  ${kind && !opt.forceKind ? `<input type="hidden" name="type" value="${kind}" />` : ""}
  ${status && !opt.forceStatus ? `<input type="hidden" name="status" value="${status}" />` : ""}
  <input type="hidden" name="view" value="${view}" />
  <div class="grow">${icon("search")}<input class="ad-in" type="search" name="q" value="${escapeHtml(search)}" placeholder="Cari nama, ID, atau ekstensi..." /></div>
  <select class="ad-sel" name="sort" onchange="this.form.submit()">${sortOpts}</select>
  <button class="ad-btn dark" type="submit">Cari</button>
  <span class="ad-seg">
    <a class="${view === "grid" ? "on" : ""}" href="${params({ view: "grid", page: "" })}" aria-label="Grid">${icon("grid")}</a>
    <a class="${view === "list" ? "on" : ""}" href="${params({ view: "list", page: "" })}" aria-label="List">${icon("list")}</a>
  </span>
</form>`;

  const cleanup = opt.cleanup
    ? `<form method="POST" action="/admen/dashboard" data-confirm="Hapus SEMUA file kadaluarsa permanen?" style="margin-bottom:16px">
        <input type="hidden" name="action" value="cleanup-expired" /><input type="hidden" name="back" value="${escapeHtml(backUrl)}" />
        <button class="ad-btn red" type="submit" ${items.length ? "" : "disabled"}>${icon("trash")}Hapus semua kadaluarsa (${items.length})</button>
      </form>`
    : "";

  let body;
  if (!slice.length) {
    body = `<div class="ad-empty">${icon("folder")}<h3>Tidak ada file</h3><p class="muted">${search ? "Tidak ada hasil untuk pencarian ini." : "Belum ada file di bagian ini."}</p></div>`;
  } else if (view === "grid") {
    body = `<div class="ad-files">${slice
      .map(
        (f) => `<article class="ad-file js-item ${isExpired(f) ? "expired" : ""}" data-f="${itemData(f)}">
  ${thumb(f)}
  <span class="ad-tag">${pill(f)}</span>
  <label class="sel"><input type="checkbox" class="js-pick" name="ids" value="${escapeHtml(f.id)}" aria-label="Pilih"></label>
  <div class="ad-fmeta"><div class="ad-fname" title="${escapeHtml(f.displayName)}">${escapeHtml(f.displayName)}</div>
  <div class="ad-fsub"><span>${formatBytes(f.size)}</span><span>${escapeHtml(shortDate(f.uploadedAt))}</span></div></div>
</article>`
      )
      .join("")}</div>`;
  } else {
    body = `<div class="ad-table">
  <div class="ad-trow head"><label><input type="checkbox" id="adPickAll" aria-label="Pilih semua"></label><span></span><span>Nama</span><span>Ukuran</span><span>Status</span><span>Diunggah</span><span>Unduhan</span></div>
  ${slice
    .map(
      (f) => `<div class="ad-trow js-item" data-f="${itemData(f)}">
  <label><input type="checkbox" class="js-pick" name="ids" value="${escapeHtml(f.id)}" aria-label="Pilih"></label>
  ${miniThumb(f)}
  <div class="nm">${escapeHtml(f.displayName)}<small>${escapeHtml(f.id)}${f.ext ? "." + escapeHtml(f.ext) : ""}</small></div>
  <span>${formatBytes(f.size)}</span><span>${pill(f)}</span><span>${escapeHtml(shortDate(f.uploadedAt))}</span><span>${f.downloads || 0}x</span>
</div>`
    )
    .join("")}
</div>`;
  }

  const pager =
    pages > 1
      ? `<div class="ad-pager">
    <a class="ad-btn sm ${page <= 1 ? "" : ""}" ${page <= 1 ? 'style="opacity:.4;pointer-events:none"' : `href="${params({ page: String(page - 1) })}"`}>${icon("left")}Prev</a>
    <span class="ad-pill">Hal ${page} / ${pages}</span>
    <a class="ad-btn sm" ${page >= pages ? 'style="opacity:.4;pointer-events:none"' : `href="${params({ page: String(page + 1) })}"`}>Next${icon("right")}</a>
  </div>`
      : "";

  return `
<p class="muted" style="margin:-10px 0 16px">${items.length} file ditemukan. Klik file untuk preview &amp; aksi. ${all.length >= 1000 ? "Menampilkan 1000 file terbaru." : ""}</p>
${chips}
${toolbar}
${cleanup}
<form method="POST" action="/admen/dashboard" data-confirm="Hapus file yang dipilih secara permanen?">
  <input type="hidden" name="action" value="delete-many" /><input type="hidden" name="back" value="${escapeHtml(backUrl)}" />
  <div class="ad-bulk" id="adBulk"><span id="adBulkCount">0 dipilih</span>
    <button class="ad-btn sm red" type="submit">${icon("trash")}Hapus terpilih</button>
    <button class="ad-btn sm" type="button" id="adBulkClear">Batal</button></div>
  ${body}
</form>
${pager}`;
}

function sectionStorage({ all, counters }) {
  const total = all.reduce((s, f) => s + (f.size || 0), 0);
  const media = all.filter((f) => f.kind === "media");
  const files = all.filter((f) => f.kind === "file");
  const sz = (arr) => arr.reduce((s, f) => s + (f.size || 0), 0);
  const extMap = {};
  all.forEach((f) => {
    const k = f.ext || "(tanpa ekstensi)";
    extMap[k] = extMap[k] || { n: 0, size: 0 };
    extMap[k].n += 1;
    extMap[k].size += f.size || 0;
  });
  const exts = Object.entries(extMap).sort((a, b) => b[1].size - a[1].size).slice(0, 8);
  const maxExt = Math.max(1, ...exts.map((e) => e[1].size));
  const quota = 1024 * 1024 * 1024;
  const pct = Math.min(100, (total / quota) * 100);
  const biggest = [...all].sort((a, b) => (b.size || 0) - (a.size || 0)).slice(0, 8);

  return `
<div class="ad-grid ad-g4">
  ${statCard("Total Terpakai", formatBytes(total), `${pct.toFixed(1)}% dari 1 GB`, "db", "blue")}
  ${statCard("Media", formatBytes(sz(media)), `${media.length} file`, "image")}
  ${statCard("File / Arsip", formatBytes(sz(files)), `${files.length} file`, "box", "green")}
  ${statCard("Bandwidth", formatBytes(counters.totalBandwidthBytes), `${counters.totalDownloads} download`, "chart", "red")}
</div>
<div class="ad-card ad-mt"><h2>Kuota Free Supabase (1 GB)</h2><div class="ad-meter"><i style="width:${pct.toFixed(1)}%"></i></div>
<p class="muted" style="margin:8px 0 0">Per file maksimal 50 MB di Free plan. Angka dihitung dari file yang tercatat di database.</p></div>
<div class="ad-grid ad-g2 ad-mt">
  <div class="ad-card"><h2>Ukuran per Ekstensi</h2>${
    exts.length
      ? `<div class="ad-hbar">${exts
          .map(([k, v]) => `<div class="row"><span class="mono">.${escapeHtml(k)}</span><div class="ad-meter"><i style="width:${Math.max(3, (v.size / maxExt) * 100)}%"></i></div><em>${formatBytes(v.size)}</em></div>`)
          .join("")}</div>`
      : `<p class="muted">Belum ada data.</p>`
  }</div>
  <div class="ad-card"><h2>File Terbesar</h2>${activityList(biggest)}</div>
</div>`;
}

async function sectionErrors() {
  const errors = await getErrors();
  const clear = errors.length
    ? `<form method="POST" action="/admen/dashboard" data-confirm="Kosongkan semua error log?" style="margin-bottom:16px">
        <input type="hidden" name="action" value="clear-errors" /><input type="hidden" name="back" value="/admen/dashboard?section=errors" />
        <button class="ad-btn red" type="submit">${icon("trash")}Kosongkan log</button></form>`
    : "";
  if (!errors.length) return `<div class="ad-empty">${icon("check")}<h3>Bersih</h3><p class="muted">Tidak ada error tercatat.</p></div>`;
  return `${clear}<div class="ad-scroll"><table class="ad-tbl"><thead><tr><th>Waktu</th><th>Scope</th><th>Pesan</th></tr></thead><tbody>
${errors.map((e) => `<tr><td>${escapeHtml(formatDateID(e.at))}</td><td class="mono">${escapeHtml(e.scope)}</td><td>${escapeHtml(e.message)}</td></tr>`).join("")}
</tbody></table></div>`;
}

function toggleRow(key, title, desc, on, danger) {
  return `<div class="ad-set"><div><b>${title}</b><span>${desc}</span></div>
  <form method="POST" action="/admen/dashboard"><input type="hidden" name="action" value="toggle-setting" /><input type="hidden" name="key" value="${key}" /><input type="hidden" name="back" value="/admen/dashboard?section=settings" />
  <button class="ad-switch ${on ? "on" : ""} ${danger ? "danger" : ""}" type="submit" aria-label="${title}" aria-pressed="${on}"></button></form></div>`;
}

function sectionSettings({ settings, all }) {
  const expired = all.filter(isExpired).length;
  return `
<div class="ad-grid ad-g2">
  <div class="ad-card"><h2>Kontrol Situs</h2>
    ${toggleRow("maintenanceMode", "Maintenance Mode", "Halaman publik menampilkan halaman maintenance. Admin tetap bisa masuk.", settings.maintenanceMode, true)}
    ${toggleRow("allowMediaUpload", "Izinkan Upload Media", "Endpoint /api/upload (gambar, audio, video).", settings.allowMediaUpload)}
    ${toggleRow("allowFileUpload", "Izinkan Upload File", "Endpoint /api/uploadong (file, source, arsip).", settings.allowFileUpload)}
  </div>
  <div class="ad-card"><h2>Batas Upload</h2>
    <dl class="ad-kv">
      <dt>Maks. media</dt><dd>${cfg.maxMediaMb} MB</dd>
      <dt>Maks. file</dt><dd>${cfg.maxFileMb} MB</dd>
      <dt>Rate limit</dt><dd>${cfg.rateLimitPerMinute} file / menit / client</dd>
      <dt>Ekstensi media</dt><dd class="mono" style="font-size:12px">${escapeHtml(Array.from(MEDIA_EXTENSIONS).join(", "))}</dd>
    </dl>
    <p class="muted" style="margin-bottom:0">Ubah batas di <code>public/img/conping.js</code>.</p>
  </div>
</div>
<div class="ad-card ad-mt"><h2>Pemeliharaan</h2>
  <div class="ad-set"><div><b>Bersihkan file kadaluarsa</b><span>${expired} file kadaluarsa. Menghapus file dari storage dan database.</span></div>
  <form method="POST" action="/admen/dashboard" data-confirm="Hapus semua file kadaluarsa permanen?"><input type="hidden" name="action" value="cleanup-expired" /><input type="hidden" name="back" value="/admen/dashboard?section=settings" />
  <button class="ad-btn red" type="submit" ${expired ? "" : "disabled"}>${icon("trash")}Bersihkan</button></form></div>
  <div class="ad-set"><div><b>Kosongkan error log</b><span>Hapus semua catatan error.</span></div>
  <form method="POST" action="/admen/dashboard" data-confirm="Kosongkan semua error log?"><input type="hidden" name="action" value="clear-errors" /><input type="hidden" name="back" value="/admen/dashboard?section=settings" />
  <button class="ad-btn" type="submit">Kosongkan</button></form></div>
</div>`;
}

async function sectionSystem({ counters }) {
  const ping = await pingDb();
  const mem = process.memoryUsage();
  let host = "-";
  try {
    host = new URL(cfg.supabaseUrl).host;
  } catch (e) {
    // abaikan
  }
  const online = counters.onlineSince ? formatDateID(counters.onlineSince) : "-";
  const ep = [
    ["POST", "/api/upload", "Upload media"],
    ["POST", "/api/uploadong", "Upload file"],
    ["GET", "/api/stats", "Statistik publik"],
    ["GET", "/pajar/<id>.<ext>", "Akses media"],
    ["GET", "/pjr/<id>", "Halaman file"],
  ];
  return `
<div class="ad-grid ad-g4">
  ${statCard("Database", ping.ok ? "Online" : "Error", ping.ok ? `${ping.ms} ms` : escapeHtml(ping.error || ""), "db", ping.ok ? "green" : "red")}
  ${statCard("Memory (RSS)", formatBytes(mem.rss), "Instance serverless ini", "pulse")}
  ${statCard("Runtime", "Node " + process.version.replace("v", ""), "Vercel Serverless", "gear", "blue")}
  ${statCard("Online Sejak", escapeHtml(shortDate(counters.onlineSince)), "Awal pencatatan", "clock", "dark")}
</div>
<div class="ad-grid ad-g2 ad-mt">
  <div class="ad-card"><h2>Koneksi Supabase</h2>
    <dl class="ad-kv">
      <dt>Host</dt><dd class="mono">${escapeHtml(host)}</dd>
      <dt>API Key</dt><dd class="mono">${escapeHtml((cfg.supabaseKey || "").slice(0, 14))}...</dd>
      <dt>Bucket</dt><dd class="mono">${escapeHtml(cfg.bucket)}</dd>
      <dt>Admin auth</dt><dd>${cfg.adminSecret ? '<span class="ad-pill ok">Terkonfigurasi</span>' : '<span class="ad-pill bad">Kosong</span>'}</dd>
      <dt>Sejak</dt><dd>${escapeHtml(online)}</dd>
    </dl>
  </div>
  <div class="ad-card"><h2>Endpoint</h2><div class="ad-scroll" style="box-shadow:none"><table class="ad-tbl"><tbody>
    ${ep.map(([m, p, d]) => `<tr><td><span class="ad-pill ${m === "GET" ? "info" : "warn"}">${m}</span></td><td class="mono">${escapeHtml(p)}</td><td>${escapeHtml(d)}</td></tr>`).join("")}
  </tbody></table></div></div>
</div>`;
}
