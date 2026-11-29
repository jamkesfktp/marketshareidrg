# Memperbarui data spending

## Sumber data

- 2025 (Januari–Desember): `C:\Users\PUSBIKES-KEMKES\Downloads\TARIF\Data Spending\spending_jan_des_v11_gabungan.csv`
- Uji coba (15 Oktober 2025–15 Oktober 2026): `C:\Users\PUSBIKES-KEMKES\Downloads\TARIF\spending_okt_okt_grouper2026_kompetensi_v0_gabungan.csv`

## Rumus tarif

Pengguna dapat memilih AF TH 6% atau AF TH 10%, masing-masing memakai nilai faktor per DRG dari `data/af-factors.tsv`. Bila DRG tidak ada pada tabel AF, faktor otomatis `1,00`. Aplikasi menyediakan dua basis CW untuk masing-masing skenario NBR:

- `CW Asli × NBR × AF`
- `(CW Asli × Adj CW) × NBR × AF`
- `CW Awal × NBR × AF`

Nilai `CW Asli` dan `Adj CW` dibaca terpisah dari `data/spending-tariffs.tsv`. `CW Awal` dibaca dari kolom `Cost Weight` pada file tagging yang diberikan. Nilai AF TH 6% dan TH 10% berasal dari kolom masing-masing pada file yang sama. Nilai dasar NBR yang disediakan:

| Skenario | Rawat Inap (RI) | Rawat Jalan (RJ) |
| --- | ---: | ---: |
| NBR A | Rp8.333.041 | Rp424.629 |
| NBR B | Rp8.037.060 | Rp461.474 |
| NBR C | Rp8.375.163 | Rp427.145 |

Nilai RI dan RJ dapat diubah dari aplikasi. Perubahan tersimpan di browser tersebut dan langsung menghitung ulang kedua periode.

## Membangun data aplikasi

Jalankan dari direktori utama aplikasi:

```powershell
node build_formula_datasets.js
```

Proses membaca CSV secara bertahap, memeriksa jumlah kolom setiap baris, lalu menghasilkan `js/data.json.gz`. Aplikasi memuat dan membuka kompresi berkas ini saat halaman dibuka. Tabel CW/AF harus tersedia di `data/af-factors.tsv`; kolomnya `ptd`, `drg`, `cw_awal`, `af_th6`, dan `af_th10`. Jangan masukkan CSV sumber atau berkas data mentah tak terkompresi ke Git.

Ringkasan hasil proses dicetak di konsol, termasuk jumlah kasus yang cocok dengan tabel CW, yang tidak cocok, baris dilewati, dan baris rusak. Jika ditemukan baris dengan jumlah kolom tidak sesuai, proses berhenti tanpa menerbitkan dataset baru.
