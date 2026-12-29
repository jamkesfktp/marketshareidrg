"""Build the 4-locus pilot dataset from the current national claims extract."""
import csv
import datetime
import json
import os
import sys
from collections import defaultdict

from build_piloting_dataset import ALLOWED_RS, LOCI, FORENSIK_MDC_TO_ICD

ROOT = os.path.dirname(os.path.abspath(__file__))
SOURCE = os.environ.get(
    "PILOTING_CSV",
    os.path.join(ROOT, "scratch", "marketshare-okt-okt-v4-20261229", "Bahan Spending Okt-Okt_V4_20261229.csv"),
)
OUTPUT = os.environ.get("PILOTING_OUTPUT", os.path.join(ROOT, "js", "piloting-data.js"))
GLOBAL_VAR = os.environ.get("PILOTING_VAR", "window.pilotingData")
PERIOD_LABEL = os.environ.get("PILOTING_PERIOD", "15 Okt 2025 - 14 Okt 2026")
COMPETENCY_PATH = os.path.join(ROOT, "data", "competencies-2026-12-01.json")
TARIFF_MASTER_PATH = os.path.join(ROOT, "data", "idrg-tarif-master.json")
TARIFF_WEIGHTS_PATH = os.path.join(ROOT, "data", "spending-tariffs.tsv")
IDRG_MAP_PATH = os.path.join(ROOT, "js", "idrg-map-data.js")

LABELS = {
    "ALERGI IMUNOLOGI DAN RHEUMATOLOGI": "Alergi Imunologi dan Rheumatologi",
    "ENDOKRIN, NUTRISI DAN METABOLIK": "Endokrin, Nutrisi dan Metabolik",
    "FORENSIK DAN MEDIKOLEGAL": "Forensik",
    "FORENSIK": "Forensik",
    "GIGI DAN MULUT": "Gigi dan Mulut",
    "HEMATOLOGI": "Hematologi",
    "IBU DAN GINEKOLOGI": "Ibu dan Ginekologi",
    "INFEKSI DAN PARASIT": "Infeksi dan Parasit",
    "JANTUNG DAN PEMBULUH DARAH": "Jantung & Pembuluh darah",
    "JIWA": "Jiwa",
    "KERACUNAN": "Keracunan",
    "KULIT & PENYAKIT KELAMIN": "Kulit dan Kelamin",
    "LUKA BAKAR": "Luka Bakar/Burn",
    "MATA": "Mata",
    "MUSCULOSKELETAL DAN JARINGAN LUNAK": "Muskuloskeletal dan Jaringan Lunak",
    "NEONATUS": "Neonatus",
    "NEOPLASMA": "Neoplasma",
    "PARU DAN PERNAFASAN": "Paru & Pernapasan",
    "PENCERNAAN DAN HEPATOBILIER": "Pencernaan dan Hepatobiliar",
    "REHABILITASI": "Rehabilitasi Medis",
    "REKONSTRUKSI DAN ESTETIKA": "Rekonstruksi dan Estetika",
    "SARAF/ NEUROSCIENCE": "Syaraf - Neuroscience",
    "THT": "THT",
    "TRAUMA": "Trauma dan Multiple Trauma",
    "URO NEFRO": "Uronefro/Ginjal",
}
ALIASES = {
    "NEOPLASMA DAN MYELOPROLIFERATIVE": "NEOPLASMA",
    "PARU DAN PERNAPASAN": "PARU DAN PERNAFASAN",
    "REHABILITASI MEDIK": "REHABILITASI",
    "SARAF": "SARAF/ NEUROSCIENCE",
    "URONEFRO": "URO NEFRO",
    "JANTUNG & PEMBULUH DARAH": "JANTUNG DAN PEMBULUH DARAH",
    "KULIT DAN KELAMIN": "KULIT & PENYAKIT KELAMIN",
    "LUKA BAKAR/BURN": "LUKA BAKAR",
    "MUSKULOSKELETAL DAN JARINGAN LUNAK": "MUSCULOSKELETAL DAN JARINGAN LUNAK",
    "PARU & PERNAPASAN": "PARU DAN PERNAFASAN",
    "PENCERNAAN DAN HEPATOBILIAR": "PENCERNAAN DAN HEPATOBILIER",
    "REHABILITASI MEDIS": "REHABILITASI",
    "SYARAF - NEUROSCIENCE": "SARAF/ NEUROSCIENCE",
    "TRAUMA DAN MULTIPLE TRAUMA": "TRAUMA",
    "URONEFRO/GINJAL": "URO NEFRO",
}
MONTHS = {
    str(i): label for i, label in enumerate([
        "", "15 Oktober-14 November 2025", "15 November-14 Desember 2025",
        "15 Desember-14 Januari 2026", "15 Januari-14 Februari 2026",
        "15 Februari-14 Maret 2026", "15 Maret-14 April 2026",
        "15 April-14 Mei 2026", "15 Mei-14 Juni 2026",
        "15 Juni-14 Juli 2026", "15 Juli-14 Agustus 2026",
        "15 Agustus-14 September 2026", "15 September-14 Oktober 2026",
    ]) if i
}


