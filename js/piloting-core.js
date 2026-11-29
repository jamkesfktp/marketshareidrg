/*
 * Piloting iDRG - mesin perhitungan market share per lokus berdasarkan kasus real RBKP (tanpa pembatasan kapasitas buatan).
 * Hanya memakai window.pilotingData (dibangun dari folder okt2026).
 *
 * Aturan:
 *  - Level kompetensi: 0 Tidak Kompeten, 1 Dasar, 2 Madya, 3 Utama, 4 Paripurna.
 *  - Kasus level L pada layanan S "sesuai kompetensi" bila RS yang melayani punya kompetensi S >= L.
 *  - Kasus yang tidak sesuai pada RS asal:
 *      * Bila di lokus ADA RS dengan kompetensi S >= L -> relokasi (rujukan dalam lokus), didistribusikan
 *        secara proporsional berdasarkan volume eksisting layanan S pada RS kompeten di lokus tersebut
 *        (100% masuk ke RS tsb bila hanya ada 1 RS kompeten, mis. RSHS / Wahidin untuk layanan Paripurna).
 *      * Bila di lokus TIDAK ADA RS dengan kompetensi S >= L -> pengurang struktural keluar lokus (tanpa RS kompeten).
 *  - Menghitung real per RS & per layanan: kasus/pendapatan eksisting, pengurang keluar, lonjakan rujukan masuk (% & jumlah),
 *    total pasca RBKP, dan dampak bersih (net).
 */
