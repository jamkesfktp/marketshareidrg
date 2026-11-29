"""Bangun dataset Analisis Market Share Lokus Piloting iDRG.

Sumber: seluruh CSV di folder ./okt2026 (agregat klaim Okt 2025 - Okt 2026, grouper 2025 1363 DRG).
Keluaran: js/piloting-data.js (window.pilotingData)

Jalankan:  python build_piloting_dataset.py
Hanya memakai pustaka standar Python.
"""
import csv, glob, json, os, sys, datetime
from collections import defaultdict

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, "okt2026", "NEW")
OUT = os.path.join(ROOT, "js", "piloting-data.js")

LEVEL = {"Dasar": 1, "Madya": 2, "Utama": 3, "Paripurna": 4}
FASKES = {"Tidak Kompeten": 0, "Dasar": 1, "Madya": 2, "Utama": 3, "Paripurna": 4}

KELOMPOK_IDRG_TO_ICD = {
    "jiwa": "Jiwa",
    "rehabilitasi": "Rehabilitasi Medis",
    "mata": "Mata",
    "ibu dan ginekologi": "Ibu dan Ginekologi",
    "neonatus": "Neonatus",
    "musculoskeletal dan jaringan lunak": "Muskuloskeletal dan Jaringan Lunak",
    "uro nefro": "Uronefro/Ginjal",
    "jantung dan pembuluh darah": "Jantung & Pembuluh darah",
    "tht": "THT",
    "pencernaan dan hepatobilier": "Pencernaan dan Hepatobiliar",
    "infeksi dan parasit": "Infeksi dan Parasit",
    "paru dan pernafasan": "Paru & Pernapasan",
    "saraf/ neuroscience": "Syaraf - Neuroscience",
    "endokrin, nutrisi dan metabolik": "Endokrin, Nutrisi dan Metabolik",
    "gigi dan mulut": "Gigi dan Mulut",
    "neoplasma": "Neoplasma",
    "kulit & penyakit kelamin": "Kulit dan Kelamin",
    "hematologi": "Hematologi",
    "rekonstruksi dan estetika": "Rekonstruksi dan Estetika",
    "trauma": "Trauma dan Multiple Trauma",
    "luka bakar": "Luka Bakar/Burn",
    "alergi imunologi dan rheumatologi": "Alergi Imunologi dan Rheumatologi",
    "keracunan": "Keracunan",
}

LOCI = {
    "KOTA BANDUNG": {"id": "bandung", "label": "Kota Bandung", "province": "JAWA BARAT", "svgGroup": "Jawa-Barat", "lat": -6.9175, "lng": 107.6191},
    "KOTA MAKASSAR": {"id": "makassar", "label": "Kota Makassar", "province": "SULAWESI SELATAN", "svgGroup": "Sulawesi-Selatan", "lat": -5.1477, "lng": 119.4327},
    "MUARA ENIM": {"id": "muaraenim", "label": "Kab. Muara Enim", "province": "SUMATERA SELATAN", "svgGroup": "Sumatera-Selatan", "lat": -3.6517, "lng": 103.7708},
    "TULUNGAGUNG": {"id": "tulungagung", "label": "Kab. Tulungagung", "province": "JAWA TIMUR", "svgGroup": "Jawa-Timur", "lat": -8.0667, "lng": 111.9000},
}


def num(v):
    try:
        return float(v) if v not in ("", None) else 0.0
    except ValueError:
        return 0.0


