(function (global) {
  "use strict";

  const OPEN_ALIASES = new Set([
    "OPEN", "BARU", "AKTIF", "ACTIVE", "IN PROGRESS", "IN_PROGRESS",
    "DALAM PENANGANAN", "SEDANG DITANGANI", "DIKERJAKAN", "PENANGANAN"
  ]);
  const CLOSE_ALIASES = new Set(["CLOSE", "CLOSED", "RESOLVED", "SELESAI", "DONE", "COMPLETED"]);
  const MONITORING_ALIASES = new Set(["MONITORING", "DALAM PANTAUAN", "PANTAUAN", "UNDER MONITORING"]);

  function normalizeWorkStatus(value, fallback) {
    const text = String(value == null ? "" : value).trim().toUpperCase();
    if (!text && fallback) return normalizeWorkStatus(fallback);
    if (OPEN_ALIASES.has(text)) return "OPEN";
    if (CLOSE_ALIASES.has(text)) return "CLOSE";
    throw new Error("Status pekerjaan harus OPEN atau CLOSE.");
  }

  function normalizeIncidentStatus(value, fallback) {
    const text = String(value == null ? "" : value).trim().toUpperCase();
    if (!text && fallback) return normalizeIncidentStatus(fallback);
    if (MONITORING_ALIASES.has(text)) return "MONITORING";
    return normalizeWorkStatus(text);
  }

  global.ResorWorkStatus = Object.freeze({
    normalizeIncidentStatus: normalizeIncidentStatus,
    normalizeWorkStatus: normalizeWorkStatus
  });
}(window));
