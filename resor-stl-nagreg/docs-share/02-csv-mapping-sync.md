# Work Order: CSV Mapping & Sync

Sumber potongan: [`../work-order.html`](../work-order.html) dan [`../dashboard.html`](../dashboard.html). Setiap rentang menunjukkan nomor baris asli.

## URL CSV

Baris 836:

```javascript
      const URL_CSV = "https://docs.google.com/spreadsheets/d/e/2PACX-1vRmHxYlTcFMTHeqRQBEXm8O1N7a_Jt8jxGYAThdh3eNC3MEUkRKB8noNs9Yla8yoPQfkAExui_Q5OyY/pub?gid=638426617&single=true&output=csv";
```

## Pemetaan aset ke nama header

Baris 859–877:

```javascript
      const ASSET_MASTER = [
        { key: "wesel", label: "Penggerak Wesel Elektrik/Mekanik", count: 29, cycle: "2 mingguan", monthly: 58, yearly: 696, csvHeader: "WESEL" },
        { key: "neg_cek", label: "Negative check interlocking", count: 4, cycle: "Bulanan", monthly: 4, yearly: 48, csvHeader: "NEG CEK" },
        { key: "p_dalam", label: "Peralatan Dalam Sinyal Elektrik/Mekanik", count: 17, cycle: "Bulanan", monthly: 17, yearly: 204, csvHeader: "P.DALAM" },
        { key: "cd", label: "Catu Daya", count: 12, cycle: "Bulanan", monthly: 12, yearly: 144, csvHeader: "CD" },
        { key: "sinyal", label: "Peraga Sinyal Elektrik/Mekanik", count: 49, cycle: "Bulanan", monthly: 49, yearly: 588, csvHeader: "SINYAL" },
        { key: "deteksi_ka", label: "Pendeteksi KA Axc Frausher dan Kontak Rel Mekanik", count: 41, cycle: "Bulanan", monthly: 41, yearly: 492, csvHeader: "DETEKSI KA" },
        { key: "sal_kawat", label: "Saluran Kawat", count: 45, cycle: "Bulanan", monthly: 45, yearly: 540, csvHeader: "SAL KAWAT" },
        { key: "coo_1m", label: "Saluran Blok COO 1 Bulan", count: 4, cycle: "Bulanan", monthly: 4, yearly: 48, csvHeader: "COO" },
        { key: "coo_6m", label: "Saluran Blok COO 6 Bulan", count: 4, cycle: "6 bulanan", monthly: 4, yearly: 8, csvHeader: "SAL BLOK 6 BLN" },
        { key: "pintu", label: "Peralatan Pintu Perlintasan", count: 8, cycle: "Bulanan", monthly: 8, yearly: 96, csvHeader: "PINTU" },
        { key: "t_jpl", label: "Peralatan Telekomunikasi di JPL", count: 13, cycle: "Bulanan", monthly: 13, yearly: 156, csvHeader: "T. JPL" },
        { key: "ptds", label: "Peralatan Telekomunikasi Dalam Stasiun", count: 38, cycle: "Bulanan", monthly: 38, yearly: 456, csvHeader: "PTDS" },
        { key: "ptls", label: "Peralatan Telekomunikasi Luar Stasiun", count: 11, cycle: "Bulanan", monthly: 11, yearly: 132, csvHeader: "PTLS" },
        { key: "optik", label: "Transmisi Fiber Optik", count: 13, cycle: "Bulanan", monthly: 13, yearly: 156, csvHeader: "OPTIK" },
        { key: "ws_3m", label: "Ways Station (3 bulanan)", count: 5, cycle: "3 bulanan", monthly: 5, yearly: 20, csvHeader: "WS 3 BLN" },
        { key: "base_6m", label: "Base Station (6 bulanan)", count: 1, cycle: "6 bulanan", monthly: 1, yearly: 2, csvHeader: "BASE 6 BLN" },
        { key: "ws_1y", label: "Ways Station (tahunan)", count: 5, cycle: "Tahunan", monthly: 1, yearly: 5, csvHeader: "WS 1 TH" }
      ];
```

## Parser CSV

Baris 945–980:

