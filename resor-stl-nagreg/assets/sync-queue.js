(function (global) {
  "use strict";

  const QUEUE_KEY = "syncQueue";
  const AUTO_SEND_KEY = "resor-stl-sync-auto-send";
  const AUTO_SEND_DELAY = 1500;
  const SYNC_ENDPOINT = "https://script.google.com/macros/s/AKfycbxYfaWvIFVKWgHk_TxjC8iDDK-lRE-wMzlg9QGrVBBhPHx-q5trVjnK2AlbEVBhBLlnKw/exec";
  let sending = false;
  let sendPromise = null;
  let autoSendEnabled = false;
  let autoSendTimer = null;
  const autoSendPendingIds = new Set();
  let statusMessage = null;
  let lastErrorMessage = "";

  function validateQueue(queue) {
    if (!Array.isArray(queue)) throw new Error("Format syncQueue harus berupa daftar.");
    queue.forEach(function (item, index) {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        throw new Error("Item syncQueue ke-" + (index + 1) + " tidak valid.");
      }
      if (typeof item.id !== "string" || !item.id) throw new Error("Item syncQueue tidak memiliki ID.");
      if (item.type !== "wo" && item.type !== "incident" && item.type !== "ibpr" &&
        item.type !== "incident_photo") {
        throw new Error("Jenis item syncQueue tidak dikenal.");
      }
      if (item.status !== "pending" && item.status !== "synced") throw new Error("Status item syncQueue tidak valid.");
      if (!item.updated_at || !Number.isFinite(Date.parse(item.updated_at))) {
        throw new Error("Timestamp updated_at pada syncQueue tidak valid.");
      }
      if (!item.payload || typeof item.payload !== "object" || Array.isArray(item.payload)) {
        throw new Error("Payload item syncQueue tidak valid.");
      }
      if (item.type === "wo") {
        item.payload.status = global.ResorWorkStatus
          ? global.ResorWorkStatus.normalizeWorkStatus(item.payload.status, "OPEN")
          : String(item.payload.status || "OPEN").toUpperCase();
        if (item.payload.status !== "OPEN" && item.payload.status !== "CLOSE") {
          throw new Error("Status pekerjaan pada syncQueue tidak valid.");
        }
      }
      if (item.type === "incident") {
        item.payload.status = global.ResorWorkStatus
          ? global.ResorWorkStatus.normalizeIncidentStatus(item.payload.status, "OPEN")
          : String(item.payload.status || "OPEN").toUpperCase();
        if (item.payload.status !== "OPEN" && item.payload.status !== "CLOSE" &&
          item.payload.status !== "MONITORING") {
          throw new Error("Status gangguan pada syncQueue tidak valid.");
        }
        item.payload.is_recurring = item.payload.is_recurring === true;
        item.payload.monitoring = item.payload.status === "MONITORING";
        if (item.payload.time !== undefined && item.payload.time !== null && item.payload.time !== "" &&
          (typeof item.payload.time !== "string" ||
            !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(item.payload.time))) {
          throw new Error("Waktu kejadian pada item gangguan harus berformat HH:mm.");
        }
      }
      if (item.type === "wo") {
        const sheetTab = item.payload.sheetTab;
        const yearMonth = item.payload.yearMonth;
        if (sheetTab !== undefined && (typeof sheetTab !== "string" || !sheetTab.trim())) {
          throw new Error("sheetTab item WO harus berupa nama tab.");
        }
        if (yearMonth !== undefined && !/^\d{4}-\d{2}$/.test(yearMonth)) {
          throw new Error("yearMonth item WO harus berformat YYYY-MM.");
        }
        if (sheetTab && yearMonth &&
          (typeof item.payload.date !== "string" || item.payload.date.slice(0, 7) !== yearMonth)) {
          throw new Error("Tanggal item WO tidak sesuai dengan yearMonth.");
        }
        const expectedScope = sheetTab && yearMonth
          ? encodeURIComponent(sheetTab) + "|" + yearMonth
          : "";
        if (item.scope_key && item.scope_key !== expectedScope) {
          throw new Error("scope_key item WO tidak sesuai dengan tab dan bulan.");
        }
      }
      if (item.type === "ibpr" &&
        (typeof item.payload.idempotency_key !== "string" || !item.payload.idempotency_key)) {
        throw new Error("Payload IBPR tidak memiliki idempotency_key.");
      }
      if (item.type === "incident_photo") {
        const payload = item.payload;
        const photo = payload.photo;
        if (typeof payload.incident_id !== "string" || !payload.incident_id.trim()) {
          throw new Error("Payload foto gangguan tidak memiliki incident_id.");
        }
        if (["handling", "open", "cause", "close"].indexOf(payload.stage) === -1) {
          throw new Error("Stage foto gangguan tidak valid.");
        }
        if (typeof payload.idempotency_key !== "string" || !payload.idempotency_key.trim()) {
          throw new Error("Payload foto gangguan tidak memiliki idempotency_key.");
        }
        if (!photo || typeof photo !== "object" || Array.isArray(photo)) {
          throw new Error("Metadata foto gangguan tidak valid.");
        }
        if (item.status === "pending" &&
          (typeof photo.dataUrl !== "string" ||
            !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo.dataUrl) ||
            photo.dataUrl.length > 360000)) {
          throw new Error("Foto gangguan pending harus berupa JPEG terkompresi yang valid.");
        }
      }
    });
    return queue;
  }

  function readQueue() {
    const serialized = global.localStorage.getItem(QUEUE_KEY);
    if (serialized === null) return [];
    let queue;
    try {
      queue = JSON.parse(serialized);
    } catch (error) {
      throw new Error("JSON syncQueue tidak dapat dibaca: " + error.message);
    }
    return validateQueue(queue);
  }

  function requireLoginForAction() {
    if (!global.ResorAuth) throw new Error("Modul autentikasi tidak tersedia.");
    return global.ResorAuth.requireLogin();
  }

  function writeQueue(queue) {
    validateQueue(queue);
    global.localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    global.dispatchEvent(new CustomEvent("resor-sync-queue-change"));
  }

  function scheduleAutoSend(id) {
    if (!autoSendEnabled || !id) return;
    autoSendPendingIds.add(id);
    if (autoSendTimer !== null) global.clearTimeout(autoSendTimer);
    autoSendTimer = global.setTimeout(runAutoSend, AUTO_SEND_DELAY);
  }

  function runAutoSend() {
    autoSendTimer = null;
    if (!autoSendEnabled || !autoSendPendingIds.size) return;
    if (sending || sendPromise) {
      autoSendTimer = global.setTimeout(runAutoSend, AUTO_SEND_DELAY);
      return;
    }

    const itemIds = Array.from(autoSendPendingIds);
    autoSendPendingIds.clear();
    sending = true;
    statusMessage = { text: "Mengirim item yang baru disimpan otomatis…", isError: false };
    refreshUI();
    sendPending(itemIds).then(function (result) {
      const remainingError = latestItemError(readQueue());
      lastErrorMessage = result.errors.length
        ? result.errors[0].message
        : remainingError ? remainingError.last_error : "";
      statusMessage = {
        text: "Pengiriman otomatis selesai: " + result.sent + " terkirim, " +
          result.failed + " gagal, " + result.skipped + " IBPR dilewati; " +
          result.pending + " masih pending." +
          (result.errors.length ? " Error pertama: " + result.errors[0].message : ""),
        isError: result.failed > 0 || result.skipped > 0
      };
    }).catch(function (error) {
      console.error("Gagal mengirim antrean otomatis:", error);
      reportError("Pengiriman otomatis gagal; item tetap pending: " + error.message);
    }).finally(function () {
      sending = false;
      refreshUI();
    });
  }

  function createQueueId() {
    if (global.crypto && typeof global.crypto.randomUUID === "function") {
      return global.crypto.randomUUID();
    }
    return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
  }

  function enqueue(type, payload) {
    if (!requireLoginForAction()) throw new Error("Login diperlukan untuk mengubah antrean sync.");
    if (type !== "wo" && type !== "incident" && type !== "ibpr" && type !== "incident_photo") {
      throw new Error("Jenis antrean harus wo, incident, ibpr, atau incident_photo.");
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new Error("Payload antrean harus berupa objek.");
    }

    const copy = JSON.parse(JSON.stringify(payload));
    const queue = readQueue();
    if (type === "wo") {
      copy.status = global.ResorWorkStatus
        ? global.ResorWorkStatus.normalizeWorkStatus(copy.status, "OPEN")
        : String(copy.status || "OPEN").toUpperCase();
      if (copy.status !== "OPEN" && copy.status !== "CLOSE") {
        throw new Error("Status pekerjaan harus OPEN atau CLOSE.");
      }
    }
    if (type === "incident") {
      copy.status = global.ResorWorkStatus
        ? global.ResorWorkStatus.normalizeIncidentStatus(copy.status, "OPEN")
        : String(copy.status || "OPEN").toUpperCase();
      copy.is_recurring = copy.is_recurring === true;
      copy.monitoring = copy.status === "MONITORING";
      if (copy.status !== "OPEN" && !String(copy.closing_action || "").trim()) {
        throw new Error("closing_action wajib untuk status CLOSE atau MONITORING.");
      }
    }
    if (type === "wo") {
      if (typeof copy.sheetTab !== "string" || !copy.sheetTab.trim() ||
        typeof copy.yearMonth !== "string" || !/^\d{4}-\d{2}$/.test(copy.yearMonth) ||
        typeof copy.date !== "string" || copy.date.slice(0, 7) !== copy.yearMonth) {
        throw new Error("Antrean WO wajib memiliki sheetTab, date, dan yearMonth yang cocok.");
      }
    }
    if (type === "ibpr") {
      if (typeof copy.idempotency_key !== "string" || !copy.idempotency_key) {
        throw new Error("Payload IBPR wajib memiliki idempotency_key.");
      }
      const existing = queue.find(function (item) {
        return item.type === "ibpr" && item.payload.idempotency_key === copy.idempotency_key;
      });
      if (existing) {
        if (existing.status === "pending") scheduleAutoSend(existing.id);
        return existing;
      }
    }
    if (type === "incident_photo") {
      if (typeof copy.incident_id !== "string" || !copy.incident_id.trim() ||
        ["handling", "open", "cause", "close"].indexOf(copy.stage) === -1 ||
        typeof copy.idempotency_key !== "string" || !copy.idempotency_key.trim() ||
        !copy.photo || typeof copy.photo.dataUrl !== "string" ||
        !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(copy.photo.dataUrl) ||
        copy.photo.dataUrl.length > 360000) {
        throw new Error("Payload foto gangguan belum lengkap atau tidak valid.");
      }
      const existing = queue.find(function (item) {
        return item.type === "incident_photo" &&
          item.payload.idempotency_key === copy.idempotency_key;
      });
      if (existing) {
        if (existing.status === "pending") scheduleAutoSend(existing.id);
        return existing;
      }
    }
    if (type === "incident" && copy.idempotency_key) {
      const existing = queue.find(function (item) {
        return item.type === "incident" && item.payload.idempotency_key === copy.idempotency_key;
      });
      if (existing) {
        if (existing.status === "pending") scheduleAutoSend(existing.id);
        return existing;
      }
    }

    const item = {
      id: createQueueId(),
      type: type,
      scope_key: type === "wo"
        ? encodeURIComponent(copy.sheetTab) + "|" + copy.yearMonth
        : "",
      status: "pending",
      updated_at: new Date().toISOString(),
      payload: copy
    };
    queue.push(item);
    statusMessage = null;
    writeQueue(queue);
    scheduleAutoSend(item.id);
    return item;
  }

  function sendPending(itemIds) {
    if (sendPromise) return sendPromise;
    const currentPromise = sendPendingItems(itemIds);
    sendPromise = currentPromise;
    currentPromise.then(function () {
      if (sendPromise === currentPromise) sendPromise = null;
    }, function () {
      if (sendPromise === currentPromise) sendPromise = null;
    });
    return currentPromise;
  }

  async function sendPendingItems(itemIds) {
    if (!requireLoginForAction()) throw new Error("Login diperlukan untuk mengirim antrean sync.");
    if (!SYNC_ENDPOINT) throw new Error("Endpoint sync belum dikonfigurasi.");
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/.test(SYNC_ENDPOINT)) {
      throw new Error("Endpoint sync harus berupa URL Web App Apps Script /exec.");
    }

    const pending = readQueue().filter(function (item) {
      return item.status === "pending" && item.type !== "ibpr" &&
        (!itemIds || itemIds.indexOf(item.id) !== -1);
    });
    let sent = 0;
    let failed = 0;
    const errors = [];
    for (const item of pending) {
      try {
        if (item.type === "incident" && item.payload.status !== "OPEN" &&
          !String(item.payload.closing_action || "").trim()) {
          throw new Error("Item gangguan CLOSE/MONITORING lama tidak memiliki closing_action; lengkapi penutupan sebelum sync.");
        }
        if (!global.ResorAppsScriptApi) throw new Error("Modul pembaca respons Apps Script tidak tersedia.");
        const isIncidentPhoto = item.type === "incident_photo";
        const requestBody = isIncidentPhoto
          ? {
            action: "incident_photo",
            id: item.id,
            status: item.status,
            updated_at: item.updated_at,
            payload: item.payload
          }
          : item;
        const result = await global.ResorAppsScriptApi.request(SYNC_ENDPOINT, {
          method: "POST",
          // Keep this CORS-simple so the browser does not send an OPTIONS preflight.
          headers: { "Content-Type": "text/plain;charset=UTF-8" },
          body: JSON.stringify(requestBody)
        }, isIncidentPhoto ? "unggah foto gangguan" : "kirim antrean");
        if (isIncidentPhoto) {
          if (result.action !== "incident_photo" || result.id !== item.id ||
            result.incident_id !== item.payload.incident_id ||
            result.stage !== item.payload.stage ||
            result.idempotency_key !== item.payload.idempotency_key ||
            typeof result.fileId !== "string" || !result.fileId.trim() ||
            typeof result.viewUrl !== "string" || !/^https:\/\/drive\.google\.com\//.test(result.viewUrl) ||
            !result.synced_at || !Number.isFinite(Date.parse(result.synced_at))) {
            throw new Error("Respons upload foto tidak mengonfirmasi file, tahap, atau idempotency_key.");
          }
        } else if (result.type !== item.type || result.id !== item.id) {
          throw new Error("Kontrak respons sync tidak cocok dengan item antrean.");
        }
        if (item.type === "incident" && result.status !== item.payload.status) {
          throw new Error("Respons sync tidak mengonfirmasi status " + item.payload.status + ".");
        }
        if (!isIncidentPhoto &&
          (!result.result || typeof result.result !== "object" || Array.isArray(result.result))) {
          throw new Error("Respons sync tidak memiliki hasil item yang valid.");
        }
        if (item.type === "wo" &&
          (result.result.date !== item.payload.date ||
            result.result.sheetTab !== item.payload.sheetTab ||
            result.result.yearMonth !== item.payload.yearMonth)) {
          throw new Error("Respons sync WO tidak cocok dengan tanggal dan scope antrean.");
        }
        if (item.type === "incident" && result.result.status !== item.payload.status) {
          throw new Error("Respons sync tidak mengonfirmasi status " + item.payload.status + ".");
        }
        if (item.type === "incident" && result.result.id !== item.id) {
          throw new Error("Respons sync gangguan tidak cocok dengan ID antrean.");
        }
        if (item.type === "incident" && item.payload.time &&
          result.result.time !== item.payload.time) {
          throw new Error("Respons sync tidak mengonfirmasi waktu kejadian.");
        }
        if (item.type === "incident" && item.payload.idempotency_key &&
          result.result.idempotency_key !== item.payload.idempotency_key) {
          throw new Error("Respons sync gangguan tidak mengonfirmasi idempotency_key.");
        }
        if (!isIncidentPhoto && (!result.synced_at || !Number.isFinite(Date.parse(result.synced_at)))) {
          throw new Error("Respons sync tidak memiliki synced_at yang valid.");
        }

        const latestQueue = readQueue();
        const index = latestQueue.findIndex(function (queued) { return queued.id === item.id; });
        if (index === -1) throw new Error("Item antrean berubah saat proses kirim berlangsung.");
        if (latestQueue[index].status === "pending") {
          latestQueue[index] = Object.assign({}, latestQueue[index], {
            status: "synced",
            synced_at: result.synced_at
          });
          if (isIncidentPhoto) {
            latestQueue[index].result = {
              fileId: result.fileId,
              viewUrl: result.viewUrl,
              stage: result.stage,
              incident_id: result.incident_id,
              idempotency_key: result.idempotency_key,
              uploaded_at: result.uploaded_at || result.synced_at
            };
            if (latestQueue[index].payload.photo) {
              delete latestQueue[index].payload.photo.dataUrl;
            }
          }
          delete latestQueue[index].last_error;
          delete latestQueue[index].last_error_at;
          writeQueue(latestQueue);
        }
        sent++;
      } catch (error) {
        failed++;
        errors.push({ id: item.id, message: error.message });
          storeItemError(item.id, error.message);
        console.error("Gagal mengirim item antrean " + item.id + ":", error);
      }
    }
    const latestQueue = readQueue();
    return {
      sent: sent,
      failed: failed,
      errors: errors,
      skipped: latestQueue.filter(function (item) {
        return item.status === "pending" && item.type === "ibpr";
      }).length,
      pending: latestQueue.filter(function (item) { return item.status === "pending"; }).length
    };
  }

  function updateIncident(id, payload) {
    if (!requireLoginForAction()) throw new Error("Login diperlukan untuk mengubah status gangguan.");
    if (typeof id !== "string" || !id.trim()) throw new Error("ID gangguan wajib diisi.");
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new Error("Payload gangguan harus berupa objek.");
    }
    const copy = JSON.parse(JSON.stringify(payload));
    copy.status = global.ResorWorkStatus
      ? global.ResorWorkStatus.normalizeIncidentStatus(copy.status)
      : String(copy.status || "").toUpperCase();
    if (copy.status !== "OPEN" && copy.status !== "CLOSE" && copy.status !== "MONITORING") {
      throw new Error("Status gangguan harus OPEN, MONITORING, atau CLOSE.");
    }
    const updatedAt = new Date().toISOString();
    copy.updated_at = updatedAt;
    copy.is_recurring = copy.is_recurring === true;
    copy.monitoring = copy.status === "MONITORING";
    if (copy.status !== "OPEN" && !String(copy.closing_action || "").trim()) {
      throw new Error("closing_action wajib untuk status CLOSE atau MONITORING.");
    }
    if (copy.status === "CLOSE" || copy.status === "MONITORING") {
      copy.closed_at = copy.closed_at || updatedAt;
    } else {
      copy.closed_at = "";
    }
    const queue = readQueue();
    const existing = queue.find(function (item) { return item.id === id && item.type === "incident"; });
    if (existing) {
      if (!copy.idempotency_key && (existing.payload.idempotency_key || existing.idempotency_key)) {
        copy.idempotency_key = existing.payload.idempotency_key || existing.idempotency_key;
      }
      existing.payload = Object.assign({}, existing.payload, copy);
      existing.updated_at = updatedAt;
      existing.status = "pending";
      delete existing.last_error;
      delete existing.last_error_at;
    } else {
      queue.push({
        id: id,
        type: "incident",
        scope_key: "",
        status: "pending",
        updated_at: updatedAt,
        payload: copy
      });
    }
    statusMessage = null;
    writeQueue(queue);
    scheduleAutoSend(id);
    return queue.find(function (item) { return item.id === id && item.type === "incident"; });
  }

  function cancelIncidentPhotoUpload(idempotencyKey) {
    if (!requireLoginForAction()) throw new Error("Login diperlukan untuk mengubah antrean foto gangguan.");
    if (typeof idempotencyKey !== "string" || !idempotencyKey.trim()) {
      throw new Error("idempotency_key foto wajib diisi untuk pembatalan.");
    }
    const queue = readQueue();
    const cancelledIds = queue.filter(function (item) {
      return item.type === "incident_photo" && item.status === "pending" &&
        item.payload.idempotency_key === idempotencyKey;
    }).map(function (item) { return item.id; });
    if (!cancelledIds.length) return 0;
    cancelledIds.forEach(function (id) { autoSendPendingIds.delete(id); });
    writeQueue(queue.filter(function (item) { return cancelledIds.indexOf(item.id) === -1; }));
    return cancelledIds.length;
  }

  function getAutoSendEnabled() {
    return autoSendEnabled;
  }

  function setAutoSendEnabled(enabled) {
    if (typeof enabled !== "boolean") throw new Error("Preferensi kirim otomatis harus boolean.");
    global.localStorage.setItem(AUTO_SEND_KEY, enabled ? "true" : "false");
    autoSendEnabled = enabled;
    if (!enabled) {
      if (autoSendTimer !== null) global.clearTimeout(autoSendTimer);
      autoSendTimer = null;
      autoSendPendingIds.clear();
    }
    statusMessage = {
      text: enabled
        ? "Kirim otomatis saat simpan aktif."
        : "Mode manual aktif; item dikirim saat tombol ditekan.",
      isError: false
    };
    global.dispatchEvent(new CustomEvent("resor-sync-auto-send-change"));
    refreshUI();
    return autoSendEnabled;
  }

  function storeItemError(id, message) {
    try {
      const queue = readQueue();
      const item = queue.find(function (queued) { return queued.id === id; });
      if (!item || item.status !== "pending") return;
      item.last_error = String(message);
      item.last_error_at = new Date().toISOString();
      writeQueue(queue);
    } catch (error) {
      console.error("Gagal menyimpan error item antrean " + id + ":", error);
    }
  }

  function setStatus(message, isError) {
    document.querySelectorAll("[data-sync-queue-status]").forEach(function (element) {
      element.textContent = message;
      element.classList.toggle("text-light-error", Boolean(isError));
      element.classList.toggle("text-light-on-surface-variant", !isError);
    });
  }

  function setPendingCount(count) {
    document.querySelectorAll("[data-sync-queue-count]").forEach(function (element) {
      element.textContent = String(count);
    });
  }

  function setLastError(message) {
    document.querySelectorAll("[data-sync-queue-error]").forEach(function (element) {
      element.textContent = message ? "Error terakhir: " + message : "Error terakhir: Tidak ada.";
      element.classList.toggle("bg-light-error-container", Boolean(message));
      element.classList.toggle("text-light-error", Boolean(message));
      element.classList.toggle("bg-light-surface-container", !message);
      element.classList.toggle("text-light-on-surface-variant", !message);
      element.hidden = false;
    });
    document.querySelectorAll("[data-sync-queue-error-indicator]").forEach(function (element) {
      element.hidden = !message;
      element.title = message ? "Ada kegagalan sinkronisasi" : "";
    });
  }

  function latestItemError(items) {
    return items.filter(function (item) {
      return item.status === "pending" && item.last_error;
    }).sort(function (left, right) {
      return Date.parse(left.last_error_at || left.updated_at) -
        Date.parse(right.last_error_at || right.updated_at);
    }).pop();
  }

  function refreshUI() {
    let queue;
    try {
      queue = readQueue();
    } catch (error) {
      lastErrorMessage = error.message;
      setStatus("Antrean sync bermasalah: " + error.message, true);
      setPendingCount("!");
      setLastError(lastErrorMessage);
      document.querySelectorAll("[data-sync-queue]").forEach(function (button) {
        button.disabled = true;
        button.textContent = "Kirim antrean";
      });
      return;
    }

    const pending = queue.filter(function (item) { return item.status === "pending"; }).length;
    const synced = queue.length - pending;
    const itemError = latestItemError(queue);
    const visibleError = itemError ? itemError.last_error : lastErrorMessage;
    setPendingCount(pending > 99 ? "99+" : pending);
    setLastError(visibleError);
    const defaultMessage = "Antrean lokal: " + pending + " pending, " + synced + " synced." +
      (SYNC_ENDPOINT
        ? autoSendEnabled ? " Kirim otomatis aktif." : " Pengiriman hanya lewat tombol."
        : " Endpoint belum dikonfigurasi.");
    setStatus(statusMessage ? statusMessage.text : defaultMessage, statusMessage && statusMessage.isError);
    document.querySelectorAll("[data-sync-queue]").forEach(function (button) {
      button.disabled = sending;
      button.textContent = sending ? "Mengirim antrean…" : "Kirim antrean";
    });
  }

  async function handleManualSend() {
    try {
      if (!requireLoginForAction()) return;
    } catch (error) {
      console.error("Aksi antrean sync ditolak:", error);
      lastErrorMessage = error.message;
      statusMessage = { text: error.message, isError: true };
      refreshUI();
      return;
    }
    if (sending) return;
    let pending;
    try {
      pending = readQueue().filter(function (item) {
        return item.status === "pending";
      });
    } catch (error) {
      console.error("Gagal membaca antrean sync:", error);
      lastErrorMessage = error.message;
      statusMessage = { text: "Antrean sync bermasalah: " + error.message, isError: true };
      refreshUI();
      return;
    }
    const sendable = pending.filter(function (item) { return item.type !== "ibpr"; });
    const unsupported = pending.length - sendable.length;
    if (!sendable.length) {
      statusMessage = {
        text: unsupported
          ? unsupported + " item IBPR tidak didukung endpoint dan tetap pending."
          : "Tidak ada item pending untuk dikirim.",
        isError: Boolean(unsupported)
      };
      refreshUI();
      return;
    }
    sending = true;
    statusMessage = {
      text: "Mengirim " + sendable.length + " item yang didukung secara manual…" +
        (unsupported ? " " + unsupported + " item IBPR tetap pending." : ""),
      isError: false
    };
    refreshUI();
    try {
      const result = await sendPending();
      const remainingError = latestItemError(readQueue());
      lastErrorMessage = result.errors.length ? result.errors[0].message :
        (remainingError ? remainingError.last_error : "");
      statusMessage = {
        text: "Pengiriman selesai: " + result.sent + " terkirim, " + result.failed +
          " gagal, " + result.skipped + " IBPR dilewati; " + result.pending + " masih pending." +
          (result.errors.length ? " Error pertama: " + result.errors[0].message : ""),
        isError: result.failed > 0 || result.skipped > 0
      };
    } catch (error) {
      console.error("Gagal mengirim antrean sync:", error);
      lastErrorMessage = error.message;
      statusMessage = { text: "Antrean tetap pending: " + error.message, isError: true };
    } finally {
      sending = false;
      refreshUI();
    }
  }

  function reportError(message) {
    lastErrorMessage = String(message);
    statusMessage = { text: String(message), isError: true };
    refreshUI();
    global.dispatchEvent(new CustomEvent("resor-sync-queue-status-change"));
  }

  document.addEventListener("click", function (event) {
    const button = event.target.closest("[data-sync-queue]");
    if (!button) return;
    event.preventDefault();
    handleManualSend();
  });
  global.addEventListener("resor-sync-queue-change", refreshUI);
  global.addEventListener("storage", function (event) {
    if (event.key === QUEUE_KEY || event.key === null) refreshUI();
    if (event.key === AUTO_SEND_KEY) {
      autoSendEnabled = event.newValue === "true";
      if (!autoSendEnabled) {
        if (autoSendTimer !== null) global.clearTimeout(autoSendTimer);
        autoSendTimer = null;
        autoSendPendingIds.clear();
      }
      global.dispatchEvent(new CustomEvent("resor-sync-auto-send-change"));
      refreshUI();
    }
  });
  try {
    autoSendEnabled = global.localStorage.getItem(AUTO_SEND_KEY) === "true";
  } catch (error) {
    lastErrorMessage = "Preferensi kirim otomatis tidak dapat dibaca: " + error.message;
    statusMessage = { text: lastErrorMessage, isError: true };
    console.error("Preferensi kirim otomatis tidak dapat dibaca:", error);
  }
  refreshUI();

  global.ResorSyncQueue = {
    enqueue: enqueue,
    updateIncident: updateIncident,
    cancelIncidentPhotoUpload: cancelIncidentPhotoUpload,
    read: readQueue,
    sendPending: sendPending,
    refresh: refreshUI,
    reportError: reportError,
    getAutoSendEnabled: getAutoSendEnabled,
    setAutoSendEnabled: setAutoSendEnabled,
    getLastError: function () { return lastErrorMessage; },
    endpoint: SYNC_ENDPOINT,
    queueKey: QUEUE_KEY,
    autoSendKey: AUTO_SEND_KEY
  };
}(window));
