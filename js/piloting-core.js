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
    baseline: "Aktual",
    top_rs_top3: "What-If Tahap 1: Top 3 Layanan Gap RS Rujukan",
    top_rs_gap: "What-If Penuh: Semua Layanan Gap RS Rujukan",
  };
  const CAPACITY_OPTIONS = {
    "0.15": "Maks +15% Eksisting",
    "0.20": "Maks +20% Eksisting",
    "0.175": "Maks +17,5% Eksisting",
    none: "Tanpa Batas Kapasitas",
  };

  function parseCapPct(val) {
    if (val === undefined) return 0.20;
    if (val === null || val === "none" || val === "") return null;
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 ? n : 0.20;
  }

  function capLabel(capPct) {
    if (capPct === null || capPct === undefined) return CAPACITY_OPTIONS.none;
    const pctStr = (capPct * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 });
    return `Maks +${pctStr}% Eksisting`;
  }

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
  const scaleM = (m, f) => ({ cases: m.cases * f, ina: m.ina * f, idrg: m.idrg * f });

  function computeLocus(data, locusId, opts = {}) {
    const locus = data.loci.find((l) => l.id === locusId);
    const S = data.services.length;
    const compOverrides = opts.compOverrides || {};
    const capPct = parseCapPct(opts.capPct);
    const getComp = (h, si, claimedServices) => {
      const ov = compOverrides[h.code];
      if (ov && ov[si] !== undefined) return ov[si];
      const original = h.comp?.[si];
      return (original === null || original === undefined) && claimedServices.has(si) ? 0 : original;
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
      const defaultedFaskesCases = 0;
      const maxComp = Math.max(0, ...compEff.map((c) => c ?? 0));
      return {
        ...h, comp: compEff, compOriginal: h.comp, compEff, total, all, ri, rj, svc, unmappedM: unmapped, maxComp, defaultedFaskesCases,
        ownerLabel: ownerLabel(h.owner),
        jenisGroup: jenisGroup(h.jenis),
        sesuai: z(),
        keluarNaik: z(), keluarBalik: z(), keluarLokus: z(), keluarRujuk: z(), keluar: z(),
        rawMasukNaik: z(), rawMasukBalik: z(), rawMasuk: z(),
        masukNaik: z(), masukBalik: z(), masuk: z(),
        masukByLevel: [null, z(), z(), z(), z()],
        melebihiNaik: z(), melebihiBalik: z(), melebihi: z(),
        melebihiByLevel: [null, z(), z(), z(), z()],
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
      sesuai: z(), rujukNaik: z(), rujukBalik: z(), rujuk: z(), tertampung: z(), melebihi: z(), tanpa: z(), tidak: z(), pasca: z(),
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
          sesuai: z(),
          rawMasukNaik: z(), rawMasukBalik: z(), rawMasuk: z(),
          rawMasukByLevel: [null, z(), z(), z(), z()],
          rawNaikByLevel: [null, z(), z(), z(), z()],
          rawBalikByLevel: [null, z(), z(), z(), z()],
          masukNaik: z(), masukBalik: z(), masuk: z(),
          masukByLevel: [null, z(), z(), z(), z()],
          masukNaikByLevel: [null, z(), z(), z(), z()],
          masukBalikByLevel: [null, z(), z(), z(), z()],
          melebihiNaik: z(), melebihiBalik: z(), melebihi: z(),
          melebihiByLevel: [null, z(), z(), z(), z()],
          maxPascaCases: capPct === null ? Infinity : p.m.total.cases * (1 + capPct),
          roomCases: 0,
          alpha: 1,
        });
      });

      const sim = [null];
      const levelMeta = [null];
      for (let l = 1; l <= 4; l++) sim[l] = null;
      for (let l = 4; l >= 1; l--) {
        const eligible = providers
          .filter((p) => canServe(p.comp, l))
          .sort((a, b) => a.comp - b.comp || b.m.total.cases - a.m.total.cases);
        const eligibleCount = eligible.length;
        const eligibleExisting = eligible.reduce((a, p) => a + p.m.total.cases, 0);

        const sesuai = z(), rujukNaik = z(), rujukBalik = z(), tanpa = z();
        const ptdRujuk = [z(), z()];
        const mismatchBy = [];

        providers.forEach((p) => {
          const m = p.m.lv[l];
          const rv = recvMap.get(p.h.code);
          if (m.cases) {
            if (canServe(p.comp, l)) {
              addM(sesuai, m);
              addM(p.h.sesuai, m);
              addM(rv.sesuai, m);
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
                addM(rv.sesuai, m);
              }
            }
          }
          for (const pi of [0, 1]) {
            const pm = p.m.lvPtd[l][pi];
            if (!pm.cases) continue;
            if (canServe(p.comp, l)) {
              addM(ptdSimArr[pi].sesuai, pm);
            } else if (p.comp < l) {
              if (eligibleCount > 0) {
                addM(ptdSimArr[pi].rujukNaik, pm);
                addM(ptdRujuk[pi], pm);
              } else {
                addM(ptdSimArr[pi].tanpa, pm);
              }
            } else {
              if (eligibleCount > 0) {
                addM(ptdSimArr[pi].rujukBalik, pm);
                addM(ptdRujuk[pi], pm);
              } else {
                addM(ptdSimArr[pi].sesuai, pm);
              }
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
            add(rv.rawMasukNaik, nC, nIna, nIdrg);
            add(rv.rawMasukBalik, bC, bIna, bIdrg);
            add(rv.rawMasuk, tC, tIna, tIdrg);
            add(rv.rawMasukByLevel[l], tC, tIna, tIdrg);
            add(rv.rawNaikByLevel[l], nC, nIna, nIdrg);
            add(rv.rawBalikByLevel[l], bC, bIna, bIdrg);
            add(p.h.rawMasukNaik, nC, nIna, nIdrg);
            add(p.h.rawMasukBalik, bC, bIna, bIdrg);
            add(p.h.rawMasuk, tC, tIna, tIdrg);
          });
        }

        levelMeta[l] = {
          eligible, eligibleCount, eligibleExisting,
          sesuai, rujukNaik, rujukBalik, rujuk, tanpa, mismatch, mismatchBy, ptdRujuk,
        };
      }

      // Terapkan batas kapasitas per RS x Layanan: maks eksisting * (1 + capPct)
      recvMap.forEach((rv) => {
        if (capPct === null) {
          rv.roomCases = Infinity;
          rv.alpha = 1;
        } else {
          rv.roomCases = Math.max(0, rv.maxPascaCases - rv.sesuai.cases);
          rv.alpha = rv.rawMasuk.cases > 0 ? Math.min(1, rv.roomCases / rv.rawMasuk.cases) : 1;
        }
        const a = rv.alpha;
        const ex = 1 - a;
        for (let l = 1; l <= 4; l++) {
          const rn = rv.rawNaikByLevel[l];
          const rb = rv.rawBalikByLevel[l];
          const rt = rv.rawMasukByLevel[l];
          if (!rt.cases) continue;
          const mN = scaleM(rn, a), mB = scaleM(rb, a), mT = scaleM(rt, a);
          const eN = scaleM(rn, ex), eB = scaleM(rb, ex), eT = scaleM(rt, ex);
          addM(rv.masukNaik, mN);
          addM(rv.masukBalik, mB);
          addM(rv.masuk, mT);
          addM(rv.masukByLevel[l], mT);
          addM(rv.masukNaikByLevel[l], mN);
          addM(rv.masukBalikByLevel[l], mB);
          addM(rv.melebihiNaik, eN);
          addM(rv.melebihiBalik, eB);
          addM(rv.melebihi, eT);
          addM(rv.melebihiByLevel[l], eT);

          addM(rv.h.masukNaik, mN);
          addM(rv.h.masukBalik, mB);
          addM(rv.h.masuk, mT);
          addM(rv.h.masukByLevel[l], mT);
          addM(rv.h.melebihiNaik, eN);
          addM(rv.h.melebihiBalik, eB);
          addM(rv.h.melebihi, eT);
          addM(rv.h.melebihiByLevel[l], eT);
        }
      });

      for (let l = 4; l >= 1; l--) {
        const lm = levelMeta[l];
        const tertampung = z(), melebihi = z();
        lm.eligible.forEach((p) => {
          const rv = recvMap.get(p.h.code);
          addM(tertampung, rv.masukByLevel[l]);
          addM(melebihi, rv.melebihiByLevel[l]);
        });
        const tidak = addM(addM(z(), lm.tanpa), melebihi);
        const dapat = addM(addM(z(), lm.sesuai), tertampung);
        const beta = lm.rujuk.cases > 0 ? Math.min(1, Math.max(0, tertampung.cases / lm.rujuk.cases)) : 1;
        for (const pi of [0, 1]) {
          const pr = lm.ptdRujuk[pi];
          if (pr.cases > 0) {
            addM(ptdSimArr[pi].tertampung, scaleM(pr, beta));
            addM(ptdSimArr[pi].melebihi, scaleM(pr, 1 - beta));
          }
        }
        sim[l] = {
          demand: lv[l],
          sesuai: lm.sesuai,
          mismatch: lm.mismatch,
          mismatchBy: lm.mismatchBy,
          eligibleCount: lm.eligibleCount,
          eligibleNames: lm.eligible.map((p) => p.h.name),
          eligibleList: lm.eligible.map((p) => ({ code: p.h.code, name: p.h.name, cls: p.h.cls, comp: p.comp, existing: p.m.total.cases })),
          eligibleExisting: lm.eligibleExisting,
          perRsCases: lm.eligibleCount ? lm.rujuk.cases / lm.eligibleCount : 0,
          perRsIdrg: lm.eligibleCount ? lm.rujuk.idrg / lm.eligibleCount : 0,
          perRsTertampungCases: lm.eligibleCount ? tertampung.cases / lm.eligibleCount : 0,
          perRsTertampungIdrg: lm.eligibleCount ? tertampung.idrg / lm.eligibleCount : 0,
          perRsMelebihiCases: lm.eligibleCount ? melebihi.cases / lm.eligibleCount : 0,
          loadRatio: lm.eligibleExisting > 0 ? lm.rujuk.cases / lm.eligibleExisting : null,
          rujukNaik: lm.rujukNaik,
          rujukBalik: lm.rujukBalik,
          rujuk: lm.rujuk,
          tertampung,
          melebihi,
          tanpa: lm.tanpa,
          dapat,
          tidak,
        };
      }

      const sum = (key) => LEVELS.reduce((a, l) => addM(a, sim[l][key]), z());
      const summary = {
        sesuai: sum("sesuai"), mismatch: sum("mismatch"),
        rujukNaik: sum("rujukNaik"), rujukBalik: sum("rujukBalik"),
        rujuk: sum("rujuk"), tertampung: sum("tertampung"),
        melebihi: sum("melebihi"), tanpa: sum("tanpa"),
        dapat: sum("dapat"), tidak: sum("tidak"),
      };

      const capacity = [...recvMap.values()].filter((rv) => rv.rawMasuk.cases > 0 || rv.masuk.cases > 0).map((rv) => ({
        code: rv.h.code, name: rv.h.name, cls: rv.h.cls, comp: rv.comp,
        existing: rv.existing, existingIna: rv.existingIna, existingIdrg: rv.existingIdrg,
        sesuai: rv.sesuai.cases,
        maxPasca: Number.isFinite(rv.maxPascaCases) ? rv.maxPascaCases : null,
        room: Number.isFinite(rv.roomCases) ? rv.roomCases : null,
        rawMasuk: rv.rawMasuk.cases, rawMasukIna: rv.rawMasuk.ina, rawMasukIdrg: rv.rawMasuk.idrg,
        masukNaik: rv.masukNaik.cases, masukBalik: rv.masukBalik.cases,
        masuk: rv.masuk.cases, masukIna: rv.masuk.ina, masukIdrg: rv.masuk.idrg,
        masukByLevel: rv.masukByLevel,
        melebihi: rv.melebihi.cases, melebihiIna: rv.melebihi.ina, melebihiIdrg: rv.melebihi.idrg,
        absorbed: rv.masuk.cases,
        absorbedByLevel: [0, rv.masukByLevel[1].cases, rv.masukByLevel[2].cases, rv.masukByLevel[3].cases, rv.masukByLevel[4].cases],
        pasca: rv.sesuai.cases + rv.masuk.cases,
        pascaIdrg: rv.sesuai.idrg + rv.masuk.idrg,
        surgePct: rv.existing > 0 ? rv.masuk.cases / rv.existing : null,
        rawSurgePct: rv.existing > 0 ? rv.rawMasuk.cases / rv.existing : null,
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
      melebihi: agg("melebihi"), tanpa: agg("tanpa"),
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
      ptdSimArr[pi].tidak = addM(addM(z(), ptdSimArr[pi].tanpa), ptdSimArr[pi].melebihi);
      ptdSimArr[pi].pasca = addM(addM(z(), ptdSimArr[pi].sesuai), ptdSimArr[pi].tertampung);
    }
    const ptdSim = { rj: ptdSimArr[0], ri: ptdSimArr[1] };

    surgeRows.sort((a, b) => b.rawMasuk - a.rawMasuk || b.masuk - a.masuk);
    const rsImpact = hospitals.map((h) => ({
      code: h.code, name: h.name, cls: h.cls, jenis: h.jenis,
      owner: h.owner, ownerLabel: h.ownerLabel, jenisGroup: h.jenisGroup,
      maxComp: h.maxComp,
      existing: h.all, sesuai: h.sesuai,
      keluarNaik: h.keluarNaik, keluarBalik: h.keluarBalik,
      keluarRujuk: h.keluarRujuk, keluarLokus: h.keluarLokus, keluar: h.keluar,
      rawMasuk: h.rawMasuk,
      masukNaik: h.masukNaik, masukBalik: h.masukBalik, masuk: h.masuk, masukByLevel: h.masukByLevel,
      melebihiNaik: h.melebihiNaik, melebihiBalik: h.melebihiBalik, melebihi: h.melebihi,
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
      const rawMas = sumH((h) => h.rawMasuk);
      const mas = sumH((h) => h.masuk);
      const mel = sumH((h) => h.melebihi);
      const pas = sumH((h) => h.pasca);
      return {
        rsCount: list.length, existing: ex, sesuai: ses,
        keluarNaik: kn, keluarBalik: kb, keluarLokus: kl, keluar: kel,
        rawMasuk: rawMas, masuk: mas, melebihi: mel, pasca: pas, net: subM(pas, ex),
      };
    };

    const strataSummary = [1, 2, 3, 4, 0].map((lv) => ({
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
      locus, capPct, capLabel: capLabel(capPct), hospitals: hospitals.sort((a, b) => b.all.cases - a.all.cases), classCounts,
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
        melebihiCases: s.summary.melebihi.cases,
        totalKeluarCases: s.summary.tidak.cases,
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
        rawMasuk: sumI((x) => x.rawMasuk),
        masuk: sumI((x) => x.masuk),
        melebihi: sumI((x) => x.melebihi),
        pasca: pas,
        net: subM(pas, ex),
      };
    });
  }

  function computeAll(data, opts = {}) {
    const scenario = opts.scenario || "baseline";
    const capPct = parseCapPct(opts.capPct);
    const loci = data.loci.map((l) => {
      if (scenario === "baseline") {
        const r = computeLocus(data, l.id, { capPct });
        r.whatIfMeta = { scenario, targetRs: null, supportRs: null, upgrades: [] };
        return r;
      }
      const baseLocus = opts.baseById?.[l.id] || computeLocus(data, l.id, { capPct });
      const meta = buildWhatIfOverrides(data, baseLocus, scenario);
      const r = computeLocus(data, l.id, { compOverrides: meta.overrides, capPct });
      r.whatIfMeta = { scenario, targetRs: meta.targetRs, supportRs: meta.supportRs, upgrades: meta.upgrades };
      return r;
    });
    const sum = (fn) => loci.reduce((a, r) => addM(a, fn(r)), z());
    const sesuai = sum((r) => r.summary.sesuai);
    const rujukNaik = sum((r) => r.summary.rujukNaik);
    const rujukBalik = sum((r) => r.summary.rujukBalik);
    const rujuk = sum((r) => r.summary.rujuk);
    const tertampung = sum((r) => r.summary.tertampung);
    const melebihi = sum((r) => r.summary.melebihi);
    const tanpa = sum((r) => r.summary.tanpa);
    const tidak = addM(addM(z(), tanpa), melebihi);
    const pasca = addM(addM(z(), sesuai), tertampung);
    const sumPtd = (pk) => ({
      existing: sum((r) => r.ptdSim[pk].existing),
      sesuai: sum((r) => r.ptdSim[pk].sesuai),
      rujukNaik: sum((r) => r.ptdSim[pk].rujukNaik),
      rujukBalik: sum((r) => r.ptdSim[pk].rujukBalik),
      rujuk: sum((r) => r.ptdSim[pk].rujuk),
      tertampung: sum((r) => r.ptdSim[pk].tertampung),
      melebihi: sum((r) => r.ptdSim[pk].melebihi),
      tanpa: sum((r) => r.ptdSim[pk].tanpa),
      tidak: sum((r) => r.ptdSim[pk].tidak),
      pasca: sum((r) => r.ptdSim[pk].pasca),
    });
    return {
      loci,
      scenario,
      scenarioLabel: WHATIF_SCENARIOS[scenario] || WHATIF_SCENARIOS.baseline,
      capPct,
      capLabel: capLabel(capPct),
      totals: sum((r) => r.totals), mapped: sum((r) => r.mapped), unmapped: sum((r) => r.unmapped),
      sesuai, rujukNaik, rujukBalik, rujuk, tertampung, melebihi, tanpa,
      dapat: pasca, tidak, pasca,
      ptdSim: { ri: sumPtd("ri"), rj: sumPtd("rj") },
      ownerSummary: aggregateGroupList(loci, "ownerSummary", ["P", "S"]),
      jenisSummary: aggregateGroupList(loci, "jenisSummary", JENIS_GROUPS),
      byLevel: [null, 1, 2, 3, 4].map((l) => (l ? sum((r) => r.byLevel[l]) : null)),
      rsCount: loci.reduce((a, r) => a + r.hospitals.length, 0),
    };
  }

  function computeWhatIfComparison(data, opts = {}) {
    const capPct = parseCapPct(opts.capPct);
    const activeScenario = opts.scenario || "baseline";
    const base = computeAll(data, { scenario: "baseline", capPct });
    const baseById = Object.fromEntries(base.loci.map((r) => [r.locus.id, r]));
    const top3 = computeAll(data, { scenario: "top_rs_top3", baseById, capPct });
    const allGap = computeAll(data, { scenario: "top_rs_gap", baseById, capPct });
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
    const byCap = {
      cap15: computeAll(data, { scenario: activeScenario, capPct: 0.15 }),
      cap20: computeAll(data, { scenario: activeScenario, capPct: 0.20 }),
      uncapped: computeAll(data, { scenario: activeScenario, capPct: null }),
    };
    return { base, top3, allGap, byLocus, byCap, capPct };
  }

  const api = {
    LEVEL_NAMES, LEVELS, PRIMARY_REFERRAL_RS, OWNER_LABELS, JENIS_GROUPS, WHATIF_SCENARIOS, CAPACITY_OPTIONS,
    canServe, jenisGroup, ownerLabel, parseCapPct, capLabel,
    computeLocus, buildWhatIfOverrides, computeAll, computeWhatIfComparison,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.PilotingCore = api;
})(typeof window !== "undefined" ? window : globalThis);
