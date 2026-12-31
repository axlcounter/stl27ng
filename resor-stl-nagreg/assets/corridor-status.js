(function (global) {
  "use strict";

  const CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vRmHxYlTcFMTHeqRQBEXm8O1N7a_Jt8jxGYAThdh3eNC3MEUkRKB8noNs9Yla8yoPQfkAExui_Q5OyY/pub?gid=638426617&single=true&output=csv";
  const ACTIVE_DATE_KEY = "resor-stl-corridor-active-date-v1";
  const LOCAL_WO_KEY = "resor-stl-wo-harian-2026-v1";
  const LOCAL_WO_PREFIX = "resor-stl-wo-local-v2";
  const YEAR_TABS_CACHE_KEY = "resor-stl-wo-year-tabs-v1";
  const QUEUE_KEY = "syncQueue";
  const INCIDENT_STORAGE_KEY = "resor-stl-incidents-local-v1";
  const MONTHS = [
    "JANUARI", "FEBRUARI", "MARET", "APRIL", "MEI", "JUNI",
    "JULI", "AGUSTUS", "SEPTEMBER", "OKTOBER", "NOVEMBER", "DESEMBER"
  ];
  const ASSET_ALIASES = {
    wesel: ["WESEL", "PENGGERAK WESEL"],
    neg_cek: ["NEG CEK", "NEGATIVE CEK", "NEGATIVE CHECK"],
    p_dalam: ["P DALAM", "PDSM", "PERALATAN DALAM SINYAL"],
    cd: ["CD", "CATU DAYA"],
    sinyal: ["SINYAL", "PERAGA SINYAL"],
    deteksi_ka: ["DETEKSI KA", "PENDETEKSI KA"],
    sal_kawat: ["SAL KAWAT", "SALURAN KAWAT"],
    coo_1m: ["COO 1 BLN", "COO 1 BULAN", "COO", "SALURAN BLOK COO 1 BULAN"],
    coo_6m: ["SAL BLOK 6 BLN", "SAL BLOK 6 BULAN", "COO 6 BLN", "COO 6 BULAN", "SALURAN BLOK COO 6 BULAN"],
    pintu: ["PINTU", "PINTU PERLINTASAN"],
    t_jpl: ["T JPL", "T. JPL", "JPL", "PERALATAN TELEKOMUNIKASI DI JPL"],
    ptds: ["PTDS", "PERALATAN TELEKOMUNIKASI DALAM STASIUN"],
    ptls: ["PTLS", "PERALATAN TELEKOMUNIKASI LUAR STASIUN"],
    optik: ["OPTIK", "TRANSMISI FIBER OPTIK"],
    ws_3m: ["WS 3 BLN", "WAYS STATION 3 BULAN"],
    base_6m: ["BASE 6 BLN", "BASE STATION", "BASE STATION 6 BULAN"],
    ws_1y: ["WS 1 TH", "WS 1 THN", "WS 1 Y", "WS 1Y", "WAYS STATION TAHUNAN"]
  };
  const MASTER_KEYS = Object.keys(ASSET_ALIASES);
  const STATIONS = [
    { id: "ccl", aliases: ["CCL", "CICALENGKA"] },
    { id: "ng", aliases: ["NG", "NAGREG", "TOWER R 27", "R 27 NG"] },
    { id: "lbj", aliases: ["LBJ", "LEBAKJERO"] },
    { id: "ll", aliases: ["LL", "LELES"] },
    { id: "krai", aliases: ["KRAI", "KARANGSARI"] }
  ];
  const WORK_ORDER_EXTRA_LABELS = {
    a94: "Pengawasan Mitra Kerja / Perbaikan",
    a95: "Pemeriksa Hasil Perawatan"
  };
  const PALETTE = {
    Normal: {
      indicator: "bg-success-container border-2 border-success-dot",
      dot: "bg-success-dot",
      badge: "bg-success-container text-on-success-container"
    },
    Pemeliharaan: {
      indicator: "bg-warning-container border-2 border-warning-dot",
      dot: "bg-warning-dot",
      badge: "bg-warning-container text-on-warning-container"
    },
    Perbaikan: {
      indicator: "bg-light-error-container border-2 border-light-error",
      dot: "bg-light-error",
      badge: "bg-light-error-container text-light-on-error-container"
    },
    [WORK_ORDER_EXTRA_LABELS.a94]: {
      indicator: "bg-warning-container border-2 border-warning-dot",
      dot: "bg-warning-dot",
      badge: "bg-warning-container text-on-warning-container"
    }
  };

  let csvByDate = Object.create(null);
  let csvLoaded = false;
  let csvError = "";

  function localTodayIso() {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(new Date()).reduce(function (result, part) {
      if (part.type !== "literal") result[part.type] = part.value;
      return result;
    }, {});
    return parts.year + "-" + parts.month + "-" + parts.day;
  }

  function normalizeDate(value) {
    const text = String(value || "").trim();
    let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
    if (!match) {
      match = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/.exec(text);
      if (match) match = [match[0], match[3], match[2], match[1]];
    }
    if (!match) return "";
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (year < 2000 || month < 1 || month > 12 || day < 1 ||
      day > new Date(year, month, 0).getDate()) return "";
    return year + "-" + String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0");
  }

  function parseCSV(text) {
    const rows = [];
    let row = [];
    let cell = "";
    let quoted = false;
    for (let index = 0; index < text.length; index++) {
      const character = text[index];
      if (character === '"') {
        if (quoted && text[index + 1] === '"') {
          cell += '"';
          index++;
        } else {
          quoted = !quoted;
        }
      } else if (character === "," && !quoted) {
        row.push(cell.trim());
        cell = "";
      } else if ((character === "\n" || character === "\r") && !quoted) {
        if (character === "\r" && text[index + 1] === "\n") index++;
        row.push(cell.trim());
        if (row.some(function (value) { return value !== ""; })) rows.push(row);
        row = [];
        cell = "";
      } else {
        cell += character;
      }
    }
    if (quoted) throw new Error("CSV status koridor memiliki tanda kutip yang tidak berpasangan.");
    if (cell !== "" || row.length) {
      row.push(cell.trim());
      if (row.some(function (value) { return value !== ""; })) rows.push(row);
    }
    return rows;
  }

  function normalizeHeader(value) {
    return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim().replace(/\s+/g, " ");
  }

  function findColumn(headers, aliases) {
    return headers.findIndex(function (header) {
      const normalized = normalizeHeader(header);
      return aliases.some(function (alias) {
        const normalizedAlias = normalizeHeader(alias);
        if (normalized === normalizedAlias) return true;
        const suffix = normalized.indexOf(normalizedAlias + " ") === 0
          ? normalized.slice(normalizedAlias.length).trim()
          : "";
        return /^\d+$/.test(suffix);
      });
    });
  }

  function mapColumns(row) {
    const date = findColumn(row, ["TANGGAL", "DATE"]);
    if (date < 0) return null;
    const assetType = findColumn(row, ["JENIS ASET", "TIPE ASET", "NAMA ASET", "ASSET TYPE", "ASSET"]);
    const dailyTotal = findColumn(row, [
      "JUMLAH WO HARI", "JUMLAH WO HARIAN", "TOTAL WO HARIAN", "DAILY WO TOTAL", "JUMLAH WO", "WO HARIAN"
    ]);
    const assets = {};
    MASTER_KEYS.forEach(function (key) {
      assets[key] = findColumn(row, ASSET_ALIASES[key]);
    });
    assets.a94 = findColumn(row, ["A94"]);
    assets.a95 = findColumn(row, ["A95"]);
    const wide = Object.keys(assets).some(function (key) { return assets[key] >= 0; });
    if (!wide && !(assetType >= 0 && dailyTotal >= 0)) return null;
    const headers = row.map(normalizeHeader);
    const noteHeader = findColumn(row, ["KETERANGAN", "KET", "CATATAN", "NOTE"]);
    const no = headers.indexOf("NO");
    const note = noteHeader >= 0 ? noteHeader : (no > 0 && headers[no - 1] === "" ? no - 1 : -1);
    return {
      date: date,
      assets: assets,
      note: note,
      format: wide ? "wide" : "long",
      assetType: assetType,
      dailyTotal: dailyTotal
    };
  }

  function parseCount(value) {
    const normalized = String(value || "").trim().replace(/[^\d-]/g, "");
    if (!normalized || normalized === "-") return 0;
    const number = Number(normalized);
    return Number.isFinite(number) && number >= 0 ? number : 0;
  }

  function parseCsvDate(value, monthIndex) {
    const text = String(value || "").trim();
    if (/^\d{1,2}$/.test(text) && monthIndex >= 0) {
      return normalizeDate("2026-" + (monthIndex + 1) + "-" + Number(text));
    }
    return normalizeDate(text);
  }

  function sumCounts(counts, keys) {
    return keys.reduce(function (sum, key) { return sum + (Number(counts[key]) || 0); }, 0);
  }

  function parseCsvData(text) {
    const rows = parseCSV(text);
    const result = Object.create(null);
    let currentMonth = -1;
    let columns = null;
    rows.forEach(function (row) {
      const first = String(row[0] || "").trim().toUpperCase();
      const month = MONTHS.indexOf(first);
      if (month >= 0) {
        currentMonth = month;
        return;
      }
      const detectedColumns = mapColumns(row);
      if (detectedColumns) {
        columns = detectedColumns;
        return;
      }
      if (!columns) return;
      const date = parseCsvDate(row[columns.date], currentMonth);
      if (!date) return;
      const counts = {};
      MASTER_KEYS.forEach(function (key) {
        counts[key] = columns.assets[key] < 0 ? 0 : parseCount(row[columns.assets[key]]);
      });
      counts.a94 = columns.assets.a94 < 0 ? 0 : parseCount(row[columns.assets.a94]);
      counts.a95 = columns.assets.a95 < 0 ? 0 : parseCount(row[columns.assets.a95]);
      if (columns.format === "long") {
        const key = assetKeyFromLabel(row[columns.assetType]);
        if (!key) return;
        Object.keys(counts).forEach(function (itemKey) { counts[itemKey] = 0; });
        counts[key] = parseCount(row[columns.dailyTotal]);
      }
      const note = columns.note < 0 ? "" : String(row[columns.note] || "").trim();
      if (!result[date]) result[date] = { date: date, counts: {}, note: "" };
      MASTER_KEYS.concat(["a94", "a95"]).forEach(function (key) {
        result[date].counts[key] = (result[date].counts[key] || 0) + counts[key];
      });
      if (note) result[date].note = result[date].note
        ? result[date].note + " • " + note
        : note;
    });
    return result;
  }

  function assetKeyFromLabel(value) {
    const label = normalizeHeader(value);
    const aliases = MASTER_KEYS.concat(["a94", "a95"]).reduce(function (result, key) {
      const candidates = ASSET_ALIASES[key] || [key.toUpperCase()];
      return result.concat(candidates.map(function (alias) {
        return { key: key, alias: normalizeHeader(alias) };
      }));
    }, []);
    aliases.sort(function (a, b) { return b.alias.length - a.alias.length; });
    const match = aliases.find(function (item) {
      return label === item.alias || label.indexOf(item.alias + " ") === 0;
    });
    return match ? match.key : null;
  }

  function setCsvData(dailyByMonth) {
    const next = Object.create(null);
    (dailyByMonth || []).forEach(function (days, monthIndex) {
      Object.keys(days || {}).forEach(function (dayKey) {
        const item = days[dayKey];
        const date = normalizeDate(item && item.date && item.date.iso
          ? item.date.iso
          : "2026-" + (monthIndex + 1) + "-" + dayKey);
        if (!date) return;
        const counts = Object.assign({}, item.counts || {});
        next[date] = { date: date, counts: counts, note: String(item.note || "") };
      });
    });
    csvByDate = next;
    csvLoaded = true;
    csvError = "";
  }

  async function loadCsvData() {
    try {
      const response = await global.fetch(CSV_URL);
      if (!response.ok) throw new Error("HTTP " + response.status + " saat memuat CSV WO.");
      csvByDate = parseCsvData(await response.text());
      csvLoaded = true;
      csvError = "";
      return csvByDate;
    } catch (error) {
      csvLoaded = false;
      csvError = error.message || "CSV WO tidak dapat dimuat.";
      throw error;
    }
  }

  function localEntriesFromStorage(yearValue) {
    try {
      const year = Number(yearValue || getActiveDate().slice(0, 4));
      if (!Number.isInteger(year) || year < 2000 || year > 9999) {
        throw new Error("Tahun data WO lokal tidak valid.");
      }

      const cachedTabsText = global.localStorage.getItem(YEAR_TABS_CACHE_KEY);
      const cachedTabs = cachedTabsText === null ? [] : JSON.parse(cachedTabsText);
      if (!Array.isArray(cachedTabs)) throw new Error("Format cache tab Work Order tidak valid.");
      const cachedTab = cachedTabs.find(function (entry) {
        return entry && Number(entry.year) === year && typeof entry.sheetTab === "string" &&
          entry.sheetTab.trim() &&
          (year === 2026
            ? ["NEW 2026", "2026"].indexOf(entry.sheetTab.trim()) !== -1
            : entry.sheetTab.trim() === String(year));
      });
      const sheetTabs = cachedTab
        ? [cachedTab.sheetTab.trim()]
        : year === 2026 ? ["NEW 2026", "2026"] : [String(year)];
      const legacyText = year === 2026 ? global.localStorage.getItem(LOCAL_WO_KEY) : null;
      const legacyEntries = legacyText === null ? [] : JSON.parse(legacyText);
      if (!Array.isArray(legacyEntries)) throw new Error("Format data WO lama harus berupa daftar.");
      const effectiveByDate = Object.create(null);

      for (let month = 1; month <= 12; month++) {
        const yearMonth = year + "-" + String(month).padStart(2, "0");
        let scopedText = null;
        for (let index = 0; index < sheetTabs.length; index++) {
          const scopedKey = LOCAL_WO_PREFIX + ":" + encodeURIComponent(sheetTabs[index]) + ":" + yearMonth;
          scopedText = global.localStorage.getItem(scopedKey);
          if (scopedText !== null) break;
        }

        const monthEntries = scopedText === null
          ? legacyEntries.filter(function (entry) {
            return entry && typeof entry.date === "string" && entry.date.slice(0, 7) === yearMonth;
          })
          : JSON.parse(scopedText);
        if (!Array.isArray(monthEntries)) {
          throw new Error("Format input WO lokal " + yearMonth + " harus berupa daftar.");
        }

        monthEntries.forEach(function (entry) {
          const date = normalizeDate(entry && entry.date);
          if (!date || date.slice(0, 7) !== yearMonth) {
            throw new Error("Tanggal input WO lokal tidak sesuai dengan " + yearMonth + ".");
          }
          const counts = {};
          MASTER_KEYS.concat(["a94", "a95"]).forEach(function (key) {
            const value = key === "a94" || key === "a95"
              ? Number(entry[key] || 0)
              : Number(entry.assets && entry.assets[key] || 0);
            if (!Number.isInteger(value) || value < 0) {
              throw new Error("Jumlah data WO lokal tidak valid.");
            }
            counts[key] = value;
          });
          const total = MASTER_KEYS.reduce(function (sum, key) { return sum + counts[key]; }, counts.a94 + counts.a95);
          effectiveByDate[date] = {
            date: { iso: date, year: year, month: month, day: Number(date.slice(8, 10)) },
            counts: counts,
            note: String(entry.note || ""),
            locations: Array.isArray(entry.locations) ? entry.locations.slice() : [],
            status: global.ResorWorkStatus
              ? global.ResorWorkStatus.normalizeWorkStatus(entry.status, total > 0 ? "OPEN" : "CLOSE")
              : String(entry.status || (total > 0 ? "OPEN" : "CLOSE")).toUpperCase(),
            closed_at: entry.closed_at || "",
            updated_at: entry.updated_at || ""
          };
        });
      }

      const entries = Object.keys(effectiveByDate).sort().map(function (date) {
        return effectiveByDate[date];
      });
      return { entries: entries, error: "" };
    } catch (error) {
      return { entries: [], error: error.message || "Data WO lokal tidak dapat dibaca." };
    }
  }

  function locationIds(value) {
    const text = " " + normalizeHeader(value) + " ";
    const matches = [];
    STATIONS.forEach(function (station) {
      const found = station.aliases.some(function (alias) {
        const normalized = normalizeHeader(alias);
        return text.indexOf(" " + normalized + " ") !== -1;
      });
      if (found) matches.push(station.id);
    });
    return matches;
  }

  function isNihil(note) {
    return (" " + normalizeHeader(note) + " ").indexOf(" NIHIL ") !== -1;
  }

  function parseIncidentDate(value) {
    return normalizeDate(value);
  }

  function readIncidentTickets(date) {
    try {
      const serialized = global.localStorage.getItem(QUEUE_KEY);
      const localSerialized = global.localStorage.getItem(INCIDENT_STORAGE_KEY);
      const queue = serialized ? JSON.parse(serialized) : [];
      if (!Array.isArray(queue)) throw new Error("Format syncQueue harus berupa daftar.");
      const localData = localSerialized ? JSON.parse(localSerialized) : {};
      if (!localData || typeof localData !== "object" || Array.isArray(localData)) {
        throw new Error("Format gangguan lokal tidak valid.");
      }
      const byId = Object.create(null);
      Object.keys(localData.overrides || {}).forEach(function (id) {
        byId[id] = Object.assign({ id: id }, localData.overrides[id]);
      });
      (Array.isArray(localData.created) ? localData.created : []).forEach(function (record) {
        if (record && record.id) byId[record.id] = record;
      });
      queue.forEach(function (item) {
        if (!item || item.type !== "incident" || !item.payload) return;
        const previous = byId[item.id];
        byId[item.id] = Object.assign({}, previous || {}, item.payload, {
          id: item.id,
          date: item.payload.date || previous && previous.date,
          updated_at: item.updated_at || item.payload.updated_at
        });
      });
      const tickets = [];
      Object.keys(byId).forEach(function (id) {
        const payload = byId[id];
        const ticketDate = parseIncidentDate(payload.date || payload.tanggal);
        if (!ticketDate || ticketDate > date) return;
        const rawStatus = String(payload.status || "OPEN").trim().toUpperCase();
        const status = rawStatus === "PROSES"
          ? "OPEN"
          : global.ResorWorkStatus
            ? global.ResorWorkStatus.normalizeIncidentStatus(rawStatus, "OPEN")
            : rawStatus;
        const closedAt = parseIncidentDate(String(payload.closed_at || "").slice(0, 10));
        const effectiveStatus = status !== "OPEN" && closedAt && closedAt > date ? "OPEN" : status;
        const location = payload.location || payload.lokasi || "";
        tickets.push({
          id: id,
          status: effectiveStatus,
          monitoring: effectiveStatus === "MONITORING",
          stationIds: locationIds(location),
          closed: effectiveStatus === "CLOSE" || effectiveStatus === "MONITORING",
          active: effectiveStatus === "OPEN"
        });
      });
      return { tickets: tickets, error: "" };
    } catch (error) {
      return { tickets: [], error: error.message || "Antrean tiket gangguan tidak dapat dibaca." };
    }
  }

  function getActiveDate() {
    const stored = global.localStorage.getItem(ACTIVE_DATE_KEY);
    return normalizeDate(stored) || localTodayIso();
  }

  function setActiveDate(value) {
    const date = normalizeDate(value);
    if (!date) throw new Error("Tanggal koridor tidak valid.");
    global.localStorage.setItem(ACTIVE_DATE_KEY, date);
    return date;
  }

  function bindDateInputs(onChange) {
    const inputs = Array.prototype.slice.call(document.querySelectorAll("[data-corridor-date]"));
    function syncInputs(date) {
      inputs.forEach(function (input) { input.value = date; });
    }
    syncInputs(getActiveDate());
    inputs.forEach(function (input) {
      input.addEventListener("change", function () {
        try {
          const date = setActiveDate(input.value);
          syncInputs(date);
          onChange(date);
        } catch (error) {
          input.setCustomValidity(error.message);
          input.reportValidity();
          input.setCustomValidity("");
        }
      });
    });
    global.addEventListener("storage", function (event) {
      if (event.key === ACTIVE_DATE_KEY) syncInputs(getActiveDate());
      const isScopedWOKey = typeof event.key === "string" &&
        event.key.indexOf(LOCAL_WO_PREFIX + ":") === 0;
      if (event.key === null || event.key === ACTIVE_DATE_KEY || event.key === LOCAL_WO_KEY ||
        event.key === YEAR_TABS_CACHE_KEY || event.key === QUEUE_KEY ||
        event.key === INCIDENT_STORAGE_KEY || isScopedWOKey) {
        onChange(getActiveDate());
      }
    });
    global.addEventListener("resor-sync-queue-change", function () {
      onChange(getActiveDate());
    });
  }

  function mergeEntries(date, localEntries) {
    const localForDate = (localEntries || []).filter(function (entry) {
      return normalizeDate(entry && entry.date && entry.date.iso ? entry.date.iso : entry && entry.date) === date;
    });
    if (localForDate.length) {
      const effectiveEntry = localForDate[localForDate.length - 1];
      const counts = {};
      MASTER_KEYS.concat(["a94", "a95"]).forEach(function (key) {
        counts[key] = Number(effectiveEntry.counts && effectiveEntry.counts[key] || 0);
      });
      return {
        counts: counts,
        note: effectiveEntry.note || "",
        locations: Array.isArray(effectiveEntry.locations) ? effectiveEntry.locations.slice() : [],
        status: effectiveEntry.status || "OPEN",
        closed_at: effectiveEntry.closed_at || "",
        updated_at: effectiveEntry.updated_at || "",
        local: true
      };
    }
    const csvEntry = csvByDate[date] || { counts: {}, note: "", locations: [], local: false };
    const total = MASTER_KEYS.reduce(function (sum, key) {
      return sum + Number(csvEntry.counts && csvEntry.counts[key] || 0);
    }, Number(csvEntry.counts && csvEntry.counts.a94 || 0) + Number(csvEntry.counts && csvEntry.counts.a95 || 0));
    return Object.assign({}, csvEntry, {
      status: total > 0 ? "OPEN" : "CLOSE",
      closed_at: "",
      updated_at: ""
    });
  }

  function getStatuses(dateValue, localEntries, localError) {
    const date = normalizeDate(dateValue) || getActiveDate();
    const localResult = Array.isArray(localEntries)
      ? { entries: localEntries, error: localError || "" }
      : localEntriesFromStorage(Number(date.slice(0, 4)));
    const daily = mergeEntries(date, localResult.entries);
    const note = String(daily.note || "");
    const nihil = isNihil(note);
    const stationIds = locationIds(note);
    (daily.locations || []).forEach(function (location) {
      locationIds(location).forEach(function (id) {
        if (stationIds.indexOf(id) === -1) stationIds.push(id);
      });
    });
    const masterTotal = sumCounts(daily.counts || {}, MASTER_KEYS);
    const a94Total = Number(daily.counts && daily.counts.a94 || 0);
    const a95Total = Number(daily.counts && daily.counts.a95 || 0);
    const hasWorkOrder = !nihil && masterTotal + a94Total + a95Total > 0;
    const activeA94 = hasWorkOrder && a94Total > 0 && daily.status === "OPEN";
    const incidentResult = readIncidentTickets(date);
    const allOpenTickets = incidentResult.tickets.filter(function (ticket) { return ticket.status === "OPEN"; });
    const monitoringTickets = incidentResult.tickets.filter(function (ticket) { return ticket.status === "MONITORING"; });
    const closedTickets = incidentResult.tickets.filter(function (ticket) { return ticket.status === "CLOSE"; });
    const maintenanceOpen = hasWorkOrder && daily.status === "OPEN";
    const maintenanceClosed = hasWorkOrder && daily.status === "CLOSE";
    const stations = STATIONS.map(function (station) {
      const tickets = incidentResult.tickets.filter(function (ticket) {
        return ticket.stationIds.indexOf(station.id) !== -1;
      });
      const unresolved = tickets.filter(function (ticket) { return !ticket.closed; }).length;
      const activeIncident = tickets.some(function (ticket) { return ticket.status === "OPEN"; });
      const hasMappedWO = hasWorkOrder && stationIds.indexOf(station.id) !== -1;
      const repair = activeIncident;
      const status = repair
        ? "Perbaikan"
        : hasMappedWO && activeA94
          ? WORK_ORDER_EXTRA_LABELS.a94
          : hasMappedWO && daily.status === "OPEN"
            ? "Pemeliharaan"
            : "Normal";
      return {
        id: station.id,
        status: status,
        unresolved: unresolved,
        hasWorkOrder: hasMappedWO,
        activeIncident: activeIncident
      };
    });
    const unassignedWorkOrder = hasWorkOrder && stationIds.length === 0;
    const errors = [localResult.error, incidentResult.error, !csvLoaded ? csvError || "CSV WO belum dimuat." : ""]
      .filter(Boolean);
    return {
      date: date,
      stations: stations,
      unresolvedTotal: allOpenTickets.length,
      repairOpen: allOpenTickets.length,
      a94Total: a94Total,
      a95Total: a95Total,
      maintenanceOpen: maintenanceOpen ? 1 : 0,
      closedTotal: closedTickets.length + (maintenanceClosed ? 1 : 0),
      monitoringTotal: monitoringTickets.length,
      unassignedWorkOrder: unassignedWorkOrder,
      errors: errors
    };
  }

  function render(date, localEntries, localError) {
    const result = getStatuses(date, localEntries, localError);
    result.stations.forEach(function (station) {
      const palette = PALETTE[station.status];
      document.querySelectorAll('[data-corridor-station="' + station.id + '"]').forEach(function (root) {
        const indicator = root.querySelector("[data-corridor-indicator]");
        if (indicator && indicator.dataset.corridorIndicator === "large") {
          indicator.className = "w-7 h-7 rounded-full flex items-center justify-center " + palette.indicator;
          const dot = indicator.querySelector("[data-corridor-dot]");
          if (dot) dot.className = "w-2.5 h-2.5 rounded-full " + palette.dot;
        } else if (indicator) {
          indicator.className = "w-2.5 h-2.5 rounded-full " + palette.dot;
        }
        const badge = root.querySelector("[data-corridor-status]");
        if (badge) {
          const small = badge.dataset.corridorStatusSize === "small";
          badge.className = (small
            ? "rounded px-1.5 py-0.5 text-[10px] font-label text-label-sm "
            : "px-2 py-0.5 rounded-full font-label text-label-sm ") + palette.badge;
          badge.textContent = station.status;
        }
        const count = root.querySelector("[data-open-incidents]");
        if (count) {
          count.textContent = station.unresolved.toLocaleString("id-ID") + " tiket belum selesai";
          count.classList.toggle("hidden", station.unresolved === 0);
        }
        root.dataset.corridorStatus = station.status;
      });
    });
    const dateLabel = new Date(result.date + "T12:00:00").toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    });
    const summaryParts = [
      "Status " + dateLabel,
      result.unresolvedTotal.toLocaleString("id-ID") + " Gangguan OPEN",
      result.monitoringTotal.toLocaleString("id-ID") + " Dalam Pantauan"
    ];
    if (result.unassignedWorkOrder) summaryParts.push("Ada WO tanpa lokasi pada KET");
    if (result.errors.length) summaryParts.push(result.errors.join(" "));
    const summary = summaryParts.join(" • ");
    document.querySelectorAll("[data-corridor-summary]").forEach(function (element) {
      element.textContent = summary;
      element.classList.toggle("text-light-error", result.errors.length > 0 || result.unassignedWorkOrder);
      element.classList.toggle("text-light-on-surface-variant", result.errors.length === 0 && !result.unassignedWorkOrder);
    });
    document.querySelectorAll("[data-corridor-open-repair]").forEach(function (element) {
      element.textContent = result.repairOpen.toLocaleString("id-ID");
    });
    document.querySelectorAll("[data-corridor-open-maintenance]").forEach(function (element) {
      element.textContent = result.maintenanceOpen.toLocaleString("id-ID");
    });
    document.querySelectorAll("[data-corridor-monitoring]").forEach(function (element) {
      element.textContent = result.monitoringTotal.toLocaleString("id-ID");
    });
    document.querySelectorAll("[data-corridor-closed]").forEach(function (element) {
      element.textContent = result.closedTotal.toLocaleString("id-ID");
    });
    document.querySelectorAll("[data-corridor-a94]").forEach(function (element) {
      element.textContent = result.a94Total.toLocaleString("id-ID");
      element.setAttribute("aria-label", WORK_ORDER_EXTRA_LABELS.a94 + " (A94): " + element.textContent);
    });
    document.querySelectorAll("[data-corridor-a95]").forEach(function (element) {
      element.textContent = result.a95Total.toLocaleString("id-ID");
      element.setAttribute("aria-label", WORK_ORDER_EXTRA_LABELS.a95 + " (A95): " + element.textContent);
    });
    return result;
  }

  global.ResorCorridorStatus = {
    activeDateKey: ACTIVE_DATE_KEY,
    bindDateInputs: bindDateInputs,
    getActiveDate: getActiveDate,
    getStatuses: getStatuses,
    loadCsvData: loadCsvData,
    readLocalWOEntries: localEntriesFromStorage,
    render: render,
    setActiveDate: setActiveDate,
    setCsvData: setCsvData
  };
}(window));
