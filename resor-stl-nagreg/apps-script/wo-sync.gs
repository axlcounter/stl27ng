const WO_SYNC_MONTHS_ = [
  "JANUARI", "FEBRUARI", "MARET", "APRIL", "MEI", "JUNI",
  "JULI", "AGUSTUS", "SEPTEMBER", "OKTOBER", "NOVEMBER", "DESEMBER"
];
const WO_SYNC_MIN_YEAR_ = 2023;
const WO_SYNC_MAX_YEAR_ = 2035;

const WO_SYNC_ASSETS_ = [
  { key: "wesel", aliases: ["WESEL", "PENGGERAK WESEL"] },
  { key: "neg_cek", aliases: ["NEG CEK", "NEGATIVE CEK", "NEGATIVE CHECK"] },
  { key: "p_dalam", aliases: ["P DALAM", "PDSM", "PERALATAN DALAM SINYAL"] },
  { key: "cd", aliases: ["CD", "CATU DAYA"] },
  { key: "sinyal", aliases: ["SINYAL", "PERAGA SINYAL"] },
  { key: "deteksi_ka", aliases: ["DETEKSI KA", "PENDETEKSI KA"] },
  { key: "sal_kawat", aliases: ["SAL KAWAT", "SALURAN KAWAT"] },
  { key: "coo_1m", aliases: ["COO 1 BLN", "COO 1 BULAN", "COO", "SALURAN BLOK COO 1 BULAN"] },
  { key: "coo_6m", aliases: ["SAL BLOK 6 BLN", "SAL BLOK 6 BULAN", "COO 6 BLN", "COO 6 BULAN"] },
  { key: "pintu", aliases: ["PINTU", "PINTU PERLINTASAN"] },
  { key: "t_jpl", aliases: ["T JPL", "PERALATAN TELEKOMUNIKASI DI JPL"] },
  { key: "ptds", aliases: ["PTDS", "PERALATAN TELEKOMUNIKASI DALAM STASIUN"] },
  { key: "ptls", aliases: ["PTLS", "PERALATAN TELEKOMUNIKASI LUAR STASIUN"] },
  { key: "optik", aliases: ["OPTIK", "TRANSMISI FIBER OPTIK"] },
  { key: "ws_3m", aliases: ["WS 3 BLN", "WAYS STATION 3 BULAN"] },
  { key: "base_6m", aliases: ["BASE 6 BLN", "BASE STATION", "BASE STATION 6 BULAN"] },
  { key: "ws_1y", aliases: ["WS 1 TH", "WS 1 THN", "WS 1 Y", "WAYS STATION TAHUNAN"] }
];

const INCIDENT_HEADERS_ = [
  "ID", "created_at", "tanggal", "lokasi", "aset", "uraian", "status", "closed_at", "pelapor",
  "kategori", "durasi_menit", "klasifikasi", "terlapor_op_pusat", "updated_at",
  "closing_action", "closed_by", "is_recurring", "previous_incident_id", "recurrence_note",
  "monitoring", "monitoring_days", "monitoring_until", "monitoring_note", "idempotency_key", "waktu",
  "handling_note", "open_note", "cause_note",
  "photo_handling_file_id", "photo_handling_view_url", "photo_handling_uploaded_at",
  "photo_open_file_id", "photo_open_view_url", "photo_open_uploaded_at",
  "photo_cause_file_id", "photo_cause_view_url", "photo_cause_uploaded_at",
  "photo_close_file_id", "photo_close_view_url", "photo_close_uploaded_at"
];

// Access is enforced by the Web App deployment ACL; never deploy these handlers publicly.
function doPost(event) {
  let lock;
  let lockAcquired = false;
  try {
    const request = parseRequest_(event);
    const config = readConfig_();
    lock = LockService.getScriptLock();
    lock.waitLock(30000);
    lockAcquired = true;

    if (request.action === "incident_photo") {
      return jsonOutput_(uploadIncidentPhoto_(config, request));
    }
    const result = request.type === "wo"
      ? upsertWorkOrder_(config, request)
      : appendIncident_(config, request);
    const response = {
      ok: true,
      type: request.type,
      id: request.id,
      status: result.status,
      result: result,
      synced_at: new Date().toISOString()
    };
    if (request.type === "wo") {
      if (result.verified !== true || !result.sheetTab ||
        !Number.isInteger(result.row) || result.row < 1) {
        throw new Error("Respons sukses WO memerlukan sheetTab, row, dan verifikasi baca-balik.");
      }
      response.sheetTab = result.sheetTab;
      response.row = result.row;
      response.verified = true;
    }
    return jsonOutput_(response);
  } catch (error) {
    const message = error && error.message ? error.message : String(error);
    console.error("WO sync gagal:", message);
    return jsonOutput_({ ok: false, error: message });
  } finally {
    if (lockAcquired) lock.releaseLock();
  }
}

function doGet(event) {
  let lock;
  let lockAcquired = false;
  try {
    const config = readConfig_();
    const parameters = event && event.parameter ? event.parameter : {};
    if (parameters.action === "wo-years") {
      lock = LockService.getScriptLock();
      lock.waitLock(30000);
      lockAcquired = true;
      if (parameters.year !== undefined && String(parameters.year).trim()) {
        ensureWorkOrderYearSheet_(config, Number(parameters.year));
      } else {
        const currentYear = Number(Utilities.formatDate(
          new Date(), config.spreadsheet.getSpreadsheetTimeZone(), "yyyy"
        ));
        if (isSupportedWorkOrderYear_(currentYear)) {
          ensureWorkOrderYearSheet_(config, currentYear);
        }
        if (isSupportedWorkOrderYear_(currentYear + 1)) {
          ensureWorkOrderYearSheet_(config, currentYear + 1);
        }
      }
      return jsonOutput_({ ok: true, years: listWorkOrderYears_(config) });
    }
    if (parameters.action === "wo-data") {
      const year = Number(parameters.year);
      validateWorkOrderYear_(year);
      lock = LockService.getScriptLock();
      lock.waitLock(30000);
      lockAcquired = true;
      return jsonOutput_(getWorkOrderYearData_(config, year));
    }
    throw new Error("action harus bernilai wo-years atau wo-data.");
  } catch (error) {
    const message = error && error.message ? error.message : String(error);
    console.error("WO API gagal:", message);
    return jsonOutput_({ ok: false, error: message });
  } finally {
    if (lockAcquired) lock.releaseLock();
  }
}

function parseRequest_(event) {
  const contents = event && event.postData && event.postData.contents;
  if (!contents) throw new Error("Body POST kosong.");
  let request;
  try {
    request = JSON.parse(contents);
  } catch (error) {
    throw new Error("Body POST harus berupa JSON valid.");
  }
  if (request && request.action === "incident_photo") {
    return parseIncidentPhotoRequest_(request);
  }
  if (!request || (request.type !== "wo" && request.type !== "incident")) {
    throw new Error("type harus bernilai wo atau incident.");
  }
  if (typeof request.id !== "string" || !request.id.trim()) throw new Error("ID antrean wajib diisi.");
  if (request.status !== "pending") throw new Error("Hanya item berstatus pending yang dapat diproses.");
  if (!request.payload || typeof request.payload !== "object" || Array.isArray(request.payload)) {
    throw new Error("payload wajib berupa objek.");
  }
  if (!request.updated_at || !Number.isFinite(Date.parse(request.updated_at))) {
    throw new Error("updated_at harus berupa timestamp yang valid.");
  }
  request.payload.status = request.type === "incident"
    ? normalizeIncidentStatus_(request.payload.status || "OPEN")
    : normalizeWorkStatus_(request.payload.status || "OPEN");
  if (request.type === "incident") {
    normalizeIncidentLifecycle_(request.payload, request.updated_at);
  } else if (request.payload.status === "CLOSE") {
    request.payload.closed_at = request.payload.closed_at || request.updated_at;
    if (!Number.isFinite(Date.parse(request.payload.closed_at))) {
      throw new Error("closed_at harus berupa timestamp yang valid untuk status CLOSE.");
    }
  } else {
    request.payload.closed_at = "";
  }
  if (request.type === "wo" &&
    (typeof request.payload.sheetTab !== "string" || !request.payload.sheetTab.trim() ||
      typeof request.payload.yearMonth !== "string" || !/^\d{4}-\d{2}$/.test(request.payload.yearMonth))) {
    throw new Error("Payload WO wajib memiliki sheetTab dan yearMonth berformat YYYY-MM.");
  }
  return request;
}

