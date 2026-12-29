"""Export actual DRG spending by hospital (same source as the simulator)."""
import csv, io, zipfile
from pathlib import Path
from contextlib import ExitStack
from build_national_spending import SOURCES

def main():
    print('=== ALAT TARIK DETAIL DRG ===')
    print('1. Okt 2025 - Okt 2026 V4 (29 Desember 2026)')
    print('2. Januari - Desember 2025 (18 Desember 2026)')
    print('3. CSV/ZIP lain (path manual)')
    option=input('Pilih [1]: ').strip() or '1'
    if option=='1': source=SOURCES['okt_oct']; period='Okt_Okt_V4_20261229'
    elif option=='2': source=SOURCES['jan_des']; period='Jan_Des_2025'
    elif option=='3': source=Path(input('Path CSV/ZIP: ').strip().strip('"')); period=source.stem
    else: raise ValueError('Opsi tidak dikenal')
    out=Path(__file__).resolve().parent/'scratch'/f'Tarikan_DRG_RS_{period}.csv'
    out.parent.mkdir(parents=True,exist_ok=True)
    aggs={}
    with ExitStack() as stack:
        if source.suffix.lower()=='.zip':
            z=stack.enter_context(zipfile.ZipFile(source)); members=[n for n in z.namelist() if n.lower().endswith(('.csv','.txt'))]
            if len(members)!=1: raise ValueError('ZIP harus memuat satu CSV/TXT')
            f=stack.enter_context(io.TextIOWrapper(z.open(members[0]),encoding='utf-8-sig',newline=''))
        else: f=stack.enter_context(source.open(encoding='utf-8-sig',newline=''))
        r=csv.reader(f); header=next(r); ix={name.strip().lower():i for i,name in enumerate(header)}
        keys=[ix[k] for k in ('ptd','mdc','dc','code','desc_code','kode_rs','nama_rs')]; n,a,b=[ix[k] for k in ('jml_kasus','total_tarif','idrg_total_tarif_af_kris')]
        for line,row in enumerate(r,1):
            if len(row)!=len(header): raise ValueError(f'Baris tidak valid {line}')
            key=tuple(row[i] for i in keys); v=aggs.get(key)
            if v is None: v=aggs[key]=[0,0,0.0]
            v[0]+=int(row[n]); v[1]+=float(row[a]); v[2]+=float(row[b]);
            if line%2000000==0: print(f'{line:,} baris',flush=True)
    with out.open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f); w.writerow(['PTD','MDC','DC','DRG','Deskripsi DRG','Kode RS','Nama RS','Jumlah kasus','Spending INA-CBG','Spending iDRG','Selisih','% Selisih'])
        for k,(n,a,b) in aggs.items(): w.writerow([*k,n,a,b,b-a,(b-a)/a*100 if a else ''])
    print(f'Selesai: {out}')
if __name__=='__main__': main()
