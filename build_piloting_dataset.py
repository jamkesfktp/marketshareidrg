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

FORENSIK_MDC_TO_ICD = {
    "15": "Jantung & Pembuluh darah",
    "13": "THT",
    "27": "Hematologi",
    "14": "Paru & Pernapasan",
    "12": "Mata",
    "28": "Infeksi dan Parasit",
    "30": "Trauma dan Multiple Trauma",
    "16": "Pencernaan dan Hepatobiliar",
    "22": "Uronefro/Ginjal",
    "29": "Jiwa",
    "19": "Kulit dan Kelamin",
    "25": "Neonatus",
}

LOCI = {
    "KOTA BANDUNG": {"id": "bandung", "label": "Kota Bandung", "province": "JAWA BARAT", "svgGroup": "Jawa-Barat", "lat": -6.9175, "lng": 107.6191},
    "KOTA MAKASSAR": {"id": "makassar", "label": "Kota Makassar", "province": "SULAWESI SELATAN", "svgGroup": "Sulawesi-Selatan", "lat": -5.1477, "lng": 119.4327},
    "MUARA ENIM": {"id": "muaraenim", "label": "Kab. Muara Enim", "province": "SUMATERA SELATAN", "svgGroup": "Sumatera-Selatan", "lat": -3.6517, "lng": 103.7708},
    "TULUNGAGUNG": {"id": "tulungagung", "label": "Kab. Tulungagung", "province": "JAWA TIMUR", "svgGroup": "Jawa-Timur", "lat": -8.0667, "lng": 111.9000},
}