```javascript
      function parseCSV(text) {
        const rows = [];
        let row = [];
        let cell = "";
        let inQuotes = false;

        for (let i = 0; i < text.length; i++) {
          const character = text[i];
          if (character === '"') {
            if (inQuotes && text[i + 1] === '"') {
              cell += '"';
              i++;
            } else {
              inQuotes = !inQuotes;
            }
          } else if (character === "," && !inQuotes) {
            row.push(cell.trim());
            cell = "";
          } else if ((character === "\n" || character === "\r") && !inQuotes) {
            if (character === "\r" && text[i + 1] === "\n") i++;
            row.push(cell.trim());
            if (row.some(function (value) { return value !== ""; })) rows.push(row);
            row = [];
            cell = "";
          } else {
            cell += character;
          }
        }

        if (inQuotes) throw new Error("CSV memiliki tanda kutip yang tidak berpasangan.");
        if (cell !== "" || row.length) {
          row.push(cell.trim());
          if (row.some(function (value) { return value !== ""; })) rows.push(row);
        }
        return rows;
      }
```

## Konversi jumlah dan nama bulan

Baris 982–994:

```javascript
      function parseCount(value) {
        const text = String(value || "").trim();
        if (!text) return null;
        const normalized = text.replace(/[^\d-]/g, "");
        if (!normalized || normalized === "-") return null;
        const number = Number(normalized);
        return Number.isFinite(number) ? number : null;
      }

      function monthIndexFromName(value) {
        const normalized = String(value || "").trim().toUpperCase();
        return MONTHS.findIndex(function (month) { return month.name === normalized; });
      }
```

## Normalisasi header dan pemetaan data harian

Baris 996–1102:

```javascript
      function normalizeCsvHeader(value) {
        return String(value || "")
          .trim()
          .toUpperCase()
          .replace(/\s*\(\s*\d+\s*\)\s*/g, " ")
          .replace(/[^A-Z0-9]+/g, " ")
          .trim()
          .replace(/\s+/g, " ");
      }

      function parseWorkOrders(rows) {
        const dailyByMonth = MONTHS.map(function () { return []; });
        const header = rows.find(function (row) {
          return row.some(function (value) { return normalizeCsvHeader(value) === "TANGGAL"; });
        });
        if (!header) throw new Error("Header TANGGAL tidak ditemukan pada CSV.");

        function mapColumns(headerRow) {
          const normalizedHeaders = headerRow.map(normalizeCsvHeader);
          function requireColumn(headerName) {
            const index = normalizedHeaders.indexOf(normalizeCsvHeader(headerName));
            if (index === -1) throw new Error("Kolom CSV tidak ditemukan: " + headerName);
            return index;
          }

          const assetColumns = {};
          ASSET_MASTER.forEach(function (asset) {
            assetColumns[asset.key] = requireColumn(asset.csvHeader);
          });
          const noteHeaderColumn = ["KETERANGAN", "KET", "CATATAN", "NOTE"]
            .map(function (name) { return normalizedHeaders.indexOf(normalizeCsvHeader(name)); })
            .find(function (index) { return index !== -1; });
          const noColumn = normalizedHeaders.indexOf("NO");
          const noteColumn = noteHeaderColumn !== undefined
            ? noteHeaderColumn
            : noColumn > 0 && normalizedHeaders[noColumn - 1] === "" ? noColumn - 1 : -1;
          if (noteColumn === -1) throw new Error("Kolom Keterangan CSV tidak ditemukan.");

          return {
            dateColumn: requireColumn("TANGGAL"),
            assetColumns: assetColumns,
            a94Column: requireColumn("A94"),
            a95Column: requireColumn("A95"),
            noteColumn: noteColumn
          };
        }

        let currentMonth = -1;
        let currentColumns = mapColumns(header);

        rows.forEach(function (row) {
          if (row.some(function (value) { return normalizeCsvHeader(value) === "TANGGAL"; })) {
            currentColumns = mapColumns(row);
            return;
          }

          const firstCell = String(row[0] || "").trim();
          const monthMarker = monthIndexFromName(firstCell);
          if (monthMarker !== -1) {
            currentMonth = monthMarker;
            return;
          }

          const dateValue = String(row[currentColumns.dateColumn] || "").trim();
          if (currentMonth === -1 || !/^\d{1,2}$/.test(dateValue)) return;
          const day = Number(dateValue);
          const daysInMonth = new Date(2026, currentMonth + 1, 0).getDate();
          if (day < 1 || day > daysInMonth) return;

          const assetCounts = {};
          ASSET_MASTER.forEach(function (asset) {
            assetCounts[asset.key] = parseCount(row[currentColumns.assetColumns[asset.key]]) || 0;
          });
          const a94 = parseCount(row[currentColumns.a94Column]) || 0;
          const a95 = parseCount(row[currentColumns.a95Column]) || 0;
          dailyByMonth[currentMonth].push({
            day: day,
            note: String(row[currentColumns.noteColumn] || "").trim(),
            assets: assetCounts,
            a94: a94,
            a95: a95
          });
        });

        dailyByMonth.forEach(function (days) {
          days.sort(function (a, b) { return a.day - b.day; });
        });
        const state = { year: 2026, months: {} };
        dailyByMonth.forEach(function (days, index) {
          const month = index + 1;
          const stateDays = {};
          days.forEach(function (day) {
            const counts = emptyRecapCounts();
            ASSET_MASTER.forEach(function (asset) { counts[asset.key] = day.assets[asset.key]; });
            counts.a94 = day.a94;
            counts.a95 = day.a95;
            const date = normalizeWorkDate("2026-" + month + "-" + day.day);
            stateDays[String(date.day)] = makeDailyStateRow(date.iso, counts, {
              note: day.note,
              locations: locationsFromKet(day.note),
              withMitra: /\bMITRA KERJA\b/i.test(day.note)
            });
          });
          state.months[month] = { days: stateDays };
        });
        return recomputeAllMonths(state, 2026);
      }
```

