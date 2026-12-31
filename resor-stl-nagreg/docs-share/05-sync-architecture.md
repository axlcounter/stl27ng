# Fase 3: Arsitektur Sync Multi-User

Status: `SYNC_ENDPOINT` di `assets/sync-queue.js` menunjuk URL deployment uji. Akses publik tanpa otorisasi belum terverifikasi: pemeriksaan browser terbaru menampilkan halaman Google “Authorization needed”, bukan JSON API. Status HTTP, isi `wo-years`/`wo-data`, dan akses dengan ACL/akun yang berwenang belum dikonfirmasi ulang. POST/upsert/append tidak dijalankan; tidak ada penulisan ke spreadsheet.

Untuk ringkasan seluruh halaman, inventaris file, batasan, dan checklist QA, lihat [`README.md`](./README.md).

## Prinsip dan batas

- Input WO lokal disimpan per tab dan bulan pada key `resor-stl-wo-local-v2:<URL-encoded sheetTab>:<YYYY-MM>`. Data lama pada `resor-stl-wo-harian-2026-v1` dimigrasikan per bulan saat tab `NEW 2026` dimuat.
- Cache sumber Work Order dipisah dengan key `resor-stl-wo-cache-v1:<URL-encoded sheetTab>:<YYYY-MM>` agar perubahan tahun/tab tidak menimpa cache bulan lain.
- Antrean memakai key localStorage terpisah bernama `syncQueue`. Item baru dibuat hanya setelah Simpan WO berhasil ditulis ke key utama atau setelah formulir gangguan tervalidasi dan diterima.
- Preferensi **Kirim otomatis saat simpan** memakai key `resor-stl-sync-auto-send`, bernilai `true` atau `false`; default `false`.
- Memuat CSV/halaman, mengganti tanggal, Edit, Reset, Batal, dan membuka ulang modal tidak mengirim data.
- Secara default, pengiriman hanya dipicu tombol **Kirim antrean** di halaman Work Order atau Data Gangguan. Jika preferensi otomatis diaktifkan, item baru/update pending yang didukung dikirim setelah debounce 1,5 detik; kegagalan tetap pending dan dilaporkan di popup. `SYNC_ENDPOINT` saat ini mengarah ke deployment uji; tidak ada POST otomatis saat load, ganti tahun/bulan, Edit, Reset, atau Batal. GET read-only dapat dipakai untuk memuat daftar/data.
- Kegagalan enqueue tidak membatalkan penyimpanan WO utama atau entri gangguan yang sedang tampil; UI melaporkan bahwa item tidak masuk antrean.
- Daftar awal Data Gangguan tetap statis/sementara sesuai perilaku saat ini. Formulir gangguan baru membuat salinan antrean lokal yang tahan reload.

## Bentuk antrean lokal

`syncQueue` menyimpan array item:

```json
{
  "id": "ID-unik-per-operasi",
  "type": "wo",
  "scope_key": "NEW%2026|2026-12",
  "status": "pending",
  "updated_at": "2026-12-23T00:00:00.000Z",
  "payload": {
    "sheetTab": "NEW 2026",
    "yearMonth": "2026-12",
    "date": "2026-12-22"
  }
}
```

`type` bernilai `wo`, `incident`, atau `ibpr`. Item `ibpr` wajib membawa `payload.idempotency_key`; kunci yang sama tidak akan ditambahkan dua kali ke antrean. Endpoint `wo-sync.gs` hanya mendukung `wo` dan `incident`: tombol kirim melewati item `ibpr` (tetap `pending`) agar item itu tidak menghalangi pengiriman tipe yang didukung. Error pengiriman diisolasi per item; item gagal tetap `pending`, sementara item selanjutnya tetap dicoba. Setelah endpoint mengembalikan `{ "ok": true }`, status item menjadi `synced` dan ditambah `synced_at`. Tidak ada fallback `no-cors` yang dapat menandai data terkirim tanpa pengakuan server.

### Payload Work Order

Snapshot disimpan sesudah operasi utama berhasil ditulis ke localStorage:

