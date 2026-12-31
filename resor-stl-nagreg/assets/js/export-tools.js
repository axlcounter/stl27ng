(function (global) {
  "use strict";

  const NAVY = "163C6B";
  const ORANGE = "F16622";
  const libraryPromises = {};
  let dialog;
  let statusMessage;
  let formatButtons = [];
  let activeConfig = null;

  function loadScript(name, url, isReady) {
    if (isReady()) return Promise.resolve();
    if (libraryPromises[name]) return libraryPromises[name];

    libraryPromises[name] = new Promise(function (resolve, reject) {
      const script = document.createElement("script");
      script.src = url;
      script.async = true;
      script.onload = function () {
        if (isReady()) resolve();
        else reject(new Error("Library ekspor tidak menyediakan API yang diperlukan."));
      };
      script.onerror = function () {
        reject(new Error("Library ekspor tidak dapat dimuat. Periksa koneksi internet lalu coba lagi."));
      };
      document.head.appendChild(script);
    }).catch(function (error) {
      delete libraryPromises[name];
      throw error;
    });

    return libraryPromises[name];
  }

  function loadExcelJS() {
    return loadScript(
      "exceljs",
      "https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js",
      function () { return Boolean(global.ExcelJS && global.ExcelJS.Workbook); }
    );
  }

  function loadPdfLibraries() {
    return loadScript(
      "jspdf",
      "https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js",
      function () { return Boolean(global.jspdf && global.jspdf.jsPDF); }
    ).then(function () {
      return loadScript(
        "jspdf-autotable",
        "https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.4/dist/jspdf.plugin.autotable.min.js",
        function () { return Boolean(global.jspdf && global.jspdf.jsPDF &&
          global.jspdf.jsPDF.API && global.jspdf.jsPDF.API.autoTable); }
      );
    });
  }

  function formatDate(date) {
    return date.toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric"
    });
  }

  function normalizeValue(value) {
    if (value === null || value === undefined) return "";
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      return value.toLocaleString("id-ID");
    }
    if (typeof value === "boolean") return value ? "Ya" : "Tidak";
    return String(value);
  }

  function csvField(value, column) {
    let text = normalizeValue(value);
    if (column.identity) {
      text = '="' + text.replace(/"/g, '""') + '"';
    } else if (/^[=+\-@]/.test(text)) {
      text = "'" + text;
    }
    return '"' + text.replace(/"/g, '""') + '"';
  }

  function download(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
    global.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function saveCsv(config) {
    const lines = [
      config.columns.map(function (column) { return csvField(column.label, {}); }).join(",")
    ];
    config.rows.forEach(function (row) {
      lines.push(config.columns.map(function (column) {
        return csvField(row[column.key], column);
      }).join(","));
    });
    download(
      new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }),
      config.fileName + ".csv"
    );
  }

  function statusPalette(value) {
    const status = normalizeValue(value).toLocaleUpperCase("id-ID");
    if (/SUDAH|TERCAPAI|CLOSE|SELESAI/.test(status)) {
      return { fill: "D1FAE5", font: "065F46" };
    }
    if (/MENDEKATI|SEBAGIAN|MONITORING/.test(status)) {
      return { fill: "FEF3C7", font: "78350F" };
    }
    if (/EXPIRED|BELUM|OPEN/.test(status)) {
      return { fill: "FEE2E2", font: "991B1B" };
    }
    if (/PROSES|PROCESS/.test(status)) {
      return { fill: "DBEAFE", font: "1E3A8A" };
    }
    return null;
  }

  function hexRgb(hex) {
    return [
      parseInt(hex.slice(0, 2), 16),
      parseInt(hex.slice(2, 4), 16),
      parseInt(hex.slice(4, 6), 16)
    ];
  }

  function saveExcel(config) {
    return loadExcelJS().then(async function () {
      const workbook = new global.ExcelJS.Workbook();
      workbook.creator = "Resor STL 2.7 Nagreg";
      workbook.created = new Date();
      const sheetName = (config.title || "Data").replace(/[\\/*?:[\]]/g, " ").slice(0, 31) || "Data";
      const worksheet = workbook.addWorksheet(sheetName);
      const columnCount = config.columns.length;
      const headerRowNumber = 4;
      const exportDate = formatDate(new Date());
      const border = {
        top: { style: "thin", color: { argb: "FFD1D5DB" } },
        left: { style: "thin", color: { argb: "FFD1D5DB" } },
        bottom: { style: "thin", color: { argb: "FFD1D5DB" } },
        right: { style: "thin", color: { argb: "FFD1D5DB" } }
      };

      config.columns.forEach(function (column, index) {
        let width = String(column.label).length;
        config.rows.forEach(function (row) {
          width = Math.max(width, normalizeValue(row[column.key]).split(/\r?\n/).reduce(function (longest, line) {
            return Math.max(longest, line.length);
          }, 0));
        });
        worksheet.getColumn(index + 1).width = Math.min(80, Math.max(12, Math.ceil(width * 0.9) + 3));
      });

      worksheet.mergeCells(1, 1, 1, columnCount);
      const titleCell = worksheet.getCell(1, 1);
      titleCell.value = config.title;
      titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF" + NAVY } };
      titleCell.font = { name: "Arial", size: 16, bold: true, color: { argb: "FFFFFFFF" } };
      titleCell.alignment = { vertical: "middle", horizontal: "left" };
      titleCell.border = { bottom: { style: "medium", color: { argb: "FF" + ORANGE } } };
      worksheet.getRow(1).height = 32;

      worksheet.mergeCells(2, 1, 2, columnCount);
      const subtitleCell = worksheet.getCell(2, 1);
      subtitleCell.value = "Diekspor " + exportDate + " • " + config.rows.length + " data";
      subtitleCell.font = { name: "Arial", size: 10, color: { argb: "FF475569" } };
      subtitleCell.alignment = { vertical: "middle" };
      worksheet.getRow(2).height = 20;
      worksheet.getRow(3).height = 8;

      const headerRow = worksheet.getRow(headerRowNumber);
      config.columns.forEach(function (column, index) {
        const cell = headerRow.getCell(index + 1);
        cell.value = column.label;
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF" + NAVY } };
        cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
        cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
        cell.border = border;
      });
      headerRow.height = 32;

      config.rows.forEach(function (row, rowIndex) {
        const excelRow = worksheet.getRow(headerRowNumber + rowIndex + 1);
        let rowLines = 1;
        config.columns.forEach(function (column, columnIndex) {
          const value = row[column.key];
          const cell = excelRow.getCell(columnIndex + 1);
          cell.value = column.text ? normalizeValue(value) : value === null || value === undefined ? "" : value;
          cell.font = { name: "Arial", size: 10, color: { argb: "FF1F2937" } };
          cell.alignment = { vertical: "top", horizontal: "left", wrapText: true };
          cell.border = border;
          if (column.text) cell.numFmt = "@";
          if (rowIndex % 2 === 1) {
            cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
          }
          if (column.status) {
            const palette = statusPalette(value);
            if (palette) {
              cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF" + palette.fill } };
              cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FF" + palette.font } };
            }
          }
          const width = worksheet.getColumn(columnIndex + 1).width;
          const valueLength = normalizeValue(value).split(/\r?\n/).reduce(function (longest, line) {
            return Math.max(longest, line.length);
          }, 0);
          rowLines = Math.max(rowLines, Math.ceil(valueLength / Math.max(8, width - 2)));
        });
        excelRow.height = Math.min(409, Math.max(22, rowLines * 14));
      });

      const lastRowNumber = Math.max(headerRowNumber, headerRowNumber + config.rows.length);
      worksheet.autoFilter = {
        from: { row: headerRowNumber, column: 1 },
        to: { row: lastRowNumber, column: columnCount }
      };
      worksheet.views = [{
        state: "frozen",
        ySplit: headerRowNumber,
        topLeftCell: "A" + (headerRowNumber + 1),
        activeCell: "A" + (headerRowNumber + 1)
      }];
      worksheet.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };

      const buffer = await workbook.xlsx.writeBuffer();
      download(new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      }), config.fileName + ".xlsx");
    });
  }

  function savePdf(config) {
    return loadPdfLibraries().then(function () {
      const JsPDF = global.jspdf.jsPDF;
      const doc = new JsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      const pageWidth = doc.internal.pageSize.getWidth();
      const columns = config.columns;
      const statusColumnIndex = columns.findIndex(function (column) { return column.status; });
      const dateLabel = formatDate(new Date());
      const body = config.rows.map(function (row) {
        return columns.map(function (column) { return normalizeValue(row[column.key]); });
      });
      const compact = columns.length > 10;

      doc.autoTable({
        head: [columns.map(function (column) { return column.label; })],
        body: body,
        startY: 23,
        margin: { top: 23, right: 8, bottom: 17, left: 8 },
        theme: "grid",
        styles: {
          font: "helvetica",
          fontSize: compact ? 6.2 : 8,
          cellPadding: compact ? 1.4 : 2,
          overflow: "linebreak",
          textColor: [31, 41, 55],
          lineColor: [209, 213, 219],
          lineWidth: 0.15,
          valign: "top"
        },
        headStyles: {
          fillColor: hexRgb(NAVY),
          textColor: [255, 255, 255],
          fontStyle: "bold"
        },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        horizontalPageBreak: columns.length > 8,
        horizontalPageBreakRepeat: columns.length > 10 ? [0, 1] : 0,
        didDrawPage: function () {
          doc.setFont("helvetica", "bold");
          doc.setFontSize(11);
          doc.setTextColor.apply(doc, hexRgb(NAVY));
          doc.text(config.title, 8, 10);
          doc.setDrawColor.apply(doc, hexRgb(ORANGE));
          doc.setLineWidth(1);
          doc.line(8, 14, pageWidth - 8, 14);
        },
        didParseCell: function (cell) {
          if (cell.section !== "body" || cell.column.index !== statusColumnIndex || statusColumnIndex < 0) return;
          const palette = statusPalette(cell.cell.raw);
          if (!palette) return;
          cell.cell.styles.fillColor = hexRgb(palette.fill);
          cell.cell.styles.textColor = hexRgb(palette.font);
          cell.cell.styles.fontStyle = "bold";
        }
      });

      const pageCount = doc.internal.getNumberOfPages();
      for (let page = 1; page <= pageCount; page++) {
        doc.setPage(page);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        doc.setTextColor(71, 85, 105);
        doc.text(
          "Resor STL 2.7 Nagreg • KUPT SINTELIS DAOP 2 BANDUNG • Developed by JA69837 • Diekspor " + dateLabel,
          8,
          doc.internal.pageSize.getHeight() - 7
        );
        doc.text(
          "Halaman " + page + " / " + pageCount,
          pageWidth - 8,
          doc.internal.pageSize.getHeight() - 7,
          { align: "right" }
        );
      }
      doc.save(config.fileName + ".pdf");
    });
  }

  function ensureDialog() {
    if (dialog) return;

    const style = document.createElement("style");
    style.textContent = [
      ".resor-export-dialog{width:min(92vw,30rem);border:1px solid #cbd5e1;border-radius:12px;padding:0;color:#0f172a;box-shadow:0 20px 50px #0f172a33}",
      ".resor-export-dialog::backdrop{background:#0f294a99}",
      ".resor-export-head{display:flex;align-items:flex-start;justify-content:space-between;gap:1rem;padding:1rem 1.25rem;border-bottom:1px solid #e2e8f0}",
      ".resor-export-title{margin:0;color:#163C6B;font:600 1.1rem Arial,sans-serif}",
      ".resor-export-close{border:0;background:transparent;color:#475569;font-size:1.5rem;line-height:1;cursor:pointer}",
      ".resor-export-content{padding:1rem 1.25rem 1.25rem}",
      ".resor-export-count{margin:0 0 1rem;color:#475569;font:14px Arial,sans-serif}",
      ".resor-export-options{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.6rem}",
      ".resor-export-format{min-height:3.25rem;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#163C6B;font:600 13px Arial,sans-serif;cursor:pointer}",
      ".resor-export-format:hover{border-color:#163C6B;background:#f8fafc}",
      ".resor-export-format:disabled{opacity:.55;cursor:wait}",
      ".resor-export-error{min-height:1.25rem;margin:.9rem 0 0;color:#9a3412;font:13px/1.45 Arial,sans-serif}",
      "@media(max-width:420px){.resor-export-options{grid-template-columns:1fr}.resor-export-format{min-height:2.75rem}}"
    ].join("");
    document.head.appendChild(style);

    dialog = document.createElement("dialog");
    dialog.className = "resor-export-dialog";
    dialog.setAttribute("aria-labelledby", "resor-export-title");
    const header = document.createElement("header");
    header.className = "resor-export-head";
    const title = document.createElement("h2");
    title.id = "resor-export-title";
    title.className = "resor-export-title";
    const close = document.createElement("button");
    close.type = "button";
    close.className = "resor-export-close";
    close.setAttribute("aria-label", "Tutup pilihan ekspor");
    close.textContent = "×";
    close.addEventListener("click", function () { dialog.close(); });
    header.append(title, close);

    const content = document.createElement("div");
    content.className = "resor-export-content";
    const count = document.createElement("p");
    count.className = "resor-export-count";
    const options = document.createElement("div");
    options.className = "resor-export-options";
    statusMessage = document.createElement("p");
    statusMessage.className = "resor-export-error";
    statusMessage.setAttribute("role", "status");
    statusMessage.setAttribute("aria-live", "polite");
    [
      ["csv", "CSV (.csv)"],
      ["excel", "Excel (.xlsx)"],
      ["pdf", "PDF (.pdf)"]
    ].forEach(function (format) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "resor-export-format";
      button.dataset.exportFormat = format[0];
      button.textContent = format[1];
      button.addEventListener("click", function () { runExport(format[0]); });
      formatButtons.push(button);
      options.appendChild(button);
    });
    content.append(count, options, statusMessage);
    dialog.append(header, content);
    document.body.appendChild(dialog);
    dialog._count = count;
    dialog._title = title;
  }

  function runExport(format) {
    if (!activeConfig) return;
    statusMessage.textContent = "";
    formatButtons.forEach(function (button) { button.disabled = true; });
    statusMessage.textContent = "Menyiapkan file " + (format === "excel" ? "Excel" : format.toUpperCase()) + "…";

    let task;
    try {
      task = format === "csv"
        ? Promise.resolve(saveCsv(activeConfig))
        : format === "excel"
          ? saveExcel(activeConfig)
          : savePdf(activeConfig);
    } catch (error) {
      task = Promise.reject(error);
    }
    Promise.resolve(task).then(function () {
      dialog.close();
    }).catch(function (error) {
      console.error("Ekspor data gagal:", error);
      statusMessage.textContent = "Ekspor gagal: " + error.message;
    }).finally(function () {
      formatButtons.forEach(function (button) { button.disabled = false; });
    });
  }

  function open(config) {
    if (!config || !Array.isArray(config.columns) || !Array.isArray(config.rows) ||
      config.columns.length === 0) {
      throw new Error("Data ekspor tidak valid.");
    }
    const columns = config.columns.map(function (column) {
      if (!column || !column.key || !column.label) throw new Error("Kolom ekspor harus memiliki key dan label.");
      return {
        key: String(column.key),
        label: String(column.label),
        text: column.text === true,
        identity: column.identity === true,
        status: column.status === true
      };
    });
    const fileName = String(config.fileName || "resor-stl-export")
      .replace(/[\\/:*?"<>|]+/g, "-")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .toLocaleLowerCase("id-ID") || "resor-stl-export";
    activeConfig = {
      title: String(config.title || "Data"),
      fileName: fileName,
      columns: columns,
      rows: config.rows
    };
    ensureDialog();
    dialog._title.textContent = "Ekspor " + activeConfig.title;
    dialog._count.textContent = activeConfig.rows.length + " baris data • pilih format file";
    statusMessage.textContent = "";
    dialog.showModal();
  }

  global.ResorExport = { open: open };
})(window);
