# Work Order: Isi Form dan Reset

Sumber potongan: [`../work-order.html`](../work-order.html). Nomor baris asli dicantumkan sebelum tiap blok.

## Sinkronisasi ringkasan KET

Baris 1319–1350:

```javascript
      function updateKetSummaryFromSelection() {
        const noteInput = document.getElementById("daily-wo-note");
        if (!noteInput || noteInput.dataset.manual === "true" || keepLoadedKet) return;

        const locCode = getSelectedLocationCode();
        const activeAssets = [];
        document.querySelectorAll("#daily-asset-inputs .asset-card").forEach(function (card) {
          const checkbox = card.querySelector('input[type="checkbox"]');
          const quantityInput = card.querySelector('input[type="number"]');
          const quantity = Number(quantityInput ? quantityInput.value : 0);
          const active = Boolean(checkbox && checkbox.checked) || quantity > 0;
          if (!active) return;

          const title = card.querySelector(".asset-card-title");
          const label = String(card.dataset.assetLabel || (title && title.textContent) || "").trim();
          if (label && activeAssets.indexOf(label) === -1) activeAssets.push(label);
        });

        const extras = ["A94", "A95"].filter(function (code) {
          return isExtraEnabled(code.toLowerCase());
        });
        const parts = [];
        if (locCode) parts.push(locCode);
        if (activeAssets.length) parts.push(activeAssets.join(", "));
        if (extras.length) parts.push(extras.join(", "));
        if (document.getElementById("daily-with-mitra").checked) parts.push("MITRA");
        noteInput.value = parts.join(" - ");

        document.getElementById("daily-ket-mode").textContent = ketManualEdited
          ? "KET manual aktif; perubahan lokasi/aset tidak menimpa teks ini."
          : "Mode otomatis aktif.";
      }
```

## Sinkronisasi state kartu dan KET

Baris 1352–1355:

```javascript
      function syncKetFromSelection() {
        syncAssetCardStates();
        updateKetSummaryFromSelection();
      }
```

## Titik sinkronisasi KET

Baris 1653–1671:

```javascript
      function updateAssetPreset(location) {
        const keys = presetKeysForLocation(location);
        const assetFilter = document.getElementById("daily-asset-filter");
        if (assetFilter) assetFilter.value = "all";
        document.querySelectorAll("[data-asset-card]:not([data-asset-extra-card])").forEach(function (card) {
          const highlighted = keys.indexOf(card.dataset.assetCard) !== -1;
          card.setAttribute("data-preset-active", highlighted ? "true" : "false");
        });
        const selected = LOCATION_OPTIONS.find(function (option) { return option.value === location; });
        document.getElementById("daily-asset-preset-status").textContent = selected
          ? selected.value + ": " + keys.length + " kelompok aset disorot; jumlah tidak diisi otomatis."
          : "Pilih lokasi untuk menyorot kelompok aset terkait.";
        const presetOption = document.querySelector('#daily-asset-filter option[value="preset"]');
        presetOption.disabled = !selected;
        if (!selected) document.getElementById("daily-asset-filter").value = "all";
        renderLocationAssetSummary();
        updateAssetInputAvailability();
        applyAssetFilter();
      }
```

Baris 1808–1833:

```javascript
      function updateDailyPreview() {
        syncKetFromSelection();
        const draft = draftFromForm();
        if (!draft.date) return;
        const preview = calculatePreview(draft);
        document.querySelector("[data-preview-daily]").textContent = formatNumber(draft.total);
        document.querySelector("[data-preview-month]").textContent = formatNumber(preview.monthTotal);
        document.querySelector("[data-preview-kum-assets]").textContent = formatNumber(sumRecapCounts(preview.kumAssets));
        document.querySelector("[data-preview-running]").textContent = formatNumber(preview.runningTotal);
        const tbody = document.getElementById("kum-asset-preview");
        tbody.replaceChildren();
        RECAP_KEYS.forEach(function (key) {
          const asset = ASSET_MASTER.find(function (item) { return item.key === key; });
          const row = document.createElement("tr");
          row.append(
            createElement("td", "px-2 py-1 font-mono text-blue-900", key),
            createElement("td", "px-2 py-1 text-slate-700", asset ? formatNumber(asset.count) : "Pelengkap"),
            createElement("td", "px-2 py-1 text-right font-mono tabular-nums text-slate-900", formatNumber(preview.kumAssets[key]))
          );
          tbody.appendChild(row);
        });
        document.querySelector("[data-preview-target]").textContent =
          "Target bulan " + MONTHS[Number(draft.date.slice(5, 7)) - 1].label + ": " +
          formatNumber(MONTHLY_TARGET) + " WO • target tahunan " + formatNumber(YEARLY_TARGET) +
          " WO. A94/A95 termasuk rekap WO, tetapi di luar 299 aset master.";
      }
```

