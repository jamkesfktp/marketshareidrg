const assert=require('node:assert/strict'),fs=require('node:fs'),zlib=require('node:zlib'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom');const root=path.join(__dirname,'..');const load=n=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'js',n))));
const datasets=load('data.json.gz'),national=load('national-spending.json.gz'),core=require('../js/national-spending-core.js');
const full=fs.readFileSync(path.join(root,'js','app.js'),'utf8');const start=full.indexOf('  function getActiveMirroringHospitals()');const end=full.indexOf('  // --- SLIDE KHUSUS: PETA SEBARAN',start);assert.ok(start>=0&&end>start);
const ids=['icdCompetencySlide','nationalRawatTypeSlide','nationalHospitalSpendingSlide','nationalSpendingClassSlide','nationalRawatInapSlide','nationalSeveritySlide','nationalRawatJalanSlide','nationalQ5440Slide'];
const dom=new JSDOM(ids.map(id=>`<div id="${id}"></div>`).join(''));const {window}=dom;window.NationalSpendingCore=core;window.nationalSpendingData=national;const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
for(const key of ['okt_oct','jan_des']){
 const data=datasets[key],ctx=vm.createContext({window,document:window.document,data,originalData:data,activeDatasetKey:key,state:{excludeUnmapped:false},formatNumber:n=>Number(n).toLocaleString('id-ID'),escapeHtml,console,alert(){}});
 vm.runInContext(full.slice(start,end)+`\nfor(const h of data.hospitals){const row=hospitalSpendingRow(h);if(!row.regional||!row.ownership||row.totalCases!==h.total[0]||Math.abs(row.totalIdrg-h.total[2])>1)throw Error('Invalid spending row '+h.code);}\nrenderIcdCompetencySlide();renderNationalRawatTypeSlide();renderNationalHospitalSpendingSlide();renderNationalSpendingClassSlide();renderNationalRawatInapSlide();renderNationalSeveritySlide();renderNationalRawatJalanSlide();renderNationalQ5440Slide();`,ctx);
 for(const id of ids)assert.ok(window.document.getElementById(id).innerHTML.length>1000,key+' '+id+' not rendered');
 const expected=Number(data.regional.total[2]/1e9).toLocaleString('id-ID',{minimumFractionDigits:2,maximumFractionDigits:2});assert.ok(window.document.getElementById('nationalSpendingClassSlide').textContent.includes(expected));
 console.log(key,'OK: all hospital rows + all 8 national views rendered',expected);
}
window.close();
