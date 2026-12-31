# Dokumentasi Proyek Resor STL 2.7 Nagreg

Dokumen ini menjadi indeks modul, status integrasi, setup, dan QA ringkas. Inventaris diperiksa pada 2026-12-28. Workspace ini tidak memiliki metadata Git; penanda **Baru/Diperbarui** di bawah mengikuti riwayat pengerjaan yang diketahui, bukan verifikasi histori commit. Semua file proyek yang ditemukan tetap dicatat agar fungsi dan statusnya jelas.

## Ringkasan modul

### Pegawai & Sertifikasi DJKA

Halaman `../DaftarPegawai.html` memakai tabel bertingkat 19 kolom:

1. `NO`, `NAMA`, `NIPP`
2. `PANGKAT`: `GRADE`, `TMT`
3. `JABATAN`: `NAMA`, `LOKASI`, `TMT`
4. `PENDIDIKAN`, `USIA (TT, BB, HH)`, `MULAI DINAS`, `TANGGAL LAHIR`, `ALAMAT RUMAH`, `TANGGAL BEBAS TUGAS (BT)`, `NAIK PANGKAT`
5. `SERTIFIKAT DJKA`: `STATUS`, `NOMOR`, `EXPIRED`, `NO HP`

KPI dan badge status dihitung dari tanggal expired: Aktif, Mendekati Expired (<=90 hari), Expired, dan Proses. Pencarian/filter, usia otomatis, detail profil, salin nomor sertifikat, tautan WhatsApp bila nomor tersedia, formulir tambah/edit, dan CSV berjalan di klien. Avatar sidebar adalah SVG placeholder; tidak memakai gambar base64 terpotong. Data awal dan perubahan halaman ini masih berada di memori halaman (belum ada API atau persistensi lintas reload).

**Status integrasi:** UI dan interaksi lokal selesai; data seed/mock; perlu API atau persistensi jika perubahan harus dibagikan dan bertahan antarperangkat.

### Aset & Overhaul

Halaman `../aset-overhaul.html` menyediakan tujuh kategori: **Peralatan Dalam**, **Wesel**, **Peraga Sinyal**, **Saluran Kawat**, **JPL**, **Catu Daya**, **Telekomunikasi & FO**. Setiap kategori menampilkan judul dan tiga kolom dinamis. KPI Total Unit / SUDAH / BELUM dapat memfilter tabel; pencarian, status cepat, modal tambah/edit/hapus aset, reset, ekspor CSV, dan penambahan kategori dari dalam modal Tambah Aset tersedia.

Data aset disimpan pada `localStorage` key `stl27_aset_overhaul_v1`; definisi kategori disimpan terpisah pada `stl27_aset_categories_v1`. Perubahan hanya ada di browser/perangkat pengguna, bukan sinkronisasi server.

**Status integrasi:** selesai secara lokal; multi-user/API belum tersedia.

### Work Order dan tab tahunan

`../work-order.html` memuat selector tahun/bulan, label tab aktif, input harian, rekap, cache, dan antrean yang diskop menurut `sheetTab` + `YYYY-MM`. Aturan nama tab:

| Tahun | Nama tab |
|---|---|
| 2026 | `NEW 2026` (alias legacy khusus 2026; `2026` numerik juga diterima) |
| 2025, 2024, 2023 | `2025`, `2024`, `2023` |
| 2027 dan seterusnya | Wajib nama numerik persis: `2027`, `2028`, dst.; awalan `NEW` ditolak |

`../apps-script/wo-sync.gs` menyediakan `WO_SHEET_MAP`, deteksi fallback berdasarkan nama, endpoint daftar tahun/data, dan hitung kumulatif/KUM-ASET kronologis lintas tahun. Input lokal dan cache memakai `<URL-encoded sheetTab>:YYYY-MM`; antrean `syncQueue` memberi tiap item WO `scope_key` tab-bulan. Pesan rekap kosong ditampilkan saat tab tersedia tetapi bulan belum memiliki data rekap.

**Status integrasi:** UI, penyimpanan lokal, dan fallback CSV 2026 tersedia. `SYNC_ENDPOINT` menunjuk deployment uji yang kini mengembalikan JSON `ok:true` untuk `wo-years` dan `wo-data&year=2026`. POST belum diuji; ACL deployment tetap wajib dibatasi.

