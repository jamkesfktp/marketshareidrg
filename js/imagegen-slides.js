(function () {
  let lastKey = "";
  let images = [];

  function slideText(page) {
    const copy = page.cloneNode(true);
    copy.querySelectorAll("svg, img, button, [data-pptx-technical], input, select").forEach(el => el.remove());
    copy.querySelectorAll("table").forEach(table => {
      const text = document.createElement("pre");
      text.textContent = Array.from(table.rows, row =>
        Array.from(row.cells, cell => cell.textContent.trim().replace(/\s+/g, " ")).join(" | ")
      ).join("\n");
      table.replaceWith(text);
    });
    copy.querySelectorAll("div, p, h1, h2, h3, article, section, span, strong, small, em").forEach(el => {
      el.appendChild(document.createTextNode(" "));
    });
    return copy.textContent.replace(/[ \t]+/g, " ").trim();
  }

  async function prepare(pages, target) {
    const contents = [
      "Cover. Title: Analisis Market Share iDRG. Hospital: " + target.name +
      ". Location: " + [target.city, target.province].filter(Boolean).join(", ") +
      ". Presenter: DR. Ahmad Irsan A. Moeis, S.E., M.E. Organization: Pusat Pembiayaan Kesehatan, Kementerian Kesehatan RI.",
      ...pages.slice(0, 4).map(slideText)
    ];
    if (contents.length !== 5 || contents.some(s => new TextEncoder().encode(s).length > 48000)) {
      throw new Error("Isi lima slide belum tersedia atau terlalu besar untuk ImageGen.");
    }
    const key = JSON.stringify(contents);
    if (key !== lastKey) { lastKey = key; images = []; }
    return new Promise(resolve => {
      const dialog = document.createElement("dialog");
      dialog.style.cssText = "width:min(1000px,94vw);max-height:90vh;overflow:auto;border:1px solid #a7d7cf;border-radius:16px;padding:22px;color:#153b42;background:white;z-index:100000;";
      dialog.innerHTML = `<h2 style="margin:0 0 8px">Slide ImageGen</h2>
        <p>Cover dan slide 1–4 dibuat utuh melalui OpenAI. Data agregat laporan dikirim ke layanan OpenAI dan penggunaan API dikenakan biaya. Periksa angka pada gambar sebelum ekspor.</p>
        <label style="display:block">Kode akses ImageGen <input type="password" autocomplete="off" class="ig-token" style="display:block;width:100%;padding:8px;margin:6px 0 12px"></label>
        <div class="ig-previews" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px"></div>
        <p class="ig-status" role="status"></p>
        <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">
          <button type="button" class="ig-cancel">Batal</button>
          <button type="button" class="ig-generate">Buat gambar</button>
          <button type="button" class="ig-export">Gunakan untuk PPTX</button>
        </div>`;
      document.body.appendChild(dialog);
      const token = dialog.querySelector(".ig-token");
      const status = dialog.querySelector(".ig-status");
      const generate = dialog.querySelector(".ig-generate");
      const accept = dialog.querySelector(".ig-export");
      const cancel = dialog.querySelector(".ig-cancel");
      let busy = false;
      function refresh() {
        const grid = dialog.querySelector(".ig-previews");
        grid.replaceChildren();
        images.forEach((src, i) => {
          if (!src) return;
          const img = document.createElement("img");
          img.src = src;
          img.alt = i === 0 ? "Cover" : "Slide " + i;
          img.style.cssText = "width:100%;aspect-ratio:16/9;object-fit:contain;border:1px solid #cbd5e1;border-radius:6px;";
          grid.appendChild(img);
        });
        accept.disabled = busy || !contents.every((_, i) => images[i]);
      }
      function finish(result) { dialog.close(); dialog.remove(); resolve(result); }
      dialog.addEventListener("cancel", e => { e.preventDefault(); if (!busy) finish(null); });
      cancel.onclick = () => { if (!busy) finish(null); };
      accept.onclick = () => { if (!accept.disabled) finish([...images]); };
      generate.onclick = async () => {
        if (!token.value.trim()) { status.textContent = "Masukkan kode akses ImageGen."; return; }
        busy = true; generate.disabled = cancel.disabled = true; refresh();
        try {
          for (let i = 0; i < contents.length; i++) {
            if (images[i]) continue;
            status.textContent = "Membuat " + (i ? "slide " + i : "cover") + "…";
            const response = await fetch("api/image-slide", {
              method: "POST",
              headers: { "Content-Type": "application/json", "X-ImageGen-Token": token.value.trim() },
              body: JSON.stringify({ slide: i, content: contents[i] })
            });
            const result = await response.json();
            if (!response.ok || !result.image) throw new Error(result.error || "Gagal membuat gambar.");
            images[i] = result.image;
            refresh();
          }
          status.textContent = "Periksa seluruh gambar, lalu gunakan untuk PPTX.";
        } catch (error) {
          status.textContent = error.message;
        } finally {
          busy = false; generate.disabled = cancel.disabled = false; refresh();
        }
      };
      refresh();
      dialog.showModal();
    });
  }
  window.MarketShareImageGen = { prepare };
})();