function parseIncidentPhotoRequest_(request) {
  if (typeof request.id !== "string" || !request.id.trim()) {
    throw new Error("ID antrean upload foto wajib diisi.");
  }
  if (request.status !== "pending") throw new Error("Hanya foto pending yang dapat diunggah.");
  if (!request.updated_at || !Number.isFinite(Date.parse(request.updated_at))) {
    throw new Error("updated_at foto harus berupa timestamp yang valid.");
  }
  const payload = request.payload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("payload foto wajib berupa objek.");
  }
  if (typeof payload.incident_id !== "string" || !payload.incident_id.trim()) {
    throw new Error("incident_id wajib diisi untuk unggah foto.");
  }
  if (["handling", "open", "cause", "close"].indexOf(payload.stage) === -1) {
    throw new Error("stage foto harus handling, open, cause, atau close.");
  }
  if (typeof payload.idempotency_key !== "string" || !payload.idempotency_key.trim() ||
    payload.idempotency_key.length > 200) {
    throw new Error("idempotency_key foto wajib diisi dan maksimal 200 karakter.");
  }
  if (!payload.photo || typeof payload.photo !== "object" || Array.isArray(payload.photo) ||
    typeof payload.photo.dataUrl !== "string" ||
    payload.photo.dataUrl.length > 360000 ||
    !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(payload.photo.dataUrl)) {
    throw new Error("Foto harus berupa JPEG base64 terkompresi yang valid dan tidak lebih dari 250 KB.");
  }
  payload.reporter_nipp = safeText_(payload.reporter_nipp || "", 40);
  payload.reporter_name = safeText_(payload.reporter_name || "", 120);
  payload.note = safeText_(payload.note || "", 1000);
  return request;
}

function uploadIncidentPhoto_(config, request) {
  const folderId = String(config.incidentPhotoFolderId || "").trim();
  if (!folderId) {
    throw new Error("Script Property INCIDENT_PHOTO_FOLDER_ID belum diisi dengan ID folder Google Drive.");
  }
  const payload = request.payload;
  const dataUrlMatch = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(payload.photo.dataUrl);
  if (!dataUrlMatch) throw new Error("Data foto JPEG tidak valid.");
  const bytes = Utilities.base64Decode(dataUrlMatch[1]);
  const maxBytes = 250 * 1024;
  if (!bytes.length || bytes.length > maxBytes) {
    throw new Error("Ukuran foto terkompresi harus lebih dari 0 dan maksimal 250 KB.");
  }
  if (bytes.length < 4 || (bytes[0] & 255) !== 255 ||
    (bytes[1] & 255) !== 216 || (bytes[2] & 255) !== 255 ||
    (bytes[bytes.length - 2] & 255) !== 255 || (bytes[bytes.length - 1] & 255) !== 217) {
    throw new Error("Isi foto bukan berkas JPEG yang valid.");
  }

  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    payload.idempotency_key,
    Utilities.Charset.UTF_8
  );
  const idempotencyHash = digest.map(function (byte) {
    return ("0" + ((byte + 256) % 256).toString(16)).slice(-2);
  }).join("");
  const fileName = "incident-" + payload.stage + "-" + idempotencyHash + ".jpg";
  const folder = DriveApp.getFolderById(folderId);
  const existingFiles = folder.getFilesByName(fileName);
  let file = existingFiles.hasNext() ? existingFiles.next() : null;
  if (!file) {
    const blob = Utilities.newBlob(bytes, "image/jpeg", fileName);
    file = folder.createFile(blob);
    file.setDescription([
      "Bukti foto Data Gangguan",
      "Incident ID: " + safeText_(payload.incident_id, 160),
      "Stage: " + payload.stage,
      "Pelapor NIPP: " + payload.reporter_nipp,
      "Pelapor: " + payload.reporter_name,
      "Catatan: " + payload.note,
      "Idempotency key: " + payload.idempotency_key
    ].join("\n"));
  }
  const uploadedAt = file.getDateCreated().toISOString();
  return {
    ok: true,
    action: "incident_photo",
    id: request.id,
    incident_id: payload.incident_id,
    stage: payload.stage,
    fileId: file.getId(),
    viewUrl: "https://drive.google.com/uc?export=view&id=" + encodeURIComponent(file.getId()),
    idempotency_key: payload.idempotency_key,
    uploaded_at: uploadedAt,
    synced_at: new Date().toISOString()
  };
}

function readConfig_() {
  const properties = PropertiesService.getScriptProperties();
  const spreadsheetId = String(properties.getProperty("SPREADSHEET_ID") || "").trim();
  if (!spreadsheetId) throw new Error("Konfigurasi SPREADSHEET_ID belum diisi di Script Properties.");
  const sheetMapText = String(properties.getProperty("WO_SHEET_MAP") || "").trim();
  let workOrderSheetMap = {};
  if (sheetMapText) {
    try {
      workOrderSheetMap = JSON.parse(sheetMapText);
    } catch (error) {
      throw new Error("WO_SHEET_MAP harus berupa JSON object year-to-sheetName yang valid.");
    }
    if (!workOrderSheetMap || typeof workOrderSheetMap !== "object" || Array.isArray(workOrderSheetMap)) {
      throw new Error("WO_SHEET_MAP harus berupa JSON object year-to-sheetName.");
    }
    Object.keys(workOrderSheetMap).forEach(function (year) {
      if (!/^\d{4}$/.test(year) || typeof workOrderSheetMap[year] !== "string" ||
        !workOrderSheetMap[year].trim()) {
        throw new Error("Setiap entri WO_SHEET_MAP harus memetakan tahun empat digit ke nama tab.");
      }
      if (!isSupportedWorkOrderYear_(Number(year))) {
        throw new Error("WO_SHEET_MAP hanya mendukung tahun " + WO_SYNC_MIN_YEAR_ + " sampai " +
          WO_SYNC_MAX_YEAR_ + ".");
      }
      workOrderSheetMap[year] = workOrderSheetMap[year].trim();
      if (!isAllowedWorkOrderSheetName_(Number(year), workOrderSheetMap[year])) {
        const allowedName = Number(year) === 2026
          ? "\"NEW 2026\" atau \"2026\""
          : "\"" + year + "\"";
        const rule = Number(year) >= 2027 ? " (awalan NEW dilarang)." : ".";
        throw new Error("WO_SHEET_MAP tahun " + year + " harus memakai tab " + allowedName + rule);
      }
    });
  }
  return {
    spreadsheet: SpreadsheetApp.openById(spreadsheetId),
    workOrderSheetMap: workOrderSheetMap,
    workOrderSheetName: String(properties.getProperty("WO_SHEET_NAME") || "NEW 2026").trim(),
    incidentSheetName: String(properties.getProperty("INCIDENT_SHEET_NAME") || "Data Gangguan").trim(),
    incidentPhotoFolderId: String(properties.getProperty("INCIDENT_PHOTO_FOLDER_ID") || "").trim()
  };
}

function isAllowedWorkOrderSheetName_(year, sheetName) {
  if (!isSupportedWorkOrderYear_(year)) return false;
  if (year === 2026) return sheetName === "NEW 2026" || sheetName === "2026";
  return sheetName === String(year);
}

function isSupportedWorkOrderYear_(year) {
  return Number.isInteger(year) && year >= WO_SYNC_MIN_YEAR_ && year <= WO_SYNC_MAX_YEAR_;
}

function validateWorkOrderYear_(year) {
  if (!isSupportedWorkOrderYear_(year)) {
    throw new Error("Tahun Work Order harus berupa bilangan bulat " + WO_SYNC_MIN_YEAR_ +
      " sampai " + WO_SYNC_MAX_YEAR_ + ".");
  }
}

