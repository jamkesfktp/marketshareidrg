/* Analisis Market Share Lokus Piloting iDRG - UI, slide, peta, ekspor Excel & PPTX DOM */
(function () {
  "use strict";
  const D = window.pilotingData;
  const C = window.PilotingCore;
  const LV = C.LEVEL_NAMES;
  const LV_SHORT = ["TK", "D", "M", "U", "P"];
  const PERIOD = "15 Okt 2025 - 14 Okt 2026";
  const TARIF_IDRG = "iDRG 1363 + AF";
  const MATRIX_ROWS = 26;
  const MARKET_SHARE_ROWS = 14;
  const SIMULASI_ROWS = 12;
  const REKAP_LAYANAN_ROWS = 12;
  const REKAP_KOMP_ROWS = 12;
  const DETAIL_FIRST_ROWS = 16;
  const DETAIL_NEXT_ROWS = 26;

  const state = {
    mode: localStorage.getItem("pilot_mode") || "exec",
    scenario: "baseline",
    view: "exec-cover",
    service: {},
    simHospital: {},
    detailPage: {},
  };
  let R = null; // hasil computeAll aktif
  let W = null; // cache perbandingan baseline + what-if
  let VIEWS = [];
  let navNeedsRender = true;

  // ---------- format ----------
  const nf0 = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
  const nf2 = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fN = (v) => nf0.format(Math.round(Number(v) || 0));
  const fP = (v, d = 2) => (Number.isFinite(v) ? new Intl.NumberFormat("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d }).format(v * 100) + "%" : "–");
  const fRp = (v) => {
    const n = Number(v) || 0, a = Math.abs(n), s = n < 0 ? "-" : "";
    if (a >= 1e12) return `${s}Rp ${nf2.format(a / 1e12)} T`;
    if (a >= 1e9) return `${s}Rp ${nf2.format(a / 1e9)} M`;
    if (a >= 1e6) return `${s}Rp ${nf2.format(a / 1e6)} Jt`;
    return `${s}Rp ${fN(a)}`;
  };
  const fM = (v) => nf2.format((Number(v) || 0) / 1e9); // miliar
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ratio = (a, b) => (b ? a / b : 0);
  const chip = (lv) => (lv === null || lv === undefined ? `<span class="lvl-chip lvna">–</span>` : `<span class="lvl-chip lv${lv}">${LV_SHORT[lv]}</span>`);
  const delta = (ina, idrg, dec = 2) => {
    if (!ina) {
      return idrg > 0
        ? { d: idrg, p: null, cls: "pos", txt: "▲ Baru" }
        : { d: 0, p: 0, cls: "", txt: "–" };
    }
    const d = idrg - ina, p = d / ina;
    const arrow = d > 0 ? "▲ +" : d < 0 ? "▼ −" : "";
    return { d, p, cls: d >= 0 ? "pos" : "neg", txt: `${arrow}${fP(Math.abs(p), dec)}` };
  };
  const signedPctArrow = (v, dec = 1) => `${v > 0 ? "▲ +" : v < 0 ? "▼ −" : ""}${fP(Math.abs(v), dec)}`;
  const fNegArrow = (v, fmt = fN) => (v > 0 ? `▼ −${fmt(v)}` : "0");
  const fPosArrow = (v, fmt = fN) => (v > 0 ? `▲ +${fmt(v)}` : "0");
  const signedNumArrow = (v) => (v > 0 ? `▲ +${fN(v)}` : v < 0 ? `▼ −${fN(Math.abs(v))}` : "0");
  const signedMArrow = (v) => (Math.abs(v) < 5e6 ? "0,00" : v > 0 ? `▲ +${fM(v)}` : `▼ −${fM(Math.abs(v))}`);
  const shortName = (s, n = 34) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

  // ---------- compute ----------
  function recompute() {
    if (!W) {
      W = C.computeWhatIfComparison(D);
      W.byId = Object.fromEntries(W.byLocus.map((x) => [x.locus.id, x]));
    }
    R = state.scenario === "top_rs_top3" ? W.top3 : state.scenario === "top_rs_gap" ? W.allGap : W.base;
    R.byId = Object.fromEntries(R.loci.map((r) => [r.locus.id, r]));
    D.loci.forEach((l) => {
      if (state.service[l.id] === undefined) {
        const top = [...R.byId[l.id].services].sort((a, b) => b.total.cases - a.total.cases)[0];
        state.service[l.id] = top ? top.index : 0;
      }
    });
    buildViews();
  }

  function buildViews() {
    navNeedsRender = true;
    if (state.mode === "exec") {
      const layananPages = Math.max(1, Math.ceil(D.services.length / REKAP_LAYANAN_ROWS));
      const kompetensiPages = Math.max(1, Math.ceil(D.services.length / REKAP_KOMP_ROWS));
      const totalSlides = 7 + layananPages + kompetensiPages + (R.loci.length * 2);
      const grp = `Paparan Pimpinan (${totalSlides} Slide)`;
      let slideNo = 1;
      VIEWS = [];
      const addExecView = ({ id, label, render }) => VIEWS.push({ id, group: grp, label: `${slideNo++}. ${label}`, render });
      addExecView({ id: "exec-cover", label: "Peta Regional 4 Lokus Piloting", render: renderExecCover });
      addExecView({ id: "exec-kesimpulan", label: "Kesimpulan 4 Lokus: Kasus Eksisting vs RBKP & iDRG", render: renderExecKesimpulan });
      for (let p = 0; p < layananPages; p++) addExecView({ id: `exec-kasus-layanan-${p + 1}`, label: `Kasus Regional per Layanan (${p + 1}/${layananPages})`, render: () => renderRekapLayanan(p, layananPages) });
      for (let p = 0; p < kompetensiPages; p++) addExecView({ id: `exec-kompetensi-${p + 1}`, label: `Sebaran Kompetensi RS per Layanan (${p + 1}/${kompetensiPages})`, render: () => renderRekapKomposisi(p, kompetensiPages) });
      addExecView({ id: "exec-agregat", label: "Rekap Simulasi RBKP 4 Lokus", render: renderExecAgregat });
      addExecView({ id: "exec-skema", label: "Skema Simulasi RBKP", render: renderExecSkema });
      R.loci.forEach((r) => {
        addExecView({ id: `exec-${r.locus.id}`, label: `Scorecard: ${r.locus.label}`, render: () => renderExecLocus(r) });
        addExecView({ id: `exec-kesimpulan-${r.locus.id}`, label: `Kesimpulan ${r.locus.label}: Kasus Eksisting vs RBKP & iDRG`, render: () => renderKesimpulan(r) });
      });
      addExecView({ id: "exec-sorotan", label: "Gap Kompetensi & RS Kunci", render: renderExecSorotan });
      addExecView({ id: "exec-pemisahan", label: "Dampak RI/RJ & Kepemilikan", render: renderExecPemisahan });
      addExecView({ id: "exec-whatif", label: "Simulasi What-If RS Rujukan", render: renderExecWhatIf });
      if (!VIEWS.find((v) => v.id === state.view)) state.view = "exec-cover";
      return;
    }

    VIEWS = [{ id: "cover", group: "Ringkasan", label: "Peta 4 Lokus Piloting", render: renderCover }];
    const layananPages = Math.max(1, Math.ceil(D.services.length / REKAP_LAYANAN_ROWS));
    for (let p = 0; p < layananPages; p++) VIEWS.push({ id: `kasus-layanan-${p + 1}`, group: "Ringkasan", label: `Kasus Regional per Layanan 4 Lokus (${p + 1}/${layananPages})`, render: () => renderRekapLayanan(p, layananPages) });
    const rekapKomposisiPages = Math.max(1, Math.ceil(D.services.length / REKAP_KOMP_ROWS));
    for (let p = 0; p < rekapKomposisiPages; p++) VIEWS.push({ id: `rekap-komposisi-${p + 1}`, group: "Ringkasan", label: `Sebaran Kompetensi RS per Layanan (${p + 1}/${rekapKomposisiPages})`, render: () => renderRekapKomposisi(p, rekapKomposisiPages) });
    VIEWS.push({ id: "rekap", group: "Ringkasan", label: "Rekap Simulasi RBKP 4 Lokus", render: renderRekap });
    R.loci.forEach((r) => {
      const g = r.locus.label;
      const id = r.locus.id;
      VIEWS.push({ id: `${id}-profil`, group: g, label: "Profil & Kasus Regional", render: () => renderProfil(r) });
      VIEWS.push({ id: `${id}-kesimpulan`, group: g, label: "Kesimpulan: Kasus Eksisting vs RBKP & iDRG", render: () => renderKesimpulan(r) });
      VIEWS.push({ id: `${id}-layanan`, group: g, label: "Kasus per 24 Layanan", render: () => renderLayanan(r) });
      VIEWS.push({ id: `${id}-komposisi`, group: g, label: "Komposisi Kompetensi RS", render: () => renderKomposisi(r) });
      const pages = Math.max(1, Math.ceil(r.hospitals.length / MATRIX_ROWS));
      for (let p = 0; p < pages; p++) VIEWS.push({ id: `${id}-matriks-${p + 1}`, group: g, label: `Matriks RS × Layanan${pages > 1 ? ` (${p + 1}/${pages})` : ""}`, render: () => renderMatriks(r, p, pages) });
      const simulasiPages = Math.max(1, Math.ceil(r.services.length / SIMULASI_ROWS));
      for (let p = 0; p < simulasiPages; p++) VIEWS.push({ id: `${id}-simulasi-${p + 1}`, group: g, label: `Simulasi 24 Layanan${simulasiPages > 1 ? ` (${p + 1}/${simulasiPages})` : ""}`, render: () => renderSimulasi(r, p, simulasiPages), simulasi: true, locus: id });
      const marketPages = Math.max(1, Math.ceil(r.hospitals.length / MARKET_SHARE_ROWS));
      for (let p = 0; p < marketPages; p++) VIEWS.push({ id: `${id}-marketshare-${p + 1}`, group: g, label: `Simulasi RBKP per RS${marketPages > 1 ? ` (${p + 1}/${marketPages})` : ""}`, render: () => renderMarketShareRS(r, p, marketPages) });
      VIEWS.push({ id: `${id}-detail`, group: g, label: "Simulasi per Layanan", render: () => renderDetail(r), service: true, locus: id });
      const pengurangPages = Math.max(1, Math.ceil(r.services.length / SIMULASI_ROWS));
      for (let p = 0; p < pengurangPages; p++) VIEWS.push({ id: `${id}-pengurang-${p + 1}`, group: g, label: `Pergeseran 4 Tingkat RBKP${pengurangPages > 1 ? ` (${p + 1}/${pengurangPages})` : ""}`, render: () => renderPengurang(r, p, pengurangPages) });
      VIEWS.push({ id: `${id}-sebab-pengurang`, group: g, label: "Rincian Penyebab Pengurang", render: () => renderSebabPengurang(r) });
      VIEWS.push({ id: `${id}-kapasitas`, group: g, label: "Lonjakan & Dampak RS (Bagi Rata)", render: () => renderKapasitas(r) });
      VIEWS.push({ id: `${id}-pemisahan`, group: g, label: "Dampak RI vs RJ & Kepemilikan", render: () => renderLocusPemisahan(r) });
      VIEWS.push({ id: `${id}-whatif`, group: g, label: "Simulasi What-If RS Rujukan", render: () => renderLocusWhatIf(r) });
    });
    if (!VIEWS.find((v) => v.id === state.view)) state.view = "cover";
  }

  // ---------- slide frame ----------
  function frame(title, locusLabel, body, note = "") {
    const scenTag = state.scenario !== "baseline"
      ? `<span style="display:inline-block;margin-left:10px;padding:2px 10px;border-radius:999px;background:#fef3c7;color:#92400e;font-size:12px;font-weight:800;vertical-align:middle;">${esc(R.scenarioLabel)}</span>`
      : "";
    return `<section class="pslide">
      <header class="ps-head"><h1>${esc(title)}${locusLabel ? ` - <span>${esc(locusLabel)}</span>` : ""}${scenTag}</h1>
        <div class="ps-badge">Data Uji Coba iDRG<br><b>periode ${PERIOD}</b></div></header>
      <div class="ps-body">${body}</div>
      <footer class="ps-foot"><div class="ps-note">${note}</div><img src="img/logo-kemenkes.png" alt="Kemenkes"></footer>
    </section>`;
  }
  const unmappedNote = (r) => {
    const notes = [];
    if (r.locus.defaultedDasar) notes.push(`${fN(r.locus.defaultedDasar)} kasus tanpa mapping kompetensi awal diklasifikasikan sebagai Dasar`);
    return notes.length ? `*${notes.join("; ")}. ` : "";
  };
  const tarifNote = `Spending INA-CBG = total tarif INA-CBG; spending iDRG = ${TARIF_IDRG}.`;

  // ---------- map ----------
  let svgCache = null;
  const mapSvgCache = new Map();
  async function getSvg() {
    if (!svgCache) svgCache = await fetch("assets/indonesia.svg").then((r) => r.text());
    return svgCache;
  }
  const proj = (lat, lng) => [-3978.87 + 41.9285 * lng - 0.3724 * lat, 382.17 + 0.3414 * lng - 43.38 * lat];
  const CLS_COLOR = { A: "#dc2626", B: "#ea580c", C: "#0284c7", D: "#16a34a" };

  async function drawMap(box) {
    const mode = box.dataset.map;
    const aspect = Math.round((box.clientWidth / (box.clientHeight || 1)) * 100) / 100;
    const cacheKey = `${mode}:${aspect}`;
    const cachedSvg = mapSvgCache.get(cacheKey);
    if (cachedSvg) {
      box.replaceChildren(cachedSvg.cloneNode(true));
      return;
    }
    const text = await getSvg();
    box.insertAdjacentHTML("afterbegin", text.replace(/<\?xml[^>]*>|<!DOCTYPE[^>]*>/g, ""));
    const svg = box.querySelector("svg");
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    svg.removeAttribute("width"); svg.removeAttribute("height");
    svg.querySelectorAll("#Lautan rect").forEach((el) => el.setAttribute("style", "fill:#eef2f6;stroke:none;"));
    svg.querySelectorAll("#Outsider path").forEach((el) => el.setAttribute("style", "fill:#e2e8f0;stroke:#ffffff;stroke-width:1;"));
    svg.querySelectorAll("#Indonesia-Map path, #Indonesia-Map polygon").forEach((el) => el.setAttribute("style", "fill:#d4dbe3;stroke:#ffffff;stroke-width:1.2;"));
    const ns = "http://www.w3.org/2000/svg";
    const g = document.createElementNS(ns, "g");
    svg.appendChild(g);
    const W = box.clientWidth || 600, H = box.clientHeight || 600;
    const mk = (tag, attrs) => { const e = document.createElementNS(ns, tag); Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); g.appendChild(e); return e; };

    if (mode === "all") {
      D.loci.forEach((l) => svg.querySelectorAll(`[id="${l.svgGroup}"] path, [id="${l.svgGroup}"] polygon`).forEach((el) => el.setAttribute("style", "fill:#8fd3fb;stroke:#ffffff;stroke-width:1.2;")));
      svg.setAttribute("viewBox", "0 40 2021 882");
      D.loci.forEach((l, i) => {
        const [x, y] = proj(l.lat, l.lng);
        const r = R.byId[l.id];
        mk("circle", { cx: x, cy: y, r: 15, fill: "#c40d14", stroke: "#fff", "stroke-width": 4.5 });
        mk("circle", { cx: x, cy: y, r: 5, fill: "#fff" });
        const off = [[-165, -88], [38, -94], [-255, 36], [38, 48]][i];
        mk("line", { x1: x, y1: y, x2: x + off[0] + 115, y2: y + off[1] + 27, stroke: "#c40d14", "stroke-width": 2.4 });
        mk("rect", { x: x + off[0], y: y + off[1], width: 230, height: 54, rx: 10, fill: "#ffffff", stroke: "#17b3a9", "stroke-width": 2.6 });
        const t1 = mk("text", { x: x + off[0] + 115, y: y + off[1] + 22, "text-anchor": "middle", "font-size": 18, "font-weight": 800, fill: "#0f766e", "font-family": "Century Gothic" });
        t1.textContent = l.label;
        const t2 = mk("text", { x: x + off[0] + 115, y: y + off[1] + 42, "text-anchor": "middle", "font-size": 14.5, "font-weight": 700, fill: "#334155", "font-family": "Century Gothic" });
        t2.textContent = `${r.hospitals.length} RS · ${fN(r.totals.cases)} kasus`;
      });
      mapSvgCache.set(cacheKey, svg.cloneNode(true));
      return;
    }
    const r = R.byId[mode];
    const l = r.locus;
    svg.querySelectorAll(`[id="${l.svgGroup}"] path, [id="${l.svgGroup}"] polygon`).forEach((el) => el.setAttribute("style", "fill:#8fd3fb;stroke:#ffffff;stroke-width:1;"));
    const [cx, cy] = proj(l.lat, l.lng);
    const vw = 230, vh = vw * H / W;
    svg.setAttribute("viewBox", `${cx - vw / 2} ${cy - vh / 2} ${vw} ${vh}`);
    // RS diletakkan melingkar (ilustratif) di sekitar titik kota; urut volume kasus
    const hs = r.hospitals;
    const golden = Math.PI * (3 - Math.sqrt(5));
    mk("circle", { cx, cy, r: 30, fill: "rgba(23,179,169,.12)", stroke: "#17b3a9", "stroke-width": 0.8, "stroke-dasharray": "2 2" });
    hs.forEach((h, i) => {
      const rad = 3.2 * Math.sqrt(i + 0.6);
      const a = i * golden;
      const x = cx + rad * Math.cos(a), y = cy + rad * Math.sin(a);
      const size = 1.4 + 3.2 * Math.sqrt(h.all.cases / (hs[0].all.cases || 1));
      const c = mk("circle", { cx: x, cy: y, r: size, fill: CLS_COLOR[h.cls] || "#64748b", stroke: "#fff", "stroke-width": 0.5, opacity: 0.92 });
      const t = document.createElementNS(ns, "title"); t.textContent = `${h.name} (Kelas ${h.cls}) · ${fN(h.all.cases)} kasus`; c.appendChild(t);
    });
    const lbl = mk("text", { x: cx, y: cy - 36, "text-anchor": "middle", "font-size": 9, "font-weight": 800, fill: "#0f766e", "font-family": "Century Gothic", stroke: "#fff", "stroke-width": 2.2, "paint-order": "stroke" });
    lbl.textContent = l.label.toUpperCase();
    mapSvgCache.set(cacheKey, svg.cloneNode(true));
  }
  function mapsIn(root) { return Promise.all([...root.querySelectorAll(".map-box[data-map]")].map((b) => drawMap(b).catch((e) => console.error(e)))); }

  // ---------- slides ----------
  function renderCover() {
    const cards = R.loci.map((r) => {
      const dl = delta(r.totals.ina, r.totals.idrg);
      return `<div class="locus-card"><h3>${esc(r.locus.label)}</h3>
        <div class="row"><span>RS aktif</span><b>${fN(r.hospitals.length)}</b></div>
        <div class="row"><span>Total kasus</span><b>${fN(r.totals.cases)}</b></div>
        <div class="row"><span>Spending INA-CBG</span><b>${fRp(r.totals.ina)}</b></div>
        <div class="row"><span>Spending iDRG</span><b>${fRp(r.totals.idrg)}</b></div>
        <div class="row"><span>Selisih iDRG vs INA-CBG</span><b class="${dl.cls === "neg" ? "neg" : ""}" style="color:${dl.d >= 0 ? "#15803d" : "#b91c1c"}">${dl.txt}</b></div>
      </div>`;
    }).join("");
    const dl = delta(R.totals.ina, R.totals.idrg);
    const body = `
      <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(320px,28%);gap:16px;flex:1;min-height:0;">
        <div style="display:flex;flex-direction:column;gap:10px;min-height:0;">
          <div class="map-box" data-map="all" style="flex:1;"></div>
          <div class="kpi-row" style="grid-template-columns:repeat(4,1fr);">
            <div class="kpi teal"><div class="k-lbl">RS aktif 4 lokus</div><div class="k-val">${fN(R.rsCount)}</div><div class="k-sub">RS</div></div>
            <div class="kpi"><div class="k-lbl">Total kasus</div><div class="k-val">${fN(R.totals.cases)}</div><div class="k-sub">15 Okt 2025 – 14 Okt 2026</div></div>
            <div class="kpi orange"><div class="k-lbl">Spending INA-CBG</div><div class="k-val">${fRp(R.totals.ina)}</div><div class="k-sub">tarif INA-CBG eksisting</div></div>
            <div class="kpi blue"><div class="k-lbl">Spending iDRG</div><div class="k-val">${fRp(R.totals.idrg)}</div><div class="k-sub">${dl.txt} terhadap INA-CBG</div></div>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;">${cards}</div>
      </div>`;
    return frame("Kasus Eksisting Lokus Piloting iDRG", "", body, `Lokus: Kota Bandung, Kota Makassar, Kab. Muara Enim, Kab. Tulungagung. ${tarifNote}`);
  }

  function renderProfil(r) {
    const totalMapped = r.mapped.cases;
    const lvRows = [1, 2, 3, 4].map((l) => ({ l, ...r.byLevel[l] }));
    const dom = [...lvRows].sort((a, b) => b.cases - a.cases)[0];
    const top = r.hospitals.slice(0, 5);
    const top5 = top.reduce((a, h) => a + h.all.cases, 0);
    const dl = delta(r.totals.ina, r.totals.idrg);
    const cc = r.classCounts;
    const body = `
      <div style="display:grid;grid-template-columns:minmax(380px,38%) minmax(0,1fr);gap:22px;flex:1;min-height:0;">
        <div style="display:flex;flex-direction:column;min-height:0;">
          <div class="map-box" data-map="${r.locus.id}" style="flex:1;min-height:0;">
            <div class="map-legend"><span><i style="background:#dc2626"></i>Kelas A</span><span><i style="background:#ea580c"></i>Kelas B</span><span><i style="background:#0284c7"></i>Kelas C</span><span><i style="background:#16a34a"></i>Kelas D / Klinik</span><span class="muted" style="font-weight:600">Ukuran titik = volume kasus (posisi ilustratif)</span></div>
          </div>
          <div class="map-caption">Regional wilayah ${esc(r.locus.label)} · Prov. ${esc(r.locus.province.replace(/\b\w/g, (c) => c).toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()))}</div>
        </div>
        <div style="display:flex;flex-direction:column;gap:12px;min-height:0;">
          <div class="card grey" style="padding:12px 18px;display:grid;grid-template-columns:1fr 290px;gap:12px;">
            <div>
              <div style="font-size:30px;font-weight:800;color:#555;">Sebaran RS AKTIF: ${fN(r.hospitals.length)}</div>
              <div style="font-size:30px;font-weight:800;color:#0f8f86;">A: ${cc.A} &nbsp;| B: ${cc.B} &nbsp;| C: ${cc.C} &nbsp;| D: ${cc.D}</div>
              <table style="margin-top:8px;font-size:17px;font-weight:700;color:#555;border-collapse:collapse;">
                <tr><td style="padding:1px 16px 1px 0;">TOTAL KASUS REGIONAL</td><td>: ${fN(r.totals.cases)} Kasus</td></tr>
                <tr><td style="padding:1px 16px 1px 0;">SPENDING INA-CBG REGIONAL</td><td>: ${fRp(r.totals.ina)}</td></tr>
                <tr><td style="padding:1px 16px 1px 0;">SPENDING iDRG REGIONAL</td><td>: ${fRp(r.totals.idrg)}</td></tr>
              </table>
            </div>
            <div class="kpi-row" style="grid-template-columns:1fr 1fr;gap:6px;align-content:center;">
              <div class="kpi teal" style="padding:6px 9px;"><div class="k-lbl">Rawat Jalan</div><div class="k-val" style="font-size:17px;">${fN(r.rj.cases)}</div><div class="k-sub" style="font-size:11px;">${fRp(r.rj.idrg)}</div></div>
              <div class="kpi orange" style="padding:6px 9px;"><div class="k-lbl">Rawat Inap</div><div class="k-val" style="font-size:17px;">${fN(r.ri.cases)}</div><div class="k-sub" style="font-size:11px;">${fRp(r.ri.idrg)}</div></div>
              <div class="kpi ${dl.d >= 0 ? "green" : "red"}" style="grid-column:1 / -1;padding:7px 10px;"><div class="k-lbl">Persentase Selisih iDRG vs INA-CBG</div><div class="k-val" style="font-size:21px;color:${dl.d >= 0 ? "#15803d" : "#b91c1c"};">${dl.txt}</div><div class="k-sub">${dl.d >= 0 ? "▲ +" : "▼ −"}${fRp(Math.abs(dl.d))} terhadap INA-CBG</div></div>
            </div>
          </div>
          <div style="display:grid;grid-template-columns:1.15fr 1fr;gap:12px;">
            <table class="pt" style="font-size:15px;">
              <tr><th>Tingkat</th><th>Kasus</th><th>%</th><th>INA-CBG</th><th>iDRG</th></tr>
              ${lvRows.map((x) => `<tr><td class="lvl" style="font-size:16px;">${LV[x.l]}</td><td class="r">${fN(x.cases)}</td><td class="r">${fP(ratio(x.cases, totalMapped))}</td><td class="r">${fRp(x.ina)}</td><td class="r">${fRp(x.idrg)}</td></tr>`).join("")}
              <tr class="total"><td>TOTAL</td><td class="r">${fN(totalMapped)}</td><td class="r">100,00%</td><td class="r">${fRp(r.mapped.ina)}</td><td class="r">${fRp(r.mapped.idrg)}</td></tr>
            </table>
            <table class="pt orange" style="font-size:14px;">
              <tr><th style="width:36px;">No</th><th>Rumah Sakit</th><th style="width:56px;">Kelas</th><th style="width:96px;">Kasus</th></tr>
              ${top.map((h, i) => `<tr><td class="c">${i + 1}</td><td>${esc(shortName(h.name, 36))}</td><td class="c">${esc(h.cls)}</td><td class="r">${fN(h.all.cases)}</td></tr>`).join("")}
            </table>
          </div>
          <div class="insight profile-insight"><div class="ic">!</div><ul>
            <li>Terdapat <b>${fN(r.totals.cases)}</b> kasus di ${esc(r.locus.label)} dengan spending INA-CBG <b>${fRp(r.totals.ina)}</b>; bila memakai tarif iDRG menjadi <b>${fRp(r.totals.idrg)}</b> (${dl.txt}).</li>
            <li>Kasus terbanyak pada kompetensi <b>${LV[dom.l]}</b> ${fP(ratio(dom.cases, totalMapped))} (${fN(dom.cases)} kasus); Top 5 RS menguasai <b>${fP(ratio(top5, r.totals.cases))}</b> kasus.</li>
            <li>Kasus Utama + Paripurna: <b>${fN(r.byLevel[3].cases + r.byLevel[4].cases)}</b> kasus (${fRp(r.byLevel[3].idrg + r.byLevel[4].idrg)} iDRG).</li>
          </ul></div>
        </div>
      </div>`;
    return frame("Profil & Kasus Regional", r.locus.label, body, unmappedNote(r) + tarifNote);
  }

  function renderMarketShareRS(r, page, pages) {
    const denominatorBefore = r.mapped.cases;
    const denominatorAfter = r.mapped.cases - r.summary.tanpa.cases;
    const rows = [...r.hospitals]
      .sort((a, b) => b.pasca.cases - a.pasca.cases || b.total.cases - a.total.cases)
      .slice(page * MARKET_SHARE_ROWS, (page + 1) * MARKET_SHARE_ROWS);
    const body = `
      <div class="kpi-row" style="grid-template-columns:repeat(4,1fr);">
        <div class="kpi teal"><div class="k-lbl">Kasus terpetakan sebelum simulasi</div><div class="k-val">${fN(denominatorBefore)}</div><div class="k-sub">dasar perhitungan pangsa RS</div></div>
        <div class="kpi blue"><div class="k-lbl">Kasus RBKP &amp; iDRG</div><div class="k-val">${fN(denominatorAfter)}</div><div class="k-sub">setelah pengurang keluar lokus</div></div>
        <div class="kpi green"><div class="k-lbl">RS dalam lokus</div><div class="k-val">${r.hospitals.length}</div><div class="k-sub">pangsa dihitung terhadap total lokus</div></div>
        <div class="kpi violet"><div class="k-lbl">Tampilan</div><div class="k-val">${page + 1} / ${pages}</div><div class="k-sub">diurutkan dari kasus RBKP &amp; iDRG terbesar</div></div>
      </div>
      <div class="legend"><span><b>% Kasus Eksisting</b> = kasus RS sebelum simulasi ÷ kasus terpetakan lokus.</span><span><b>% Kasus RBKP &amp; iDRG</b> = kasus RS setelah relokasi ÷ kasus RBKP &amp; iDRG.</span><span>Perubahan % ditampilkan dalam poin persentase.</span></div>
      <table class="pt compact" style="font-size:11.5px;">
        <tr><th style="width:28px;">No</th><th>Rumah Sakit</th><th>Kelas</th><th>Kompetensi tertinggi</th><th>Kasus Eksisting</th><th>% Kasus Eksisting</th><th>Keluar</th><th>Masuk</th><th>Kasus RBKP &amp; iDRG</th><th>% Kasus RBKP &amp; iDRG</th><th>Perubahan (poin)</th><th>INA-CBG awal (M)</th><th>iDRG (M)</th></tr>
        ${rows.map((h, i) => {
          const beforeShare = ratio(h.total.cases, denominatorBefore);
          const afterShare = ratio(h.pasca.cases, denominatorAfter);
          const pp = afterShare - beforeShare;
          const ppLabel = signedPctArrow(pp, 2);
          return `<tr><td class="c">${page * MARKET_SHARE_ROWS + i + 1}</td><td><b>${esc(h.name)}</b><div class="small muted">${esc(h.code)} · ${esc(h.jenis)}</div></td><td class="c">${esc(h.cls)}</td><td class="c">${chip(h.maxComp)} ${LV[h.maxComp] || "–"}</td><td class="r">${fN(h.total.cases)}</td><td class="r">${fP(beforeShare, 2)}</td><td class="r ${h.keluar.cases ? "neg" : ""}">${fNegArrow(h.keluar.cases)}</td><td class="r ${h.masuk.cases ? "pos" : ""}">${fPosArrow(h.masuk.cases)}</td><td class="r"><b>${fN(h.pasca.cases)}</b></td><td class="r"><b>${fP(afterShare, 2)}</b></td><td class="r ${pp >= 0 ? "pos" : "neg"}">${ppLabel}</td><td class="r">${fM(h.total.ina)}</td><td class="r">${fM(h.pasca.idrg)}</td></tr>`;
        }).join("")}
      </table>`;
    return frame("Simulasi RBKP per Rumah Sakit", r.locus.label, body, `Pangsa hanya memakai kasus pada 24 layanan yang terpetakan kompetensinya. Kasus tanpa mapping layanan tidak dimasukkan dalam simulasi RBKP. ${pages > 1 ? `Halaman ${page + 1} dari ${pages}. ` : ""}${unmappedNote(r)}${tarifNote}`);
  }

  function renderLayanan(r) {
    const svcs = [...r.services].sort((a, b) => b.total.cases - a.total.cases);
    const tot = r.mapped;
    const body = `
      <table class="pt compact" style="font-size:13px;">
        <tr><th style="width:34px;">No</th><th>Layanan (24 Kompetensi)</th><th>Dasar</th><th>Madya</th><th>Utama</th><th>Paripurna</th><th>Total Kasus</th><th>% Kasus</th><th>INA-CBG (M)</th><th>iDRG (M)</th><th>Selisih (M)</th><th>Selisih %</th></tr>
        ${svcs.map((s, i) => {
          const dl = delta(s.total.ina, s.total.idrg);
          return `<tr><td class="c">${i + 1}</td><td>${esc(s.name)}</td>${[1, 2, 3, 4].map((l) => `<td class="r">${fN(s.lv[l].cases)}</td>`).join("")}
          <td class="r"><b>${fN(s.total.cases)}</b></td><td class="r">${fP(ratio(s.total.cases, tot.cases))}</td><td class="r">${fM(s.total.ina)}</td><td class="r">${fM(s.total.idrg)}</td><td class="r ${dl.cls}">${signedMArrow(dl.d)}</td><td class="r ${dl.cls}">${dl.txt}</td></tr>`;
        }).join("")}
        <tr class="total"><td></td><td>TOTAL REGIONAL</td>${[1, 2, 3, 4].map((l) => `<td class="r">${fN(r.byLevel[l].cases)}</td>`).join("")}<td class="r">${fN(tot.cases)}</td><td class="r">100,00%</td><td class="r">${fM(tot.ina)}</td><td class="r">${fM(tot.idrg)}</td><td class="r">${signedMArrow(tot.idrg - tot.ina)}</td><td class="r">${delta(tot.ina, tot.idrg).txt}</td></tr>
      </table>`;
    return frame("Kasus Regional per 24 Layanan", r.locus.label, body, unmappedNote(r) + "Nilai rupiah dalam miliar (M). " + tarifNote);
  }

  function getRekapLayananRows() {
    return D.services.map((name, si) => {
      const byLocus = R.loci.map((r) => r.services[si]);
      const cases = byLocus.reduce((n, s) => n + s.total.cases, 0);
      const levels = [null, 1, 2, 3, 4].map((l) => l === null ? 0 : byLocus.reduce((n, s) => n + s.lv[l].cases, 0));
      const ina = byLocus.reduce((n, s) => n + s.total.ina, 0);
      const idrg = byLocus.reduce((n, s) => n + s.total.idrg, 0);
      return { name, byLocus, cases, levels, ina, idrg };
    }).sort((a, b) => b.cases - a.cases);
  }

  function renderRekapLayanan(page = 0, pages = 1) {
    const rows = getRekapLayananRows();
    const shownRows = rows.slice(page * REKAP_LAYANAN_ROWS, (page + 1) * REKAP_LAYANAN_ROWS);
    const totals = rows.reduce((a, x) => {
      a.cases += x.cases; a.ina += x.ina; a.idrg += x.idrg;
      [1, 2, 3, 4].forEach((l) => { a.levels[l] += x.levels[l]; });
      x.byLocus.forEach((s, i) => { a.byLocus[i] += s.total.cases; });
      return a;
    }, { cases: 0, ina: 0, idrg: 0, levels: [0, 0, 0, 0, 0], byLocus: R.loci.map(() => 0) });
    const dlTot = delta(totals.ina, totals.idrg, 2);
    const body = `
      <div class="kpi-row" style="grid-template-columns:repeat(4,1fr);">
        <div class="kpi teal"><div class="k-lbl">Total Kasus 24 Layanan</div><div class="k-val">${fN(totals.cases)}</div><div class="k-sub">Agregasi 4 lokus piloting</div></div>
        <div class="kpi blue"><div class="k-lbl">INA-CBG Eksisting</div><div class="k-val">${fRp(totals.ina)}</div><div class="k-sub">Baseline spending</div></div>
        <div class="kpi green"><div class="k-lbl">iDRG Eksisting</div><div class="k-val">${fRp(totals.idrg)}</div><div class="k-sub">Sebelum simulasi RBKP</div></div>
        <div class="kpi ${dlTot.d >= 0 ? "green" : "red"}"><div class="k-lbl">Selisih iDRG vs INA-CBG</div><div class="k-val" style="color:${dlTot.d >= 0 ? "#15803d" : "#b91c1c"};">${dlTot.txt}</div><div class="k-sub">${dlTot.d >= 0 ? "+" : "−"}${fRp(Math.abs(dlTot.d))} (4 lokus · ${fN(R.rsCount)} RS)</div></div>
      </div>
      <div class="sec-title">Kasus dan Spending Regional per Layanan — 4 Lokus Piloting · Hal. ${page + 1}/${pages}</div>
      <table class="pt compact" style="font-size:10.5px;table-layout:fixed;">
        <tr><th rowspan="2" style="width:28px;">No</th><th rowspan="2" style="width:170px;">Layanan</th><th colspan="4">Kasus menurut Tingkat Kompetensi</th><th colspan="4">Kasus per Lokus</th><th rowspan="2">Total Kasus<br>4 Lokus</th><th rowspan="2">INA-CBG<br>(M)</th><th rowspan="2">iDRG<br>(M)</th><th rowspan="2">Selisih<br>%</th></tr>
        <tr><th>Dasar</th><th>Madya</th><th>Utama</th><th>Paripurna</th>${R.loci.map((r) => `<th>${esc(r.locus.label)}</th>`).join("")}</tr>
        ${shownRows.map((x, i) => {
          const dl = delta(x.ina, x.idrg, 1);
          return `<tr><td class="c">${page * REKAP_LAYANAN_ROWS + i + 1}</td><td><b>${esc(x.name)}</b></td>${[1, 2, 3, 4].map((l) => `<td class="r">${fN(x.levels[l])}</td>`).join("")}${x.byLocus.map((s) => `<td class="r">${fN(s.total.cases)}</td>`).join("")}<td class="r"><b>${fN(x.cases)}</b></td><td class="r">${fM(x.ina)}</td><td class="r">${fM(x.idrg)}</td><td class="r ${dl.cls}">${dl.txt}</td></tr>`;
        }).join("")}
        ${page === pages - 1 ? `<tr class="total"><td></td><td>TOTAL 4 LOKUS</td>${[1, 2, 3, 4].map((l) => `<td class="r">${fN(totals.levels[l])}</td>`).join("")}${totals.byLocus.map((n) => `<td class="r">${fN(n)}</td>`).join("")}<td class="r">${fN(totals.cases)}</td><td class="r">${fM(totals.ina)}</td><td class="r">${fM(totals.idrg)}</td><td class="r">${delta(totals.ina, totals.idrg, 1).txt}</td></tr>` : ""}
      </table>`;
    return frame(`Kasus Regional per Layanan 4 Lokus · Hal. ${page + 1}/${pages}`, "", body, `Rincian kasus menurut tingkat kompetensi: Dasar, Madya, Utama, dan Paripurna; dibagi per lokus dan total 4 lokus pada 24 layanan data uji coba iDRG. Nilai spending dalam miliar rupiah. ${tarifNote}`);
  }

  function renderKomposisi(r) {
    const svcs = [...r.services].sort((a, b) => b.total.cases - a.total.cases);
    const body = `
      <div class="legend"><span><i class="lv1"></i>D = Dasar</span><span><i class="lv2"></i>M = Madya</span><span><i class="lv3"></i>U = Utama</span><span><i class="lv4"></i>P = Paripurna</span><span><i class="lv0"></i>TK = Tidak Kompeten</span></div>
      <table class="pt compact" style="font-size:12.5px;">
        <tr><th style="width:30px;">No</th><th>Layanan</th><th>Total Kasus</th><th>RS Dasar</th><th>RS Madya</th><th>RS Utama</th><th>RS Paripurna</th><th>RS Tidak Kompeten</th><th>Tertinggi di Lokus</th><th>RS dengan Kompetensi Tertinggi</th></tr>
        ${svcs.map((s, i) => {
          const tops = s.providers.filter((p) => p.comp === s.maxComp && s.maxComp > 0).sort((a, b) => b.m.total.cases - a.m.total.cases);
          const names = tops.slice(0, 2).map((p) => shortName(p.h.name, 28)).join("; ") + (tops.length > 2 ? ` +${tops.length - 2} RS` : "");
          return `<tr><td class="c">${i + 1}</td><td>${esc(s.name)}</td><td class="r">${fN(s.total.cases)}</td>
            ${[1, 2, 3, 4, 0].map((l) => `<td class="c ${s.rsCount[l] ? "" : "muted"}">${s.rsCount[l] || "–"}</td>`).join("")}
            <td class="c">${s.maxComp ? `${chip(s.maxComp)} ${LV[s.maxComp]}` : chip(0)}</td><td style="font-size:11.5px;">${esc(names || "–")}</td></tr>`;
        }).join("")}
      </table>`;
    return frame("Komposisi Kompetensi RS per Layanan", r.locus.label, body, `Komposisi kompetensi RS per layanan pada data uji coba iDRG. ${unmappedNote(r)}`);
  }

  function getRekapKomposisiRows() {
    return D.services.map((name, si) => {
      const rsCount = [0, 0, 0, 0, 0];
      let totalCases = 0;
      const maxByLocus = {};
      let gapLociCount = 0;
      R.loci.forEach((r) => {
        const s = r.services[si];
        totalCases += s.total.cases;
        for (let l = 0; l <= 4; l++) rsCount[l] += s.rsCount[l];
        const hasGap = s.summary.tanpa.cases > 0;
        if (hasGap) gapLociCount++;
        maxByLocus[r.locus.id] = { comp: s.providers.length ? s.maxComp : null, hasGap };
      });
      return { si, name, totalCases, rsCount, maxByLocus, gapLociCount };
    }).sort((a, b) => b.totalCases - a.totalCases);
  }

  function renderRekapKomposisi(page = 0, pages = 1) {
    const rows = getRekapKomposisiRows();
    const shownRows = rows.slice(page * REKAP_KOMP_ROWS, (page + 1) * REKAP_KOMP_ROWS);
    const locCols = ["bandung", "makassar", "muaraenim", "tulungagung"];
    const locSub = R.loci.map((r) => `${r.locus.label.replace("Kab. ", "").replace("Kota ", "")}: ${r.hospitals.length} RS`).join(" · ");
    const body = `
      <div class="kpi-row" style="grid-template-columns:1fr;">
        <div class="kpi teal" style="display:flex;justify-content:space-between;align-items:center;gap:16px;">
          <div>
            <div class="k-lbl">Total RS Aktif 4 Lokus Piloting</div>
            <div class="k-val">${fN(R.rsCount)} RS</div>
          </div>
          <div class="k-sub" style="text-align:right;font-size:12.5px;"><b>${esc(locSub)}</b></div>
        </div>
      </div>
      <div class="legend"><span><i class="lv1"></i>D = Dasar</span><span><i class="lv2"></i>M = Madya</span><span><i class="lv3"></i>U = Utama</span><span><i class="lv4"></i>P = Paripurna</span><span><i class="lv0"></i>TK = Tidak Kompeten</span><span class="muted">Kolom kanan menunjukkan kompetensi tertinggi tiap lokus (sorot merah = lokus masih mengalami pengurang pada layanan tersebut).</span></div>
      <div>
        <div class="sec-title">Sebaran Kompetensi RS per Layanan di 4 Wilayah Piloting</div>
        <table class="pt compact" style="font-size:11px;">
          <tr><th rowspan="2" style="width:26px;">No</th><th rowspan="2">Layanan (${rows.length} Kompetensi)</th><th rowspan="2">Total Kasus (4 Lokus)</th><th colspan="5" style="background-color:#0369a1;">Jumlah RS di 4 Lokus (per Kompetensi)</th><th colspan="4" style="background-color:#0f766e;">Kompetensi Tertinggi per Lokus</th></tr>
          <tr><th style="background-color:#0369a1;">Dasar</th><th style="background-color:#0369a1;">Madya</th><th style="background-color:#0369a1;">Utama</th><th style="background-color:#0369a1;">Paripurna</th><th style="background-color:#0369a1;">Tidak Kompeten</th><th style="background-color:#0f766e;">Kota Bandung</th><th style="background-color:#0f766e;">Kota Makassar</th><th style="background-color:#0f766e;">Kab. Muara Enim</th><th style="background-color:#0f766e;">Kab. Tulungagung</th></tr>
          ${shownRows.map((x, i) => `<tr><td class="c">${page * REKAP_KOMP_ROWS + i + 1}</td><td><b>${esc(x.name)}</b></td><td class="r">${fN(x.totalCases)}</td>
            ${[1, 2, 3, 4, 0].map((l) => `<td class="c ${x.rsCount[l] ? "" : "muted"}">${x.rsCount[l] || "–"}</td>`).join("")}
            ${locCols.map((id) => { const m = x.maxByLocus[id]; return `<td class="c ${m.hasGap ? "hl" : ""}">${chip(m.comp)}</td>`; }).join("")}
          </tr>`).join("")}
        </table>
      </div>`;
    return frame(`Sebaran Kompetensi RS per Layanan (4 Lokus Piloting) · Hal. ${page + 1}/${pages}`, "", body, `Rekap kompetensi RS dari seluruh ${fN(R.rsCount)} RS aktif (${R.scenarioLabel}). Halaman ${page + 1} dari ${pages}.`);
  }

  function renderMatriks(r, page, pages) {
    const hs = r.hospitals.slice(page * MATRIX_ROWS, (page + 1) * MATRIX_ROWS);
    const svcs = [...r.services].sort((a, b) => b.total.cases - a.total.cases);
    const abbr = (n) => n.replace(/ dan /gi, " & ").replace(/Imunologi/i, "Imun").replace(/Rheumatologi/i, "Rheum").replace(/Muskuloskeletal/i, "Muskulo").replace(/Jaringan Lunak/i, "Jar.Lunak").replace(/Pembuluh darah/i, "PD").replace(/Neuroscience/i, "Neuro").replace(/Hepatobiliar/i, "Hepato").replace(/Endokrin, Nutrisi & Metabolik/i, "Endokrin").replace(/Rehabilitas Medis/i, "Rehab").replace(/Multiple Trauma/i, "Multi");
    const body = `
      <div class="legend"><span><i class="lv1"></i>D Dasar</span><span><i class="lv2"></i>M Madya</span><span><i class="lv3"></i>U Utama</span><span><i class="lv4"></i>P Paripurna</span><span><i class="lv0"></i>TK Tidak Kompeten</span><span><i style="background:#fff;border:1px solid #cbd5e1"></i>– tidak ada klaim</span><span class="muted">RS diurutkan menurut total kasus. Halaman ${page + 1} dari ${pages}.</span></div>
      <table class="pt compact" style="font-size:11px;table-layout:fixed;">
        <tr><th style="width:26px;">No</th><th style="width:250px;">Rumah Sakit</th><th style="width:38px;">Kls</th><th style="width:72px;">Kasus</th>${svcs.map((s) => `<th style="font-size:9px;padding:3px 1px;text-transform:none;height:64px;">${esc(abbr(s.name))}</th>`).join("")}</tr>
        ${hs.map((h, i) => `<tr><td class="c">${page * MATRIX_ROWS + i + 1}</td><td style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(h.name)}</td><td class="c">${esc(h.cls)}</td><td class="r">${fN(h.all.cases)}</td>${svcs.map((s) => `<td class="c" style="padding:2px 1px;">${chip(h.compEff[s.index])}</td>`).join("")}</tr>`).join("")}
      </table>`;
    return frame("Matriks Kompetensi RS × 24 Layanan", r.locus.label, body, `Matriks kompetensi RS per layanan. ${unmappedNote(r)}`);
  }

  function stackBar(total, parts) {
    return `<div class="bar">${parts.map(([v, cls]) => (v > 0 ? `<div class="${cls}" style="width:${(100 * v / (total || 1)).toFixed(2)}%"></div>` : "")).join("")}</div>`;
  }

  function explainPengurang(r, maxItems = 3) {
    const items = [];
    r.services.forEach((s) => {
      [4, 3, 2, 1].forEach((l) => {
        const t = s.sim[l].tanpa;
        if (t.cases > 0) {
          items.push({
            service: s.name,
            level: LV[l],
            maxComp: LV[s.maxComp],
            cases: t.cases,
            idrg: t.idrg,
          });
        }
      });
    });
    items.sort((a, b) => b.cases - a.cases);
    const totalCases = r.summary.tanpa.cases;
    const totalIdrg = r.summary.tanpa.idrg;
    if (!items.length) {
      return { totalCases: 0, totalIdrg: 0, count: 0, top: [], textHtml: "tidak ada pengurang keluar lokus." };
    }
    const top = items.slice(0, maxItems);
    const parts = top.map((it) => `<b>${esc(it.service)}</b> tingkat ${it.level} (${fN(it.cases)} kasus / ${fP(ratio(it.cases, totalCases), 1)}; komp. tertinggi lokus: ${it.maxComp})`);
    const textHtml = parts.join("; ") + (items.length > maxItems ? `; serta ${items.length - maxItems} layanan/tingkat lainnya` : "");
    return { totalCases, totalIdrg, count: items.length, top, textHtml };
  }

  function buildHospital24Services(r, h) {
    const z = () => ({ cases: 0, ina: 0, idrg: 0 });
    const addM = (a, b) => { a.cases += b.cases; a.ina += b.ina; a.idrg += b.idrg; return a; };
    return r.services.map((s) => {
      const comp = h.compEff[s.index];
      const existing = h.svc[s.index].total;
      const sesuai = z(), keluarNaik = z(), keluarBalik = z(), keluarLokus = z(), masuk = z();
      [1, 2, 3, 4].forEach((l) => {
        const m = h.svc[s.index].lv[l];
        const sm = s.sim[l];
        if (m.cases) {
          if (comp !== null && comp !== undefined && C.canServe(comp, l)) {
            addM(sesuai, m);
          } else if ((comp ?? 0) < l) {
            if (sm.eligibleCount > 0) addM(keluarNaik, m);
            else addM(keluarLokus, m);
          } else {
            if (sm.eligibleCount > 0) addM(keluarBalik, m);
            else addM(sesuai, m);
          }
        }
        if (comp !== null && comp !== undefined && C.canServe(comp, l) && sm.rujuk.cases > 0 && sm.eligibleCount > 0) {
          const share = 1 / sm.eligibleCount;
          masuk.cases += sm.rujuk.cases * share;
          masuk.ina += sm.rujuk.ina * share;
          masuk.idrg += sm.rujuk.idrg * share;
        }
      });
      const pasca = { cases: sesuai.cases + masuk.cases, ina: sesuai.ina + masuk.ina, idrg: sesuai.idrg + masuk.idrg };
      const netCases = pasca.cases - existing.cases;
      return {
        index: s.index,
        name: s.name,
        comp,
        existing,
        sesuai,
        keluarNaik,
        keluarBalik,
        keluarLokus,
        masuk,
        pasca,
        netCases,
        netCasesPct: ratio(netCases, existing.cases),
      };
    }).sort((a, b) => Math.max(b.pasca.cases, b.existing.cases) - Math.max(a.pasca.cases, a.existing.cases) || b.existing.cases - a.existing.cases);
  }

  function renderSimulasi(r, page = 0, pages = 1) {
    const rsCode = state.simHospital[r.locus.id] || "ALL";
    const selH = rsCode !== "ALL" ? r.hospitals.find((x) => x.code === rsCode) : null;
    if (selH) {
      const allRows = buildHospital24Services(r, selH);
      const rows = allRows.slice(page * SIMULASI_ROWS, (page + 1) * SIMULASI_ROWS);
      const dlTot = delta(selH.all.ina, selH.pasca.idrg, 1);
      const netTotPct = ratio(selH.net.cases, selH.all.cases);
      const body = `
        <div class="kpi-row" style="grid-template-columns:repeat(5,1fr);">
          <div class="kpi"><div class="k-lbl">Eksisting RS</div><div class="k-val">${fN(selH.all.cases)}</div><div class="k-sub">INA: ${fRp(selH.all.ina)} · iDRG: ${fRp(selH.all.idrg)}</div></div>
          <div class="kpi green"><div class="k-lbl">Sesuai strata RS</div><div class="k-val">${fN(selH.sesuai.cases)}</div><div class="k-sub">${fP(ratio(selH.sesuai.cases, selH.all.cases))} · ${fRp(selH.sesuai.idrg)}</div></div>
          <div class="kpi amber"><div class="k-lbl">−Keluar (Rujuk &amp; Pengurang)</div><div class="k-val">−${fN(selH.keluar.cases)}</div><div class="k-sub">Tinggi: ${fN(selH.keluarNaik.cases)} · Rendah: ${fN(selH.keluarBalik.cases)} · Keluar Lokus: ${fN(selH.keluarLokus.cases)}</div></div>
          <div class="kpi blue"><div class="k-lbl">+Masuk Limpahan (Bagi Rata)</div><div class="k-val">+${fN(selH.masuk.cases)}</div><div class="k-sub">${fRp(selH.masuk.idrg)} iDRG dari lokus</div></div>
          <div class="kpi violet"><div class="k-lbl">RBKP &amp; iDRG RS</div><div class="k-val">${fN(selH.pasca.cases)}</div><div class="k-sub">Net Kasus ${signedPctArrow(netTotPct, 1)} · ${fRp(selH.pasca.idrg)} (${dlTot.txt} vs INA)</div></div>
        </div>
        <div class="legend"><span><b>RS Terpilih:</b> ${esc(selH.name)} (Kelas ${esc(selH.cls)} · Komp. Maks ${LV[selH.maxComp]})</span><span>Gunakan dropdown <b>RS</b> di toolbar atas untuk mengganti RS atau kembali ke <b>Semua RS</b>.</span></div>
        <table class="pt compact" style="font-size:10.5px;">
          <tr><th style="width:24px;">No</th><th>Layanan (24 Kompetensi)</th><th>Komp. RS</th><th>Eksisting</th><th>Sesuai Strata</th><th>Rujuk Komp. Lebih Tinggi</th><th>Rujuk Komp. Lebih Rendah</th><th>Pengurang Lokus</th><th>+Masuk Limpahan</th><th>RBKP &amp; iDRG</th><th>Net Kasus %</th><th>INA-CBG Eks (M)</th><th>iDRG (M)</th><th>Net Pend. %</th></tr>
          ${rows.map((x, i) => {
            const dlRev = delta(x.existing.ina, x.pasca.idrg, 1);
            const netStr = x.existing.cases > 0 ? signedPctArrow(x.netCasesPct, 1) : (x.pasca.cases > 0 ? "▲ Baru" : "–");
            return `<tr><td class="c">${page * SIMULASI_ROWS + i + 1}</td><td><b>${esc(x.name)}</b></td><td class="c">${chip(x.comp)}</td><td class="r">${fN(x.existing.cases)}</td><td class="r">${fN(x.sesuai.cases)}</td>
              <td class="r ${x.keluarNaik.cases ? "warn" : ""}">${fN(x.keluarNaik.cases)}</td><td class="r">${fN(x.keluarBalik.cases)}</td><td class="r ${x.keluarLokus.cases ? "hl" : ""}">${fN(x.keluarLokus.cases)}</td>
              <td class="r ${x.masuk.cases ? "pos" : ""}">${fPosArrow(x.masuk.cases)}</td><td class="r"><b>${fN(x.pasca.cases)}</b></td>
              <td class="r ${x.netCases >= 0 ? "pos" : "neg"}">${netStr}</td><td class="r">${fM(x.existing.ina)}</td><td class="r"><b>${fM(x.pasca.idrg)}</b></td><td class="r ${dlRev.cls}">${dlRev.txt}</td></tr>`;
          }).join("")}
          ${page === pages - 1 ? `<tr class="total"><td></td><td>TOTAL (${esc(shortName(selH.name, 26))})</td><td class="c">${LV_SHORT[selH.maxComp]}</td><td class="r">${fN(selH.all.cases)}</td><td class="r">${fN(selH.sesuai.cases)}</td><td class="r">${fN(selH.keluarNaik.cases)}</td><td class="r">${fN(selH.keluarBalik.cases)}</td><td class="r">${fN(selH.keluarLokus.cases)}</td><td class="r">${fPosArrow(selH.masuk.cases)}</td><td class="r">${fN(selH.pasca.cases)}</td><td class="r">${signedPctArrow(netTotPct, 1)}</td><td class="r">${fM(selH.all.ina)}</td><td class="r">${fM(selH.pasca.idrg)}</td><td class="r">${dlTot.txt}</td></tr>` : ""}
        </table>`;
      return frame(`Simulasi 24 Layanan · ${shortName(selH.name, 34)} (Kls ${selH.cls}) · Hal. ${page + 1}/${pages}`, r.locus.label, body, `Filter per RS pada simulasi RBKP (strata + 1 tingkat di bawah, limpahan lokus dibagi rata ke RS berhak). Halaman ${page + 1} dari ${pages}. ${tarifNote}`);
    }

    const s = r.summary;
    const allSvcs = [...r.services].sort((a, b) => b.total.cases - a.total.cases);
    const svcs = allSvcs.slice(page * SIMULASI_ROWS, (page + 1) * SIMULASI_ROWS);
    const exp = explainPengurang(r, 2);
    const body = `
      <div class="kpi-row" style="grid-template-columns:repeat(5,1fr);">
        <div class="kpi"><div class="k-lbl">Total kasus</div><div class="k-val">${fN(r.mapped.cases)}</div><div class="k-sub">INA: ${fRp(r.mapped.ina)} · iDRG: ${fRp(r.mapped.idrg)}</div></div>
        <div class="kpi green"><div class="k-lbl">Sesuai strata RS</div><div class="k-val">${fN(s.sesuai.cases)}</div><div class="k-sub">${fP(ratio(s.sesuai.cases, r.mapped.cases))} · ${fRp(s.sesuai.idrg)}</div></div>
        <div class="kpi amber"><div class="k-lbl">Rujuk ke Komp. Lebih Tinggi</div><div class="k-val">${fN(s.rujukNaik.cases)}</div><div class="k-sub">${fP(ratio(s.rujukNaik.cases, r.mapped.cases))} · ${fRp(s.rujukNaik.idrg)}</div></div>
        <div class="kpi blue"><div class="k-lbl">Rujuk ke Komp. Lebih Rendah</div><div class="k-val">${fN(s.rujukBalik.cases)}</div><div class="k-sub">${fP(ratio(s.rujukBalik.cases, r.mapped.cases))} · ${fRp(s.rujukBalik.idrg)}</div></div>
        <div class="kpi red"><div class="k-lbl">Tanpa RS kompeten (pengurang)</div><div class="k-val">${fN(s.tanpa.cases)}</div><div class="k-sub">${fP(ratio(s.tanpa.cases, r.mapped.cases))} · ${fRp(s.tanpa.idrg)}</div></div>
      </div>
      <div class="legend"><span><i class="b-ok"></i>Sesuai strata (level = komp. atau 1 tingkat di bawah)</span><span><i class="b-ref"></i>Rujuk ke kompetensi lebih tinggi</span><span><i class="b-down"></i>Rujuk ke kompetensi lebih rendah (RS Dasar/Madya)</span><span><i class="b-none"></i>Tanpa RS kompeten (pengurang keluar lokus)</span></div>
      <table class="pt compact" style="font-size:11px;">
        <tr><th style="width:26px;">No</th><th>Layanan</th><th>Total Kasus</th><th>Sesuai Strata</th><th>Rujuk ke Komp. Lebih Tinggi</th><th>Rujuk ke Komp. Lebih Rendah</th><th>Tanpa RS Kompeten</th><th>% Dapat Dilayani</th><th>INA-CBG Eks (M)</th><th>iDRG (M)</th><th>Net Pend. %</th><th>iDRG Pengurang (M)</th><th style="width:130px;">Komposisi</th></tr>
        ${svcs.map((x, i) => {
          const sm = x.summary;
          const hasCases = x.total.cases > 0;
          const pct = ratio(sm.dapat.cases, x.total.cases);
          const dlRev = delta(x.total.ina, sm.dapat.idrg, 1);
          return `<tr><td class="c">${page * SIMULASI_ROWS + i + 1}</td><td>${esc(x.name)}</td><td class="r">${fN(x.total.cases)}</td><td class="r">${fN(sm.sesuai.cases)}</td><td class="r">${fN(sm.rujukNaik.cases)}</td><td class="r">${fN(sm.rujukBalik.cases)}</td>
            <td class="r ${sm.tanpa.cases ? "hl" : ""}">${fN(sm.tanpa.cases)}</td><td class="r ${hasCases ? (pct < 0.999 ? "warn" : "ok") : "muted"}">${hasCases ? fP(pct, 1) : "–"}</td><td class="r">${fM(x.total.ina)}</td><td class="r"><b>${fM(sm.dapat.idrg)}</b></td><td class="r ${dlRev.cls}">${dlRev.txt}</td><td class="r ${sm.tanpa.idrg ? "neg" : ""}">${fM(sm.tanpa.idrg)}</td>
            <td>${stackBar(x.total.cases, [[sm.sesuai.cases, "b-ok"], [sm.rujukNaik.cases, "b-ref"], [sm.rujukBalik.cases, "b-down"], [sm.tanpa.cases, "b-none"]])}</td></tr>`;
        }).join("")}
        ${page === pages - 1 ? `<tr class="total"><td></td><td>TOTAL</td><td class="r">${fN(r.mapped.cases)}</td><td class="r">${fN(s.sesuai.cases)}</td><td class="r">${fN(s.rujukNaik.cases)}</td><td class="r">${fN(s.rujukBalik.cases)}</td><td class="r">${fN(s.tanpa.cases)}</td><td class="r">${fP(ratio(s.dapat.cases, r.mapped.cases), 1)}</td><td class="r">${fM(r.mapped.ina)}</td><td class="r">${fM(s.dapat.idrg)}</td><td class="r">${delta(r.mapped.ina, s.dapat.idrg, 1).txt}</td><td class="r">${fM(s.tanpa.idrg)}</td><td></td></tr>` : ""}
      </table>`;
    return frame(`Simulasi 24 Layanan RBKP (1 Tingkat di Bawah) · Hal. ${page + 1}/${pages}`, r.locus.label, body, `Aturan strata: Madya melayani Dasar+Madya; Utama melayani Madya+Utama; Paripurna melayani Utama+Paripurna (kasus di luar strata dialihkan & dibagi rata). Pengurang terbesar: ${exp.textHtml.replace(/<[^>]+>/g, "")}. Halaman ${page + 1} dari ${pages}.`);
  }

  function buildDetailServiceRows(s) {
    const prov = [...s.providers].sort((a, b) => b.m.total.cases - a.m.total.cases);
    return prov.map((p) => {
      let ok = 0, okIdrg = 0;
      let masuk = 0, masukIdrg = 0;
      [1, 2, 3, 4].forEach((l) => {
        if (C.canServe(p.comp, l)) {
          ok += p.m.lv[l].cases;
          okIdrg += p.m.lv[l].idrg;
          if (s.sim[l].eligibleCount > 0) {
            masuk += s.sim[l].perRsCases;
            masukIdrg += s.sim[l].perRsIdrg;
          }
        }
      });
      const existing = p.m.total.cases;
      const existingIna = p.m.total.ina;
      const keluar = existing - ok;
      const pasca = ok + masuk;
      const pascaIdrg = okIdrg + masukIdrg;
      const netCases = pasca - existing;
      return {
        p, comp: p.comp, existing, existingIna, ok, keluar, masuk, masukIdrg,
        pasca, pascaIdrg, netCases, netPct: ratio(netCases, existing),
      };
    });
  }

  function renderDetailPages(r, svcIdx = state.service[r.locus.id]) {
    const s = r.services[svcIdx];
    const rows = buildDetailServiceRows(s);
    const chunks = [];
    if (!rows.length) {
      chunks.push([]);
    } else {
      chunks.push(rows.slice(0, DETAIL_FIRST_ROWS));
      for (let i = DETAIL_FIRST_ROWS; i < rows.length; i += DETAIL_NEXT_ROWS) {
        chunks.push(rows.slice(i, i + DETAIL_NEXT_ROWS));
      }
    }
    const totalPages = chunks.length;
    const tot = {
      lv: [0, 0, 0, 0, 0], existing: 0, existingIna: 0, ok: 0, keluar: 0, masuk: 0, pasca: 0, pascaIdrg: 0,
    };
    rows.forEach((x) => {
      [1, 2, 3, 4].forEach((l) => (tot.lv[l] += x.p.m.lv[l].cases));
      tot.existing += x.existing; tot.existingIna += x.existingIna; tot.ok += x.ok; tot.keluar += x.keluar;
      tot.masuk += x.masuk; tot.pasca += x.pasca; tot.pascaIdrg += x.pascaIdrg;
    });
    const totNet = tot.pasca - tot.existing;
    const totDlRev = delta(tot.existingIna, tot.pascaIdrg, 1);
    const tableHead = `<tr><th style="width:24px;">No</th><th>Rumah Sakit</th><th style="width:30px;">Kls</th><th>Komp.</th><th>Dasar</th><th>Madya</th><th>Utama</th><th>Paripurna</th><th>Eksisting</th><th>Sesuai</th><th>−Keluar</th><th>+Masuk</th><th>RBKP &amp; iDRG</th><th>Net Kasus %</th><th>INA-CBG Eks (M)</th><th>iDRG (M)</th><th>Net Pend. %</th></tr>`;
    const renderRows = (list, offset, isLast) => list.map((x, idx) => {
      const dlRev = delta(x.existingIna, x.pascaIdrg, 1);
      return `<tr>
      <td class="c">${offset + idx + 1}</td>
      <td>${esc(shortName(x.p.h.name, 26))}</td>
      <td class="c">${esc(x.p.h.cls)}</td>
      <td class="c">${chip(x.comp)}</td>
      ${[1, 2, 3, 4].map((l) => {
        const val = x.p.m.lv[l].cases;
        const cls = !val ? "" : x.comp < l ? "hl" : x.comp > l + 1 ? "warn" : "";
        return `<td class="r ${cls}">${fN(val)}</td>`;
      }).join("")}
      <td class="r">${fN(x.existing)}</td>
      <td class="r">${fN(x.ok)}</td>
      <td class="r ${x.keluar ? "neg" : ""}">${fNegArrow(x.keluar)}</td>
      <td class="r ${x.masuk ? "pos" : ""}">${fPosArrow(x.masuk)}</td>
      <td class="r"><b>${fN(x.pasca)}</b></td>
      <td class="r ${x.netCases >= 0 ? "pos" : "neg"}">${signedPctArrow(x.netPct, 1)}</td>
      <td class="r">${fM(x.existingIna)}</td>
      <td class="r"><b>${fM(x.pascaIdrg)}</b></td>
      <td class="r ${dlRev.cls}">${dlRev.txt}</td>
    </tr>`;
    }).join("") + (isLast ? `<tr class="total">
      <td></td><td>TOTAL (${rows.length} RS)</td><td></td><td></td>
      ${[1, 2, 3, 4].map((l) => `<td class="r">${fN(tot.lv[l])}</td>`).join("")}
      <td class="r">${fN(tot.existing)}</td><td class="r">${fN(tot.ok)}</td><td class="r">${fNegArrow(tot.keluar)}</td>
      <td class="r">${fPosArrow(tot.masuk)}</td><td class="r">${fN(tot.pasca)}</td>
      <td class="r">${signedPctArrow(ratio(totNet, tot.existing), 1)}</td>
      <td class="r">${fM(tot.existingIna)}</td>
      <td class="r">${fM(tot.pascaIdrg)}</td>
      <td class="r">${totDlRev.txt}</td>
    </tr>` : "");

    const summaryGrid = `
      <div class="detail-summary-grid" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(360px,32%);gap:12px;">
        <table class="pt compact" style="font-size:11px;">
          <tr><th>Tingkat Klaim</th><th>Kasus</th><th>Sesuai Strata</th><th>Rujuk Komp. Lebih Tinggi</th><th>Rujuk Komp. Lebih Rendah</th><th>Pengurang</th><th>RS Berhak</th><th>Tambahan / RS</th><th>INA-CBG Eks (M)</th><th>iDRG (M)</th><th>Net Pend. %</th></tr>
          ${[1, 2, 3, 4].map((l) => {
            const sm = s.sim[l];
            const dlRev = delta(s.lv[l].ina, sm.dapat.idrg, 1);
            return `<tr><td class="lvl">${LV[l]}</td><td class="r">${fN(s.lv[l].cases)}</td><td class="r">${fN(sm.sesuai.cases)}</td><td class="r">${fN(sm.rujukNaik.cases)}</td><td class="r">${fN(sm.rujukBalik.cases)}</td><td class="r ${sm.tanpa.cases ? "hl" : ""}">${fN(sm.tanpa.cases)}</td><td class="c ${sm.eligibleCount ? "ok" : "hl"}">${sm.eligibleCount} RS</td><td class="r"><b>${sm.eligibleCount ? fPosArrow(sm.perRsCases) : "–"}</b></td><td class="r">${fM(s.lv[l].ina)}</td><td class="r"><b>${fM(sm.dapat.idrg)}</b></td><td class="r ${dlRev.cls}">${dlRev.txt}</td></tr>`;
          }).join("")}
          <tr class="total"><td>TOTAL</td><td class="r">${fN(s.total.cases)}</td><td class="r">${fN(s.summary.sesuai.cases)}</td><td class="r">${fN(s.summary.rujukNaik.cases)}</td><td class="r">${fN(s.summary.rujukBalik.cases)}</td><td class="r">${fN(s.summary.tanpa.cases)}</td><td class="c">${s.providers.length} RS</td><td></td><td class="r">${fM(s.total.ina)}</td><td class="r">${fM(s.summary.dapat.idrg)}</td><td class="r">${delta(s.total.ina, s.summary.dapat.idrg, 1).txt}</td></tr>
        </table>
        <div class="card" style="padding:8px 12px;">
          <div class="sec-title">Komposisi kompetensi RS — ${esc(s.name)}</div>
          <div class="competence-count-cards" style="display:flex;gap:6px;flex-wrap:wrap;">${[1, 2, 3, 4, 0].map((l) => `<div class="kpi" style="flex:1 1 0;min-width:76px;padding:5px 7px;border-left-color:${["#9ca3af", "#2563eb", "#16a34a", "#d97706", "#be123c"][l]};"><div class="k-lbl">${l === 0 ? "Tidak<br>Kompeten" : esc(LV[l])}</div><div class="k-val" style="font-size:20px;">${s.rsCount[l]}</div><div class="k-sub">RS</div></div>`).join("")}</div>
          <div class="small muted competence-summary-meta" style="margin-top:7px;">
            <span>Kompetensi tertinggi: <b>${esc(LV[s.maxComp])}</b></span>
            <span>Total RS: <b>${rows.length}</b></span>
            ${totalPages > 1 ? `<span>Daftar RS: <b>${totalPages} slide</b></span>` : ""}
            ${s.summary.tanpa.cases ? `<span class="pill red">Pengurang ${fN(s.summary.tanpa.cases)} kasus</span>` : `<span class="pill green">0 pengurang keluar lokus</span>`}
          </div>
        </div>
      </div>`;

    const note = "Sel merah = rujuk ke kompetensi lebih tinggi (kompetensi RS kurang). Sel kuning = rujuk ke kompetensi lebih rendah (RS Utama/Paripurna melepas kasus Dasar/Madya). +Masuk = limpahan rujukan dibagi rata ke seluruh RS berhak.";

    return chunks.map((list, pi) => {
      const offset = pi === 0 ? 0 : DETAIL_FIRST_ROWS + (pi - 1) * DETAIL_NEXT_ROWS;
      const isLast = pi === totalPages - 1;
      const pageTag = totalPages > 1 ? ` (Hal. ${pi + 1}/${totalPages})` : "";
      const headBlock = pi === 0
        ? summaryGrid
        : `<div class="card grey" style="padding:7px 14px;display:flex;justify-content:space-between;align-items:center;font-size:12.5px;font-weight:700;">
            <span>Lanjutan daftar lengkap RS — <b>${esc(s.name)}</b> (RS ${offset + 1}–${offset + list.length} dari ${rows.length} RS)</span>
            <span>Eksisting: <b>${fN(tot.existing)}</b> · INA-CBG Eks: <b>${fRp(tot.existingIna)}</b> · Relokasi: <b>${fN(tot.masuk)}</b> · RBKP &amp; iDRG: <b>${fN(tot.pasca)}</b> (${fRp(tot.pascaIdrg)} · ${totDlRev.txt})</span>
          </div>`;
      const body = `${headBlock}
        <table class="pt compact orange" style="font-size:10.5px;">
          ${tableHead}
          ${renderRows(list, offset, isLast)}
        </table>`;
      return frame(`Simulasi Layanan ${s.name}${pageTag}`, r.locus.label, body, note);
    });
  }

  function renderDetail(r, svcIdx = state.service[r.locus.id], pageIdx = state.detailPage[r.locus.id] || 0) {
    const pages = renderDetailPages(r, svcIdx);
    return pages[Math.min(pageIdx, pages.length - 1)];
  }

  function renderPengurang(r, page = 0, pages = 1) {
    const allSvcs = [...r.services].sort((a, b) => b.total.cases - a.total.cases);
    const svcs = allSvcs.slice(page * SIMULASI_ROWS, (page + 1) * SIMULASI_ROWS);
    const sm = r.summary;
    const exp = explainPengurang(r, 3);
    const body = `
      <div class="kpi-row" style="grid-template-columns:repeat(4,1fr);">
        <div class="kpi amber"><div class="k-lbl">Rujuk ke Kompetensi Lebih Tinggi</div><div class="k-val">${fN(sm.rujukNaik.cases)}</div><div class="k-sub">${fRp(sm.rujukNaik.idrg)} iDRG ke RS kompeten lebih tinggi</div></div>
        <div class="kpi blue"><div class="k-lbl">Rujuk ke Kompetensi Lebih Rendah</div><div class="k-val">${fN(sm.rujukBalik.cases)}</div><div class="k-sub">${fRp(sm.rujukBalik.idrg)} iDRG ke RS Dasar/Madya</div></div>
        <div class="kpi red"><div class="k-lbl">Pengurang Keluar Lokus (4 Tingkat)</div><div class="k-val">${fN(sm.tanpa.cases)}</div><div class="k-sub">${fRp(sm.tanpa.idrg)} iDRG (INA: ${fRp(sm.tanpa.ina)})</div></div>
        <div class="kpi teal"><div class="k-lbl">Total Relokasi Internal Lokus</div><div class="k-val">${fN(sm.rujuk.cases)}</div><div class="k-sub">${fRp(sm.rujuk.idrg)} iDRG dibagi rata ke RS berhak</div></div>
      </div>
      <div class="insight" style="padding:7px 14px;gap:10px;"><div class="ic" style="width:28px;height:28px;font-size:16px;">!</div><div style="font-size:12px;line-height:1.35;color:#1e293b;"><b>Simulasi Pergeseran 4 Tingkat RBKP:</b> Rujuk ke kompetensi lebih rendah memindahkan kasus Dasar/Madya dari RS Utama/Paripurna ke RS Dasar/Madya; rujuk ke kompetensi lebih tinggi memindahkan kasus di atas kompetensi RS asal ke RS kompeten. Pengurang keluar lokus terbesar di ${esc(r.locus.label)}: ${exp.textHtml}.</div></div>
      <table class="pt compact" style="font-size:11.5px;">
        <tr><th rowspan="2" style="width:26px;">No</th><th rowspan="2">Layanan (24 Kompetensi)</th><th rowspan="2">Total Kasus</th><th rowspan="2">Sesuai Strata</th><th colspan="2" style="background-color:#0369a1;">Relokasi Dalam Lokus</th><th colspan="4" style="background-color:#b91c1c;">Pengurang Keluar Lokus per Tingkat</th><th rowspan="2" style="background-color:#9f1239;">Total Pengurang iDRG (M)</th></tr>
        <tr><th style="background-color:#d97706;">Rujuk Komp. Lebih Tinggi</th><th style="background-color:#0284c7;">Rujuk Komp. Lebih Rendah</th><th style="background-color:#b91c1c;">Dasar</th><th style="background-color:#b91c1c;">Madya</th><th style="background-color:#b91c1c;">Utama</th><th style="background-color:#b91c1c;">Paripurna</th></tr>
        ${svcs.map((s, i) => `<tr><td class="c">${page * SIMULASI_ROWS + i + 1}</td><td>${esc(s.name)}</td><td class="r">${fN(s.total.cases)}</td><td class="r">${fN(s.summary.sesuai.cases)}</td>
          <td class="r">${fN(s.summary.rujukNaik.cases)}</td><td class="r">${fN(s.summary.rujukBalik.cases)}</td>
          ${[1, 2, 3, 4].map((l) => `<td class="r ${s.sim[l].tanpa.cases ? "hl" : ""}">${fN(s.sim[l].tanpa.cases)}</td>`).join("")}
          <td class="r ${s.summary.tanpa.idrg ? "neg" : ""}">${fM(s.summary.tanpa.idrg)}</td></tr>`).join("")}
        ${page === pages - 1 ? `<tr class="total"><td></td><td>TOTAL</td><td class="r">${fN(r.mapped.cases)}</td><td class="r">${fN(sm.sesuai.cases)}</td><td class="r">${fN(sm.rujukNaik.cases)}</td><td class="r">${fN(sm.rujukBalik.cases)}</td>${[1, 2, 3, 4].map((l) => `<td class="r">${fN(r.byLevelSim[l].tanpa.cases)}</td>`).join("")}<td class="r">${fM(sm.tanpa.idrg)}</td></tr>` : ""}
      </table>`;
    return frame(`Pergeseran 4 Tingkat RBKP & Pengurang · Hal. ${page + 1}/${pages}`, r.locus.label, body, `Pengurang keluar lokus mencakup seluruh 4 tingkat (Dasar, Madya, Utama, Paripurna) pada layanan yang di lokus tidak memiliki RS dengan kompetensi setara atau 1 tingkat di atasnya. Halaman ${page + 1} dari ${pages}.`);
  }

  function getPengurangServiceRows(r) {
    const rows = [];
    r.services.forEach((s) => {
      const levels = [];
      let cases = 0, ina = 0, idrg = 0;
      [1, 2, 3, 4].forEach((l) => {
        const t = s.sim[l].tanpa;
        if (t.cases > 0) {
          levels.push(LV[l]);
          cases += t.cases;
          ina += t.ina;
          idrg += t.idrg;
        }
      });
      if (!cases) return;
      const tops = s.providers
        .filter((p) => p.comp === s.maxComp && s.maxComp > 0)
        .sort((a, b) => b.m.total.cases - a.m.total.cases);
      const topRs = tops.length
        ? tops.slice(0, 2).map((p) => shortName(p.h.name, 26)).join("; ") + (tops.length > 2 ? ` +${tops.length - 2} RS` : "")
        : "Tidak ada RS kompeten";
      const topRsFull = tops.length ? tops.map((p) => p.h.name).join("; ") : "Tidak ada RS kompeten";
      rows.push({
        si: s.index,
        service: s.name,
        levels: levels.join(" & "),
        maxComp: s.maxComp,
        maxCompLabel: LV[s.maxComp],
        topRs,
        topRsFull,
        cases,
        ina,
        idrg,
      });
    });
    rows.sort((a, b) => b.cases - a.cases);
    return rows;
  }

  function renderSebabPengurang(r) {
    const rows = getPengurangServiceRows(r);
    const totCases = r.summary.tanpa.cases;
    const totIna = r.summary.tanpa.ina;
    const totIdrg = r.summary.tanpa.idrg;
    const top1 = rows[0];

    const body = `
      <div class="kpi-row" style="grid-template-columns:repeat(4,1fr);">
        <div class="kpi red"><div class="k-lbl">Total kasus pengurang</div><div class="k-val">${fN(totCases)}</div><div class="k-sub">${fP(ratio(totCases, r.totals.cases))} dari total kasus lokus</div></div>
        <div class="kpi orange"><div class="k-lbl">Total iDRG pengurang</div><div class="k-val">${fRp(totIdrg)}</div><div class="k-sub">INA-CBG: ${fRp(totIna)}</div></div>
        <div class="kpi teal"><div class="k-lbl">Layanan terdampak</div><div class="k-val">${rows.length} / 24</div><div class="k-sub">layanan belum punya RS setara klaim tertinggi</div></div>
        <div class="kpi violet"><div class="k-lbl">Pemicu terbesar</div><div class="k-val">${top1 ? fP(ratio(top1.cases, totCases), 1) : "–"}</div><div class="k-sub">${top1 ? `${esc(shortName(top1.service, 28))} (${fN(top1.cases)} kasus)` : "Tidak ada pengurang"}</div></div>
      </div>
      <div class="insight" style="padding:7px 14px;gap:10px;"><div class="ic" style="width:28px;height:28px;font-size:16px;">!</div><div style="font-size:12px;line-height:1.35;color:#1e293b;">Pengurang keluar lokus di ${esc(r.locus.label)} terjadi pada layanan yang belum memiliki RS dengan kompetensi setara tingkat klaim.</div></div>
      <div>
        <div class="sec-title">Rincian lengkap layanan penyebab pengurang keluar lokus</div>
        <table class="pt compact" style="font-size:11px;">
          <tr><th style="width:26px;">No</th><th>Layanan</th><th>Tingkat Klaim Pengurang</th><th>Komp. Tertinggi di Lokus</th><th>RS Tertinggi di Lokus (Layanan Ini)</th><th>Kasus Pengurang</th><th>% Pengurang</th><th>INA-CBG (M)</th><th>iDRG (M)</th></tr>
          ${rows.map((x, i) => `<tr><td class="c">${i + 1}</td><td><b>${esc(x.service)}</b></td><td class="c hl">${esc(x.levels)}</td><td class="c">${chip(x.maxComp)} ${x.maxCompLabel}</td><td style="font-size:10px;">${esc(x.topRs)}</td><td class="r hl">${fN(x.cases)}</td><td class="r">${fP(ratio(x.cases, totCases), 1)}</td><td class="r">${fM(x.ina)}</td><td class="r neg">${fM(x.idrg)}</td></tr>`).join("") || `<tr><td colspan="9" class="c muted">Tidak ada pengurang keluar lokus.</td></tr>`}
          <tr class="total"><td></td><td>TOTAL PENGURANG LOKUS (${rows.length} LAYANAN)</td><td></td><td></td><td></td><td class="r">${fN(totCases)}</td><td class="r">100,0%</td><td class="r">${fM(totIna)}</td><td class="r">${fM(totIdrg)}</td></tr>
        </table>
      </div>`;

    return frame("Rincian Penyebab Pengurang Keluar Lokus", r.locus.label, body, "Pengurang terjadi pada layanan yang belum memiliki RS berkompetensi setara tingkat klaim di lokus.");
  }

  function renderKapasitas(r) {
    const rows = [];
    r.services.forEach((s) => [1, 2, 3, 4].forEach((l) => {
      const sm = s.sim[l];
      if (sm.rujuk.cases > 0 && sm.eligibleCount > 0) rows.push({ s, l, sm });
    }));
    rows.sort((a, b) => b.sm.perRsCases - a.sm.perRsCases || b.sm.rujuk.cases - a.sm.rujuk.cases);
    const shown = rows.slice(0, 15);
    const s = r.summary;
    const rujuk = s.rujuk.cases;
    const topGain = [...r.rsImpact].sort((a, b) => b.net.cases - a.net.cases)[0];
    const topDrop = [...r.rsImpact].sort((a, b) => a.net.cases - b.net.cases)[0];
    const impactRows = [...r.rsImpact]
      .sort((a, b) => (b.masuk.cases + b.keluar.cases) - (a.masuk.cases + a.keluar.cases))
      .slice(0, 8);
    const strataRows = r.strataSummary.filter((st) => st.rsCount > 0);

    const body = `
      <div class="kpi-row" style="grid-template-columns:repeat(5,1fr);">
        <div class="kpi amber"><div class="k-lbl">Rujuk ke Komp. Lebih Tinggi</div><div class="k-val">${fN(s.rujukNaik.cases)}</div><div class="k-sub">${fRp(s.rujukNaik.idrg)} iDRG</div></div>
        <div class="kpi blue"><div class="k-lbl">Rujuk ke Komp. Lebih Rendah</div><div class="k-val">${fN(s.rujukBalik.cases)}</div><div class="k-sub">${fRp(s.rujukBalik.idrg)} iDRG ke RS Dasar/Madya</div></div>
        <div class="kpi red"><div class="k-lbl">Pengurang keluar lokus</div><div class="k-val">${fN(s.tanpa.cases)}</div><div class="k-sub">${fRp(s.tanpa.idrg)} iDRG tanpa RS kompeten</div></div>
        <div class="kpi green"><div class="k-lbl">RS naik bersih tertinggi</div><div class="k-val">${topGain && topGain.net.cases >= 0 ? "+" : "−"}${fN(Math.abs(topGain?.net.cases || 0))}</div><div class="k-sub">${esc(shortName(topGain?.name || "–", 23))} (${topGain ? `${topGain.net.cases >= 0 ? "+" : "−"}${fP(Math.abs(topGain.netCasesPct), 1)}` : "–"})</div></div>
        <div class="kpi violet"><div class="k-lbl">RS turun bersih terbesar</div><div class="k-val">${topDrop && topDrop.net.cases >= 0 ? "+" : "−"}${fN(Math.abs(topDrop?.net.cases || 0))}</div><div class="k-sub">${esc(shortName(topDrop?.name || "–", 23))} (${topDrop ? `${topDrop.net.cases >= 0 ? "+" : "−"}${fP(Math.abs(topDrop.netCasesPct), 1)}` : "–"})</div></div>
      </div>
      <div style="display:grid;grid-template-columns:1.15fr 1fr;gap:12px;flex:1;min-height:0;">
        <div>
          <div class="sec-title">Distribusi limpahan per layanan × tingkat (dibagi rata ke RS berhak)</div>
          <table class="pt compact" style="font-size:11px;">
            <tr><th>Layanan</th><th>Tingkat</th><th>Pool Limpahan</th><th>RS Berhak</th><th>Tambahan / RS</th><th>+iDRG / RS (M)</th></tr>
            ${shown.map(({ s, l, sm }) => `<tr><td>${esc(shortName(s.name, 26))}</td><td class="c">${chip(l)} ${LV[l]}</td><td class="r">${fN(sm.rujuk.cases)}</td><td class="c ok">${sm.eligibleCount} RS</td><td class="r"><b>${fPosArrow(sm.perRsCases)}</b></td><td class="r">${fPosArrow(sm.perRsIdrg, fM)}</td></tr>`).join("") || `<tr><td colspan="6" class="c muted">Tidak ada limpahan rujukan dalam lokus.</td></tr>`}
          </table>
          <div class="small muted" style="margin-top:4px;">${rows.length > shown.length ? `Menampilkan ${shown.length} dari ${rows.length} baris layanan×tingkat dengan tambahan/RS terbesar (lengkap di Excel). ` : ""}Pool Limpahan = Rujuk ke Komp. Lebih Tinggi + Rujuk ke Komp. Lebih Rendah, dibagi rata ke seluruh RS berhak.</div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <div>
            <div class="sec-title">Dampak per RS terbesar (Eksisting → RBKP &amp; iDRG)</div>
            <table class="pt compact orange" style="font-size:10px;">
              <tr><th>Rumah Sakit</th><th>Kls</th><th>Eksisting</th><th>−Keluar</th><th>+Masuk</th><th>RBKP &amp; iDRG</th><th>Net Kasus %</th><th>INA-CBG Eks (M)</th><th>iDRG (M)</th><th>Net Pend. %</th></tr>
              ${impactRows.map((o) => {
                const dlRev = delta(o.existing.ina, o.pasca.idrg, 1);
                return `<tr><td>${esc(shortName(o.name, 20))}</td><td class="c">${esc(o.cls)}</td><td class="r">${fN(o.existing.cases)}</td><td class="r ${o.keluar.cases ? "neg" : ""}">${fNegArrow(o.keluar.cases)}</td><td class="r ${o.masuk.cases ? "pos" : ""}">${fPosArrow(o.masuk.cases)}</td><td class="r"><b>${fN(o.pasca.cases)}</b></td><td class="r ${o.net.cases >= 0 ? "pos" : "neg"}">${signedPctArrow(o.netCasesPct, 1)}</td><td class="r">${fM(o.existing.ina)}</td><td class="r"><b>${fM(o.pasca.idrg)}</b></td><td class="r ${dlRev.cls}">${dlRev.txt}</td></tr>`;
              }).join("")}
            </table>
          </div>
          <div>
            <div class="sec-title">Ringkasan dampak per strata kompetensi RS</div>
            <table class="pt compact blue" style="font-size:10px;">
              <tr><th>Strata RS</th><th>RS</th><th>Eksisting</th><th>−Keluar</th><th>+Masuk</th><th>RBKP &amp; iDRG</th><th>Net Kasus %</th><th>INA-CBG Eks (M)</th><th>iDRG (M)</th><th>Net Pend. %</th></tr>
              ${strataRows.map((st) => {
                const p = ratio(st.net.cases, st.existing.cases);
                const dlRev = delta(st.existing.ina, st.pasca.idrg, 1);
                return `<tr><td><b>${st.label}</b></td><td class="c">${st.rsCount}</td><td class="r">${fN(st.existing.cases)}</td><td class="r ${st.keluar.cases ? "neg" : ""}">${fNegArrow(st.keluar.cases)}</td><td class="r ${st.masuk.cases ? "pos" : ""}">${fPosArrow(st.masuk.cases)}</td><td class="r"><b>${fN(st.pasca.cases)}</b></td><td class="r ${st.net.cases >= 0 ? "pos" : "neg"}">${signedPctArrow(p, 1)}</td><td class="r">${fM(st.existing.ina)}</td><td class="r"><b>${fM(st.pasca.idrg)}</b></td><td class="r ${dlRev.cls}">${dlRev.txt}</td></tr>`;
              }).join("")}
            </table>
          </div>
        </div>
      </div>`;
    return frame("Lonjakan & Dampak RS (RBKP · Bagi Rata)", r.locus.label, body, `Total relokasi internal ${fN(rujuk)} kasus (komp. lebih tinggi ${fN(s.rujukNaik.cases)} + komp. lebih rendah ${fN(s.rujukBalik.cases)}) dibagi rata sesuai jumlah RS berhak pada layanan terkait.`);
  }

  function renderKesimpulan(r) {
    const eksKasus = r.totals.cases;
    const eksIna = r.totals.ina;
    const eksIdrg = r.totals.idrg;

    const pascaKasus = eksKasus - r.summary.tanpa.cases;
    const pascaIdrg = eksIdrg - r.summary.tanpa.idrg;
    const dKasus = pascaKasus - eksKasus;
    const pKasus = ratio(dKasus, eksKasus);
    const dRev = pascaIdrg - eksIna;
    const pRev = ratio(dRev, eksIna);

    const rujukNaik = r.summary.rujukNaik.cases;
    const rujukBalik = r.summary.rujukBalik.cases;
    const rujukKasus = r.summary.rujuk.cases;
    const rujukIdrg = r.summary.rujuk.idrg;
    const topGain = [...r.rsImpact].sort((a, b) => b.net.cases - a.net.cases)[0];

    const sgn = (v) => (v > 0 ? "▲ " : v < 0 ? "▼ " : "");
    const signedPct = (v) => `${v > 0 ? "▲ +" : v < 0 ? "▼ −" : ""}${fP(Math.abs(v))}`;
    const signedRp = (v) => `${v > 0 ? "▲ +" : v < 0 ? "▼ −" : ""}${fRp(Math.abs(v))}`;

    const lvRows = [1, 2, 3, 4].map((l) => {
      const base = r.byLevel[l];
      const sm = r.byLevelSim[l];
      return {
        name: LV[l],
        eksK: base.cases,
        eksIna: base.ina,
        sesuaiK: sm.sesuai.cases,
        naikK: sm.rujukNaik.cases,
        balikK: sm.rujukBalik.cases,
        tanpaK: sm.tanpa.cases,
        pascaK: base.cases - sm.tanpa.cases,
        pascaIdrg: base.idrg - sm.tanpa.idrg,
      };
    });

    const body = `
      <div style="display:flex;justify-content:center;align-items:center;gap:20px;margin:2px 0 4px;">
        <div style="background-color:#2f6f74;color:#fff;padding:10px 26px;border-radius:10px;font-size:17px;font-weight:800;text-align:center;min-width:300px;box-shadow:0 3px 8px rgba(0,0,0,.08);">
          INA-CBG &amp;<br>Rujukan Berjenjang (Eksisting)
        </div>
        <div style="color:#50b094;font-size:42px;font-weight:900;line-height:1;">➔</div>
        <div style="background-color:#c4ba2b;color:#ffffff;padding:12px 26px;border-radius:10px;font-size:19px;font-weight:800;text-align:center;min-width:300px;box-shadow:0 3px 8px rgba(0,0,0,.08);">
          RBKP &amp; iDRG<br><span style="font-size:12.5px;font-weight:700;opacity:.95;">${esc(r.locus.label)}</span>
        </div>
      </div>

      <!-- KASUS -->
      <div style="margin-top:4px;">
        <div style="background-color:#2f6f74;color:#fff;padding:5px 18px;border-radius:14px 14px 0 0;display:inline-block;font-size:14px;font-weight:800;">Kasus</div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);background-color:#fff;border:1px solid #d7e0e8;border-radius:0 10px 10px 10px;overflow:hidden;text-align:center;">
          <div style="background-color:#215155;color:#fff;padding:7px;font-weight:800;font-size:13px;">Total Kasus Eksisting</div>
          <div style="background-color:#50b094;color:#fff;padding:7px;font-weight:800;font-size:13px;">Pengurang Kasus (Keluar Lokus)</div>
          <div style="background-color:#5db9ae;color:#fff;padding:7px;font-weight:800;font-size:13px;">Persentase Perubahan</div>
          <div style="background-color:#c4ba2b;color:#fff;padding:7px;font-weight:800;font-size:13px;">Total Kasus RBKP &amp; iDRG</div>

          <div style="padding:10px 8px;border-right:1px solid #eef2f6;">
            <div style="font-size:26px;font-weight:900;color:#b73239;">${fN(eksKasus)}</div>
            <div class="small muted">100% kasus eksisting lokus</div>
          </div>
          <div style="padding:10px 8px;border-right:1px solid #eef2f6;">
            <div style="font-size:26px;font-weight:900;color:${dKasus < 0 ? "#b91c1c" : "#0f766e"};">${sgn(dKasus)}${fN(Math.abs(dKasus))}</div>
            <div class="small muted">Ke komp. lebih tinggi <b>${fN(rujukNaik)}</b> · lebih rendah <b>${fN(rujukBalik)}</b></div>
          </div>
          <div style="padding:10px 8px;border-right:1px solid #eef2f6;">
            <div style="font-size:26px;font-weight:900;color:${pKasus < 0 ? "#b91c1c" : "#0f766e"};">${signedPct(pKasus)}</div>
            <div class="small muted">Proporsi relokasi internal: <b>${fP(ratio(rujukKasus, eksKasus))}</b></div>
          </div>
          <div style="padding:10px 8px;">
            <div style="font-size:26px;font-weight:900;color:#9a8f14;">${fN(pascaKasus)}</div>
            <div class="small muted">Sesuai strata ${fN(r.summary.sesuai.cases)} + relokasi ${fN(rujukKasus)}</div>
          </div>
        </div>
      </div>

      <!-- SPENDING / PENDAPATAN -->
      <div>
        <div style="background-color:#2f6f74;color:#fff;padding:5px 18px;border-radius:14px 14px 0 0;display:inline-block;font-size:14px;font-weight:800;">Spending / Pendapatan</div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);background-color:#fff;border:1px solid #d7e0e8;border-radius:0 10px 10px 10px;overflow:hidden;text-align:center;">
          <div style="background-color:#215155;color:#fff;padding:7px;font-weight:800;font-size:13px;">Spending INA-CBG Eksisting</div>
          <div style="background-color:#50b094;color:#fff;padding:7px;font-weight:800;font-size:13px;">Selisih Spending (vs INA-CBG)</div>
          <div style="background-color:#5db9ae;color:#fff;padding:7px;font-weight:800;font-size:13px;">Persentase Perubahan</div>
          <div style="background-color:#c4ba2b;color:#fff;padding:7px;font-weight:800;font-size:13px;">Spending RBKP &amp; iDRG</div>

          <div style="padding:10px 8px;border-right:1px solid #eef2f6;">
            <div style="font-size:26px;font-weight:900;color:#b73239;">${fRp(eksIna)}</div>
            <div class="small muted">iDRG Eksisting: ${fRp(eksIdrg)}</div>
          </div>
          <div style="padding:10px 8px;border-right:1px solid #eef2f6;">
            <div style="font-size:26px;font-weight:900;color:${dRev >= 0 ? "#2f855a" : "#b91c1c"};">${signedRp(dRev)}</div>
            <div class="small muted">Pengurang iDRG keluar lokus: <b>−${fRp(r.summary.tanpa.idrg)}</b></div>
          </div>
          <div style="padding:10px 8px;border-right:1px solid #eef2f6;">
            <div style="font-size:26px;font-weight:900;color:${pRev >= 0 ? "#0f766e" : "#b91c1c"};">${signedPct(pRev)}</div>
            <div class="small muted">Komp. lebih tinggi ${fRp(r.summary.rujukNaik.idrg)} · lebih rendah ${fRp(r.summary.rujukBalik.idrg)}</div>
          </div>
          <div style="padding:10px 8px;">
            <div style="font-size:26px;font-weight:900;color:#9a8f14;">${fRp(pascaIdrg)}</div>
            <div class="small muted">Total iDRG relokasi dibagi rata: ${fRp(rujukIdrg)}</div>
          </div>
        </div>
      </div>

      <!-- RINCIAN TINGKAT & INSIGHT -->
      <div style="display:grid;grid-template-columns:1.85fr 1fr;gap:14px;flex:1;min-height:0;align-items:stretch;">
        <table class="pt compact" style="font-size:10.5px;">
          <tr><th rowspan="3">Tingkat RBKP</th><th rowspan="3">Eksisting</th><th colspan="4" style="background-color:#0369a1;">Simulasi RBKP</th><th colspan="4" style="background-color:#0f766e;">RBKP &amp; iDRG di Lokus</th></tr>
          <tr><th colspan="3" style="background-color:#0284c7;">Dalam Lokus</th><th colspan="1" style="background-color:#b91c1c;">Luar Lokus</th><th rowspan="2" style="background-color:#0f766e;">Kasus</th><th rowspan="2" style="background-color:#0f766e;">Net Kasus %</th><th rowspan="2" style="background-color:#0f766e;">iDRG (M)</th><th rowspan="2" style="background-color:#0f766e;">Net Pend. %</th></tr>
          <tr><th style="background-color:#0284c7;">Sesuai Strata</th><th style="background-color:#0284c7;">Rujuk Komp. Lebih Tinggi</th><th style="background-color:#0284c7;">Rujuk Komp. Lebih Rendah</th><th style="background-color:#b91c1c;">Pengurang Kasus</th></tr>
          ${lvRows.map((x) => {
            const netK = ratio(x.pascaK - x.eksK, x.eksK);
            const dlRev = delta(x.eksIna, x.pascaIdrg, 1);
            return `<tr><td class="lvl">${x.name}</td><td class="r">${fN(x.eksK)}</td><td class="r">${fN(x.sesuaiK)}</td><td class="r">${fN(x.naikK)}</td><td class="r">${fN(x.balikK)}</td><td class="r ${x.tanpaK ? "hl" : ""}">${fN(x.tanpaK)}</td><td class="r"><b>${fN(x.pascaK)}</b></td><td class="r ${x.pascaK >= x.eksK ? "pos" : "neg"}">${signedPctArrow(netK, 1)}</td><td class="r"><b>${fM(x.pascaIdrg)}</b></td><td class="r ${dlRev.cls}">${dlRev.txt}</td></tr>`;
          }).join("")}
          <tr class="total"><td>TOTAL</td><td class="r">${fN(eksKasus)}</td><td class="r">${fN(r.summary.sesuai.cases)}</td><td class="r">${fN(rujukNaik)}</td><td class="r">${fN(rujukBalik)}</td><td class="r">${fN(r.summary.tanpa.cases)}</td><td class="r">${fN(pascaKasus)}</td><td class="r">${signedPctArrow(pKasus, 1)}</td><td class="r">${fM(pascaIdrg)}</td><td class="r">${delta(eksIna, pascaIdrg, 1).txt}</td></tr>
        </table>
        <div class="insight" style="align-items:center;"><div class="ic">!</div><ul style="font-size:12px;line-height:1.35;">
          <li>Dengan RBKP &amp; iDRG di ${esc(r.locus.label)}, tetap dilayani di lokus <b>${fN(pascaKasus)}</b> dari <b>${fN(eksKasus)}</b> kasus (${signedPct(pKasus)}; pengurang keluar lokus <b>${fN(r.summary.tanpa.cases)}</b> kasus).</li>
          <li>Terjadi pergeseran internal <b>${fN(rujukKasus)}</b> kasus (Rujuk ke Kompetensi Lebih Tinggi <b>${fN(rujukNaik)}</b> + Rujuk ke Kompetensi Lebih Rendah <b>${fN(rujukBalik)}</b>) yang dibagi rata per RS berhak; spending berubah dari <b>${fRp(eksIna)}</b> (INA-CBG) ke <b>${fRp(pascaIdrg)}</b> (${signedPct(pRev)}).</li>
          ${topGain ? `<li>Kenaikan bersih terbesar di <b>${esc(shortName(topGain.name, 26))}</b> (${topGain.net.cases >= 0 ? "+" : "−"}${fN(Math.abs(topGain.net.cases))} kasus / ${topGain.net.cases >= 0 ? "+" : "−"}${fP(Math.abs(topGain.netCasesPct), 1)}).</li>` : ""}
          <li><b>Pengurang terbesar:</b> ${explainPengurang(r, 2).textHtml}.</li>
        </ul></div>
      </div>`;

    return frame(
      "Kesimpulan: Kasus Eksisting vs RBKP & iDRG",
      r.locus.label,
      body,
      unmappedNote(r) + `Strata RBKP: setiap RS melayani tingkat kompetensinya + 1 tingkat di bawahnya; limpahan dibagi rata ke RS berhak. ${tarifNote}`
    );
  }

  function renderRekap() {
    const rows = R.loci;
    const T = R;
    const netTotK = ratio(T.pasca.cases - T.totals.cases, T.totals.cases);
    const dlTotEks = delta(T.totals.ina, T.totals.idrg, 2);
    const dlTotPasca = delta(T.totals.ina, T.pasca.idrg, 2);
    const worst = [...rows].sort((a, b) => ratio(b.summary.tanpa.cases, b.totals.cases) - ratio(a.summary.tanpa.cases, a.totals.cases))[0];
    const best = [...rows].sort((a, b) => ratio(a.summary.tanpa.cases, a.totals.cases) - ratio(b.summary.tanpa.cases, b.totals.cases))[0];
    const relokasiTotal = T.rujukNaik.cases + T.rujukBalik.cases;
    const body = `
      <div style="display:grid;grid-template-columns:1fr auto 1fr;gap:16px;align-items:center;">
        <div class="kpi teal">
          <div class="k-lbl">Kasus Eksisting</div>
          <div class="k-val">${fN(T.totals.cases)}</div>
          <div class="k-sub">${fN(T.rsCount)} RS aktif · INA-CBG: <b>${fRp(T.totals.ina)}</b> · iDRG Eks: <b>${fRp(T.totals.idrg)}</b> (${dlTotEks.txt})</div>
        </div>
        <div style="font-size:40px;font-weight:900;color:#0f766e;line-height:1;">➔</div>
        <div class="kpi green">
          <div class="k-lbl">RBKP &amp; iDRG</div>
          <div class="k-val">${fN(T.pasca.cases)} <span style="font-size:15px;font-weight:800;color:${T.pasca.cases >= T.totals.cases ? "#15803d" : "#b91c1c"};">(${signedPctArrow(netTotK, 2)})</span></div>
          <div class="k-sub">RBKP &amp; iDRG: <b>${fRp(T.pasca.idrg)}</b> (<span style="color:${dlTotPasca.d >= 0 ? "#15803d" : "#b91c1c"};font-weight:800;">${dlTotPasca.txt}</span> vs INA-CBG)</div>
        </div>
      </div>
      <div>
        <div class="sec-title">1. Sebaran Kasus &amp; Nilai Klaim Eksisting (4 Lokus)</div>
        <table class="pt compact blue" style="font-size:11.5px;">
          <tr><th>Lokus</th><th>RS</th><th>Dasar</th><th>Madya</th><th>Utama</th><th>Paripurna</th><th>Total Kasus</th><th>INA-CBG Eks (M)</th><th>iDRG Eks (M)</th><th>Selisih %</th></tr>
          ${rows.map((r) => {
            const dlEks = delta(r.totals.ina, r.totals.idrg, 2);
            return `<tr><td><b>${esc(r.locus.label)}</b></td><td class="c">${r.hospitals.length}</td>${[1, 2, 3, 4].map((l) => `<td class="r">${fN(r.byLevel[l].cases)}</td>`).join("")}<td class="r"><b>${fN(r.totals.cases)}</b></td><td class="r">${fM(r.totals.ina)}</td><td class="r">${fM(r.totals.idrg)}</td><td class="r ${dlEks.cls}">${dlEks.txt}</td></tr>`;
          }).join("")}
          <tr class="total"><td>TOTAL 4 LOKUS</td><td class="c">${T.rsCount}</td>${[1, 2, 3, 4].map((l) => `<td class="r">${fN(T.byLevel[l].cases)}</td>`).join("")}<td class="r">${fN(T.totals.cases)}</td><td class="r">${fM(T.totals.ina)}</td><td class="r">${fM(T.totals.idrg)}</td><td class="r">${dlTotEks.txt}</td></tr>
        </table>
      </div>
      <div>
        <div class="sec-title">2. Simulasi RBKP (Dalam Lokus vs Luar Lokus) &amp; Dampak RBKP &amp; iDRG</div>
        <table class="pt compact" style="font-size:11.5px;">
          <tr><th rowspan="3">Lokus</th><th rowspan="3">RS</th><th rowspan="3">Eksisting</th><th colspan="4" style="background-color:#0369a1;">Simulasi RBKP</th><th colspan="4" style="background-color:#0f766e;">RBKP &amp; iDRG di Lokus</th></tr>
          <tr><th colspan="3" style="background-color:#0284c7;">Dalam Lokus</th><th colspan="1" style="background-color:#b91c1c;">Luar Lokus</th><th rowspan="2" style="background-color:#0f766e;">Kasus</th><th rowspan="2" style="background-color:#0f766e;">Net Kasus %</th><th rowspan="2" style="background-color:#0f766e;">iDRG (M)</th><th rowspan="2" style="background-color:#0f766e;">Net Pend. %</th></tr>
          <tr><th style="background-color:#0284c7;">Sesuai Strata</th><th style="background-color:#0284c7;">Rujuk Komp. Lebih Tinggi</th><th style="background-color:#0284c7;">Rujuk Komp. Lebih Rendah</th><th style="background-color:#b91c1c;">Pengurang Kasus</th></tr>
          ${rows.map((r) => {
            const s = r.summary, pascaK = r.totals.cases - s.tanpa.cases, pascaI = r.totals.idrg - s.tanpa.idrg;
            const netK = ratio(pascaK - r.totals.cases, r.totals.cases);
            const dlP = delta(r.totals.ina, pascaI, 2);
            return `<tr><td><b>${esc(r.locus.label)}</b></td><td class="c">${r.hospitals.length}</td><td class="r">${fN(r.totals.cases)}</td>
              <td class="r">${fN(s.sesuai.cases)}</td><td class="r">${fN(s.rujukNaik.cases)}</td><td class="r">${fN(s.rujukBalik.cases)}</td>
              <td class="r hl">${fN(s.tanpa.cases)}</td>
              <td class="r"><b>${fN(pascaK)}</b></td><td class="r ${pascaK >= r.totals.cases ? "pos" : "neg"}">${signedPctArrow(netK, 2)}</td><td class="r"><b>${fM(pascaI)}</b></td><td class="r ${dlP.cls}">${dlP.txt}</td></tr>`;
          }).join("")}
          <tr class="total"><td>TOTAL 4 LOKUS</td><td class="c">${T.rsCount}</td><td class="r">${fN(T.totals.cases)}</td><td class="r">${fN(T.sesuai.cases)}</td><td class="r">${fN(T.rujukNaik.cases)}</td><td class="r">${fN(T.rujukBalik.cases)}</td><td class="r">${fN(T.tanpa.cases)}</td><td class="r">${fN(T.pasca.cases)}</td><td class="r">${signedPctArrow(netTotK, 2)}</td><td class="r">${fM(T.pasca.idrg)}</td><td class="r">${dlTotPasca.txt}</td></tr>
        </table>
      </div>
      <div class="insight"><div class="ic">!</div><ul style="font-size:12px;line-height:1.4;">
        <li>Dari total <b>${fN(T.totals.cases)}</b> kasus eksisting (${fN(T.rsCount)} RS), sebanyak <b>${fN(T.pasca.cases)}</b> kasus (<b>${fP(ratio(T.pasca.cases, T.totals.cases), 2)}</b>; ${signedPctArrow(netTotK, 2)}) tetap terlayani di dalam lokus — terdiri atas <b>${fN(T.sesuai.cases)}</b> sesuai strata dan <b>${fN(relokasiTotal)}</b> relokasi internal (naik <b>${fN(T.rujukNaik.cases)}</b>, rendah <b>${fN(T.rujukBalik.cases)}</b>).</li>
        <li>Pengurang keluar lokus mencapai <b>${fN(T.tanpa.cases)}</b> kasus (<b>${fP(ratio(T.tanpa.cases, T.totals.cases), 2)}</b>), tertinggi di <b>${esc(worst.locus.label)}</b> (${fN(worst.summary.tanpa.cases)} kasus / ${fP(ratio(worst.summary.tanpa.cases, worst.totals.cases), 1)}) dan terendah di <b>${esc(best.locus.label)}</b> (${fN(best.summary.tanpa.cases)} kasus / ${fP(ratio(best.summary.tanpa.cases, best.totals.cases), 1)}).</li>
        <li>Total klaim berubah dari <b>${fRp(T.totals.ina)}</b> (INA-CBG Eksisting) menjadi <b>${fRp(T.pasca.idrg)}</b> (RBKP &amp; iDRG, <b>${dlTotPasca.txt}</b>), dengan efisiensi terbesar dipicu pengurang keluar lokus senilai <b>${fRp(T.tanpa.idrg)}</b>.</li>
      </ul></div>`;
    return frame("Rekap Penjumlahan 4 Lokus Piloting", "", body, `RBKP & iDRG di Lokus = Sesuai strata + Rujuk ke kompetensi lebih tinggi + Rujuk ke kompetensi lebih rendah (dibagi rata ke RS berhak per layanan). ${tarifNote}`);
  }

  // ---------- executive simulation slides ----------
  function renderExecCover() {
    const cards = R.loci.map((r) => {
      const s = r.summary;
      const pascaK = r.totals.cases - s.tanpa.cases;
      const pascaI = r.totals.idrg - s.tanpa.idrg;
      const dl = delta(r.totals.ina, pascaI);
      return `<div class="locus-card"><h3>${esc(r.locus.label)} <span class="small muted" style="font-weight:700;">(${r.hospitals.length} RS)</span></h3>
        <div class="row"><span>Kasus Eksisting → RBKP &amp; iDRG</span><b>${fN(r.totals.cases)} → ${fN(pascaK)}</b></div>
        <div class="row"><span>INA-CBG Eksisting</span><b>${fRp(r.totals.ina)}</b></div>
        <div class="row"><span>RBKP &amp; iDRG (Rp)</span><b>${fRp(pascaI)} <span class="${dl.cls}">(${dl.txt})</span></b></div>
        <div class="row"><span>Pengurang Keluar Lokus</span><b class="neg">${fN(s.tanpa.cases)} (${fP(ratio(s.tanpa.cases, r.totals.cases), 1)})</b></div>
      </div>`;
    }).join("");
    const dl = delta(R.totals.ina, R.pasca.idrg);
    const body = `
      <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(360px,31%);gap:16px;flex:1;min-height:0;">
        <div style="display:flex;flex-direction:column;gap:10px;min-height:0;">
          <div class="map-box" data-map="all" style="flex:1;"></div>
          <div class="kpi-row" style="grid-template-columns:repeat(4,1fr);">
            <div class="kpi teal"><div class="k-lbl">RS & Kasus Eksisting</div><div class="k-val">${fN(R.totals.cases)}</div><div class="k-sub">${fN(R.rsCount)} RS aktif di 4 lokus</div></div>
            <div class="kpi orange"><div class="k-lbl">INA-CBG Eksisting</div><div class="k-val">${fRp(R.totals.ina)}</div><div class="k-sub">iDRG eksisting: ${fRp(R.totals.idrg)}</div></div>
            <div class="kpi green"><div class="k-lbl">RBKP &amp; iDRG (Kasus)</div><div class="k-val">${fN(R.pasca.cases)}</div><div class="k-sub">${fP(ratio(R.pasca.cases, R.totals.cases), 1)} tetap dilayani di lokus</div></div>
            <div class="kpi blue"><div class="k-lbl">RBKP &amp; iDRG (Rp)</div><div class="k-val">${fRp(R.pasca.idrg)}</div><div class="k-sub">${dl.txt} vs INA-CBG eksisting</div></div>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;">${cards}</div>
      </div>`;
    return frame("Paparan Pimpinan: Simulasi Market Share 4 Lokus Piloting", "", body, `Data Uji Coba iDRG periode 15 Okt 2025 – 14 Okt 2026. ${tarifNote}`);
  }

  function renderExecKesimpulan() {
    const T = R;
    const netCases = ratio(T.pasca.cases - T.totals.cases, T.totals.cases);
    const netSpending = delta(T.totals.ina, T.pasca.idrg, 1);
    const rows = T.loci.map((r) => {
      const s = r.summary;
      const pascaCases = r.totals.cases - s.tanpa.cases;
      const pascaIdrg = r.totals.idrg - s.tanpa.idrg;
      return { r, s, pascaCases, pascaIdrg, netCases: ratio(pascaCases - r.totals.cases, r.totals.cases), netSpending: delta(r.totals.ina, pascaIdrg, 1) };
    });
    const body = `
      <div class="kpi-row" style="grid-template-columns:repeat(4,1fr);">
        <div class="kpi teal"><div class="k-lbl">Kasus Eksisting</div><div class="k-val">${fN(T.totals.cases)}</div><div class="k-sub">4 lokus · ${fN(T.rsCount)} RS</div></div>
        <div class="kpi green"><div class="k-lbl">Kasus RBKP &amp; iDRG</div><div class="k-val">${fN(T.pasca.cases)}</div><div class="k-sub">Perubahan ${signedPctArrow(netCases, 1)}</div></div>
        <div class="kpi blue"><div class="k-lbl">Relokasi Dalam Lokus</div><div class="k-val">${fN(T.rujuk.cases)}</div><div class="k-sub">Rujuk ke kompetensi lebih tinggi atau lebih rendah</div></div>
        <div class="kpi red"><div class="k-lbl">Pengurang Keluar Lokus</div><div class="k-val">${fN(T.tanpa.cases)}</div><div class="k-sub">${fP(ratio(T.tanpa.cases, T.totals.cases), 1)} dari kasus eksisting</div></div>
      </div>
      <div class="sec-title">Perbandingan Kasus dan Spending per Lokus</div>
      <table class="pt compact" style="font-size:11px;">
        <tr><th>Lokus</th><th>RS</th><th>Kasus Eksisting</th><th>Rujuk ke Komp. Lebih Tinggi</th><th>Rujuk ke Komp. Lebih Rendah</th><th>Pengurang</th><th>Kasus RBKP &amp; iDRG</th><th>Perubahan Kasus</th><th>INA-CBG Eks (M)</th><th>iDRG (M)</th><th>Net Spending</th></tr>
        ${rows.map(({ r, s, pascaCases, pascaIdrg, netCases: locusNetCases, netSpending: locusNetSpending }) => `<tr><td><b>${esc(r.locus.label)}</b></td><td class="c">${r.hospitals.length}</td><td class="r">${fN(r.totals.cases)}</td><td class="r">${fN(s.rujukNaik.cases)}</td><td class="r">${fN(s.rujukBalik.cases)}</td><td class="r ${s.tanpa.cases ? "neg" : ""}">${fN(s.tanpa.cases)}</td><td class="r"><b>${fN(pascaCases)}</b></td><td class="r ${locusNetCases >= 0 ? "pos" : "neg"}">${signedPctArrow(locusNetCases, 1)}</td><td class="r">${fM(r.totals.ina)}</td><td class="r"><b>${fM(pascaIdrg)}</b></td><td class="r ${locusNetSpending.cls}">${locusNetSpending.txt}</td></tr>`).join("")}
        <tr class="total"><td>TOTAL 4 LOKUS</td><td class="c">${T.rsCount}</td><td class="r">${fN(T.totals.cases)}</td><td class="r">${fN(T.rujukNaik.cases)}</td><td class="r">${fN(T.rujukBalik.cases)}</td><td class="r">${fN(T.tanpa.cases)}</td><td class="r">${fN(T.pasca.cases)}</td><td class="r">${signedPctArrow(netCases, 1)}</td><td class="r">${fM(T.totals.ina)}</td><td class="r">${fM(T.pasca.idrg)}</td><td class="r">${netSpending.txt}</td></tr>
      </table>
      <div class="insight" style="align-items:center;margin-top:8px;"><div class="ic">!</div><ul style="font-size:13px;line-height:1.4;">
        <li>Dari <b>${fN(T.totals.cases)}</b> kasus eksisting, <b>${fN(T.pasca.cases)}</b> kasus tetap tertangani di 4 lokus setelah simulasi RBKP.</li>
        <li><b>${fN(T.rujuk.cases)}</b> kasus berpindah antar-RS di dalam lokus; <b>${fN(T.tanpa.cases)}</b> kasus menjadi pengurang karena tidak ada RS kompeten di lokus.</li>
        <li>Baseline spending memakai total tarif INA-CBG <b>${fRp(T.totals.ina)}</b>; spending RBKP &amp; iDRG sebesar <b>${fRp(T.pasca.idrg)}</b> (${netSpending.txt} terhadap INA-CBG).</li>
      </ul></div>`;
    return frame("Kesimpulan: Kasus Eksisting vs RBKP & iDRG", "", body, `Simulasi RBKP: kasus dialihkan ke RS berkompetensi sesuai strata; limpahan dibagi rata ke RS berhak. ${tarifNote}`);
  }

  function renderExecSkema() {
    const T = R;
    const strata = [
      { title: "Kompetensi Dasar", bg: "#dbeafe", bd: "#3b82f6", tx: "#1e40af", serve: "Melayani tingkat Dasar", note: "Kasus Madya/Utama/Paripurna dirujuk ke kompetensi lebih tinggi." },
      { title: "Kompetensi Madya", bg: "#dcfce7", bd: "#16a34a", tx: "#166534", serve: "Melayani Dasar + Madya", note: "Menerima limpahan Dasar dari RS Utama/Paripurna (bagi rata)." },
      { title: "Kompetensi Utama", bg: "#fef3c7", bd: "#d97706", tx: "#92400e", serve: "Melayani Madya + Utama", note: "Melepas kasus Dasar ke RS Dasar/Madya; kasus Paripurna naik." },
      { title: "Kompetensi Paripurna", bg: "#fde2e1", bd: "#dc2626", tx: "#9f1239", serve: "Melayani Utama + Paripurna", note: "Fokus kasus berat; kasus Dasar & Madya dirujuk ke strata bawah." },
    ];
    const body = `
      <div class="exec-flow">
        ${strata.map((s) => `<div class="exec-box" style="border-top:6px solid ${s.bd};">
          <div style="display:inline-block;align-self:flex-start;padding:3px 10px;border-radius:999px;background:${s.bg};color:${s.tx};font-weight:800;font-size:12px;">STRATA RBKP</div>
          <h4>${s.title}</h4>
          <div class="exec-arrow">${s.serve}</div>
          <div class="small muted" style="line-height:1.4;">${s.note}</div>
        </div>`).join("")}
      </div>
      <div class="kpi-row" style="grid-template-columns:repeat(4,1fr);">
        <div class="kpi green"><div class="k-lbl">1. Sesuai Strata RS Asal</div><div class="k-val">${fN(T.sesuai.cases)}</div><div class="k-sub">${fP(ratio(T.sesuai.cases, T.totals.cases))} · ${fRp(T.sesuai.idrg)} iDRG</div></div>
        <div class="kpi amber"><div class="k-lbl">2. Rujuk ke Komp. Lebih Tinggi</div><div class="k-val">${fN(T.rujukNaik.cases)}</div><div class="k-sub">${fP(ratio(T.rujukNaik.cases, T.totals.cases))} · ${fRp(T.rujukNaik.idrg)} iDRG</div></div>
        <div class="kpi blue"><div class="k-lbl">3. Rujuk ke Komp. Lebih Rendah</div><div class="k-val">${fN(T.rujukBalik.cases)}</div><div class="k-sub">${fP(ratio(T.rujukBalik.cases, T.totals.cases))} · ${fRp(T.rujukBalik.idrg)} iDRG</div></div>
        <div class="kpi red"><div class="k-lbl">4. Pengurang Keluar Lokus</div><div class="k-val">${fN(T.tanpa.cases)}</div><div class="k-sub">${fP(ratio(T.tanpa.cases, T.totals.cases))} · ${fRp(T.tanpa.idrg)} iDRG</div></div>
      </div>
      <div style="display:grid;grid-template-columns:1.35fr 1fr;gap:14px;flex:1;min-height:0;">
        <table class="pt compact" style="font-size:11.5px;">
          <tr><th>Tingkat Klaim (4 Lokus)</th><th>Kasus Eksisting</th><th>INA-CBG Eks (M)</th><th>Sesuai Strata</th><th>Rujuk Komp. Lebih Tinggi</th><th>Rujuk Komp. Lebih Rendah</th><th>Pengurang</th><th>Kasus RBKP &amp; iDRG</th><th>iDRG (M)</th><th>Net Pend. %</th></tr>
          ${[1, 2, 3, 4].map((l) => {
            const b = T.byLevel[l];
            const sumS = (k) => T.loci.reduce((a, r) => a + r.byLevelSim[l][k].cases, 0);
            const ses = sumS("sesuai"), nk = sumS("rujukNaik"), bl = sumS("rujukBalik"), tn = sumS("tanpa");
            const pascaIdrg = T.loci.reduce((a, r) => a + (r.byLevel[l].idrg - r.byLevelSim[l].tanpa.idrg), 0);
            const dlRev = delta(b.ina, pascaIdrg, 1);
            return `<tr><td class="lvl">${LV[l]}</td><td class="r">${fN(b.cases)}</td><td class="r">${fM(b.ina)}</td><td class="r">${fN(ses)}</td><td class="r">${fN(nk)}</td><td class="r">${fN(bl)}</td><td class="r ${tn ? "neg" : ""}">${fN(tn)}</td><td class="r"><b>${fN(b.cases - tn)}</b></td><td class="r"><b>${fM(pascaIdrg)}</b></td><td class="r ${dlRev.cls}">${dlRev.txt}</td></tr>`;
          }).join("")}
          <tr class="total"><td>TOTAL 4 LOKUS</td><td class="r">${fN(T.totals.cases)}</td><td class="r">${fM(T.totals.ina)}</td><td class="r">${fN(T.sesuai.cases)}</td><td class="r">${fN(T.rujukNaik.cases)}</td><td class="r">${fN(T.rujukBalik.cases)}</td><td class="r">${fN(T.tanpa.cases)}</td><td class="r">${fN(T.pasca.cases)}</td><td class="r">${fM(T.pasca.idrg)}</td><td class="r">${delta(T.totals.ina, T.pasca.idrg, 1).txt}</td></tr>
        </table>
        <div class="insight" style="align-items:center;"><div class="ic">!</div><ul style="font-size:13px;line-height:1.4;">
          <li>Setiap RS diprioritaskan melayani kasus sesuai kompetensinya dan maksimal <b>1 tingkat di bawahnya</b>.</li>
          <li>Limpahan kasus (<b>${fN(T.rujuk.cases)} kasus</b> gabungan rujuk ke kompetensi lebih tinggi &amp; lebih rendah) <b>dibagi rata</b> ke seluruh RS yang berhak pada layanan tersebut di lokus yang sama.</li>
          <li>Kasus tanpa RS berhak di lokus (<b>${fN(T.tanpa.cases)} kasus</b> / ${fP(ratio(T.tanpa.cases, T.totals.cases))}) menjadi <b>pengurang keluar lokus</b>.</li>
        </ul></div>
      </div>`;
    return frame("Skema Simulasi RBKP (Data Agregat 4 Lokus)", "", body, `Data Uji Coba iDRG (${fN(T.totals.cases)} kasus, ${T.rsCount} RS).`);
  }

  function renderExecAgregat() {
    const T = R;
    const dK = T.pasca.cases - T.totals.cases, pK = ratio(dK, T.totals.cases);
    const dR = T.pasca.idrg - T.totals.ina, pR = ratio(dR, T.totals.ina);
    const sgn = (v) => (v > 0 ? "▲ " : v < 0 ? "▼ " : "");
    const signedPct = (v) => `${v > 0 ? "▲ +" : v < 0 ? "▼ −" : ""}${fP(Math.abs(v))}`;
    const signedRp = (v) => `${v > 0 ? "▲ +" : v < 0 ? "▼ −" : ""}${fRp(Math.abs(v))}`;
    const body = `
      <div style="display:flex;justify-content:center;align-items:center;gap:20px;">
        <div style="background:#2f6f74;color:#fff;padding:10px 26px;border-radius:10px;font-size:17px;font-weight:800;text-align:center;min-width:300px;">INA-CBG &amp; Rujukan Berjenjang (Eksisting)</div>
        <div style="color:#50b094;font-size:40px;font-weight:900;line-height:1;">➔</div>
        <div style="background:#c4ba2b;color:#fff;padding:10px 26px;border-radius:10px;font-size:18px;font-weight:800;text-align:center;min-width:300px;">RBKP &amp; iDRG (4 Lokus)</div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">
        <div>
          <div style="background:#2f6f74;color:#fff;padding:4px 14px;border-radius:10px 10px 0 0;display:inline-block;font-size:13px;font-weight:800;">Total Kasus (4 Lokus)</div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);background:#fff;border:1px solid #d7e0e8;border-radius:0 10px 10px 10px;overflow:hidden;text-align:center;">
            <div style="background:#215155;color:#fff;padding:6px;font-weight:800;font-size:12px;">Eksisting</div>
            <div style="background:#50b094;color:#fff;padding:6px;font-weight:800;font-size:12px;">Pengurang Keluar Lokus</div>
            <div style="background:#c4ba2b;color:#fff;padding:6px;font-weight:800;font-size:12px;">RBKP &amp; iDRG</div>
            <div style="padding:10px 6px;"><div style="font-size:23px;font-weight:900;color:#b73239;">${fN(T.totals.cases)}</div><div class="small muted">118 RS aktif</div></div>
            <div style="padding:10px 6px;border-left:1px solid #eef2f6;"><div style="font-size:23px;font-weight:900;color:#b91c1c;">${sgn(dK)}${fN(Math.abs(dK))}</div><div class="small muted">${signedPct(pK)}</div></div>
            <div style="padding:10px 6px;border-left:1px solid #eef2f6;"><div style="font-size:23px;font-weight:900;color:#9a8f14;">${fN(T.pasca.cases)}</div><div class="small muted">Relokasi internal: ${fN(T.rujuk.cases)}</div></div>
          </div>
        </div>
        <div>
          <div style="background:#2f6f74;color:#fff;padding:4px 14px;border-radius:10px 10px 0 0;display:inline-block;font-size:13px;font-weight:800;">Total Spending (4 Lokus)</div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);background:#fff;border:1px solid #d7e0e8;border-radius:0 10px 10px 10px;overflow:hidden;text-align:center;">
            <div style="background:#215155;color:#fff;padding:6px;font-weight:800;font-size:12px;">INA-CBG Eksisting</div>
            <div style="background:#50b094;color:#fff;padding:6px;font-weight:800;font-size:12px;">Selisih vs INA-CBG</div>
            <div style="background:#c4ba2b;color:#fff;padding:6px;font-weight:800;font-size:12px;">RBKP &amp; iDRG</div>
            <div style="padding:10px 6px;"><div style="font-size:23px;font-weight:900;color:#b73239;">${fRp(T.totals.ina)}</div><div class="small muted">iDRG Eks: ${fRp(T.totals.idrg)}</div></div>
            <div style="padding:10px 6px;border-left:1px solid #eef2f6;"><div style="font-size:23px;font-weight:900;color:${dR >= 0 ? "#2f855a" : "#b91c1c"};">${signedRp(dR)}</div><div class="small muted">${signedPct(pR)}</div></div>
            <div style="padding:10px 6px;border-left:1px solid #eef2f6;"><div style="font-size:23px;font-weight:900;color:#9a8f14;">${fRp(T.pasca.idrg)}</div><div class="small muted">Pengurang iDRG: −${fRp(T.tanpa.idrg)}</div></div>
          </div>
        </div>
      </div>
      <table class="pt compact" style="font-size:11.5px;">
        <tr><th rowspan="3">Lokus Piloting</th><th rowspan="3">RS</th><th rowspan="3">Eksisting</th><th colspan="4" style="background-color:#0369a1;">Simulasi RBKP</th><th colspan="4" style="background-color:#0f766e;">RBKP &amp; iDRG di Lokus</th></tr>
        <tr><th colspan="3" style="background-color:#0284c7;">Dalam Lokus</th><th colspan="1" style="background-color:#b91c1c;">Luar Lokus</th><th rowspan="2" style="background-color:#0f766e;">Kasus</th><th rowspan="2" style="background-color:#0f766e;">Net Kasus %</th><th rowspan="2" style="background-color:#0f766e;">iDRG (M)</th><th rowspan="2" style="background-color:#0f766e;">Net Pend. %</th></tr>
        <tr><th style="background-color:#0284c7;">Sesuai Strata</th><th style="background-color:#0284c7;">Rujuk Komp. Lebih Tinggi</th><th style="background-color:#0284c7;">Rujuk Komp. Lebih Rendah</th><th style="background-color:#b91c1c;">Pengurang Kasus</th></tr>
        ${T.loci.map((r) => {
          const s = r.summary, pascaK = r.totals.cases - s.tanpa.cases, pascaI = r.totals.idrg - s.tanpa.idrg;
          const netK = ratio(pascaK - r.totals.cases, r.totals.cases);
          const dlP = delta(r.totals.ina, pascaI, 2);
          return `<tr><td><b>${esc(r.locus.label)}</b></td><td class="c">${r.hospitals.length}</td><td class="r">${fN(r.totals.cases)}</td>
            <td class="r">${fN(s.sesuai.cases)}</td><td class="r">${fN(s.rujukNaik.cases)}</td><td class="r">${fN(s.rujukBalik.cases)}</td><td class="r hl">${fN(s.tanpa.cases)}</td>
            <td class="r"><b>${fN(pascaK)}</b></td><td class="r ${pascaK >= r.totals.cases ? "pos" : "neg"}">${signedPctArrow(netK, 2)}</td><td class="r"><b>${fM(pascaI)}</b></td><td class="r ${dlP.cls}">${dlP.txt}</td></tr>`;
        }).join("")}
        <tr class="total"><td>TOTAL 4 LOKUS</td><td class="c">${T.rsCount}</td><td class="r">${fN(T.totals.cases)}</td><td class="r">${fN(T.sesuai.cases)}</td><td class="r">${fN(T.rujukNaik.cases)}</td><td class="r">${fN(T.rujukBalik.cases)}</td><td class="r">${fN(T.tanpa.cases)}</td><td class="r">${fN(T.pasca.cases)}</td><td class="r">${signedPctArrow(pK, 2)}</td><td class="r">${fM(T.pasca.idrg)}</td><td class="r">${delta(T.totals.ina, T.pasca.idrg, 2).txt}</td></tr>
      </table>`;
    return frame("Dampak Agregat 4 Lokus: Eksisting vs RBKP & iDRG", "", body, `${tarifNote} Pengurang Keluar = kasus tanpa RS berhak di lokus pada layanan tersebut.`);
  }

  function renderExecLocus(r) {
    const s = r.summary;
    const pascaK = r.totals.cases - s.tanpa.cases, pascaI = r.totals.idrg - s.tanpa.idrg;
    const dlK = ratio(pascaK - r.totals.cases, r.totals.cases);
    const dlR = delta(r.totals.ina, pascaI);
    const strataRows = r.strataSummary.filter((st) => st.rsCount > 0);
    const topSvcs = [...r.services].sort((a, b) => (b.summary.rujuk.cases + b.summary.tanpa.cases) - (a.summary.rujuk.cases + a.summary.tanpa.cases)).slice(0, 5);
    const topGain = [...r.rsImpact].sort((a, b) => b.net.cases - a.net.cases)[0];
    const cc = r.classCounts;
    const body = `
      <div style="display:grid;grid-template-columns:minmax(320px,34%) minmax(0,1fr);gap:16px;flex:1;min-height:0;">
        <div style="display:flex;flex-direction:column;gap:8px;min-height:0;">
          <div class="map-box" data-map="${r.locus.id}" style="flex:1;min-height:220px;">
            <div class="map-legend"><span><i style="background:#dc2626"></i>Kelas A (${cc.A}) · <i style="background:#ea580c"></i>B (${cc.B}) · <i style="background:#0284c7"></i>C (${cc.C}) · <i style="background:#16a34a"></i>D (${cc.D})</span></div>
          </div>
          <div class="kpi-row" style="grid-template-columns:1fr 1fr;">
            <div class="kpi teal"><div class="k-lbl">Kasus Eks → RBKP &amp; iDRG</div><div class="k-val" style="font-size:18px;">${fN(r.totals.cases)} → ${fN(pascaK)}</div><div class="k-sub">${signedPctArrow(dlK, 2)}</div></div>
            <div class="kpi orange"><div class="k-lbl">INA-CBG → RBKP &amp; iDRG</div><div class="k-val" style="font-size:18px;">${fRp(r.totals.ina)} → ${fRp(pascaI)}</div><div class="k-sub">${dlR.txt} vs INA-CBG</div></div>
            <div class="kpi blue"><div class="k-lbl">Relokasi Internal (Bagi Rata)</div><div class="k-val" style="font-size:18px;">${fN(s.rujuk.cases)}</div><div class="k-sub">Tinggi: ${fN(s.rujukNaik.cases)} · Rendah: ${fN(s.rujukBalik.cases)}</div></div>
            <div class="kpi red"><div class="k-lbl">Pengurang Keluar Lokus</div><div class="k-val" style="font-size:18px;">${fN(s.tanpa.cases)}</div><div class="k-sub">${fRp(s.tanpa.idrg)} iDRG</div></div>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;min-height:0;">
          <div>
            <div class="sec-title">Dampak per strata kompetensi RS (${r.hospitals.length} RS aktif)</div>
            <table class="pt compact blue" style="font-size:11px;">
              <tr><th>Strata RS</th><th>RS</th><th>Eksisting</th><th>−Keluar</th><th>+Masuk</th><th>RBKP &amp; iDRG</th><th>Net Kasus %</th><th>INA-CBG Eks (M)</th><th>iDRG (M)</th><th>Net Pend. %</th></tr>
              ${strataRows.map((st) => {
                const p = ratio(st.net.cases, st.existing.cases);
                const dlRev = delta(st.existing.ina, st.pasca.idrg, 1);
                return `<tr><td><b>${st.label}</b></td><td class="c">${st.rsCount}</td><td class="r">${fN(st.existing.cases)}</td><td class="r ${st.keluar.cases ? "neg" : ""}">${fNegArrow(st.keluar.cases)}</td><td class="r ${st.masuk.cases ? "pos" : ""}">${fPosArrow(st.masuk.cases)}</td><td class="r"><b>${fN(st.pasca.cases)}</b></td><td class="r ${st.net.cases >= 0 ? "pos" : "neg"}">${signedPctArrow(p, 1)}</td><td class="r">${fM(st.existing.ina)}</td><td class="r"><b>${fM(st.pasca.idrg)}</b></td><td class="r ${dlRev.cls}">${dlRev.txt}</td></tr>`;
              }).join("")}
            </table>
          </div>
          <div>
            <div class="sec-title">5 Besar layanan dengan pergeseran / pengurang terbesar</div>
            <table class="pt compact" style="font-size:11px;">
              <tr><th>Layanan</th><th>Eksisting</th><th>Rujuk Komp. Lebih Tinggi</th><th>Rujuk Komp. Lebih Rendah</th><th>Pengurang</th><th>INA-CBG Eks (M)</th><th>iDRG (M)</th><th>Net Pend. %</th></tr>
              ${topSvcs.map((x) => {
                const dlRev = delta(x.total.ina, x.summary.dapat.idrg, 1);
                return `<tr><td>${esc(shortName(x.name, 30))}</td><td class="r">${fN(x.total.cases)}</td><td class="r">${fN(x.summary.rujukNaik.cases)}</td><td class="r">${fN(x.summary.rujukBalik.cases)}</td><td class="r ${x.summary.tanpa.cases ? "hl" : ""}">${fN(x.summary.tanpa.cases)}</td><td class="r">${fM(x.total.ina)}</td><td class="r"><b>${fM(x.summary.dapat.idrg)}</b></td><td class="r ${dlRev.cls}">${dlRev.txt}</td></tr>`;
              }).join("")}
            </table>
          </div>
          <div class="insight" style="margin-top:auto;"><div class="ic">!</div><ul style="font-size:12.5px;line-height:1.35;">
            <li>Dengan RBKP &amp; iDRG di ${esc(r.locus.label)}: <b>${fN(pascaK)}</b> kasus dilayani di lokus dengan spending iDRG <b>${fRp(pascaI)}</b> (${dlR.txt} vs INA-CBG <b>${fRp(r.totals.ina)}</b>).</li>
            ${topGain ? `<li>RS kenaikan bersih terbesar: <b>${esc(topGain.name)}</b> (${topGain.net.cases >= 0 ? "+" : "−"}${fN(Math.abs(topGain.net.cases))} kasus / ${topGain.net.cases >= 0 ? "+" : "−"}${fP(Math.abs(topGain.netCasesPct), 1)}, RBKP &amp; iDRG ${fRp(topGain.pasca.idrg)}).</li>` : ""}
            <li>Penyebab pengurang terbesar: ${explainPengurang(r, 2).textHtml}.</li>
          </ul></div>
        </div>
      </div>`;
    return frame("Scorecard Simulasi RBKP", r.locus.label, body, `${unmappedNote(r)}${tarifNote}`);
  }

  function renderExecSorotan() {
    const gapRows = [];
    R.loci.forEach((r) => {
      getPengurangServiceRows(r).slice(0, 3).forEach((x) => {
        gapRows.push({ locus: r.locus.label, ...x, pct: ratio(x.cases, r.summary.tanpa.cases) });
      });
    });
    const keyRs = [];
    R.loci.forEach((r) => {
      const top2 = [...r.rsImpact].sort((a, b) => Math.abs(b.net.cases) - Math.abs(a.net.cases)).slice(0, 3);
      top2.forEach((o) => keyRs.push({ locus: r.locus.label, ...o }));
    });
    const body = `
      <div style="display:grid;grid-template-columns:1fr 1.15fr;gap:14px;flex:1;min-height:0;">
        <div style="display:flex;flex-direction:column;gap:8px;">
          <div class="sec-title">Penyebab pengurang keluar lokus terbesar (Top 3 per lokus)</div>
          <table class="pt compact red" style="font-size:11px;">
            <tr><th>Lokus</th><th>Layanan</th><th>Tingkat Klaim</th><th>Maks. Lokus</th><th>Kasus</th><th>iDRG (M)</th></tr>
            ${gapRows.map((g) => `<tr><td>${esc(g.locus.replace("Kab. ", ""))}</td><td>${esc(shortName(g.service, 26))}</td><td class="c hl">${esc(g.levels)}</td><td class="c">${chip(g.maxComp)} ${g.maxCompLabel}</td><td class="r">${fN(g.cases)}</td><td class="r neg">${fM(g.idrg)}</td></tr>`).join("")}
          </table>
          <div class="insight" style="margin-top:auto;"><div class="ic">!</div><ul style="font-size:12px;line-height:1.35;">
            <li><b>Bandung &amp; Makassar:</b> pengurang terjadi pada layanan tertentu yang belum memiliki RS berstatus <b>Paripurna</b> (mis. <i>Alergi Imunologi</i> di Bandung dan <i>Infeksi &amp; Parasit</i> di Makassar).</li>
            <li><b>Muara Enim &amp; Tulungagung</b> belum memiliki RS Paripurna di sebagian besar layanan sehingga porsi pengurang keluar lokusnya lebih besar (${fP(ratio(R.byId.muaraenim.summary.tanpa.cases, R.byId.muaraenim.totals.cases), 1)} dan ${fP(ratio(R.byId.tulungagung.summary.tanpa.cases, R.byId.tulungagung.totals.cases), 1)}).</li>
          </ul></div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <div class="sec-title">RS kunci dengan dampak perubahan terbesar (Eksisting → RBKP &amp; iDRG)</div>
          <table class="pt compact orange" style="font-size:10.5px;">
            <tr><th>Lokus</th><th>Rumah Sakit</th><th>Eksisting</th><th>−Keluar</th><th>+Masuk</th><th>RBKP &amp; iDRG</th><th>Net Kasus %</th><th>INA-CBG Eks (M)</th><th>iDRG (M)</th><th>Net Pend. %</th></tr>
            ${keyRs.map((o) => {
              const dlRev = delta(o.existing.ina, o.pasca.idrg, 1);
              return `<tr><td>${esc(o.locus.replace("Kab. ", "").replace("Kota ", ""))}</td><td>${esc(shortName(o.name, 22))}</td><td class="r">${fN(o.existing.cases)}</td><td class="r ${o.keluar.cases ? "neg" : ""}">${fNegArrow(o.keluar.cases)}</td><td class="r ${o.masuk.cases ? "pos" : ""}">${fPosArrow(o.masuk.cases)}</td><td class="r"><b>${fN(o.pasca.cases)}</b></td><td class="r ${o.net.cases >= 0 ? "pos" : "neg"}">${signedPctArrow(o.netCasesPct, 1)}</td><td class="r">${fM(o.existing.ina)}</td><td class="r"><b>${fM(o.pasca.idrg)}</b></td><td class="r ${dlRev.cls}">${dlRev.txt}</td></tr>`;
            }).join("")}
          </table>
          <div class="small muted">Menampilkan 3 RS dengan perubahan bersih kasus terbesar di setiap lokus. Rincian lengkap seluruh 118 RS tersedia pada <b>Mode Teknis Lengkap</b> &amp; file <b>Excel</b>.</div>
        </div>
      </div>`;
    return frame("Sorotan Gap Kompetensi & Dampak RS Kunci (4 Lokus)", "", body, `Hasil simulasi RBKP (strata + 1 tingkat di bawah, pembagian rata).`);
  }

  // ---------- pemisahan dampak (RI/RJ & kepemilikan/jenis) & simulasi what-if ----------
  function ptdRowHtml(label, p, isTotal = false) {
    const dl = delta(p.existing.ina, p.pasca.idrg);
    return `<tr class="${isTotal ? "total" : ""}"><td><b>${esc(label)}</b></td><td class="r">${fN(p.existing.cases)}</td><td class="r">${fM(p.existing.ina)}</td><td class="r">${fN(p.sesuai.cases)}</td><td class="r">${fN(p.rujukNaik.cases)}</td><td class="r">${fN(p.rujukBalik.cases)}</td><td class="r ${p.tanpa.cases && !isTotal ? "hl" : ""}">${fN(p.tanpa.cases)}</td><td class="r"><b>${fN(p.pasca.cases)}</b></td><td class="r"><b>${fM(p.pasca.idrg)}</b></td><td class="r ${isTotal ? "" : dl.cls}">${dl.txt}</td></tr>`;
  }

  function renderPtdTable(ptdSim, labelTotal = "TOTAL") {
    const ri = ptdSim.ri, rj = ptdSim.rj;
    const sumField = (k) => ({
      cases: ri[k].cases + rj[k].cases,
      ina: ri[k].ina + rj[k].ina,
      idrg: ri[k].idrg + rj[k].idrg,
    });
    const tot = {
      existing: sumField("existing"), sesuai: sumField("sesuai"),
      rujukNaik: sumField("rujukNaik"), rujukBalik: sumField("rujukBalik"),
      tanpa: sumField("tanpa"), pasca: sumField("pasca"),
    };
    return `<table class="pt compact" style="font-size:11.5px;">
      <tr><th>Jenis Layanan</th><th>Eksisting</th><th>INA-CBG Eks (M)</th><th>Sesuai Strata</th><th>Rujuk Komp. Lebih Tinggi</th><th>Rujuk Komp. Lebih Rendah</th><th>Pengurang Keluar</th><th>RBKP &amp; iDRG</th><th>iDRG (M)</th><th>Net Pend. %</th></tr>
      ${ptdRowHtml("Rawat Inap (RI)", ri)}
      ${ptdRowHtml("Rawat Jalan (RJ)", rj)}
      ${ptdRowHtml(labelTotal, tot, true)}
    </table>`;
  }

  function renderGroupTable(rows, colHeader, tableClass = "") {
    const list = rows.filter((x) => x.rsCount > 0 || x.existing.cases > 0);
    const sumKey = (fn) => list.reduce((a, x) => a + fn(x), 0);
    const totEx = sumKey((x) => x.existing.cases), totIna = sumKey((x) => x.existing.ina);
    const totKel = sumKey((x) => x.keluar.cases), totMas = sumKey((x) => x.masuk.cases);
    const totPas = sumKey((x) => x.pasca.cases), totIdrg = sumKey((x) => x.pasca.idrg);
    const totRs = sumKey((x) => x.rsCount);
    const totNetP = ratio(totPas - totEx, totEx);
    const totDl = delta(totIna, totIdrg);
    return `<table class="pt compact ${tableClass}" style="font-size:11px;">
      <tr><th>${esc(colHeader)}</th><th>RS</th><th>Eksisting</th><th>−Keluar</th><th>+Masuk</th><th>RBKP &amp; iDRG</th><th>Net Kasus %</th><th>INA-CBG Eks (M)</th><th>iDRG (M)</th><th>Net Pend. %</th></tr>
      ${list.map((x) => {
        const netP = ratio(x.net.cases, x.existing.cases);
        const dl = delta(x.existing.ina, x.pasca.idrg);
        return `<tr><td><b>${esc(x.label)}</b></td><td class="c">${x.rsCount}</td><td class="r">${fN(x.existing.cases)}</td><td class="r ${x.keluar.cases ? "neg" : ""}">${fNegArrow(x.keluar.cases)}</td><td class="r ${x.masuk.cases ? "pos" : ""}">${fPosArrow(x.masuk.cases)}</td><td class="r"><b>${fN(x.pasca.cases)}</b></td><td class="r ${x.net.cases >= 0 ? "pos" : "neg"}">${signedPctArrow(netP, 1)}</td><td class="r">${fM(x.existing.ina)}</td><td class="r"><b>${fM(x.pasca.idrg)}</b></td><td class="r ${dl.cls}">${dl.txt}</td></tr>`;
      }).join("")}
      <tr class="total"><td>TOTAL</td><td class="c">${totRs}</td><td class="r">${fN(totEx)}</td><td class="r">${fNegArrow(totKel)}</td><td class="r">${fPosArrow(totMas)}</td><td class="r">${fN(totPas)}</td><td class="r">${signedPctArrow(totNetP, 1)}</td><td class="r">${fM(totIna)}</td><td class="r">${fM(totIdrg)}</td><td class="r">${totDl.txt}</td></tr>
    </table>`;
  }

  function renderExecPemisahan() {
    const T = R;
    const ri = T.ptdSim.ri, rj = T.ptdSim.rj;
    const riShare = ratio(ri.existing.cases, T.totals.cases);
    const riTanpaShare = ratio(ri.tanpa.cases, T.tanpa.cases);
    const body = `
      <div class="kpi-row" style="grid-template-columns:repeat(4,1fr);">
        <div class="kpi teal"><div class="k-lbl">Rawat Inap (RI)</div><div class="k-val">${fN(ri.existing.cases)} → ${fN(ri.pasca.cases)}</div><div class="k-sub">${fP(riShare, 1)} kasus · Pengurang: ${fN(ri.tanpa.cases)} (${fP(riTanpaShare, 1)})</div></div>
        <div class="kpi blue"><div class="k-lbl">Rawat Jalan (RJ)</div><div class="k-val">${fN(rj.existing.cases)} → ${fN(rj.pasca.cases)}</div><div class="k-sub">${fP(1 - riShare, 1)} kasus · Pengurang: ${fN(rj.tanpa.cases)} (${fP(1 - riTanpaShare, 1)})</div></div>
        <div class="kpi orange"><div class="k-lbl">Spending RI (INA → iDRG)</div><div class="k-val">${fRp(ri.existing.ina)} → ${fRp(ri.pasca.idrg)}</div><div class="k-sub">${delta(ri.existing.ina, ri.pasca.idrg).txt} vs INA-CBG RI</div></div>
        <div class="kpi violet"><div class="k-lbl">Spending RJ (INA → iDRG)</div><div class="k-val">${fRp(rj.existing.ina)} → ${fRp(rj.pasca.idrg)}</div><div class="k-sub">${delta(rj.existing.ina, rj.pasca.idrg).txt} vs INA-CBG RJ</div></div>
      </div>
      <div>
        <div class="sec-title">1. Pemisahan Dampak Rawat Inap (RI) vs Rawat Jalan (RJ) — Total 4 Lokus</div>
        ${renderPtdTable(T.ptdSim, "TOTAL 4 LOKUS")}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;flex:1;min-height:0;">
        <div style="display:flex;flex-direction:column;gap:8px;">
          <div class="sec-title">2. Pemisahan Dampak Kepemilikan RS (Pemerintah vs Swasta)</div>
          ${renderGroupTable(T.ownerSummary, "Kepemilikan RS", "blue")}
          <div class="sec-title" style="margin-top:4px;">Ringkasan RI vs RJ per Lokus (Pengurang &amp; RBKP &amp; iDRG)</div>
          <table class="pt compact" style="font-size:10.5px;">
            <tr><th>Lokus</th><th>RI Eks</th><th>RI Pengurang</th><th>RI iDRG (M)</th><th>RJ Eks</th><th>RJ Pengurang</th><th>RJ iDRG (M)</th></tr>
            ${T.loci.map((r) => `<tr><td><b>${esc(r.locus.label)}</b></td><td class="r">${fN(r.ptdSim.ri.existing.cases)}</td><td class="r ${r.ptdSim.ri.tanpa.cases ? "neg" : ""}">${fN(r.ptdSim.ri.tanpa.cases)}</td><td class="r">${fM(r.ptdSim.ri.pasca.idrg)}</td><td class="r">${fN(r.ptdSim.rj.existing.cases)}</td><td class="r ${r.ptdSim.rj.tanpa.cases ? "neg" : ""}">${fN(r.ptdSim.rj.tanpa.cases)}</td><td class="r">${fM(r.ptdSim.rj.pasca.idrg)}</td></tr>`).join("")}
          </table>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <div class="sec-title">3. Pemisahan Dampak Kelompok Jenis Faskes</div>
          ${renderGroupTable(T.jenisSummary, "Jenis Faskes", "orange")}
          <div class="insight" style="margin-top:auto;"><div class="ic">!</div><ul style="font-size:12px;line-height:1.35;">
            <li><b>Porsi RI vs RJ:</b> Dari <b>${fN(T.totals.cases)}</b> kasus, RI hanya <b>${fP(riShare, 1)}</b> (${fN(ri.existing.cases)} kasus), namun menyumbang <b>${fRp(ri.existing.ina)}</b> spending INA-CBG (${fP(ratio(ri.existing.ina, T.totals.ina), 1)}).</li>
            <li><b>Kepemilikan:</b> RS Pemerintah melayani <b>${fN(T.ownerSummary[0].existing.cases)} → ${fN(T.ownerSummary[0].pasca.cases)}</b> (${T.ownerSummary[0].net.cases >= 0 ? "+" : "−"}${fP(Math.abs(ratio(T.ownerSummary[0].net.cases, T.ownerSummary[0].existing.cases)), 1)}); RS Swasta <b>${fN(T.ownerSummary[1].existing.cases)} → ${fN(T.ownerSummary[1].pasca.cases)}</b> (${T.ownerSummary[1].net.cases >= 0 ? "+" : "−"}${fP(Math.abs(ratio(T.ownerSummary[1].net.cases, T.ownerSummary[1].existing.cases)), 1)}).</li>
          </ul></div>
        </div>
      </div>`;
    return frame("Pemisahan Dampak: Rawat Inap vs Rawat Jalan & Kepemilikan RS", "", body, `Total relokasi internal (rujuk ke kompetensi lebih tinggi + lebih rendah) tetap dibagi rata per layanan. ${tarifNote}`);
  }

  function renderLocusPemisahan(r) {
    const ri = r.ptdSim.ri, rj = r.ptdSim.rj;
    const riShare = ratio(ri.existing.cases, r.totals.cases);
    const gov = r.ownerSummary.find((x) => x.key === "P");
    const prv = r.ownerSummary.find((x) => x.key === "S");
    const body = `
      <div class="kpi-row" style="grid-template-columns:repeat(4,1fr);">
        <div class="kpi teal"><div class="k-lbl">Rawat Inap (RI)</div><div class="k-val">${fN(ri.existing.cases)} → ${fN(ri.pasca.cases)}</div><div class="k-sub">${fP(riShare, 1)} kasus · Pengurang: ${fN(ri.tanpa.cases)}</div></div>
        <div class="kpi blue"><div class="k-lbl">Rawat Jalan (RJ)</div><div class="k-val">${fN(rj.existing.cases)} → ${fN(rj.pasca.cases)}</div><div class="k-sub">${fP(1 - riShare, 1)} kasus · Pengurang: ${fN(rj.tanpa.cases)}</div></div>
        <div class="kpi green"><div class="k-lbl">RS Pemerintah (${gov?.rsCount || 0} RS)</div><div class="k-val">${fN(gov?.existing.cases || 0)} → ${fN(gov?.pasca.cases || 0)}</div><div class="k-sub">INA: ${fRp(gov?.existing.ina || 0)} → iDRG: ${fRp(gov?.pasca.idrg || 0)}</div></div>
        <div class="kpi orange"><div class="k-lbl">RS Swasta (${prv?.rsCount || 0} RS)</div><div class="k-val">${fN(prv?.existing.cases || 0)} → ${fN(prv?.pasca.cases || 0)}</div><div class="k-sub">INA: ${fRp(prv?.existing.ina || 0)} → iDRG: ${fRp(prv?.pasca.idrg || 0)}</div></div>
      </div>
      <div>
        <div class="sec-title">1. Pemisahan Dampak Rawat Inap (RI) vs Rawat Jalan (RJ) — ${esc(r.locus.label)}</div>
        ${renderPtdTable(r.ptdSim, `TOTAL ${r.locus.label.toUpperCase()}`)}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;flex:1;min-height:0;">
        <div style="display:flex;flex-direction:column;gap:8px;">
          <div class="sec-title">2. Dampak berdasarkan Kepemilikan RS</div>
          ${renderGroupTable(r.ownerSummary, "Kepemilikan RS", "blue")}
          <div class="insight" style="margin-top:auto;"><div class="ic">!</div><ul style="font-size:12px;line-height:1.35;">
            <li><b>RI vs RJ:</b> Pengurang keluar lokus terdiri dari <b>${fN(ri.tanpa.cases)}</b> kasus RI (${fRp(ri.tanpa.idrg)}) dan <b>${fN(rj.tanpa.cases)}</b> kasus RJ (${fRp(rj.tanpa.idrg)}).</li>
            <li><b>Spending RI vs RJ:</b> Pada RBKP &amp; iDRG, porsi iDRG RI sebesar <b>${fRp(ri.pasca.idrg)}</b> (${delta(ri.existing.ina, ri.pasca.idrg).txt} vs INA-CBG RI) dan RJ sebesar <b>${fRp(rj.pasca.idrg)}</b> (${delta(rj.existing.ina, rj.pasca.idrg).txt} vs INA-CBG RJ).</li>
          </ul></div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <div class="sec-title">3. Dampak berdasarkan Kelompok Jenis Faskes</div>
          ${renderGroupTable(r.jenisSummary, "Jenis Faskes", "orange")}
        </div>
      </div>`;
    return frame("Pemisahan Dampak: RI vs RJ & Kepemilikan RS", r.locus.label, body, `${unmappedNote(r)}${tarifNote}`);
  }

  function renderExecWhatIf() {
    const b = W.base, t3 = W.top3, al = W.allGap;
    const saved3C = b.tanpa.cases - t3.tanpa.cases;
    const saved3I = t3.pasca.idrg - b.pasca.idrg;
    const savedAllC = b.tanpa.cases - al.tanpa.cases;
    const savedAllI = al.pasca.idrg - b.pasca.idrg;
    const dlAll = delta(b.totals.ina, al.pasca.idrg);
    const body = `
      <div class="kpi-row" style="grid-template-columns:repeat(4,1fr);">
        <div class="kpi red"><div class="k-lbl">Pengurang Aktual</div><div class="k-val">${fN(b.tanpa.cases)} kasus</div><div class="k-sub">${fP(ratio(b.tanpa.cases, b.totals.cases), 1)} keluar lokus · ${fRp(b.tanpa.idrg)} iDRG</div></div>
        <div class="kpi amber"><div class="k-lbl">What-If Tahap 1 (Top 3 Gap)</div><div class="k-val">${fN(t3.tanpa.cases)} sisa</div><div class="k-sub">Selamatkan <b>${fN(saved3C)}</b> kasus (${fP(ratio(saved3C, b.tanpa.cases), 1)}) · +${fRp(saved3I)}</div></div>
        <div class="kpi green"><div class="k-lbl">What-If Penuh (Semua Gap)</div><div class="k-val">${fN(al.tanpa.cases)} sisa</div><div class="k-sub">Selamatkan <b>${fN(savedAllC)}</b> kasus (${fP(ratio(savedAllC, b.tanpa.cases), 1)}) · +${fRp(savedAllI)}</div></div>
        <div class="kpi blue"><div class="k-lbl">RBKP &amp; iDRG Penuh vs INA-CBG</div><div class="k-val">${fRp(al.pasca.idrg)}</div><div class="k-sub">INA-CBG Eks: ${fRp(b.totals.ina)} (${dlAll.txt})</div></div>
      </div>
      <div>
        <div class="sec-title">1. Perbandingan Pengurang &amp; Retensi Kasus di 4 Lokus (Aktual vs Skenario Peningkatan Kompetensi)</div>
        <table class="pt compact" style="font-size:11px;">
          <tr><th>Lokus</th><th>RS Rujukan Kunci (+Penyangga Madya)</th><th>Layanan Gap</th><th>Pengurang Aktual</th><th>Pengurang Tahap 1 (Top 3)</th><th>Pengurang Penuh</th><th>Kasus Diselamatkan</th><th>INA-CBG Eks (M)</th><th>RBKP &amp; iDRG Penuh (M)</th><th>Net Pend. %</th></tr>
          ${W.byLocus.map((w) => {
            const rB = w.base, r3 = w.top3, rA = w.allGap;
            const supUsed = w.upgradesAll.some((u) => u.supportNeeded);
            const rsLbl = shortName(w.targetRs.name, 26) + (supUsed && w.supportRs ? ` + ${shortName(w.supportRs.name, 16)}` : "");
            const svC = rB.summary.tanpa.cases - rA.summary.tanpa.cases;
            const pascaA = rA.totals.idrg - rA.summary.tanpa.idrg;
            const dl = delta(rB.totals.ina, pascaA);
            return `<tr><td><b>${esc(w.locus.label)}</b></td><td style="font-size:10px;">${esc(rsLbl)}</td><td class="c">${w.upgradesAll.length}</td><td class="r neg">${fN(rB.summary.tanpa.cases)}</td><td class="r">${fN(r3.summary.tanpa.cases)}</td><td class="r ok"><b>${fN(rA.summary.tanpa.cases)}</b></td><td class="r ${svC ? "pos" : ""}"><b>${fPosArrow(svC)}</b></td><td class="r">${fM(rB.totals.ina)}</td><td class="r"><b>${fM(pascaA)}</b></td><td class="r ${dl.cls}">${dl.txt}</td></tr>`;
          }).join("")}
          <tr class="total"><td>TOTAL 4 LOKUS</td><td>4 RS Rujukan Utama (+Penyangga)</td><td class="c">${W.byLocus.reduce((a, w) => a + w.upgradesAll.length, 0)}</td><td class="r">${fN(b.tanpa.cases)}</td><td class="r">${fN(t3.tanpa.cases)}</td><td class="r">${fN(al.tanpa.cases)}</td><td class="r">${fPosArrow(savedAllC)}</td><td class="r">${fM(b.totals.ina)}</td><td class="r">${fM(al.pasca.idrg)}</td><td class="r">${dlAll.txt}</td></tr>
        </table>
      </div>
      <div>
        <div class="sec-title">2. Dampak Beban pada RS Rujukan Kunci setelah Pemenuhan Kompetensi</div>
        <table class="pt compact orange" style="font-size:11px;">
          <tr><th>Lokus</th><th>RS Rujukan Kunci</th><th>Eksisting Kasus</th><th>RBKP &amp; iDRG Aktual</th><th>RBKP &amp; iDRG Tahap 1</th><th>RBKP &amp; iDRG Penuh</th><th>+Tambahan Penuh vs Eks</th><th>INA-CBG Eks RS (M)</th><th>iDRG Penuh RS (M)</th><th>Net Pend. %</th></tr>
          ${W.byLocus.map((w) => {
            const oB = w.targetBase, o3 = w.targetTop3, oA = w.targetAll;
            const diffC = oA.pasca.cases - oB.existing.cases;
            const diffP = ratio(diffC, oB.existing.cases);
            const dlRev = delta(oB.existing.ina, oA.pasca.idrg, 1);
            return `<tr><td><b>${esc(w.locus.label)}</b></td><td>${esc(shortName(w.targetRs.name, 26))}</td><td class="r">${fN(oB.existing.cases)}</td><td class="r">${fN(oB.pasca.cases)}</td><td class="r">${fN(o3.pasca.cases)}</td><td class="r"><b>${fN(oA.pasca.cases)}</b></td><td class="r ${diffC >= 0 ? "pos" : "neg"}">${signedNumArrow(diffC)} (${signedPctArrow(diffP, 1)})</td><td class="r">${fM(oB.existing.ina)}</td><td class="r"><b>${fM(oA.pasca.idrg)}</b></td><td class="r ${dlRev.cls}">${dlRev.txt}</td></tr>`;
          }).join("")}
        </table>
      </div>`;
    return frame("Simulasi What-If: Pemenuhan Kompetensi RS Rujukan Kunci", "", body, `Skenario What-If meningkatkan kompetensi layanan gap pada RS rujukan kunci (serta RS penyangga Madya bila layanan sebelumnya hanya punya kompetensi Dasar/Madya agar seluruh 4 strata terlayani di lokus).`);
  }

  function renderLocusWhatIf(r) {
    const w = W.byId[r.locus.id];
    const rB = w.base, r3 = w.top3, rA = w.allGap;
    const sv3C = rB.summary.tanpa.cases - r3.summary.tanpa.cases;
    const svAllC = rB.summary.tanpa.cases - rA.summary.tanpa.cases;
    const pascaBI = rB.totals.idrg - rB.summary.tanpa.idrg;
    const pasca3I = r3.totals.idrg - r3.summary.tanpa.idrg;
    const pascaAI = rA.totals.idrg - rA.summary.tanpa.idrg;
    const rows = w.upgradesAll;
    const shown = rows.slice(0, 14);
    const rest = rows.slice(14);
    const supUsed = rows.some((u) => u.supportNeeded);
    const scenRows = [
      { label: "Aktual", res: rB, pascaI: pascaBI, rs: w.targetBase },
      { label: "What-If Tahap 1 (Top 3 Gap)", res: r3, pascaI: pasca3I, rs: w.targetTop3 },
      { label: "What-If Penuh (Semua Gap)", res: rA, pascaI: pascaAI, rs: w.targetAll },
    ];
    const body = `
      <div class="kpi-row" style="grid-template-columns:repeat(4,1fr);">
        <div class="kpi red"><div class="k-lbl">Pengurang Aktual</div><div class="k-val">${fN(rB.summary.tanpa.cases)}</div><div class="k-sub">${rows.length} layanan gap · ${fRp(rB.summary.tanpa.idrg)} iDRG</div></div>
        <div class="kpi amber"><div class="k-lbl">Tahap 1 (Top 3 Gap)</div><div class="k-val">${fN(r3.summary.tanpa.cases)} sisa</div><div class="k-sub">Selamatkan <b>${fN(sv3C)}</b> kasus (${fP(ratio(sv3C, rB.summary.tanpa.cases), 1)})</div></div>
        <div class="kpi green"><div class="k-lbl">Penuh (Semua Gap)</div><div class="k-val">${fN(rA.summary.tanpa.cases)} sisa</div><div class="k-sub">Selamatkan <b>${fN(svAllC)}</b> kasus (+${fRp(pascaAI - pascaBI)} iDRG)</div></div>
        <div class="kpi blue"><div class="k-lbl">RS Rujukan Utama</div><div class="k-val" style="font-size:15px;line-height:1.25;">${esc(shortName(w.targetRs.name, 26))}</div><div class="k-sub">Eks ${fN(w.targetBase.existing.cases)} → Penuh ${fN(w.targetAll.pasca.cases)}</div></div>
      </div>
      <div style="display:grid;grid-template-columns:1.25fr 1fr;gap:14px;flex:1;min-height:0;">
        <div>
          <div class="sec-title">Layanan gap yang ditingkatkan pada ${esc(shortName(w.targetRs.name, 34))}</div>
          <table class="pt compact" style="font-size:10.5px;">
            <tr><th style="width:24px;">No</th><th>Layanan</th><th>Komp. RS Utama</th>${supUsed ? "<th>RS Penyangga</th>" : ""}<th>Kasus Gap</th><th>iDRG Gap (M)</th><th>Tahap</th></tr>
            ${shown.map((u, i) => `<tr><td class="c">${i + 1}</td><td><b>${esc(shortName(u.name, 28))}</b></td><td class="c">${chip(u.fromComp)} → ${chip(u.toComp)}</td>${supUsed ? `<td class="c">${u.supportNeeded ? `${chip(u.supportFromComp)} → ${chip(u.supportToComp)}` : "–"}</td>` : ""}<td class="r">${fN(u.gapCases)}</td><td class="r">${fM(u.gapIdrg)}</td><td class="c">${i < 3 ? `<span class="badge b-ok">Tahap 1</span>` : `<span class="badge b-low">Lanjutan</span>`}</td></tr>`).join("") || `<tr><td colspan="${supUsed ? 7 : 6}" class="c muted">Tidak ada gap kompetensi.</td></tr>`}
            ${rest.length ? `<tr><td class="c">…</td><td colspan="${supUsed ? 3 : 2}" class="muted">+ ${rest.length} layanan lainnya (lengkap di Excel)</td><td class="r">${fN(rest.reduce((a, u) => a + u.gapCases, 0))}</td><td class="r">${fM(rest.reduce((a, u) => a + u.gapIdrg, 0))}</td><td class="c">Lanjutan</td></tr>` : ""}
          </table>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          <div>
            <div class="sec-title">Ringkasan Dampak Lokus Lintas Skenario</div>
            <table class="pt compact blue" style="font-size:10.5px;">
              <tr><th>Skenario</th><th>RBKP &amp; iDRG</th><th>Pengurang</th><th>Diselamatkan</th><th>INA-CBG Eks (M)</th><th>iDRG (M)</th><th>Net Pend. %</th></tr>
              ${scenRows.map((x) => {
                const pascaK = x.res.totals.cases - x.res.summary.tanpa.cases;
                const saved = rB.summary.tanpa.cases - x.res.summary.tanpa.cases;
                const dl = delta(rB.totals.ina, x.pascaI);
                return `<tr><td><b>${esc(x.label)}</b></td><td class="r">${fN(pascaK)}</td><td class="r ${x.res.summary.tanpa.cases ? "neg" : "ok"}">${fN(x.res.summary.tanpa.cases)}</td><td class="r ${saved ? "pos" : ""}">${saved ? fPosArrow(saved) : "–"}</td><td class="r">${fM(rB.totals.ina)}</td><td class="r"><b>${fM(x.pascaI)}</b></td><td class="r ${dl.cls}">${dl.txt}</td></tr>`;
              }).join("")}
            </table>
          </div>
          <div>
            <div class="sec-title">Beban Kasus pada ${esc(shortName(w.targetRs.name, 34))}</div>
            <table class="pt compact orange" style="font-size:10.5px;">
              <tr><th>Skenario</th><th>Kasus RBKP &amp; iDRG</th><th>−Keluar</th><th>+Masuk</th><th>INA-CBG Eks (M)</th><th>iDRG (M)</th><th>Net Pend. %</th></tr>
              ${scenRows.map((x) => {
                const dlRev = delta(x.rs.existing.ina, x.rs.pasca.idrg, 1);
                return `<tr><td><b>${esc(x.label)}</b></td><td class="r"><b>${fN(x.rs.pasca.cases)}</b></td><td class="r ${x.rs.keluar.cases ? "neg" : ""}">${fNegArrow(x.rs.keluar.cases)}</td><td class="r ${x.rs.masuk.cases ? "pos" : ""}">${fPosArrow(x.rs.masuk.cases)}</td><td class="r">${fM(x.rs.existing.ina)}</td><td class="r"><b>${fM(x.rs.pasca.idrg)}</b></td><td class="r ${dlRev.cls}">${dlRev.txt}</td></tr>`;
              }).join("")}
            </table>
          </div>
          <div class="insight" style="margin-top:auto;"><div class="ic">!</div><ul style="font-size:11.5px;line-height:1.35;">
            <li>Hanya dengan <b>Top 3 layanan gap</b> pada ${esc(shortName(w.targetRs.name, 26))}, pengurang keluar lokus turun sebesar <b>${fP(ratio(sv3C, rB.summary.tanpa.cases), 1)}</b> (${fN(sv3C)} kasus).</li>
            ${supUsed && w.supportRs ? `<li>Layanan dengan kompetensi maksimal Dasar memerlukan <b>${esc(w.supportRs.name)}</b> sebagai penyangga strata Madya agar klaim Madya tetap tertampung di lokus.</li>` : ""}
          </ul></div>
        </div>
      </div>`;
    return frame("Simulasi What-If Pemenuhan Kompetensi RS Rujukan", r.locus.label, body, `${unmappedNote(r)}${tarifNote}`);
  }

  // ---------- navigation ----------
  function renderNav() {
    const nav = document.getElementById("pilotNav");
    if (navNeedsRender) {
      const groups = [];
      VIEWS.forEach((v, i) => {
        let g = groups.find((x) => x.name === v.group);
        if (!g) groups.push((g = { name: v.group, items: [] }));
        g.items.push({ ...v, i });
      });
      const activeGroup = VIEWS.find((v) => v.id === state.view)?.group;
      nav.innerHTML = groups.map((g) => `<div class="nav-group ${g.name === activeGroup || g.items.length === 1 ? "" : "collapsed"}">
        <div class="nav-group-title"><span>${esc(g.name)}</span><span class="chev">▾</span></div>
        <div class="nav-items">${g.items.map((v) => `<button type="button" class="nav-btn" data-view="${v.id}"><span class="num">${v.i + 1}</span>${esc(v.label)}</button>`).join("")}</div></div>`).join("");
      navNeedsRender = false;
    }
    const active = VIEWS.find((v) => v.id === state.view);
    nav.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === state.view));
    nav.querySelectorAll(".nav-group").forEach((g) => {
      if (active && g.querySelector(`[data-view="${active.id}"]`)) g.classList.remove("collapsed");
    });
  }

  function fit() {
    // Full-screen fluid layout; scale handled solely in .export-stage for 16:9 PPTX DOM export.
  }

  async function show(id) {
    state.view = id;
    const idx = VIEWS.findIndex((v) => v.id === id);
    const v = VIEWS[idx];
    const sc = document.getElementById("stageScaler");
    sc.innerHTML = v.render();
    document.getElementById("pagerLabel").textContent = `${idx + 1} / ${VIEWS.length}`;
    const sf = document.getElementById("serviceField");
    sf.hidden = !v.service;
    const hf = document.getElementById("hospitalField");
    if (hf) hf.hidden = !v.simulasi;
    if (v.simulasi) {
      const hsel = document.getElementById("hospitalSelect");
      const r = R.byId[v.locus];
      if (hsel && r) {
        const cur = state.simHospital[v.locus] || "ALL";
        hsel.innerHTML = `<option value="ALL" ${cur === "ALL" ? "selected" : ""}>Semua RS (${r.hospitals.length} RS)</option>` +
          r.hospitals.map((h) => `<option value="${esc(h.code)}" ${h.code === cur ? "selected" : ""}>${esc(h.name)} (Kls ${esc(h.cls)} · ${fN(h.all.cases)})</option>`).join("");
        hsel.value = cur;
        hsel.dataset.locus = v.locus;
      }
    }
    if (v.service) {
      const sel = document.getElementById("serviceSelect");
      const psel = document.getElementById("detailPageSelect");
      const r = R.byId[v.locus];
      sel.innerHTML = [...r.services].sort((a, b) => b.total.cases - a.total.cases).map((s) => `<option value="${s.index}" ${s.index === state.service[v.locus] ? "selected" : ""}>${esc(s.name)} (${fN(s.total.cases)})</option>`).join("");
      sel.dataset.locus = v.locus;
      if (psel) {
        const pages = renderDetailPages(r, state.service[v.locus]);
        const cur = Math.min(state.detailPage[v.locus] || 0, pages.length - 1);
        state.detailPage[v.locus] = cur;
        psel.innerHTML = pages.map((_, pi) => `<option value="${pi}" ${pi === cur ? "selected" : ""}>Hal. ${pi + 1}/${pages.length}</option>`).join("");
        psel.dataset.locus = v.locus;
        psel.hidden = pages.length <= 1;
      }
    }
    renderNav();
    fit();
    await mapsIn(sc);
  }

  // ---------- export: PPTX DOM ----------
  function toast(msg, ms = 2600) {
    const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; document.body.appendChild(t);
    setTimeout(() => t.remove(), ms);
  }

  function toastPptxDownload(blob, fileName, slideCount) {
    const url = URL.createObjectURL(blob);
    const t = document.createElement("div");
    t.className = "toast pptx-download-toast";
    const message = document.createElement("span");
    message.textContent = `PPTX (${slideCount} slide) siap diunduh`;
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.textContent = "Unduh PPTX";
    link.addEventListener("click", () => {
      message.textContent = "Unduhan PPTX dimulai";
      setTimeout(() => { URL.revokeObjectURL(url); t.remove(); }, 1800);
    }, { once: true });
    t.append(message, link);
    document.body.appendChild(t);
    setTimeout(() => { URL.revokeObjectURL(url); t.remove(); }, 5 * 60 * 1000);
  }

  async function rasterizeMaps(root) {
    const boxes = [...root.querySelectorAll(".map-box")];
    for (const box of boxes) {
      const svg = box.querySelector("svg");
      if (!svg) continue;
      const w = box.clientWidth, h = box.clientHeight;
      const clone = svg.cloneNode(true);
      clone.setAttribute("width", w * 2); clone.setAttribute("height", h * 2);
      clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" }));
      try {
        const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; });
        const cv = document.createElement("canvas"); cv.width = w * 2; cv.height = h * 2;
        const ctx = cv.getContext("2d"); ctx.fillStyle = "#eef2f6"; ctx.fillRect(0, 0, cv.width, cv.height); ctx.drawImage(img, 0, 0);
        const out = document.createElement("img");
        out.src = cv.toDataURL("image/png");
        out.style.cssText = `position:absolute;left:0;top:0;width:${w}px;height:${h}px;`;
        svg.replaceWith(out);
        await new Promise((res) => (out.complete ? res() : (out.onload = res)));
      } finally { URL.revokeObjectURL(url); }
    }
  }

  async function exportPptx(ids, button, opts = {}) {
    if (!window.domToPptx?.exportToPptx) { alert("Library DOM-to-PPTX tidak tersedia."); return; }
    const label = button.textContent;
    button.disabled = true; button.textContent = "Menyiapkan slide…";
    const stageEl = document.createElement("div");
    stageEl.className = "export-stage";
    document.body.appendChild(stageEl);
    try {
      const pages = [];
      const appendSlide = (html, notes) => {
        const holder = document.createElement("div");
        holder.innerHTML = html;
        const page = holder.firstElementChild;
        page.querySelector(".ps-foot")?.remove();
        page.dataset.pptxNotes = notes;
        page.classList.add("pptx-content-slide");
        const background = document.createElement("img");
        background.className = "pptx-template-background";
        background.src = "assets/pptx-template/slide-background.png";
        background.alt = "";
        background.draggable = false;
        page.prepend(background);
        stageEl.appendChild(page);
        pages.push(page);
      };
      for (const id of ids) {
        const v = VIEWS.find((x) => x.id === id);
        if (!v) continue;
        if (opts.expandServices && v.service) {
          const r = R.byId[v.locus];
          const svcs = [...r.services]
            .filter((s) => s.total.cases > 0)
            .sort((a, b) => b.total.cases - a.total.cases);
          for (const s of svcs) {
            const dPages = renderDetailPages(r, s.index);
            dPages.forEach((html, pi) => {
              const pNote = dPages.length > 1 ? ` (Hal. ${pi + 1}/${dPages.length})` : "";
              appendSlide(html, `${v.group} - Simulasi Layanan ${s.name}${pNote}`);
            });
          }
        } else if (ids.length === 1 && v.service) {
          const r = R.byId[v.locus];
          const s = r.services[state.service[v.locus]];
          const dPages = renderDetailPages(r, s.index);
          dPages.forEach((html, pi) => {
            const pNote = dPages.length > 1 ? ` (Hal. ${pi + 1}/${dPages.length})` : "";
            appendSlide(html, `${v.group} - Simulasi Layanan ${s.name}${pNote}`);
          });
        } else {
          appendSlide(v.render(), `${v.group} - ${v.label}`);
        }
      }
      if (pages.length > 1) {
        const loci = D.loci.filter((l) => ids.some((id) => id === `exec-${l.id}` || id.startsWith(`${l.id}-`)));
        const coverLocations = loci.length === 1
          ? esc(loci[0].label)
          : "Kota Bandung • Kota Makassar<br>Kab. Muara Enim • Kab. Tulungagung";
        const cover = document.createElement("section");
        cover.className = "pslide pptx-cover";
        cover.dataset.pptxNotes = "Analisis Market Share Lokus Piloting iDRG - Cover";
        cover.innerHTML = `<img class="pptx-cover-background" src="assets/pptx-template/cover-background-v2.png" alt=""><img class="pptx-cover-logo" src="img/logo-kemenkes.png" alt="Kementerian Kesehatan"><div class="pptx-cover-copy"><h1>Analisis Market Share<br>Lokus Piloting iDRG</h1><div class="pptx-cover-rule"></div><div class="pptx-cover-locations">${coverLocations}</div><div class="pptx-cover-presenter"><div>Kepala Pusat Pembiayaan Kesehatan</div><strong>DR. Ahmad Irsan A Moeis., SE., ME</strong></div><div class="pptx-cover-divider"></div><div class="pptx-cover-org">Pusat Pembiayaan Kesehatan<br>Kementerian Kesehatan RI</div></div>`;
        stageEl.prepend(cover);
        pages.unshift(cover);
      }
      button.textContent = `Membuat PPTX (${pages.length} slide)…`;
      await mapsIn(stageEl);
      await rasterizeMaps(stageEl);
      await Promise.all([...stageEl.querySelectorAll("img")].map((img) => img.decode?.().catch(() => undefined)));
      if (document.fonts?.ready) await document.fonts.ready;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      await new Promise((r) => setTimeout(r, 30));
      const date = new Date().toISOString().slice(0, 10);
      const name = opts.fileName || (ids.length === 1 ? `piloting-idrg-${ids[0]}-${date}.pptx` : `piloting-idrg-4-lokus-24-layanan-${date}.pptx`);
      const pptxBlob = await window.domToPptx.exportToPptx(pages, {
        fileName: name,
        width: 13.333,
        height: 7.5,
        autoEmbedFonts: false,
        svgAsVector: true,
        skipDownload: true,
        theme: { headFontFace: "Century Gothic", bodyFontFace: "Century Gothic" }
      });
      toastPptxDownload(pptxBlob, name, pages.length);
    } catch (e) {
      console.error(e); alert(`Ekspor PPTX gagal: ${e.message}`);
    } finally {
      stageEl.remove();
      button.disabled = false; button.textContent = label;
    }
  }

  // ---------- export: Excel ----------
  function exportExcel() {
    if (!window.XLSX) { alert("Library XLSX tidak tersedia."); return; }
    const wb = XLSX.utils.book_new();
    const M = (v) => Math.round(v || 0);
    const addSheet = (name, rows, widths) => {
      const ws = XLSX.utils.json_to_sheet(rows);
      if (widths) ws["!cols"] = widths.map((w) => ({ wch: w }));
      else if (rows.length) ws["!cols"] = Object.keys(rows[0]).map((k) => ({ wch: Math.min(48, Math.max(10, k.length + 2)) }));
      XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
    };

    addSheet("Metodologi", [
      { Item: "Sumber data", Keterangan: `Folder okt2026/NEW: ${D.meta.source.join("; ")}` },
      { Item: "Periode", Keterangan: PERIOD },
      { Item: "Lokus", Keterangan: D.loci.map((l) => l.label).join(", ") },
      { Item: "Spending INA-CBG", Keterangan: "Kolom total_tarif_inacbg" },
      { Item: "Spending iDRG", Keterangan: `Kolom idrg_total_tarif_1363_dengan_af (${TARIF_IDRG})` },
      { Item: "24 layanan", Keterangan: "Kolom kelompok_icd" },
      { Item: "Tingkat klaim", Keterangan: "Kolom klaim_kompetensi_adj (Dasar, Madya, Utama, Paripurna)" },
      { Item: "Kompetensi RS", Keterangan: "Kolom faskes_kompetensi per RS per layanan; kosong dianggap Tidak Kompeten" },
      { Item: "Aturan strata RBKP", Keterangan: "RS melayani tingkat kompetensinya + maksimal 1 tingkat di bawahnya (Dasar->Dasar; Madya->Dasar+Madya; Utama->Madya+Utama; Paripurna->Utama+Paripurna)" },
      { Item: "Rujuk ke kompetensi lebih tinggi", Keterangan: "Kasus pada RS dengan kompetensi < tingkat klaim, dirujuk ke RS berhak di lokus" },
      { Item: "Rujuk ke kompetensi lebih rendah", Keterangan: "Kasus Dasar/Madya pada RS Utama/Paripurna yang dialihkan ke RS dengan kompetensi lebih rendah yang berhak di lokus" },
      { Item: "Pembagian limpahan", Keterangan: "Seluruh pool limpahan (Rujuk ke Kompetensi Lebih Tinggi + Rujuk ke Kompetensi Lebih Rendah) per layanan dan tingkat dibagi rata (1 / jumlah RS berhak) kepada RS yang berhak" },
      { Item: "Pengurang keluar lokus", Keterangan: "Tidak ada RS di lokus dengan kompetensi setara atau 1 tingkat di atas tingkat klaim pada layanan tersebut" },
      { Item: "Kasus belum mapping", Keterangan: "Kasus tanpa klaim_kompetensi awal di-default ke tingkat Dasar dan dipetakan ke 24 layanan menggunakan kelompok_idrg / kode INA-CBG sehingga seluruh kasus masuk simulasi." },
      { Item: "Skenario aktif", Keterangan: R.scenarioLabel },
      { Item: "Dibuat", Keterangan: new Date().toLocaleString("id-ID") },
    ], [26, 120]);

    addSheet("Rekap 4 Lokus", [...R.loci.map((r) => ({ r, label: r.locus.label })), { r: null, label: "TOTAL 4 LOKUS" }].map(({ r, label }) => {
      const src = r ? { rs: r.hospitals.length, t: r.totals, s: r.summary } : { rs: R.rsCount, t: R.totals, s: { sesuai: R.sesuai, rujukNaik: R.rujukNaik, rujukBalik: R.rujukBalik, rujuk: R.rujuk, tanpa: R.tanpa, dapat: R.pasca } };
      const pascaK = src.t.cases - src.s.tanpa.cases;
      const pascaI = src.t.idrg - src.s.tanpa.idrg;
      return {
        Lokus: label, "Jumlah RS": src.rs,
        "Kasus Eksisting": src.t.cases, "INA-CBG Eksisting (Rp)": M(src.t.ina), "iDRG Eksisting (Rp)": M(src.t.idrg), "Selisih iDRG vs INA-CBG %": ratio(src.t.idrg - src.t.ina, src.t.ina),
        "Sesuai Strata": src.s.sesuai.cases,
        "Rujuk Komp. Lebih Tinggi (Kasus)": src.s.rujukNaik.cases, "Rujuk Komp. Lebih Tinggi iDRG (Rp)": M(src.s.rujukNaik.idrg),
        "Rujuk Komp. Lebih Rendah (Kasus)": src.s.rujukBalik.cases, "Rujuk Komp. Lebih Rendah iDRG (Rp)": M(src.s.rujukBalik.idrg),
        "Total Relokasi Internal": src.s.rujuk.cases, "Relokasi Internal iDRG (Rp)": M(src.s.rujuk.idrg),
        "Pengurang Keluar Lokus (Kasus)": src.s.tanpa.cases, "Pengurang Keluar Lokus INA-CBG (Rp)": M(src.s.tanpa.ina), "Pengurang Keluar Lokus iDRG (Rp)": M(src.s.tanpa.idrg),
        "Kasus RBKP & iDRG": Math.round(pascaK), "% Perubahan Kasus": ratio(pascaK - src.t.cases, src.t.cases),
        "RBKP & iDRG (Rp)": M(pascaI), "Selisih RBKP & iDRG vs INA-CBG (Rp)": M(pascaI - src.t.ina), "% Selisih vs INA-CBG": ratio(pascaI - src.t.ina, src.t.ina),
      };
    }));

    addSheet("Kesimpulan Eksisting vs RBKP", [...R.loci.map((r) => ({ r, label: r.locus.label })), { r: null, label: "TOTAL 4 LOKUS" }].map(({ r, label }) => {
      const eksK = r ? r.totals.cases : R.totals.cases;
      const eksIna = r ? r.totals.ina : R.totals.ina;
      const eksIdrg = r ? r.totals.idrg : R.totals.idrg;
      const naikK = r ? r.summary.rujukNaik.cases : R.rujukNaik.cases;
      const balikK = r ? r.summary.rujukBalik.cases : R.rujukBalik.cases;
      const rujukK = r ? r.summary.rujuk.cases : R.rujuk.cases;
      const rujukI = r ? r.summary.rujuk.idrg : R.rujuk.idrg;
      const tanpaK = r ? r.summary.tanpa.cases : R.tanpa.cases;
      const tanpaI = r ? r.summary.tanpa.idrg : R.tanpa.idrg;
      const pascaK = eksK - tanpaK, pascaI = eksIdrg - tanpaI;
      return {
        Lokus: label,
        "Eksisting Kasus": eksK,
        "Eksisting INA-CBG (Rp)": M(eksIna),
        "Eksisting iDRG (Rp)": M(eksIdrg),
        "Rujuk ke Komp. Lebih Tinggi (Kasus)": Math.round(naikK),
        "Rujuk ke Komp. Lebih Rendah (Kasus)": Math.round(balikK),
        "Total Relokasi Lokus (Kasus)": Math.round(rujukK),
        "Total Relokasi Lokus iDRG (Rp)": M(rujukI),
        "Pengurang Keluar Lokus (Kasus)": Math.round(tanpaK),
        "Pengurang Keluar Lokus iDRG (Rp)": M(tanpaI),
        "Kasus RBKP & iDRG": Math.round(pascaK),
        "Selisih Kasus RBKP & iDRG": Math.round(pascaK - eksK),
        "% Selisih Kasus": ratio(pascaK - eksK, eksK),
        "RBKP & iDRG (Rp)": M(pascaI),
        "Selisih Spending vs INA-CBG (Rp)": M(pascaI - eksIna),
        "% Selisih Spending vs INA-CBG": ratio(pascaI - eksIna, eksIna),
      };
    }));

    const prof = [];
    R.loci.forEach((r) => {
      [1, 2, 3, 4].forEach((l) => prof.push({ Lokus: r.locus.label, Tingkat: LV[l], Kasus: r.byLevel[l].cases, "% Kasus": ratio(r.byLevel[l].cases, r.mapped.cases), "INA-CBG (Rp)": M(r.byLevel[l].ina), "iDRG (Rp)": M(r.byLevel[l].idrg) }));
      prof.push({ Lokus: r.locus.label, Tingkat: "Belum mapping", Kasus: r.unmapped.cases, "% Kasus": null, "INA-CBG (Rp)": M(r.unmapped.ina), "iDRG (Rp)": M(r.unmapped.idrg) });
      prof.push({ Lokus: r.locus.label, Tingkat: "Rawat Jalan", Kasus: r.rj.cases, "% Kasus": null, "INA-CBG (Rp)": M(r.rj.ina), "iDRG (Rp)": M(r.rj.idrg) });
      prof.push({ Lokus: r.locus.label, Tingkat: "Rawat Inap", Kasus: r.ri.cases, "% Kasus": null, "INA-CBG (Rp)": M(r.ri.ina), "iDRG (Rp)": M(r.ri.idrg) });
    });
    addSheet("Profil Tingkat", prof);

    const lay = [], komp = [], sim = [], up = [], sebab = [], lonjakanLayanan = [], lonjakanRsLayanan = [], dampakRs = [];
    R.loci.forEach((r) => {
      getPengurangServiceRows(r).forEach((x) => sebab.push({
        Lokus: r.locus.label,
        Layanan: x.service,
        "Tingkat Klaim Pengurang": x.levels,
        "Kompetensi Tertinggi di Lokus": x.maxCompLabel,
        "RS Tertinggi di Lokus": x.topRsFull,
        "Kasus Pengurang": x.cases,
        "% dari Pengurang Lokus": ratio(x.cases, r.summary.tanpa.cases),
        "INA-CBG (Rp)": M(x.ina),
        "iDRG (Rp)": M(x.idrg),
      }));
      r.services.forEach((s) => {
        const row = { Lokus: r.locus.label, Layanan: s.name };
        [1, 2, 3, 4].forEach((l) => { row[`Kasus ${LV[l]}`] = s.lv[l].cases; });
        [1, 2, 3, 4].forEach((l) => { row[`iDRG ${LV[l]}`] = M(s.lv[l].idrg); });
        Object.assign(row, { "Total Kasus": s.total.cases, "INA-CBG (Rp)": M(s.total.ina), "iDRG (Rp)": M(s.total.idrg), "Selisih (Rp)": M(s.total.idrg - s.total.ina), "Selisih %": ratio(s.total.idrg - s.total.ina, s.total.ina) });
        lay.push(row);
        komp.push({ Lokus: r.locus.label, Layanan: s.name, "Total Kasus": s.total.cases, "RS Dasar": s.rsCount[1], "RS Madya": s.rsCount[2], "RS Utama": s.rsCount[3], "RS Paripurna": s.rsCount[4], "RS Tidak Kompeten": s.rsCount[0], "Kompetensi Tertinggi": LV[s.maxComp], "RS Kompetensi Tertinggi": s.providers.filter((p) => p.comp === s.maxComp).map((p) => p.h.name).join("; ") });
        [1, 2, 3, 4].forEach((l) => {
          const sm = s.sim[l];
          sim.push({ Lokus: r.locus.label, Layanan: s.name, Tingkat: LV[l], Kasus: s.lv[l].cases, "INA-CBG (Rp)": M(s.lv[l].ina), "iDRG (Rp)": M(s.lv[l].idrg),
            "Sesuai Strata": sm.sesuai.cases, "Rujuk Komp. Lebih Tinggi": sm.rujukNaik.cases, "Rujuk Komp. Lebih Rendah": sm.rujukBalik.cases,
            "Total Pool Relokasi": sm.rujuk.cases, "RS Berhak": sm.eligibleCount, "Tambahan per RS": Math.round(sm.perRsCases),
            "Tanpa RS Kompeten (Pengurang)": sm.tanpa.cases, "Pengurang INA-CBG (Rp)": M(sm.tanpa.ina), "Pengurang iDRG (Rp)": M(sm.tanpa.idrg),
            "Dapat Dilayani di Lokus (Kasus)": Math.round(sm.dapat.cases), "RBKP & iDRG (Rp)": M(sm.dapat.idrg),
            "RS Berhak (Layanan Ini)": sm.eligibleNames.join("; ") });
          if (sm.rujuk.cases > 0 && sm.eligibleCount > 0) lonjakanLayanan.push({
            Lokus: r.locus.label, Layanan: s.name, Tingkat: LV[l],
            "Rujuk Komp. Lebih Tinggi": sm.rujukNaik.cases, "Rujuk Komp. Lebih Rendah": sm.rujukBalik.cases, "Pool Limpahan": sm.rujuk.cases,
            "RS Berhak": sm.eligibleCount, "Tambahan per RS (Kasus)": Math.round(sm.perRsCases), "+iDRG per RS (Rp)": M(sm.perRsIdrg),
            "+Potensi iDRG Pool (Rp)": M(sm.rujuk.idrg),
            "Daftar RS Berhak": sm.eligibleList.map((e) => `${e.name} (${LV[e.comp]})`).join("; "),
          });
        });
      });
      r.upGaps.forEach((g) => up.push({ Lokus: r.locus.label, Layanan: g.service, Tingkat: LV[g.level], Kasus: g.demand.cases, "iDRG (Rp)": M(g.demand.idrg), "Tersedia RS Berhak": g.available ? "Ya" : "Tidak", "RS Berhak": g.eligibleNames.join("; "), "Sesuai Strata": g.sesuai.cases, "Rujuk Komp. Lebih Tinggi": g.rujukNaik.cases, "Pengurang Kasus": g.tanpa.cases, "Pengurang INA-CBG": M(g.tanpa.ina), "Pengurang iDRG": M(g.tanpa.idrg) }));
      r.surgeRows.forEach((c) => lonjakanRsLayanan.push({
        Lokus: r.locus.label, "Kode RS": c.code, "Rumah Sakit": c.name, Kelas: c.cls, Layanan: c.service, Kompetensi: LV[c.comp],
        "Eksisting Kasus": c.existing, "Eksisting iDRG (Rp)": M(c.existingIdrg),
        "Masuk Rujuk Komp. Lebih Tinggi": Math.round(c.masukNaik), "Masuk Rujuk Komp. Lebih Rendah": Math.round(c.masukBalik),
        "+Total Masuk": Math.round(c.masuk), "Total Kasus RBKP & iDRG": Math.round(c.pasca), "% Lonjakan": c.surgePct,
        "+Potensi iDRG (Rp)": M(c.masukIdrg), "RBKP & iDRG (Rp)": M(c.pascaIdrg),
        "Masuk Dasar": Math.round(c.masukByLevel[1].cases), "Masuk Madya": Math.round(c.masukByLevel[2].cases), "Masuk Utama": Math.round(c.masukByLevel[3].cases), "Masuk Paripurna": Math.round(c.masukByLevel[4].cases),
      }));
      r.rsImpact.forEach((o) => dampakRs.push({
        Lokus: r.locus.label, "Kode RS": o.code, "Rumah Sakit": o.name, Kelas: o.cls,
        Kepemilikan: o.ownerLabel, "Kelompok Jenis RS": o.jenisGroup, Jenis: o.jenis,
        "Kompetensi Tertinggi": LV[o.maxComp],
        "Eksisting Kasus": o.existing.cases, "Eksisting INA-CBG (Rp)": M(o.existing.ina), "Eksisting iDRG (Rp)": M(o.existing.idrg),
        "Sesuai Strata": o.sesuai.cases,
        "Keluar Rujuk Komp. Lebih Tinggi": o.keluarNaik.cases, "Keluar Rujuk Komp. Lebih Rendah": o.keluarBalik.cases, "Keluar Lokus (Pengurang)": o.keluarLokus.cases, "Total Keluar": o.keluar.cases,
        "Pengurang iDRG (Rp)": M(o.keluar.idrg),
        "Masuk Rujuk Komp. Lebih Tinggi": Math.round(o.masukNaik.cases), "Masuk Rujuk Komp. Lebih Rendah": Math.round(o.masukBalik.cases),
        "+Total Masuk Kasus": Math.round(o.masuk.cases), "% Lonjakan Masuk": o.surgePct, "+Potensi Masuk iDRG (Rp)": M(o.masuk.idrg),
        "Kasus RBKP & iDRG": Math.round(o.pasca.cases), "Net Kasus": Math.round(o.net.cases), "% Net Kasus": o.netCasesPct,
        "RBKP & iDRG (Rp)": M(o.pasca.idrg), "Net iDRG vs Eksisting iDRG (Rp)": M(o.net.idrg), "% Net iDRG": o.netIdrgPct,
        "Selisih RBKP & iDRG vs INA-CBG (Rp)": M(o.pasca.idrg - o.existing.ina), "% vs INA-CBG": o.netVsInaPct,
      }));
    });
    addSheet("Kasus 24 Layanan", lay);
    addSheet("Komposisi Kompetensi", komp);
    addSheet("Rekap Komposisi 4 Lokus", getRekapKomposisiRows().map((x) => ({
      Layanan: x.name,
      "Total Kasus 4 Lokus": x.totalCases,
      "RS Dasar": x.rsCount[1],
      "RS Madya": x.rsCount[2],
      "RS Utama": x.rsCount[3],
      "RS Paripurna": x.rsCount[4],
      "RS Tidak Kompeten": x.rsCount[0],
      "Tertinggi Bandung": LV[x.maxByLocus.bandung.comp],
      "Tertinggi Makassar": LV[x.maxByLocus.makassar.comp],
      "Tertinggi Muara Enim": LV[x.maxByLocus.muaraenim.comp],
      "Tertinggi Tulungagung": LV[x.maxByLocus.tulungagung.comp],
    })));
    addSheet("Simulasi Layanan x Tingkat", sim);
    addSheet("Pengurang Utama-Paripurna", up);
    addSheet("Penyebab Pengurang", sebab);
    addSheet("Lonjakan per Layanan", lonjakanLayanan);
    addSheet("Lonjakan RS x Layanan", lonjakanRsLayanan);
    addSheet("Dampak per RS", dampakRs);

    const ptdRows = [];
    const pushPtd = (label, ptdSim) => {
      [
        { key: "Rawat Inap (RI)", d: ptdSim.ri },
        { key: "Rawat Jalan (RJ)", d: ptdSim.rj },
      ].forEach(({ key, d }) => {
        ptdRows.push({
          Lokus: label,
          "Jenis Layanan": key,
          "Kasus Eksisting": d.existing.cases,
          "INA-CBG Eksisting (Rp)": M(d.existing.ina),
          "iDRG Eksisting (Rp)": M(d.existing.idrg),
          "Sesuai Strata": d.sesuai.cases,
          "Rujuk Komp. Lebih Tinggi": d.rujukNaik.cases,
          "Rujuk Komp. Lebih Rendah": d.rujukBalik.cases,
          "Pengurang Keluar Lokus (Kasus)": d.tanpa.cases,
          "Pengurang Keluar Lokus iDRG (Rp)": M(d.tanpa.idrg),
          "Kasus RBKP & iDRG": d.pasca.cases,
          "RBKP & iDRG (Rp)": M(d.pasca.idrg),
          "% Selisih vs INA-CBG": ratio(d.pasca.idrg - d.existing.ina, d.existing.ina),
        });
      });
    };
    R.loci.forEach((r) => pushPtd(r.locus.label, r.ptdSim));
    pushPtd("TOTAL 4 LOKUS", R.ptdSim);
    addSheet("Dampak RI vs RJ", ptdRows);

    const ownJenisRows = [];
    const pushGroupRows = (lokusLabel, dimName, list) => {
      list.forEach((g) => {
        if (!g.rsCount && !g.existing.cases) return;
        ownJenisRows.push({
          Lokus: lokusLabel,
          Dimensi: dimName,
          Kelompok: g.label,
          "Jumlah RS": g.rsCount,
          "Kasus Eksisting": g.existing.cases,
          "INA-CBG Eksisting (Rp)": M(g.existing.ina),
          "Sesuai Strata": g.sesuai.cases,
          "Keluar (Kasus)": g.keluar.cases,
          "Masuk (Kasus)": Math.round(g.masuk.cases),
          "Kasus RBKP & iDRG": Math.round(g.pasca.cases),
          "Net Kasus": Math.round(g.net.cases),
          "% Net Kasus": ratio(g.net.cases, g.existing.cases),
          "RBKP & iDRG (Rp)": M(g.pasca.idrg),
          "% Selisih vs INA-CBG": ratio(g.pasca.idrg - g.existing.ina, g.existing.ina),
        });
      });
    };
    R.loci.forEach((r) => {
      pushGroupRows(r.locus.label, "Kepemilikan", r.ownerSummary);
      pushGroupRows(r.locus.label, "Kelompok Jenis RS", r.jenisSummary);
    });
    pushGroupRows("TOTAL 4 LOKUS", "Kepemilikan", R.ownerSummary);
    pushGroupRows("TOTAL 4 LOKUS", "Kelompok Jenis RS", R.jenisSummary);
    addSheet("Dampak Kepemilikan & Jenis", ownJenisRows);

    const whatIfRows = [];
    W.byLocus.forEach((w) => {
      [
        { skenario: "Aktual", res: w.base, rs: w.targetBase, upgrades: 0 },
        { skenario: "What-If Tahap 1 (Top 3 Gap)", res: w.top3, rs: w.targetTop3, upgrades: w.upgradesTop3.length },
        { skenario: "What-If Penuh (Semua Gap)", res: w.allGap, rs: w.targetAll, upgrades: w.upgradesAll.length },
      ].forEach(({ skenario, res, rs, upgrades }) => {
        const pascaK = res.totals.cases - res.summary.tanpa.cases;
        const pascaI = res.totals.idrg - res.summary.tanpa.idrg;
        const baseTanpa = w.base.summary.tanpa.cases;
        whatIfRows.push({
          Lokus: w.locus.label,
          Skenario: skenario,
          "Layanan Gap Ditingkatkan": upgrades,
          "RS Rujukan Kunci": w.targetRs.name,
          "RS Penyangga Madya": w.upgradesAll.some((u) => u.supportNeeded) && w.supportRs ? w.supportRs.name : "-",
          "Kasus Eksisting Lokus": res.totals.cases,
          "INA-CBG Eksisting (Rp)": M(res.totals.ina),
          "Pengurang Keluar (Kasus)": res.summary.tanpa.cases,
          "Kasus Diselamatkan": baseTanpa - res.summary.tanpa.cases,
          "Kasus RBKP & iDRG": pascaK,
          "RBKP & iDRG (Rp)": M(pascaI),
          "% vs INA-CBG": ratio(pascaI - res.totals.ina, res.totals.ina),
          "RS Kunci Eksisting": rs.existing.cases,
          "RS Kunci Kasus RBKP & iDRG": Math.round(rs.pasca.cases),
          "RS Kunci iDRG (Rp)": M(rs.pasca.idrg),
        });
      });
    });
    addSheet("Simulasi What-If", whatIfRows);

    const rs = [], mat = [], det = [];
    R.loci.forEach((r) => {
      r.hospitals.forEach((h) => {
        rs.push({ Lokus: r.locus.label, "Kode RS": h.code, "Rumah Sakit": h.name, Jenis: h.jenis, Kepemilikan: h.owner, Kelas: h.cls, "Total Kasus": h.all.cases, "INA-CBG (Rp)": M(h.all.ina), "iDRG (Rp)": M(h.all.idrg), "Selisih %": ratio(h.all.idrg - h.all.ina, h.all.ina), "Kasus RJ": h.rj.cases, "Kasus RI": h.ri.cases, "Belum Mapping": h.unmappedM.cases, "Kompetensi Tertinggi": LV[h.maxComp] });
        const m = { Lokus: r.locus.label, "Kode RS": h.code, "Rumah Sakit": h.name, Kelas: h.cls };
        D.services.forEach((s, i) => { m[s] = h.comp[i] === null || h.comp[i] === undefined ? "-" : LV[h.comp[i]]; });
        mat.push(m);
        D.services.forEach((s, si) => {
          const x = h.svc[si];
          if (!x.total.cases) return;
          const comp = h.comp[si] ?? 0;
          const ok = [1, 2, 3, 4].reduce((a, l) => a + (C.canServe(comp, l) ? x.lv[l].cases : 0), 0);
          det.push({ Lokus: r.locus.label, "Kode RS": h.code, "Rumah Sakit": h.name, Kelas: h.cls, Layanan: s, "Kompetensi RS": LV[comp], "Kasus Dasar": x.lv[1].cases, "Kasus Madya": x.lv[2].cases, "Kasus Utama": x.lv[3].cases, "Kasus Paripurna": x.lv[4].cases, "Total Kasus": x.total.cases, "Sesuai Kompetensi": ok, "Tidak Sesuai": x.total.cases - ok, "INA-CBG (Rp)": M(x.total.ina), "iDRG (Rp)": M(x.total.idrg) });
        });
      });
    });
    addSheet("Daftar RS", rs);
    addSheet("Matriks RS x Layanan", mat);
    addSheet("Detail RS x Layanan", det);

    // DRG pengurang struktural
    const drg = [];
    R.loci.forEach((r) => {
      (D.drg[r.locus.id] || []).forEach(([si, l, code, n, ina, idrg]) => {
        if (!r.services[si].sim[l].tanpa.cases) return;
        drg.push({ Lokus: r.locus.label, Layanan: D.services[si], Tingkat: LV[l], "Kompetensi Tertinggi di Lokus": LV[r.services[si].maxComp], "Kode iDRG": code, "Deskripsi iDRG": D.drgDesc[code] || "", Kasus: n, "INA-CBG (Rp)": ina, "iDRG (Rp)": idrg });
      });
    });
    drg.sort((a, b) => a.Lokus.localeCompare(b.Lokus) || b.Kasus - a.Kasus);
    addSheet("DRG Pengurang Struktural", drg);

    const scenSlug = state.scenario === "top_rs_top3" ? "-whatif-tahap1" : state.scenario === "top_rs_gap" ? "-whatif-penuh" : "";
    XLSX.writeFile(wb, `analisis-market-share-piloting-idrg${scenSlug}-${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast("Excel berhasil diunduh");
  }

  function syncModeUi() {
    const isExec = state.mode === "exec";
    document.getElementById("modeExecBtn")?.classList.toggle("active", isExec);
    document.getElementById("modeTechBtn")?.classList.toggle("active", !isExec);
    const bExec = document.getElementById("btnPptxExec");
    const bLocus = document.getElementById("btnPptxLocus");
    const bAll = document.getElementById("btnPptxAll");
    if (bExec) bExec.hidden = !isExec;
    if (bLocus) bLocus.hidden = isExec;
    if (bAll) bAll.hidden = isExec;
  }

  function setMode(mode) {
    if (mode !== "exec" && mode !== "tech") return;
    state.mode = mode;
    localStorage.setItem("pilot_mode", mode);
    syncModeUi();
    buildViews();
    show(VIEWS[0].id);
  }

  function setSidebarCollapsed(collapsed) {
    const shell = document.querySelector(".pilot-shell");
    const btn = document.getElementById("sideToggleBtn");
    const next = Boolean(collapsed);
    shell?.classList.toggle("side-collapsed", next);
    localStorage.setItem("pilot_side_collapsed", next ? "1" : "0");
    if (btn) {
      btn.textContent = next ? "☰ Menu" : "◀ Tutup Menu";
      btn.setAttribute("aria-expanded", String(!next));
    }
  }

  // ---------- init ----------
  function init() {
    if (!D || !C) { document.getElementById("pilotBoot").textContent = "Data piloting tidak ditemukan. Jalankan python build_piloting_dataset.py"; return; }
    document.getElementById("pilotNav").addEventListener("click", (e) => {
      const title = e.target.closest(".nav-group-title");
      if (title) { title.parentElement.classList.toggle("collapsed"); return; }
      const button = e.target.closest(".nav-btn");
      if (button) show(button.dataset.view);
    });
    document.getElementById("modeExecBtn")?.addEventListener("click", () => setMode("exec"));
    document.getElementById("modeTechBtn")?.addEventListener("click", () => setMode("tech"));
    const scenSel = document.getElementById("scenarioSelect");
    if (scenSel) {
      scenSel.value = state.scenario;
      scenSel.addEventListener("change", (e) => {
        state.scenario = e.target.value || "baseline";
        recompute();
        show(state.view);
      });
    }
    document.getElementById("serviceSelect").addEventListener("change", (e) => {
      state.service[e.target.dataset.locus] = Number(e.target.value);
      state.detailPage[e.target.dataset.locus] = 0;
      show(state.view);
    });
    document.getElementById("hospitalSelect")?.addEventListener("change", (e) => {
      state.simHospital[e.target.dataset.locus] = e.target.value || "ALL";
      show(state.view);
    });
    document.getElementById("detailPageSelect")?.addEventListener("change", (e) => {
      state.detailPage[e.target.dataset.locus] = Number(e.target.value) || 0;
      show(state.view);
    });
    document.getElementById("prevBtn").addEventListener("click", () => { const i = VIEWS.findIndex((v) => v.id === state.view); if (i > 0) show(VIEWS[i - 1].id); });
    document.getElementById("nextBtn").addEventListener("click", () => { const i = VIEWS.findIndex((v) => v.id === state.view); if (i < VIEWS.length - 1) show(VIEWS[i + 1].id); });
    document.addEventListener("keydown", (e) => {
      if (/input|select|textarea/i.test(e.target.tagName)) return;
      if (e.key === "ArrowRight" || e.key === "PageDown") document.getElementById("nextBtn").click();
      if (e.key === "ArrowLeft" || e.key === "PageUp") document.getElementById("prevBtn").click();
      if (e.key === "[") setSidebarCollapsed(!document.querySelector(".pilot-shell")?.classList.contains("side-collapsed"));
    });
    document.getElementById("btnExcel").addEventListener("click", exportExcel);
    document.getElementById("btnPptxOne").addEventListener("click", (e) => exportPptx([state.view], e.currentTarget));
    document.getElementById("btnPptxExec")?.addEventListener("click", (e) => {
      const date = new Date().toISOString().slice(0, 10);
      exportPptx(VIEWS.map((v) => v.id), e.currentTarget, { expandServices: false, fileName: `paparan-eksekutif-piloting-idrg-${date}.pptx` });
    });
    document.getElementById("btnPptxLocus")?.addEventListener("click", (e) => {
      const locus = D.loci.find((l) => state.view.startsWith(`${l.id}-`));
      if (!locus) {
        toast("Pilih salah satu lokus dulu (Bandung/Makassar/Muara Enim/Tulungagung) untuk ekspor per lokus");
        return;
      }
      const ids = VIEWS.filter((v) => v.id.startsWith(`${locus.id}-`)).map((v) => v.id);
      const date = new Date().toISOString().slice(0, 10);
      exportPptx(ids, e.currentTarget, { expandServices: true, fileName: `piloting-idrg-${locus.id}-24-layanan-${date}.pptx` });
    });
    document.getElementById("btnPptxAll").addEventListener("click", (e) => {
      const date = new Date().toISOString().slice(0, 10);
      exportPptx(VIEWS.map((v) => v.id), e.currentTarget, { expandServices: true, fileName: `piloting-idrg-4-lokus-24-layanan-${date}.pptx` });
    });
    document.getElementById("sideToggleBtn")?.addEventListener("click", () => {
      setSidebarCollapsed(!document.querySelector(".pilot-shell")?.classList.contains("side-collapsed"));
    });
    document.getElementById("sideCloseBtn")?.addEventListener("click", () => setSidebarCollapsed(true));
    setSidebarCollapsed(localStorage.getItem("pilot_side_collapsed") === "1");
    window.addEventListener("resize", fit);
    document.getElementById("pilotSideNote").innerHTML = `<b>Data:</b> Uji Coba iDRG (${fN(D.meta.rows)} baris).<br><b>Tarif iDRG:</b> ${TARIF_IDRG}.<br>Navigasi: ◀ ▶ atau tombol panah keyboard.`;
    syncModeUi();
    recompute();
    show(state.view);
    document.getElementById("pilotBoot").remove();
  }
  init();
  window.pilotingApp = { get results() { return R; }, get comparison() { return W; }, show, exportExcel, views: () => VIEWS.map((v) => v.id) };
})();
