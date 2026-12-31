(function () {
  "use strict";

  const MONTHS = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember"
  ];
  const STATIONS = [
    { key: "CCL", label: "Cicalengka", aliases: ["CCL", "CICALENGKA"] },
    { key: "NG", label: "Nagreg", aliases: ["NG", "NAGREG", "TOWER R 27", "R 27 NG"] },
    { key: "LBJ", label: "Lebakjero", aliases: ["LBJ", "LEBAKJERO"] },
    { key: "LL", label: "Leles", aliases: ["LL", "LELES"] },
    { key: "KRAI", label: "Karangsari", aliases: ["KRAI", "KARANGSARI"] }
  ];
  const settingsApi = window.ResorMaintenanceSettings;
  const monthSelect = document.querySelector("[data-station-month]");
  const categorySelect = document.querySelector("[data-station-category]");
  const stationList = document.querySelector("[data-station-list]");
  const loadStatus = document.querySelector("[data-station-load-status]");
  const warning = document.querySelector("[data-station-settings-warning]");
  const unassignedNote = document.querySelector("[data-station-unassigned]");
  const emptyMessage = document.querySelector("[data-station-empty]");
  const summaryRuleLabel = document.querySelector("[data-station-summary-rule-label]");
  const monthLabel = document.querySelector("[data-station-month-label]");
  const statusButtons = Array.prototype.slice.call(
    document.querySelectorAll("[data-station-status-filter]")
  );
  let csvByDate = Object.create(null);
  let localEntries = [];
  let selectedStatus = "all";
  let selectedCategory = "all";
  let loadError = "";
  let localError = "";

  function localMonthIndex() {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit"
    }).formatToParts(new Date()).reduce(function (result, part) {
      if (part.type !== "literal") result[part.type] = part.value;
      return result;
    }, {});
    return Number(parts.year) === 2026 ? Number(parts.month) - 1 : 11;
  }

  function fillMonthOptions() {
    monthSelect.replaceChildren();
    MONTHS.forEach(function (month, index) {
      const option = document.createElement("option");
      option.value = String(index);
      option.textContent = month + " 2026";
      monthSelect.appendChild(option);
    });
    monthSelect.value = String(localMonthIndex());
  }

  function normalizeNote(value) {
    return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim().replace(/\s+/g, " ");
  }

  function stationIdsFromNote(note) {
    const normalizedNote = " " + normalizeNote(note) + " ";
    return STATIONS.filter(function (station) {
      return station.aliases.some(function (alias) {
        return normalizedNote.indexOf(" " + normalizeNote(alias) + " ") >= 0;
      });
    }).map(function (station) { return station.key; });
  }

  function monthEntries() {
    const monthIndex = Number(monthSelect.value);
    const monthPrefix = "2026-" + String(monthIndex + 1).padStart(2, "0") + "-";
    const effective = Object.create(null);
    Object.keys(csvByDate).forEach(function (date) {
      if (date.indexOf(monthPrefix) === 0) effective[date] = csvByDate[date];
    });
    localEntries.forEach(function (entry) {
      const date = entry.date && entry.date.iso;
      if (date && date.indexOf(monthPrefix) === 0) {
        effective[date] = {
          date: date,
          counts: entry.counts || {},
          note: String(entry.note || ""),
          local: true
        };
      }
    });
    return Object.keys(effective).sort().map(function (date) {
      return effective[date];
    });
  }

  function entryHasWO(entry) {
    return Object.keys(entry.counts || {}).some(function (key) {
      return Number(entry.counts[key]) > 0;
    });
  }

  function dateLabel(isoDate) {
    return new Date(isoDate + "T12:00:00").toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short"
    });
  }

  function isDueThisMonth(category, monthIndex) {
    if (category.cycle === "3m") return (monthIndex + 1) % 3 === 0;
    if (category.cycle === "6m") return monthIndex === 5 || monthIndex === 11;
    if (category.cycle === "1y") return monthIndex === 11;
    return true;
  }

  function categoryStatus(category, dates, monthIndex) {
    const target = Number(category.monthlyFreq);
    if (!category.enabled || !isDueThisMonth(category, monthIndex) || target <= 0) {
      return { status: "not_due", actual: dates.length, target: target };
    }
    if (dates.length >= target) return { status: "achieved", actual: dates.length, target: target };
    if (dates.length > 0) return { status: "partial", actual: dates.length, target: target };
    return { status: "not_started", actual: 0, target: target };
  }

  function summarizeAnyCategory(categories, states) {
    if (categories.some(function (category) { return states[category.key].status === "achieved"; })) {
      return "achieved";
    }
    if (categories.some(function (category) { return states[category.key].status === "partial"; })) {
      return "partial";
    }
    return "not_started";
  }

  function stationSummaryStatus(station, categories, states, config) {
    const available = categories.filter(function (category) {
      return category.enabled && category.required &&
        config.stationAssets[station.key].indexOf(category.key) >= 0 &&
        states[category.key].status !== "not_due";
    });
    if (!available.length) return "achieved";
    if (config.summaryRule === "wsl_2x") {
      const wesel = available.find(function (category) { return category.key === "wesel"; });
      if (wesel) return states.wesel.status;
      return summarizeAnyCategory(available, states);
    }
    if (config.summaryRule === "any_category") {
      return summarizeAnyCategory(available, states);
    }
    if (!available.length || available.every(function (category) {
      return states[category.key].status === "achieved";
    })) {
      return "achieved";
    }
    return available.some(function (category) {
      return states[category.key].status === "achieved" || states[category.key].status === "partial";
    }) ? "partial" : "not_started";
  }

  function statusLabel(status) {
    if (status === "achieved") return "Sudah";
    if (status === "partial") return "Sebagian";
    if (status === "not_due") return "Tidak jatuh tempo";
    return "Belum";
  }

  function statusClasses(status) {
    if (status === "achieved") return "border-transparent bg-light-primary text-light-on-primary";
    if (status === "partial") return "border-transparent bg-kai-orange text-on-kai-orange";
    if (status === "not_due") return "border-light-outline-variant bg-light-surface-container text-light-on-surface-variant";
    return "border-light-outline-variant bg-light-surface-container-low text-light-on-surface-variant";
  }

  function updateCategoryOptions(config) {
    const previous = selectedCategory;
    categorySelect.replaceChildren();
    const allOption = document.createElement("option");
    allOption.value = "all";
    allOption.textContent = "Semua Kategori";
    categorySelect.appendChild(allOption);
    config.categories.filter(function (category) { return category.enabled; })
      .forEach(function (category) {
        const option = document.createElement("option");
        option.value = category.key;
        option.textContent = category.shortCode + " — " + category.label;
        categorySelect.appendChild(option);
      });
    const available = config.categories.some(function (category) {
      return category.key === previous && category.enabled;
    });
    selectedCategory = available ? previous : "all";
    categorySelect.value = selectedCategory;
  }

  function renderStationCard(station, categories, states, status, config, datesByCategory) {
    const card = document.createElement("article");
    card.className = "flex min-w-0 flex-col gap-3 rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-4";
    const header = document.createElement("div");
    header.className = "flex items-start justify-between gap-3";
    const title = document.createElement("div");
    title.className = "min-w-0";
    const stationCode = document.createElement("h3");
    stationCode.className = "font-headline text-headline-md text-light-primary";
    stationCode.textContent = station.key;
    const stationName = document.createElement("p");
    stationName.className = "font-body text-body-sm text-light-on-surface-variant";
    stationName.textContent = station.label;
    title.append(stationCode, stationName);
    const badge = document.createElement("span");
    badge.className = "shrink-0 rounded-full border px-2.5 py-1 font-label text-label-sm " + statusClasses(status);
    badge.textContent = statusLabel(status);
    header.append(title, badge);
    card.appendChild(header);

    const categoryContainer = document.createElement("div");
    categoryContainer.className = "flex flex-wrap gap-1.5";
    const availableCategories = categories.filter(function (category) {
      return category.enabled && config.stationAssets[station.key].indexOf(category.key) >= 0 &&
        (selectedCategory === "all" || category.key === selectedCategory);
    });
    availableCategories.forEach(function (category) {
      const categoryState = states[category.key];
      const dates = datesByCategory[category.key];
      const chip = document.createElement("span");
      chip.className = "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-label text-[11px] leading-4 " +
        statusClasses(categoryState.status);
      chip.textContent = categoryState.status === "not_due"
        ? category.shortCode + " · siklus"
        : category.key === "wesel" || categoryState.target > 1
          ? category.shortCode + " " + Math.min(categoryState.actual, categoryState.target) +
            "/" + categoryState.target + "×"
          : category.shortCode;
      chip.title = category.label + " — " + statusLabel(categoryState.status) +
        (dates.length ? ": " + dates.map(dateLabel).join(", ") : "");
      categoryContainer.appendChild(chip);
    });
    if (!availableCategories.length) {
      const noAssets = document.createElement("p");
      noAssets.className = "rounded bg-light-surface-container-low px-3 py-2 font-body text-body-sm text-light-on-surface-variant";
      noAssets.textContent = selectedCategory === "all"
        ? "Tidak ada kategori perawatan aktif yang ditetapkan untuk stasiun ini."
        : "Kategori ini tidak tersedia di stasiun ini.";
      categoryContainer.appendChild(noAssets);
    }
    card.appendChild(categoryContainer);

    const details = document.createElement("details");
    details.className = "border-t border-light-outline-variant pt-2";
    const summary = document.createElement("summary");
    summary.className = "cursor-pointer font-label text-label-sm text-light-primary";
    summary.textContent = "Tanggal pelaksanaan";
    details.appendChild(summary);
    const dateList = document.createElement("ul");
    dateList.className = "mt-2 space-y-1";
    const categoriesWithDates = availableCategories.filter(function (category) {
      return datesByCategory[category.key].length > 0;
    });
    if (!categoriesWithDates.length) {
      const empty = document.createElement("li");
      empty.className = "font-body text-body-sm text-light-on-surface-variant";
      empty.textContent = "Belum ada tanggal perawatan tercatat.";
      dateList.appendChild(empty);
    } else {
      categoriesWithDates.forEach(function (category) {
        const item = document.createElement("li");
        item.className = "font-body text-body-sm text-light-on-surface-variant";
        item.textContent = category.shortCode + ": " + datesByCategory[category.key].map(dateLabel).join(", ");
        dateList.appendChild(item);
      });
    }
    details.appendChild(dateList);
    card.appendChild(details);
    return card;
  }

  function render() {
    const loadedSettings = settingsApi.read();
    const config = loadedSettings.config;
    const categories = config.categories;
    const monthIndex = Number(monthSelect.value);
    const entries = monthEntries();
    const datesByStation = Object.create(null);
    const unassignedRows = entries.filter(function (entry) {
      return entryHasWO(entry) && stationIdsFromNote(entry.note).length === 0;
    }).length;
    STATIONS.forEach(function (station) {
      datesByStation[station.key] = Object.create(null);
      categories.forEach(function (category) {
        datesByStation[station.key][category.key] = [];
      });
    });
    entries.forEach(function (entry) {
      const stationIds = stationIdsFromNote(entry.note);
      stationIds.forEach(function (stationId) {
        categories.forEach(function (category) {
          if (Number(entry.counts && entry.counts[category.key]) > 0) {
            const dates = datesByStation[stationId][category.key];
            if (dates.indexOf(entry.date) < 0) dates.push(entry.date);
          }
        });
      });
    });

    const statesByStation = Object.create(null);
    const stationStatuses = Object.create(null);
    STATIONS.forEach(function (station) {
      const states = Object.create(null);
      categories.forEach(function (category) {
        states[category.key] = categoryStatus(
          category,
          datesByStation[station.key][category.key],
          monthIndex
        );
      });
      statesByStation[station.key] = states;
      stationStatuses[station.key] = stationSummaryStatus(
        station,
        categories,
        states,
        config
      );
    });

    const totals = { achieved: 0, partial: 0, not_started: 0 };
    STATIONS.forEach(function (station) { totals[stationStatuses[station.key]]++; });
    Object.keys(totals).forEach(function (key) {
      const element = document.querySelector('[data-station-summary="' + key + '"]');
      element.textContent = String(totals[key]);
    });
    const ruleDescriptions = {
      wsl_2x: "Aturan ringkasan: Sudah bila WSL mencapai frekuensi bulanan; Sebagian bila tercatat sebagian; Belum bila tidak ada siklus WSL tercatat.",
      any_category: "Aturan ringkasan: Sudah bila sedikitnya satu kategori wajib mencapai target; Sebagian bila ada catatan yang belum mencapai target.",
      all_required: "Aturan ringkasan: Sudah bila semua kategori wajib yang jatuh tempo mencapai target; Sebagian bila baru sebagian."
    };
    summaryRuleLabel.textContent = ruleDescriptions[config.summaryRule] || ruleDescriptions.wsl_2x;
    monthLabel.textContent = MONTHS[monthIndex] + " 2026";
    const statusDescriptions = {
      wsl_2x: "WSL mengikuti target frekuensi yang dapat diatur.",
      any_category: "Satu kategori yang memenuhi target sudah menandai stasiun Sudah.",
      all_required: "Kategori wajib mengacu pada ceklis aset stasiun dan siklus yang jatuh tempo."
    };
    summaryRuleLabel.title = statusDescriptions[config.summaryRule] || "";
    warning.hidden = !loadedSettings.error && !localError;
    warning.textContent = loadedSettings.error
      ? "Pengaturan siklus rusak/tidak terbaca; default digunakan. " + loadedSettings.error
      : localError ? "Override WO lokal tidak dapat dibaca; menampilkan baseline CSV. " + localError : "";
    unassignedNote.hidden = unassignedRows === 0;
    unassignedNote.textContent = unassignedRows
      ? "Ada " + unassignedRows + " baris WO bulan ini tanpa kode stasiun di kolom KET."
      : "";

    stationList.replaceChildren();
    let visibleStations = 0;
    STATIONS.forEach(function (station) {
      const stationStatus = stationStatuses[station.key];
      if (selectedStatus !== "all" && selectedStatus !== stationStatus) return;
      stationList.appendChild(renderStationCard(
        station,
        categories,
        statesByStation[station.key],
        stationStatus,
        config,
        datesByStation[station.key]
      ));
      visibleStations++;
    });
    emptyMessage.hidden = visibleStations > 0;
    loadStatus.textContent = loadError
      ? "Gagal memuat CSV publik: " + loadError
      : "Sumber: CSV publik NEW 2026 + override lokal per tanggal; lokasi diambil hanya dari KET.";
    loadStatus.classList.toggle("border-light-error", Boolean(loadError));
    loadStatus.classList.toggle("bg-light-error-container", Boolean(loadError));
    loadStatus.classList.toggle("text-light-on-error-container", Boolean(loadError));
  }

  function refreshLocalEntries() {
    const result = window.ResorCorridorStatus.readLocalWOEntries(2026);
    localEntries = result.entries || [];
    localError = result.error || "";
  }

  function updateFilterButtons() {
    statusButtons.forEach(function (button) {
      const selected = button.dataset.stationStatusFilter === selectedStatus;
      button.setAttribute("aria-pressed", String(selected));
      button.classList.toggle("bg-light-primary", selected);
      button.classList.toggle("text-light-on-primary", selected);
      button.classList.toggle("text-light-on-surface-variant", !selected);
    });
  }

  async function loadDashboardData() {
    try {
      if (!window.ResorCorridorStatus) throw new Error("Helper pembaca CSV Work Order tidak tersedia.");
      csvByDate = await window.ResorCorridorStatus.loadCsvData();
      refreshLocalEntries();
      updateCategoryOptions(settingsApi.get());
      loadError = "";
    } catch (error) {
      loadError = error.message || "CSV Work Order tidak dapat dimuat.";
      refreshLocalEntries();
      updateCategoryOptions(settingsApi.get());
    }
    render();
  }

  fillMonthOptions();
  updateFilterButtons();
  monthSelect.addEventListener("change", render);
  categorySelect.addEventListener("change", function () {
    selectedCategory = categorySelect.value;
    render();
  });
  statusButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      selectedStatus = button.dataset.stationStatusFilter;
      updateFilterButtons();
      render();
    });
  });

  window.addEventListener("storage", function (event) {
    const scopedKeyChanged = typeof event.key === "string" &&
      event.key.indexOf("resor-stl-wo-local-v2:") === 0;
    let shouldRender = false;
    if (event.key === null || event.key === "resor-stl-wo-harian-2026-v1" ||
      event.key === "resor-stl-wo-year-tabs-v1" || scopedKeyChanged) {
      refreshLocalEntries();
      shouldRender = true;
    }
    if (settingsApi && (event.key === null || event.key === settingsApi.storageKey)) {
      updateCategoryOptions(settingsApi.get());
      shouldRender = true;
    }
    if (shouldRender) render();
  });
  window.addEventListener("resor-maintenance-settings-change", function () {
    updateCategoryOptions(settingsApi.get());
    render();
  });

  loadStatus.textContent = "Menghubungkan ke CSV publik NEW 2026…";
  loadDashboardData();
}());
