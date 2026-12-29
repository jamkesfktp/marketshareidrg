(async function loadSimulatorDataAndScripts() {
  const status = document.createElement("div");
  status.id = "appDataLoadStatus";
  status.style.cssText = "position:fixed;inset:0;z-index:99999;display:grid;place-items:center;background:#f8fafc;color:#0f172a;font:600 15px Arial,sans-serif;";
  status.textContent = "Memuat data perhitungan…";
  document.body.appendChild(status);

  const scriptFiles = [
    "js/xlsx.bundle.js",
    "js/chart.umd.min.js?v=202608220900",
    "js/dom-to-pptx.bundle.js?v=20261130-theme-font",
    "js/pptxgen.bundle.js",
    "js/scenarios-core.js?v=20261208-des-competency",
    "js/competency-upgrade.js?v=20260910",
    "js/competency-upgrade-excel.js?v=20260910",
    "js/export-gslides.js?v=20261130-century-gothic",
    "js/audit-excel.js?v=202608180005",
    "js/global-sim-excel.js?v=202608210836",
    "js/dynamic-market-excel.js?v=20260910-simulation-insights",
    "js/idrg-map-data.js?v=20261107-clean-scatter",
    "js/idrg-tariff-master.js?v=20261207-nov-master-tariff",
    "js/service-insights.js?v=20260918-layout-fix",
    "js/table-copy.js?v=20260910-no-highlight",
    "js/imagegen-slides.js?v=20261215-imagegen",
    "js/national-spending-core.js?v=20261229-v4-actual",
    "js/app.js?v=20261229-v4-actual-fix1"
  ];

  function appendScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = resolve;
      script.onerror = () => reject(new Error(`Gagal memuat ${src}`));
      document.body.appendChild(script);
    });
  }

  try {
    if (!window.DecompressionStream) throw new Error("Browser ini belum mendukung pembacaan data terkompresi. Gunakan browser terbaru.");
    const response = await fetch("js/data.json.gz?v=20261229-okt-v4", { cache: "no-cache" });
    if (!response.ok) throw new Error(`Data aplikasi gagal diunduh (HTTP ${response.status}).`);
    const compressed = await response.arrayBuffer();
    const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("gzip"));
    const datasets = JSON.parse(await new Response(stream).text());
    if (!datasets.okt_oct || !datasets.jan_des) throw new Error("Dataset periode uji coba dan 2025 tidak lengkap.");
    const nationalResponse = await fetch("js/national-spending.json.gz?v=20261229-v4-actual", { cache: "no-cache" });
    if (!nationalResponse.ok) throw new Error("Data rincian spending nasional gagal dimuat.");
    const nationalStream = new Blob([await nationalResponse.arrayBuffer()]).stream().pipeThrough(new DecompressionStream("gzip"));
    window.nationalSpendingData = JSON.parse(await new Response(nationalStream).text());
    const competencyResponse = await fetch("data/competencies-2026-12-01.json?v=20261208-des-competency-master", { cache: "no-cache" });
    if (!competencyResponse.ok) throw new Error("Master kompetensi RS Desember 2026 gagal dimuat.");
    const competencyMaster = await competencyResponse.json();
    const masterHospitals = competencyMaster?.hospitals || {};
    [datasets.okt_oct, datasets.jan_des].forEach((ds) => {
      (ds.hospitals || []).forEach((h) => {
        const ms = masterHospitals[String(h.code || "")];
        if (!h.services) return;
        const msNorm = new Map(Object.entries(ms || {}).map(([k, v]) => [k.toLocaleUpperCase("id-ID").replace(/[^A-Z0-9]/g, ""), v]));
        Object.entries(h.services).forEach(([svcName, svcObj]) => {
          if (!svcObj) return;
          const up = String(svcName).trim().toLocaleUpperCase("id-ID");
          let val = ms?.[up] !== undefined ? ms[up] : msNorm.get(up.replace(/[^A-Z0-9]/g, ""));
          if (val === undefined && /FORENS|MEDIKO/i.test(up)) {
            const fk = Object.keys(ms || {}).find((k) => /FORENSIK|MEDIKOLEGAL/i.test(k));
            if (fk) val = ms[fk];
          }
          // Missing/zero competency must never be silently promoted to Dasar.
          const level = val === null || val === undefined || val === "" ? NaN : Number(val);
          svcObj.competency = Number.isInteger(level) && level >= 0 && level <= 4 ? level : 0;
        });
      });
    });
    window.marketSimulatorCompetencyMaster = competencyMaster;
    window.marketSimulatorDatasets = datasets;
    window.marketSimulatorData = datasets.okt_oct;
    for (const src of scriptFiles) await appendScript(src);
    status.remove();
  } catch (error) {
    console.error("Gagal menyiapkan dataset aplikasi", error);
    status.style.color = "#991b1b";
    status.style.padding = "24px";
    status.style.textAlign = "center";
    status.textContent = `Aplikasi belum dapat dibuka. ${error.message}`;
  }
})();
