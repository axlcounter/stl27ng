# Work Order: State Edit

Sumber potongan: [`../work-order.html`](../work-order.html). Rentang baris di bawah merujuk ke nomor baris asli.

## `setAssetInputsEditable` dan `updateAssetInputAvailability`

Baris 1623–1641:

```javascript
      function setAssetInputsEditable(isEditable) {
        assetInputsEditable = Boolean(isEditable);
        updateAssetInputAvailability();
        const button = document.getElementById("daily-edit-assets");
        button.setAttribute("aria-pressed", assetInputsEditable ? "true" : "false");
        button.querySelector(".material-symbols-outlined").textContent = assetInputsEditable ? "done" : "edit";
        button.querySelector("span:last-child").textContent = assetInputsEditable ? "Selesai edit" : "Edit nilai";
      }

      function updateAssetInputAvailability() {
        document.querySelectorAll("[data-asset-key]").forEach(function (input) {
          const key = input.dataset.assetKey;
          const isExtra = key === "a94" || key === "a95";
          input.disabled = isExtra ? !isExtraEnabled(key) : !assetInputsEditable;
        });
        document.querySelectorAll("[data-asset-select], [data-extra-toggle]").forEach(function (input) {
          input.disabled = false;
        });
      }
```

## Listener Reset KET (`#daily-ket-auto`)

Baris 2274–2281:

```javascript
      document.getElementById("daily-ket-auto").addEventListener("click", function () {
        resetDailyAssetCheckboxes();
        document.getElementById("daily-location").value = "";
        document.getElementById("daily-with-mitra").checked = false;
        updateAssetPreset("");
        document.getElementById("daily-wo-note").value = "";
        updateDailyPreview();
      });
```

## Listener input KET manual (`#daily-wo-note`)

Baris 2265–2269:

```javascript
      document.getElementById("daily-wo-note").addEventListener("input", function () {
        keepLoadedKet = false;
        setKetManualMode(true);
        updateDailyPreview();
      });
```

## Listener Edit nilai (`#daily-edit-assets`)

Baris 2306–2308:

```javascript
      document.getElementById("daily-edit-assets").addEventListener("click", function () {
        setAssetInputsEditable(!assetInputsEditable);
      });
```

## Hook antrean setelah Simpan

Baris 2187–2203:

```javascript
        let queueError = null;
        try {
          if (!window.ResorSyncQueue) throw new Error("Modul antrean sync tidak tersedia.");
          window.ResorSyncQueue.enqueue("wo", {
            date: entry.date,
            assets: entry.assets,
            a94: entry.a94,
            a95: entry.a95,
            note: entry.note
          });
        } catch (error) {
          queueError = error;
          console.error("WO tersimpan lokal, tetapi antrean sync gagal disimpan:", error);
          if (window.ResorSyncQueue) {
            window.ResorSyncQueue.reportError("WO tersimpan lokal, tetapi antrean sync gagal disimpan: " + error.message);
          }
        }
```

Hook dijalankan sesudah `localStorage.setItem(STORAGE_KEY, ...)` berhasil. Kegagalan enqueue dilaporkan, tetapi tidak membatalkan data lokal. Pengiriman ke endpoint tidak berjalan otomatis.

## Diff singkat dan hasil cek browser

Diff: checkbox aset dan toggle A94/A95 kini selalu bisa diklik. Jumlah aset master tetap mengikuti mode Edit, sementara input A94/A95 aktif hanya jika toggle masing-masing aktif.

Playwright, viewport 420×900, tanpa menekan Edit:

| Keadaan | Checkbox Sinyal (`disabled / checked`) | Toggle A95 (`disabled / checked`) | Input A95 (`disabled / value`) | Edit |
|---|---|---|---|---|
| Modal dibuka | `false / false` | `false / false` | `true / 0` | `false` |
| Setelah klik checkbox, aktifkan toggle, lalu isi A95 | `false / true` | `false / true` | `false / 5` | `false` |
| Setelah Reset | `false / false` | `false / false` | `true / 0` | `false` |

Playwright juga menguji Simpan WO dengan endpoint belum diatur: data utama berhasil ditulis lebih dulu, lalu snapshot masuk ke `syncQueue` sebagai `pending` dengan `updated_at`. Setelah pengujian, nilai localStorage sebelum tes dipulihkan.

## Changelog

- 2026-12-22 — Mendokumentasikan hook antrean Work Order setelah penyimpanan lokal; Playwright memverifikasi item `wo` berstatus `pending`, timestamp tersedia, dan key localStorage utama dapat dipulihkan setelah tes. Endpoint tidak dikonfigurasi.
- 2026-12-23 — Listener Reset disederhanakan agar reset draft dan pembaruan KET tidak sinkron ganda; Playwright 420×900 memverifikasi KET, aset, A94/A95, dan flag manual bersih setelah Reset.
- 2026-12-23 — Memastikan state kontrol sebelum/sesudah Edit: checkbox dan toggle dapat diklik tanpa Edit; input jumlah aset master mengikuti mode Edit dan input A94/A95 mengikuti toggle. Hasil tercatat pada tabel di atas.
- 2026-12-23 — Checkbox aset dan toggle A94/A95 dipisahkan dari mode Edit; Playwright memastikan checkbox dan A95 dapat diubah tanpa Edit, lalu Reset mengembalikan checkbox/toggle ke off dan angka A95 ke 0.
- 2026-12-23 — Playwright 420×900 memverifikasi perubahan lokasi/aset memperbarui KET, Reset mengosongkan KET dan menetralkan seluruh kartu, dan KET manual tetap utuh setelah preview; Batal tidak mengubah localStorage.