```json
{
  "sheetTab": "NEW 2026",
  "yearMonth": "2026-12",
  "date": "2026-12-22",
  "assets": {
    "wesel": 0,
    "neg_cek": 0,
    "p_dalam": 0,
    "cd": 0,
    "sinyal": 6,
    "deteksi_ka": 0,
    "sal_kawat": 8,
    "coo_1m": 0,
    "coo_6m": 0,
    "pintu": 0,
    "t_jpl": 0,
    "ptds": 0,
    "ptls": 0,
    "optik": 0,
    "ws_3m": 0,
    "base_6m": 0,
    "ws_1y": 0
  },
  "a94": 0,
  "a95": 14,
  "note": "NG, Sinyal kawat"
}
```

A94/A95 tidak dimasukkan ke 17 kelompok master aset, tetapi ikut jumlah WO harian. Server mencari header tiap blok bulan, termasuk fallback KET pada kolom kosong sebelum `NO`; tidak menggunakan indeks kolom tetap. Provision tab tahun mempertahankan formula dan marker kumulatif, membersihkan input harian serta angka nol literal di baris tanggal kosong pada seluruh blok bulan. Kolom `No.` dan rekap kanan tidak dibersihkan. Untuk membersihkan tab `2027` yang sudah ada, jalankan `clearWorkOrder2027StaleZerosOnce()` satu kali dari editor Apps Script; fungsi hanya membersihkan sel nol nonformula di baris tanggal kosong, tidak menghapus atau menyisipkan baris.

### Payload Data Gangguan

Submit formulir gangguan membuat item `incident` dengan `date`, `location`, `asset`, `description`, `status`, `reporter`, `category`, `durationMinutes`, `classification`, dan `reported`. `reporter` kosong karena formulir sekarang tidak meminta nama pelapor; status awal bernilai `Baru`. Data lama tidak dimigrasikan atau dikirim.

Sheet Data Gangguan memakai kolom standar `ID`, `created_at`, `tanggal`, `lokasi`, `aset`, `uraian`, `status`, `pelapor`, serta kolom tambahan agar data formulir tidak hilang: `kategori`, `durasi_menit`, `klasifikasi`, `terlapor_op_pusat`, dan `updated_at`. ID antrean mencegah append ganda saat item dicoba ulang.

## Kebijakan sinkronisasi dan konflik

- Antrean diproses satu per satu. Pengiriman manual adalah default; opsi otomatis bersifat opt-in dan mencegah pengiriman paralel.
- Work Order di-upsert menurut tab dan tanggal; `sheetTab` harus cocok dengan mapping tahun. Timestamp `updated_at` dibandingkan dengan timestamp terakhir per tab/tanggal yang disimpan di Script Properties. Update yang lebih lama ditolak agar tidak menimpa update baru.
- Urutan `updated_at` bergantung pada jam perangkat pengguna. Jika jam pengguna berbeda jauh, item dapat ditolak sebagai stale; item tetap pending dan perlu disimpan ulang atau diselesaikan manual.
- Data Gangguan bersifat append-only dan memakai ID antrean untuk idempotensi.
- Respons server wajib JSON dengan `ok: true` sebelum status lokal berubah ke `synced`. Item yang sudah diterima server tetapi responsnya tidak dapat dibaca tetap pending; retry aman untuk upsert WO dan append Gangguan.

## Konfigurasi Apps Script

Skrip siap disalin dari [`../apps-script/wo-sync.gs`](../apps-script/wo-sync.gs). Sebelum deploy:

1. Buat salinan spreadsheet untuk pengujian; jangan arahkan uji awal ke spreadsheet produksi.
2. Pastikan tab WO memakai blok bulan dengan header `TANGGAL`, header aset master, `A94`, `A95`, dan KET (atau kolom kosong sebelum `NO`).
3. Buat project Apps Script yang terikat pada spreadsheet uji atau salin file `.gs` ke project tersebut.
4. Isi **Project Settings → Script Properties**:
   - `SPREADSHEET_ID`: ID spreadsheet uji.
   - `WO_SHEET_MAP`: JSON mapping opsional, misalnya `{"2026":"NEW 2026","2025":"2025","2024":"2024","2023":"2023","2027":"2027"}`. Nama sheet untuk 2027 dan seterusnya harus sama persis dengan angka tahunnya.
   - `WO_SHEET_NAME`: fallback legacy terbatas ke tab `NEW 2026` atau `2026`; default skrip `NEW 2026`.
   - `INCIDENT_SHEET_NAME`: nama tab log gangguan; default skrip `Data Gangguan`.