function listWorkOrderYears_(config) {
  const yearsByNumber = {};
  Object.keys(config.workOrderSheetMap).forEach(function (yearText) {
    const sheet = config.spreadsheet.getSheetByName(config.workOrderSheetMap[yearText]) ||
      ensureWorkOrderYearSheet_(config, Number(yearText));
    yearsByNumber[yearText] = sheet.getName();
  });

  const detectedSheets = config.spreadsheet.getSheets().map(function (sheet) {
    return { name: sheet.getName(), year: yearFromSheetName_(sheet.getName()) };
  }).filter(function (item) { return item.year !== null; });
  detectedSheets.sort(function (a, b) {
    const aIsNew = /^NEW\s+/i.test(a.name);
    const bIsNew = /^NEW\s+/i.test(b.name);
    if (a.year !== b.year) return a.year - b.year;
    if (aIsNew !== bIsNew) return aIsNew ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  detectedSheets.forEach(function (item) {
    const yearText = String(item.year);
    if (!yearsByNumber[yearText]) yearsByNumber[yearText] = item.name;
  });

  if (!Object.keys(yearsByNumber).length) {
    const legacySheet = config.spreadsheet.getSheetByName(config.workOrderSheetName);
    if (legacySheet && isAllowedWorkOrderSheetName_(2026, legacySheet.getName())) {
      yearsByNumber["2026"] = legacySheet.getName();
    }
  }

  return Object.keys(yearsByNumber).map(function (yearText) {
    return { year: Number(yearText), sheetTab: yearsByNumber[yearText] };
  }).sort(function (a, b) { return b.year - a.year; });
}

function workOrderSheetNameForYear_(config, year) {
  if (config.workOrderSheetMap[String(year)]) return config.workOrderSheetMap[String(year)];
  if (year === 2026) {
    if (config.spreadsheet.getSheetByName("NEW 2026")) return "NEW 2026";
    if (config.spreadsheet.getSheetByName("2026")) return "2026";
    return config.workOrderSheetName === "2026" ? "2026" : "NEW 2026";
  }
  return String(year);
}

function latestWorkOrderTemplateSheet_(config) {
  const candidates = config.spreadsheet.getSheets().map(function (sheet) {
    return { sheet: sheet, year: yearFromSheetName_(sheet.getName()) };
  }).filter(function (item) { return item.year !== null; });
  candidates.sort(function (a, b) {
    if (a.year !== b.year) return b.year - a.year;
    const aIsNew = /^NEW\s+/i.test(a.sheet.getName());
    const bIsNew = /^NEW\s+/i.test(b.sheet.getName());
    return aIsNew === bIsNew ? 0 : (aIsNew ? -1 : 1);
  });
  if (candidates.length) return candidates[0].sheet;

  const configuredTemplate = config.spreadsheet.getSheetByName(config.workOrderSheetName);
  if (configuredTemplate && yearFromSheetName_(configuredTemplate.getName()) !== null) {
    return configuredTemplate;
  }
  throw new Error("Tidak ada tab Work Order tahunan yang dapat dijadikan template.");
}

function ensureWorkOrderYearSheet_(config, year) {
  validateWorkOrderYear_(year);
  const sheetName = workOrderSheetNameForYear_(config, year);
  if (!isAllowedWorkOrderSheetName_(year, sheetName)) {
    throw new Error("Nama tab Work Order untuk tahun " + year + " tidak valid: " + sheetName + ".");
  }
  const existingSheet = config.spreadsheet.getSheetByName(sheetName);
  if (existingSheet) return existingSheet;

  const templateSheet = latestWorkOrderTemplateSheet_(config);
  const createdSheet = templateSheet.copyTo(config.spreadsheet);
  try {
    createdSheet.setName(sheetName);
    clearWorkOrderTemplateInputs_(createdSheet);
    return createdSheet;
  } catch (error) {
    config.spreadsheet.deleteSheet(createdSheet);
    throw error;
  }
}

function clearWorkOrderTemplateInputs_(sheet) {
  const dataRange = sheet.getDataRange();
  const displayValues = dataRange.getDisplayValues();
  const formulas = dataRange.getFormulas();
  let currentMonth = -1;
  let currentColumns = null;
  let foundMonth = false;
  let foundHeader = false;

  for (let rowIndex = 0; rowIndex < displayValues.length; rowIndex++) {
    const row = displayValues[rowIndex];
    const formulaRow = formulas[rowIndex] || [];
    const firstCell = normalizeHeader_(row[0]);
    const monthIndex = WO_SYNC_MONTHS_.indexOf(firstCell);
    if (monthIndex !== -1) {
      currentMonth = monthIndex;
      currentColumns = null;
      foundMonth = true;
      continue;
    }

    const headerColumns = mapWorkOrderColumns_(row);
    if (headerColumns) {
      currentColumns = headerColumns;
      foundHeader = true;
      continue;
    }

    if (isWorkOrderCumulativeMarker_(firstCell)) {
      currentMonth = -1;
      currentColumns = null;
      continue;
    }
    if (currentMonth < 0 || !currentColumns) continue;

    const inputColumns = [
      currentColumns.date,
      currentColumns.a94,
      currentColumns.a95,
      currentColumns.note,
      currentColumns.dailyTotal
    ].concat(Object.keys(currentColumns.assets).map(function (key) {
      return currentColumns.assets[key];
    })).filter(function (column) { return column >= 0; });
    const hasInput = inputColumns.some(function (column) {
      return !formulaRow[column] && String(row[column] == null ? "" : row[column]).trim() !== "";
    });
    if (hasInput) clearWorkOrderTemplateInputCells_(sheet, rowIndex + 1, formulaRow, inputColumns);
  }

  if (!foundMonth || !foundHeader) {
    throw new Error("Tab template tidak memiliki blok bulan dan header Work Order yang dikenali.");
  }
  clearWorkOrderTemplateZerosInBlankRows_(sheet);
}

function clearWorkOrderTemplateInputCells_(sheet, rowNumber, formulaRow, inputColumns) {
  const columns = Array.from(new Set(inputColumns))
    .filter(function (column) { return column >= 0 && !formulaRow[column]; })
    .sort(function (a, b) { return a - b; });
  let index = 0;
  while (index < columns.length) {
    const startColumn = columns[index];
    let endColumn = startColumn;
    index++;
    while (index < columns.length && columns[index] === endColumn + 1) {
      endColumn = columns[index];
      index++;
    }
    sheet.getRange(rowNumber, startColumn + 1, 1, endColumn - startColumn + 1).clearContent();
  }
}

function clearWorkOrderTemplateZerosInBlankRows_(sheet) {
  const dataRange = sheet.getDataRange();
  const displayValues = dataRange.getDisplayValues();
  const rawValues = dataRange.getValues();
  const formulas = dataRange.getFormulas();
  let currentColumns = null;
  let clearedCells = 0;
  let foundMonth = false;
  let foundHeader = false;

  for (let rowIndex = 0; rowIndex < displayValues.length; rowIndex++) {
    const row = displayValues[rowIndex];
    const firstCell = normalizeHeader_(row[0]);
    const monthIndex = WO_SYNC_MONTHS_.indexOf(firstCell);
    if (monthIndex !== -1) {
      currentColumns = null;
      foundMonth = true;
      continue;
    }
    const isCumulativeRow = row.some(function (cell) {
      return isWorkOrderCumulativeMarker_(normalizeHeader_(cell));
    });
    if (isCumulativeRow) {
      currentColumns = null;
      continue;
    }

    const headerColumns = mapWorkOrderColumns_(row);
    if (headerColumns) {
      currentColumns = headerColumns;
      foundHeader = true;
      continue;
    }
    if (!currentColumns) continue;

    const rawRow = rawValues[rowIndex] || [];
    const formulaRow = formulas[rowIndex] || [];
    const dateValue = rawRow[currentColumns.date];
    const dateDisplay = String(row[currentColumns.date] == null ? "" : row[currentColumns.date]).trim();
    if (dateDisplay && dateDisplay !== "0" &&
      !(typeof dateValue === "number" && dateValue === 0)) continue;

    const inputColumns = [
      currentColumns.date,
      currentColumns.a94,
      currentColumns.a95,
      currentColumns.note,
      currentColumns.dailyTotal
    ].concat(Object.keys(currentColumns.assets).map(function (key) {
      return currentColumns.assets[key];
    }));
    const zeroColumns = inputColumns.filter(function (column) {
      if (column < 0 || formulaRow[column]) return false;
      const rawValue = rawRow[column];
      const displayValue = String(row[column] == null ? "" : row[column]).trim();
      return rawValue === 0 || String(rawValue == null ? "" : rawValue).trim() === "0" ||
        displayValue === "0";
    });
    if (zeroColumns.length) {
      clearWorkOrderTemplateInputCells_(sheet, rowIndex + 1, formulaRow, zeroColumns);
      clearedCells += zeroColumns.length;
    }
  }
  if (!foundMonth || !foundHeader) {
    throw new Error("Tab tidak memiliki blok bulan dan header Work Order yang dikenali.");
  }
  return clearedCells;
}

function clearWorkOrder2027StaleZerosOnce() {
  const config = readConfig_();
  const sheet = config.spreadsheet.getSheetByName("2027");
  if (!sheet) throw new Error("Tab Work Order 2027 tidak ditemukan.");
  const result = {
    sheetTab: sheet.getName(),
    clearedCells: clearWorkOrderTemplateZerosInBlankRows_(sheet)
  };
  Logger.log("Tab " + result.sheetTab + ": " + result.clearedCells + " sel nol dibersihkan.");
  return result;
}

function clearWorkOrder2027TestResidueOnce(dryRun = true) {
  if (typeof dryRun !== "boolean") throw new Error("dryRun harus bernilai true atau false.");

  const sheet = SpreadsheetApp.openById("1PzltVsw4BiraY5d-fQVaw_RVX6a4JOC2zQECi_z6UG4")
    .getSheetByName("2027");
  if (!sheet) throw new Error("Tab Work Order 2027 tidak ditemukan pada spreadsheet target.");

  const dataRange = sheet.getDataRange();
  const displayValues = dataRange.getDisplayValues();
  const rawValues = dataRange.getValues();
  const formulas = dataRange.getFormulas();
  const plannedRows = Object.create(null);
  const plannedCells = [];
  const testResidue = normalizeHeader_("NG - Penggerak Wesel Elektrik/Mekanik - A95");
  let currentMonth = -1;
  let currentColumns = null;
  let footerZone = false;
  let foundJanuary = false;
  let foundJanuaryHeader = false;

  function addCellsToPlan(rowIndex, columns, reason) {
    const formulaRow = formulas[rowIndex] || [];
    const row = displayValues[rowIndex] || [];
    const rawRow = rawValues[rowIndex] || [];
    const rowPlan = plannedRows[rowIndex] || {
      rowNumber: rowIndex + 1,
      formulaRow: formulaRow,
      columns: []
    };
    const plannedColumnSet = Object.create(null);
    rowPlan.columns.forEach(function (column) { plannedColumnSet[String(column)] = true; });

    Array.from(new Set(columns)).sort(function (a, b) { return a - b; }).forEach(function (column) {
      if (column < 0 || formulaRow[column] || plannedColumnSet[String(column)]) return;
      const rawValue = rawRow[column];
      const displayValue = String(row[column] == null ? "" : row[column]).trim();
      if (String(rawValue == null ? "" : rawValue).trim() === "" && !displayValue) return;

      plannedColumnSet[String(column)] = true;
      rowPlan.columns.push(column);
      plannedCells.push({
        cell: sheet.getRange(rowIndex + 1, column + 1).getA1Notation(),
        value: displayValue || String(rawValue),
        reason: reason
      });
    });
    if (rowPlan.columns.length) plannedRows[rowIndex] = rowPlan;
  }

  for (let rowIndex = 0; rowIndex < displayValues.length; rowIndex++) {
    const row = displayValues[rowIndex];
    const rawRow = rawValues[rowIndex] || [];
    const formulaRow = formulas[rowIndex] || [];
    const firstCell = normalizeHeader_(row[0]);
    const monthIndex = WO_SYNC_MONTHS_.indexOf(firstCell);
    if (monthIndex !== -1) {
      currentMonth = monthIndex;
      currentColumns = null;
      footerZone = false;
      if (monthIndex === 0) foundJanuary = true;
      continue;
    }

    if (isWorkOrderFooterMarker_(firstCell)) {
      if (currentMonth >= 0 && currentColumns) footerZone = true;
      continue;
    }

    const headerColumns = mapWorkOrderColumns_(row);
    if (headerColumns) {
      currentColumns = headerColumns;
      if (currentMonth === 0) foundJanuaryHeader = true;
      continue;
    }
    if (currentMonth < 0 || !currentColumns) continue;

    const manualColumns = Object.keys(currentColumns.assets).map(function (key) {
      return currentColumns.assets[key];
    }).concat([currentColumns.a94, currentColumns.a95, currentColumns.note]);
    const strayRowColumns = manualColumns.concat([currentColumns.date]);
    const dateValue = rawRow[currentColumns.date];
    const displayDate = String(row[currentColumns.date] == null ? "" : row[currentColumns.date]).trim();
    const day = workOrderDayFromCell_(
      dateValue, displayDate, 2027, currentMonth + 1, sheet.getParent().getSpreadsheetTimeZone()
    );

    if (!footerZone) {
      if (day !== null) addCellsToPlan(rowIndex, manualColumns, "input harian");
      continue;
    }

    const hasLiteralDay = !formulaRow[currentColumns.date] && day !== null;
    const hasKnownTestText = manualColumns.some(function (column) {
      return normalizeHeader_(row[column]).indexOf(testResidue) !== -1;
    });
    if (hasLiteralDay || hasKnownTestText) {
      addCellsToPlan(rowIndex, strayRowColumns, "sisa uji di area footer");
    }
  }

  if (!foundJanuary || !foundJanuaryHeader) {
    throw new Error("Blok JANUARI atau header Work Order tidak ditemukan pada tab 2027.");
  }

  if (!dryRun) {
    Object.keys(plannedRows).forEach(function (rowIndex) {
      const rowPlan = plannedRows[rowIndex];
      clearWorkOrderTemplateInputCells_(
        sheet, rowPlan.rowNumber, rowPlan.formulaRow, rowPlan.columns
      );
    });
    SpreadsheetApp.flush();
  }

  const result = {
    sheetTab: sheet.getName(),
    dryRun: dryRun,
    rows: Object.keys(plannedRows).length,
    cells: plannedCells,
    clearedCells: dryRun ? 0 : plannedCells.length
  };
  Logger.log(JSON.stringify(result, null, 2));
  return result;
}

function clearTemplateWorkOrderDailyInputsOnce() {
  const config = readConfig_();
  const sheet = config.spreadsheet.getSheetByName("TEMPLATE WO");
  if (!sheet) throw new Error("Tab TEMPLATE WO tidak ditemukan.");

  const dataRange = sheet.getDataRange();
  const displayValues = dataRange.getDisplayValues();
  const rawValues = dataRange.getValues();
  const formulas = dataRange.getFormulas();
  const rowsToClear = [];
  const foundMonths = {};
  const foundHeaders = {};
  let currentMonth = -1;
  let currentColumns = null;

  for (let rowIndex = 0; rowIndex < displayValues.length; rowIndex++) {
    const row = displayValues[rowIndex];
    const firstCell = normalizeHeader_(row[0]);
    const monthIndex = WO_SYNC_MONTHS_.indexOf(firstCell);
    if (monthIndex !== -1) {
      currentMonth = monthIndex;
      currentColumns = null;
      foundMonths[monthIndex] = true;
      continue;
    }

    if (isWorkOrderCumulativeMarker_(firstCell)) {
      currentMonth = -1;
      currentColumns = null;
      continue;
    }

    const headerColumns = mapWorkOrderColumns_(row);
    if (headerColumns) {
      currentColumns = headerColumns;
      if (currentMonth >= 0) foundHeaders[currentMonth] = true;
      continue;
    }
    if (currentMonth < 0 || !currentColumns) continue;

    const rawRow = rawValues[rowIndex] || [];
    const formulaRow = formulas[rowIndex] || [];
    const rawDate = rawRow[currentColumns.date];
    const displayDate = String(row[currentColumns.date] == null ? "" : row[currentColumns.date]).trim();
    const day = rawDate instanceof Date && Number.isFinite(rawDate.getTime())
      ? rawDate.getDate()
      : Number(displayDate || rawDate);
    if (!Number.isInteger(day) || day < 1 || day > 31) continue;

    const inputColumns = [
      currentColumns.a94,
      currentColumns.a95,
      currentColumns.note
    ].concat(Object.keys(currentColumns.assets).map(function (key) {
      return currentColumns.assets[key];
    }));
    const columnsToClear = inputColumns.filter(function (column) {
      if (column < 0 || formulaRow[column]) return false;
      const value = rawRow[column];
      const displayValue = row[column];
      return String(value == null ? displayValue == null ? "" : displayValue : value).trim() !== "";
    });
    if (columnsToClear.length) {
      rowsToClear.push({
        rowNumber: rowIndex + 1,
        formulaRow: formulaRow,
        columns: columnsToClear
      });
    }
  }

  const missingMonths = WO_SYNC_MONTHS_.filter(function (_, index) {
    return !foundMonths[index] || !foundHeaders[index];
  });
  if (missingMonths.length) {
    throw new Error("Blok bulan/header tidak ditemukan pada TEMPLATE WO: " + missingMonths.join(", ") + ".");
  }

  let clearedCells = 0;
  rowsToClear.forEach(function (item) {
    clearWorkOrderTemplateInputCells_(sheet, item.rowNumber, item.formulaRow, item.columns);
    clearedCells += item.columns.length;
  });
  const result = {
    sheetTab: sheet.getName(),
    rows: rowsToClear.length,
    clearedCells: clearedCells
  };
  Logger.log("Tab " + result.sheetTab + ": " + result.clearedCells +
    " sel input di " + result.rows + " baris tanggal dibersihkan.");
  return result;
}

function yearFromSheetName_(sheetName) {
  const normalizedName = String(sheetName || "").trim();
  if (/^NEW\s+2026$/i.test(normalizedName)) return 2026;
  const match = /^(20\d{2})$/.exec(normalizedName);
  if (!match) return null;
  const year = Number(match[1]);
  return isSupportedWorkOrderYear_(year) ? year : null;
}

function resolveWorkOrderSheet_(config, year) {
  return ensureWorkOrderYearSheet_(config, year);
}

function getWorkOrderYearData_(config, year) {
  validateWorkOrderYear_(year);
  const currentSheet = ensureWorkOrderYearSheet_(config, year);
  const availableYears = listWorkOrderYears_(config);
  const currentYearEntry = availableYears.find(function (item) { return item.year === year; }) ||
    { year: year, sheetTab: currentSheet.getName() };

  const previousYears = availableYears.filter(function (item) { return item.year < year; })
    .sort(function (a, b) { return a.year - b.year; });
  const priorCumulative = { total: 0, assets: emptyWorkOrderCounts_() };
  previousYears.forEach(function (item) {
    const sheet = config.spreadsheet.getSheetByName(item.sheetTab);
    const parsed = parseWorkOrderSheetData_(sheet, item.year);
    parsed.months.forEach(function (month) {
      month.days.forEach(function (day) {
        priorCumulative.total += day.total;
        Object.keys(priorCumulative.assets).forEach(function (key) {
          priorCumulative.assets[key] += day.assets[key];
        });
      });
    });
  });

  const current = parseWorkOrderSheetData_(currentSheet, year);
  let yearRunningTotal = 0;
  const yearRunningAssets = emptyWorkOrderCounts_();
  const cumulativeByMonth = current.months.map(function (month) {
    month.days.forEach(function (day) {
      yearRunningTotal += day.total;
      Object.keys(yearRunningAssets).forEach(function (key) {
        yearRunningAssets[key] += day.assets[key];
      });
    });
    const cumulativeAssets = Object.assign({}, priorCumulative.assets);
    Object.keys(cumulativeAssets).forEach(function (key) {
      cumulativeAssets[key] += yearRunningAssets[key];
    });
    return {
      month: month.month,
      runningTotal: priorCumulative.total + yearRunningTotal,
      kumAssets: cumulativeAssets,
      yearRunningTotal: yearRunningTotal,
      yearKumAssets: Object.assign({}, yearRunningAssets),
      hasRecap: month.hasRecap
    };
  });

  return {
    ok: true,
    year: year,
    sheetTab: currentYearEntry.sheetTab,
    years: availableYears,
    rows: current.rows,
    rowCount: current.rows.length,
    hasRecapByMonth: current.months.map(function (month) { return month.hasRecap; }),
    priorCumulative: priorCumulative,
    cumulativeByMonth: cumulativeByMonth
  };
}

function parseWorkOrderSheetData_(sheet, year) {
  const dataRange = sheet.getDataRange();
  const values = dataRange.getDisplayValues();
  const rawValues = dataRange.getValues();
  const timeZone = sheet.getParent().getSpreadsheetTimeZone();
  // Keep physical row indexes stable while excluding footer/orphan dates from GET consumers.
  const apiRows = values.map(function (row) { return row.slice(); });
  const months = WO_SYNC_MONTHS_.map(function (_, index) {
    return { month: index + 1, days: [], hasRecap: false };
  });
  let currentMonth = -1;
  let currentColumns = null;
  let lastKnownColumns = null;

  values.forEach(function (row, rowIndex) {
    const firstCell = normalizeHeader_(row[0]);
    const markerIndex = WO_SYNC_MONTHS_.indexOf(firstCell);
    if (markerIndex !== -1) {
      currentMonth = markerIndex;
      currentColumns = null;
      return;
    }
    if (isWorkOrderFooterMarker_(firstCell)) {
      const footerColumns = currentColumns || lastKnownColumns;
      if (footerColumns) apiRows[rowIndex][footerColumns.date] = "";
      currentMonth = -1;
      currentColumns = null;
      return;
    }
    const headerColumns = mapWorkOrderColumns_(row);
    if (headerColumns) {
      currentColumns = headerColumns;
      lastKnownColumns = headerColumns;
      return;
    }
    if (currentMonth < 0 || !currentColumns) {
      if (lastKnownColumns) apiRows[rowIndex][lastKnownColumns.date] = "";
      return;
    }

    const monthNumber = currentMonth + 1;
    const rawRow = rawValues[rowIndex] || [];
    let dayNumber = workOrderDayFromCell_(
      rawRow[currentColumns.date], row[currentColumns.date], year, monthNumber, timeZone
    );
    if (dayNumber === null) return;

    const assets = {};
    WO_SYNC_ASSETS_.forEach(function (asset) {
      assets[asset.key] = parseWorkOrderCount_(row[currentColumns.assets[asset.key]]);
    });
    const a94 = parseWorkOrderCount_(row[currentColumns.a94]);
    const a95 = parseWorkOrderCount_(row[currentColumns.a95]);
    const calculatedTotal = Object.keys(assets).reduce(function (sum, key) {
      return sum + assets[key];
    }, a94 + a95);
    const dailyTotalValue = String(row[currentColumns.dailyTotal] || "").trim();
    const total = dailyTotalValue
      ? parseWorkOrderCount_(dailyTotalValue)
      : calculatedTotal;
    months[currentMonth].days.push({
      day: dayNumber,
      note: String(row[currentColumns.note] || "").trim(),
      assets: assets,
      a94: a94,
      a95: a95,
      total: total
    });
    months[currentMonth].hasRecap = true;
  });

  months.forEach(function (month) {
    const effectiveByDay = Object.create(null);
    month.days.forEach(function (day) { effectiveByDay[String(day.day)] = day; });
    month.days = Object.keys(effectiveByDay).map(function (day) { return effectiveByDay[day]; })
      .sort(function (a, b) { return a.day - b.day; });
    month.hasRecap = month.days.length > 0;
  });
  return { rows: apiRows, months: months };
}

function emptyWorkOrderCounts_() {
  const counts = {};
  WO_SYNC_ASSETS_.forEach(function (asset) { counts[asset.key] = 0; });
  counts.a94 = 0;
  counts.a95 = 0;
  return counts;
}

function parseWorkOrderCount_(value) {
  const normalized = String(value || "").replace(/[^\d-]/g, "");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function upsertWorkOrder_(config, request) {
  const payload = request.payload;
  const date = parseIsoDate_(payload.date);
  validateWorkOrderYear_(date.year);
  const requestedYearMonth = String(payload.yearMonth || "").trim();
  if (requestedYearMonth && requestedYearMonth !== date.iso.slice(0, 7)) {
    throw new Error("yearMonth antrean tidak sesuai dengan tanggal WO.");
  }
  const assets = payload.assets;
  if (!assets || typeof assets !== "object" || Array.isArray(assets)) {
    throw new Error("payload.assets harus berisi jumlah aset per key.");
  }

  const counts = {};
  WO_SYNC_ASSETS_.forEach(function (asset) {
    const value = Number(assets[asset.key]);
    if (!Number.isInteger(value) || value < 0) {
      throw new Error("Jumlah aset tidak valid untuk key " + asset.key + ".");
    }
    counts[asset.key] = value;
  });
  const a94 = nonnegativeInteger_(payload.a94, "A94");
  const a95 = nonnegativeInteger_(payload.a95, "A95");
  const note = safeText_(payload.note, 500);
  const sheet = resolveWorkOrderSheet_(config, date.year);
  const requestedSheetTab = String(payload.sheetTab || "").trim();
  if (requestedSheetTab && requestedSheetTab !== sheet.getName()) {
    throw new Error("Tab Work Order " + requestedSheetTab + " tidak sesuai dengan tahun " + date.year +
      "; tab yang benar adalah " + sheet.getName() + ".");
  }

  const dateKey = "WO_SYNC_UPDATED_AT_" + encodeURIComponent(sheet.getName()) + "_" +
    date.iso.replace(/-/g, "_");
  const statusKey = "WO_SYNC_STATUS_" + encodeURIComponent(sheet.getName()) + "_" +
    date.iso.replace(/-/g, "_");
  const properties = PropertiesService.getScriptProperties();
  const lastUpdatedAt = properties.getProperty(dateKey);
  if (lastUpdatedAt && Date.parse(request.updated_at) < Date.parse(lastUpdatedAt)) {
    throw new Error("Perubahan ditolak karena updated_at lebih lama dari data yang sudah tersinkron untuk tanggal ini.");
  }

  const target = findWorkOrderRow_(sheet, date);
  let rowNumber = 0;
  if (target.matchCount > 0) {
    rowNumber = target.lastMatchedRowNumber;
    if (!rowNumber || rowNumber !== target.rowNumber ||
      (target.insertBeforeRow && rowNumber >= target.insertBeforeRow)) {
      throw new Error("Baris tanggal WO cocok tetapi berada di luar blok aktif atau batas footer.");
    }
  } else if (target.rowNumber) {
    rowNumber = target.rowNumber;
    if (target.insertBeforeRow && rowNumber >= target.insertBeforeRow) {
      throw new Error("Baris kosong input berada di luar blok aktif atau batas footer.");
    }
    copyWorkOrderDailyTotalFormula_(sheet, rowNumber, target.columns.dailyTotal);
  } else {
    rowNumber = target.insertBeforeRow;
    if (!rowNumber) {
      throw new Error("Tidak ada baris input kosong atau penanda akhir blok bulan untuk " + date.iso + ".");
    }
    sheet.insertRowBefore(rowNumber);
    const lastColumn = sheet.getLastColumn();
    if (rowNumber > 1 && lastColumn > 0) {
      sheet.getRange(rowNumber - 1, 1, 1, lastColumn)
        .copyTo(sheet.getRange(rowNumber, 1, 1, lastColumn), { formatOnly: true });
    }
    copyWorkOrderDailyTotalFormula_(sheet, rowNumber, target.columns.dailyTotal);
  }

  if (target.matchCount === 0) {
    sheet.getRange(rowNumber, target.columns.date + 1).setValue(date.day);
  }

  WO_SYNC_ASSETS_.forEach(function (asset) {
    sheet.getRange(rowNumber, target.columns.assets[asset.key] + 1).setValue(counts[asset.key]);
  });
  sheet.getRange(rowNumber, target.columns.a94 + 1).setValue(a94);
  sheet.getRange(rowNumber, target.columns.a95 + 1).setValue(a95);
  sheet.getRange(rowNumber, target.columns.note + 1).setValue(note);
  const dailyTotal = Object.keys(counts).reduce(function (sum, key) { return sum + counts[key]; }, a94 + a95);

  SpreadsheetApp.flush();
  const writtenRow = sheet.getRange(rowNumber, 1, 1, sheet.getLastColumn()).getValues()[0];
  if (workOrderDayFromCell_(
    writtenRow[target.columns.date], writtenRow[target.columns.date], date.year, date.month,
    sheet.getParent().getSpreadsheetTimeZone()
  ) !== date.day) {
    throw new Error("Tanggal WO tidak terverifikasi pada baris target " + rowNumber + ".");
  }
  const valuesMatch = Object.keys(counts).every(function (key) {
    const value = writtenRow[target.columns.assets[key]];
    return value !== "" && value != null && Number(value) === counts[key];
  });
  const a94Written = writtenRow[target.columns.a94];
  const a95Written = writtenRow[target.columns.a95];
  const noteWritten = String(
    writtenRow[target.columns.note] == null ? "" : writtenRow[target.columns.note]
  );
  if (!valuesMatch || a94Written === "" || a94Written == null || Number(a94Written) !== a94 ||
    a95Written === "" || a95Written == null || Number(a95Written) !== a95 ||
    noteWritten !== note) {
    throw new Error("Nilai WO tidak terverifikasi pada baris target " + rowNumber + ".");
  }

  properties.setProperty(dateKey, request.updated_at);
  properties.setProperty(statusKey, JSON.stringify({
    status: payload.status,
    closed_at: payload.closed_at || "",
    updated_at: request.updated_at
  }));
  return {
    date: date.iso,
    sheetTab: sheet.getName(),
    yearMonth: date.iso.slice(0, 7),
    row: rowNumber,
    verified: true,
    daily_total: dailyTotal,
    status: payload.status,
    closed_at: payload.closed_at || "",
    updated_at: request.updated_at,
    matched_rows: target.matchCount,
    duplicate_count: Math.max(0, target.matchCount - 1),
    duplicate_warning: target.matchCount > 1
      ? "Ditemukan " + target.matchCount + " baris untuk tanggal ini; baris terakhir diperbarui."
      : ""
  };
}

function findWorkOrderRow_(sheet, date) {
  const dataRange = sheet.getDataRange();
  const values = dataRange.getDisplayValues();
  const rawValues = dataRange.getValues();
  const formulaRows = dataRange.getFormulas();
  const timeZone = sheet.getParent().getSpreadsheetTimeZone();
  let currentMonth = -1;
  let currentColumns = null;
  let section = null;

  for (let rowIndex = 0; rowIndex < values.length; rowIndex++) {
    const row = values[rowIndex];
    const firstCell = normalizeHeader_(row[0]);
    const markerIndex = WO_SYNC_MONTHS_.indexOf(firstCell);
    if (markerIndex !== -1) {
      if (currentMonth === date.month - 1 && section) {
        section.rowNumber = section.matchCount > 0
          ? section.lastMatchedRowNumber
          : section.availableRowNumber;
        section.insertBeforeRow = rowIndex + 1;
        return section;
      }
      currentMonth = markerIndex;
      currentColumns = null;
      section = null;
      continue;
    }

    if (currentMonth === date.month - 1 && section && isWorkOrderFooterMarker_(firstCell)) {
      section.rowNumber = section.matchCount > 0
        ? section.lastMatchedRowNumber
        : section.availableRowNumber;
      section.insertBeforeRow = rowIndex + 1;
      return section;
    }

    const headerColumns = mapWorkOrderColumns_(row);
    if (headerColumns) {
      currentColumns = headerColumns;
      if (currentMonth === date.month - 1) {
        section = {
          rowNumber: 0,
          insertBeforeRow: 0,
          headerRow: rowIndex + 1,
          columns: currentColumns,
          matchCount: 0,
          lastMatchedRowNumber: 0,
          availableRowNumber: 0
        };
      }
      continue;
    }

    if (currentMonth !== date.month - 1 || !currentColumns || !section) continue;
    const rawRow = rawValues[rowIndex] || [];
    const formulaRow = formulaRows[rowIndex] || [];
    let rowDay = workOrderDayFromCell_(
      rawRow[currentColumns.date], row[currentColumns.date], date.year, date.month, timeZone
    );
    if (rowDay === date.day) {
      section.lastMatchedRowNumber = rowIndex + 1;
      section.matchCount++;
      section.availableRowNumber = 0;
      continue;
    }
    if (isBlankWorkOrderInputRow_(row, rawRow, formulaRow, currentColumns)) {
      if (!section.availableRowNumber) section.availableRowNumber = rowIndex + 1;
    } else {
      section.availableRowNumber = 0;
    }
  }

  if (section) {
    section.rowNumber = section.matchCount > 0
      ? section.lastMatchedRowNumber
      : section.availableRowNumber;
    return section;
  }
  throw new Error("Blok bulan atau header TANGGAL tidak ditemukan untuk " + date.iso + ".");
}

function isBlankWorkOrderInputRow_(displayRow, rawRow, formulaRow, columns) {
  const inputColumns = [columns.date, columns.a94, columns.a95, columns.note]
    .concat(Object.keys(columns.assets).map(function (key) { return columns.assets[key]; }));
  return inputColumns.every(function (column) {
    if (column < 0 || formulaRow[column]) return false;
    return String(rawRow[column] == null ? "" : rawRow[column]).trim() === "" &&
      String(displayRow[column] == null ? "" : displayRow[column]).trim() === "";
  });
}

function copyWorkOrderDailyTotalFormula_(sheet, rowNumber, dailyTotalColumn) {
  if (dailyTotalColumn < 0 || rowNumber <= 1) return;
  const destination = sheet.getRange(rowNumber, dailyTotalColumn + 1);
  if (destination.getFormula()) return;
  const source = sheet.getRange(rowNumber - 1, dailyTotalColumn + 1);
  if (source.getFormula()) {
    source.copyTo(destination, SpreadsheetApp.CopyPasteType.PASTE_FORMULA, false);
  }
}

function isWorkOrderCumulativeMarker_(firstCell) {
  return firstCell.indexOf("KUMULATIF WO BULAN") === 0 || firstCell === "KUMULATIF WO BERJALAN";
}

function isWorkOrderFooterMarker_(firstCell) {
  return isWorkOrderCumulativeMarker_(firstCell) ||
    firstCell === "JUMLAH" || firstCell.indexOf("JUMLAH ") === 0 ||
    firstCell === "KUM ASET" || firstCell.indexOf("KUM ASET ") === 0;
}

function mapWorkOrderColumns_(headers) {
  const date = findColumn_(headers, ["TANGGAL", "DATE"]);
  if (date < 0) return null;

  const assets = {};
  let matchedAssets = 0;
  WO_SYNC_ASSETS_.forEach(function (asset) {
    const column = findColumn_(headers, asset.aliases);
    if (column >= 0) {
      assets[asset.key] = column;
      matchedAssets++;
    }
  });
  if (matchedAssets !== WO_SYNC_ASSETS_.length) return null;

  const a94 = findColumn_(headers, ["A94"]);
  const a95 = findColumn_(headers, ["A95"]);
  if (a94 < 0 || a95 < 0) return null;
  const noteHeader = findColumn_(headers, ["KETERANGAN", "KET", "CATATAN", "NOTE"]);
  const no = findColumn_(headers, ["NO"]);
  const note = noteHeader >= 0
    ? noteHeader
    : no > 0 && !normalizeHeader_(headers[no - 1]) ? no - 1 : -1;
  if (note < 0) return null;
  const dailyTotalHeader = findColumn_(headers, [
    "JUMLAH WO HARI", "JUMLAH WO HARIAN", "TOTAL WO HARIAN", "DAILY WO TOTAL", "JUMLAH WO", "WO HARIAN"
  ]);
  const dailyTotal = resolveWorkOrderDailyTotalColumn_(headers, dailyTotalHeader, note);
  if (dailyTotal < 0) return null;

  const mappedColumns = [date, a94, a95, note, dailyTotal]
    .concat(Object.keys(assets).map(function (key) { return assets[key]; }));
  if (new Set(mappedColumns).size !== mappedColumns.length) return null;

  return {
    date: date,
    assets: assets,
    a94: a94,
    a95: a95,
    note: note,
    dailyTotal: dailyTotal
  };
}

function resolveWorkOrderDailyTotalColumn_(headers, headerColumn, noteColumn) {
  if (headerColumn < 0) return -1;
  const valueColumn = headerColumn + 1;
  // The published sheet places daily-total values in the blank cell after its header.
  if (valueColumn < noteColumn && !normalizeHeader_(headers[valueColumn])) return valueColumn;
  return headerColumn;
}

function workOrderDayFromCell_(value, displayValue, year, month, timeZone) {
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    const iso = Utilities.formatDate(value, timeZone || Session.getScriptTimeZone(), "yyyy-MM-dd");
    const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!dateMatch || Number(dateMatch[1]) !== year || Number(dateMatch[2]) !== month) return null;
    const dateDay = Number(dateMatch[3]);
    return dateDay <= new Date(year, month, 0).getDate() ? dateDay : null;
  }

  if (typeof value === "number" && Number.isFinite(value) &&
    Number.isInteger(value) && value >= 1 && value <= new Date(year, month, 0).getDate()) {
    return value;
  }

  const textValue = displayValue == null || displayValue === "" ? value : displayValue;
  const text = String(textValue == null ? "" : textValue).trim();
  let match = /^(\d{1,2})$/.exec(text);
  if (match) {
    const day = Number(match[1]);
    return day >= 1 && day <= new Date(year, month, 0).getDate() ? day : null;
  }

  match = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:T.*)?$/.exec(text);
  if (match) {
    const dateYear = Number(match[1]);
    const dateMonth = Number(match[2]);
    const day = Number(match[3]);
    return dateYear === year && dateMonth === month &&
      day >= 1 && day <= new Date(year, month, 0).getDate() ? day : null;
  }

  match = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(text);
  if (!match || Number(match[3]) !== year) return null;
  const first = Number(match[1]);
  const second = Number(match[2]);
  if (first === month && second >= 1 && second <= new Date(year, month, 0).getDate()) return second;
  if (second === month && first >= 1 && first <= new Date(year, month, 0).getDate()) return first;
  return null;
}

