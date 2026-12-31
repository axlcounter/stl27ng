(function (global) {
  "use strict";

  if (!global.ResorSyncQueue) {
    console.error("UI antrean sync tidak dapat dimuat: ResorSyncQueue belum tersedia.");
    return;
  }

  const queue = global.ResorSyncQueue;
  const dialog = document.createElement("dialog");
  dialog.setAttribute("data-sync-queue-dialog", "");
  dialog.setAttribute("aria-labelledby", "sync-queue-title");
  dialog.className = "max-h-[90vh] w-[calc(100%-2rem)] max-w-3xl overflow-hidden rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-0 text-light-on-surface shadow-xl";
  dialog.style.maxHeight = "calc(100vh - 2rem)";
  dialog.style.width = "min(48rem, calc(100vw - 2rem))";
  dialog.innerHTML =
    '<div class="flex max-h-[90vh] flex-col">' +
      '<header class="flex items-start justify-between gap-3 border-b border-light-outline-variant px-4 py-4 sm:px-6">' +
        '<div class="min-w-0"><h2 id="sync-queue-title" class="font-headline text-headline-md text-light-primary">Antrean sinkronisasi</h2>' +
          '<p class="mt-1 font-body text-body-sm text-light-on-surface-variant">Pilih pengiriman otomatis atau gunakan tombol secara manual.</p></div>' +
        '<div class="flex shrink-0 gap-2">' +
          '<button type="button" data-sync-queue-refresh aria-label="Muat ulang antrean" class="inline-flex h-9 w-9 items-center justify-center rounded border border-light-outline-variant hover:bg-light-surface-container"><span class="material-symbols-outlined" aria-hidden="true">refresh</span></button>' +
          '<button type="button" data-sync-queue-close aria-label="Tutup antrean" class="inline-flex h-9 w-9 items-center justify-center rounded border border-light-outline-variant hover:bg-light-surface-container"><span class="material-symbols-outlined" aria-hidden="true">close</span></button>' +
        '</div>' +
      '</header>' +
      '<div class="overflow-y-auto px-4 py-4 sm:px-6">' +
        '<section aria-label="Ringkasan antrean" class="grid grid-cols-3 gap-2 sm:gap-3">' +
          '<div class="rounded-md border border-light-outline-variant bg-light-surface-container-low p-3"><span class="block font-label text-label-sm text-light-on-surface-variant">Pending</span><strong data-queue-total="pending" class="font-headline text-headline-md text-light-primary">0</strong></div>' +
          '<div class="rounded-md border border-light-outline-variant bg-light-surface-container-low p-3"><span class="block font-label text-label-sm text-light-on-surface-variant">Synced</span><strong data-queue-total="synced" class="font-headline text-headline-md text-light-primary">0</strong></div>' +
          '<div class="rounded-md border border-light-outline-variant bg-light-surface-container-low p-3"><span class="block font-label text-label-sm text-light-on-surface-variant">Unsupported</span><strong data-queue-total="unsupported" class="font-headline text-headline-md text-light-secondary">0</strong></div>' +
        '</section>' +
        '<p data-sync-queue-status role="status" aria-live="polite" class="mt-3 font-body text-body-sm text-light-on-surface-variant"></p>' +
        '<p data-sync-queue-error role="status" aria-live="polite" class="mt-2 break-words rounded bg-light-surface-container px-3 py-2 font-body text-body-sm text-light-on-surface-variant"></p>' +
        '<label class="mt-3 flex cursor-pointer items-start gap-2 rounded-md border border-light-outline-variant bg-light-surface-container-low px-3 py-3">' +
          '<input data-sync-queue-auto-send type="checkbox" class="mt-0.5 h-4 w-4 shrink-0 accent-kai-orange">' +
          '<span><span class="block font-label text-label-sm text-light-on-surface">Kirim otomatis saat simpan</span>' +
            '<span class="mt-0.5 block font-body text-body-sm text-light-on-surface-variant">Mati secara default; item dikirim setelah jeda singkat saat diaktifkan.</span></span>' +
        '</label>' +
        '<div class="mt-4 flex flex-wrap items-center justify-between gap-2">' +
          '<label for="sync-queue-filter" class="font-label text-label-sm text-light-on-surface-variant">Tipe item</label>' +
          '<select id="sync-queue-filter" data-sync-queue-filter class="min-w-36 rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 font-label text-label-sm text-light-on-surface">' +
            '<option value="all">Semua</option><option value="wo">WO</option><option value="incident">Gangguan</option><option value="incident_photo">Foto Gangguan</option><option value="ibpr">IBPR</option>' +
          '</select>' +
        '</div>' +
        '<div data-sync-queue-items class="mt-3 flex max-h-[45vh] flex-col gap-2 overflow-y-auto" aria-live="polite"></div>' +
      '</div>' +
      '<footer class="flex flex-col-reverse gap-2 border-t border-light-outline-variant px-4 py-3 sm:flex-row sm:justify-end sm:px-6">' +
        '<button type="button" data-sync-queue-close class="rounded border border-light-outline-variant px-4 py-2 font-label text-label-sm text-light-primary hover:bg-light-surface-container">Tutup</button>' +
        '<button type="button" data-sync-queue class="rounded bg-kai-orange px-4 py-2 font-label text-label-sm text-on-kai-orange hover:bg-light-secondary hover:text-light-on-secondary">Kirim antrean</button>' +
      '</footer>' +
    '</div>';
  dialog.firstElementChild.style.maxHeight = "calc(100vh - 2rem)";
  dialog.firstElementChild.style.display = "flex";
  dialog.firstElementChild.children[1].style.flex = "1";
  dialog.firstElementChild.children[1].style.minHeight = "0";
  document.body.appendChild(dialog);

  const filter = dialog.querySelector("[data-sync-queue-filter]");
  const list = dialog.querySelector("[data-sync-queue-items]");
  const statusText = dialog.querySelector("[data-sync-queue-status]");
  const errorText = dialog.querySelector("[data-sync-queue-error]");
  const autoSendCheckbox = dialog.querySelector("[data-sync-queue-auto-send]");
  const typeNames = { wo: "WO", incident: "Gangguan", incident_photo: "Foto Gangguan", ibpr: "IBPR" };
  const incidentPhotoStageLabels = {
    handling: "Penanganan",
    open: "Awal / 0%",
    cause: "Penyebab",
    close: "Hasil Akhir / 100%"
  };
  const workOrderAssetLabels = {
    wesel: "WSL",
    neg_cek: "NC",
    p_dalam: "PDSM",
    cd: "CD",
    sinyal: "SNY",
    deteksi_ka: "DTK",
    sal_kawat: "SKW",
    coo_1m: "COO",
    coo_6m: "COO6",
    pintu: "PTL",
    t_jpl: "JPL",
    ptds: "PTDS",
    ptls: "PTLS",
    optik: "FO",
    ws_3m: "WS3",
    base_6m: "BS6",
    ws_1y: "WS1"
  };
  const triggers = [];
  autoSendCheckbox.checked = queue.getAutoSendEnabled();

  function makeTrigger(header) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "relative ml-auto inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-current text-current focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current";
    button.style.borderColor = "currentColor";
    button.setAttribute("data-sync-queue-trigger", "");
    button.setAttribute("aria-label", "Buka antrean sinkronisasi");
    button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("aria-expanded", "false");
    button.innerHTML =
      '<span class="material-symbols-outlined text-[20px]" aria-hidden="true">sync</span>' +
      '<span data-sync-queue-count class="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-kai-orange px-1 text-center font-mono text-[9px] leading-4 text-on-kai-orange">0</span>' +
      '<span data-sync-queue-error-indicator hidden class="absolute -left-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-light-surface-container-lowest bg-light-error"></span>';
    header.appendChild(button);
    triggers.push(button);
  }

  document.querySelectorAll("header").forEach(function (header) {
    if (header.closest("dialog") || !header.querySelector("h1") || header.hasAttribute("data-sync-queue-header")) return;
    header.setAttribute("data-sync-queue-header", "");
    makeTrigger(header);
  });

  function appendText(parent, tagName, text, className) {
    const element = document.createElement(tagName);
    element.textContent = text;
    if (className) element.className = className;
    parent.appendChild(element);
    return element;
  }

  function itemSummary(item) {
    const payload = item.payload || {};
    if (item.type === "wo") {
      let scope = item.scope_key;
      if (scope) {
        try {
          scope = scope.split("|").map(decodeURIComponent).join(" · ");
        } catch (error) {
          scope = item.scope_key;
        }
      }
      return [
        payload.date,
        scope || [payload.sheetTab, payload.yearMonth].filter(Boolean).join(" · "),
        payload.location || payload.lokasi
      ].filter(Boolean).join(" · ") || "Work Order " + item.id;
    }
    if (item.type === "incident") {
      return [
        payload.location || payload.lokasi,
        payload.asset || payload.aset,
        [payload.date || payload.tanggal, payload.time].filter(Boolean).join(" "),
        payload.title || payload.summary
      ].filter(Boolean).join(" · ") || "Gangguan " + item.id;
    }
    if (item.type === "incident_photo") {
      return [
        "ID gangguan " + payload.incident_id,
        incidentPhotoStageLabels[payload.stage] || payload.stage
      ].filter(Boolean).join(" · ");
    }
    return [
      payload.location || payload.lokasi,
      payload.asset || payload.aset,
      payload.date || payload.tanggal,
      payload.hazard || payload.bahaya
    ].filter(Boolean).join(" · ") || "Temuan IBPR " + item.id;
  }

  function formatTimestamp(value) {
    const timestamp = Date.parse(value || "");
    return Number.isFinite(timestamp) ? new Date(timestamp).toLocaleString("id-ID") : String(value || "Waktu tidak tersedia");
  }

  function workOrderCountSummary(payload) {
    const activeCounts = [];
    let total = 0;
    const assets = payload.assets && typeof payload.assets === "object" && !Array.isArray(payload.assets)
      ? payload.assets
      : {};

    Object.keys(assets).forEach(function (key) {
      const count = Number(assets[key]);
      if (!Number.isFinite(count) || count <= 0) return;
      total += count;
      const label = Object.prototype.hasOwnProperty.call(workOrderAssetLabels, key)
        ? workOrderAssetLabels[key]
        : key.toUpperCase();
      activeCounts.push(label + ": " + count.toLocaleString("id-ID"));
    });

    ["a94", "a95"].forEach(function (key) {
      const count = Number(payload[key]);
      if (!Number.isFinite(count) || count <= 0) return;
      total += count;
      const label = key === "a94"
        ? "A94 — Pengawasan Mitra Kerja / Perbaikan"
        : "A95 — Pemeriksa Hasil Perawatan";
      activeCounts.push(label + ": " + count.toLocaleString("id-ID"));
    });

    return "Total: " + total.toLocaleString("id-ID") + " WO" +
      (activeCounts.length ? " · " + activeCounts.join(" · ") : " · tanpa aset aktif");
  }

  function renderItems(items) {
    list.replaceChildren();
    if (!items.length) {
      appendText(list, "p", "Tidak ada item untuk filter ini.", "rounded-md border border-dashed border-light-outline-variant px-4 py-8 text-center font-body text-body-sm text-light-on-surface-variant");
      return;
    }

    items.forEach(function (item) {
      const card = document.createElement("article");
      card.className = "rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-3";
      const payload = item.payload || {};
      const top = document.createElement("div");
      top.className = "flex flex-wrap items-center justify-between gap-2";
      const type = appendText(top, "span", typeNames[item.type] || item.type, "rounded-full bg-light-surface-container px-2.5 py-1 font-label text-label-sm text-light-primary");
      type.setAttribute("aria-label", "Tipe " + (typeNames[item.type] || item.type));
      const unsupported = item.type === "ibpr" && item.status === "pending";
      appendText(
        top,
        "span",
        unsupported ? "Pending · belum didukung" : item.status === "synced" ? "Synced" : "Pending",
        "rounded-full px-2.5 py-1 font-label text-label-sm " +
          (item.status === "synced" ? "bg-success-container text-on-success-container" :
            unsupported ? "bg-warning-container text-on-warning-container" : "bg-info-container text-light-primary")
      );
      card.appendChild(top);
      appendText(card, "p", itemSummary(item), "mt-2 break-words font-label text-label-sm text-light-on-surface");
      if (item.type === "wo") {
        const note = typeof payload.note === "string" && payload.note.trim()
          ? payload.note.trim()
          : "Tanpa keterangan";
        appendText(card, "p", note, "mt-1 break-words whitespace-normal font-body text-xs text-slate-600");
        appendText(card, "p", workOrderCountSummary(payload), "mt-1 break-words whitespace-normal font-body text-xs text-slate-600");
      }
      if (item.type === "incident_photo") {
        if (payload.note) {
          appendText(card, "p", payload.note, "mt-1 break-words whitespace-normal font-body text-xs text-slate-600");
        }
        if (item.status === "synced" && item.result && item.result.viewUrl) {
          const link = document.createElement("a");
          link.href = item.result.viewUrl;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = "Buka foto di Google Drive";
          link.className = "mt-2 inline-flex font-label text-label-sm font-semibold text-light-primary underline";
          card.appendChild(link);
        }
      }
      appendText(card, "p", "Diperbarui: " + formatTimestamp(item.updated_at), "mt-1 font-body text-body-sm text-light-on-surface-variant");
      if (item.last_error) {
        appendText(card, "p", "Gagal: " + item.last_error, "mt-2 break-words rounded bg-light-error-container px-2.5 py-2 font-body text-body-sm text-light-error");
      } else if (unsupported) {
        appendText(card, "p", "Belum didukung oleh endpoint sinkronisasi; item tetap tersimpan sebagai pending.", "mt-2 font-body text-body-sm text-on-warning-container");
      }
      list.appendChild(card);
    });
  }

  function renderQueue() {
    let items;
    try {
      items = queue.read();
    } catch (error) {
      statusText.textContent = "Antrean tidak dapat dibaca: " + error.message;
      errorText.textContent = "Error terakhir: " + error.message;
      list.replaceChildren();
      appendText(list, "p", error.message, "rounded-md bg-light-error-container px-3 py-3 font-body text-body-sm text-light-error");
      return;
    }

    const pending = items.filter(function (item) { return item.status === "pending"; });
    const synced = items.filter(function (item) { return item.status === "synced"; });
    const unsupported = pending.filter(function (item) { return item.type === "ibpr"; });
    const errors = pending.filter(function (item) { return item.last_error; }).sort(function (left, right) {
      return Date.parse(left.last_error_at || left.updated_at) -
        Date.parse(right.last_error_at || right.updated_at);
    });
    dialog.querySelector('[data-queue-total="pending"]').textContent = String(pending.length);
    dialog.querySelector('[data-queue-total="synced"]').textContent = String(synced.length);
    dialog.querySelector('[data-queue-total="unsupported"]').textContent = String(unsupported.length);

    const currentFilter = filter.value;
    const visibleItems = items.filter(function (item) {
      return currentFilter === "all" || item.type === currentFilter;
    }).sort(function (left, right) {
      if (left.status !== right.status) return left.status === "pending" ? -1 : 1;
      return Date.parse(right.updated_at) - Date.parse(left.updated_at);
    });
    renderItems(visibleItems);

    const preferenceError = queue.getLastError();
    const message = errors.length
      ? "Error pertama: " + errors[0].last_error +
        (errors.length > 1 ? " · Error terbaru: " + errors[errors.length - 1].last_error : "")
      : preferenceError ? "Error terakhir: " + preferenceError : "Error terakhir: Tidak ada.";
    errorText.textContent = message;
    const hasError = errors.length > 0 || Boolean(preferenceError);
    errorText.classList.toggle("bg-light-error-container", hasError);
    errorText.classList.toggle("text-light-error", hasError);
    errorText.classList.toggle("bg-light-surface-container", !hasError);
    errorText.classList.toggle("text-light-on-surface-variant", !hasError);
    statusText.textContent = pending.length
      ? pending.length + " pending · " + synced.length + " synced · " + unsupported.length + " unsupported."
      : "Tidak ada item pending · " + synced.length + " synced.";
    triggers.forEach(function (trigger) {
      const count = trigger.querySelector("[data-sync-queue-count]");
      count.textContent = pending.length > 99 ? "99+" : String(pending.length);
      trigger.setAttribute(
        "aria-label",
        "Buka antrean sinkronisasi, " + pending.length + " pending" +
          (errors.length ? ", ada kegagalan sinkronisasi" : "")
      );
    });
  }

  triggers.forEach(function (trigger) {
    trigger.addEventListener("click", function () {
      renderQueue();
      dialog.showModal();
      trigger.setAttribute("aria-expanded", "true");
    });
  });
  dialog.querySelectorAll("[data-sync-queue-close]").forEach(function (button) {
    button.addEventListener("click", function () { dialog.close(); });
  });
  dialog.querySelector("[data-sync-queue-refresh]").addEventListener("click", function () {
    queue.refresh();
    renderQueue();
  });
  filter.addEventListener("change", renderQueue);
  autoSendCheckbox.addEventListener("change", function () {
    try {
      queue.setAutoSendEnabled(autoSendCheckbox.checked);
      renderQueue();
    } catch (error) {
      autoSendCheckbox.checked = queue.getAutoSendEnabled();
      queue.reportError("Preferensi kirim otomatis gagal disimpan: " + error.message);
      renderQueue();
    }
  });
  global.addEventListener("resor-sync-auto-send-change", function () {
    autoSendCheckbox.checked = queue.getAutoSendEnabled();
    renderQueue();
  });
  global.addEventListener("resor-sync-queue-status-change", renderQueue);
  dialog.addEventListener("click", function (event) {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", function () {
    triggers.forEach(function (trigger) { trigger.setAttribute("aria-expanded", "false"); });
  });
  global.addEventListener("resor-sync-queue-change", renderQueue);
  global.addEventListener("storage", function (event) {
    if (event.key === queue.queueKey || event.key === null) renderQueue();
    if (event.key === queue.autoSendKey) {
      autoSendCheckbox.checked = queue.getAutoSendEnabled();
      renderQueue();
    }
  });
  queue.refresh();
  renderQueue();
}(window));
