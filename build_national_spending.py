"""Build national actual spending breakdowns from the original CSV ZIPs."""
import csv, gzip, io, json, os, re, zipfile
from pathlib import Path
from collections import defaultdict
ROOT=Path(__file__).resolve().parent
DOWNLOADS=Path.home()/'Downloads'
SOURCES={'okt_oct':Path(os.environ.get('OKT_OKT_SOURCE',str(DOWNLOADS/'Bahan Spending Okt-Okt_V4_20261229.zip'))), 'jan_des':Path(os.environ.get('JAN_DES_SOURCE',str(DOWNLOADS/'data_2025_spending_tarif_s1_v2_20261218.txt.zip')))}
def level(s):
    s=s.strip().lower()
    for i,label in enumerate(('','dasar','madya','utama','paripurna')):
        if i and (s.startswith(str(i)) or s.startswith(label)): return i
    return 0
def bump(d,k,n): d[k]=d.get(k,0)+n
def group(): return {'levels':[[0,0,0] for _ in range(5)],'cmg':{},'mdc':{},'sl':{},'cl':{},'q':{}}
def build(path):
    hospitals={}; desc={}; rows=0
    with zipfile.ZipFile(path) as z:
        names=[n for n in z.namelist() if n.lower().endswith(('.csv','.txt'))]
        if len(names)!=1: raise ValueError(f'Expected one CSV/TXT: {names}')
        with io.TextIOWrapper(z.open(names[0]),encoding='utf-8-sig',newline='') as f:
            reader=csv.reader(f); hdr=next(reader); ix={v.strip().lower():i for i,v in enumerate(hdr)}
            hs,pt,lv,cbg,mdc,drg,ds,n,ina,idrg=[ix[k] for k in ['kode_rs','ptd','klaim_kompetensi','inacbg','mdc','code','desc_code','jml_kasus','total_tarif','idrg_total_tarif_af_kris']]
            for r in reader:
                rows+=1
                if len(r)!=len(hdr): raise ValueError(f'Malformed row {rows}')
                code=r[hs].strip(); typ=r[pt].strip(); cases=int(r[n]); a=float(r[ina]); b=float(r[idrg]); icbg=r[cbg].strip().upper(); d=r[drg].strip(); m=r[mdc].strip()
                if not code or typ not in ('1','2') or cases<=0: raise ValueError(f'Invalid row {rows}: {code},{typ},{cases}')
                h=hospitals.get(code)
                if h is None: h=hospitals[code]={'1':group(),'2':group()}
                g=h[typ]; v=g['levels'][level(r[lv])]; v[0]+=cases; v[1]+=a; v[2]+=b
                bump(g['cmg'],icbg.split('-')[0] or 'Tidak diketahui',cases); bump(g['mdc'],m or 'Tidak diketahui',cases)
                if typ=='1':
                    sl=icbg.split('-')[-1]; bump(g['sl'],sl if sl in ('I','II','III') else 'Lainnya',cases)
                    cl=d[-1] if len(d)==7 and d.isdigit() else 'Lainnya'; bump(g['cl'],cl,cases)
                if typ=='2' and icbg=='Q-5-44-0':
                    bump(g['q'],d or 'Tidak diketahui',cases); desc[d]=r[ds].strip()
                if rows%2000000==0: print(path.name,rows,flush=True)
    return {'source':path.name,'rows':rows,'hospitals':hospitals,'drgDescriptions':desc}
if __name__=='__main__':
    result={k:build(p) for k,p in SOURCES.items()}
    target=ROOT/'js'/'national-spending.json.gz'; tmp=target.with_suffix('.gz.tmp')
    with gzip.open(tmp,'wt',encoding='utf-8',compresslevel=6) as f: json.dump(result,f,ensure_ascii=False,separators=(',',':'))
    tmp.replace(target)
    print(target, target.stat().st_size, {k:len(v['hospitals']) for k,v in result.items()})
