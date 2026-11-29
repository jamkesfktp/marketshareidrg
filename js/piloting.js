/* Analisis Market Share Lokus Piloting iDRG - UI, slide, peta, ekspor Excel & PPTX DOM */
(function () {
  "use strict";
  const D = window.pilotingData;
  const C = window.PilotingCore;
  const LV = C.LEVEL_NAMES;
  const LV_SHORT = ["TK", "D", "M", "U", "P"];
  const PERIOD = "15 Okt 2025 - 14 Okt 2026";
  const TARIF_IDRG = "iDRG 1363 + AF (dampak 8,8%)";
  const MATRIX_ROWS = 24;
  const DETAIL_ROWS = 20;

  const state = {
    view: "cover",
    service: {},
  };
  let R = null; // hasil computeAll
  let VIEWS = [];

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
  const delta = (ina, idrg) => {
    const d = idrg - ina, p = ratio(d, ina);
    return { d, p, cls: d >= 0 ? "pos" : "neg", txt: `${d >= 0 ? "+" : ""}${fP(p)}` };
  };
  const shortName = (s, n = 34) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

  // ---------- compute ----------
  function recompute() {
    R = C.computeAll(D);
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
    VIEWS = [{ id: "cover", group: "Ringkasan", label: "Peta 4 Lokus Piloting", render: renderCover }];
    R.loci.forEach((r) => {
      const g = r.locus.label;
      const id = r.locus.id;
      VIEWS.push({ id: `${id}-profil`, group: g, label: "Profil & Kasus Regional", render: () => renderProfil(r) });
      VIEWS.push({ id: `${id}-layanan`, group: g, label: "Kasus per 24 Layanan", render: () => renderLayanan(r) });
      VIEWS.push({ id: `${id}-komposisi`, group: g, label: "Komposisi Kompetensi RS", render: () => renderKomposisi(r) });
      const pages = Math.max(1, Math.ceil(r.hospitals.length / MATRIX_ROWS));
      for (let p = 0; p < pages; p++) VIEWS.push({ id: `${id}-matriks-${p + 1}`, group: g, label: `Matriks RS × Layanan${pages > 1 ? ` (${p + 1}/${pages})` : ""}`, render: () => renderMatriks(r, p, pages) });
      VIEWS.push({ id: `${id}-simulasi`, group: g, label: "Simulasi 24 Layanan", render: () => renderSimulasi(r) });
      VIEWS.push({ id: `${id}-detail`, group: g, label: "Simulasi per Layanan", render: () => renderDetail(r), service: true, locus: id });
      VIEWS.push({ id: `${id}-pengurang`, group: g, label: "Pengurang Utama & Paripurna", render: () => renderPengurang(r) });
      VIEWS.push({ id: `${id}-sebab-pengurang`, group: g, label: "Rincian Penyebab Pengurang", render: () => renderSebabPengurang(r) });
      VIEWS.push({ id: `${id}-kapasitas`, group: g, label: "Lonjakan & Dampak RS Rujukan", render: () => renderKapasitas(r) });
      VIEWS.push({ id: `${id}-kesimpulan`, group: g, label: "Kesimpulan Eksisting vs Pasca RBKP", render: () => renderKesimpulan(r) });
    });
    VIEWS.push({ id: "rekap", group: "Rekap", label: "Rekap Penjumlahan 4 Lokus", render: renderRekap });
    if (!VIEWS.find((v) => v.id === state.view)) state.view = "cover";
  }

  // ---------- slide frame ----------
  function frame(title, locusLabel, body, note = "") {
    return `<section class="pslide">
      <header class="ps-head"><h1>${esc(title)}${locusLabel ? ` - <span>${esc(locusLabel)}</span>` : ""}</h1>
        <div class="ps-badge">Data Uji Coba iDRG<br><b>periode ${PERIOD}</b></div></header>
      <div class="ps-body">${body}</div>
      <footer class="ps-foot"><div class="ps-note">${note}</div><img src="img/logo-kemenkes.png" alt="Kemenkes"></footer>
    </section>`;
  }
  const unmappedNote = (r) => (r.locus.defaultedDasar ? `*Termasuk ${fN(r.locus.defaultedDasar)} kasus tanpa mapping kompetensi awal yang di-default ke tingkat Dasar. ` : "");
  const tarifNote = `Spending INA-CBG = total tarif INA-CBG; spending iDRG = ${TARIF_IDRG}.`;

  // ---------- map ----------
  let svgCache = null;
  async function getSvg() {
    if (!svgCache) svgCache = await fetch("assets/indonesia.svg").then((r) => r.text());
    return svgCache;
  }
  const proj = (lat, lng) => [-3978.87 + 41.9285 * lng - 0.3724 * lat, 382.17 + 0.3414 * lng - 43.38 * lat];
  const CLS_COLOR = { A: "#dc2626", B: "#ea580c", C: "#0284c7", D: "#16a34a" };

  async function drawMap(box) {
    const mode = box.dataset.map;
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
      svg.setAttribute("viewBox", "80 180 1240 560");
      D.loci.forEach((l, i) => {
        const [x, y] = proj(l.lat, l.lng);
        const r = R.byId[l.id];
        mk("circle", { cx: x, cy: y, r: 13, fill: "#c40d14", stroke: "#fff", "stroke-width": 4 });
        mk("circle", { cx: x, cy: y, r: 4.5, fill: "#fff" });
        const off = [[-150, -70], [40, -88], [-250, 40], [40, 54]][i];
        mk("line", { x1: x, y1: y, x2: x + off[0] + 95, y2: y + off[1] + 22, stroke: "#c40d14", "stroke-width": 2.2 });
        mk("rect", { x: x + off[0], y: y + off[1], width: 190, height: 46, rx: 9, fill: "#ffffff", stroke: "#17b3a9", "stroke-width": 2.5 });
        const t1 = mk("text", { x: x + off[0] + 95, y: y + off[1] + 19, "text-anchor": "middle", "font-size": 16, "font-weight": 800, fill: "#0f766e", "font-family": "Arial" });
        t1.textContent = l.label;
        const t2 = mk("text", { x: x + off[0] + 95, y: y + off[1] + 37, "text-anchor": "middle", "font-size": 13, "font-weight": 700, fill: "#334155", "font-family": "Arial" });
        t2.textContent = `${r.hospitals.length} RS · ${fN(r.totals.cases)} kasus`;
      });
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
    const lbl = mk("text", { x: cx, y: cy - 36, "text-anchor": "middle", "font-size": 9, "font-weight": 800, fill: "#0f766e", "font-family": "Arial", stroke: "#fff", "stroke-width": 2.2, "paint-order": "stroke" });
    lbl.textContent = l.label.toUpperCase();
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
          <div class="map-box" data-map="all" style="flex:1;min-height:0;"></div>
          <div class="kpi-row" style="grid-template-columns:repeat(4,1fr);">
            <div class="kpi teal"><div class="k-lbl">RS aktif 4 lokus</div><div class="k-val">${fN(R.rsCount)}</div><div class="k-sub">RS & klinik utama penagih klaim</div></div>
            <div class="kpi"><div class="k-lbl">Total kasus</div><div class="k-val">${fN(R.totals.cases)}</div><div class="k-sub">15 Okt 2025 – 14 Okt 2026</div></div>
            <div class="kpi orange"><div class="k-lbl">Spending INA-CBG</div><div class="k-val">${fRp(R.totals.ina)}</div><div class="k-sub">tarif INA-CBG eksisting</div></div>
            <div class="kpi blue"><div class="k-lbl">Spending iDRG</div><div class="k-val">${fRp(R.totals.idrg)}</div><div class="k-sub">${dl.txt} terhadap INA-CBG</div></div>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;">${cards}</div>
      </div>`;
    return frame("Analisis Market Share Lokus Piloting iDRG", "", body, `Lokus: Kota Bandung, Kota Makassar, Kab. Muara Enim, Kab. Tulungagung. ${tarifNote}`);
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
          <div class="card grey" style="padding:12px 18px;display:grid;grid-template-columns:1fr 250px;gap:10px;">
            <div>
              <div style="font-size:30px;font-weight:800;color:#555;">Sebaran RS AKTIF: ${fN(r.hospitals.length)}</div>
              <div style="font-size:30px;font-weight:800;color:#0f8f86;">A: ${cc.A} &nbsp;| B: ${cc.B} &nbsp;| C: ${cc.C} &nbsp;| D: ${cc.D}</div>
              <table style="margin-top:8px;font-size:17px;font-weight:700;color:#555;border-collapse:collapse;">
                <tr><td style="padding:1px 16px 1px 0;">TOTAL KASUS REGIONAL</td><td>: ${fN(r.totals.cases)} Kasus</td></tr>
                <tr><td style="padding:1px 16px 1px 0;">SPENDING INA-CBG REGIONAL</td><td>: ${fRp(r.totals.ina)}</td></tr>
                <tr><td style="padding:1px 16px 1px 0;">SPENDING iDRG REGIONAL</td><td>: ${fRp(r.totals.idrg)} <span style="color:${dl.d >= 0 ? "#15803d" : "#b91c1c"};font-size:15px;">(${dl.txt})</span></td></tr>
              </table>
            </div>
            <div class="kpi-row" style="grid-template-columns:1fr;align-content:center;">
              <div class="kpi teal" style="padding:7px 10px;"><div class="k-lbl">Rawat Jalan</div><div class="k-val" style="font-size:19px;">${fN(r.rj.cases)}</div><div class="k-sub">${fRp(r.rj.idrg)} iDRG</div></div>
              <div class="kpi orange" style="padding:7px 10px;"><div class="k-lbl">Rawat Inap</div><div class="k-val" style="font-size:19px;">${fN(r.ri.cases)}</div><div class="k-sub">${fRp(r.ri.idrg)} iDRG</div></div>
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
          <div class="insight"><div class="ic">!</div><ul>
            <li>Terdapat <b>${fN(r.totals.cases)}</b> kasus di ${esc(r.locus.label)} dengan spending INA-CBG <b>${fRp(r.totals.ina)}</b>; bila memakai tarif iDRG menjadi <b>${fRp(r.totals.idrg)}</b> (${dl.txt}).</li>
            <li>Kasus terbanyak pada kompetensi <b>${LV[dom.l]}</b> ${fP(ratio(dom.cases, totalMapped))} (${fN(dom.cases)} kasus); Top 5 RS menguasai <b>${fP(ratio(top5, r.totals.cases))}</b> kasus.</li>
            <li>Kasus Utama + Paripurna: <b>${fN(r.byLevel[3].cases + r.byLevel[4].cases)}</b> kasus (${fRp(r.byLevel[3].idrg + r.byLevel[4].idrg)} iDRG).</li>
          </ul></div>
        </div>
      </div>`;
    return frame("Profil & Kasus Regional", r.locus.label, body, unmappedNote(r) + tarifNote);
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
          <td class="r"><b>${fN(s.total.cases)}</b></td><td class="r">${fP(ratio(s.total.cases, tot.cases))}</td><td class="r">${fM(s.total.ina)}</td><td class="r">${fM(s.total.idrg)}</td><td class="r ${dl.cls}">${fM(dl.d)}</td><td class="r ${dl.cls}">${dl.txt}</td></tr>`;
        }).join("")}
        <tr class="total"><td></td><td>TOTAL REGIONAL</td>${[1, 2, 3, 4].map((l) => `<td class="r">${fN(r.byLevel[l].cases)}</td>`).join("")}<td class="r">${fN(tot.cases)}</td><td class="r">100,00%</td><td class="r">${fM(tot.ina)}</td><td class="r">${fM(tot.idrg)}</td><td class="r">${fM(tot.idrg - tot.ina)}</td><td class="r">${delta(tot.ina, tot.idrg).txt}</td></tr>
      </table>`;
    return frame("Kasus Regional per 24 Layanan", r.locus.label, body, unmappedNote(r) + "Nilai rupiah dalam miliar (M). " + tarifNote);
  }

  function renderKomposisi(r) {
    const svcs = [...r.services].sort((a, b) => b.total.cases - a.total.cases);
    const body = `
      <div class="legend"><span><i class="lv4"></i>P = Paripurna</span><span><i class="lv3"></i>U = Utama</span><span><i class="lv2"></i>M = Madya</span><span><i class="lv1"></i>D = Dasar</span><span><i class="lv0"></i>TK = Tidak Kompeten / belum terpetakan</span><span class="muted">Jumlah RS dihitung dari RS yang memiliki klaim pada layanan tersebut.</span></div>
      <table class="pt compact" style="font-size:12.5px;">
        <tr><th style="width:30px;">No</th><th>Layanan</th><th>Total Kasus</th><th>RS Paripurna</th><th>RS Utama</th><th>RS Madya</th><th>RS Dasar</th><th>RS TK</th><th>Tertinggi di Lokus</th><th>RS dengan Kompetensi Tertinggi</th></tr>
        ${svcs.map((s, i) => {
          const tops = s.providers.filter((p) => p.comp === s.maxComp && s.maxComp > 0).sort((a, b) => b.m.total.cases - a.m.total.cases);
          const names = tops.slice(0, 2).map((p) => shortName(p.h.name, 28)).join("; ") + (tops.length > 2 ? ` +${tops.length - 2} RS` : "");
          return `<tr><td class="c">${i + 1}</td><td>${esc(s.name)}</td><td class="r">${fN(s.total.cases)}</td>
            ${[4, 3, 2, 1, 0].map((l) => `<td class="c ${s.rsCount[l] ? "" : "muted"}">${s.rsCount[l] || "–"}</td>`).join("")}
            <td class="c">${s.maxComp ? `${chip(s.maxComp)} ${LV[s.maxComp]}` : chip(0)}</td><td style="font-size:11.5px;">${esc(names || "–")}</td></tr>`;
        }).join("")}
      </table>`;
    return frame("Komposisi Kompetensi RS per Layanan", r.locus.label, body, "Kompetensi RS = kolom faskes_kompetensi per layanan (kelompok ICD) pada data okt2026.");
  }

  function renderMatriks(r, page, pages) {
    const hs = r.hospitals.slice(page * MATRIX_ROWS, (page + 1) * MATRIX_ROWS);
    const svcs = [...r.services].sort((a, b) => b.total.cases - a.total.cases);
    const abbr = (n) => n.replace(/ dan /gi, " & ").replace(/Imunologi/i, "Imun").replace(/Rheumatologi/i, "Rheum").replace(/Muskuloskeletal/i, "Muskulo").replace(/Jaringan Lunak/i, "Jar.Lunak").replace(/Pembuluh darah/i, "PD").replace(/Neuroscience/i, "Neuro").replace(/Hepatobiliar/i, "Hepato").replace(/Endokrin, Nutrisi & Metabolik/i, "Endokrin").replace(/Rehabilitas Medis/i, "Rehab").replace(/Multiple Trauma/i, "Multi");
    const body = `
      <div class="legend"><span><i class="lv4"></i>P Paripurna</span><span><i class="lv3"></i>U Utama</span><span><i class="lv2"></i>M Madya</span><span><i class="lv1"></i>D Dasar</span><span><i class="lv0"></i>TK Tidak Kompeten</span><span><i style="background:#fff;border:1px solid #cbd5e1"></i>– tidak ada klaim</span><span class="muted">RS diurutkan menurut total kasus. Halaman ${page + 1} dari ${pages}.</span></div>
      <table class="pt compact" style="font-size:11px;table-layout:fixed;">
        <tr><th style="width:26px;">No</th><th style="width:250px;">Rumah Sakit</th><th style="width:38px;">Kls</th><th style="width:72px;">Kasus</th>${svcs.map((s) => `<th style="font-size:9px;padding:3px 1px;text-transform:none;height:64px;">${esc(abbr(s.name))}</th>`).join("")}</tr>
        ${hs.map((h, i) => `<tr><td class="c">${page * MATRIX_ROWS + i + 1}</td><td style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(h.name)}</td><td class="c">${esc(h.cls)}</td><td class="r">${fN(h.all.cases)}</td>${svcs.map((s) => `<td class="c" style="padding:2px 1px;">${chip(h.comp[s.index])}</td>`).join("")}</tr>`).join("")}
      </table>`;
    return frame("Matriks Kompetensi RS × 24 Layanan", r.locus.label, body, "Sumber kompetensi: faskes_kompetensi data okt2026.");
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

  function renderSimulasi(r) {
    const s = r.summary;
    const svcs = [...r.services].sort((a, b) => b.total.cases - a.total.cases);
    const rujuk = (x) => x.tertampung.cases + x.melebihi.cases;
    const rujukI = (x) => x.tertampung.idrg + x.melebihi.idrg;
    const exp = explainPengurang(r, 2);
    const body = `
      <div class="kpi-row" style="grid-template-columns:repeat(5,1fr);">
        <div class="kpi"><div class="k-lbl">Total kasus termapping</div><div class="k-val">${fN(r.mapped.cases)}</div><div class="k-sub">${fRp(r.mapped.idrg)} iDRG</div></div>
        <div class="kpi green"><div class="k-lbl">Sesuai kompetensi RS</div><div class="k-val">${fN(s.sesuai.cases)}</div><div class="k-sub">${fP(ratio(s.sesuai.cases, r.mapped.cases))} · ${fRp(s.sesuai.idrg)}</div></div>
        <div class="kpi amber"><div class="k-lbl">Perlu dirujuk dalam lokus</div><div class="k-val">${fN(rujuk(s))}</div><div class="k-sub">${fP(ratio(rujuk(s), r.mapped.cases))} · ${fRp(rujukI(s))}</div></div>
        <div class="kpi red"><div class="k-lbl">Tidak ada RS kompeten (pengurang)</div><div class="k-val">${fN(s.tanpa.cases)}</div><div class="k-sub">${fP(ratio(s.tanpa.cases, r.mapped.cases))} · ${fRp(s.tanpa.idrg)}</div></div>
        <div class="kpi teal"><div class="k-lbl">Dapat dilayani di lokus</div><div class="k-val">${fP(ratio(s.sesuai.cases + rujuk(s), r.mapped.cases))}</div><div class="k-sub">${fN(s.sesuai.cases + rujuk(s))} kasus sesuai kompetensi</div></div>
      </div>
      <div class="legend"><span><i class="b-ok"></i>Sesuai kompetensi RS yang melayani</span><span><i class="b-ref"></i>Tidak sesuai, ada RS kompeten di lokus (dirujuk)</span><span><i class="b-none"></i>Tidak ada RS kompeten di lokus (pengurang)</span></div>
      <table class="pt compact" style="font-size:12px;">
        <tr><th style="width:28px;">No</th><th>Layanan</th><th>Total Kasus</th><th>Sesuai Kompetensi</th><th>Perlu Dirujuk</th><th>Tanpa RS Kompeten</th><th>% Dapat Dilayani</th><th>iDRG Dapat Dilayani (M)</th><th>iDRG Pengurang (M)</th><th style="width:210px;">Komposisi</th></tr>
        ${svcs.map((x, i) => {
          const sm = x.summary, rj = rujuk(sm);
          const pct = ratio(sm.sesuai.cases + rj, x.total.cases);
          return `<tr><td class="c">${i + 1}</td><td>${esc(x.name)}</td><td class="r">${fN(x.total.cases)}</td><td class="r">${fN(sm.sesuai.cases)}</td><td class="r">${fN(rj)}</td>
            <td class="r ${sm.tanpa.cases ? "hl" : ""}">${fN(sm.tanpa.cases)}</td><td class="r ${pct < 0.999 ? "warn" : "ok"}">${fP(pct, 1)}</td><td class="r">${fM(sm.sesuai.idrg + rujukI(sm))}</td><td class="r ${sm.tanpa.idrg ? "neg" : ""}">${fM(sm.tanpa.idrg)}</td>
            <td>${stackBar(x.total.cases, [[sm.sesuai.cases, "b-ok"], [rj, "b-ref"], [sm.tanpa.cases, "b-none"]])}</td></tr>`;
        }).join("")}
        <tr class="total"><td></td><td>TOTAL</td><td class="r">${fN(r.mapped.cases)}</td><td class="r">${fN(s.sesuai.cases)}</td><td class="r">${fN(rujuk(s))}</td><td class="r">${fN(s.tanpa.cases)}</td><td class="r">${fP(ratio(s.sesuai.cases + rujuk(s), r.mapped.cases), 1)}</td><td class="r">${fM(s.sesuai.idrg + rujukI(s))}</td><td class="r">${fM(s.tanpa.idrg)}</td><td></td></tr>
      </table>`;
    return frame("Simulasi 24 Layanan Sesuai Kompetensi RS", r.locus.label, body, `Kompetensi RS (faskes_kompetensi) dinilai per masing-masing 24 layanan, bukan otomatis Paripurna di semua layanan. Pengurang terbesar di ${r.locus.label}: ${exp.textHtml.replace(/<[^>]+>/g, "")}.`);
  }

  function renderDetail(r) {
    const si = state.service[r.locus.id];
    const s = r.services[si];
    const prov = [...s.providers].sort((a, b) => b.m.total.cases - a.m.total.cases);
    const shown = prov.slice(0, DETAIL_ROWS);
    const rest = prov.slice(DETAIL_ROWS);
    const sesuaiOf = (p) => [1, 2, 3, 4].reduce((a, l) => a + (p.comp >= l ? p.m.lv[l].cases : 0), 0);
    const body = `
      <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(340px,34%);gap:14px;">
        <table class="pt compact" style="font-size:13px;">
          <tr><th>Tingkat Klaim</th><th>Kasus</th><th>Sesuai</th><th>Perlu Dirujuk</th><th>Tanpa RS Kompeten</th><th>RS Kompeten di Lokus</th><th>iDRG (M)</th><th>iDRG Pengurang (M)</th></tr>
          ${[1, 2, 3, 4].map((l) => {
            const sm = s.sim[l];
            return `<tr><td class="lvl">${LV[l]}</td><td class="r">${fN(s.lv[l].cases)}</td><td class="r">${fN(sm.sesuai.cases)}</td><td class="r">${fN(sm.tertampung.cases + sm.melebihi.cases)}</td><td class="r ${sm.tanpa.cases ? "hl" : ""}">${fN(sm.tanpa.cases)}</td><td class="c ${sm.eligibleCount ? "ok" : "hl"}">${sm.eligibleCount} RS</td><td class="r">${fM(s.lv[l].idrg)}</td><td class="r">${fM(sm.tanpa.idrg)}</td></tr>`;
          }).join("")}
          <tr class="total"><td>TOTAL</td><td class="r">${fN(s.total.cases)}</td><td class="r">${fN(s.summary.sesuai.cases)}</td><td class="r">${fN(s.summary.tertampung.cases + s.summary.melebihi.cases)}</td><td class="r">${fN(s.summary.tanpa.cases)}</td><td class="c">${s.providers.length} RS</td><td class="r">${fM(s.total.idrg)}</td><td class="r">${fM(s.summary.tanpa.idrg)}</td></tr>
        </table>
        <div class="card" style="padding:10px 14px;">
          <div class="sec-title">Komposisi kompetensi RS — ${esc(s.name)}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">${[4, 3, 2, 1, 0].map((l) => `<div class="kpi" style="flex:1;min-width:80px;padding:6px 8px;border-left-color:${["#9ca3af", "#2563eb", "#16a34a", "#d97706", "#be123c"][l]};"><div class="k-lbl">${LV[l]}</div><div class="k-val" style="font-size:22px;">${s.rsCount[l]}</div><div class="k-sub">RS</div></div>`).join("")}</div>
          <div class="small muted" style="margin-top:6px;">Kompetensi tertinggi di lokus: <b>${LV[s.maxComp]}</b>. ${s.maxComp < 4 && (s.lv[4].cases || (s.maxComp < 3 && s.lv[3].cases)) ? `<span class="pill red">Ada kasus di atas kompetensi tertinggi lokus</span>` : `<span class="pill green">Seluruh tingkat klaim tersedia di lokus</span>`}</div>
        </div>
      </div>
      <table class="pt compact orange" style="font-size:12px;">
        <tr><th style="width:28px;">No</th><th>Rumah Sakit</th><th>Kls</th><th>Kompetensi Layanan</th><th>Dasar</th><th>Madya</th><th>Utama</th><th>Paripurna</th><th>Total Kasus</th><th>Sesuai Kompetensi</th><th>Tidak Sesuai</th><th>% Sesuai</th><th>iDRG (M)</th></tr>
        ${shown.map((p, i) => {
          const ok = sesuaiOf(p), bad = p.m.total.cases - ok;
          return `<tr><td class="c">${i + 1}</td><td>${esc(shortName(p.h.name, 44))}</td><td class="c">${esc(p.h.cls)}</td><td class="c">${chip(p.comp)} ${LV[p.comp]}</td>${[1, 2, 3, 4].map((l) => `<td class="r ${p.m.lv[l].cases && p.comp < l ? "hl" : ""}">${fN(p.m.lv[l].cases)}</td>`).join("")}<td class="r"><b>${fN(p.m.total.cases)}</b></td><td class="r">${fN(ok)}</td><td class="r ${bad ? "neg" : ""}">${fN(bad)}</td><td class="r">${fP(ratio(ok, p.m.total.cases), 1)}</td><td class="r">${fM(p.m.total.idrg)}</td></tr>`;
        }).join("")}
        ${rest.length ? `<tr><td></td><td colspan="12" class="muted">+ ${rest.length} RS lainnya (${fN(rest.reduce((a, p) => a + p.m.total.cases, 0))} kasus) — lengkap di Excel.</td></tr>` : ""}
      </table>`;
    return frame(`Simulasi Layanan ${s.name}`, r.locus.label, body, "Sel merah = kasus pada tingkat klaim di atas kompetensi RS yang melayani (tidak sesuai kompetensi). Pilih layanan lain melalui menu \"Layanan\" di toolbar.");
  }

  function renderPengurang(r) {
    const svcs = [...r.services].filter((s) => s.lv[3].cases || s.lv[4].cases).sort((a, b) => (b.lv[3].cases + b.lv[4].cases) - (a.lv[3].cases + a.lv[4].cases));
    const avail = (s, l) => {
      const sm = s.sim[l];
      if (!s.lv[l].cases) return `<td class="c muted">–</td>`;
      if (!sm.eligibleCount) return `<td class="c hl">Tidak ada</td>`;
      return `<td class="ok" style="font-size:10.5px;">${sm.eligibleCount} RS: ${esc(shortName(sm.eligibleNames[0], 22))}${sm.eligibleCount > 1 ? ` +${sm.eligibleCount - 1}` : ""}</td>`;
    };
    const tot = { u: 0, p: 0, uT: 0, pT: 0, uI: 0, pI: 0, uIna: 0, pIna: 0 };
    svcs.forEach((s) => { tot.u += s.lv[3].cases; tot.p += s.lv[4].cases; tot.uT += s.sim[3].tanpa.cases; tot.pT += s.sim[4].tanpa.cases; tot.uI += s.sim[3].tanpa.idrg; tot.pI += s.sim[4].tanpa.idrg; tot.uIna += s.sim[3].tanpa.ina; tot.pIna += s.sim[4].tanpa.ina; });
    const exp = explainPengurang(r, 3);
    const body = `
      <div class="kpi-row" style="grid-template-columns:repeat(4,1fr);">
        <div class="kpi amber"><div class="k-lbl">Kasus Utama</div><div class="k-val">${fN(tot.u)}</div><div class="k-sub">pengurang ${fN(tot.uT)} kasus</div></div>
        <div class="kpi violet"><div class="k-lbl">Kasus Paripurna</div><div class="k-val">${fN(tot.p)}</div><div class="k-sub">pengurang ${fN(tot.pT)} kasus</div></div>
        <div class="kpi red"><div class="k-lbl">Pengurang INA-CBG (U+P)</div><div class="k-val">${fRp(tot.uIna + tot.pIna)}</div><div class="k-sub">kasus tanpa RS kompeten di lokus</div></div>
        <div class="kpi red"><div class="k-lbl">Pengurang iDRG (U+P)</div><div class="k-val">${fRp(tot.uI + tot.pI)}</div><div class="k-sub">${fP(ratio(tot.uI + tot.pI, r.mapped.idrg))} dari spending iDRG lokus</div></div>
      </div>
      <div class="insight" style="padding:7px 14px;gap:10px;"><div class="ic" style="width:28px;height:28px;font-size:16px;">!</div><div style="font-size:12.5px;line-height:1.35;color:#1e293b;"><b>Mengapa masih ada pengurang?</b> Pada data <code>okt2026</code>, kompetensi RS (<code>faskes_kompetensi</code>) dinilai <b>per masing-masing 24 layanan</b>—sehingga RS Paripurna belum tentu Paripurna di semua layanan. Pengurang utama di ${esc(r.locus.label)}: ${exp.textHtml}.</div></div>
      <table class="pt compact" style="font-size:11.5px;">
        <tr><th rowspan="2" style="width:26px;">No</th><th rowspan="2">Layanan</th><th colspan="4" style="background-color:#d97706;">UTAMA</th><th colspan="4" style="background-color:#9f1239;">PARIPURNA</th><th rowspan="2">Pengurang Total (M)<br>iDRG</th></tr>
        <tr><th style="background-color:#d97706;">Kasus</th><th style="background-color:#d97706;">RS Kompeten di Lokus</th><th style="background-color:#d97706;">Pengurang Kasus</th><th style="background-color:#d97706;">iDRG (M)</th><th style="background-color:#9f1239;">Kasus</th><th style="background-color:#9f1239;">RS Kompeten di Lokus</th><th style="background-color:#9f1239;">Pengurang Kasus</th><th style="background-color:#9f1239;">iDRG (M)</th></tr>
        ${svcs.map((s, i) => `<tr><td class="c">${i + 1}</td><td>${esc(s.name)}</td>
          <td class="r">${fN(s.lv[3].cases)}</td>${avail(s, 3)}<td class="r ${s.sim[3].tanpa.cases ? "hl" : ""}">${fN(s.sim[3].tanpa.cases)}</td><td class="r">${fM(s.sim[3].tanpa.idrg)}</td>
          <td class="r">${fN(s.lv[4].cases)}</td>${avail(s, 4)}<td class="r ${s.sim[4].tanpa.cases ? "hl" : ""}">${fN(s.sim[4].tanpa.cases)}</td><td class="r">${fM(s.sim[4].tanpa.idrg)}</td>
          <td class="r ${s.sim[3].tanpa.idrg + s.sim[4].tanpa.idrg ? "neg" : ""}">${fM(s.sim[3].tanpa.idrg + s.sim[4].tanpa.idrg)}</td></tr>`).join("")}
        <tr class="total"><td></td><td>TOTAL</td><td class="r">${fN(tot.u)}</td><td></td><td class="r">${fN(tot.uT)}</td><td class="r">${fM(tot.uI)}</td><td class="r">${fN(tot.p)}</td><td></td><td class="r">${fN(tot.pT)}</td><td class="r">${fM(tot.pI)}</td><td class="r">${fM(tot.uI + tot.pI)}</td></tr>
      </table>`;
    return frame("Pengurang Kasus Utama & Paripurna", r.locus.label, body, "Pengurang = kasus tingkat Utama/Paripurna pada layanan yang di lokus tidak memiliki RS dengan kompetensi setara atau lebih tinggi (dirujuk keluar lokus). Pengurang tingkat Dasar/Madya ada di slide Simulasi.");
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
    const shown = rows.slice(0, 14);
    const rest = rows.slice(14);
    const restCases = rest.reduce((a, x) => a + x.cases, 0);
    const restIna = rest.reduce((a, x) => a + x.ina, 0);
    const restIdrg = rest.reduce((a, x) => a + x.idrg, 0);
    const top1 = rows[0];

    const drgList = [];
    (D.drg[r.locus.id] || []).forEach(([si, l, code, n, ina, idrg]) => {
      if (r.services[si].maxComp < l) {
        drgList.push({
          code,
          desc: D.drgDesc[code] || "",
          service: D.services[si],
          level: LV[l],
          maxComp: LV[r.services[si].maxComp],
          cases: n,
          idrg,
        });
      }
    });
    drgList.sort((a, b) => b.cases - a.cases);
    const topDrg = drgList.slice(0, 5);

    const body = `
      <div class="kpi-row" style="grid-template-columns:repeat(4,1fr);">
        <div class="kpi red"><div class="k-lbl">Total kasus pengurang</div><div class="k-val">${fN(totCases)}</div><div class="k-sub">${fP(ratio(totCases, r.totals.cases))} dari total kasus lokus</div></div>
        <div class="kpi orange"><div class="k-lbl">Total iDRG pengurang</div><div class="k-val">${fRp(totIdrg)}</div><div class="k-sub">INA-CBG: ${fRp(totIna)}</div></div>
        <div class="kpi teal"><div class="k-lbl">Layanan terdampak</div><div class="k-val">${rows.length} / 24</div><div class="k-sub">layanan belum punya RS setara klaim tertinggi</div></div>
        <div class="kpi violet"><div class="k-lbl">Pemicu terbesar</div><div class="k-val">${top1 ? fP(ratio(top1.cases, totCases), 1) : "–"}</div><div class="k-sub">${top1 ? `${esc(shortName(top1.service, 28))} (${fN(top1.cases)} kasus)` : "Tidak ada pengurang"}</div></div>
      </div>
      <div class="insight" style="padding:7px 14px;gap:10px;"><div class="ic" style="width:28px;height:28px;font-size:16px;">!</div><div style="font-size:12.5px;line-height:1.35;color:#1e293b;"><b>Mengapa masih ada pengurang di ${esc(r.locus.label)} meskipun terdapat RS Paripurna?</b> Pada data <code>okt2026</code>, kompetensi RS (<code>faskes_kompetensi</code>) dinilai <b>per masing-masing dari 24 layanan</b>, bukan otomatis Paripurna di seluruh layanan. Bila pada satu layanan seluruh RS di lokus tercatat maksimal Utama/Madya/Dasar, maka klaim di atas level tersebut menjadi pengurang keluar lokus.</div></div>
      <div>
        <div class="sec-title">Rincian layanan penyebab pengurang keluar lokus</div>
        <table class="pt compact" style="font-size:11.5px;">
          <tr><th style="width:26px;">No</th><th>Layanan</th><th>Tingkat Klaim Pengurang</th><th>Komp. Tertinggi di Lokus</th><th>RS Tertinggi di Lokus (Layanan Ini)</th><th>Kasus Pengurang</th><th>% Pengurang</th><th>INA-CBG (M)</th><th>iDRG (M)</th></tr>
          ${shown.map((x, i) => `<tr><td class="c">${i + 1}</td><td><b>${esc(x.service)}</b></td><td class="c hl">${esc(x.levels)}</td><td class="c">${chip(x.maxComp)} ${x.maxCompLabel}</td><td style="font-size:10.5px;">${esc(x.topRs)}</td><td class="r hl">${fN(x.cases)}</td><td class="r">${fP(ratio(x.cases, totCases), 1)}</td><td class="r">${fM(x.ina)}</td><td class="r neg">${fM(x.idrg)}</td></tr>`).join("") || `<tr><td colspan="9" class="c muted">Tidak ada pengurang keluar lokus.</td></tr>`}
          ${rest.length ? `<tr><td class="c">…</td><td colspan="4" class="muted">+ ${rest.length} layanan lainnya (lengkap di Excel)</td><td class="r">${fN(restCases)}</td><td class="r">${fP(ratio(restCases, totCases), 1)}</td><td class="r">${fM(restIna)}</td><td class="r">${fM(restIdrg)}</td></tr>` : ""}
          <tr class="total"><td></td><td>TOTAL PENGURANG LOKUS</td><td></td><td></td><td></td><td class="r">${fN(totCases)}</td><td class="r">100,0%</td><td class="r">${fM(totIna)}</td><td class="r">${fM(totIdrg)}</td></tr>
        </table>
      </div>
      <div>
        <div class="sec-title">5 Besar kode iDRG pemicu pengurang</div>
        <table class="pt compact orange" style="font-size:11px;">
          <tr><th style="width:26px;">No</th><th style="width:82px;">Kode iDRG</th><th>Deskripsi iDRG</th><th>Layanan</th><th>Tingkat Klaim</th><th>Komp. Lokus</th><th>Kasus</th><th>iDRG (M)</th></tr>
          ${topDrg.map((d, i) => `<tr><td class="c">${i + 1}</td><td class="c"><b>${esc(d.code)}</b></td><td>${esc(shortName(d.desc, 44))}</td><td>${esc(shortName(d.service, 28))}</td><td class="c hl">${esc(d.level)}</td><td class="c">${esc(d.maxComp)}</td><td class="r">${fN(d.cases)}</td><td class="r">${fM(d.idrg)}</td></tr>`).join("") || `<tr><td colspan="8" class="c muted">Tidak ada DRG pengurang.</td></tr>`}
        </table>
      </div>`;

    return frame("Rincian Penyebab Pengurang Keluar Lokus", r.locus.label, body, "Pengurang terjadi karena pada layanan tertentu di lokus belum ada RS dengan faskes_kompetensi setara tingkat klaim. Daftar lengkap seluruh layanan & DRG tersedia di unduhan Excel.");
  }

  function renderKapasitas(r) {
    const rows = [];
    r.services.forEach((s) => [1, 2, 3, 4].forEach((l) => {
      const sm = s.sim[l];
      if (sm.mismatch.cases > 0 && sm.eligibleCount > 0) rows.push({ s, l, sm });
    }));
    rows.sort((a, b) => b.l - a.l || b.sm.mismatch.cases - a.sm.mismatch.cases);
    const up = rows.filter((x) => x.l >= 3);
    const lowCount = rows.length - up.length;
    const shown = up.slice(0, 16);
    const s = r.summary;
    const rujuk = s.rujuk.cases;
    const topRecv = [...r.rsImpact].sort((a, b) => b.masuk.cases - a.masuk.cases)[0];
    const topDrop = [...r.rsImpact].sort((a, b) => b.keluar.cases - a.keluar.cases)[0];
    const impactRows = [...r.rsImpact]
      .sort((a, b) => (b.masuk.cases + b.keluar.cases) - (a.masuk.cases + a.keluar.cases))
      .slice(0, 12);

    const body = `
      <div class="kpi-row" style="grid-template-columns:repeat(5,1fr);">
        <div class="kpi amber"><div class="k-lbl">Kasus relokasi dalam lokus</div><div class="k-val">${fN(rujuk)}</div><div class="k-sub">${fP(ratio(rujuk, r.mapped.cases))} dari kasus lokus</div></div>
        <div class="kpi teal"><div class="k-lbl">Potensi iDRG relokasi</div><div class="k-val">${fRp(s.rujuk.idrg)}</div><div class="k-sub">berpindah ke RS kompeten di lokus</div></div>
        <div class="kpi red"><div class="k-lbl">Pengurang keluar lokus</div><div class="k-val">${fN(s.tanpa.cases)}</div><div class="k-sub">${fRp(s.tanpa.idrg)} iDRG tanpa RS kompeten</div></div>
        <div class="kpi green"><div class="k-lbl">RS lonjakan tertinggi</div><div class="k-val">+${fN(topRecv?.masuk.cases || 0)}</div><div class="k-sub">${esc(shortName(topRecv?.name || "–", 24))} (${topRecv ? `+${fP(topRecv.surgePct, 1)}` : "–"})</div></div>
        <div class="kpi violet"><div class="k-lbl">RS pengurang terbesar</div><div class="k-val">−${fN(topDrop?.keluar.cases || 0)}</div><div class="k-sub">${esc(shortName(topDrop?.name || "–", 24))} (−${fRp(topDrop?.keluar.idrg || 0)})</div></div>
      </div>
      <div style="display:grid;grid-template-columns:1.25fr 1fr;gap:12px;flex:1;min-height:0;">
        <div>
          <div class="sec-title">Lonjakan rujukan Utama &amp; Paripurna per layanan (kasus real tanpa batas)</div>
          <table class="pt compact" style="font-size:11px;">
            <tr><th>Layanan</th><th>Tingkat</th><th>RS Penerima (Kompeten)</th><th>Eksisting Penerima</th><th>+Lonjakan</th><th>Total Pasca</th><th>% Lonjakan</th><th>+iDRG (M)</th></tr>
            ${shown.map(({ s, l, sm }) => {
              const lr = sm.loadRatio;
              const cls = lr !== null && lr >= 1 ? "hl" : lr !== null && lr >= 0.5 ? "warn" : "ok";
              return `<tr><td>${esc(shortName(s.name, 24))}</td><td class="c">${chip(l)} ${LV[l]}</td><td style="font-size:10px;">${esc(sm.eligibleList.slice(0, 2).map((e) => shortName(e.name, 20)).join("; "))}${sm.eligibleCount > 2 ? ` +${sm.eligibleCount - 2}` : ""}</td><td class="r">${fN(sm.eligibleExisting)}</td><td class="r"><b>+${fN(sm.mismatch.cases)}</b></td><td class="r">${fN(sm.eligibleExisting + sm.mismatch.cases)}</td><td class="r ${cls}">${lr !== null ? `+${fP(lr, 1)}` : "∞"}</td><td class="r">+${fM(sm.mismatch.idrg)}</td></tr>`;
            }).join("") || `<tr><td colspan="8" class="c muted">Tidak ada relokasi rujukan Utama/Paripurna dalam lokus.</td></tr>`}
          </table>
          <div class="small muted" style="margin-top:4px;">${up.length > shown.length ? `Menampilkan ${shown.length} dari ${up.length} baris Utama/Paripurna. ` : ""}${lowCount ? `${lowCount} baris relokasi Dasar/Madya tersedia lengkap di Excel. ` : ""}Merah = lonjakan ≥ 100% dari volume eksisting RS penerima; kuning = ≥ 50%.</div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <div>
            <div class="sec-title">Dampak per RS terbesar (Eksisting → Pasca RBKP)</div>
            <table class="pt compact orange" style="font-size:11px;">
              <tr><th>Rumah Sakit</th><th>Kls</th><th>Eksisting</th><th>−Keluar</th><th>+Masuk</th><th>Pasca RBKP</th><th>Net %</th><th>+/− iDRG (M)</th></tr>
              ${impactRows.map((o) => `<tr><td>${esc(shortName(o.name, 25))}</td><td class="c">${esc(o.cls)}</td><td class="r">${fN(o.existing.cases)}</td><td class="r neg">−${fN(o.keluar.cases)}</td><td class="r pos">+${fN(o.masuk.cases)}</td><td class="r"><b>${fN(o.pasca.cases)}</b></td><td class="r ${o.net.cases >= 0 ? "pos" : "neg"}">${o.net.cases >= 0 ? "+" : "−"}${fP(Math.abs(o.netCasesPct), 1)}</td><td class="r ${o.net.idrg >= 0 ? "pos" : "neg"}">${o.net.idrg >= 0 ? "+" : "−"}${fM(Math.abs(o.net.idrg))}</td></tr>`).join("")}
            </table>
          </div>
          <div class="insight" style="margin-top:auto;"><div class="ic">!</div><ul style="font-size:12.5px;">
            <li>Dengan RBKP penuh (tanpa batas 20%), terdapat <b>${fN(rujuk)}</b> kasus (${fRp(s.rujuk.idrg)} iDRG) yang bergeser ke RS kompeten di ${esc(r.locus.label)}.</li>
            ${topRecv ? `<li>RS dengan lonjakan masuk tertinggi: <b>${esc(topRecv.name)}</b> menerima <b>+${fN(topRecv.masuk.cases)}</b> kasus (+${fP(topRecv.surgePct, 1)} dari eksisting, +${fRp(topRecv.masuk.idrg)}), sehingga total pasca RBKP menjadi <b>${fN(topRecv.pasca.cases)}</b> kasus (net ${topRecv.net.cases >= 0 ? "+" : "−"}${fP(Math.abs(topRecv.netCasesPct), 1)}).</li>` : ""}
          </ul></div>
        </div>
      </div>`;
    return frame("Lonjakan & Dampak RS Rujukan (Kasus Real RBKP)", r.locus.label, body, "Seluruh kasus tidak sesuai kompetensi dirujuk ke RS kompeten di lokus secara proporsional terhadap volume eksisting layanan RS penerima (tanpa batas daya tampung).");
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

    const rujukKasus = r.summary.rujuk.cases;
    const rujukIdrg = r.summary.rujuk.idrg;
    const topRecv = [...r.rsImpact].sort((a, b) => b.masuk.cases - a.masuk.cases)[0];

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
        rujukK: sm.rujuk.cases,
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
          iDRG &amp; RBKP<br><span style="font-size:12.5px;font-weight:700;opacity:.95;">Pasca RBKP di ${esc(r.locus.label)}</span>
        </div>
      </div>

      <!-- KASUS -->
      <div style="margin-top:4px;">
        <div style="background-color:#2f6f74;color:#fff;padding:5px 18px;border-radius:14px 14px 0 0;display:inline-block;font-size:14px;font-weight:800;">Kasus</div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);background-color:#fff;border:1px solid #d7e0e8;border-radius:0 10px 10px 10px;overflow:hidden;text-align:center;">
          <div style="background-color:#215155;color:#fff;padding:7px;font-weight:800;font-size:13px;">Total Kasus Eksisting</div>
          <div style="background-color:#50b094;color:#fff;padding:7px;font-weight:800;font-size:13px;">Pengurang Kasus (Keluar Lokus)</div>
          <div style="background-color:#5db9ae;color:#fff;padding:7px;font-weight:800;font-size:13px;">Persentase Perubahan</div>
          <div style="background-color:#c4ba2b;color:#fff;padding:7px;font-weight:800;font-size:13px;">Total Kasus Pasca RBKP</div>

          <div style="padding:10px 8px;border-right:1px solid #eef2f6;">
            <div style="font-size:26px;font-weight:900;color:#b73239;">${fN(eksKasus)}</div>
            <div class="small muted">100% kasus eksisting lokus</div>
          </div>
          <div style="padding:10px 8px;border-right:1px solid #eef2f6;">
            <div style="font-size:26px;font-weight:900;color:#b91c1c;">${sgn(dKasus)}${fN(Math.abs(dKasus))}</div>
            <div class="small muted">Relokasi antar RS dalam lokus: <b>${fN(rujukKasus)}</b> kasus</div>
          </div>
          <div style="padding:10px 8px;border-right:1px solid #eef2f6;">
            <div style="font-size:26px;font-weight:900;color:#0f766e;">${signedPct(pKasus)}</div>
            <div class="small muted">Proporsi relokasi internal: <b>${fP(ratio(rujukKasus, eksKasus))}</b></div>
          </div>
          <div style="padding:10px 8px;">
            <div style="font-size:26px;font-weight:900;color:#9a8f14;">${fN(pascaKasus)}</div>
            <div class="small muted">Sesuai asal ${fN(r.summary.sesuai.cases)} + relokasi ${fN(rujukKasus)}</div>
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
          <div style="background-color:#c4ba2b;color:#fff;padding:7px;font-weight:800;font-size:13px;">Spending iDRG Pasca RBKP</div>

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
            <div class="small muted">Potensi relokasi dalam lokus: <b>${fRp(rujukIdrg)}</b></div>
          </div>
          <div style="padding:10px 8px;">
            <div style="font-size:26px;font-weight:900;color:#9a8f14;">${fRp(pascaIdrg)}</div>
            <div class="small muted">Selisih vs iDRG eksisting: −${fRp(r.summary.tanpa.idrg)}</div>
          </div>
        </div>
      </div>

      <!-- RINCIAN TINGKAT & INSIGHT -->
      <div style="display:grid;grid-template-columns:1.35fr 1fr;gap:14px;flex:1;min-height:0;align-items:stretch;">
        <table class="pt compact" style="font-size:12px;">
          <tr><th>Tingkat RBKP</th><th>Eksisting Kasus</th><th>INA-CBG Eksisting (M)</th><th>Relokasi Dalam Lokus</th><th>Pengurang Keluar Lokus</th><th>Pasca RBKP Kasus</th><th>iDRG Pasca RBKP (M)</th></tr>
          ${lvRows.map((x) => `<tr><td class="lvl">${x.name}</td><td class="r">${fN(x.eksK)}</td><td class="r">${fM(x.eksIna)}</td><td class="r">${fN(x.rujukK)}</td><td class="r ${x.tanpaK ? "neg" : ""}">${fN(x.tanpaK)}</td><td class="r"><b>${fN(x.pascaK)}</b></td><td class="r"><b>${fM(x.pascaIdrg)}</b></td></tr>`).join("")}
          <tr class="total"><td>TOTAL</td><td class="r">${fN(eksKasus)}</td><td class="r">${fM(eksIna)}</td><td class="r">${fN(rujukKasus)}</td><td class="r">${fN(r.summary.tanpa.cases)}</td><td class="r">${fN(pascaKasus)}</td><td class="r">${fM(pascaIdrg)}</td></tr>
        </table>
        <div class="insight" style="align-items:center;"><div class="ic">!</div><ul style="font-size:12.5px;line-height:1.35;">
          <li>Pasca RBKP di ${esc(r.locus.label)}, terdapat <b>${fN(pascaKasus)}</b> kasus yang tetap dilayani di lokus (${signedPct(pKasus)} dari eksisting; pengurang keluar lokus <b>${fN(r.summary.tanpa.cases)}</b> kasus).</li>
          <li>Spending berubah dari <b>${fRp(eksIna)}</b> (INA-CBG) menjadi <b>${fRp(pascaIdrg)}</b> (iDRG Pasca RBKP, ${signedPct(pRev)}).</li>
          <li>Sebanyak <b>${fN(rujukKasus)}</b> kasus (${fRp(rujukIdrg)}) berpindah ke RS kompeten dalam lokus${topRecv ? `; lonjakan masuk terbesar di <b>${esc(shortName(topRecv.name, 26))}</b> (+${fN(topRecv.masuk.cases)} kasus / +${fP(topRecv.surgePct, 1)}, +${fRp(topRecv.masuk.idrg)})` : ""}.</li>
          <li><b>Penyebab pengurang:</b> Kompetensi RS dinilai per masing-masing dari 24 layanan (<code>faskes_kompetensi</code>), bukan otomatis Paripurna di semua layanan. Pengurang di ${esc(r.locus.label)} berasal dari layanan yang belum memiliki RS setara tingkat klaimnya, terbesar: ${explainPengurang(r, 2).textHtml}.</li>
        </ul></div>
      </div>`;

    return frame(
      "Kesimpulan: Kasus Eksisting vs Pasca RBKP",
      r.locus.label,
      body,
      unmappedNote(r) + `Pasca RBKP = kasus yang dapat dilayani di lokus sesuai kompetensi RS (sesuai asal + relokasi dalam lokus, setelah pengurang keluar lokus). ${tarifNote}`
    );
  }

  function renderRekap() {
    const rows = R.loci;
    const T = R;
    const body = `
      <div class="kpi-row" style="grid-template-columns:repeat(5,1fr);">
        <div class="kpi"><div class="k-lbl">Total kasus 4 lokus</div><div class="k-val">${fN(T.totals.cases)}</div><div class="k-sub">${fN(T.rsCount)} RS aktif</div></div>
        <div class="kpi orange"><div class="k-lbl">Spending INA-CBG Eksisting</div><div class="k-val">${fRp(T.totals.ina)}</div><div class="k-sub">iDRG eksisting: ${fRp(T.totals.idrg)}</div></div>
        <div class="kpi amber"><div class="k-lbl">Relokasi dalam lokus</div><div class="k-val">${fN(T.rujuk.cases)}</div><div class="k-sub">${fRp(T.rujuk.idrg)} iDRG berpindah RS</div></div>
        <div class="kpi red"><div class="k-lbl">Pengurang keluar lokus</div><div class="k-val">${fN(T.tanpa.cases)}</div><div class="k-sub">${fRp(T.tanpa.idrg)} iDRG tanpa RS kompeten</div></div>
        <div class="kpi green"><div class="k-lbl">Pasca RBKP 4 lokus</div><div class="k-val">${fN(T.pasca.cases)}</div><div class="k-sub">${fRp(T.pasca.idrg)} (${delta(T.totals.ina, T.pasca.idrg).txt} vs INA)</div></div>
      </div>
      <table class="pt" style="font-size:12.5px;">
        <tr><th rowspan="2">Lokus</th><th rowspan="2">RS</th><th rowspan="2">Kasus Eksisting</th><th rowspan="2">INA-CBG (M)</th><th rowspan="2">iDRG Eksisting (M)</th><th colspan="3" style="background-color:#0369a1;">Simulasi RBKP (Kasus Real)</th><th colspan="2" style="background-color:#b91c1c;">Pengurang Keluar Lokus</th><th colspan="3" style="background-color:#0f766e;">Pasca RBKP di Lokus</th></tr>
        <tr><th style="background-color:#0369a1;">Sesuai Asal</th><th style="background-color:#0369a1;">Relokasi Lokus</th><th style="background-color:#0369a1;">iDRG Relokasi (M)</th><th style="background-color:#b91c1c;">Kasus</th><th style="background-color:#b91c1c;">iDRG (M)</th><th style="background-color:#0f766e;">Kasus Pasca</th><th style="background-color:#0f766e;">iDRG Pasca (M)</th><th style="background-color:#0f766e;">vs INA-CBG</th></tr>
        ${rows.map((r) => {
          const s = r.summary, pascaK = r.totals.cases - s.tanpa.cases, pascaI = r.totals.idrg - s.tanpa.idrg, dlP = delta(r.totals.ina, pascaI);
          return `<tr><td><b>${esc(r.locus.label)}</b></td><td class="c">${r.hospitals.length}</td><td class="r">${fN(r.totals.cases)}</td><td class="r">${fM(r.totals.ina)}</td><td class="r">${fM(r.totals.idrg)}</td>
            <td class="r">${fN(s.sesuai.cases)}</td><td class="r">${fN(s.rujuk.cases)}</td><td class="r">${fM(s.rujuk.idrg)}</td>
            <td class="r hl">${fN(s.tanpa.cases)}</td><td class="r neg">${fM(s.tanpa.idrg)}</td>
            <td class="r"><b>${fN(pascaK)}</b></td><td class="r"><b>${fM(pascaI)}</b></td><td class="r ${dlP.cls}">${dlP.txt}</td></tr>`;
        }).join("")}
        <tr class="total"><td>TOTAL 4 LOKUS</td><td class="c">${T.rsCount}</td><td class="r">${fN(T.totals.cases)}</td><td class="r">${fM(T.totals.ina)}</td><td class="r">${fM(T.totals.idrg)}</td><td class="r">${fN(T.sesuai.cases)}</td><td class="r">${fN(T.rujuk.cases)}</td><td class="r">${fM(T.rujuk.idrg)}</td><td class="r">${fN(T.tanpa.cases)}</td><td class="r">${fM(T.tanpa.idrg)}</td><td class="r">${fN(T.pasca.cases)}</td><td class="r">${fM(T.pasca.idrg)}</td><td class="r">${delta(T.totals.ina, T.pasca.idrg).txt}</td></tr>
      </table>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
        <table class="pt compact blue" style="font-size:12px;">
          <tr><th>Lokus</th><th>Dasar</th><th>Madya</th><th>Utama</th><th>Paripurna</th><th>Total Kasus</th></tr>
          ${rows.map((r) => `<tr><td>${esc(r.locus.label)}</td>${[1, 2, 3, 4].map((l) => `<td class="r">${fN(r.byLevel[l].cases)}</td>`).join("")}<td class="r"><b>${fN(r.totals.cases)}</b></td></tr>`).join("")}
          <tr class="total"><td>TOTAL</td>${[1, 2, 3, 4].map((l) => `<td class="r">${fN(T.byLevel[l].cases)}</td>`).join("")}<td class="r">${fN(T.totals.cases)}</td></tr>
        </table>
        <div class="card" style="padding:10px 14px;">
          <div class="sec-title">Komposisi kasus per lokus</div>
          ${rows.map((r) => { const s = r.summary; return `<div style="display:grid;grid-template-columns:150px 1fr 70px;gap:8px;align-items:center;margin:5px 0;font-size:13px;font-weight:700;"><span>${esc(r.locus.label)}</span>${stackBar(r.mapped.cases, [[s.sesuai.cases, "b-ok"], [s.rujuk.cases, "b-ref"], [s.tanpa.cases, "b-none"]])}<span class="r" style="text-align:right;">${fP(ratio(s.tanpa.cases, r.mapped.cases), 1)}</span></div>`; }).join("")}
          <div class="legend" style="margin-top:6px;"><span><i class="b-ok"></i>Sesuai</span><span><i class="b-ref"></i>Relokasi dalam lokus</span><span><i class="b-none"></i>Tanpa RS kompeten (% pengurang di kanan)</span></div>
        </div>
      </div>`;
    return frame("Rekap Penjumlahan 4 Lokus Piloting", "", body, `Pasca RBKP di Lokus = kasus & spending iDRG yang tetap dilayani di lokus (sesuai asal + relokasi ke RS kompeten dalam lokus). ${tarifNote}`);
  }

  // ---------- navigation ----------
  function renderNav() {
    const nav = document.getElementById("pilotNav");
    const groups = [];
    VIEWS.forEach((v, i) => {
      let g = groups.find((x) => x.name === v.group);
      if (!g) groups.push((g = { name: v.group, items: [] }));
      g.items.push({ ...v, i });
    });
    const activeGroup = VIEWS.find((v) => v.id === state.view)?.group;
    nav.innerHTML = groups.map((g) => `<div class="nav-group ${g.name === activeGroup || g.items.length === 1 ? "" : "collapsed"}">
      <div class="nav-group-title"><span>${esc(g.name)}</span><span class="chev">▾</span></div>
      <div class="nav-items">${g.items.map((v) => `<button type="button" class="nav-btn ${v.id === state.view ? "active" : ""}" data-view="${v.id}"><span class="num">${v.i + 1}</span>${esc(v.label)}</button>`).join("")}</div></div>`).join("");
    nav.querySelectorAll(".nav-group-title").forEach((t) => t.addEventListener("click", () => t.parentElement.classList.toggle("collapsed")));
    nav.querySelectorAll(".nav-btn").forEach((b) => b.addEventListener("click", () => show(b.dataset.view)));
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
    if (v.service) {
      const sel = document.getElementById("serviceSelect");
      const r = R.byId[v.locus];
      sel.innerHTML = [...r.services].sort((a, b) => b.total.cases - a.total.cases).map((s) => `<option value="${s.index}" ${s.index === state.service[v.locus] ? "selected" : ""}>${esc(s.name)} (${fN(s.total.cases)})</option>`).join("");
      sel.dataset.locus = v.locus;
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

  async function exportPptx(ids, button) {
    if (!window.domToPptx?.exportToPptx) { alert("Library DOM-to-PPTX tidak tersedia."); return; }
    const label = button.textContent;
    button.disabled = true; button.textContent = "Membuat PPTX…";
    const stageEl = document.createElement("div");
    stageEl.className = "export-stage";
    document.body.appendChild(stageEl);
    try {
      const pages = [];
      for (const id of ids) {
        const v = VIEWS.find((x) => x.id === id);
        const holder = document.createElement("div");
        holder.innerHTML = v.render();
        const page = holder.firstElementChild;
        page.dataset.pptxNotes = `${v.group} - ${v.label}`;
        stageEl.appendChild(page);
        pages.push(page);
      }
      await mapsIn(stageEl);
      await rasterizeMaps(stageEl);
      if (document.fonts?.ready) await document.fonts.ready;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const date = new Date().toISOString().slice(0, 10);
      const name = ids.length === 1 ? `piloting-idrg-${ids[0]}-${date}.pptx` : `piloting-idrg-4-lokus-${date}.pptx`;
      await window.domToPptx.exportToPptx(pages, { fileName: name, width: 13.333, height: 7.5, autoEmbedFonts: false, svgAsVector: true });
      toast("PPTX berhasil diunduh");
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
      { Item: "Sumber data", Keterangan: `Folder okt2026: ${D.meta.source.join("; ")}` },
      { Item: "Periode", Keterangan: PERIOD },
      { Item: "Lokus", Keterangan: D.loci.map((l) => l.label).join(", ") },
      { Item: "Spending INA-CBG", Keterangan: "Kolom total_tarif_inacbg" },
      { Item: "Spending iDRG", Keterangan: `Kolom idrg_total_tarif_1363_dengan_af (${TARIF_IDRG})` },
      { Item: "24 layanan", Keterangan: "Kolom kelompok_icd" },
      { Item: "Tingkat klaim", Keterangan: "Kolom klaim_kompetensi (Dasar, Madya, Utama, Paripurna)" },
      { Item: "Kompetensi RS", Keterangan: "Kolom faskes_kompetensi per RS per layanan; kosong dianggap Tidak Kompeten" },
      { Item: "Sesuai kompetensi", Keterangan: "Kompetensi RS yang melayani >= tingkat klaim" },
      { Item: "Relokasi dalam lokus", Keterangan: "Kompetensi RS asal kurang, namun ada RS lain di lokus yang kompeten; 100% kasus dirujuk secara proporsional terhadap volume eksisting layanan pada RS kompeten di lokus (tanpa pembatasan kapasitas buatan)" },
      { Item: "Pengurang keluar lokus", Keterangan: "Tidak ada RS di lokus dengan kompetensi >= tingkat klaim pada layanan tersebut" },
      { Item: "Lonjakan & Dampak RS", Keterangan: "Menghitung real eksisting, pengurang keluar, lonjakan rujukan masuk (jumlah, %, dan potensi iDRG), total pasca RBKP, dan dampak net per RS dan per layanan" },
      { Item: "Kasus belum mapping", Keterangan: "Kasus tanpa klaim_kompetensi awal di-default ke tingkat Dasar dan dipetakan ke 24 layanan menggunakan kelompok_idrg / kode INA-CBG sehingga seluruh kasus masuk simulasi." },
      { Item: "Dibuat", Keterangan: new Date().toLocaleString("id-ID") },
    ], [26, 120]);

    addSheet("Rekap 4 Lokus", [...R.loci.map((r) => ({ r, label: r.locus.label })), { r: null, label: "TOTAL 4 LOKUS" }].map(({ r, label }) => {
      const src = r ? { rs: r.hospitals.length, t: r.totals, s: r.summary } : { rs: R.rsCount, t: R.totals, s: { sesuai: R.sesuai, rujuk: R.rujuk, tanpa: R.tanpa, dapat: R.pasca } };
      const pascaK = src.t.cases - src.s.tanpa.cases;
      const pascaI = src.t.idrg - src.s.tanpa.idrg;
      return {
        Lokus: label, "Jumlah RS": src.rs,
        "Kasus Eksisting": src.t.cases, "INA-CBG Eksisting (Rp)": M(src.t.ina), "iDRG Eksisting (Rp)": M(src.t.idrg), "Selisih iDRG vs INA-CBG %": ratio(src.t.idrg - src.t.ina, src.t.ina),
        "Sesuai Kompetensi Asal": src.s.sesuai.cases,
        "Relokasi Dalam Lokus (Kasus)": src.s.rujuk.cases, "Relokasi Dalam Lokus iDRG (Rp)": M(src.s.rujuk.idrg),
        "Pengurang Keluar Lokus (Kasus)": src.s.tanpa.cases, "Pengurang Keluar Lokus INA-CBG (Rp)": M(src.s.tanpa.ina), "Pengurang Keluar Lokus iDRG (Rp)": M(src.s.tanpa.idrg),
        "Kasus Pasca RBKP": Math.round(pascaK), "% Perubahan Kasus": ratio(pascaK - src.t.cases, src.t.cases),
        "iDRG Pasca RBKP (Rp)": M(pascaI), "Selisih Pasca iDRG vs INA-CBG (Rp)": M(pascaI - src.t.ina), "% Selisih vs INA-CBG": ratio(pascaI - src.t.ina, src.t.ina),
      };
    }));

    addSheet("Kesimpulan Eksisting vs RBKP", [...R.loci.map((r) => ({ r, label: r.locus.label })), { r: null, label: "TOTAL 4 LOKUS" }].map(({ r, label }) => {
      const eksK = r ? r.totals.cases : R.totals.cases;
      const eksIna = r ? r.totals.ina : R.totals.ina;
      const eksIdrg = r ? r.totals.idrg : R.totals.idrg;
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
        "Relokasi Dalam Lokus (Kasus)": Math.round(rujukK),
        "Relokasi Dalam Lokus iDRG (Rp)": M(rujukI),
        "Pengurang Keluar Lokus (Kasus)": Math.round(tanpaK),
        "Pengurang Keluar Lokus iDRG (Rp)": M(tanpaI),
        "Pasca RBKP (Kasus)": Math.round(pascaK),
        "Selisih Kasus Pasca RBKP": Math.round(pascaK - eksK),
        "% Selisih Kasus": ratio(pascaK - eksK, eksK),
        "Pasca RBKP iDRG (Rp)": M(pascaI),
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
        komp.push({ Lokus: r.locus.label, Layanan: s.name, "Total Kasus": s.total.cases, "RS Paripurna": s.rsCount[4], "RS Utama": s.rsCount[3], "RS Madya": s.rsCount[2], "RS Dasar": s.rsCount[1], "RS Tidak Kompeten": s.rsCount[0], "Kompetensi Tertinggi": LV[s.maxComp], "RS Kompetensi Tertinggi": s.providers.filter((p) => p.comp === s.maxComp).map((p) => p.h.name).join("; ") });
        [1, 2, 3, 4].forEach((l) => {
          const sm = s.sim[l];
          sim.push({ Lokus: r.locus.label, Layanan: s.name, Tingkat: LV[l], Kasus: s.lv[l].cases, "INA-CBG (Rp)": M(s.lv[l].ina), "iDRG (Rp)": M(s.lv[l].idrg),
            "Sesuai Kompetensi": sm.sesuai.cases, "Tidak Sesuai di RS Asal": sm.mismatch.cases, "RS Kompeten di Lokus": sm.eligibleCount, "Relokasi Dalam Lokus": sm.rujuk.cases,
            "Tanpa RS Kompeten (Pengurang)": sm.tanpa.cases, "Pengurang INA-CBG (Rp)": M(sm.tanpa.ina), "Pengurang iDRG (Rp)": M(sm.tanpa.idrg),
            "Dapat Dilayani di Lokus (Kasus)": Math.round(sm.dapat.cases), "iDRG Pasca RBKP (Rp)": M(sm.dapat.idrg),
            "% Lonjakan thd Eksisting Penerima": sm.loadRatio, "RS Penerima": sm.eligibleNames.join("; ") });
          if (sm.mismatch.cases > 0 && sm.eligibleCount > 0) lonjakanLayanan.push({
            Lokus: r.locus.label, Layanan: s.name, Tingkat: LV[l],
            "RS Penerima (Kompeten)": sm.eligibleList.map((e) => `${e.name} (${LV[e.comp]}, ${e.existing})`).join("; "),
            "Volume Eksisting Penerima": sm.eligibleExisting,
            "+Lonjakan Kasus": sm.mismatch.cases,
            "Total Pasca RBKP": sm.eligibleExisting + sm.mismatch.cases,
            "% Lonjakan": sm.loadRatio,
            "+Potensi iDRG (Rp)": M(sm.mismatch.idrg),
          });
        });
      });
      r.upGaps.forEach((g) => up.push({ Lokus: r.locus.label, Layanan: g.service, Tingkat: LV[g.level], Kasus: g.demand.cases, "iDRG (Rp)": M(g.demand.idrg), "Tersedia RS Kompeten di Lokus": g.available ? "Ya" : "Tidak", "RS Kompeten": g.eligibleNames.join("; "), "Sesuai": g.sesuai.cases, "Relokasi Dalam Lokus": g.rujuk.cases, "Pengurang Kasus": g.tanpa.cases, "Pengurang INA-CBG": M(g.tanpa.ina), "Pengurang iDRG": M(g.tanpa.idrg) }));
      r.surgeRows.forEach((c) => lonjakanRsLayanan.push({
        Lokus: r.locus.label, "Kode RS": c.code, "Rumah Sakit": c.name, Kelas: c.cls, Layanan: c.service, Kompetensi: LV[c.comp],
        "Eksisting Kasus": c.existing, "Eksisting iDRG (Rp)": M(c.existingIdrg),
        "+Lonjakan Masuk": Math.round(c.masuk), "Total Pasca RBKP": Math.round(c.pasca), "% Lonjakan": c.surgePct,
        "+Potensi iDRG (Rp)": M(c.masukIdrg), "iDRG Pasca RBKP (Rp)": M(c.pascaIdrg),
        "Masuk Paripurna": Math.round(c.masukByLevel[4].cases), "Masuk Utama": Math.round(c.masukByLevel[3].cases), "Masuk Madya": Math.round(c.masukByLevel[2].cases), "Masuk Dasar": Math.round(c.masukByLevel[1].cases),
      }));
      r.rsImpact.forEach((o) => dampakRs.push({
        Lokus: r.locus.label, "Kode RS": o.code, "Rumah Sakit": o.name, Kelas: o.cls, "Kompetensi Tertinggi": LV[o.maxComp],
        "Eksisting Kasus": o.existing.cases, "Eksisting INA-CBG (Rp)": M(o.existing.ina), "Eksisting iDRG (Rp)": M(o.existing.idrg),
        "Sesuai Kompetensi": o.sesuai.cases,
        "Pengurang Keluar ke RS Lokus": o.keluarRujuk.cases, "Pengurang Keluar Lokus": o.keluarLokus.cases, "Total Pengurang Kasus": o.keluar.cases,
        "Pengurang iDRG (Rp)": M(o.keluar.idrg),
        "+Lonjakan Masuk Kasus": Math.round(o.masuk.cases), "% Lonjakan Masuk": o.surgePct, "+Potensi Masuk iDRG (Rp)": M(o.masuk.idrg),
        "Pasca RBKP Kasus": Math.round(o.pasca.cases), "Net Kasus": Math.round(o.net.cases), "% Net Kasus": o.netCasesPct,
        "iDRG Pasca RBKP (Rp)": M(o.pasca.idrg), "Net iDRG vs Eksisting iDRG (Rp)": M(o.net.idrg), "% Net iDRG": o.netIdrgPct,
        "Selisih Pasca iDRG vs INA-CBG (Rp)": M(o.pasca.idrg - o.existing.ina), "% vs INA-CBG": o.netVsInaPct,
      }));
    });
    addSheet("Kasus 24 Layanan", lay);
    addSheet("Komposisi Kompetensi", komp);
    addSheet("Simulasi Layanan x Tingkat", sim);
    addSheet("Pengurang Utama-Paripurna", up);
    addSheet("Penyebab Pengurang", sebab);
    addSheet("Lonjakan per Layanan", lonjakanLayanan);
    addSheet("Lonjakan RS x Layanan", lonjakanRsLayanan);
    addSheet("Dampak per RS", dampakRs);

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
          const ok = [1, 2, 3, 4].reduce((a, l) => a + (comp >= l ? x.lv[l].cases : 0), 0);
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
        if (r.services[si].maxComp >= l) return;
        drg.push({ Lokus: r.locus.label, Layanan: D.services[si], Tingkat: LV[l], "Kompetensi Tertinggi di Lokus": LV[r.services[si].maxComp], "Kode iDRG": code, "Deskripsi iDRG": D.drgDesc[code] || "", Kasus: n, "INA-CBG (Rp)": ina, "iDRG (Rp)": idrg });
      });
    });
    drg.sort((a, b) => a.Lokus.localeCompare(b.Lokus) || b.Kasus - a.Kasus);
    addSheet("DRG Pengurang Struktural", drg);

    XLSX.writeFile(wb, `analisis-market-share-piloting-idrg-${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast("Excel berhasil diunduh");
  }

  // ---------- init ----------
  function init() {
    if (!D || !C) { document.getElementById("pilotBoot").textContent = "Data piloting tidak ditemukan. Jalankan python build_piloting_dataset.py"; return; }
    document.getElementById("serviceSelect").addEventListener("change", (e) => {
      state.service[e.target.dataset.locus] = Number(e.target.value);
      show(state.view);
    });
    document.getElementById("prevBtn").addEventListener("click", () => { const i = VIEWS.findIndex((v) => v.id === state.view); if (i > 0) show(VIEWS[i - 1].id); });
    document.getElementById("nextBtn").addEventListener("click", () => { const i = VIEWS.findIndex((v) => v.id === state.view); if (i < VIEWS.length - 1) show(VIEWS[i + 1].id); });
    document.addEventListener("keydown", (e) => {
      if (/input|select|textarea/i.test(e.target.tagName)) return;
      if (e.key === "ArrowRight" || e.key === "PageDown") document.getElementById("nextBtn").click();
      if (e.key === "ArrowLeft" || e.key === "PageUp") document.getElementById("prevBtn").click();
    });
    document.getElementById("btnExcel").addEventListener("click", exportExcel);
    document.getElementById("btnPptxOne").addEventListener("click", (e) => exportPptx([state.view], e.currentTarget));
    document.getElementById("btnPptxAll").addEventListener("click", (e) => exportPptx(VIEWS.map((v) => v.id), e.currentTarget));
    document.getElementById("sideToggleBtn")?.addEventListener("click", () => {
      document.querySelector(".pilot-shell")?.classList.toggle("side-collapsed");
    });
    window.addEventListener("resize", fit);
    document.getElementById("pilotSideNote").innerHTML = `<b>Sumber:</b> ${D.meta.source.length} file CSV folder <code>okt2026</code> (${fN(D.meta.rows)} baris).<br><b>Tarif iDRG:</b> ${TARIF_IDRG}.<br>Navigasi: ◀ ▶ atau tombol panah keyboard.`;
    recompute();
    show(state.view);
    document.getElementById("pilotBoot").remove();
  }
  init();
  window.pilotingApp = { get results() { return R; }, show, exportExcel, views: () => VIEWS.map((v) => v.id) };
})();