## Reset checkbox dan jumlah draft

Baris 1689–1713:

```javascript
      function resetDailyAssetCheckboxes() {
        keepLoadedKet = false;
        setKetManualMode(false);
        setAssetInputsEditable(false);
        document.querySelectorAll("#daily-asset-inputs input[type=\"checkbox\"]").forEach(function (checkbox) {
          checkbox.checked = false;
        });
        document.querySelectorAll("#daily-asset-inputs input[type=\"number\"]").forEach(function (input) {
          input.value = "0";
          delete input.dataset.csvBaseline;
        });
        document.querySelectorAll("#daily-asset-inputs .asset-card").forEach(function (card) {
          card.removeAttribute("data-selected");
        });
        ["a94", "a95"].forEach(function (key) {
          setExtraToggleEnabled(key, false);
          const input = document.getElementById("daily-extra-" + key.toUpperCase());
          if (input) {
            input.value = "0";
            input.disabled = true;
          }
        });
        updateAssetInputAvailability();
        syncAssetCardStates();
      }
```

## Memuat data untuk tanggal terpilih

Baris 1835–1891:

```javascript
      function fillFormForDate() {
        const date = document.getElementById("daily-wo-date").value;
        if (!date) return;
        const parts = date.split("-").map(Number);
        const monthIndex = parts[1] - 1;
        const dayNumber = parts[2];
        const monthDays = workOrders && Array.isArray(workOrders.dailyByMonth)
          ? workOrders.dailyByMonth[monthIndex]
          : null;
        const entry = Array.isArray(monthDays)
          ? monthDays.find(function (day) { return day.day === dayNumber; })
          : undefined;
        ketManualEdited = Boolean(entry && entry.local && entry.ketManual);
        const locations = entry && Array.isArray(entry.locations)
          ? entry.locations
          : locationsFromKet(entry && entry.note);
        setSelectedLocations(locations);
        updateAssetPreset(document.getElementById("daily-location").value);
        document.getElementById("daily-with-mitra").checked = entry && typeof entry.withMitra === "boolean"
          ? entry.withMitra
          : /\bMITRA KERJA\b/i.test(String(entry && entry.note || ""));
        document.querySelectorAll("[data-asset-key]").forEach(function (input) {
          const key = input.dataset.assetKey;
          if (key === "a94" || key === "a95") {
            input.value = String(entry && entry[key] || 0);
            delete input.dataset.csvBaseline;
          } else {
            const count = Number(entry && entry.assets && entry.assets[key] || 0);
            input.value = String(count);
            if (entry && !entry.local) input.dataset.csvBaseline = String(count);
            else delete input.dataset.csvBaseline;
          }
        });
        const selectedAssets = entry && Array.isArray(entry.selectedAssets)
          ? entry.selectedAssets
          : entry && entry.local
            ? ASSET_MASTER.filter(function (asset) {
            return Number(entry && entry.assets && entry.assets[asset.key] || 0) > 0;
            }).map(function (asset) { return asset.key; })
            : [];
        setSelectedAssets(selectedAssets);
        const extraToggles = entry && entry.extraToggles
          ? entry.extraToggles
          : {
            a94: Boolean(entry && (entry.extrasEnabled || Number(entry.a94) > 0)),
            a95: Boolean(entry && (entry.extrasEnabled || Number(entry.a95) > 0))
          };
        setExtraToggleEnabled("a94", extraToggles.a94);
        setExtraToggleEnabled("a95", extraToggles.a95);
        document.getElementById("daily-wo-note").value = entry && entry.note || "";
        keepLoadedKet = Boolean(entry);
        setKetManualMode(ketManualEdited);
        document.getElementById("daily-wo-status").textContent = entry
          ? "Tanggal ini sudah memiliki data. Menyimpan akan mengganti angka rekap tanggal tersebut."
          : "Tanggal baru. Masukkan jumlah per aset; A94/A95 tidak menambah jumlah master aset.";
        updateDailyPreview();
      }
```

## Changelog

- 2026-12-23 — Akses bulan di `fillFormForDate()` dibuat aman; reset kini membersihkan flag manual tanpa sinkronisasi KET tambahan. Uji Playwright 420×900 pada 2026-12-22: perubahan jumlah aset dan A94 memperbarui KET, lalu Reset mengosongkan catatan, aset, angka pelengkap, dan mode manual.
- 2026-12-23 — Ketersediaan checkbox aset dan toggle A94/A95 tidak lagi terikat pada mode Edit; input jumlah A94/A95 mengikuti toggle. Playwright 420×900 tanpa Edit memverifikasi perubahan checkbox/A95 dan Reset.
- 2026-12-23 — Playwright 420×900 mengonfirmasi sinkronisasi KET otomatis untuk lokasi/aset, Reset membuat KET kosong dan kartu netral, serta teks manual bertahan saat preview diperbarui.