5. Skrip mendeteksi tab `NEW 2026` sebagai alias khusus 2026 dan tab bernama `YYYY` untuk tahun lainnya jika tahun tidak ada di mapping. `NEW 2027`, `NEW 2028`, dan awalan `NEW` untuk tahun selanjutnya tidak diterima; buat tab `2027`, `2028`, dst. Nama tab dipilih berdasarkan tahun, bukan urutan tab spreadsheet.
6. Deploy sebagai Web App yang berjalan sebagai pemilik spreadsheet, tetapi **batasi siapa yang dapat mengakses ke domain/akun tepercaya** melalui pengaturan deployment. Jangan gunakan `Anyone`/akses publik: deployment ACL adalah satu-satunya kontrol akses request setelah pemeriksaan email di kode dihapus.
7. `SYNC_ENDPOINT` saat ini berisi URL deployment uji `/exec`. GET `?action=wo-years` dan `?action=wo-data&year=2026` belum terverifikasi dapat diakses publik tanpa otorisasi; browser terbaru menampilkan halaman Google “Authorization needed”. GET dengan akun/ACL yang berwenang juga belum diuji ulang. POST/upsert/append belum diuji; sebelum mencoba, periksa antrean dan gunakan hanya data uji. Jangan ganti ke deployment produksi sebelum QA selesai.
8. Uji dari browser memakai data uji, pastikan response JSON dapat dibaca oleh origin halaman, lalu cek tab/tahun yang dipilih, kumulatif lintas tahun, baris hasil, dan retry ID yang sama. Bila CORS/otorisasi menolak response, antrean harus tetap pending; jangan mengubah pengiriman menjadi `no-cors`.

Kontrak GET publik belum terverifikasi pada deployment uji. Upsert/append POST, CORS pada response POST, dan perubahan sheet belum diuji; tidak ada penulisan ke Google Sheets.

## Titik integrasi dan hasil validasi lokal

- [`work-order.html`](../work-order.html): data lokal, cache, pilihan bulan, dan payload antrean dipisahkan menggunakan nama tab dan `YYYY-MM`; data legacy 2026 dimigrasikan saat dibaca.
- [`dashboard.html`](../dashboard.html) membaca entri lokal scoped untuk tahun CSV 2026; [`assets/corridor-status.js`](../assets/corridor-status.js) membaca scope sesuai tahun tanggal koridor. Keduanya memilih tab dari cache daftar tahun, memakai key legacy 2026 hanya bila key scoped bulan itu belum ada, dan memakai entri terakhir sebagai satu-satunya nilai efektif per tanggal.
- [`apps-script/wo-sync.gs`](../apps-script/wo-sync.gs): `WO_SHEET_MAP` dan deteksi nama tab tahunan menghindari asumsi urutan tab. GET menyajikan daftar tahun/tab, data tahunan, rekap bulanan, serta cumulative/KUM/ASET kronologis lintas tahun.
- Pemetaan yang disarankan: `2026 -> NEW 2026` (alias legacy 2026), `2025 -> 2025`, `2024 -> 2024`, `2023 -> 2023`; tahun 2027 dan seterusnya wajib menggunakan nama tab numerik persis (`2027`, `2028`, dst.).
- Catatan historis: Apps Script dapat mengarahkan respons ke `script.googleusercontent.com`. Browser terbaru justru menampilkan halaman otorisasi; status HTTP dan JSON publik saat ini belum diketahui.
- Hasil GET sukses dan jumlah 469 baris yang tercatat pada 2026-12-29 adalah hasil pemeriksaan historis, bukan konfirmasi bahwa deployment sekarang dapat diakses publik tanpa otorisasi.
- 2026-12-28: Pemeriksaan awal URL uji menghasilkan array mentah 469 × 30; uji berikutnya menerima `ok:false` karena otorisasi. Pemeriksaan historis sesudah deployment diperbarui sempat mencatat GET berhasil; ini bukan verifikasi akses publik saat ini.
- GET memakai metode sederhana tanpa header khusus, sehingga tidak memerlukan preflight. POST pada `sync-queue.js` memakai `Content-Type: text/plain;charset=UTF-8` tanpa header khusus; ini termasuk CORS-safelisted dan tidak diharapkan memicu preflight. Browser otomatis mengikuti redirect; perilaku final POST belum diuji karena POST dapat mengubah spreadsheet.
- [`data-gangguan.html`](../data-gangguan.html), baris 785–815: submit tervalidasi menambahkan item `incident` ke antrean lokal; daftar tampilan yang ada tidak dipersistenkan sebagai pengganti database.
- [`assets/sync-queue.js`](../assets/sync-queue.js): tombol menjadi satu-satunya pemicu kirim. Respons gagal/tidak tersedia mempertahankan status pending; `no-cors` tidak digunakan.
- Playwright pada 2026-12-28: halaman fallback `NEW 2026` dimuat, selector bulan memakai scope encoded tab + `YYYY-MM`, dan mengganti bulan lalu mengembalikannya tidak mengubah daftar key localStorage.
- Playwright pada 2026-12-22: Simpan WO menghasilkan item `wo` pending; submit formulir gangguan menghasilkan item `incident` pending; klik Kirim tanpa endpoint tetap pending. Key localStorage utama tidak berubah pada tes gangguan dan dipulihkan setelah tes WO.
- Parser Apps Script berhasil dikompilasi untuk pemeriksaan sintaks di browser. Pemetaan header terhadap CSV aktual berhasil (indeks CSV mulai dari 0): `TANGGAL`=0, 17 kelompok master aset berada pada indeks 1–15 dan 18–19, `A94`=16, `A95`=17, `JUMLAH WO/HARI`=20, KET fallback kolom kosong=22, `No.`=23. Uji pemetaan tidak menulis ke spreadsheet.
- Belum diuji: respons CORS/redirect POST, penyisipan/upsert pada spreadsheet uji, dan append idempoten pada tab Data Gangguan. GET saja tidak membuktikan alur tulis.

