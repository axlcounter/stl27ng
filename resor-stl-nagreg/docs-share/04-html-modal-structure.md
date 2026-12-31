# Work Order: Struktur Modal HTML

Sumber potongan: [`../work-order.html`](../work-order.html). Rentang baris asli dicantumkan di setiap bagian.

## Pembuka modal dan header

Baris 629–642:

```html
  <dialog id="daily-wo-dialog" aria-labelledby="daily-wo-title"
    class="max-h-[92vh] w-[calc(100%-1rem)] max-w-3xl overflow-y-auto rounded-lg border border-slate-300 bg-white p-0 text-slate-900 shadow-xl">
    <form id="daily-wo-form">
      <header class="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-300 bg-white px-4 py-3 sm:px-5">
        <div>
          <h2 id="daily-wo-title" class="font-headline text-headline-md text-light-primary">Input WO Harian</h2>
          <p class="font-body text-body-sm text-slate-600">Perubahan hanya disimpan setelah konfirmasi; tanggal yang sama akan ditimpa. Google Sheets tidak berubah.</p>
        </div>
        <button type="button" data-close-daily-form aria-label="Tutup form"
          class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100">
          <span class="material-symbols-outlined">close</span>
        </button>
      </header>
      <div class="flex flex-col gap-4 p-4 sm:p-5">
```

## Aset dan tombol Edit nilai

Baris 705–742:

```html
        <!-- 3. Pilih Aset yang Dirawat (terkunci sampai Edit nilai diklik) -->
        <section aria-label="Pilih aset yang dirawat">
          <div class="mb-2 flex items-center justify-between gap-2">
            <div>
              <h3 class="font-label text-label-sm font-semibold uppercase tracking-wide text-slate-800">Aset yang Dirawat</h3>
              <p class="mt-0.5 font-body text-[10px] text-slate-600">17 master aset • 299 unit • target 324/bulan • 3.791/tahun</p>
            </div>
            <button type="button" id="daily-edit-assets" aria-pressed="false"
              class="inline-flex items-center gap-1 rounded border border-slate-400 bg-slate-50 px-3 py-2 font-label text-label-sm font-semibold text-slate-800 hover:bg-slate-100">
              <span class="material-symbols-outlined text-base" aria-hidden="true">edit</span>
              <span>Edit nilai</span>
            </button>
          </div>

          <p id="daily-asset-preset-status" class="mb-2 min-h-4 font-body text-[10px] text-slate-600"></p>

          <div class="mb-2 grid gap-2 sm:grid-cols-2" hidden style="display:none">
            <label for="daily-asset-picker" class="flex flex-col gap-1 font-label text-label-sm font-semibold text-slate-800">
              Pilih Aset
              <select id="daily-asset-picker" class="daily-wo-field rounded px-3 py-2 font-body text-body-sm">
                <option value="">Pilih aset untuk fokus cepat</option>
                <optgroup label="Master Aset"></optgroup>
                <optgroup label="Kolom Pelengkap"></optgroup>
              </select>
            </label>

            <label for="daily-asset-filter" class="flex flex-col gap-1 font-label text-label-sm font-semibold text-slate-800">
              Tampilan Aset
              <select id="daily-asset-filter" class="daily-wo-field rounded px-3 py-2 font-body text-body-sm">
                <option value="all" selected>Semua Aset</option>
                <option value="preset">Hanya Preset Lokasi</option>
              </select>
            </label>
          </div>

          <div id="daily-asset-inputs"></div>
        </section>
```

## CSS kartu aset netral/terpilih dan grid responsif

Baris 124–139:

```css
    #daily-asset-inputs .asset-card {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      height: 100%;
      border: 1.5px solid #cbd5e1 !important;
      background-color: #ffffff !important;
      border-radius: 0.625rem;
      padding: 0.75rem;
      box-shadow: none !important;
      outline: none;
    }
    #daily-asset-inputs .asset-card.is-selected {
      border-color: #f97316 !important;
      background-color: #fff7ed !important;
    }
```

Kartu biasa memakai latar putih dan border netral. State `.is-selected` memakai warna oranye; `[data-selected="true"]` juga memiliki outline oranye dengan spesifisitas yang mengalahkan rule outline netral. Baris 241–247:

```css
    #daily-asset-inputs .asset-card[data-selected="true"] {
      outline: 2px solid #f97316;
      outline-offset: 1px;
    }
    .daily-asset-card[hidden] {
      display: none !important;
    }
```

CSS menjadi satu sumber pengaturan grid; deklarasi grid Tailwind duplikat pada elemen dihapus. Baris 260–277:

```css
    #daily-asset-inputs {
      display: grid;
      grid-template-columns: 1fr;
      gap: 0.625rem;
      width: 100%;
      box-sizing: border-box;
    }

    @media (min-width: 480px) {
      #daily-asset-inputs {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }

    @media (min-width: 1024px) {
      #daily-asset-inputs {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
    }
```

## Keterangan dan tombol Edit Manual / Reset

