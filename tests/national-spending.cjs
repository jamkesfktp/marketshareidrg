const assert=require('node:assert/strict'),fs=require('node:fs'),zlib=require('node:zlib'),path=require('node:path');
const C=require('../js/national-spending-core.js');const load=n=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname,'..','js',n))));
const d=load('data.json.gz'),n=load('national-spending.json.gz');
const close=(a,b,t=1)=>assert.ok(Math.abs(a-b)<=t,`${a} != ${b}`);
for(const key of ['jan_des','okt_oct']){
 const ds=d[key],source=n[key],m=C.metrics(source,ds.hospitals);assert.equal(source.rows,ds.meta.sourceRows);assert.equal(m.hospitalCount,ds.hospitals.length);assert.equal(m.totalKasus,ds.regional.total[0]);close(m.totalIna,ds.regional.total[1]);close(m.totalIdrg,ds.regional.total[2]);
 for(const h of ds.hospitals){const {ri,rj}=C.rawat(source,h.code);assert.equal(ri[0]+rj[0],h.total[0]);for(let i=1;i<=2;i++)close(ri[i]+rj[i],h.total[i]);}
 for(const type of ['RI','RJ'])for(const group of ['cmg','mdc',...(type==='RI'?['sl','cl']:[])])assert.equal(Object.values(m.distributions[type][group]).reduce((x,y)=>x+y,0),m.result[type].total.Total[0]);
 const selected=ds.hospitals.slice(0,3),subset=C.metrics(source,selected);assert.equal(subset.totalKasus,selected.reduce((sum,h)=>sum+h.total[0],0));close(subset.totalIdrg,selected.reduce((sum,h)=>sum+h.total[2],0));assert.equal(C.metrics(source,[]).totalKasus,0);
 console.log(key, 'OK',m.riCases,m.rjCases,m.totalIdrg);
}