## Design system dan aset

- Sidebar/biru primer: `#163C6B`; aksen KAI/DJKA: `#F16622`.
- Font: **Red Hat Text** untuk display/headline; **Instrument Sans** untuk body/title/label; **Spline Sans Mono** untuk nilai monospasi; Material Symbols untuk ikon.
- Tailwind CSS dan token warna/tipografi digunakan konsisten pada halaman dashboard dan modul.
- Avatar halaman Sertifikasi DJKA menggunakan SVG; tidak ada base64 profil yang terpotong.
- Tailwind CDN dan Google Fonts dimuat dari internet; tanpa koneksi internet, fallback font tersedia tetapi sumber eksternal tidak dimuat.

## Setup / Konfigurasi Sheet

1. Buat salinan spreadsheet untuk pengujian. Pastikan tab tahunan bernama sesuai tabel di atas dan blok bulan memiliki header tanggal/aset yang diperlukan.
2. Di Apps Script, set Script Properties: `SPREADSHEET_ID`, opsional `WO_SHEET_MAP` (contoh `{"2026":"NEW 2026","2025":"2025","2024":"2024","2023":"2023","2027":"2027"}`), dan `INCIDENT_SHEET_NAME`.
3. Jangan masukkan `NEW 2027` atau `NEW` untuk tahun lebih lanjut. Pemeriksaan konfigurasi backend menolak mapping tersebut.
4. Deploy `apps-script/wo-sync.gs` sebagai pemilik dengan ACL terbatas ke domain/akun tepercaya. Jangan gunakan `Anyone`/publik karena ACL deployment menjadi kontrol akses request.
5. `SYNC_ENDPOINT` pada `assets/sync-queue.js` saat ini menunjuk deployment uji. Deploy source terbaru lalu cek rute GET, CORS, rekap, dan POST manual pada spreadsheet uji sebelum memakai endpoint produksi.

Rincian payload, konflik, dan deployment tersedia pada [`05-sync-architecture.md`](./05-sync-architecture.md).

## Known Limitations

- Workspace tidak terhubung ke Git; sejarah lengkap status file “baru/diubah” tidak dapat dibuktikan dari diff.
- Pegawai & Sertifikasi memakai data seed/in-memory; tambah/edit tidak bertahan sesudah halaman dimuat ulang dan belum tersinkron ke sumber data.
- Aset & Overhaul tersimpan di localStorage per browser; tidak berbagi state antarpengguna/perangkat.
- Work Order dapat membaca API uji untuk daftar tahun/data; upsert WO dan append gangguan belum diuji. Antrean terakhir yang diperiksa memiliki 1 item pending dan tidak dikirim.
- Antrean IBPR tersimpan lokal, tetapi endpoint Apps Script saat ini hanya memproses Work Order dan gangguan.
- Daftar awal Data Gangguan masih statis/sementara; antrean form lokal tidak menggantikan database terpusat.
- CDN Tailwind/Google Fonts memerlukan jaringan untuk mengambil aset eksternal.

## Checklist QA / Handover

- [ ] Pastikan navigasi sidebar menuju halaman yang benar pada desktop dan mobile.
- [ ] Pegawai: validasi 19 kolom, usia dari tanggal lahir, KPI/status terhadap tanggal expired, pencarian/filter, detail, copy nomor, WhatsApp, tambah/edit, dan CSV.
- [ ] Aset: cek tujuh tab, tiga kolom dinamis, KPI/filter, tambah/edit/hapus, tambah kategori di modal aset, reset, CSV, dan persistensi localStorage.
- [ ] Work Order: uji daftar tahun urut menurun; 2026 `NEW 2026`; 2025–2023 numerik; pastikan `2027` diterima dan `NEW 2027` ditolak.
- [ ] Uji scope cache/input/antrean untuk dua tab dan bulan berbeda agar data tidak tertukar; uji tab tersedia tanpa rekap bulanan.
- [ ] Dengan spreadsheet uji, cocokkan kumulatif lintas tahun secara kronologis, cek otorisasi/CORS, enqueue → pending → synced, serta retry.
- [ ] Periksa console dan panel Problems; uji offline serta kuota localStorage pada salinan data, bukan profil pengguna aktif.