# Daftar resmi 100 RS piloting (96 RS dengan klaim di CSV; mengecualikan Klinik, Balai, RSU AMC, RSUD Talang Ubi, RS Edelweiss, RS Bahagia)
ALLOWED_RS = {
    # Kota Bandung (36 RS)
    "3273540": ("bandung", "RS Khusus Gigi dan Mulut Kota Bandung"),
    "3273541": ("bandung", "RSIA Harapan Bunda Kota Bandung"),
    "3273191": ("bandung", "RS Khusus Mata Cicendo Kota Bandung"),
    "3273106": ("bandung", "RSU Muhammadiyah Kota Bandung"),
    "3273096": ("bandung", "RSU Pindad Kota Bandung"),
    "3204124": ("bandung", "RS Gigi dan Mulut Maranatha Kota Bandung"),
    "3204137": ("bandung", "RS Kartini Kota Bandung"),
    "3273558": ("bandung", "RS Jantung dan Pembuluh Darah Paramarta Kota Bandung"),
    "3273085": ("bandung", "RSU Advent Kota Bandung"),
    "3273405": ("bandung", "RSUD Kota Bandung"),
    "3273539": ("bandung", "RSU Hermina Pasteur Kota Bandung"),
    "3273260": ("bandung", "RSUD Bandung Kiwari Kota Bandung"),
    "3204123": ("bandung", "RSU Humana Prima Kota Bandung"),
    "3273486": ("bandung", "RSU Santoso Hospital Bandung Central Kota Bandung"),
    "3273145": ("bandung", "RSU Hermina Arcamanik Kota Bandung"),
    "3273542": ("bandung", "RSU Santoso Hospital Bandung Kopo Kota Bandung"),
    "3273030": ("bandung", "RSAU dr. M. Salamun Kota Bandung"),
    "3273453": ("bandung", "RSK Ginjal Ny. R. A. Habibie Kota Bandung"),
    "3273052": ("bandung", "RSU Immanuel Kota Bandung"),
    "3273561": ("bandung", "RS Pasundan Kota Bandung"),
    "3273543": ("bandung", "RSU Melinda 2 Kota Bandung"),
    "3273546": ("bandung", "RSIA Islam Kota Bandung"),
    "3273015": ("bandung", "RSUP Dr. Hasan Sadikin Kota Bandung"),
    "3273420": ("bandung", "RSU Al Islam Kota Bandung"),
    "3273176": ("bandung", "RSU Tk. IV 03.06.03 Sariningsih Kota Bandung"),
    "3273063": ("bandung", "RSU St Yusup Kota Bandung"),
    "3273559": ("bandung", "RS Mayapada Kota Bandung"),
    "3273201": ("bandung", "RS Paru Dr. H.A. Rotinsulu Kota Bandung"),
    "3273074": ("bandung", "RSU Santo Borromeus Kota Bandung"),
    "3273121": ("bandung", "RSU Rajawali Kota Bandung"),
    "3273110": ("bandung", "RSU Bungsu Kota Bandung"),
    "3273464": ("bandung", "RS Khusus Gigi dan Mulut Universitas Padjajaran Kota Bandung"),
    "3204041": ("bandung", "RSU Kebonjati Kota Bandung"),
    "3273026": ("bandung", "RS Bhayangkara Tk. II Sartika Asih Kota Bandung"),
    "3273562": ("bandung", "RS Murni Teguh"),
    # Kota Makassar (46 RS)
    "7371314": ("makassar", "RSUP Dr. Tadjuddin Chalid Kota Makassar"),
    "7371293": ("makassar", "RS Islam Faisal Kota Makassar"),
    "7371052": ("makassar", "RS Akademis Jaury Jusuf Kota Makassar"),
    "7371399": ("makassar", "RS Primaya Kota Makassar"),
    "7371340": ("makassar", "RS Ibnu Sina YW UMI Kota Makassar"),
    "7371373": ("makassar", "RS Grestelina Kota Makassar"),
    "7371026": ("makassar", "RSUD Labuang Baji Kota Makassar"),
    "7371362": ("makassar", "RSUD Haji Kota Makassar"),
    "7371430": ("makassar", "RSIA Amanat Kota Makassar"),
    "7371325": ("makassar", "RSUP Dr. Wahidin Sudiro Husodo Kota Makassar"),
    "7371014": ("makassar", "RSUD Sayang Rakyat Kota Makassar"),
    "7371449": ("makassar", "RS Otak dan Jantung Pertamina Royal Biringkanaya Kota Makassar"),
    "7371402": ("makassar", "RS Siloam Kota Makassar"),
    "7371256": ("makassar", "RS Khusus Daerah Ibu Anak Siti Fatimah Kota Makassar"),
    "7371191": ("makassar", "RSIA Siti Khadijah 1 Muhammadiyah Kota Makassar"),
    "7371410": ("makassar", "RSIA Ananda Kota Makassar"),
    "7371428": ("makassar", "RSIA Paramount Kota Makassar"),
    "7371436": ("makassar", "RS Mata Kota Makassar"),
    "7371074": ("makassar", "RS Al Jala Ammari Kota Makassar"),
    "7371408": ("makassar", "RS Universitas Hasanuddin Kota Makassar"),
    "7371414": ("makassar", "RSIA Prof dr. H. M. Farid Kota Makassar"),
    "7371429": ("makassar", "RSIA Kartini Kota Makassar"),
    "7371426": ("makassar", "RS Hermina Kota Makassar"),
    "7371336": ("makassar", "RS Hikmah Kota Makassar"),
    "7371180": ("makassar", "RSIA Sentosa Kota Makassar"),
    "7371425": ("makassar", "RSU Cahaya Medika Kota Makassar"),
    "7371433": ("makassar", "RS Khusus Daerah Gigi dan Mulut Provinsi Sulawesi Selatan Kota Makassar"),
    "7371234": ("makassar", "RS Khusus Daerah Ibu Anak Pertiwi Kota Makassar"),
    "7371403": ("makassar", "RS Mitra Husada Kota Makassar"),
    "7371096": ("makassar", "RS Khusus Daerah Dadi Kota Makassar"),
    "7371030": ("makassar", "RS Tk II Pelamonia Kota Makassar"),
    "7371448": ("makassar", "RS PIP Kota Makassar"),
    "7371063": ("makassar", "RS Stella Maris Kota Makassar"),
    "7371107": ("makassar", "RSIA Masyita Kota Makassar"),
    "7371434": ("makassar", "RSU Sandi Karsa Kota Makassar"),
    "7371413": ("makassar", "RSIA Permata Hati Kota Makassar"),
    "7371400": ("makassar", "RS PKU Muhammadiyah Mamajang Kota Makassar"),
    "7371422": ("makassar", "RS Khusus Gigi dan Mulut Universitas Hasanuddin Kota Makassar"),
    "7371041": ("makassar", "RS Kepolisian Bhayangkara Kota Makassar"),
    "7371395": ("makassar", "RSUD Daya Kota Makassar"),
    "7371412": ("makassar", "RSU Wisata Universitas Indonesia Timur"),
    "7371418": ("makassar", "RSIA Malebu Husada Kota Makassar"),
    "7371427": ("makassar", "RS Gigi dan Mulut Ladokgi TNI AL Yos Sudarso Kota Makassar"),
    "7371453": ("makassar", "RSUP Kota Makassar"),
    "7371454": ("makassar", "RS UIN Alauddin Kota Makassar"),
    # Kab. Tulungagung (13 RS)
    "3504074": ("tulungagung", "RSIA Amanda Kab. Tulungagung"),
    "3504012": ("tulungagung", "RSUD dr. Iskak Kab. Tulungagung"),
    "3504078": ("tulungagung", "RSIA Trisna Medika Kab. Tulungagung"),
    "3504068": ("tulungagung", "RSU Bhayangkara Kab. Tulungagung"),
    "3504070": ("tulungagung", "RSU Islam Madinah Kab. Tulungagung"),
    "3504045": ("tulungagung", "RSU Islam Orpeha Kab. Tulungagung"),
    "3504081": ("tulungagung", "RSU Prima Medika Kab. Tulungagung"),
    "3504071": ("tulungagung", "RSU Muhammadiyah Bandung Kab. Tulungagung"),
    "3504073": ("tulungagung", "RS Putra Waspada Kab. Tulungagung"),
    "3504057": ("tulungagung", "RSIA Fauziah Kab. Tulungagung"),
    "3504087": ("tulungagung", "RSUD Campurdarat Kab. Tulungagung"),
    "3504069": ("tulungagung", "RSU Satiti Prima Husada Kab. Tulungagung"),
    "3504056": ("tulungagung", "RSU Era Medika Kab. Tulungagung"),
    # Kab. Muara Enim (7 RS)
    "1603089": ("muaraenim", "RSUD Gelumbang Kab. Muara Enim"),
    "1603090": ("muaraenim", "RS Karunia Indah Medika Kab Muara Enim"),
    "1603063": ("muaraenim", "RSUD dr. H. M. Rabain Muara Enim"),
    "1603030": ("muaraenim", "RSU Bukit Asam Medika Kab. Muara Enim"),
    "1603101": ("muaraenim", "RSU Trijaya Medical Kab. Muara Enim"),
    "1603088": ("muaraenim", "RSUD Lubai Ulu Kab. Muara Enim"),
    "1603087": ("muaraenim", "RSUD Semende Darat Laut Kab. Muara Enim"),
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
    forensik_remapped = 0
    forensik_csv_fk = {}               # kode -> max level 0..4 dari baris Forensik asli CSV
    defaulted_dasar = defaultdict(int)
    excluded_rs = {}                   # kode -> (locus, nama_rs)

    for f in files:
        with open(f, newline="", encoding="utf-8-sig") as fh:
            for r in csv.DictReader(fh):
                kab = r["kabupaten_rs"].strip().upper()
                if kab not in LOCI:
                    continue
                locus = LOCI[kab]["id"]
                kode = r["kode_rs"].strip()
                if kode not in ALLOWED_RS:
                    excluded_rs[kode] = (locus, r["nama_rs"].strip())
                    continue
                rows += 1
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
                is_forensik_remap = False
                if svc == "Forensik Rehabilitas Medis":
                    mdc = r.get("idrg_mdc", "").strip()
                    if mdc in FORENSIK_MDC_TO_ICD:
                        svc = FORENSIK_MDC_TO_ICD[mdc]
                        is_forensik_remap = True
                        forensik_remapped += n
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
                if is_forensik_remap:
                    forensik_csv_fk[kode] = max(forensik_csv_fk.get(kode, 0), fk)
                    faskes.setdefault((kode, svc), 0)
                else:
                    faskes[(kode, svc)] = max(faskes.get((kode, svc), 0), fk)
                c = cells[(kode, svc, lvl, ptd)]
                c[0] += n; c[1] += ina; c[2] += idrg; c[3] += trs
                code = r["idrg_code_1363"].strip()
                d = drg[(locus, svc, lvl, code)]
                d[0] += n; d[1] += ina; d[2] += idrg
                drg_desc[code] = r["desc_idrg_1363"].strip()

    # Lengkapi kompetensi RS untuk layanan Forensik (kasus 0 karena diremap) dari Excel Monitoring Kompetensi RS Online
    xlsx_komp = os.path.join(ROOT, "RS Online - Monitoring Kompetensi dan olah tarikan 03 September 2026 (1).xlsx")
    if os.path.exists(xlsx_komp):
        import openpyxl
        wb = openpyxl.load_workbook(xlsx_komp, read_only=True)
        ws = wb["Monitoring"] if "Monitoring" in wb.sheetnames else wb[wb.sheetnames[0]]
        row_iter = ws.iter_rows(values_only=True)
        hdr = [str(c).strip() if c is not None else "" for c in next(row_iter)]
        f_idx = next((i for i, h_name in enumerate(hdr) if h_name.lower().startswith("forensik")), None)
        if f_idx is not None:
            for row in row_iter:
                if not row or row[0] is None:
                    continue
                code = str(int(row[0])) if isinstance(row[0], (int, float)) else str(row[0]).strip()
                if code in hospitals:
                    raw_val = (str(row[f_idx]).strip() if row[f_idx] is not None else "") or "Tidak Kompeten"
                    faskes[(code, "Forensik")] = FASKES.get(raw_val, 0)
        wb.close()
    for kode_f, lv_f in forensik_csv_fk.items():
        if (kode_f, "Forensik") not in faskes:
            faskes[(kode_f, "Forensik")] = lv_f

    services.add("Forensik")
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

    no_claim_rs = [{"code": k, "locus": v[0], "name": v[1]} for k, v in ALLOWED_RS.items() if k not in hospitals]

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
            "forensikRemappedCases": forensik_remapped,
            "defaultedDasarCases": sum(defaulted_dasar.values()),
            "whitelistTotal": len(ALLOWED_RS),
            "whitelistMatched": len(hospitals),
            "whitelistNoClaim": no_claim_rs,
            "excludedFaskes": len(excluded_rs),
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
    print(f"RS           : {len(hospitals)} (Bandung {sum(1 for h in hospitals.values() if h['locus']=='bandung')}, Makassar {sum(1 for h in hospitals.values() if h['locus']=='makassar')}, Tulungagung {sum(1 for h in hospitals.values() if h['locus']=='tulungagung')}, Muara Enim {sum(1 for h in hospitals.values() if h['locus']=='muaraenim')})")
    print(f"Layanan      : {len(svc_list)}")
    print(f"Total kasus  : {tot:,} (tanpa mapping: {sum(v[0] for v in unmapped.values()):,}, default ke Dasar: {sum(defaulted_dasar.values()):,})")
    print(f"Whitelist tanpa klaim : {len(no_claim_rs)} ({', '.join(x['code'] + ' ' + x['name'] for x in no_claim_rs)})")
    print(f"Faskes dikeluarkan    : {len(excluded_rs)}")
    print(f"Output       : {OUT} ({os.path.getsize(OUT)/1e6:.2f} MB)")


if __name__ == "__main__":
    from build_piloting_dataset_latest import main as build_current_dataset
    build_current_dataset()
