/* Actual per-hospital breakdowns from spending CSV; no estimated ratios. */
(function(root){
  const classes=['A','B','C','D'], levels=[4,3,2,1,0];
  const vec=()=>[0,0,0];
  const add=(a,b)=>{for(let i=0;i<3;i++)a[i]+=Number(b[i])||0;return a;};
  const sum=vs=>vs.reduce(add,vec());
  const finish=v=>[...v,v[2]-v[1],v[1]?(v[2]-v[1])/v[1]:0];
  const merge=(a,b)=>{for(const [k,n] of Object.entries(b||{}))a[k]=(a[k]||0)+n;};
  function hospital(dataset,code){const h=dataset.hospitals[String(code)];if(!h)throw Error('Data rincian spending tidak tersedia untuk RS '+code);return h;}
  function metrics(dataset,list){
    const classCounts=Object.fromEntries(classes.map(c=>[c,0]));
    const raw=()=>Object.fromEntries(levels.map(l=>[l,Object.fromEntries(classes.map(c=>[c,vec()]))]));
    const matrix={RI:raw(),RJ:raw()}; const distributions={RI:{cmg:{},mdc:{},sl:{},cl:{},q:{}},RJ:{cmg:{},mdc:{},sl:{},cl:{},q:{}}};
    const prov=new Set(),city=new Set();
    for(const h of list){const cls=String(h.class||'').trim().toUpperCase();if(!classes.includes(cls))throw Error('Kelas RS tidak dikenal: '+cls);classCounts[cls]++;if(h.province)prov.add(h.province);if(h.city)city.add(h.city);
      const source=hospital(dataset,h.code);
      for(const [type,ptd] of [['RI','1'],['RJ','2']]){const g=source[ptd];for(const l of levels)add(matrix[type][l][cls],g.levels[l]);for(const k of Object.keys(distributions[type]))merge(distributions[type][k],g[k]);}
    }
    const result={RI:{},RJ:{},grand:{}};
    for(const type of ['RI','RJ']){const t=result[type];for(const l of levels){t[l]={};for(const c of classes)t[l][c]=finish(matrix[type][l][c]);t[l].Total=finish(sum(classes.map(c=>matrix[type][l][c])));}t.total={};for(const c of classes)t.total[c]=finish(sum(levels.map(l=>matrix[type][l][c])));t.total.Total=finish(sum(classes.map(c=>t.total[c])));}
    for(const c of [...classes,'Total'])result.grand[c]=finish(sum([result.RI.total[c],result.RJ.total[c]]));
    const ri=result.RI.total.Total,rj=result.RJ.total.Total,total=result.grand.Total;
    return {list,classCounts,result,distributions,hospitalCount:list.length,provCount:prov.size,cityCount:city.size,totalKasus:total[0],totalIna:total[1],totalIdrg:total[2],riCases:ri[0],rjCases:rj[0],pctRanap:total[0]?ri[0]*100/total[0]:0,pctRajal:total[0]?rj[0]*100/total[0]:0,diffRI_M:ri[3]/1e9,pctRI:ri[4]*100,diffRJ_M:rj[3]/1e9,pctRJ:rj[4]*100,diffTotal_M:total[3]/1e9,pctTotal:total[4]*100};
  }
  function rawat(dataset,code){const h=hospital(dataset,code);return {ri:sum(h['1'].levels),rj:sum(h['2'].levels)};}
  function top(counts,total,labels={},limit=10){return Object.entries(counts).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,limit).map(([code,cases])=>({code,name:labels[code]||code,cases,pct:total?100*cases/total:0}));}
  const api={metrics,rawat,top};if(typeof module!=='undefined')module.exports=api;else root.NationalSpendingCore=api;
})(typeof window!=='undefined'?window:globalThis);