Setiap baris header `TANGGAL` membangun ulang peta kolom, sehingga perubahan urutan/kolom kosong per bulan tidak memakai posisi header bulan sebelumnya. KET menggunakan header bernama jika tersedia; jika tidak, pemetaan mencari kolom kosong tepat sebelum `NO`.

## Kontrak header dashboard

Alias aset dan daftar key berasal dari header, bukan indeks CSV tetap. Baris 632–653:

```javascript
  const WO_ASSET_HEADERS = {
    wesel: ["WESEL", "PENGGERAK WESEL"],
    p_dalam: ["P DALAM", "PDSM", "PERALATAN DALAM SINYAL"],
    sinyal: ["SINYAL", "PERAGA SINYAL"],
    deteksi_ka: ["DETEKSI KA", "PENDETEKSI KA"],
    pintu: ["PINTU", "PINTU PERLINTASAN"],
    neg_cek: ["NEG CEK", "NEGATIVE CEK", "NEGATIVE CHECK"],
    coo_1m: ["COO", "COO 1 BLN", "COO 1 BULAN", "SALURAN BLOK COO 1 BULAN"],
    cd: ["CD", "CATU DAYA"],
    sal_kawat: ["SAL KAWAT", "SALURAN KAWAT"],
    optik: ["OPTIK", "TRANSMISI FIBER OPTIK"],
    ptds: ["PTDS", "PERALATAN TELEKOMUNIKASI DALAM STASIUN"],
    ws_3m: ["WS 3 BLN", "WAYS STATION 3 BULAN"],
    base_6m: ["BASE 6 BLN", "BASE STATION", "BASE STATION 6 BULAN"],
    coo_6m: ["SAL BLOK 6 BLN", "SAL BLOK 6 BULAN", "COO 6 BLN", "COO 6 BULAN", "SALURAN BLOK COO 6 BULAN"],
    ws_1y: ["WS 1 TH", "WS 1 THN", "WS 1 Y", "WS 1Y", "WAYS STATION TAHUNAN"],
    a94: ["A94"],
    a95: ["A95"],
    t_jpl: ["T JPL", "JPL", "PERALATAN TELEKOMUNIKASI DI JPL"],
    ptls: ["PTLS", "PERALATAN TELEKOMUNIKASI LUAR STASIUN"]
  };
  const WO_ASSET_KEYS = Object.keys(WO_ASSET_HEADERS);
```

`buildWOColumnMap()` (baris 718–756) mencari kolom tanggal, aset, A94/A95, jumlah WO harian, kumulatif, dan KET melalui alias header. Jika header KET tidak ada, fallback-nya adalah kolom kosong tepat sebelum `NO`:

