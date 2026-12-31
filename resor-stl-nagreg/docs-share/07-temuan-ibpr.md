# Temuan IBPR

## Form dan matriks risiko

Halaman [ibpr.html](../ibpr.html) mencatat tanggal, stasiun/lokasi, aset, sumber temuan, bahaya, penilaian risiko, pengendalian, rencana tindak lanjut, waktu, progres, dan galeri foto. Pilihan sumber meliputi **Saat Perawatan**, **Temuan QC**, **Inspeksi Rutin**, **Laporan Petugas**, dan **Lainnya**. Form tersedia pada layout desktop dan mobile.

Matriks risiko yang digunakan adalah 2×3: dampak **Ringan/Berat** dan kemungkinan **Jarang/Kadang/Sering**. Keenam sel menghasilkan level R1–R6, dari **Sangat Rendah** sampai **Ekstrem**.

## Progres dan foto wajib

- **0% — OPEN:** waktu terlapor dan foto temuan awal (Before) wajib. Temuan baru dibuat di tahap ini.
- **50% — OPEN:** hanya dapat dicapai dari 0%; waktu tindak lanjut dan foto penanganan wajib.
- **100% — CLOSE:** hanya dapat dicapai dari 50%; waktu penyelesaian dan foto hasil (After) wajib.

Semua foto JPG, PNG, atau WebP dikompres menjadi JPEG dengan dimensi maksimum 1024 px dan batas 250 KB sebelum disimpan.

## Penyimpanan dan sinkronisasi

- Rekaman tersimpan pada key localStorage `resor-stl-ibpr-v1`.
- Setiap perubahan tahap masuk ke `syncQueue` melalui `ResorSyncQueue.enqueue("ibpr", payload)`.
- Antrean dibuat hanya sesudah penulisan rekaman lokal berhasil; kegagalan simpan lokal tidak menghasilkan item antrean.
- `payload.idempotency_key` memakai ID temuan, progres, dan waktu pembaruan; antrean menolak kunci yang sama agar retry tidak menggandakan event.
- Endpoint Apps Script yang sekarang belum menerima tipe `ibpr` dan tetap kosong secara default. Data IBPR tersimpan lokal dan antreannya `pending` sampai kontrak endpoint disiapkan; tombol kirim tidak mengubah perilaku ini menjadi sukses palsu.

## Navigasi

Tautan **Temuan IBPR** tersedia di sidebar desktop halaman utama. Pada mobile dashboard dan daftar pekerja, tautan tersedia dari menu **Lainnya** bersama Peta Wilayah dan Daftar Pekerja.

## Changelog

- 2026-12-23 — Menambahkan halaman IBPR responsif, matriks enam level, validasi foto wajib untuk tahapan 0/50/100, penyimpanan foto terkompresi, galeri Before/After, dan antrean bertipe `ibpr` dengan idempotency key. Playwright memverifikasi transisi 0% → 50% → 100%/CLOSE, tiga foto JPEG terkompresi, tiga item antrean dengan kunci unik, menu Lainnya, dan tampilan desktop/mobile. Tidak ada deployment endpoint.
- 2026-12-23 — Menambahkan pilihan sumber **Inspeksi Rutin**, **Laporan Petugas**, dan **Lainnya**. Pemeriksaan browser memastikan opsi tampil; urutan persist lokal sebelum enqueue tetap dipertahankan.
