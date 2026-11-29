/*
 * Piloting iDRG - mesin simulasi RBKP 2 arah (rujukan naik + rujukan balik) dengan pembagian rata per RS berhak.
 * Hanya memakai window.pilotingData (dibangun dari folder okt2026).
 *
 * Aturan strata pelayanan RBKP (maksimal 1 tingkat di bawah kompetensi RS):
 *  - Dasar (1)     -> melayani Dasar (1)
 *  - Madya (2)     -> melayani Dasar (1), Madya (2)
 *  - Utama (3)     -> melayani Madya (2), Utama (3)
 *  - Paripurna (4) -> melayani Utama (3), Paripurna (4)
 *  - Tidak Kompeten (0) -> tidak melayani tingkat mana pun
 *
 * Pergeseran per layanan S dan tingkat klaim L:
 *  - RS dengan comp === L || comp === L + 1 -> Sesuai strata (tetap di RS asal).
 *  - RS dengan comp < L ->
 *      * Jika di lokus ada RS berhak (comp === L atau L + 1) -> Rujukan Naik (masuk pool relokasi).
 *      * Jika tidak ada RS berhak -> Pengurang Keluar Lokus (tanpa RS kompeten).
 *  - RS dengan comp > L + 1 (mis. Utama/Paripurna melayani Dasar, atau Paripurna melayani Madya) ->
 *      * Jika di lokus ada RS berhak (comp === L atau L + 1) -> Rujukan Balik (masuk pool relokasi).
 *      * Jika tidak ada RS lebih rendah yang berhak -> tetap di RS asal (sesuai).
 *  - Seluruh pool relokasi (Rujukan Naik + Rujukan Balik) dibagi rata kepada seluruh RS yang berhak pada layanan S.
 */