function appendIncident_(config, request) {
  const payload = request.payload;
  const date = parseIsoDate_(payload.date);
  const sheet = config.spreadsheet.getSheetByName(config.incidentSheetName) ||
    config.spreadsheet.insertSheet(config.incidentSheetName);
  const headers = ensureIncidentHeaders_(sheet);
  const columns = {};
  headers.forEach(function (header, index) { columns[normalizeHeader_(header)] = index; });

  const idColumn = columns.ID;
  const existingRows = sheet.getLastRow() > 1
    ? sheet.getRange(2, idColumn + 1, sheet.getLastRow() - 1, 1).getDisplayValues()
    : [];
  const duplicateIndex = existingRows.findIndex(function (row) { return row[0] === request.id; });

  const values = {
    ID: request.id,
    "CREATED AT": new Date().toISOString(),
    TANGGAL: date.iso,
    WAKTU: payload.time || "",
    LOKASI: safeText_(payload.location, 120),
    ASET: safeText_(payload.asset, 120),
    URAIAN: safeText_(payload.description, 1000),
    STATUS: payload.status,
    "CLOSED AT": payload.closed_at || "",
    PELAPOR: safeText_(payload.reporter || "", 120),
    KATEGORI: safeText_(payload.category || "", 80),
    "DURASI MENIT": nonnegativeInteger_(payload.durationMinutes || 0, "durasi_menit"),
    KLASIFIKASI: safeText_(payload.classification || "", 80),
    "TERLAPOR OP PUSAT": payload.reported === true ? "Ya" : "Tidak",
    "UPDATED AT": request.updated_at,
    "CLOSING ACTION": safeText_(payload.closing_action || "", 2000),
    "CLOSED BY": safeText_(payload.closed_by || "", 120),
    "IS RECURRING": payload.is_recurring === true,
    "PREVIOUS INCIDENT ID": safeText_(payload.previous_incident_id || "", 160),
    "RECURRENCE NOTE": safeText_(payload.recurrence_note || "", 1000),
    MONITORING: payload.monitoring === true,
    "MONITORING DAYS": payload.monitoring_days === "" || payload.monitoring_days === undefined ||
      payload.monitoring_days === null ? "" : nonnegativeInteger_(payload.monitoring_days, "monitoring_days"),
    "MONITORING UNTIL": safeText_(payload.monitoring_until || "", 40),
    "MONITORING NOTE": safeText_(payload.monitoring_note || "", 1000),
    "IDEMPOTENCY KEY": safeText_(payload.idempotency_key || "", 200),
    "HANDLING NOTE": safeText_(payload.handling_note || "", 1000),
    "OPEN NOTE": safeText_(payload.open_note || "", 1000),
    "CAUSE NOTE": safeText_(payload.cause_note || "", 1000)
  };
  const photoStages = ["handling", "open", "cause", "close"];
  photoStages.forEach(function (stage) {
    const key = "photo_" + stage;
    const photo = payload[key] && typeof payload[key] === "object" &&
      !Array.isArray(payload[key]) ? payload[key] : {};
    const prefix = "PHOTO " + stage.toUpperCase();
    values[prefix + " FILE ID"] = safeText_(photo.fileId || "", 200);
    values[prefix + " VIEW URL"] = safeText_(photo.viewUrl || "", 1000);
    values[prefix + " UPLOADED AT"] = safeText_(photo.uploaded_at || "", 60);
  });
  ["LOKASI", "ASET", "URAIAN"].forEach(function (key) {
    if (!values[key]) throw new Error("Field " + key + " wajib diisi untuk log gangguan.");
  });

  const row = headers.map(function (header) {
    return Object.prototype.hasOwnProperty.call(values, normalizeHeader_(header))
      ? values[normalizeHeader_(header)]
      : "";
  });
  let rowNumber;
  if (duplicateIndex !== -1) {
    rowNumber = duplicateIndex + 2;
    const updatedAtColumn = columns["UPDATED AT"];
    const existingUpdatedAt = updatedAtColumn === undefined ? "" :
      String(sheet.getRange(rowNumber, updatedAtColumn + 1).getDisplayValue() || "");
    if (existingUpdatedAt && Date.parse(request.updated_at) < Date.parse(existingUpdatedAt)) {
      throw new Error("Perubahan gangguan ditolak karena updated_at lebih lama dari data yang sudah tersinkron.");
    }
    const updateKeys = [
      "WAKTU", "STATUS", "CLOSED AT", "UPDATED AT", "CLOSING ACTION", "CLOSED BY", "IS RECURRING",
      "PREVIOUS INCIDENT ID", "RECURRENCE NOTE", "MONITORING", "MONITORING DAYS",
      "MONITORING UNTIL", "MONITORING NOTE", "IDEMPOTENCY KEY"
    ];
    ["handling_note", "open_note", "cause_note"].forEach(function (key) {
      if (Object.prototype.hasOwnProperty.call(payload, key)) {
        updateKeys.push(key.toUpperCase().replace(/_/g, " "));
      }
    });
    photoStages.forEach(function (stage) {
      if (!Object.prototype.hasOwnProperty.call(payload, "photo_" + stage)) return;
      const prefix = "PHOTO " + stage.toUpperCase();
      updateKeys.push(prefix + " FILE ID", prefix + " VIEW URL", prefix + " UPLOADED AT");
    });
    updateKeys.forEach(function (key) {
      const column = columns[key];
      if (column !== undefined) sheet.getRange(rowNumber, column + 1).setValue(values[key]);
    });
  } else {
    sheet.appendRow(row);
    rowNumber = sheet.getLastRow();
  }
  return {
    duplicate: duplicateIndex !== -1,
    row: rowNumber,
    id: request.id,
    status: payload.status,
    time: values.WAKTU,
    closed_at: payload.closed_at || "",
    closing_action: values["CLOSING ACTION"],
    closed_by: values["CLOSED BY"],
    is_recurring: values["IS RECURRING"],
    previous_incident_id: values["PREVIOUS INCIDENT ID"],
    recurrence_note: values["RECURRENCE NOTE"],
    monitoring: values.MONITORING,
    monitoring_days: values["MONITORING DAYS"],
    monitoring_until: values["MONITORING UNTIL"],
    monitoring_note: values["MONITORING NOTE"],
    idempotency_key: values["IDEMPOTENCY KEY"],
    handling_note: values["HANDLING NOTE"],
    open_note: values["OPEN NOTE"],
    cause_note: values["CAUSE NOTE"],
    photo_handling: {
      fileId: values["PHOTO HANDLING FILE ID"],
      viewUrl: values["PHOTO HANDLING VIEW URL"],
      uploaded_at: values["PHOTO HANDLING UPLOADED AT"]
    },
    photo_open: {
      fileId: values["PHOTO OPEN FILE ID"],
      viewUrl: values["PHOTO OPEN VIEW URL"],
      uploaded_at: values["PHOTO OPEN UPLOADED AT"]
    },
    photo_cause: {
      fileId: values["PHOTO CAUSE FILE ID"],
      viewUrl: values["PHOTO CAUSE VIEW URL"],
      uploaded_at: values["PHOTO CAUSE UPLOADED AT"]
    },
    photo_close: {
      fileId: values["PHOTO CLOSE FILE ID"],
      viewUrl: values["PHOTO CLOSE VIEW URL"],
      uploaded_at: values["PHOTO CLOSE UPLOADED AT"]
    }
  };
}

