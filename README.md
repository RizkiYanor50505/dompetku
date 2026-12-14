# DompetKu — Catatan Uang Masuk & Keluar Harian

Aplikasi web ringan untuk mencatat pemasukan, pengeluaran, saldo per dompet, budget bulanan, target tabungan, dan catatan hutang/piutang sehari-hari. Tanpa backend wajib—berjalan langsung di browser menggunakan `localStorage` dan mendukung PWA (*Add to Home Screen* & offline).

## Fitur Utama
- **Ringkasan Keuangan**: Saldo bersih, total uang masuk, total uang keluar (dengan perbandingan bulan lalu), serta filter per bulan.
- **Budget Bulanan & Jatah Aman Harian**: Menghitung otomatis batas aman pengeluaran per hari sampai akhir bulan.
- **Saldo per Dompet & Pindah Saldo**: Pantau saldo **Tunai**, **QRIS / E-Wallet**, dan **Transfer Bank**, plus fitur pindah saldo antar dompet.
- **Grafik Visual (SVG)**: Grafik arus kas 7 hari terakhir dan diagram donat pengeluaran per kategori.
- **Target Tabungan & Hutang/Piutang**: Lacak progres tabungan dan catat talangan/pinjaman dengan status lunas.
- **Export & Backup**: Export ke **CSV** (siap buka di Excel) serta **Backup / Restore JSON**.
- **Tema Terang & Gelap** (*Light / Dark Mode*) serta **PWA** (`manifest.json` + `sw.js`).

## Cara Menjalankan Secara Lokal
Buka langsung `index.html` di browser, atau jalankan server statis dari folder project:

```bash
npx serve -l 3000
```

Lalu buka `http://localhost:3000` di browser (atau akses lewat IP Wi-Fi laptop untuk membuka dari HP di jaringan yang sama).

## Deploy Gratis ke GitHub Pages
1. Push repository ini ke GitHub.
2. Buka **Settings → Pages** di repository GitHub.
3. Pada **Source**, pilih branch `main` dan folder `/ (root)`, lalu klik **Save**.
4. Dalam 1–2 menit aplikasi akan aktif online dan bisa langsung di-install sebagai PWA di HP!

## Sinkronisasi Cloud Database (Supabase)
Secara default, DompetKu menyimpan data di `localStorage` browser. Agar data sinkron otomatis antara HP dan laptop:

1. Buat project gratis di [Supabase](https://supabase.com/).
2. Buka **SQL Editor → New query**, salin isi file `supabase-schema.sql`, lalu klik **Run**.
3. Ambil **Project URL** dan **Anon Key** di **Project Settings → API**:
   - Bisa langsung dimasukkan lewat tombol **⚙ Config Supabase** di web, **atau**
   - Diisi sekali ke file `supabase-config.js` lalu push ke GitHub (aman karena sudah dilindungi *Row Level Security* per akun).
4. Klik **Masuk Cloud → Daftar Baru** untuk membuat akun, lalu catatan kamu otomatis tersimpan di cloud. Jika sebelumnya sudah ada data lokal, klik tombol **↑ Upload Data Lokal**.