Baris 743–767:

```html
        <!-- 4. Keterangan / KET -->
        <fieldset class="rounded-md border border-slate-300 bg-white p-3">
          <legend class="px-1 font-label text-label-sm font-semibold text-slate-800">Keterangan</legend>
          <div class="keterangan-bar">
            <label for="daily-wo-note" class="flex min-w-0 flex-1 flex-col gap-1 font-label text-label-sm font-semibold text-slate-800">
              Ringkasan Keterangan
              <input id="daily-wo-note" name="note" type="text" maxlength="160" readonly aria-live="polite"
                placeholder="Lokasi + aset aktif + Mitra kerja"
                class="daily-wo-field rounded px-3 py-2 font-body text-body-sm">
            </label>
            <div class="keterangan-actions">
              <button type="button" id="daily-ket-edit" aria-pressed="false"
                class="inline-flex h-10 items-center gap-1 rounded border border-slate-400 bg-slate-50 px-3 font-label text-label-sm font-semibold text-slate-800 hover:bg-slate-100">
                <span class="material-symbols-outlined text-base" aria-hidden="true">edit</span>
                <span>Edit Manual</span>
              </button>
              <button type="button" id="daily-ket-auto" aria-label="Reset keterangan" title="Reset keterangan"
                class="inline-flex h-10 shrink-0 items-center gap-1 rounded border border-slate-400 bg-slate-50 px-3 font-label text-label-sm font-semibold text-slate-800 hover:bg-slate-100">
                <span class="material-symbols-outlined text-base" aria-hidden="true">sync</span>
                <span>Reset</span>
              </button>
            </div>
          </div>
          <p id="daily-ket-mode" class="mt-1 font-body text-[10px] text-slate-600"></p>
        </fieldset>
```

## Switch dan input jumlah A94/A95

Baris 769–795:

```html
        <!-- 5. Pelengkap A94 / A95 -->
        <section id="daily-extra-section" class="rounded-md border border-slate-300 bg-slate-50 p-3">
          <div class="mb-2 flex items-center justify-between">
            <h3 class="font-label text-label-sm font-semibold text-slate-900">Pelengkap A94 / A95 (Opsional)</h3>
            <span class="font-body text-[10px] text-slate-500">Terpisah dari total master aset 299</span>
          </div>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div class="flex items-center justify-between gap-2 rounded border border-slate-200 bg-white px-3 py-2">
              <label class="wo-switch text-body-sm font-medium text-slate-800">
                <input id="daily-toggle-a94" type="checkbox" data-extra-toggle="A94">
                <span class="wo-switch-track" aria-hidden="true"></span>
                <span>Kolom A94 (Pekerjaan Lain)</span>
              </label>
              <input id="daily-extra-A94" name="A94" data-asset-key="a94" type="number" min="0" value="0" disabled
                class="daily-wo-field daily-extra-amount rounded border border-slate-300 px-2 py-1 text-right font-mono text-body-sm disabled:bg-slate-100">
            </div>
            <div class="flex items-center justify-between gap-2 rounded border border-slate-200 bg-white px-3 py-2">
              <label class="wo-switch text-body-sm font-medium text-slate-800">
                <input id="daily-toggle-a95" type="checkbox" data-extra-toggle="A95">
                <span class="wo-switch-track" aria-hidden="true"></span>
                <span>Kolom A95 (Pekerjaan Tambahan)</span>
              </label>
              <input id="daily-extra-A95" name="A95" data-asset-key="a95" type="number" min="0" value="0" disabled
                class="daily-wo-field daily-extra-amount rounded border border-slate-300 px-2 py-1 text-right font-mono text-body-sm disabled:bg-slate-100">
            </div>
          </div>
        </section>
```

## Tombol footer dan penutup modal

Baris 821–830:

```html
        <p id="daily-wo-status" role="status" aria-live="polite" class="font-body text-body-sm text-slate-600"></p>
      </div>

      <footer class="sticky bottom-0 flex justify-end gap-2 border-t border-slate-300 bg-white px-4 py-3 sm:px-5">
        <button type="button" data-close-daily-form class="rounded border border-slate-400 px-4 py-2 font-label text-label-lg font-semibold text-slate-800 hover:bg-slate-100">Batal</button>
        <button type="submit" class="rounded bg-kai-orange px-4 py-2 font-label text-label-lg font-semibold text-slate-950 hover:bg-orange-600">Simpan &amp; Input WO</button>
      </footer>
    </form>
  </dialog>
```

## Changelog

- 2026-12-23 — Grid kartu aset dipusatkan di CSS; state selected konsisten oranye dan selector `[data-selected="true"]` dibuat cukup spesifik. Playwright 420×900: grid satu kolom, kartu terpilih oranye, Reset mengembalikan semua kartu ke warna netral.
- 2026-12-23 — Playwright 420×900 memverifikasi perubahan lokasi/aset pada KET, teks manual tidak tertimpa preview, dan Batal tidak menyimpan perubahan draft ke localStorage.
