// public/img/conping.js
// SATU-SATUNYA file konfigurasi P4Drop (menggantikan environment variables).
// Dibaca server (lib/config.js) dan juga bisa dimuat browser lewat <script>.
//
// PERINGATAN: file ini ada di folder public, jadi isinya bisa dibuka siapa
// pun di https://domainmu/img/conping.js — termasuk ADMIN_SECRET di bawah.
(function (root) {
  var CONPING = {
    SUPABASE_URL: "https://irqkfomibekcmsmrpymk.supabase.co",
    SUPABASE_KEY: "sb_publishable_J_VZfj7BhVD2_tqbz49LXg_iyy-9FcI",
    SUPABASE_BUCKET: "pajardrop",

    // Password login /admen. 
    ADMIN_SECRET: "pajar",

    MAX_MEDIA_MB: 200,
    MAX_FILE_MB: 1024,
    RATE_LIMIT_PER_MINUTE: 100,
  };

  if (typeof module !== "undefined" && module.exports) module.exports = CONPING;
  if (root) root.CONPING = CONPING;
})(typeof window !== "undefined" ? window : typeof globalThis !== "undefined" ? globalThis : this);