function normalizeIncidentLifecycle_(payload, updatedAt) {
  const status = payload.status;
  payload.time = String(payload.time || "").trim();
  if (payload.time && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(payload.time)) {
    throw new Error("time harus berupa waktu lokal dengan format HH:mm.");
  }
  payload.is_recurring = payload.is_recurring === true;
  payload.monitoring = status === "MONITORING";
  payload.closing_action = safeText_(payload.closing_action || "", 2000);
  payload.closed_by = safeText_(payload.closed_by || "", 120);
  payload.previous_incident_id = safeText_(payload.previous_incident_id || "", 160);
  payload.recurrence_note = safeText_(payload.recurrence_note || "", 1000);
  payload.monitoring_note = safeText_(payload.monitoring_note || "", 1000);
  payload.idempotency_key = safeText_(payload.idempotency_key || "", 200);

  if (payload.monitoring_days !== undefined && payload.monitoring_days !== null &&
    payload.monitoring_days !== "") {
    payload.monitoring_days = nonnegativeInteger_(payload.monitoring_days, "monitoring_days");
    if (payload.monitoring_days < 1 || payload.monitoring_days > 365) {
      throw new Error("monitoring_days harus berada pada rentang 1 sampai 365 hari.");
    }
  } else {
    payload.monitoring_days = "";
  }
  if (payload.monitoring_until) {
    const until = String(payload.monitoring_until);
    if (!/^\d{4}-\d{2}-\d{2}(T.*)?$/.test(until) || !Number.isFinite(Date.parse(until))) {
      throw new Error("monitoring_until harus berupa tanggal ISO atau timestamp ISO yang valid.");
    }
  } else {
    payload.monitoring_until = "";
  }

  if (status === "CLOSE" || status === "MONITORING") {
    if (!payload.closing_action) {
      throw new Error("closing_action wajib diisi untuk status CLOSE atau MONITORING.");
    }
    payload.closed_at = payload.closed_at || updatedAt;
    if (!/^\d{4}-\d{2}-\d{2}T/.test(String(payload.closed_at)) ||
      !Number.isFinite(Date.parse(payload.closed_at))) {
      throw new Error("closed_at harus berupa timestamp ISO yang valid.");
    }
  } else {
    payload.closed_at = "";
  }
}