def txt(value):
    return str(value or "").strip()


def number(value):
    try:
        return float(txt(value).replace(",", "")) if txt(value) else 0.0
    except ValueError:
        return 0.0


def parse_level(value):
    key = txt(value).lower()
    for label, level in (("dasar", 1), ("madya", 2), ("utama", 3), ("paripurna", 4)):
        if key == label or key.startswith(str(level)):
            return level
    return 0


def canonical_service(value):
    key = " ".join(txt(value).upper().split())
    return ALIASES.get(key, key)


def load_inputs():
    if not os.path.isfile(SOURCE):
        sys.exit(f"CSV terbaru tidak ditemukan: {SOURCE}. Atur PILOTING_CSV ke file spending Okt-Okt terbaru.")
    with open(COMPETENCY_PATH, encoding="utf-8") as fh:
        competency = json.load(fh)
    with open(TARIFF_MASTER_PATH, encoding="utf-8") as fh:
        tariff_master = json.load(fh).get("byCode", {})
    nbr = {}
    for item in tariff_master.values():
        if txt(item.get("ptd")) and number(item.get("nbr")):
            nbr[txt(item["ptd"])] = number(item["nbr"])
    weights = {}
    with open(TARIFF_WEIGHTS_PATH, encoding="utf-8-sig") as fh:
        for row in csv.DictReader(fh, delimiter="\t"):
            drg = txt(row.get("DRG"))
            ptd = txt(row.get("ptd"))
            if not drg or not ptd:
                continue
            # Keep the tariff master available for DRG matching diagnostics.
            cw_raw = number(row.get("CW Asli").replace(".", "").replace(",", ".") if row.get("CW Asli") else 0)
            adj = number(row.get("Adj CW").replace(".", "").replace(",", ".") if row.get("Adj CW") else 0)
            master = tariff_master.get(drg, {})
            if master and txt(master.get("ptd")) != ptd:
                continue
            af = number(master.get("afUtilisasi")) if master else 1
            if not af:
                af = 1
            weights[(ptd, drg)] = {
                "rate": cw_raw * adj * (number(master.get("nbr")) if master else nbr.get(ptd, 0)) * af,
                "af": af,
            }
    with open(IDRG_MAP_PATH, encoding="utf-8") as fh:
        raw_map = fh.read().strip()
    idrg_data = json.loads(raw_map[len("window.idrgMapData="):].rstrip(";"))
    idrg_service = {
        txt(item.get("idrg")): canonical_service(service)
        for service, rows in idrg_data.get("services", {}).items()
        for item in rows
    }
    return competency, weights, nbr, idrg_service


