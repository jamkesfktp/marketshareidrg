# Memperbarui data spending

## Sumber data aktif

- 2025 (Januari-Desember): `C:\Users\PUSBIKES-KEMKES\Downloads\data_2025_spending_tarif_s1_v2_20261218.txt.zip` (dipertahankan).
- Uji coba (15 Oktober 2025-14 Oktober 2026): `C:\Users\PUSBIKES-KEMKES\Downloads\Bahan Spending Okt-Okt_V4_20261229.zip`.
- Master kompetensi RS: `data/competencies-2026-12-01.json` (dipertahankan).

## Kolom spending

- INA-CBG dibaca langsung dari `total_tarif`.
- iDRG dibaca langsung dari `idrg_total_tarif_af_kris`.
- Nilai iDRG tidak dihitung ulang dengan rumus CW, NBR, atau AF.

## Membangun ulang data Okt-Okt V4

Ekstrak CSV dari ZIP ke `scratch/marketshare-okt-okt-v4-20261229/` (folder ini diabaikan Git). Jalankan dari direktori utama aplikasi:

```powershell
$env:ONLY_PERIOD = 'okt_oct'
node --max-old-space-size=8192 build_formula_datasets.js
Remove-Item Env:ONLY_PERIOD
python build_piloting_dataset_latest.py
```

Dataset utama hasil build disimpan di `js/data.json.gz`, sedangkan dataset empat lokus Okt-Okt di `js/piloting-data.js`. Dataset periode Januari-Desember 2025 tidak berubah. Untuk menggunakan lokasi CSV berbeda, atur variabel `OKT_OKT_CSV` dan `PILOTING_CSV`.

Pembacaan CSV dilakukan bertahap. Proses utama memeriksa jumlah kolom dan berhenti jika ada baris yang rusak. Rekonsiliasi jumlah baris, rumah sakit, kasus, dan spending dari CSV sebelum menerbitkan hasil. Jangan masukkan CSV sumber atau berkas mentah ke Git.

## Rincian spending nasional aktual

Jalankan `python build_national_spending.py` untuk menghasilkan `js/national-spending.json.gz` langsung dari kedua ZIP sumber. Data ini digunakan untuk RI/RJ per RS, kelas RS, kompetensi klaim, Top 10 CMG/MDC, severity/complexity, dan mapping Q-5-44-0. Tidak menggunakan pembagian proporsi tetap. Data periode 2025 berasal dari ZIP 18 Desember 2026; periode Okt-Okt berasal dari V4 29 Desember 2026. Untuk path ZIP berbeda, atur `OKT_OKT_SOURCE` dan `JAN_DES_SOURCE`.

Ekspor rincian DRG-per-RS dari sumber yang sama menggunakan `python tarik_drg_rs.py`.
