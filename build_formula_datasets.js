const fs = require('fs');
const path = require('path');
const readline = require('readline');
const zlib = require('zlib');

const INPUTS = {
  jan_des: process.env.JAN_DES_CSV || 'C:\\Backup Riki\\Dokumen\\Market Share\\okt2026\\merged_2025_spending_grouper_2026_s1_v1.csv.gz',
  okt_oct: process.env.OKT_OKT_CSV || path.join(__dirname, 'scratch', 'marketshare-okt-okt-v4-20261229', 'Bahan Spending Okt-Okt_V4_20261229.csv')
};
const OUTPUT = process.env.DATASET_OUTPUT || path.join(__dirname, 'js', 'data.json.gz');
const ONLY_PERIOD = process.env.ONLY_PERIOD || '';
const TARIFF_MASTER_PATH = path.join(__dirname, 'data', 'idrg-tarif-master.json');
const COMPETENCY_PATH = path.join(__dirname, 'data', 'competencies-2026-12-01.json');
const TARIFF_MASTER = JSON.parse(fs.readFileSync(TARIFF_MASTER_PATH, 'utf8'));
const MASTER_ROWS = Object.values(TARIFF_MASTER.byCode || {});
const nbrFromMaster = ptd => {
  const values = [...new Set(MASTER_ROWS.filter(row => String(row.ptd) === ptd).map(row => Number(row.nbr)).filter(Number.isFinite))];
  if (values.length !== 1) throw new Error(`NBR lampiran harus satu nilai untuk PTD ${ptd}; ditemukan ${values.length}.`);
  return values[0];
};
const NBR = { A: { RI: nbrFromMaster('1'), RJ: nbrFromMaster('2') } };
const AF = 1;
const VECTOR_LENGTH = 25;
const ZERO = () => Array(VECTOR_LENGTH).fill(0);
const add = (a, b) => { for (let i = 0; i < VECTOR_LENGTH; i++) a[i] = (a[i] || 0) + (b[i] || 0); };
const text = value => String(value ?? '').trim();
const number = value => { const n = Number(text(value).replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
const parseIndonesian = value => {
  const s = text(value).replace(/\s/g, '');
  if (!s || s === '-') return 0;
  const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/\./g, ''));
  return Number.isFinite(n) ? n : 0;
};
const parseLevel = value => {
  const s = text(value).toLowerCase();
  if (/^(4|paripurna)/.test(s)) return 4;
  if (/^(3|utama)/.test(s)) return 3;
  if (/^(2|madya)/.test(s)) return 2;
  if (/^(1|dasar)/.test(s)) return 1;
  return 0;
};
function parseCsvLine(line) {
  const fields = [];
  let value = '', quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') { value += '"'; i++; }
      else quoted = !quoted;
    } else if (ch === ',' && !quoted) { fields.push(value); value = ''; }
    else value += ch;
  }
  fields.push(value);
  return fields;
}
function hasUnclosedCsvQuote(line) {
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] !== '"') continue;
    if (quoted && line[i + 1] === '"') { i++; continue; }
    quoted = !quoted;
  }
  return quoted;
}
const SERVICE_ALIASES = {
  'FORENSIK': 'FORENSIK DAN MEDIKOLEGAL',
  'KULIT DAN KELAMIN': 'KULIT & PENYAKIT KELAMIN',
  'MUSKULOSKELETAL DAN JARINGAN LUNAK': 'MUSCULOSKELETAL DAN JARINGAN LUNAK',
  'NEOPLASMA DAN MYELOPROLIFERATIVE': 'NEOPLASMA',
  'PARU DAN PERNAPASAN': 'PARU DAN PERNAFASAN',
  'REHABILITASI MEDIK': 'REHABILITASI',
  'SARAF': 'SARAF/ NEUROSCIENCE',
  'URONEFRO': 'URO NEFRO',
  'JANTUNG & PEMBULUH DARAH': 'JANTUNG DAN PEMBULUH DARAH',
  'LUKA BAKAR/BURN': 'LUKA BAKAR',
  'PARU & PERNAPASAN': 'PARU DAN PERNAFASAN',
  'PENCERNAAN DAN HEPATOBILIAR': 'PENCERNAAN DAN HEPATOBILIER',
  'REHABILITASI MEDIS': 'REHABILITASI',
  'SYARAF - NEUROSCIENCE': 'SARAF/ NEUROSCIENCE',
  'TRAUMA DAN MULTIPLE TRAUMA': 'TRAUMA',
  'URONEFRO/GINJAL': 'URO NEFRO'
};
function normalizedService(value) {
  const name = text(value).toUpperCase().replace(/\s+/g, ' ');
  return SERVICE_ALIASES[name] || name;
}
function ensure(object, key, create) { return object[key] || (object[key] = create()); }
function createEntity(code, name, hclass, province, city, ownership) {
  return { code, name, class: hclass, province, city, ownership, total: ZERO(), severity: {}, services: {}, unclassified: ZERO() };
}
function ensureService(hospital, service, competency) {
  return ensure(hospital.services, service, () => ({ competency, total: ZERO(), severity: {}, unclassified: ZERO() }));
}
function getIndices(headers) { return Object.fromEntries(headers.map((name, i) => [name.toLowerCase().trim(), i])); }
function sumBasis(vector, cases, tariff, ptd) {
  if (!tariff) return false;
  const ri = ptd === '1';
  const af6 = Number.isFinite(tariff.afTh6) ? tariff.afTh6 : AF;
  const af10 = Number.isFinite(tariff.afTh10) ? tariff.afTh10 : AF;
  if (tariff.hasTariff) {
    vector[ri ? 13 : 14] += cases * tariff.cwRaw * af6;
    vector[ri ? 15 : 16] += cases * tariff.cwRaw * af10;
    vector[ri ? 17 : 18] += cases * tariff.cwAdj * af6;
    vector[ri ? 19 : 20] += cases * tariff.cwAdj * af10;
  }
  if (Number.isFinite(tariff.cwAwalRatePerNbr)) {
    vector[ri ? 21 : 22] += cases * tariff.cwAwalRatePerNbr;
    vector[ri ? 23 : 24] += cases * tariff.cwAwalRatePerNbr;
  } else if (Number.isFinite(tariff.cwAwal)) {
    vector[ri ? 21 : 22] += cases * tariff.cwAwal * af6;
    vector[ri ? 23 : 24] += cases * tariff.cwAwal * af10;
  }
  return Boolean(tariff.hasTariff || Number.isFinite(tariff.cwAwalRatePerNbr) || Number.isFinite(tariff.cwAwal));
}
function makeDataset(period, hospitals, services, rowCount, sourceFile, matchedCases, totalCases, malformedRows) {
  const regional = { total: ZERO(), severity: {}, unclassified: ZERO(), services: {} };
  const serviceSet = new Set(services);
  let unmatchedCases = 0;
  for (const h of hospitals.values()) {
    add(regional.total, h.total);
    add(regional.unclassified, h.unclassified);
    for (const [level, m] of Object.entries(h.severity)) add(ensure(regional.severity, level, ZERO), m);
    for (const [svc, s] of Object.entries(h.services)) {
      serviceSet.add(svc);
      const rs = ensure(regional.services, svc, () => ({ competency: 0, total: ZERO(), severity: {}, unclassified: ZERO() }));
      add(rs.total, s.total);
      add(rs.unclassified, s.unclassified || ZERO());
      for (const [level, m] of Object.entries(s.severity)) add(ensure(rs.severity, level, ZERO), m);
    }
  }
  return {
    meta: {
      sourceFile, periodName: period === 'jan_des' ? 'Januari–Desember 2025' : '15 Oktober 2025–14 Oktober 2026',
      spendingColumns: { inacbg: 'total_tarif', idrg: 'idrg_total_tarif_af_kris' },
      periodCode: period, sourceRows: rowCount, generatedAt: new Date().toISOString(),
      defaultTargetCode: hospitals.has('3372015') ? '3372015' : hospitals.keys().next().value,
      hospitalCount: hospitals.size, sourceServiceCount: serviceSet.size,
      unmatchedTariffCases: Math.max(0, totalCases - matchedCases), matchedTariffCases: matchedCases,
      totalCases, malformedRows, tariffFormula: 'Spending INA-CBG dari total_tarif; spending iDRG dari idrg_total_tarif_af_kris', cwAwalSource: 'data/idrg-tarif-master.json · Cost Weight', afFactorSource: 'data/idrg-tarif-master.json · Adj Faktor Utilisasi', afFallback: 1, nbrScenarioDefaults: NBR,
      competencySource: sourceFile,
      tariffScenarios: {
        cw_raw_nbr_af_a: { index: 9, label: 'Mirroring iDRG' },
        cw_adj_nbr_af_a: { index: 9, label: 'Mirroring iDRG' },
        cw_awal_nbr_af_a: { index: 9, label: 'Mirroring iDRG' }
      }
    },
    severityLabels: { 1: 'Dasar', 2: 'Madya', 3: 'Utama', 4: 'Paripurna' },
    services: [...serviceSet].sort(), regional, hospitals: [...hospitals.values()]
  };
}
function initialRates(dataset) {
  const visit = entity => {
    if (!entity || typeof entity !== 'object') return;
    for (const key of ['total', 'unclassified']) {
      const m = entity[key];
      if (Array.isArray(m) && m.length >= VECTOR_LENGTH) {
        m[9] = m[2] || 0;
      }
    }
    if (entity.severity) for (const m of Object.values(entity.severity)) if (Array.isArray(m) && m.length >= VECTOR_LENGTH) {
      m[9] = m[2] || 0;
    }
    if (entity.services) for (const s of Object.values(entity.services)) visit(s);
  };
  visit(dataset.regional);
  for (const h of dataset.hospitals) visit(h);
}
function loadAfMap() {
  const map = new Map();
  for (const [drg, row] of Object.entries(TARIFF_MASTER.byCode || {})) {
    const ptd = text(row.ptd);
    const nbrRef = number(row.nbr);
    const tariffRef = number(row.tariff);
    const afUtilisasi = Number.isFinite(Number(row.afUtilisasi)) ? Number(row.afUtilisasi) : AF;
    if (!ptd || !drg) continue;
    map.set(`${ptd}:${drg}`, {
      cwAwal: Number.isFinite(Number(row.cw)) ? Number(row.cw) : null,
      afTh6: afUtilisasi,
      afTh10: afUtilisasi,
      afUtilisasi,
      nbrRef,
      tariffRef,
      cwAwalRatePerNbr: nbrRef > 0 && tariffRef > 0 ? tariffRef / nbrRef : null
    });
  }
  return map;
}
function loadTariffMap(afMap) {
  const lines = fs.readFileSync(path.join(__dirname, 'data', 'spending-tariffs.tsv'), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/);
  const map = new Map();
  for (const line of lines.slice(1)) {
    const r = line.split('\t');
    if (r.length < 11) continue;
    const ptd = text(r[0]), drg = text(r[3]);
    if (!ptd || !drg) continue;
    const cwRaw = parseIndonesian(r[7]);
    const cwAdjusted = parseIndonesian(r[9]);
    const key = `${ptd}:${drg}`;
    const af = afMap.get(key) || { afTh6: AF, afTh10: AF, afUtilisasi: AF, cwAwal: cwRaw };
    map.set(key, { ...af, cwRaw, cwAdj: cwRaw * cwAdjusted, cwAwal: Number.isFinite(af.cwAwal) ? af.cwAwal : cwRaw, hasTariff: true, afTagged: afMap.has(key) });
  }
  for (const [key, af] of afMap) {
    if (map.has(key)) continue;
    map.set(key, { ...af, cwRaw: 0, cwAdj: 0, cwAwal: Number.isFinite(af.cwAwal) ? af.cwAwal : 0, hasTariff: false, afTagged: true });
  }
  return map;
}
function loadCompetencyMap() {
  const source = JSON.parse(fs.readFileSync(COMPETENCY_PATH, 'utf8'));
  return { source: source.source, asOf: source.asOf, hospitals: source.hospitals || {} };
}
async function processCsv(period, file, tariffMap, idrgService, competencyData) {
  if (!fs.existsSync(file)) throw new Error(`Input tidak ditemukan: ${file}`);
  const hospitals = new Map(), services = new Set(), scatterServices = new Map(), idrgTariffs = new Map();
  let header = null, indices = null, rows = 0, malformedRows = 0, totalCases = 0, matchedCases = 0, afTaggedCases = 0, afFallbackCases = 0, competencyFallbackRows = 0, competencyFallbackCases = 0, skipNoCode = 0;
  const fileStream = fs.createReadStream(file, { highWaterMark: 1024 * 1024 });
  const inputStream = file.toLowerCase().endsWith('.gz') ? fileStream.pipe(zlib.createGunzip()) : fileStream;
  inputStream.setEncoding('utf8');
  const rl = readline.createInterface({ input: inputStream, crlfDelay: Infinity });
  let pendingRecord = '';
  for await (const line of rl) {
    if (!header) { header = parseCsvLine(line).map(v => v.replace(/^\uFEFF/, '').trim()); indices = getIndices(header); continue; }
    const record = pendingRecord ? `${pendingRecord}\n${line}` : line;
    if (hasUnclosedCsvQuote(record)) { pendingRecord = record; continue; }
    pendingRecord = '';
    if (!record.trim()) continue;
    rows++;
    const r = parseCsvLine(record);
    if (r.length !== header.length) { malformedRows++; continue; }
    const get = name => r[indices[name] ?? -1] ?? '';
    const code = text(get('kode_rs'));
    const drg = text(get('code') || get('idrg_code_1370') || get('drg_final'));
    const ptd = text(get('ptd'));
    const cases = number(get('jml_kasus'));
    if (!code || !cases) { skipNoCode++; continue; }
    const groupCandidates = [get('kelompok_idrg'), get('kelompok_icd')].map(value => normalizedService(value));
    const mappedService = idrgService.get(drg) || groupCandidates.find(value => value && value !== 'BELUM MAPPING') || 'BELUM MAPPING';
    const svc = normalizedService(mappedService);
    if (!svc) { skipNoCode++; continue; }
    const tariff = tariffMap.get(`${ptd}:${drg}`);
    if (tariff) {
      if (tariff.afTagged) afTaggedCases += cases;
      else afFallbackCases += cases;
    }
    const vec = ZERO();
    vec[0] = cases;
    vec[1] = number(get('total_tarif') || get('total_tarif_inacbg') || get('inacbg_total_tarif'));
    if (get('idrg_total_tarif_af_kris')) vec[2] = number(get('idrg_total_tarif_af_kris'));
    if (period === 'jan_des') {
      // Keep the existing 2025 iDRG series available for exports that still use them.
      if (!get('idrg_total_tarif_af_kris')) vec[2] = number(get('idrg_total_tarif_1370_dengan_af_afreg_afkep'));
      vec[3] = number(get('idrg_total_tarif_1370_dengan_af_afreg'));
      vec[4] = number(get('idrg_total_tarif_1370_dengan_af'));
      vec[5] = number(get('idrg_total_tarif_1370_tanpa_af'));
      vec[6] = number(get('idrg_total_tarif_1370_dengan_af_afreg_afkep_juknistopup'));
      vec[7] = number(get('idrg_total_tarif_1363_dengan_af_afreg_afkep'));
      vec[8] = number(get('idrg_total_tarif_1363_dengan_af'));
    }
    if (sumBasis(vec, cases, tariff, ptd)) matchedCases += cases;
    totalCases += cases;
    services.add(svc);
    const ownershipRaw = text(get('kepemilikan_rs') || get('pemilik_rs') || get('PEMILIK') || get('pemilik_faskes')).toUpperCase();
    const ownership = ['P', 'PEMERINTAH'].includes(ownershipRaw) ? 'PEMERINTAH' : ['S', 'SWASTA'].includes(ownershipRaw) ? 'SWASTA' : ownershipRaw;
    const hospitalClass = text(get('kelas_rs') || get('kelas_faskes')).toUpperCase();
    const rawatClass = text(get('kelas_rawat_merg') || get('kelas_rawat')).toUpperCase();
    const region = text(get('regional_2023') || get('reg_rs')).toUpperCase();
    const description = text(get('desc_idrg') || get('desc_code') || get('deskripsi_inacbg') || get('desc_inacbg'));
    if (drg) {
      if (!idrgTariffs.has(drg)) idrgTariffs.set(drg, { description, ptd, tariff: tariff?.tariffRef || 0, cwAwal: tariff?.cwAwal || 0, afUtilisasi: tariff?.afUtilisasi ?? AF });
      let byService = scatterServices.get(svc);
      if (!byService) { byService = new Map(); scatterServices.set(svc, byService); }
      const scatterKey = [drg, ownership, hospitalClass, rawatClass, region].join('\u001f');
      let segment = byService.get(scatterKey);
      if (!segment) {
        segment = [drg, description, ownership, hospitalClass, rawatClass, region, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        segment[18] = 0;
        byService.set(scatterKey, segment);
      }
      segment[6] += cases;
      segment[7] += number(get('total_tarif') || get('total_tarif_inacbg') || get('inacbg_total_tarif'));
      segment[18] += number(get('idrg_total_tarif_af_kris') || get('idrg_total_tarif_1370_dengan_af_afreg_afkep'));
      if (tariff) {
        const nbrType = ptd === '1' ? 'RI' : 'RJ';
        const af6 = Number.isFinite(tariff.afTh6) ? tariff.afTh6 : AF;
        const af10 = Number.isFinite(tariff.afTh10) ? tariff.afTh10 : AF;
        const rawAf6 = cases * tariff.cwRaw * af6;
        const rawAf10 = cases * tariff.cwRaw * af10;
        const adjustedAf6 = cases * tariff.cwAdj * af6;
        const adjustedAf10 = cases * tariff.cwAdj * af10;
        segment[11] += adjustedAf6;
        segment[13] += rawAf6;
        segment[14] += rawAf10;
        segment[15] += adjustedAf10;
        const cwAwalBase = cases * (Number.isFinite(tariff.cwAwalRatePerNbr) ? tariff.cwAwalRatePerNbr : tariff.cwAwal * af6);
        segment[16] += cwAwalBase;
        segment[17] += cwAwalBase;
      }
      segment[9] += number(get('idrg_total_tarif_af_kris') || get('idrg_total_tarif_1370_dengan_af_afreg_afkep'));
    }
    let h = hospitals.get(code);
    if (!h) {
      h = createEntity(code, text(get('nama_rs')), text(get('kelas_faskes') || get('kelas_rs')), text(get('propinsi') || get('provinsi_rs')), text(get('kabupaten') || get('kabupaten_rs')), text(get('PEMILIK') || get('pemilik_rs') || get('kepemilikan_rs') || get('pemilik_faskes')));
      hospitals.set(code, h);
    }
    const competencyValue = competencyData.hospitals[code]?.[svc];
    const hasCompetency = competencyValue !== undefined && competencyValue !== null && competencyValue !== '';
    const competency = hasCompetency ? parseLevel(competencyValue) : 0;
    if (!hasCompetency) { competencyFallbackRows++; competencyFallbackCases += cases; }
    const severity = parseLevel(get('klaim_kompetensi'));
    const serviceEntity = ensureService(h, svc, competency);
    serviceEntity.competency = competency || serviceEntity.competency || 0;
    add(h.total, vec);
    add(serviceEntity.total, vec);
    if (severity) {
      add(ensure(h.severity, String(severity), ZERO), vec);
      add(ensure(serviceEntity.severity, String(severity), ZERO), vec);
    } else {
      add(h.unclassified, vec);
      add(serviceEntity.unclassified, vec);
    }
    if (rows % 1000000 === 0) console.log(`${period}: ${rows.toLocaleString('id-ID')} baris terbaca`);
  }
  if (!header) throw new Error(`CSV kosong: ${file}`);
  if (pendingRecord) malformedRows++;
  if (malformedRows > 0) throw new Error(`${path.basename(file)} memiliki ${malformedRows.toLocaleString('id-ID')} baris dengan jumlah kolom tidak sesuai (${header.length} kolom wajib); data tidak diterbitkan.`);
  const dataset = makeDataset(period, hospitals, services, rows, path.basename(file), matchedCases, totalCases, malformedRows);
  dataset.meta.skippedRows = skipNoCode;
  dataset.meta.afTaggedCases = afTaggedCases;
  dataset.meta.afFallbackCases = afFallbackCases;
  dataset.meta.competencySource = competencyData.source;
  dataset.meta.competencyAsOf = competencyData.asOf;
  dataset.meta.competencyFallback = 'Tidak Kompeten';
  dataset.meta.competencyFallbackRows = competencyFallbackRows;
  dataset.meta.competencyFallbackCases = competencyFallbackCases;
  dataset.scatterServices = Object.fromEntries([...scatterServices].map(([service, groups]) => [service, [...groups.values()]]));
  dataset.idrgTariffs = Object.fromEntries(idrgTariffs);
  initialRates(dataset);
  console.log(JSON.stringify({ period, source: path.basename(file), columns: header.length, rows, hospitals: hospitals.size, services: services.size, totalCases, matchedCases, afTaggedCases, afFallbackCases, competencyFallbackRows, competencyFallbackCases, malformedRows, skippedRows: skipNoCode }));
  return dataset;
}
async function main() {
  const mapScript = fs.readFileSync(path.join(__dirname, 'js', 'idrg-map-data.js'), 'utf8');
  const sandbox = { window: {} };
  require('vm').runInNewContext(mapScript, sandbox, { timeout: 120000 });
  const idrgService = new Map();
  for (const [service, codes] of Object.entries(sandbox.window.idrgMapData.services || {})) for (const item of codes) idrgService.set(text(item.idrg), service);
  const afMap = loadAfMap();
  const tariffMap = loadTariffMap(afMap);
  const competencyData = loadCompetencyMap();
  let datasets = {};
  if (ONLY_PERIOD) {
    if (!['jan_des', 'okt_oct'].includes(ONLY_PERIOD)) throw new Error(`Periode tidak dikenal: ${ONLY_PERIOD}`);
    datasets = JSON.parse(zlib.gunzipSync(fs.readFileSync(OUTPUT)).toString('utf8'));
    datasets[ONLY_PERIOD] = await processCsv(ONLY_PERIOD, INPUTS[ONLY_PERIOD], tariffMap, idrgService, competencyData);
  } else {
    for (const period of ['jan_des', 'okt_oct']) datasets[period] = await processCsv(period, INPUTS[period], tariffMap, idrgService, competencyData);
  }
  const payload = JSON.stringify(datasets);
  await new Promise((resolve, reject) => {
    const gzip = zlib.createGzip({ level: 9 });
    const tempOutput = `${OUTPUT}.tmp`;
    const output = fs.createWriteStream(tempOutput);
    gzip.on('error', reject); output.on('error', reject); output.on('finish', resolve);
    gzip.pipe(output); gzip.end(payload);
    output.on('finish', () => fs.renameSync(tempOutput, OUTPUT));
  });
  console.log(JSON.stringify({ output: OUTPUT, compressedBytes: fs.statSync(OUTPUT).size, uncompressedBytes: Buffer.byteLength(payload), nbrScenarios: NBR }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
