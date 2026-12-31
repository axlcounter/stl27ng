(function () {
  "use strict";

  const settings = window.ResorSettings;
  const $ = function (selector, root) { return (root || document).querySelector(selector); };
  const $$ = function (selector, root) { return Array.from((root || document).querySelectorAll(selector)); };
  const numberFormat = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });
  let config = settings.getConfig();

  function isAdmin() {
    return window.ResorAuth.isAdmin();
  }

  function showStatus(message, isError, type) {
    window.ResorNotifications.show(message, type || (isError ? "error" : "success"));
  }

  function makeField(labelText, input, className) {
    const label = document.createElement("label");
    label.className = "flex min-w-0 flex-col gap-1 font-label text-label-sm text-light-on-surface-variant " + (className || "");
    label.append(document.createTextNode(labelText), input);
    return label;
  }

  function makeInput(value, type, attributes) {
    const input = document.createElement("input");
    input.type = type || "text";
    input.value = value;
    input.className = "w-full rounded border border-light-outline-variant bg-white px-3 py-2 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/20";
    Object.keys(attributes || {}).forEach(function (key) {
      input.setAttribute(key, attributes[key]);
    });
    return input;
  }

  function renderAssetEditor() {
    const root = $("[data-asset-editor]");
    root.replaceChildren();
    config.assets.forEach(function (asset) {
      const row = document.createElement("div");
      row.className = "grid grid-cols-1 gap-3 border-b border-light-outline-variant py-3 last:border-0 md:grid-cols-[minmax(12rem,2fr)_7rem_minmax(9rem,1fr)_8rem_8rem] md:items-end";
      row.dataset.assetKey = asset.key;
      row.appendChild(makeField("Nama aset", makeInput(asset.label, "text", {
        "data-asset-field": "label",
        maxlength: "120",
        required: "required"
      })));
      row.appendChild(makeField("Jumlah aset", makeInput(String(asset.count), "number", {
        "data-asset-field": "count",
        min: "0",
        max: "1000000",
        step: "1",
        required: "required"
      })));

      const frequency = document.createElement("select");
      frequency.dataset.assetField = "frequency";
      frequency.className = "w-full rounded border border-light-outline-variant bg-white px-3 py-2 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/20";
      settings.frequencies.forEach(function (option) {
        const element = document.createElement("option");
        element.value = option.key;
        element.textContent = option.label;
        element.selected = option.key === asset.frequency;
        frequency.appendChild(element);
      });
      row.appendChild(makeField("Frekuensi", frequency));

      const monthly = document.createElement("p");
      monthly.className = "rounded bg-light-surface-container px-3 py-2 font-mono text-mono-sm text-light-primary";
      monthly.dataset.assetTarget = "monthly";
      const yearly = document.createElement("p");
      yearly.className = "rounded bg-light-surface-container px-3 py-2 font-mono text-mono-sm text-light-primary";
      yearly.dataset.assetTarget = "yearly";
      row.appendChild(makeField("WO / bulan", monthly));
      row.appendChild(makeField("WO / tahun", yearly));
      root.appendChild(row);

      row.querySelectorAll("[data-asset-field='count'], [data-asset-field='frequency']").forEach(function (input) {
        input.addEventListener("input", updateAssetTargets);
        input.addEventListener("change", updateAssetTargets);
      });
    });
    updateAssetTargets();
  }

  function updateAssetTargets() {
    let totalCount = 0;
    let totalMonthly = 0;
    let totalYearly = 0;
    $$("[data-asset-key]", $("[data-asset-editor]")).forEach(function (row) {
      const count = Number(row.querySelector("[data-asset-field='count']").value) || 0;
      const frequency = row.querySelector("[data-asset-field='frequency']").value;
      const targets = settings.calculateTargets(count, frequency);
      row.querySelector("[data-asset-target='monthly']").textContent = numberFormat.format(targets.monthly);
      row.querySelector("[data-asset-target='yearly']").textContent = numberFormat.format(targets.yearly);
      totalCount += count;
      totalMonthly += targets.monthly;
      totalYearly += targets.yearly;
    });
    $("[data-asset-total-count]").textContent = numberFormat.format(totalCount);
    $("[data-asset-total-monthly]").textContent = numberFormat.format(totalMonthly);
    $("[data-asset-total-yearly]").textContent = numberFormat.format(totalYearly);
  }

  function captureAssets() {
    const rows = $$("[data-asset-key]", $("[data-asset-editor]"));
    const updated = rows.map(function (row) {
      return {
        key: row.dataset.assetKey,
        label: row.querySelector("[data-asset-field='label']").value,
        count: Number(row.querySelector("[data-asset-field='count']").value),
        frequency: row.querySelector("[data-asset-field='frequency']").value
      };
    });
    if (rows.some(function (row) {
      return !row.querySelector("[data-asset-field='label']").reportValidity() ||
        !row.querySelector("[data-asset-field='count']").reportValidity();
    })) {
      return null;
    }
    return updated;
  }

  function saveSettings(candidate) {
    if (!window.ResorAuth.isAdmin()) {
      showStatus("Perubahan Pengaturan hanya dapat disimpan oleh admin NIPP 50330 (KUPT).", true, "warning");
      return false;
    }
    try {
      const result = settings.saveConfig(candidate);
      config = settings.getConfig();
      showStatus(result.message, false);
      return true;
    } catch (error) {
      console.error("Gagal menyimpan Pengaturan:", error);
      showStatus(error.message, true);
      return false;
    }
  }

  function renderResort() {
    $("#resort-name").value = config.resort.name;
    $("#resort-region").value = config.resort.region;
    $("#resort-context").value = config.resort.contextLabel;
  }

  function collectUsers() {
    const cards = $$("[data-user-card]");
    const users = cards.map(function (card) {
      const permissions = {};
      $$("[data-user-permission]", card).forEach(function (checkbox) {
        permissions[checkbox.dataset.userPermission] = checkbox.checked;
      });
      return {
        nipp: card.querySelector("[data-user-field='nipp']").value.trim(),
        nama: card.querySelector("[data-user-field='nama']").value.trim(),
        jabatan: card.querySelector("[data-user-field='jabatan']").value.trim(),
        role: card.querySelector("[data-user-field='role']").value.trim(),
        permissions: permissions
      };
    });
    const nipps = users.map(function (user) { return user.nipp; });
    if (nipps.some(function (nipp) { return !/^\d{1,12}$/.test(nipp); })) {
      throw new Error("NIPP user wajib berisi 1–12 angka.");
    }
    if (new Set(nipps).size !== nipps.length) throw new Error("NIPP user tidak boleh duplikat.");
    if (users.some(function (user) { return !user.nama || !user.jabatan || !user.role; })) {
      throw new Error("Nama, jabatan, dan role wajib diisi untuk setiap user.");
    }
    if (!nipps.includes("50330")) throw new Error("Akun admin NIPP 50330 tidak dapat dihapus.");
    return users;
  }

  function renderUsers() {
    const root = $("[data-user-editor]");
    root.replaceChildren();
    config.users.forEach(function (user, index) {
      const card = document.createElement("article");
      card.className = "rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-4";
      card.dataset.userCard = "";
      card.dataset.userIndex = String(index);

      const top = document.createElement("div");
      top.className = "grid grid-cols-1 gap-3 md:grid-cols-4";
      const nipp = makeInput(user.nipp, "text", {
        "data-user-field": "nipp",
        inputmode: "numeric",
        pattern: "[0-9]{1,12}",
        maxlength: "12",
        required: "required"
      });
      if (user.nipp === "50330") {
        nipp.disabled = true;
        nipp.title = "NIPP admin KUPT tidak dapat diubah.";
      }
      top.appendChild(makeField("NIPP", nipp));
      top.appendChild(makeField("Nama", makeInput(user.nama, "text", {
        "data-user-field": "nama",
        maxlength: "100",
        required: "required"
      })));
      top.appendChild(makeField("Jabatan", makeInput(user.jabatan, "text", {
        "data-user-field": "jabatan",
        maxlength: "100",
        required: "required"
      })));
      top.appendChild(makeField("Role", makeInput(user.role, "text", {
        "data-user-field": "role",
        maxlength: "100",
        required: "required"
      })));
      card.appendChild(top);

      const permissions = document.createElement("fieldset");
      permissions.className = "mt-4";
      const legend = document.createElement("legend");
      legend.className = "mb-2 font-label text-label-sm font-semibold text-light-on-surface";
      legend.textContent = "Izin modul";
      permissions.appendChild(legend);
      const grid = document.createElement("div");
      grid.className = "grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5";
      settings.modules.forEach(function (module) {
        const label = document.createElement("label");
        label.className = "flex items-center gap-2 rounded border border-light-outline-variant px-2.5 py-2 font-body text-body-sm text-light-on-surface";
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = user.permissions[module.key] !== false;
        checkbox.dataset.userPermission = module.key;
        checkbox.className = "rounded border-light-outline-variant text-light-primary focus:ring-light-primary";
        checkbox.disabled = user.nipp === "50330";
        label.append(checkbox, document.createTextNode(module.label));
        grid.appendChild(label);
      });
      permissions.appendChild(grid);
      card.appendChild(permissions);

      const actions = document.createElement("div");
      actions.className = "mt-3 flex justify-end";
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Hapus user";
      remove.className = "rounded border border-light-error px-3 py-1.5 font-label text-label-sm text-light-error hover:bg-light-error-container disabled:cursor-not-allowed disabled:opacity-50";
      remove.disabled = user.nipp === "50330" || !isAdmin();
      remove.addEventListener("click", function () {
        if (!requireUserAdmin()) return;
        try {
          config.users = collectUsers();
          config.users.splice(Number(card.dataset.userIndex), 1);
          renderUsers();
          showStatus("User dihapus dari formulir. Tekan Simpan izin untuk menyimpan perubahan.", false);
        } catch (error) {
          showStatus(error.message, true);
        }
      });
      actions.appendChild(remove);
      card.appendChild(actions);
      root.appendChild(card);
    });
    if (!config.users.length) {
      root.textContent = "Belum ada user dalam daftar.";
    }
  }

  function requireUserAdmin() {
    if (!window.ResorAuth.requireLogin()) return false;
    if (!window.ResorAuth.isAdmin()) {
      showStatus("Aksi User & Akses ditolak. Masuk dengan admin KUPT NIPP 50330.", true, "warning");
      return false;
    }
    return true;
  }

  const maintenanceSettings = window.ResorMaintenanceSettings;
  const maintenancePanel = $("#panel-maintenance");
  let maintenanceConfig = maintenanceSettings ? maintenanceSettings.getDefault() : null;

  function showMaintenanceStatus(message, isError) {
    const element = $("[data-maintenance-settings-status]");
    if (!element) return;
    element.textContent = message;
    element.classList.toggle("border-light-error", Boolean(isError));
    element.classList.toggle("bg-light-error-container", Boolean(isError));
    element.classList.toggle("text-light-on-error-container", Boolean(isError));
    element.classList.toggle("text-light-on-surface-variant", !isError);
  }

  function maintenanceDirty() {
    showMaintenanceStatus("Ada perubahan belum disimpan. Klik Simpan Pengaturan untuk menerapkan.", false);
  }

  function renderMaintenanceCategories() {
    const root = $("[data-maintenance-category-editor]", maintenancePanel);
    root.replaceChildren();
    maintenanceConfig.categories.forEach(function (category) {
      const row = document.createElement("tr");
      row.className = "maintenance-category-row";
      row.dataset.maintenanceCategoryRow = category.key;
      const title = document.createElement("th");
      title.scope = "row";
      title.className = "px-3 py-3";
      const code = document.createElement("span");
      code.className = "block font-label text-label-sm text-light-primary";
      code.textContent = category.shortCode;
      const name = document.createElement("span");
      name.className = "block font-body text-body-sm text-light-on-surface-variant";
      name.textContent = category.label;
      title.append(code, name);

      const cycleCell = document.createElement("td");
      cycleCell.className = "px-3 py-3";
      const cycle = document.createElement("select");
      cycle.dataset.maintenanceCycle = "";
      cycle.className = "w-full rounded border border-light-outline-variant bg-white px-2 py-2 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/20";
      [
        { value: "2w", label: "2 Mingguan" },
        { value: "1m", label: "1 Bulanan" },
        { value: "3m", label: "3 Bulanan" },
        { value: "6m", label: "6 Bulanan" },
        { value: "1y", label: "1 Tahunan" }
      ].forEach(function (optionData) {
        const option = document.createElement("option");
        option.value = optionData.value;
        option.textContent = optionData.label;
        option.selected = optionData.value === category.cycle;
        cycle.appendChild(option);
      });
      cycle.addEventListener("change", function () {
        maintenanceConfig.categories.find(function (item) { return item.key === category.key; }).cycle = cycle.value;
        maintenanceDirty();
      });
      cycleCell.appendChild(cycle);

      const frequencyCell = document.createElement("td");
      frequencyCell.className = "px-3 py-3";
      const frequency = document.createElement("input");
      frequency.type = "number";
      frequency.min = "0";
      frequency.max = "31";
      frequency.step = "1";
      frequency.required = true;
      frequency.value = String(category.monthlyFreq);
      frequency.dataset.maintenanceFrequency = "";
      frequency.className = "w-28 rounded border border-light-outline-variant px-2 py-2 font-mono text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/20";
      frequency.setAttribute("aria-label", "Target frekuensi per bulan " + category.label);
      frequency.addEventListener("change", function () {
        if (!frequency.reportValidity()) return;
        const value = Number(frequency.value);
        maintenanceConfig.categories.find(function (item) { return item.key === category.key; }).monthlyFreq = value;
        maintenanceDirty();
      });
      frequencyCell.appendChild(frequency);

      const enabledCell = document.createElement("td");
      enabledCell.className = "px-3 py-3 text-center";
      const enabled = document.createElement("input");
      enabled.type = "checkbox";
      enabled.checked = category.enabled;
      enabled.dataset.maintenanceEnabled = "";
      enabled.className = "h-5 w-5 accent-kai-orange";
      enabled.setAttribute("aria-label", "Aktifkan kategori " + category.label);
      enabled.addEventListener("change", function () {
        maintenanceConfig.categories.find(function (item) { return item.key === category.key; }).enabled = enabled.checked;
        maintenanceDirty();
      });
      enabledCell.appendChild(enabled);
      row.append(title, cycleCell, frequencyCell, enabledCell);
      root.appendChild(row);
    });
  }

  function renderStationMatrix() {
    const root = $("[data-station-matrix-container]", maintenancePanel);
    const table = document.createElement("table");
    table.className = "w-full min-w-[780px] border-collapse text-center";
    const head = document.createElement("thead");
    head.className = "bg-light-surface-container-low";
    const headerRow = document.createElement("tr");
    const categoryHead = document.createElement("th");
    categoryHead.scope = "col";
    categoryHead.className = "sticky left-0 z-20 min-w-[12rem] border-b border-light-outline-variant bg-light-surface-container-low px-3 py-3 text-left font-label text-label-sm text-light-on-surface-variant";
    categoryHead.textContent = "Kategori / Aset";
    headerRow.appendChild(categoryHead);

    maintenanceSettings.stations.forEach(function (station) {
      const cell = document.createElement("th");
      cell.scope = "col";
      cell.className = "min-w-[7rem] border-b border-light-outline-variant px-2 py-2";
      const label = document.createElement("span");
      label.className = "block font-label text-label-sm text-light-primary";
      label.textContent = station.key;
      const location = document.createElement("span");
      location.className = "block font-body text-[10px] text-light-on-surface-variant";
      location.textContent = station.label;
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "admin-only-action mt-1 rounded px-2 py-1 font-label text-[10px] text-light-primary hover:bg-light-primary/10 disabled:cursor-not-allowed disabled:opacity-50";
      toggle.textContent = "Toggle aset";
      toggle.setAttribute("aria-label", "Toggle semua aset di " + station.label);
      toggle.addEventListener("click", function () {
        const allKeys = maintenanceSettings.categories.map(function (category) { return category.key; });
        const current = maintenanceConfig.stationAssets[station.key];
        maintenanceConfig.stationAssets[station.key] = current.length === allKeys.length ? [] : allKeys;
        renderStationMatrix();
        maintenanceDirty();
      });
      const count = document.createElement("span");
      count.className = "block font-mono text-[10px] text-light-on-surface-variant";
      count.dataset.stationAssetCount = station.key;
      cell.append(label, location, toggle, count);
      headerRow.appendChild(cell);
    });
    head.appendChild(headerRow);
    table.appendChild(head);

    const body = document.createElement("tbody");
    body.className = "divide-y divide-light-outline-variant";
    maintenanceSettings.categories.forEach(function (category) {
      const row = document.createElement("tr");
      const labelCell = document.createElement("th");
      labelCell.scope = "row";
      labelCell.className = "sticky left-0 z-10 border-r border-light-outline-variant bg-white px-3 py-2 text-left";
      const code = document.createElement("span");
      code.className = "block font-label text-label-sm text-light-primary";
      code.textContent = category.shortCode;
      const categoryName = document.createElement("span");
      categoryName.className = "block font-body text-[10px] text-light-on-surface-variant";
      categoryName.textContent = category.label;
      labelCell.append(code, categoryName);
      row.appendChild(labelCell);

      maintenanceSettings.stations.forEach(function (station) {
        const cell = document.createElement("td");
        cell.className = "px-2 py-2";
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = maintenanceConfig.stationAssets[station.key].indexOf(category.key) >= 0;
        checkbox.className = "admin-only-action h-5 w-5 cursor-pointer accent-kai-orange disabled:cursor-not-allowed";
        checkbox.dataset.stationAsset = station.key;
        checkbox.dataset.categoryKey = category.key;
        checkbox.setAttribute("aria-label", category.shortCode + " tersedia di " + station.label);
        checkbox.addEventListener("change", function () {
          const current = maintenanceConfig.stationAssets[station.key];
          if (checkbox.checked && current.indexOf(category.key) < 0) current.push(category.key);
          if (!checkbox.checked) {
            maintenanceConfig.stationAssets[station.key] = current.filter(function (key) {
              return key !== category.key;
            });
          }
          updateStationAssetCount(station.key);
          maintenanceDirty();
        });
        cell.appendChild(checkbox);
        row.appendChild(cell);
      });
      body.appendChild(row);
    });
    table.appendChild(body);
    root.replaceChildren(table);
    maintenanceSettings.stations.forEach(function (station) { updateStationAssetCount(station.key); });
    applyAdminRestrictions();
  }

  function updateStationAssetCount(stationKey) {
    const element = $("[data-station-asset-count='" + stationKey + "']", maintenancePanel);
    if (element) {
      element.textContent = maintenanceConfig.stationAssets[stationKey].length +
        "/" + maintenanceSettings.categories.length + " aset";
    }
  }

  function renderMaintenance(configValue, errorMessage) {
    if (!maintenanceSettings || !maintenancePanel) return;
    maintenanceConfig = maintenanceSettings.normalize(configValue);
    $("[data-maintenance-summary-rule]", maintenancePanel).value = maintenanceConfig.summaryRule;
    renderMaintenanceCategories();
    renderStationMatrix();
    showMaintenanceStatus(errorMessage
      ? "Pengaturan rusak/tidak terbaca; default digunakan. " + errorMessage
      : "Pengaturan tersimpan. Perubahan baru berlaku setelah disimpan.", Boolean(errorMessage));
  }

  function collectMaintenanceConfig() {
    const next = maintenanceSettings.normalize(maintenanceConfig);
    next.summaryRule = $("[data-maintenance-summary-rule]", maintenancePanel).value;
    $$("tr[data-maintenance-category-row]", maintenancePanel).forEach(function (row) {
      const category = next.categories.find(function (item) {
        return item.key === row.dataset.maintenanceCategoryRow;
      });
      if (!category) return;
      category.cycle = $("[data-maintenance-cycle]", row).value;
      category.monthlyFreq = Number($("[data-maintenance-frequency]", row).value);
      category.enabled = $("[data-maintenance-enabled]", row).checked;
    });
    return maintenanceSettings.normalize(next);
  }

  function activateTab(button) {
    const panelId = button.getAttribute("aria-controls");
    $$(".settings-tab").forEach(function (tab) {
      const selected = tab === button;
      tab.setAttribute("aria-selected", String(selected));
      tab.classList.toggle("bg-light-primary", selected);
      tab.classList.toggle("text-light-on-primary", selected);
      tab.classList.toggle("text-light-on-surface-variant", !selected);
    });
    $$("[data-settings-panel]").forEach(function (panel) {
      panel.hidden = panel.id !== panelId;
    });
  }

  function applyAdminRestrictions() {
    $$(".admin-only-fieldset").forEach(function (fieldset) {
      fieldset.disabled = !isAdmin();
    });
    $$(".admin-only-action").forEach(function (button) {
      button.disabled = !isAdmin();
      button.title = isAdmin() ? "" : "Hanya admin KUPT NIPP 50330 yang dapat mengubah Pengaturan.";
    });
    if (maintenancePanel) {
      maintenancePanel.querySelectorAll("input, select, button").forEach(function (control) {
        control.disabled = !isAdmin();
      });
    }
  }

  document.addEventListener("pointerdown", function (event) {
    if (isAdmin()) return;
    const target = event.target instanceof Element
      ? event.target
      : document.elementFromPoint(event.clientX, event.clientY);
    if (!(target instanceof Element)) return;
    const pointTarget = document.elementFromPoint(event.clientX, event.clientY);
    const control = target.closest("button, input, select, textarea") ||
      (pointTarget instanceof Element && pointTarget.closest("button, input, select, textarea"));
    if (!control) return;
    const locked = control.matches(".admin-only-action") ||
      Boolean(control.closest(".admin-only-fieldset")) ||
      Boolean(control.closest("#panel-maintenance"));
    if (locked) {
      showStatus("Hanya admin KUPT dengan sesi NIPP 50330 yang dapat menyimpan perubahan Pengaturan.", true, "warning");
    }
  }, true);

  $$(".settings-tab").forEach(function (button) {
    button.addEventListener("click", function () { activateTab(button); });
  });

  if (maintenanceSettings && maintenancePanel) {
    $("[data-maintenance-summary-rule]", maintenancePanel).addEventListener("change", maintenanceDirty);
    $("[data-maintenance-category-editor]", maintenancePanel).addEventListener("input", maintenanceDirty);
    $("[data-station-assets-check-all]", maintenancePanel).addEventListener("click", function () {
      const allKeys = maintenanceSettings.categories.map(function (category) { return category.key; });
      maintenanceSettings.stations.forEach(function (station) {
        maintenanceConfig.stationAssets[station.key] = allKeys.slice();
      });
      renderStationMatrix();
      maintenanceDirty();
    });
    $("[data-station-assets-reset]", maintenancePanel).addEventListener("click", function () {
      maintenanceConfig.stationAssets = maintenanceSettings.getDefault().stationAssets;
      renderStationMatrix();
      maintenanceDirty();
    });
    $("[data-maintenance-reset-default]", maintenancePanel).addEventListener("click", function () {
      if (!window.ResorAuth.requireLogin() || !window.ResorAuth.isAdmin()) {
        showMaintenanceStatus("Reset pengaturan hanya dapat dilakukan admin KUPT NIPP 50330.", true);
        return;
      }
      if (!window.confirm("Kembalikan seluruh siklus dan daftar aset stasiun ke default?")) return;
      maintenanceConfig = maintenanceSettings.getDefault();
      renderMaintenanceCategories();
      renderStationMatrix();
      $("[data-maintenance-summary-rule]", maintenancePanel).value = maintenanceConfig.summaryRule;
      maintenanceDirty();
    });
    $("[data-maintenance-save]", maintenancePanel).addEventListener("click", function () {
      if (!window.ResorAuth.requireLogin() || !window.ResorAuth.isAdmin()) {
        showMaintenanceStatus("Pengaturan hanya dapat disimpan admin KUPT NIPP 50330.", true);
        return;
      }
      const frequencies = $$("[data-maintenance-frequency]", maintenancePanel);
      if (frequencies.some(function (input) { return !input.reportValidity(); })) return;
      try {
        maintenanceConfig = maintenanceSettings.save(collectMaintenanceConfig());
        renderMaintenance(maintenanceConfig, "");
        showMaintenanceStatus("Pengaturan siklus dan matriks aset berhasil disimpan.", false);
      } catch (error) {
        showMaintenanceStatus(error.message || "Pengaturan gagal disimpan.", true);
      }
    });
  }

  $("#save-assets").addEventListener("click", function () {
    if (!window.ResorAuth.requireLogin() || !window.ResorAuth.isAdmin()) {
      showStatus("Perubahan Master Aset hanya dapat disimpan oleh admin KUPT NIPP 50330.", true, "warning");
      return;
    }
    const assets = captureAssets();
    if (!assets) return;
    config.assets = assets;
    saveSettings(config);
  });

  $("#reset-assets").addEventListener("click", function () {
    if (!window.ResorAuth.requireLogin() || !window.ResorAuth.isAdmin()) {
      showStatus("Reset Master Aset hanya dapat dilakukan admin KUPT NIPP 50330.", true, "warning");
      return;
    }
    if (!window.confirm("Kembalikan seluruh Master Aset ke nilai bawaan proyek?")) return;
    config.assets = settings.getDefaultConfig().assets;
    renderAssetEditor();
    saveSettings(config);
  });

  $("#save-resort").addEventListener("click", function () {
    if (!window.ResorAuth.requireLogin() || !window.ResorAuth.isAdmin()) {
      showStatus("Identitas Resor hanya dapat diubah admin KUPT NIPP 50330.", true, "warning");
      return;
    }
    config.resort = {
      name: $("#resort-name").value.trim(),
      region: $("#resort-region").value.trim(),
      contextLabel: $("#resort-context").value.trim()
    };
    saveSettings(config);
  });

  $("#add-user").addEventListener("click", function () {
    if (!requireUserAdmin()) return;
    try {
      config.users = collectUsers();
      config.users.push({
        nipp: "",
        nama: "",
        jabatan: "",
        role: "Petugas",
        permissions: settings.modules.reduce(function (permissions, module) {
          permissions[module.key] = true;
          return permissions;
        }, {})
      });
      renderUsers();
    } catch (error) {
      showStatus(error.message, true);
    }
  });

  $("#save-users").addEventListener("click", function () {
    if (!requireUserAdmin()) return;
    try {
      config.users = collectUsers();
      saveSettings(config);
    } catch (error) {
      showStatus(error.message, true);
    }
  });

  $("#resort-form").addEventListener("submit", function (event) { event.preventDefault(); });
  $("#asset-form").addEventListener("submit", function (event) { event.preventDefault(); });

  renderAssetEditor();
  renderResort();
  renderUsers();
  applyAdminRestrictions();
  if (maintenanceSettings && maintenancePanel) {
    const maintenanceRead = maintenanceSettings.read();
    renderMaintenance(maintenanceRead.config, maintenanceRead.error);
  }
  $$(".settings-tab").forEach(function (button, index) {
    if (index === 0) activateTab(button);
  });
  window.addEventListener("resor-auth-change", function () {
    config = settings.getConfig();
    renderResort();
    renderAssetEditor();
    renderUsers();
    applyAdminRestrictions();
  });
  window.addEventListener("storage", function (event) {
    if (!maintenanceSettings || event.key !== maintenanceSettings.storageKey) return;
    const latest = maintenanceSettings.read();
    renderMaintenance(latest.config, latest.error);
  });
}());