def main():
    files = sorted(glob.glob(os.path.join(SRC, "*.csv")))
    if not files:
        sys.exit("Tidak ada CSV di folder okt2026")

    hospitals = {}                     # kode -> meta
    cells = defaultdict(lambda: [0, 0.0, 0.0, 0.0])   # (kode, service, level, ptd) -> [kasus, ina, idrg, tarifRS]
    faskes = {}                        # (kode, service) -> level 0..4
    unmapped = defaultdict(lambda: [0, 0.0, 0.0])      # (kode) -> kasus tanpa mapping layanan/kompetensi
    drg = defaultdict(lambda: [0, 0.0, 0.0])           # (locus, service, level, code) -> ...
    drg_desc = {}
    months = defaultdict(lambda: [0, 0.0, 0.0])        # (locus, bulan) -> ...
    services = set()
    rows = 0
    faskes_blank = 0
    defaulted_dasar = defaultdict(int)

    for f in files:
        with open(f, newline="", encoding="utf-8-sig") as fh:
            for r in csv.DictReader(fh):
                rows += 1
                kab = r["kabupaten_rs"].strip().upper()
                if kab not in LOCI:
                    continue
                locus = LOCI[kab]["id"]
                kode = r["kode_rs"].strip()
                if kode not in hospitals:
                    hospitals[kode] = {
                        "code": kode, "name": r["nama_rs"].strip(), "locus": locus,
                        "jenis": r["jenis_rs"].strip(), "owner": r["kepemilikan_rs"].strip(),
                        "cls": r["kelas_rs"].strip().upper(), "regional": r["regional_2023"].strip(),
                        "vertikal": r["rs_vertikal"].strip(), "blu": r["blu_non_blu"].strip(),
                    }
                n = int(num(r["jml_kasus"]))
                ina = num(r["total_tarif_inacbg"])
                idrg = num(r["idrg_total_tarif_1363_dengan_af"])
                trs = num(r["total_tarifrs"])
                ptd = "RI" if r["ptd"].strip() == "1" else "RJ"
                svc = r["kelompok_icd"].strip()
                if not svc:
                    svc = KELOMPOK_IDRG_TO_ICD.get(r["kelompok_idrg"].strip().lower(), "")
                if not svc:
                    ina_code = r["inacbg"].strip().upper()
                    if ina_code.startswith("K"):
                        svc = "Pencernaan dan Hepatobiliar"
                    elif ina_code.startswith("A"):
                        svc = "Infeksi dan Parasit"
                    else:
                        svc = "Infeksi dan Parasit"
                lvl = LEVEL.get((r.get("klaim_kompetensi_adj") or r.get("klaim_kompetensi") or "").strip())
                if lvl is None:
                    lvl = 1
                    defaulted_dasar[locus] += n
                mk = (locus, r["bulan_data_uji_coba"].strip())
                months[mk][0] += n; months[mk][1] += ina; months[mk][2] += idrg
                services.add(svc)
                fk_raw = r["faskes_kompetensi"].strip()
                if not fk_raw:
                    faskes_blank += n
                fk = FASKES.get(fk_raw, 0)
                faskes[(kode, svc)] = max(faskes.get((kode, svc), 0), fk)
                c = cells[(kode, svc, lvl, ptd)]
                c[0] += n; c[1] += ina; c[2] += idrg; c[3] += trs
                code = r["idrg_code_1363"].strip()
                d = drg[(locus, svc, lvl, code)]
                d[0] += n; d[1] += ina; d[2] += idrg
                drg_desc[code] = r["desc_idrg_1363"].strip()

    svc_list = sorted(services)
    svc_idx = {s: i for i, s in enumerate(svc_list)}

    # ringkas per RS: rows [svcIdx, level, ptd(0=RJ,1=RI), kasus, ina, idrg, tarifRS]
    for h in hospitals.values():
        h["rows"] = []
        h["comp"] = [None] * len(svc_list)  # None = tidak ada klaim pada layanan tsb
        h["unmapped"] = [0, 0, 0]
    for (kode, svc, lvl, ptd), v in cells.items():
        hospitals[kode]["rows"].append([svc_idx[svc], lvl, 1 if ptd == "RI" else 0, v[0], round(v[1]), round(v[2]), round(v[3])])
    for (kode, svc), lv in faskes.items():
        hospitals[kode]["comp"][svc_idx[svc]] = lv
    for (kode, ptd), v in unmapped.items():
        u = hospitals[kode]["unmapped"]
        u[0] += v[0]; u[1] += round(v[1]); u[2] += round(v[2])

    # DRG detail disimpan per lokus: [svcIdx, level, drgCode, kasus, ina, idrg]
    drg_rows = defaultdict(list)
    for (locus, svc, lvl, code), v in drg.items():
        drg_rows[locus].append([svc_idx[svc], lvl, code, v[0], round(v[1]), round(v[2])])

    loci = []
    for kab, meta in LOCI.items():
        m = dict(meta); m["kab"] = kab
        m["defaultedDasar"] = defaulted_dasar[meta["id"]]
        m["months"] = sorted(([k[1], v[0], round(v[1]), round(v[2])] for k, v in months.items() if k[0] == meta["id"]))
        loci.append(m)

    out = {
        "meta": {
            "generatedAt": datetime.datetime.now().isoformat(timespec="seconds"),
            "sourceDir": "okt2026/NEW",
            "claimCompCol": "klaim_kompetensi_adj",
            "source": [os.path.basename(f) for f in files],
            "period": "15 Okt 2025 - 14 Okt 2026",
            "tariffIdrg": "iDRG 1363 dengan AF (dampak 8,8%)",
            "rows": rows,
            "faskesBlankCases": faskes_blank,
            "defaultedDasarCases": sum(defaulted_dasar.values()),
        },
        "levels": ["Tidak Kompeten", "Dasar", "Madya", "Utama", "Paripurna"],
        "services": svc_list,
        "loci": loci,
        "hospitals": sorted(hospitals.values(), key=lambda h: (h["locus"], h["name"])),
        "drgDesc": drg_desc,
        "drg": drg_rows,
    }
    with open(OUT, "w", encoding="utf-8") as fh:
        fh.write("window.pilotingData=")
        json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
        fh.write(";\n")
    tot = sum(v[0] for v in cells.values()) + sum(v[0] for v in unmapped.values())
    print(f"Baris dibaca : {rows:,}")
    print(f"RS           : {len(hospitals)}")
    print(f"Layanan      : {len(svc_list)}")
    print(f"Total kasus  : {tot:,} (tanpa mapping: {sum(v[0] for v in unmapped.values()):,}, default ke Dasar: {sum(defaulted_dasar.values()):,})")
    print(f"Output       : {OUT} ({os.path.getsize(OUT)/1e6:.2f} MB)")


if __name__ == "__main__":
    main()
