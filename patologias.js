/* Diagnóstico de patologia por foto: a pessoa fotografa a manifestação e o Claude (função ler-documento)
   devolve hipóteses com causas, gravidade, ensaios, reparo e normas. Gera texto e PDF para o laudo.
   Aberto pela tela inicial (app.js, view "patologias"). Histórico só no navegador (localStorage). */
(function () {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const KEY = "patologias-hist-v1";
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch (e) { return []; } };
  const save = h => { try { localStorage.setItem(KEY, JSON.stringify(h.slice(0, 12))); } catch (e) {} };

  const CSS = `
  .pat-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);gap:18px;align-items:start}
  @media(max-width:860px){.pat-grid{grid-template-columns:minmax(0,1fr)}}
  .pat-panel{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:18px;box-shadow:var(--sh,none)}
  .pat-drop{display:grid;place-items:center;text-align:center;aspect-ratio:4/3;border:2px dashed var(--line);border-radius:12px;background:var(--bg);overflow:hidden;position:relative}
  .pat-drop img{width:100%;height:100%;object-fit:contain;background:#000}
  .pat-drop .ph{padding:20px;color:var(--muted)}
  .pat-drop .ph svg{width:56px;height:56px;color:var(--accent)}
  .pat-drop.over{border-color:var(--accent)}
  .pat-row{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px}
  .pat-row[hidden]{display:none}
  .pat-row button,.pat-row .btn{min-height:44px;display:inline-flex;align-items:center}
  .pat-row .btn.primary{background:var(--accent);border-color:var(--accent);color:var(--panel)}
  .pat-row .btn input{position:absolute;width:1px;height:1px;opacity:0}
  .pat-row .btn{position:relative}
  .pat-row .btn:focus-within{outline:2px solid var(--accent);outline-offset:2px}
  .pat-two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;margin-top:14px}
  @media(max-width:480px){.pat-two{grid-template-columns:minmax(0,1fr)}}
  .pat-note{font-size:13px;color:var(--muted);margin:12px 0 0}
  .pat-st{margin-top:12px;font-weight:600;min-height:1.4em}
  .pat-st.err{color:var(--bad)}
  .pat-sum{font-size:16px;margin:0 0 12px}
  .pat-hyp{border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin-top:12px;border-left:6px solid var(--warn)}
  .pat-hyp.alta{border-left-color:var(--bad)}.pat-hyp.baixa{border-left-color:var(--ok)}
  .pat-hyp h4{font-family:var(--display);font-size:21px;margin:0;line-height:1.1}
  .pat-tags{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
  .pat-tag{font-size:13px;font-weight:600;padding:3px 9px;border-radius:99px;background:var(--idle-bg);color:var(--ink)}
  .pat-tag.risco{background:var(--bad);color:#fff}
  .pat-bar{height:8px;border-radius:9px;background:var(--idle-bg);overflow:hidden;margin:6px 0 4px}
  .pat-bar i{display:block;height:100%;background:var(--accent)}
  .pat-hyp dl{margin:8px 0 0;display:grid;gap:6px}
  .pat-hyp dt{font-weight:600;font-size:13px;color:var(--muted)}
  .pat-hyp dd{margin:0}
  .pat-hyp ul,.pat-panel ul{margin:2px 0 0;padding-left:20px}
  .pat-rec{background:var(--warn-bg);border-radius:12px;padding:12px 14px;margin-top:14px}
  .pat-hist{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;margin-top:12px}
  .pat-hist button{display:block;padding:0;text-align:left;overflow:hidden;font-weight:500;font-size:13px}
  .pat-hist img{width:100%;aspect-ratio:4/3;object-fit:cover;display:block}
  .pat-hist span{display:block;padding:7px 9px}
  @media(prefers-reduced-motion:no-preference){.pat-spin{animation:patsp 1s linear infinite}}
  @keyframes patsp{to{transform:rotate(360deg)}}`;

  const OPC = {
    elem: ["Viga", "Pilar", "Laje", "Parede / alvenaria", "Fachada / revestimento", "Piso", "Cobertura / telhado", "Fundação / baldrame", "Reservatório", "Esquadria", "Pavimento / calçada"],
    amb: ["Interno seco", "Interno úmido (banheiro, cozinha)", "Externo", "Enterrado / contato com solo", "Exposto a água constante"],
    idade: ["Em execução", "Até 1 ano", "1 a 5 anos", "5 a 20 anos", "Mais de 20 anos"],
    sist: ["Concreto armado + alvenaria", "Alvenaria estrutural", "Estrutura metálica", "Madeira", "Pré-moldado"]
  };
  const sel = (id, rot, vazio) => `<label class="f">${rot}<select id="pat-${id}"><option value="">${vazio}</option>${OPC[id].map(o => `<option>${esc(o)}</option>`).join("")}</select></label>`;
  const PH = `<div class="ph"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 7h3l2-3h6l2 3h3v13H4z"/><circle cx="12" cy="13" r="4"/></svg>
    <div><b>Tire uma foto ou envie uma imagem</b><br>No celular, “Tirar foto” abre a câmera.</div></div>`;

  const PROMPT = c => `Você é engenheiro civil especialista em patologia das construções e inspeção predial no Brasil.
Analise a FOTO anexada e liste as possíveis patologias visíveis. Seja técnico, use terminologia brasileira e cite normas ABNT pertinentes (ex.: NBR 6118, NBR 15575, NBR 9575, NBR 13749, NBR 16747, NBR 5674, NBR 14931) quando fizer sentido.
Contexto informado pelo usuário (pode estar vazio): ${JSON.stringify(c)}
Se a imagem não mostrar uma construção, diga isso no resumo e devolva "hipoteses": [].
Responda SOMENTE com JSON válido neste formato:
{
 "resumo": "1-2 frases do que se vê na foto",
 "elemento_identificado": "ex.: viga de concreto armado",
 "hipoteses": [
  {
   "nome": "nome da patologia",
   "probabilidade": 0-100,
   "gravidade": "baixa" | "média" | "alta" | "crítica",
   "sinais_observados": ["o que na foto indica isso"],
   "causas_provaveis": ["..."],
   "ensaios_ou_verificacoes": ["ex.: fissurômetro, pacometria, profundidade de carbonatação com fenolftaleína, esclerometria, umidímetro"],
   "terapia_reparo": ["passos de reparo recomendados"],
   "normas": ["NBR ..."]
  }
 ],
 "urgencia": "monitorar" | "corrigir em breve" | "intervir imediatamente",
 "risco_estrutural": true | false,
 "recomendacao_geral": "texto curto",
 "fotos_adicionais_sugeridas": ["que fotos/medidas ajudariam a confirmar"]
}
Ordene as hipóteses da mais para a menos provável, de 1 a 5 hipóteses. Não invente medidas que a foto não mostra.`;

  function shrink(file, max, q) {
    return new Promise((res, rej) => {
      const u = URL.createObjectURL(file), im = new Image();
      im.onload = () => {
        const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
        c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
        c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
        c.toBlob(b => b ? res({ blob: b, url: c.toDataURL("image/jpeg", q) }) : rej(new Error("img")), "image/jpeg", q);
      };
      im.onerror = () => { URL.revokeObjectURL(u); rej(new Error("img")); };
      im.src = u;
    });
  }

  function montar(raiz, caps) {
    const S = () => caps.sample || null, D = () => caps.downloads || null;
    let img = null, thumb = null, photo = null, cur = null, busy = false;
    if (!document.getElementById("pat-css")) { const s = document.createElement("style"); s.id = "pat-css"; s.textContent = CSS; document.head.appendChild(s); }
    raiz.innerHTML = `<div class="pat-grid">
      <section class="pat-panel" aria-label="Foto e contexto">
        <div class="pat-drop" id="pat-drop">${PH}</div>
        <div class="pat-row">
          <label class="btn primary">Tirar foto<input type="file" id="pat-cam" accept="image/*" capture="environment"></label>
          <label class="btn">Galeria / arquivo<input type="file" id="pat-gal" accept="image/*"></label>
        </div>
        <div class="pat-two">
          <label class="f">Obra / local<input type="text" id="pat-obra" placeholder="Ex.: Escola Municipal, bloco B"></label>
          <label class="f">Responsável técnico<input type="text" id="pat-resp" placeholder="Nome e CREA/CAU"></label>
          ${sel("elem", "Elemento", "Não informado")}${sel("amb", "Ambiente", "Não informado")}${sel("idade", "Idade da obra", "Não informada")}${sel("sist", "Sistema construtivo", "Não informado")}
        </div>
        <label class="f" style="margin-top:12px">O que você observou (opcional)<textarea id="pat-obs" placeholder="Ex.: fissura inclinada a 45° perto da janela, apareceu após a chuva, abertura ~1 mm, cresce com o tempo…"></textarea></label>
        <div class="pat-row"><button class="primary" id="pat-go" disabled>Analisar patologias</button><button id="pat-clr">Limpar</button></div>
        <div class="pat-st" id="pat-st" role="status"></div>
        <p class="pat-note">A foto é reduzida no aparelho antes do envio. A análise é uma triagem visual por IA: não substitui vistoria, ensaios e laudo de profissional habilitado.</p>
      </section>
      <section class="pat-panel" aria-label="Resultado">
        <h2 style="margin-bottom:8px">Diagnóstico preliminar</h2>
        <div id="pat-out"><div class="empty">Envie uma foto para ver as hipóteses de patologia aqui.</div></div>
        <div class="pat-row" id="pat-acts" hidden><button class="primary" id="pat-pdf">Gerar PDF do relatório</button><button id="pat-copy">Copiar texto para o laudo</button><button id="pat-dl">Baixar .txt</button></div>
      </section>
    </div>
    <section style="margin-top:28px" aria-label="Histórico">
      <h2>Análises anteriores</h2>
      <p class="pat-note" style="margin:0">Ficam salvas só neste aparelho.</p>
      <div class="pat-hist" id="pat-hist"></div>
    </section>`;
    const $ = i => raiz.querySelector("#pat-" + i);
    const st = (t, err) => { $("st").textContent = t; $("st").className = "pat-st" + (err ? " err" : ""); };

    async function pick(f) {
      if (!f) return;
      if (!/^image\//.test(f.type) && !/\.(jpe?g|png|webp|heic)$/i.test(f.name)) { st("Escolha um arquivo de imagem.", true); return; }
      st("Preparando foto…");
      try {
        const big = await shrink(f, 1600, .85); img = big.blob; photo = big.url;
        thumb = (await shrink(f, 320, .6)).url;
        $("drop").innerHTML = ""; const el = new Image(); el.alt = "Foto selecionada"; el.src = big.url; $("drop").append(el);
        $("go").disabled = !S() || busy; st(S() ? "Foto pronta. Toque em “Analisar patologias”." : "Foto pronta, mas a análise por IA não está disponível agora. Recarregue a página.", !S());
      } catch (e) { st("Não consegui abrir essa imagem. Tente JPG ou PNG.", true); }
    }
    $("cam").addEventListener("change", e => pick(e.target.files[0]));
    $("gal").addEventListener("change", e => pick(e.target.files[0]));
    const d = $("drop");
    d.addEventListener("dragover", e => { e.preventDefault(); d.classList.add("over"); });
    d.addEventListener("dragleave", () => d.classList.remove("over"));
    d.addEventListener("drop", e => { e.preventDefault(); d.classList.remove("over"); pick(e.dataTransfer.files[0]); });

    const ctx = () => ({ obra: $("obra").value.trim(), responsavel: $("resp").value.trim(), elemento: $("elem").value, ambiente: $("amb").value, idade: $("idade").value, sistema: $("sist").value, observacoes: $("obs").value.trim() });
    const gcls = g => /cr[ií]t|alta/i.test(g) ? "alta" : /baixa/i.test(g) ? "baixa" : "";
    const li = a => Array.isArray(a) && a.length ? "<ul>" + a.map(x => "<li>" + esc(x) + "</li>").join("") + "</ul>" : "<span>—</span>";

    function render(r) {
      cur = r; const h = Array.isArray(r.hipoteses) ? r.hipoteses : [];
      let s = `<p class="pat-sum">${esc(r.resumo)}</p>`;
      if (r.elemento_identificado || r.urgencia) s += `<div class="pat-tags">${r.elemento_identificado ? `<span class="pat-tag">Elemento: ${esc(r.elemento_identificado)}</span>` : ""}${r.urgencia ? `<span class="pat-tag">Urgência: ${esc(r.urgencia)}</span>` : ""}${r.risco_estrutural ? `<span class="pat-tag risco">Possível risco estrutural</span>` : ""}</div>`;
      if (!h.length) s += `<div class="empty">Nenhuma patologia identificada na foto.</div>`;
      s += h.map(x => {
        const p = Math.max(0, Math.min(100, Number(x.probabilidade) || 0));
        return `<article class="pat-hyp ${gcls(x.gravidade)}"><h4>${esc(x.nome)}</h4>
          <div class="pat-tags"><span class="pat-tag">Probabilidade ${p}%</span><span class="pat-tag">Gravidade ${esc(x.gravidade)}</span></div>
          <div class="pat-bar" aria-hidden="true"><i style="width:${p}%"></i></div>
          <dl><dt>Sinais na foto</dt><dd>${li(x.sinais_observados)}</dd><dt>Causas prováveis</dt><dd>${li(x.causas_provaveis)}</dd>
          <dt>Ensaios / verificações</dt><dd>${li(x.ensaios_ou_verificacoes)}</dd><dt>Terapia / reparo</dt><dd>${li(x.terapia_reparo)}</dd>
          ${Array.isArray(x.normas) && x.normas.length ? `<dt>Normas</dt><dd>${esc(x.normas.join(", "))}</dd>` : ""}</dl></article>`;
      }).join("");
      if (r.recomendacao_geral) s += `<div class="pat-rec"><b>Recomendação:</b> ${esc(r.recomendacao_geral)}</div>`;
      if (Array.isArray(r.fotos_adicionais_sugeridas) && r.fotos_adicionais_sugeridas.length) s += `<p style="margin:14px 0 4px;font-weight:600">Para confirmar, registre também:</p>${li(r.fotos_adicionais_sugeridas)}`;
      $("out").innerHTML = s; $("acts").hidden = false; $("pdf").hidden = $("dl").hidden = !D();
    }

    function asText(r) {
      const c = r._ctx || {}, L = [];
      L.push("DIAGNÓSTICO PRELIMINAR DE PATOLOGIA (triagem visual por IA)", "Data: " + (r._data || ""));
      [["Obra/local", c.obra], ["Responsável técnico", c.responsavel], ["Elemento", c.elemento], ["Ambiente", c.ambiente], ["Idade", c.idade], ["Sistema", c.sistema], ["Observações", c.observacoes]].filter(x => x[1]).forEach(x => L.push(x[0] + ": " + x[1]));
      L.push("", "Descrição: " + (r.resumo || ""));
      if (r.elemento_identificado) L.push("Elemento identificado: " + r.elemento_identificado);
      if (r.urgencia) L.push("Urgência: " + r.urgencia + (r.risco_estrutural ? " (possível risco estrutural)" : ""));
      (r.hipoteses || []).forEach((x, i) => {
        L.push("", `${i + 1}. ${x.nome} | probabilidade ${x.probabilidade}% | gravidade ${x.gravidade}`);
        const sec = (t, a) => { if (Array.isArray(a) && a.length) { L.push("   " + t + ":"); a.forEach(y => L.push("   - " + y)); } };
        sec("Sinais observados", x.sinais_observados); sec("Causas prováveis", x.causas_provaveis); sec("Ensaios/verificações", x.ensaios_ou_verificacoes); sec("Terapia/reparo", x.terapia_reparo);
        if (Array.isArray(x.normas) && x.normas.length) L.push("   Normas: " + x.normas.join(", "));
      });
      if (r.recomendacao_geral) L.push("", "Recomendação: " + r.recomendacao_geral);
      L.push("", "Observação: análise preliminar baseada apenas em imagem; requer vistoria in loco e responsável técnico.");
      return L.join("\n");
    }

    const ERROS = {
      rate_limited: "Muitas análises seguidas. Espere alguns minutos e tente de novo.",
      not_granted: "Seu usuário não tem permissão para a análise por IA (só administrador e editor).",
      funcao_login: "Sua sessão expirou. Saia e entre de novo no site.",
      funcao_ausente: "A função de IA do Supabase (ler-documento) não respondeu. Confira se ela está publicada.",
      sampling_disabled: "Falta configurar a chave da API do Claude no Supabase.",
      invalid_json: "A resposta da IA veio num formato inesperado. Tente de novo.",
      image_rejected: "A imagem não foi aceita. Tente outra foto em JPG ou PNG."
    };
    $("go").addEventListener("click", async () => {
      const sample = S(); if (!img || !sample || busy) return;
      busy = true; $("go").disabled = true;
      $("out").innerHTML = `<div class="empty"><svg class="pat-spin" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9"/></svg><br>Analisando a foto…</div>`;
      st("Analisando… pode levar até um minuto.");
      const c = ctx();
      try {
        const r = await sample.json(PROMPT(c), { images: [img], modelTier: "complex" });
        if (!r || typeof r !== "object" || Array.isArray(r)) throw { code: "invalid_json" };
        const n = new Date(); r._ctx = c; r._data = n.toLocaleDateString("pt-BR") + " " + n.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
        render(r); st("Análise concluída.");
        const hist = load(); hist.unshift({ t: r._data, thumb, r }); save(hist); drawHist();
      } catch (e) {
        const m = ERROS[e && e.code] || "Não foi possível analisar agora. Tente novamente.";
        st(m, true); $("out").innerHTML = `<div class="empty">${esc(m)}</div>`;
      } finally { busy = false; $("go").disabled = !img || !S(); }
    });

    $("clr").addEventListener("click", () => {
      img = thumb = photo = null; $("drop").innerHTML = PH; $("cam").value = ""; $("gal").value = ""; $("go").disabled = true; st("");
    });
    $("copy").addEventListener("click", async () => { if (!cur) return; try { await navigator.clipboard.writeText(asText(cur)); st("Texto copiado. Cole no seu laudo."); } catch (e) { st("Não foi possível copiar.", true); } });
    $("dl").addEventListener("click", async () => { if (!cur || !D()) return; try { await D().save({ filename: "diagnostico-patologia.txt", data: asText(cur) }); st("Arquivo salvo."); } catch (e) { st("Download cancelado.", true); } });

    /* ---------- PDF (jsPDF; fonte helvetica só aceita Latin-1) ---------- */
    const JSPDF = ["https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js", "https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js"];
    const loadScript = u => new Promise((res, rej) => { const s = document.createElement("script"); s.src = u; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
    async function libPDF() {
      if (window.jspdf) return window.jspdf;
      for (const u of JSPDF) { try { await loadScript(u); if (window.jspdf) return window.jspdf; } catch (e) {} }
      throw new Error("jspdf");
    }
    const lat = t => String(t ?? "").replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2013\u2014]/g, "-").replace(/\u2026/g, "...").replace(/\u2192/g, "->").replace(/\u2265/g, ">=").replace(/\u2264/g, "<=").replace(/[^\x00-\xFF]/g, "");
    const imgSize = u => new Promise(res => { const i = new Image(); i.onload = () => res([i.naturalWidth, i.naturalHeight]); i.onerror = () => res(null); i.src = u; });
    async function buildPDF(r, foto) {
      const { jsPDF } = await libPDF(); const doc = new jsPDF({ unit: "mm", format: "a4" });
      const W = 210, M = 16, CW = W - 2 * M, BOT = 280; let y = 0; const c = r._ctx || {};
      const ACC = [29, 95, 166], INK = [27, 36, 48], MUT = [92, 102, 114];
      const foot = () => { const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...MUT); doc.text(lat("Diagnóstico preliminar por triagem visual com IA. Não substitui vistoria in loco, ensaios e laudo de profissional habilitado (ART/RRT)."), M, 290); doc.text(i + "/" + n, W - M, 290, { align: "right" }); } };
      const need = h => { if (y + h > BOT) { doc.addPage(); y = M; } };
      const txt = (t, { size = 10, bold = false, color = INK, ind = 0, gap = 1.2 } = {}) => { doc.setFont("helvetica", bold ? "bold" : "normal"); doc.setFontSize(size); doc.setTextColor(...color); const lh = size * .42; for (const l of doc.splitTextToSize(lat(t), CW - ind)) { need(lh); doc.text(l, M + ind, y + lh * .8); y += lh; } y += gap; };
      const list = (t, a) => { if (!Array.isArray(a) || !a.length) return; txt(t, { size: 9.5, bold: true, color: MUT, ind: 4, gap: .4 }); a.forEach(x => txt("- " + x, { size: 9.5, ind: 7, gap: .3 })); y += 1; };
      doc.setFillColor(15, 61, 110); doc.rect(0, 0, W, 30, "F"); doc.setFillColor(...ACC); doc.rect(0, 30, W, 2, "F");
      doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(17); doc.text(lat("Relatório de diagnóstico preliminar de patologia"), M, 15);
      doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.text(lat("Emitido em " + (r._data || "")), M, 23); y = 40;
      const info = [["Obra / local", c.obra], ["Responsável técnico", c.responsavel], ["Elemento informado", c.elemento], ["Elemento identificado", r.elemento_identificado], ["Ambiente", c.ambiente], ["Idade da obra", c.idade], ["Sistema construtivo", c.sistema]].filter(x => x[1]);
      if (foto) { const sz = await imgSize(foto); if (sz) { let w = CW, h = w * sz[1] / sz[0]; if (h > 95) { h = 95; w = h * sz[0] / sz[1]; } try { doc.addImage(foto, "JPEG", M + (CW - w) / 2, y, w, h); y += h + 3; txt("Foto 1 - Registro da manifestação patológica", { size: 8.5, color: MUT, gap: 3 }); } catch (e) {} } }
      if (info.length) { txt("Identificação", { size: 13, bold: true, gap: 1.5 }); info.forEach(([k, v]) => txt(k + ": " + v, { gap: .6 })); y += 3; }
      if (c.observacoes) { txt("Observações de campo", { size: 13, bold: true, gap: 1.5 }); txt(c.observacoes, { gap: 3 }); }
      txt("Descrição", { size: 13, bold: true, gap: 1.5 }); txt(r.resumo || "-", { gap: 2 });
      if (r.urgencia) txt("Urgência: " + r.urgencia + (r.risco_estrutural ? "  |  POSSÍVEL RISCO ESTRUTURAL" : ""), { bold: true, color: r.risco_estrutural ? [179, 38, 30] : INK, gap: 4 });
      const h = r.hipoteses || [];
      txt("Hipóteses de patologia", { size: 13, bold: true, gap: 2 });
      if (!h.length) txt("Nenhuma patologia identificada na foto.");
      h.forEach((x, i) => {
        need(20); const p = Math.max(0, Math.min(100, Number(x.probabilidade) || 0));
        doc.setFillColor(...ACC); doc.rect(M, y, 1.4, 7, "F");
        txt(`${i + 1}. ${x.nome}`, { size: 11.5, bold: true, ind: 4, gap: .6 });
        txt(`Probabilidade ${p}%  |  Gravidade ${x.gravidade || "-"}`, { size: 9.5, color: MUT, ind: 4, gap: 1 });
        doc.setFillColor(230, 228, 222); doc.rect(M + 4, y, 60, 1.8, "F"); doc.setFillColor(...ACC); doc.rect(M + 4, y, 60 * p / 100, 1.8, "F"); y += 4;
        list("Sinais observados", x.sinais_observados); list("Causas prováveis", x.causas_provaveis); list("Ensaios / verificações", x.ensaios_ou_verificacoes); list("Terapia / reparo", x.terapia_reparo);
        if (Array.isArray(x.normas) && x.normas.length) txt("Normas: " + x.normas.join(", "), { size: 9.5, ind: 4, gap: 1 }); y += 3;
      });
      if (r.recomendacao_geral) { txt("Recomendação geral", { size: 13, bold: true, gap: 1.5 }); txt(r.recomendacao_geral, { gap: 3 }); }
      if (Array.isArray(r.fotos_adicionais_sugeridas) && r.fotos_adicionais_sugeridas.length) { txt("Registros complementares sugeridos", { size: 13, bold: true, gap: 1.5 }); r.fotos_adicionais_sugeridas.forEach(x => txt("- " + x, { ind: 3, gap: .4 })); }
      if (c.responsavel) { y += 14; need(16); doc.setDrawColor(...MUT); doc.line(W / 2 - 40, y, W / 2 + 40, y); y += 2; txt(c.responsavel, { gap: 0, ind: CW / 2 - 40 }); }
      foot(); return doc.output("blob");
    }
    $("pdf").addEventListener("click", async () => {
      if (!cur || !D()) return; const b = $("pdf"); b.disabled = true; st("Gerando PDF…");
      try {
        const blob = await buildPDF(cur, photo);
        await D().save({ filename: "relatorio-patologia-" + (cur._data || "").replace(/[\/: ]+/g, "-").replace(/-+$/, "") + ".pdf", data: blob });
        st("PDF salvo.");
      } catch (e) { st("Não consegui gerar o PDF. Verifique a conexão e tente de novo.", true); }
      finally { b.disabled = false; }
    });

    function drawHist() {
      const h = load(), el = $("hist");
      if (!h.length) { el.innerHTML = `<p class="pat-note">Nenhuma análise ainda.</p>`; return; }
      el.innerHTML = h.map((x, i) => `<button data-pat-i="${i}">${x.thumb && /^data:image\/jpeg/.test(x.thumb) ? `<img alt="" src="${esc(x.thumb)}">` : ""}<span><b>${esc(x.r?.hipoteses?.[0]?.nome || "Sem patologia")}</b><br>${esc(x.t)}</span></button>`).join("");
    }
    $("hist").addEventListener("click", e => {
      const b = e.target.closest("button[data-pat-i]"); if (!b) return;
      const x = load()[+b.dataset.patI]; if (!x) return;
      render(x.r); photo = x.thumb || null;
      if (x.thumb) { $("drop").innerHTML = ""; const im = new Image(); im.alt = "Foto da análise"; im.src = x.thumb; $("drop").append(im); }
      raiz.scrollIntoView({ behavior: "smooth" });
    });
    drawHist();
  }

  window.PatologiasApp = { montar };
})();
