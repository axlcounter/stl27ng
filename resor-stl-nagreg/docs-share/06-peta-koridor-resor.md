# Peta Koridor Resor

## Posisi dan aset

Blok **Peta Koridor Resor** berada sebagai elemen pertama di dalam `<main>`, tepat setelah header halaman dan sebelum status penyimpanan, selector stasiun, serta kartu emplasemen. Sumber bawaan:

`assets/emplasemen/peta-wilayah-nagreg.jpg`

Pratinjau memakai `loading="lazy"`. Klik gambar membuka lightbox dengan kontrol zoom masuk, zoom keluar, reset 100%, dan tombol tutup. Path map tidak ditambahkan ke galeri gambar emplasemen.

## Edit Peta

Tombol **Edit Peta** membuka editor sesi untuk:

- mengganti path sumber aset;
- memilih file gambar sebagai pratinjau sementara;
- menerapkan kembali path aset yang sedang diisi setelah memilih file (tombol **Gunakan path aset** membatalkan pilihan file sementara);
- mengubah judul dan catatan/KM, misalnya `JPL 213 • KM 202+645`;
- menampilkan atau menyembunyikan peta;
- mengembalikan path, judul, catatan, visibilitas, dan gambar ke bawaan.

Perubahan editor hanya berlaku selama halaman terbuka. Tidak ada pengaturan atau byte gambar yang ditulis ke `localStorage`; key `stl27_emplasemen_v2` tetap khusus untuk gambar emplasemen per lokasi. Unggahan file lokal hanya dibaca sebagai data URL di memori halaman. Muat ulang mengembalikan aset bawaan.
Pesan informasi penyimpanan tidak ditampilkan saat awal halaman dibuka; elemen status yang sama tetap tersedia untuk menampilkan hasil tindakan atau error.

## Status koridor dinamis

Dashboard dan Peta Wilayah memakai `assets/corridor-status.js` untuk menghitung status per tanggal aktif. Tanggal pilihan dibagikan melalui key preferensi terpisah `resor-stl-corridor-active-date-v1`; key penyimpanan WO `resor-stl-wo-harian-2026-v1`, antrean `syncQueue`, dan key gambar `stl27_emplasemen_v2` tidak diubah oleh helper.

- Prioritas status: **Perbaikan** untuk A94/A95 bernilai aktif atau tiket yang sedang ditangani; **Pemeliharaan** untuk WO master/non-Nihil; selainnya **Normal**.
- Entri lokal pada tanggal yang sama menggantikan sumber CSV untuk perhitungan status tanggal itu, termasuk KET dan lokasi yang belum terbit.
- Data CSV dibaca menggunakan header, dengan dukungan bentuk wide dan long; lokasi dipetakan dari KET/lokasi.
- Tiket gangguan yang belum selesai ditampilkan sebagai hitungan terpisah. Status, klasifikasi, durasi, dan flag laporan pada halaman Data Gangguan tidak dimodifikasi.
- Halaman Peta Wilayah tidak menyediakan tautan paksa ke Temuan IBPR.

## Titik kode

- [peta-wilayah.html](../peta-wilayah.html), baris 182–228: blok map, input edit termasuk tombol **Gunakan path aset**, placeholder tersembunyi, dan pratinjau lazy-loaded.
- [peta-wilayah.html](../peta-wilayah.html), baris 230: elemen status penyimpanan dipertahankan tetapi tersembunyi saat awal.
- [peta-wilayah.html](../peta-wilayah.html), baris 368–384: dialog lightbox dan kontrol zoom.
- [peta-wilayah.html](../peta-wilayah.html), baris 627–753: render, validasi path/file, update sesi, zoom, dan reset.
- [peta-wilayah.html](../peta-wilayah.html), baris 1006–1104: listener editor, tombol path, visibilitas, load/error gambar, zoom dialog, dan inisialisasi status koridor.
- [peta-wilayah.html](../peta-wilayah.html), baris 232–246: tanggal aktif dan ringkasan status di atas selector stasiun.
- [peta-wilayah.html](../peta-wilayah.html), baris 514–545: selector stasiun dirender dengan atribut status dinamis.
- [assets/corridor-status.js](../assets/corridor-status.js): parser CSV, penggabungan WO lokal/CSV, agregasi tiket belum selesai, dan renderer status.
- [dashboard.html](../dashboard.html), baris 263–317 dan 497–507: kontrol tanggal, badge desktop/mobile, dan indikator tiket.
- [dashboard.html](../dashboard.html), baris 659–660 dan 1035–1144: pemuatan helper, pemetaan CSV, WO lokal, dan render.

## Changelog

- 2026-12-23 — Memindahkan blok map ke posisi pertama dalam konten utama dan menambahkan editor sesi untuk path/file, judul, catatan/KM, visibilitas, serta reset bawaan. Lightbox memiliki kontrol zoom. Playwright memverifikasi pemuatan aset bawaan 1365×768, edit `JPL 213 • KM 202+645`, toggle sembunyi/tampil, unggahan pratinjau sementara, zoom 125%, dan reset. Pengujian lanjutan memverifikasi tombol **Gunakan path aset** menghapus pilihan file sementara dan kembali ke path terisi (gambar uji 3×3 berhasil dimuat); path tidak valid menampilkan pesan error dan menonaktifkan tombol perbesar, lalu reset memuat kembali aset bawaan. Key `stl27_emplasemen_v2` tidak berubah. Tidak ada perubahan pada `work-order.html`.
- 2026-12-23 — Menghapus pesan informasi penyimpanan yang tampil otomatis saat halaman dibuka. Elemen `#storage-note` tetap di tempatnya dan tetap dipakai untuk status tindakan/error; struktur halaman lain tidak berubah.
- 2026-12-23 — Mengintegrasikan status koridor per tanggal aktif pada dashboard dan Peta Wilayah, termasuk WO lokal, A94/A95, Nihil, dan indikator tiket belum selesai; menghapus tautan IBPR dari sidebar peta. Playwright memverifikasi CSV live tanpa error, tanggal aktif lintas halaman, prioritas Perbaikan/Pemeliharaan/Normal, tiket OPEN/CLOSE, dan data CSV wide/long dengan KET quoted multiline. Key WO utama, `syncQueue`, dan key gambar tetap sama setelah pengujian.