## Changelog

- 2026-12-30 — Menambahkan opsi kirim otomatis saat simpan (default mati), preferensi localStorage, debounce 1,5 detik, dan pelaporan kegagalan tanpa mengubah status pending.
- 2026-12-29 — Pembaruan audit terbaru: browser menampilkan “Authorization needed” untuk endpoint uji, sehingga akses GET publik dan kontrak JSON belum terverifikasi. Tidak ada POST yang dikirim.
- 2026-12-29 — Pemeriksaan historis sebelumnya mencatat dua GET baca-saja berhasil setelah redirect Apps Script; hasil itu tidak membuktikan akses publik saat ini. POST tidak diuji.
- 2026-12-29 — Pengiriman antrean melewati item IBPR yang belum didukung backend dan mengisolasi error per item; item IBPR tetap pending, item WO/gangguan selanjutnya tidak diblokir.
- 2026-12-29 — Menghapus pemeriksaan `ALLOWED_EMAILS`/`Session.getActiveUser().getEmail()` dari source untuk menghindari scope email. Akses kini bergantung pada ACL deployment domain/akun tepercaya; jangan deploy secara publik. GET pada deployment saat itu masih ditolak; hasil verifikasi sesudah deployment diperbarui dicatat di atas.
- 2026-12-28 — Mengonfigurasi URL Web App uji. GET mencapai kontrak `wo-sync.gs` namun ditolak allowlist; POST/upsert/append belum dijalankan agar tidak menulis sebelum autentikasi berhasil.
- 2026-12-28 — Menambahkan pemilih tab tahunan, pemisahan cache/input/antrean tab-bulan, API rekap kronologis, dan aturan nama tab: alias `NEW 2026` hanya untuk 2026; 2027+ wajib memakai nama tahun numerik. Endpoint belum diisi atau dideploy.
- 2026-12-23 — Menambahkan rancangan fase sync: antrean localStorage terpisah, trigger manual, format payload, kebijakan upsert/append, konflik, dan checklist deployment aman. Tidak menyentuh parser CSV atau alur Edit/Reset/Batal; endpoint dibiarkan kosong dan tidak ada deploy.
- 2026-12-23 — Memperluas validasi antrean lokal untuk item `ibpr` dengan `payload.idempotency_key` wajib dan deduplikasi kunci yang sama. Endpoint Apps Script belum diperluas untuk IBPR.
- 2026-12-22 — Memvalidasi sintaks endpoint dan pemetaan header CSV aktual di browser; menguji enqueue WO/gangguan dan kegagalan kirim tanpa endpoint. Data localStorage utama dipulihkan; tidak ada deployment atau penulisan Google Sheets.