function normalizeIncidentStatus_(value) {
  const status = String(value == null ? "" : value).trim().toUpperCase();
  if (["MONITORING", "DALAM PANTAUAN", "PANTAUAN", "UNDER MONITORING"].indexOf(status) !== -1) {
    return "MONITORING";
  }
  return normalizeWorkStatus_(status);
}

function normalizeWorkStatus_(value) {
  const status = String(value == null ? "" : value).trim().toUpperCase();
  if (["OPEN", "BARU", "AKTIF", "ACTIVE", "IN PROGRESS", "IN_PROGRESS",
    "DALAM PENANGANAN", "SEDANG DITANGANI", "DIKERJAKAN", "PENANGANAN"].indexOf(status) !== -1) {
    return "OPEN";
  }
  if (["CLOSE", "CLOSED", "RESOLVED", "SELESAI", "DONE", "COMPLETED"].indexOf(status) !== -1) {
    return "CLOSE";
  }
  throw new Error("status harus bernilai OPEN atau CLOSE.");
}

function ensureIncidentHeaders_(sheet) {
  const lastColumn = Math.max(sheet.getLastColumn(), 1);
  let headers = sheet.getRange(1, 1, 1, lastColumn).getDisplayValues()[0];
  if (headers.every(function (header) { return !String(header || "").trim(); })) {
    sheet.getRange(1, 1, 1, INCIDENT_HEADERS_.length).setValues([INCIDENT_HEADERS_]);
    return INCIDENT_HEADERS_.slice();
  }

  if (findColumn_(headers, ["ID"]) < 0) {
    throw new Error("Sheet Data Gangguan sudah berisi data tetapi header ID tidak ditemukan; periksa sheet sebelum sinkron.");
  }
  INCIDENT_HEADERS_.forEach(function (header) {
    if (findColumn_(headers, [header]) === -1) {
      const newColumn = headers.length + 1;
      sheet.getRange(1, newColumn).setValue(header);
      headers.push(header);
    }
  });
  return headers;
}

function findColumn_(headers, aliases) {
  return headers.findIndex(function (header) {
    const normalizedHeader = normalizeHeader_(header);
    return aliases.some(function (alias) {
      const normalizedAlias = normalizeHeader_(alias);
      if (normalizedHeader === normalizedAlias) return true;
      const suffix = normalizedHeader.indexOf(normalizedAlias + " ") === 0
        ? normalizedHeader.slice(normalizedAlias.length).trim()
        : "";
      return /^\d+$/.test(suffix);
    });
  });
}

function normalizeHeader_(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
}

function parseIsoDate_(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ""));
  if (!match) throw new Error("Tanggal harus berformat YYYY-MM-DD.");
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new Error("Tanggal tidak valid.");
  }
  return { iso: match[0], year: year, month: month, day: day };
}

function nonnegativeInteger_(value, label) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0) throw new Error(label + " harus bilangan bulat nol atau lebih.");
  return number;
}

function safeText_(value, maxLength) {
  const text = String(value || "").trim();
  if (text.length > maxLength) throw new Error("Teks melebihi batas " + maxLength + " karakter.");
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

function jsonOutput_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