## Inventaris file proyek

**Legenda status:** *Baru* = ditambahkan dalam pengerjaan fitur yang tercatat; *Diperbarui* = ada perubahan fitur yang tercatat; *Eksisting* = bagian lain proyek/rujukan yang terinventarisasi. Status integrasi dibedakan dari kebaruan file. Untuk file tanpa histori diff, klasifikasi kebaruan tidak dijadikan klaim commit.

| Path | Status file | Fungsi | Status integrasi |
|---|---|---|---|
| `docs-share/README.md` | Baru | Indeks modul, inventaris, setup, batasan, QA | Dokumen proyek |
| `DaftarPegawai.html` | Baru | Daftar pegawai dan Sertifikasi DJKA 19 kolom | UI lokal; data seed/in-memory, perlu API/persistensi |
| `aset-overhaul.html` | Baru | Aset & Overhaul, tujuh kategori, CRUD dan CSV | Selesai lokalStorage; belum ada API |
| `work-order.html` | Diperbarui | Log WO, input harian, selector tab/tahun dan rekap | Fallback CSV 2026 + lokal; API tahun belum aktif |
| `apps-script/wo-sync.gs` | Diperbarui/implementasi backend | API tab tahunan, parsing, sync WO/gangguan dan kumulatif | Kode siap konfigurasi; belum deploy/uji sheet nyata |
| `assets/sync-queue.js` | Diperbarui | Antrean pending/synced dan kirim manual | Antrean lokal; endpoint kosong |
| `dashboard.html` | Diperbarui | Ringkasan dan navigasi ke modul | Link halaman lokal; data campuran lokal/CSV |
| `data-gangguan.html` | Eksisting | Form dan daftar gangguan | Data daftar awal sementara; antrean lokal, API perlu deployment |
| `ibpr.html` | Eksisting | Temuan IBPR | Persistensi lokal; backend sync belum mendukung IBPR |
| `daftar-pekerja.html` | Eksisting | Struktur dan data pekerja | Persistensi localStorage; tanpa API pusat |
| `peta-wilayah.html` | Eksisting | Peta koridor dan status lokasi | Sumber CSV + override lokal sesuai fitur halaman |
| `index.html` | Eksisting | Halaman awal/login | Autentikasi sisi klien/demo; bukan backend autentikasi |
| `assets/js/auth.js` | Eksisting | Helper autentikasi sisi klien | Lokal/demo |
| `assets/js/data.js` | Eksisting | Seed data pekerja dan konfigurasi awal | Data statis |
| `assets/css/custom.css` | Eksisting | Gaya tambahan proyek | Lokal |
| `assets/corridor-status.js` | Eksisting | Memuat/mengolah status koridor dan override lokal | CSV publik + localStorage |
| `assets/emplasemen/peta-wilayah-nagreg.jpg` | Eksisting | Gambar pendukung peta wilayah | Aset statis lokal |
| `docs-share/01-work-order-state-edit.md` | Eksisting | Catatan state/edit Work Order | Dokumentasi |
| `docs-share/02-csv-mapping-sync.md` | Eksisting | Pemetaan CSV dan sinkronisasi | Dokumentasi |
| `docs-share/03-form-fill-reset.md` | Eksisting | Isi form/reset | Dokumentasi |
| `docs-share/04-html-modal-structure.md` | Eksisting | Struktur modal HTML | Dokumentasi |
| `docs-share/05-sync-architecture.md` | Diperbarui | Arsitektur antrean, API, konfigurasi Work Order | Dokumentasi; deployment belum dilakukan |
| `docs-share/06-peta-koridor-resor.md` | Eksisting | Catatan peta koridor resor | Dokumentasi |
| `docs-share/07-temuan-ibpr.md` | Eksisting | Catatan modul IBPR | Dokumentasi |

## Changelog

- **2026-12-28** — Membuat indeks/inventaris file, dokumentasi status modul dan QA; menetapkan aturan nama sheet Work Order (alias `NEW 2026`, tahun lain numerik, 2027+ wajib numerik), serta memperketat validasi mapping/backend dan daftar tahun frontend.