(function (root) {
  "use strict";
  const LEVEL_NAMES = ["Tidak Kompeten", "Dasar", "Madya", "Utama", "Paripurna"];
  const LEVELS = [1, 2, 3, 4];

  const z = () => ({ cases: 0, ina: 0, idrg: 0 });
  const add = (a, cases, ina, idrg) => { a.cases += cases; a.ina += ina; a.idrg += idrg; return a; };
  const addM = (a, b) => add(a, b.cases, b.ina, b.idrg);
  const subM = (a, b) => ({ cases: a.cases - b.cases, ina: a.ina - b.ina, idrg: a.idrg - b.idrg });

  function computeLocus(data, locusId) {
    const locus = data.loci.find((l) => l.id === locusId);
    const S = data.services.length;
    const hospitals = data.hospitals.filter((h) => h.locus === locusId).map((h) => {
      const total = z(), ri = z(), rj = z();
      const svc = Array.from({ length: S }, () => ({ total: z(), lv: [null, z(), z(), z(), z()] }));
      for (const [s, lvl, ptd, n, ina, idrg] of h.rows) {
        add(total, n, ina, idrg);
        add(ptd ? ri : rj, n, ina, idrg);
        add(svc[s].total, n, ina, idrg);
        add(svc[s].lv[lvl], n, ina, idrg);
      }
      const unmapped = { cases: h.unmapped[0], ina: h.unmapped[1], idrg: h.unmapped[2] };
      const all = addM(addM(z(), total), unmapped);
      const maxComp = Math.max(0, ...h.comp.map((c) => c ?? 0));
      return {
        ...h, total, all, ri, rj, svc, unmappedM: unmapped, maxComp,
        sesuai: z(), keluarRujuk: z(), keluarLokus: z(), keluar: z(),
        masuk: z(), masukByLevel: [null, z(), z(), z(), z()],
        pasca: z(), net: z(),
      };
    });

    const classCounts = { A: 0, B: 0, C: 0, D: 0 };
    hospitals.forEach((h) => { if (classCounts[h.cls] !== undefined) classCounts[h.cls]++; });

    const totals = z(), mapped = z(), unmapped = z(), ri = z(), rj = z();
    const byLevel = [null, z(), z(), z(), z()];
    hospitals.forEach((h) => {
      addM(totals, h.all); addM(mapped, h.total); addM(unmapped, h.unmappedM);
      addM(ri, h.ri); addM(rj, h.rj);
      h.svc.forEach((s) => LEVELS.forEach((l) => addM(byLevel[l], s.lv[l])));
    });

    const surgeRows = [];

    const services = data.services.map((name, si) => {
      const lv = [null, z(), z(), z(), z()];
      const total = z();
      const rsCount = [0, 0, 0, 0, 0];
      const providers = [];
      hospitals.forEach((h) => {
        const c = h.comp[si];
        if (c === null || c === undefined) return;
        rsCount[c]++;
        providers.push({ h, comp: c, m: h.svc[si] });
        addM(total, h.svc[si].total);
        LEVELS.forEach((l) => addM(lv[l], h.svc[si].lv[l]));
      });
      const maxComp = providers.reduce((m, p) => Math.max(m, p.comp), 0);

      // tampung real lonjakan per RS penerima pada layanan ini (tanpa batas %)
      const recvMap = new Map();
      providers.forEach((p) => {
        recvMap.set(p.h.code, {
          h: p.h, comp: p.comp,
          existing: p.m.total.cases, existingIna: p.m.total.ina, existingIdrg: p.m.total.idrg,
          masuk: z(), masukByLevel: [null, z(), z(), z(), z()],
        });
      });

      const sim = [null];
      for (let l = 1; l <= 4; l++) sim[l] = null;
      for (let l = 4; l >= 1; l--) {
        const sesuai = z(), mismatch = z();
        const mismatchBy = [];
        providers.forEach((p) => {
          const m = p.m.lv[l];
          if (!m.cases) return;
          if (p.comp >= l) {
            addM(sesuai, m);
            addM(p.h.sesuai, m);
          } else {
            addM(mismatch, m);
            mismatchBy.push({ code: p.h.code, name: p.h.name, comp: p.comp, ...m });
          }
        });

        const eligible = providers.filter((p) => p.comp >= l).sort((a, b) => b.comp - a.comp || b.m.total.cases - a.m.total.cases);
        const eligibleExisting = eligible.reduce((a, p) => a + p.m.total.cases, 0);
        let rujuk = z(), tanpa = z();

        if (mismatch.cases > 0) {
          if (!eligible.length) {
            tanpa = { ...mismatch };
            providers.forEach((p) => {
              const m = p.m.lv[l];
              if (m.cases && p.comp < l) {
                addM(p.h.keluarLokus, m);
                addM(p.h.keluar, m);
              }
            });
          } else {
            rujuk = { ...mismatch };
            providers.forEach((p) => {
              const m = p.m.lv[l];
              if (m.cases && p.comp < l) {
                addM(p.h.keluarRujuk, m);
                addM(p.h.keluar, m);
              }
            });
            // Distribusi 100% real (proporsional volume eksisting RS kompeten di layanan ini)
            eligible.forEach((p) => {
              const share = eligibleExisting > 0 ? p.m.total.cases / eligibleExisting : 1 / eligible.length;
              const addC = mismatch.cases * share;
              const addIna = mismatch.ina * share;
              const addIdrg = mismatch.idrg * share;
              const rv = recvMap.get(p.h.code);
              add(rv.masuk, addC, addIna, addIdrg);
              add(rv.masukByLevel[l], addC, addIna, addIdrg);
              add(p.h.masuk, addC, addIna, addIdrg);
              add(p.h.masukByLevel[l], addC, addIna, addIdrg);
            });
          }
        }

        sim[l] = {
          demand: lv[l], sesuai, mismatch, mismatchBy,
          eligibleCount: eligible.length,
          eligibleNames: eligible.map((p) => p.h.name),
          eligibleList: eligible.map((p) => ({ code: p.h.code, name: p.h.name, cls: p.h.cls, comp: p.comp, existing: p.m.total.cases })),
          eligibleExisting,
          loadRatio: eligibleExisting > 0 ? mismatch.cases / eligibleExisting : null,
          rujuk, tertampung: rujuk, melebihi: z(), tanpa,
          dapat: addM(addM(z(), sesuai), rujuk),
          tidak: { ...tanpa },
        };
      }

      const sum = (key) => LEVELS.reduce((a, l) => addM(a, sim[l][key]), z());
      const summary = {
        sesuai: sum("sesuai"), mismatch: sum("mismatch"),
        rujuk: sum("rujuk"), tertampung: sum("tertampung"),
        melebihi: z(), tanpa: sum("tanpa"),
        dapat: sum("dapat"), tidak: sum("tidak"),
      };

      const capacity = [...recvMap.values()].filter((rv) => rv.masuk.cases > 0).map((rv) => ({
        code: rv.h.code, name: rv.h.name, cls: rv.h.cls, comp: rv.comp,
        existing: rv.existing, existingIna: rv.existingIna, existingIdrg: rv.existingIdrg,
        masuk: rv.masuk.cases, masukIna: rv.masuk.ina, masukIdrg: rv.masuk.idrg,
        masukByLevel: rv.masukByLevel,
        absorbed: rv.masuk.cases,
        absorbedByLevel: [0, rv.masukByLevel[1].cases, rv.masukByLevel[2].cases, rv.masukByLevel[3].cases, rv.masukByLevel[4].cases],
        pasca: rv.existing + rv.masuk.cases,
        pascaIdrg: rv.existingIdrg + rv.masuk.idrg,
        surgePct: rv.existing > 0 ? rv.masuk.cases / rv.existing : null,
      }));
      capacity.forEach((c) => surgeRows.push({ service: name, si, ...c }));

      return { index: si, name, total, lv, rsCount, maxComp, providers, sim, summary, capacity };
    });

    hospitals.forEach((h) => {
      h.pasca = addM(addM(z(), h.sesuai), h.masuk);
      h.net = subM(h.pasca, h.all);
    });

    const agg = (key) => services.reduce((a, s) => addM(a, s.summary[key]), z());
    const summary = {
      sesuai: agg("sesuai"), mismatch: agg("mismatch"),
      rujuk: agg("rujuk"), tertampung: agg("tertampung"),
      melebihi: z(), tanpa: agg("tanpa"),
      dapat: agg("dapat"), tidak: agg("tidak"),
    };

    const byLevelSim = [null];
    LEVELS.forEach((l) => {
      const o = {};
      ["sesuai", "mismatch", "rujuk", "tertampung", "melebihi", "tanpa", "dapat", "tidak"].forEach((k) => {
        o[k] = services.reduce((a, s) => addM(a, s.sim[l][k]), z());
      });
      byLevelSim[l] = o;
    });

    const upGaps = [];
    services.forEach((s) => {
      [3, 4].forEach((l) => {
        const sm = s.sim[l];
        if (!s.lv[l].cases) return;
        upGaps.push({
          service: s.name, si: s.index, level: l, demand: s.lv[l],
          available: sm.eligibleCount > 0, eligibleNames: sm.eligibleNames, eligibleList: sm.eligibleList,
          eligibleExisting: sm.eligibleExisting, loadRatio: sm.loadRatio,
          sesuai: sm.sesuai, mismatch: sm.mismatch, rujuk: sm.rujuk,
          tertampung: sm.tertampung, melebihi: sm.melebihi, tanpa: sm.tanpa, tidak: sm.tidak,
        });
      });
    });

    surgeRows.sort((a, b) => b.masuk - a.masuk);
    const rsImpact = hospitals.map((h) => ({
      code: h.code, name: h.name, cls: h.cls, jenis: h.jenis, maxComp: h.maxComp,
      existing: h.all, sesuai: h.sesuai,
      keluarRujuk: h.keluarRujuk, keluarLokus: h.keluarLokus, keluar: h.keluar,
      masuk: h.masuk, masukByLevel: h.masukByLevel,
      pasca: h.pasca, net: h.net,
      surgePct: h.all.cases > 0 ? h.masuk.cases / h.all.cases : 0,
      netCasesPct: h.all.cases > 0 ? h.net.cases / h.all.cases : 0,
      netIdrgPct: h.all.idrg > 0 ? h.net.idrg / h.all.idrg : 0,
      netVsInaPct: h.all.ina > 0 ? (h.pasca.idrg - h.all.ina) / h.all.ina : 0,
    })).sort((a, b) => b.masuk.cases - a.masuk.cases || b.existing.cases - a.existing.cases);

    return {
      locus, hospitals: hospitals.sort((a, b) => b.all.cases - a.all.cases), classCounts,
      totals, mapped, unmapped, ri, rj, byLevel, services, summary, byLevelSim, upGaps,
      surgeRows, capacityRows: surgeRows, rsImpact,
    };
  }

  function computeAll(data) {
    const loci = data.loci.map((l) => computeLocus(data, l.id));
    const sum = (fn) => loci.reduce((a, r) => addM(a, fn(r)), z());
    const sesuai = sum((r) => r.summary.sesuai);
    const rujuk = sum((r) => r.summary.rujuk);
    const tanpa = sum((r) => r.summary.tanpa);
    const pasca = addM(addM(z(), sesuai), rujuk);
    return {
      loci,
      totals: sum((r) => r.totals), mapped: sum((r) => r.mapped), unmapped: sum((r) => r.unmapped),
      sesuai, rujuk, tertampung: rujuk, melebihi: z(), tanpa,
      dapat: pasca, tidak: tanpa, pasca,
      byLevel: [null, 1, 2, 3, 4].map((l) => (l ? sum((r) => r.byLevel[l]) : null)),
      rsCount: loci.reduce((a, r) => a + r.hospitals.length, 0),
    };
  }

  const api = { LEVEL_NAMES, LEVELS, computeLocus, computeAll };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.PilotingCore = api;
})(typeof window !== "undefined" ? window : globalThis);