```javascript
  function buildWOColumnMap(headers) {
    const dateIndex = findWOColumnIndex(headers, ["TANGGAL", "DATE"]);
    if (dateIndex < 0) return null;

    const dailyTotalIndex = findWOColumnIndex(headers, [
      "JUMLAH WO HARI", "JUMLAH WO HARIAN", "TOTAL WO HARIAN", "DAILY WO TOTAL", "JUMLAH WO", "WO HARIAN"
    ]);
    const assetTypeIndex = findWOColumnIndex(headers, [
      "JENIS ASET", "TIPE ASET", "NAMA ASET", "ASSET TYPE", "ASSET"
    ]);
    const assetColumns = {};
    let matchedAssets = 0;
    WO_ASSET_KEYS.forEach(function (key) {
      const index = findWOColumnIndex(headers, WO_ASSET_HEADERS[key]);
      if (index >= 0) {
        assetColumns[key] = index;
        matchedAssets++;
      }
    });
    if (!matchedAssets && !(assetTypeIndex >= 0 && dailyTotalIndex >= 0)) return null;
    const noteHeaderIndex = findWOColumnIndex(headers, ["KETERANGAN", "KET", "CATATAN", "NOTE"]);
    const noIndex = findWOColumnIndex(headers, ["NO"]);
    const noteIndex = noteHeaderIndex >= 0
      ? noteHeaderIndex
      : noIndex > 0 && !normalizeWOHeader(headers[noIndex - 1]) ? noIndex - 1 : -1;

    return {
      dateIndex: dateIndex,
      format: matchedAssets ? "wide" : "long",
      assetTypeIndex: assetTypeIndex,
      assetColumns: assetColumns,
      dailyTotalIndex: dailyTotalIndex,
      noteIndex: noteIndex,
      runningTotalIndex: findWOColumnIndex(headers, [
        "KUMULATIF WO BERJALAN", "KUMULATIF WO TAHUNAN", "KUMULATIF WO", "KUMULATIF",
        "RUNNING WO TOTAL"
      ])
    };
  }
```

`parseDashboardRows()` memakai peta yang ditemukan pada setiap header, menyimpan KET, membaca total harian/kumulatif, dan menjumlahkan A94/A95 bersama rekap WO. Baris 804–895:

```javascript
  function parseDashboardRows(rows) {
    const dailyByMonth = BULAN_WO.map(function () { return Object.create(null); });
    const runningTotals = Array(12).fill(null);
    let currentMonth = -1;
    let currentColumns = null;

    rows.forEach(function (row) {
      const firstCell = String(row[0] || "").trim();
      const monthIndex = BULAN_WO.findIndex(function (month) {
        return month.nama === firstCell.toUpperCase();
      });
      if (monthIndex !== -1) {
        currentMonth = monthIndex;
        return;
      }

      const detectedColumns = buildWOColumnMap(row);
      if (detectedColumns) {
        currentColumns = detectedColumns;
        return;
      }

      const normalizedFirstCell = normalizeWOHeader(firstCell);
      if (/^KUMULATIF WO BERJALAN$/.test(normalizedFirstCell) && currentMonth >= 0) {
        const totalIndex = currentColumns
          ? (currentColumns.runningTotalIndex >= 0
            ? currentColumns.runningTotalIndex
            : currentColumns.dailyTotalIndex)
          : -1;
        const reportedTotal = readWOCountCell(row, totalIndex);
        runningTotals[currentMonth] = reportedTotal === null
          ? lastWOCountInRow(row)
          : reportedTotal;
        return;
      }

      if (!currentColumns) return;
      const dateValue = row[currentColumns.dateIndex];
      const date = parseWODateValue(dateValue, currentMonth);
      if (!date) return;

      if (currentColumns.format === "long") {
        const key = assetKeyFromLabel(row[currentColumns.assetTypeIndex]);
        if (!key) return;
        const amount = parseWOCount(row[currentColumns.dailyTotalIndex]);
        const note = currentColumns.noteIndex >= 0
          ? String(row[currentColumns.noteIndex] || "").trim()
          : "";
        const runningTotal = readWOCountCell(row, currentColumns.runningTotalIndex);
        if (runningTotal !== null) runningTotals[date.month - 1] = runningTotal;
        const dayKey = String(date.day);
        let dailyEntry = dailyByMonth[date.month - 1][dayKey];
        if (!dailyEntry) {
          dailyEntry = {
            date: date,
            counts: Object.fromEntries(WO_ASSET_KEYS.map(function (assetKey) { return [assetKey, 0]; })),
            total: 0,
            note: note
          };
          dailyByMonth[date.month - 1][dayKey] = dailyEntry;
        }
        if (note) dailyEntry.note = note;
        dailyEntry.counts[key] += amount;
        dailyEntry.total += amount;
        return;
      }

      const counts = {};
      WO_ASSET_KEYS.forEach(function (key) {
        const column = currentColumns.assetColumns[key];
        counts[key] = column === undefined ? 0 : parseWOCount(row[column]);
      });
      const calculatedTotal = WO_ASSET_KEYS.reduce(function (sum, key) {
        return sum + counts[key];
      }, 0);
      const dailyTotal = readWOCountCell(row, currentColumns.dailyTotalIndex);
      const runningTotal = readWOCountCell(row, currentColumns.runningTotalIndex);
      const note = currentColumns.noteIndex >= 0
        ? String(row[currentColumns.noteIndex] || "").trim()
        : "";

      if (runningTotal !== null) runningTotals[date.month - 1] = runningTotal;
      dailyByMonth[date.month - 1][String(date.day)] = {
        date: date,
        counts: counts,
        total: dailyTotal === null ? calculatedTotal : dailyTotal,
        note: note
      };
    });

    return { dailyByMonth: dailyByMonth, runningTotals: runningTotals };
  }
```

