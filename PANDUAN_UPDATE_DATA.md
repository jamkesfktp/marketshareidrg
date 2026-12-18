# Memperbarui data spending

## Sumber data aktif

- 2025 (Januari–Desember): `C:\Users\PUSBIKES-KEMKES\Downloads\data_2025_spending_tarif_s1_v2_20261218.txt.zip`
- Uji coba (15 Oktober 2025–14 Oktober 2026): `C:\Users\PUSBIKES-KEMKES\Downloads\data_2025_2026_spending_tarif_s1_v2_okt_okt_20261218.txt.zip`
- Master kompetensi RS yang dipakai aplikasi: `data/competencies-2026-12-01.json`

## Kolom spending

- INA-CBG dibaca langsung dari `total_tarif`.
- iDRG dibaca langsung dari `idrg_total_tarif_af_kris`.
- Nilai iDRG tidak dihitung ulang dengan rumus CW, NBR, atau AF.

## Membangun data aplikasi

Jalankan dari direktori utama aplikasi:

```powershell
node build_formula_datasets.js
```

Untuk mengganti satu periode saja, tentukan `ONLY_PERIOD` (`jan_des` atau `okt_oct`). Contoh:

```powershell
$env:ONLY_PERIOD = 'jan_des'
node build_formula_datasets.js
Remove-Item Env:ONLY_PERIOD
```

Dataset hasil disimpan di `js/data.json.gz`. Pembacaan CSV dilakukan bertahap; file `.csv.gz` juga didukung. Proses memeriksa jumlah kolom dan berhenti jika menemukan baris yang rusak. Ringkasan jumlah baris, rumah sakit, layanan, dan kasus dicetak ke konsol.

Jangan masukkan CSV sumber atau berkas data mentah ke Git.