def main():
    competency, tariff_weights, nbr, idrg_service = load_inputs()
    comp_hospitals = competency.get("hospitals", {})
    hospitals = {}
    cells = defaultdict(lambda: [0, 0.0, 0.0, 0.0])
    drgs = defaultdict(lambda: [0, 0.0, 0.0])
    months = defaultdict(lambda: [0, 0.0, 0.0])
    services = set()
    rows_read = 0
    rows_kept = 0
    unmatched_tariff_cases = 0
    missing_claim_level_cases = 0
    competency_fallback_cases = 0
    forensik_remapped = 0
    excluded_hospitals = set()
    defaulted_dasar = defaultdict(int)
    drg_desc = {}

    with open(SOURCE, newline="", encoding="utf-8-sig") as fh:
        reader = csv.DictReader(fh)
        for row in reader:
            rows_read += 1
            code = txt(row.get("kode_rs"))
            allowed = ALLOWED_RS.get(code)
            if not allowed:
                continue
            locus = allowed[0]
            group = txt(row.get("kelompok_idrg"))
            icd_service = txt(row.get("kelompok_icd"))
            drg = txt(row.get("drg_final") or row.get("code"))
            ina_code = txt(row.get("inacbg")).upper()
            mdc = txt(row.get("mdc"))

            forensic_reclass = "forensik" in group.lower() or "forensik" in icd_service.lower()
            if forensic_reclass:
                mapped_label = FORENSIK_MDC_TO_ICD.get(mdc)
                svc_key = canonical_service(mapped_label) if mapped_label else "INFEKSI DAN PARASIT"
                forensik_remapped += int(number(row.get("jml_kasus")))
            else:
                svc_key = idrg_service.get(drg) or canonical_service(icd_service or group)
            if svc_key in ("", "BELUM MAPPING", "TIDAK DIKETAHUI"):
                svc_key = "PENCERNAAN DAN HEPATOBILIER" if ina_code.startswith("K") else "INFEKSI DAN PARASIT"
            label = LABELS.get(svc_key, svc_key.title())
            if label == "Belum Mapping":
                label = "Infeksi dan Parasit"
                svc_key = "INFEKSI DAN PARASIT"

            n = int(number(row.get("jml_kasus")))
            if not n:
                continue
            rows_kept += 1
            ptd_raw = txt(row.get("ptd"))
            ptd = "RI" if ptd_raw == "1" else "RJ"
            ina = number(row.get("total_tarif"))
            tariff = tariff_weights.get((ptd_raw, drg))
            idrg = number(row.get("idrg_total_tarif_af_kris"))
            if not tariff:
                unmatched_tariff_cases += n
            level = parse_level(row.get("klaim_kompetensi"))
            if not level:
                level = 1
                missing_claim_level_cases += n
                defaulted_dasar[locus] += n

            if code not in hospitals:
                hospitals[code] = {
                    "code": code, "name": txt(row.get("nama_rs")), "locus": locus,
                    "jenis": txt(row.get("jenis_rs")), "owner": txt(row.get("pemilik_rs") or row.get("kepemilikan_rs")),
                    "cls": txt(row.get("kelas_rs")).upper(),
                    "regional": txt(row.get("regional_2023")), "vertikal": txt(row.get("rs_vertikal")),
                    "blu": txt(row.get("blu_non_blu")),
                }
            services.add(label)
            row_comp = comp_hospitals.get(code, {})
            comp_key = "FORENSIK DAN MEDIKOLEGAL" if label == "Forensik" else svc_key
            if comp_key in row_comp:
                comp_value = parse_level(row_comp.get(comp_key))
            else:
                comp_value = 1
                competency_fallback_cases += n
            cell = cells[(code, label, level, ptd)]
            cell[0] += n
            cell[1] += ina
            cell[2] += idrg
            cell[3] += number(row.get("total_tarifrs"))
            drg_cell = drgs[(locus, label, level, drg)]
            drg_cell[0] += n
            drg_cell[1] += ina
            drg_cell[2] += idrg
            drg_desc[drg] = txt(row.get("desc_idrg") or row.get("desc_code"))
            month_code = txt(row.get("bulan_data_uji_coba"))
            month_label = MONTHS.get(month_code, month_code or "Periode tidak diketahui")
            month = months[(locus, month_label)]
            month[0] += n
            month[1] += ina
            month[2] += idrg
            hospitals[code].setdefault("_comp", {})[label] = max(
                hospitals[code].setdefault("_comp", {}).get(label, 0), comp_value
            )
            if rows_read % 2_000_000 == 0:
                print(f"{rows_read:,} baris dipindai; {rows_kept:,} baris masuk 4 lokus")

    services.add("Forensik")
    services = sorted(services)
    service_index = {name: i for i, name in enumerate(services)}
    for hospital in hospitals.values():
        hospital["rows"] = []
        hospital["comp"] = [None] * len(services)
        hospital["unmapped"] = [0, 0, 0]
        for label, value in hospital.pop("_comp", {}).items():
            hospital["comp"][service_index[label]] = value
        forensic_comp = comp_hospitals.get(hospital["code"], {}).get("FORENSIK DAN MEDIKOLEGAL")
        if forensic_comp is not None:
            hospital["comp"][service_index["Forensik"]] = parse_level(forensic_comp)
        for (code, label, level, ptd), value in cells.items():
            if code == hospital["code"]:
                hospital["rows"].append([
                    service_index[label], level, 1 if ptd == "RI" else 0,
                    value[0], round(value[1]), value[2], round(value[3]),
                ])

    drg_rows = defaultdict(list)
    for (locus, label, level, code), value in drgs.items():
        drg_rows[locus].append([service_index[label], level, code, value[0], round(value[1]), value[2]])

    loci = []
    for kab, info in LOCI.items():
        locus = dict(info)
        locus["kab"] = kab
        locus["defaultedDasar"] = defaulted_dasar[info["id"]]
        locus["months"] = sorted(
            ([label, *value] for (loc, label), value in months.items() if loc == info["id"]),
            key=lambda item: next((int(k) for k, v in MONTHS.items() if v == item[0]), 99),
        )
        loci.append(locus)

    no_claim_rs = [
        {"code": code, "locus": info[0], "name": info[1]}
        for code, info in ALLOWED_RS.items() if code not in hospitals
    ]
    output = {
        "meta": {
            "generatedAt": datetime.datetime.now().isoformat(timespec="seconds"),
            "sourceDir": os.path.dirname(SOURCE), "source": [os.path.basename(SOURCE)],
            "period": PERIOD_LABEL,
            "tariffIdrg": "Mirroring iDRG · kolom idrg_total_tarif_af_kris",
            "tariffFormula": "Spending INA-CBG dari total_tarif; spending mirroring iDRG dari idrg_total_tarif_af_kris",
            "rows": rows_kept, "sourceRowsScanned": rows_read,
            "faskesBlankCases": competency_fallback_cases,
            "forensikRemappedCases": forensik_remapped,
            "defaultedDasarCases": missing_claim_level_cases,
            "unmatchedTariffCases": unmatched_tariff_cases,
            "competencySource": competency.get("source"),
            "competencyAsOf": competency.get("asOf"),
            "whitelistTotal": len(ALLOWED_RS), "whitelistMatched": len(hospitals),
            "whitelistNoClaim": no_claim_rs,
        },
        "levels": ["Tidak Kompeten", "Dasar", "Madya", "Utama", "Paripurna"],
        "services": services,
        "loci": loci,
        "hospitals": sorted(hospitals.values(), key=lambda h: (h["locus"], h["name"])),
        "drgDesc": drg_desc,
        "drg": drg_rows,
    }
    os.makedirs(os.path.dirname(OUTPUT), exist_ok=True)
    with open(OUTPUT, "w", encoding="utf-8") as fh:
        fh.write(f"{GLOBAL_VAR}=")
        json.dump(output, fh, ensure_ascii=False, separators=(",", ":"))
        fh.write(";\n")
    print(json.dumps({
        "sourceRowsScanned": rows_read, "pilotRows": rows_kept,
        "hospitals": len(hospitals), "services": len(services),
        "pilotCases": sum(v[0] for v in cells.values()),
        "pilotINA": round(sum(v[1] for v in cells.values())),
        "pilotIDRG": round(sum(v[2] for v in cells.values())),
        "unmatchedTariffCases": unmatched_tariff_cases,
        "competencyFallbackCases": competency_fallback_cases,
        "outputBytes": os.path.getsize(OUTPUT),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