## Fetch dan sinkronisasi Google Sheets

`loadWorkOrders()` pada work-order.html, baris 2085–2107:

```javascript
      async function loadWorkOrders() {
        try {
          const response = await fetch(URL_CSV, { cache: "no-store" });
          if (!response.ok) throw new Error("HTTP " + response.status);
          csvWorkOrders = parseWorkOrders(parseCSV(await response.text()));
          workOrders = recomputeAllMonths(
            applySavedDailyEntries(csvWorkOrders, savedDailyEntries),
            csvWorkOrders.year || 2026
          );
          if (!storageReadFailed) {
            updateLoadStatus(
              "Data live dimuat dari Google Sheets." +
                (savedDailyEntries.length ? " " + formatNumber(savedDailyEntries.length) + " tanggal memakai input lokal." : ""),
              false
            );
          }
          render();
          fillFormForDate();
        } catch (error) {
          updateLoadStatus("Gagal memuat data Google Sheets. Periksa koneksi, URL publikasi, atau format CSV.", true);
          console.error("Gagal memuat data Work Order dari Google Sheets:", error);
        }
      }
```

## Kontrak jumlah dan hasil pemeriksaan

- `ASSET_MASTER` memiliki 17 kelompok aset dengan total 299 unit. Target yang dipertahankan: 324 WO/bulan dan 3.791 WO/tahun (work-order.html baris 852–853).
- A94/A95 merupakan kolom pelengkap di luar 299 aset master, tetapi termasuk kunci rekap WO/kumulatif dan total harian (baris 854 dan `RECAP_KEYS`).
- CSV aktual berhasil diambil (HTTP 200): 445 baris, 12 header bulanan. Header diamati memiliki 30 kolom; KET berada pada kolom kosong sebelum `No.`. Indeks ini hanya catatan struktur CSV saat diuji, bukan indeks yang dikunci dalam parser.
- Uji parser dashboard dengan satu kolom tambahan sebelum aset menggeser seluruh indeks, tetapi nilai aset, KET, total harian, dan kumulatif tetap sama.

| Tanggal | Aset master nonnol | A94 | A95 | KET | Total WO harian |
|---|---|---:|---:|---|---:|
| 2026-01-01 | P.DALAM 3; NEG CEK 1; COO 1; CD 3; OPTIK 2; PTDS 8; WS 3 BLN 1; PTLS 3 | 0 | 19 | `NG Pdsm,Ptds,Coo,Fo,WS3bln` | 41 |
| 2026-12-22 | SINYAL 6; SAL KAWAT 8 | 0 | 14 | `NG, Sinyal kawat` | 28 |

Dashboard memuat kumulatif Desember `7.433` (Januari `621`); hasil parse untuk kedua tanggal di atas cocok dengan jumlah harian CSV. Reload browser tidak menghasilkan `pageerror` atau error console, termasuk dari `JSON.parse` data sesi/localStorage.

## Changelog

- 2026-12-23 — Pemetaan CSV diperbarui menjadi berbasis header per bulan untuk work-order.html dan dashboard.html, termasuk fallback KET dan A94/A95 di luar aset master. Browser memverifikasi data dua tanggal, pergeseran indeks sintetis, total kumulatif, dan tidak ada error parsing sesi.