(function (root) {
  "use strict";
  const LEVEL_NAMES = ["Tidak Kompeten", "Dasar", "Madya", "Utama", "Paripurna"];
  const LEVELS = [1, 2, 3, 4];
  const PRIMARY_REFERRAL_RS = {
    bandung: "3273015",
    makassar: "7371325",
    muaraenim: "1603063",
    tulungagung: "3504012",
  };
  const OWNER_LABELS = { P: "Pemerintah", S: "Swasta" };
  const JENIS_GROUPS = ["RSU", "RS Khusus", "RSIA / RSB", "Klinik / Balai"];
  const WHATIF_SCENARIOS = {
    baseline: "Aktual (okt2026)",
    top_rs_top3: "What-If Tahap 1: Top 3 Layanan Gap RS Rujukan",
    top_rs_gap: "What-If Penuh: Semua Layanan Gap RS Rujukan",
  };

  function jenisGroup(jenis) {
    if (jenis === "RSU") return "RSU";
    if (jenis === "RSIA" || jenis === "RSK BERSALIN") return "RSIA / RSB";
    if (jenis === "KLINIK" || jenis === "BALAI") return "Klinik / Balai";
    return "RS Khusus";
  }

  function ownerLabel(owner) {
    return OWNER_LABELS[owner] || owner || "Lainnya";
  }

  const canServe = (comp, level) => comp >= 1 && (comp === level || comp === level + 1);
  const z = () => ({ cases: 0, ina: 0, idrg: 0 });
  const add = (a, cases, ina, idrg) => { a.cases += cases; a.ina += ina; a.idrg += idrg; return a; };
  const addM = (a, b) => add(a, b.cases, b.ina, b.idrg);
  const subM = (a, b) => ({ cases: a.cases - b.cases, ina: a.ina - b.ina, idrg: a.idrg - b.idrg });

  function computeLocus(data, locusId, opts = {}) {
    const locus = data.loci.find((l) => l.id === locusId);
    const S = data.services.length;
    const compOverrides = opts.compOverrides || {};
    const getComp = (h, si, claimedServices) => {
      const ov = compOverrides[h.code];
      if (ov && ov[si] !== undefined) return ov[si];
      const original = h.comp?.[si];
      return (original === null || original === undefined) && claimedServices.has(si) ? 1 : original;
    };
    const hospitals = data.hospitals.filter((h) => h.locus === locusId).map((h) => {
      const total = z(), ri = z(), rj = z();
      const svc = Array.from({ length: S }, () => ({
        total: z(),
        lv: [null, z(), z(), z(), z()],
        lvPtd: [null, [z(), z()], [z(), z()], [z(), z()], [z(), z()]],
      }));
      for (const [s, lvl, ptd, n, ina, idrg] of h.rows) {
        const pi = ptd ? 1 : 0;
        add(total, n, ina, idrg);
        add(pi ? ri : rj, n, ina, idrg);
        add(svc[s].total, n, ina, idrg);
        add(svc[s].lv[lvl], n, ina, idrg);
        add(svc[s].lvPtd[lvl][pi], n, ina, idrg);
      }
      const unmapped = { cases: h.unmapped[0], ina: h.unmapped[1], idrg: h.unmapped[2] };
      const all = addM(addM(z(), total), unmapped);
      const claimedServices = new Set(h.rows.map(([si]) => si));
      const compEff = Array.from({ length: S }, (_, si) => getComp(h, si, claimedServices));
      const defaultedFaskesCases = h.comp.reduce((n, comp, si) =>
        (comp === null || comp === undefined) && claimedServices.has(si) ? n + svc[si].total.cases : n, 0);
      const maxComp = Math.max(0, ...compEff.map((c) => c ?? 0));
      return {
        ...h, comp: compEff, compOriginal: h.comp, compEff, total, all, ri, rj, svc, unmappedM: unmapped, maxComp, defaultedFaskesCases,
        ownerLabel: ownerLabel(h.owner),
        jenisGroup: jenisGroup(h.jenis),
        sesuai: z(),
        keluarNaik: z(), keluarBalik: z(), keluarLokus: z(), keluarRujuk: z(), keluar: z(),
        masukNaik: z(), masukBalik: z(), masuk: z(),
        masukByLevel: [null, z(), z(), z(), z()],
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

    const ptdSimArr = [0, 1].map((pi) => ({
      existing: pi ? { ...ri } : { ...rj },
      sesuai: z(), rujukNaik: z(), rujukBalik: z(), rujuk: z(), tanpa: z(), pasca: z(),
    }));

    const surgeRows = [];

    const services = data.services.map((name, si) => {
      const lv = [null, z(), z(), z(), z()];
      const total = z();
      const rsCount = [0, 0, 0, 0, 0];
      const providers = [];
      hospitals.forEach((h) => {
        const c = h.compEff[si];
        if (c === null || c === undefined) return;
        rsCount[c]++;
        providers.push({ h, comp: c, m: h.svc[si] });
        addM(total, h.svc[si].total);
        LEVELS.forEach((l) => addM(lv[l], h.svc[si].lv[l]));
      });
      const maxComp = providers.reduce((m, p) => Math.max(m, p.comp), 0);

      const recvMap = new Map();
      providers.forEach((p) => {
        recvMap.set(p.h.code, {
          h: p.h, comp: p.comp,
          existing: p.m.total.cases, existingIna: p.m.total.ina, existingIdrg: p.m.total.idrg,
          masukNaik: z(), masukBalik: z(), masuk: z(),
          masukByLevel: [null, z(), z(), z(), z()],
        });
      });

      const sim = [null];
      for (let l = 1; l <= 4; l++) sim[l] = null;
      for (let l = 4; l >= 1; l--) {
        const eligible = providers
          .filter((p) => canServe(p.comp, l))
          .sort((a, b) => a.comp - b.comp || b.m.total.cases - a.m.total.cases);
        const eligibleCount = eligible.length;
        const eligibleExisting = eligible.reduce((a, p) => a + p.m.total.cases, 0);

        const sesuai = z(), rujukNaik = z(), rujukBalik = z(), tanpa = z();
        const mismatchBy = [];

        providers.forEach((p) => {
          const m = p.m.lv[l];
          if (!m.cases) return;
          if (canServe(p.comp, l)) {
            addM(sesuai, m);
            addM(p.h.sesuai, m);
          } else if (p.comp < l) {
            if (eligibleCount > 0) {
              addM(rujukNaik, m);
              addM(p.h.keluarNaik, m);
              addM(p.h.keluarRujuk, m);
              addM(p.h.keluar, m);
            } else {
              addM(tanpa, m);
              addM(p.h.keluarLokus, m);
              addM(p.h.keluar, m);
            }
            mismatchBy.push({ code: p.h.code, name: p.h.name, comp: p.comp, dir: "naik", ...m });
          } else {
            // p.comp > l + 1 (over-kompeten -> rujuk ke kompetensi lebih rendah bila tersedia)
            if (eligibleCount > 0) {
              addM(rujukBalik, m);
              addM(p.h.keluarBalik, m);
              addM(p.h.keluarRujuk, m);
              addM(p.h.keluar, m);
              mismatchBy.push({ code: p.h.code, name: p.h.name, comp: p.comp, dir: "balik", ...m });
            } else {
              addM(sesuai, m);
              addM(p.h.sesuai, m);
            }
          }
          for (const pi of [0, 1]) {
            const pm = p.m.lvPtd[l][pi];
            if (!pm.cases) continue;
            if (canServe(p.comp, l)) {
              addM(ptdSimArr[pi].sesuai, pm);
            } else if (p.comp < l) {
              if (eligibleCount > 0) addM(ptdSimArr[pi].rujukNaik, pm);
              else addM(ptdSimArr[pi].tanpa, pm);
            } else {
              if (eligibleCount > 0) addM(ptdSimArr[pi].rujukBalik, pm);
              else addM(ptdSimArr[pi].sesuai, pm);
            }
          }
        });

        const rujuk = addM(addM(z(), rujukNaik), rujukBalik);
        const mismatch = addM(addM(z(), rujuk), tanpa);

        if (rujuk.cases > 0 && eligibleCount > 0) {
          const share = 1 / eligibleCount; // Bagi rata ke seluruh RS berhak pada layanan S
          const nC = rujukNaik.cases * share, nIna = rujukNaik.ina * share, nIdrg = rujukNaik.idrg * share;
          const bC = rujukBalik.cases * share, bIna = rujukBalik.ina * share, bIdrg = rujukBalik.idrg * share;
          const tC = nC + bC, tIna = nIna + bIna, tIdrg = nIdrg + bIdrg;
          eligible.forEach((p) => {
            const rv = recvMap.get(p.h.code);
            add(rv.masukNaik, nC, nIna, nIdrg);
            add(rv.masukBalik, bC, bIna, bIdrg);
            add(rv.masuk, tC, tIna, tIdrg);
            add(rv.masukByLevel[l], tC, tIna, tIdrg);
            add(p.h.masukNaik, nC, nIna, nIdrg);
            add(p.h.masukBalik, bC, bIna, bIdrg);
            add(p.h.masuk, tC, tIna, tIdrg);
            add(p.h.masukByLevel[l], tC, tIna, tIdrg);
          });
        }

        sim[l] = {
          demand: lv[l], sesuai, mismatch, mismatchBy,
          eligibleCount,
          eligibleNames: eligible.map((p) => p.h.name),
          eligibleList: eligible.map((p) => ({ code: p.h.code, name: p.h.name, cls: p.h.cls, comp: p.comp, existing: p.m.total.cases })),
          eligibleExisting,
          perRsCases: eligibleCount ? rujuk.cases / eligibleCount : 0,
          perRsIdrg: eligibleCount ? rujuk.idrg / eligibleCount : 0,
          loadRatio: eligibleExisting > 0 ? rujuk.cases / eligibleExisting : null,
          rujukNaik, rujukBalik, rujuk, tertampung: rujuk, melebihi: z(), tanpa,
          dapat: addM(addM(z(), sesuai), rujuk),
          tidak: { ...tanpa },
        };
      }

      const sum = (key) => LEVELS.reduce((a, l) => addM(a, sim[l][key]), z());
      const summary = {
        sesuai: sum("sesuai"), mismatch: sum("mismatch"),
        rujukNaik: sum("rujukNaik"), rujukBalik: sum("rujukBalik"),
        rujuk: sum("rujuk"), tertampung: sum("tertampung"),
        melebihi: z(), tanpa: sum("tanpa"),
        dapat: sum("dapat"), tidak: sum("tidak"),
      };

      const capacity = [...recvMap.values()].filter((rv) => rv.masuk.cases > 0).map((rv) => ({
        code: rv.h.code, name: rv.h.name, cls: rv.h.cls, comp: rv.comp,
        existing: rv.existing, existingIna: rv.existingIna, existingIdrg: rv.existingIdrg,
        masukNaik: rv.masukNaik.cases, masukBalik: rv.masukBalik.cases,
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
      rujukNaik: agg("rujukNaik"), rujukBalik: agg("rujukBalik"),
      rujuk: agg("rujuk"), tertampung: agg("tertampung"),
      melebihi: z(), tanpa: agg("tanpa"),
      dapat: agg("dapat"), tidak: agg("tidak"),
    };

    const byLevelSim = [null];
    LEVELS.forEach((l) => {
      const o = {};
      ["sesuai", "mismatch", "rujukNaik", "rujukBalik", "rujuk", "tertampung", "melebihi", "tanpa", "dapat", "tidak"].forEach((k) => {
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
          sesuai: sm.sesuai, mismatch: sm.mismatch, rujukNaik: sm.rujukNaik, rujukBalik: sm.rujukBalik,
          rujuk: sm.rujuk, tertampung: sm.tertampung, melebihi: sm.melebihi, tanpa: sm.tanpa, tidak: sm.tidak,
        });
      });
    });

    for (const pi of [0, 1]) {
      ptdSimArr[pi].rujuk = addM(addM(z(), ptdSimArr[pi].rujukNaik), ptdSimArr[pi].rujukBalik);
      ptdSimArr[pi].pasca = addM(addM(z(), ptdSimArr[pi].sesuai), ptdSimArr[pi].rujuk);
    }
    const ptdSim = { rj: ptdSimArr[0], ri: ptdSimArr[1] };

    surgeRows.sort((a, b) => b.masuk - a.masuk);
    const rsImpact = hospitals.map((h) => ({
      code: h.code, name: h.name, cls: h.cls, jenis: h.jenis,
      owner: h.owner, ownerLabel: h.ownerLabel, jenisGroup: h.jenisGroup,
      maxComp: h.maxComp,
      existing: h.all, sesuai: h.sesuai,
      keluarNaik: h.keluarNaik, keluarBalik: h.keluarBalik,
      keluarRujuk: h.keluarRujuk, keluarLokus: h.keluarLokus, keluar: h.keluar,
      masukNaik: h.masukNaik, masukBalik: h.masukBalik, masuk: h.masuk, masukByLevel: h.masukByLevel,
      pasca: h.pasca, net: h.net,
      surgePct: h.all.cases > 0 ? h.masuk.cases / h.all.cases : 0,
      netCasesPct: h.all.cases > 0 ? h.net.cases / h.all.cases : 0,
      netIdrgPct: h.all.idrg > 0 ? h.net.idrg / h.all.idrg : 0,
      netVsInaPct: h.all.ina > 0 ? (h.pasca.idrg - h.all.ina) / h.all.ina : 0,
    })).sort((a, b) => b.masuk.cases - a.masuk.cases || b.existing.cases - a.existing.cases);

    const summarizeGroup = (list) => {
      const sumH = (fn) => list.reduce((a, h) => addM(a, fn(h)), z());
      const ex = sumH((h) => h.all);
      const ses = sumH((h) => h.sesuai);
      const kn = sumH((h) => h.keluarNaik);
      const kb = sumH((h) => h.keluarBalik);
      const kl = sumH((h) => h.keluarLokus);
      const kel = sumH((h) => h.keluar);
      const mas = sumH((h) => h.masuk);
      const pas = sumH((h) => h.pasca);
      return {
        rsCount: list.length, existing: ex, sesuai: ses,
        keluarNaik: kn, keluarBalik: kb, keluarLokus: kl, keluar: kel,
        masuk: mas, pasca: pas, net: subM(pas, ex),
      };
    };

    const strataSummary = [4, 3, 2, 1, 0].map((lv) => ({
      level: lv,
      label: LEVEL_NAMES[lv],
      ...summarizeGroup(hospitals.filter((h) => h.maxComp === lv)),
    }));
    const ownerSummary = ["P", "S"].map((key) => ({
      key,
      label: ownerLabel(key),
      ...summarizeGroup(hospitals.filter((h) => h.owner === key)),
    }));
    const jenisSummary = JENIS_GROUPS.map((key) => ({
      key,
      label: key,
      ...summarizeGroup(hospitals.filter((h) => h.jenisGroup === key)),
    }));

    const defaultedFaskesCases = hospitals.reduce((n, h) => n + h.defaultedFaskesCases, 0);
    return {
      locus, hospitals: hospitals.sort((a, b) => b.all.cases - a.all.cases), classCounts,
      totals, mapped, unmapped, ri, rj, byLevel, services, summary, byLevelSim, upGaps,
      surgeRows, capacityRows: surgeRows, rsImpact, strataSummary, ptdSim, ownerSummary, jenisSummary, defaultedFaskesCases,
    };
  }

  function buildWhatIfOverrides(data, baselineLocus, scenario) {
    if (!scenario || scenario === "baseline") {
      return { overrides: null, targetRs: null, supportRs: null, upgrades: [] };
    }
    const targetCode = PRIMARY_REFERRAL_RS[baselineLocus.locus.id] || baselineLocus.hospitals[0]?.code;
    const targetH = baselineLocus.hospitals.find((h) => h.code === targetCode) || baselineLocus.hospitals[0];
    const supportH = baselineLocus.hospitals.find((h) => h.code !== targetH.code) || null;

    const gapSvcs = baselineLocus.services
      .filter((s) => s.summary.tanpa.cases > 0)
      .sort((a, b) => b.summary.tanpa.cases - a.summary.tanpa.cases);
    const chosen = scenario === "top_rs_top3" ? gapSvcs.slice(0, 3) : gapSvcs;

    const overrides = { [targetH.code]: {} };
    if (supportH) overrides[supportH.code] = {};
    const effComp = (h, si) => {
      const ov = overrides[h.code];
      const raw = ov && ov[si] !== undefined ? ov[si] : h.comp[si];
      return raw === null || raw === undefined ? 0 : raw;
    };

    const upgrades = chosen.map((s) => {
      const neededMax = Math.max(...LEVELS.filter((l) => s.sim[l].tanpa.cases > 0));
      const fromComp = targetH.comp[s.index] ?? 0;
      overrides[targetH.code][s.index] = Math.max(fromComp, neededMax);

      let supportFromComp = supportH ? (supportH.comp[s.index] ?? 0) : 0;
      let supportToComp = null;
      if (supportH) {
        if (s.lv[2].cases > 0 && !baselineLocus.hospitals.some((h) => canServe(effComp(h, s.index), 2))) {
          overrides[supportH.code][s.index] = 2;
          supportToComp = 2;
        } else if (s.lv[1].cases > 0 && !baselineLocus.hospitals.some((h) => canServe(effComp(h, s.index), 1))) {
          overrides[supportH.code][s.index] = Math.max(supportFromComp, 1);
          supportToComp = overrides[supportH.code][s.index];
        }
      }

      return {
        si: s.index,
        name: s.name,
        fromComp,
        toComp: overrides[targetH.code][s.index],
        supportNeeded: supportToComp !== null,
        supportFromComp,
        supportToComp,
        gapCases: s.summary.tanpa.cases,
        gapIdrg: s.summary.tanpa.idrg,
      };
    });

    if (supportH && Object.keys(overrides[supportH.code]).length === 0) {
      delete overrides[supportH.code];
    }

    return {
      overrides,
      targetRs: { code: targetH.code, name: targetH.name, cls: targetH.cls },
      supportRs: supportH ? { code: supportH.code, name: supportH.name, cls: supportH.cls } : null,
      upgrades,
    };
  }

  function aggregateGroupList(loci, prop, keys) {
    return keys.map((key) => {
      const items = loci.map((r) => r[prop].find((x) => x.key === key)).filter(Boolean);
      const sumI = (fn) => items.reduce((a, x) => addM(a, fn(x)), z());
      const ex = sumI((x) => x.existing);
      const pas = sumI((x) => x.pasca);
      return {
        key,
        label: items[0]?.label || key,
        rsCount: items.reduce((a, x) => a + x.rsCount, 0),
        existing: ex,
        sesuai: sumI((x) => x.sesuai),
        keluarNaik: sumI((x) => x.keluarNaik),
        keluarBalik: sumI((x) => x.keluarBalik),
        keluarLokus: sumI((x) => x.keluarLokus),
        keluar: sumI((x) => x.keluar),
        masuk: sumI((x) => x.masuk),
        pasca: pas,
        net: subM(pas, ex),
      };
    });
  }

  function computeAll(data, opts = {}) {
    const scenario = opts.scenario || "baseline";
    const loci = data.loci.map((l) => {
      if (scenario === "baseline") {
        const r = computeLocus(data, l.id);
        r.whatIfMeta = { scenario, targetRs: null, supportRs: null, upgrades: [] };
        return r;
      }
      const baseLocus = opts.baseById?.[l.id] || computeLocus(data, l.id);
      const meta = buildWhatIfOverrides(data, baseLocus, scenario);
      const r = computeLocus(data, l.id, { compOverrides: meta.overrides });
      r.whatIfMeta = { scenario, targetRs: meta.targetRs, supportRs: meta.supportRs, upgrades: meta.upgrades };
      return r;
    });
    const sum = (fn) => loci.reduce((a, r) => addM(a, fn(r)), z());
    const sesuai = sum((r) => r.summary.sesuai);
    const rujukNaik = sum((r) => r.summary.rujukNaik);
    const rujukBalik = sum((r) => r.summary.rujukBalik);
    const rujuk = sum((r) => r.summary.rujuk);
    const tanpa = sum((r) => r.summary.tanpa);
    const pasca = addM(addM(z(), sesuai), rujuk);
    const sumPtd = (pk) => ({
      existing: sum((r) => r.ptdSim[pk].existing),
      sesuai: sum((r) => r.ptdSim[pk].sesuai),
      rujukNaik: sum((r) => r.ptdSim[pk].rujukNaik),
      rujukBalik: sum((r) => r.ptdSim[pk].rujukBalik),
      rujuk: sum((r) => r.ptdSim[pk].rujuk),
      tanpa: sum((r) => r.ptdSim[pk].tanpa),
      pasca: sum((r) => r.ptdSim[pk].pasca),
    });
    return {
      loci,
      scenario,
      scenarioLabel: WHATIF_SCENARIOS[scenario] || WHATIF_SCENARIOS.baseline,
      totals: sum((r) => r.totals), mapped: sum((r) => r.mapped), unmapped: sum((r) => r.unmapped),
      sesuai, rujukNaik, rujukBalik, rujuk, tertampung: rujuk, melebihi: z(), tanpa,
      dapat: pasca, tidak: tanpa, pasca,
      ptdSim: { ri: sumPtd("ri"), rj: sumPtd("rj") },
      ownerSummary: aggregateGroupList(loci, "ownerSummary", ["P", "S"]),
      jenisSummary: aggregateGroupList(loci, "jenisSummary", JENIS_GROUPS),
      byLevel: [null, 1, 2, 3, 4].map((l) => (l ? sum((r) => r.byLevel[l]) : null)),
      rsCount: loci.reduce((a, r) => a + r.hospitals.length, 0),
    };
  }

  function computeWhatIfComparison(data) {
    const base = computeAll(data, { scenario: "baseline" });
    const baseById = Object.fromEntries(base.loci.map((r) => [r.locus.id, r]));
    const top3 = computeAll(data, { scenario: "top_rs_top3", baseById });
    const allGap = computeAll(data, { scenario: "top_rs_gap", baseById });
    const top3ById = Object.fromEntries(top3.loci.map((r) => [r.locus.id, r]));
    const allById = Object.fromEntries(allGap.loci.map((r) => [r.locus.id, r]));
    const byLocus = base.loci.map((rBase) => {
      const id = rBase.locus.id;
      const rTop3 = top3ById[id];
      const rAll = allById[id];
      const meta = rAll.whatIfMeta;
      const findRs = (r, code) => (code ? r.rsImpact.find((x) => x.code === code) || null : null);
      return {
        locus: rBase.locus,
        targetRs: meta.targetRs,
        supportRs: meta.supportRs,
        upgradesTop3: rTop3.whatIfMeta.upgrades,
        upgradesAll: meta.upgrades,
        base: rBase,
        top3: rTop3,
        allGap: rAll,
        targetBase: findRs(rBase, meta.targetRs?.code),
        targetTop3: findRs(rTop3, meta.targetRs?.code),
        targetAll: findRs(rAll, meta.targetRs?.code),
      };
    });
    return { base, top3, allGap, byLocus };
  }

  const api = {
    LEVEL_NAMES, LEVELS, PRIMARY_REFERRAL_RS, OWNER_LABELS, JENIS_GROUPS, WHATIF_SCENARIOS,
    canServe, jenisGroup, ownerLabel, computeLocus, buildWhatIfOverrides, computeAll, computeWhatIfComparison,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.PilotingCore = api;
})(typeof window !== "undefined" ? window : globalThis);
