// public/js/admin.js — interaksi dashboard admin (drawer, preview modal, bulk select)
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  // ---------- Drawer (mobile) ----------
  document.addEventListener("click", function (e) {
    if (e.target.closest("[data-nav-toggle]")) { document.body.classList.toggle("nav-open"); return; }
    if (e.target.closest(".ad-scrim")) document.body.classList.remove("nav-open");
  });

  // ---------- Flash auto-hide ----------
  var flash = $(".ad-flash");
  if (flash) setTimeout(function () { flash.style.transition = "opacity .4s"; flash.style.opacity = "0"; setTimeout(function () { flash.remove(); }, 450); }, 4200);

  // ---------- Konfirmasi ----------
  document.addEventListener("submit", function (e) {
    var msg = e.target.getAttribute("data-confirm");
    if (msg && !window.confirm(msg)) e.preventDefault();
  });

  // ---------- Copy ----------
  function abs(u) { try { return new URL(u, location.origin).href; } catch (x) { return u; } }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-copy-url]");
    if (!b) return;
    e.stopPropagation();
    var v = abs(b.getAttribute("data-copy-url"));
    if (window.p4CopyText) window.p4CopyText(v);
    else if (navigator.clipboard) navigator.clipboard.writeText(v);
  });

  // ---------- Bulk select ----------
  var bulk = $("#adBulk");
  function updateBulk() {
    if (!bulk) return;
    var n = $$(".js-pick:checked").length;
    bulk.classList.toggle("show", n > 0);
    var c = $("#adBulkCount");
    if (c) c.textContent = n + " dipilih";
  }
  document.addEventListener("change", function (e) {
    if (e.target.classList.contains("js-pick")) updateBulk();
    if (e.target.id === "adPickAll") {
      $$(".js-pick").forEach(function (c) { c.checked = e.target.checked; });
      updateBulk();
    }
  });
  var clr = $("#adBulkClear");
  if (clr) clr.addEventListener("click", function () {
    $$(".js-pick").forEach(function (c) { c.checked = false; });
    var all = $("#adPickAll"); if (all) all.checked = false;
    updateBulk();
  });

  // ---------- Preview modal ----------
  var modal = $("#adModal");
  if (!modal) return;
  var items = [];
  var idx = -1;

  function collect() { items = $$(".js-item"); }
  function data(el) { try { return JSON.parse(el.getAttribute("data-f")); } catch (x) { return null; } }
  function set(sel, txt) { var n = $(sel, modal); if (n) n.textContent = txt; }

  function iconSvg(kind) {
    var paths = {
      file: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8l-5-5Z"/><path d="M14 3v5h5"/>',
      audio: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
      zip: '<path d="M3 7h18v12H3zM3 7l2-3h14l2 3"/><path d="M12 10v5"/>'
    };
    return '<svg class="ad-ico" viewBox="0 0 24 24">' + (paths[kind] || paths.file) + "</svg>";
  }

  function open(i) {
    collect();
    if (i < 0 || i >= items.length) return;
    idx = i;
    var f = data(items[i]);
    if (!f) return;

    var stage = $("#adStage", modal);
    stage.className = "ad-stage";
    var arrows = $(".ad-nav-arrows", modal);
    while (stage.firstChild) stage.removeChild(stage.firstChild);
    var direct = /^https?:\/\//i.test(f.direct || "") ? f.direct : "";

    function mk(tag, attrs) {
      var n = document.createElement(tag);
      Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
      return n;
    }
    function extBox(kind, label) {
      var d = mk("div", { "class": "ad-ext" });
      d.innerHTML = iconSvg(kind);
      var b = mk("b"); b.textContent = label; d.appendChild(b);
      return d;
    }
    if (f.type === "image" && direct) { stage.classList.add("checker"); stage.appendChild(mk("img", { alt: "", src: direct })); }
    else if (f.type === "video" && direct) stage.appendChild(mk("video", { controls: "", playsinline: "", preload: "metadata", src: direct }));
    else if (f.type === "audio" && direct) { stage.appendChild(extBox("audio", f.ext)); stage.appendChild(mk("audio", { controls: "", preload: "metadata", src: direct })); }
    else stage.appendChild(extBox(["zip", "rar", "7z", "tar", "gz"].indexOf(f.ext) > -1 ? "zip" : "file", f.ext || "file"));
    if (arrows) stage.appendChild(arrows);

    set("#adName", f.name);
    set("#adKind", f.kind === "media" ? "Media" : "File");
    set("#adSize", f.size);
    set("#adMime", f.mime);
    set("#adUp", f.up);
    set("#adExp", f.exp || "Permanen");
    set("#adDl", String(f.dl));
    set("#adId", f.id);
    set("#adDesc", f.desc || "-");
    var st = $("#adState", modal);
    st.textContent = f.state === "expired" ? "Expired" : "Aktif";
    st.className = "ad-pill " + (f.state === "expired" ? "bad" : "ok");

    var link = $("#adLink", modal); link.href = f.url; link.textContent = abs(f.url);
    $("#adOpen", modal).href = direct || "#";
    $("#adDownload", modal).href = f.kind === "file" ? f.url + "?dl=1" : (direct || "#");
    if (f.kind === "media") $("#adDownload", modal).setAttribute("download", f.name);
    else $("#adDownload", modal).removeAttribute("download");
    $("#adCopy", modal).setAttribute("data-copy-url", f.url);

    $$("input[name=id]", modal).forEach(function (n) { n.value = f.id; });
    $("#adRenameName", modal).value = f.name;
    $("#adRenameDesc", modal).value = f.desc || "";
    $("#adExtendBox", modal).style.display = f.kind === "file" ? "" : "none";
    $$("input[name=back]", modal).forEach(function (n) { n.value = location.pathname + location.search; });

    modal.classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function close() {
    modal.classList.remove("open");
    document.body.style.overflow = "";
    var s = $("#adStage", modal);
    if (s) { $$("video,audio", s).forEach(function (m) { try { m.pause(); } catch (x) {} }); }
  }

  function step(d) {
    if (idx < 0) return;
    var n = idx + d;
    if (n < 0) n = items.length - 1;
    if (n >= items.length) n = 0;
    open(n);
  }

  document.addEventListener("click", function (e) {
    var it = e.target.closest(".js-item");
    if (it && !e.target.closest("a,button,input,label")) {
      collect();
      open(items.indexOf(it));
      return;
    }
    if (e.target.closest("[data-modal-close]") || e.target === modal) close();
    if (e.target.closest("[data-modal-prev]")) step(-1);
    if (e.target.closest("[data-modal-next]")) step(1);
  });
  document.addEventListener("keydown", function (e) {
    if (!modal.classList.contains("open")) return;
    var tag = (e.target.tagName || "").toLowerCase();
    if (e.key === "Escape") close();
    if (tag === "input" || tag === "textarea" || tag === "select") return;
    if (e.key === "ArrowLeft") step(-1);
    if (e.key === "ArrowRight") step(1);
  });

  // ?open=<id> langsung buka preview
  var want = new URLSearchParams(location.search).get("open");
  if (want) {
    collect();
    for (var i = 0; i < items.length; i++) {
      var d = data(items[i]);
      if (d && d.id === want) { open(i); break; }
    }
  }
})();
