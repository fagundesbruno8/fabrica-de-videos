"use strict";
/* Painel da Fábrica de Vídeos. Os dados vêm de pauta.js, gerado do Kanban por atualizar.py.
   Ideias e roteiros têm botões Aprovar · Revisar · Excluir: as escolhas ficam no navegador e seguem
   para o Kanban numa issue do GitHub (atualizar.py lê as issues do dono do repositório e aplica). */

const CANAIS = {
  arquivo:    { nome: "Arquivo Inexplicado", serie: "Dossiês Inexplicados · mistérios reais", cor: "var(--arquivo)", longo: "agenda" },
  multiverso: { nome: "Arquivo Multiverso",  serie: "HQ × Anime × Cinema",  cor: "var(--multiverso)", longo: "agenda" },
  genesis:    { nome: "Arquivo Gênesis",     serie: "Fichas · Bíblia × cinema × arqueologia",  cor: "var(--genesis)", longo: "agenda" },
  mitologico: { nome: "Arquivo Mitológico",  serie: "Mitos e deuses · nórdico, grego, egípcio, japonês", cor: "var(--mitologico)", longo: "agenda" },
  thearchive: { nome: "The Archive (EN)",    serie: "Inglês · the real story behind the legend", cor: "var(--thearchive)", longo: "agenda", inicio: "2027-01-04" },
};
const COLUNAS = [
  ["ideias", "Ideias", ["ideias"], "var(--fraco)"],
  ["roteiro", "Roteiro", ["roteiro"], "var(--multiverso)"],
  ["aprovado", "Aprovado · produzir", ["aprovado"], "var(--ok)"],
  ["producao", "Produção", ["assets", "narracao", "animacao", "render"], "var(--prog)"],
  ["revisao", "Revisão", ["revisao"], "var(--falta)"],
  ["agendado", "Pronto / agendado", ["agendado"], "var(--genesis)"],
  ["publicado", "No ar", ["publicado"], "var(--ok)"],
];
const NOME_ETAPA = Object.fromEntries(COLUNAS.flatMap(([, n, etapas]) => etapas.map(e => [e, n])));
const HORA_SHORT = "12:00", HORA_LONGO = "19:00";
const GENESIS_ANCORA = "2026-12-09";           // 1º longo do Gênesis no plano novo; depois, a cada 2 dias
const DIAS_AGENDA = 14;
const TZ = "America/Sao_Paulo";

const dados = window.PAUTA || { cards: [] };
// Agendado só vira "No ar" quando o horário passa (o painel é estático e pode ser gerado antes).
const quando = c => (c.date && c.date.length > 10 ? Date.parse(c.date) : NaN);
const etapaReal = c => {
  const st = c.stage || (c.status === "publicado" ? "publicado" : "ideias"), t = quando(c);
  if (st === "publicado" && t > Date.now()) return "agendado";
  if (st === "agendado" && c.url && t <= Date.now()) return "publicado";
  return st;
};
const cards = dados.cards.map(c => ({ ...c, stage: etapaReal(c),
  dia: c.date ? c.date.slice(0, 10) : null, hora: c.date && c.date.length > 10 ? c.date.slice(11, 16) : "" }));
const estado = { visao: location.hash === "#agenda" ? "agenda" : "quadro", canal: "", formato: "", busca: "" };

/* ---------- datas ---------- */
const fmtDia = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const hojeStr = fmtDia.format(new Date());
const num = s => Math.floor(Date.parse(s + "T00:00:00Z") / 864e5);   // nº do dia (UTC, sem fuso)
const maisDias = (s, n) => new Date((num(s) + n) * 864e5).toISOString().slice(0, 10);
const semana = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const diaSemana = s => new Date(s + "T12:00:00Z").getUTCDay();
const curto = s => `${semana[diaSemana(s)]}, ${s.slice(8, 10)}/${s.slice(5, 7)}`;
function prazo(c) {
  if (!c.dia) return null;
  const d = num(c.dia) - num(hojeStr);
  if (c.stage === "publicado") return { cls: "no-ar", txt: `no ar · ${curto(c.dia)}` };
  if (d < 0) return { cls: "prazo-atraso", txt: `atrasado · ${curto(c.dia)}` };
  if (d === 0) return { cls: "prazo-hoje", txt: `hoje${c.hora ? " " + c.hora : ""}` };
  if (d === 1) return { cls: "prazo-amanha", txt: `amanhã${c.hora ? " " + c.hora : ""}` };
  return { cls: "", txt: curto(c.dia) + (c.hora ? " " + c.hora : "") };
}

/* ---------- métricas públicas do YouTube (geradas por atualizar.py) ---------- */
const MET = dados.metricas || { canais: {}, videos: {} };
const idVideo = url => ((url || "").match(/(?:shorts\/|v=|youtu\.be\/)([\w-]{11})/) || [])[1];
const fmtNum = n => n == null ? "—" : n >= 1e6 ? (n / 1e6).toFixed(1).replace(".", ",") + " mi" : n >= 1e4 ? Math.round(n / 1e3) + " mil" : n.toLocaleString("pt-BR");
const metCard = c => MET.videos[idVideo(c.url)] || null;

/* ---------- utilidades ---------- */
const $ = id => document.getElementById(id);
function el(tag, attrs = {}, ...filhos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") n.className = v; else if (k === "style") n.style.cssText = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v);
  }
  for (const f of filhos.flat()) if (f != null) n.append(f instanceof Node ? f : document.createTextNode(f));
  return n;
}
const norm = s => (s || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const passaFiltro = c => (!estado.canal || c.channel === estado.canal) && (!estado.formato || c.format === estado.formato) &&
  (!estado.busca || norm(c.title + " " + (c.serie || "")).includes(norm(estado.busca)));
const ordemData = (a, b) => (a.date || "9999").localeCompare(b.date || "9999");

/* ---------- decisões: aprovar · revisar · excluir ---------- */
const REPO = "fagundesbruno8/fabrica-de-videos";
const CHAVE_DEC = "fabrica-decisoes-v1";
const ROTULO = { aprovar: "✅ Aprovar", revisar: "✏️ Revisar", excluir: "🗑 Excluir" };
const decidivel = c => c.stage === "ideias" || c.stage === "roteiro";
let decisoes = {};
try { decisoes = JSON.parse(localStorage.getItem(CHAVE_DEC) || "{}") || {}; } catch (e) { decisoes = {}; }
// some a decisão já aplicada: o cartão mudou de etapa, sumiu ou já mostra o pedido de revisão
for (const [id, d] of Object.entries(decisoes)) {
  const c = cards.find(x => x.id === id);
  if (!c || !decidivel(c) || (d.acao === "revisar" && c.revisar === d.nota)) delete decisoes[id];
}
const salvarDec = () => { try { localStorage.setItem(CHAVE_DEC, JSON.stringify(decisoes)); } catch (e) { /* navegador sem armazenamento */ } };
function marcar(c, acao, nota) {
  decisoes[c.id] = { acao, nota: nota || "", titulo: c.title, canal: c.channel, dia: c.dia, formato: c.format };
}
function decidir(c, acao) {
  const atual = decisoes[c.id];
  if (acao === "revisar") {
    const nota = prompt(`O que mudar em “${c.title}”?`, atual && atual.acao === "revisar" ? atual.nota : "");
    if (nota === null) return;
    if (nota.trim()) marcar(c, acao, nota.trim()); else delete decisoes[c.id];
  } else if (atual && atual.acao === acao) delete decisoes[c.id];   // clicar de novo desfaz
  else marcar(c, acao);
  salvarDec(); render();
  if ($("detalhe").open) detalhe(c);
}
function acoes(c, grande) {
  const d = decisoes[c.id];
  return el("div", { class: "acoes" + (grande ? " grande" : ""), role: "group", "aria-label": "Decisão" },
    ...Object.entries(ROTULO).map(([k, r]) => el("button", { class: "acao " + k, "aria-pressed": String(!!d && d.acao === k),
      onclick: e => { e.stopPropagation(); decidir(c, k); } }, r)));
}
function aprovarVisiveis(lista) {
  const novos = lista.filter(c => !decisoes[c.id]);
  if (!novos.length) return;
  if (!confirm(`Marcar ${novos.length} cartões desta coluna como aprovados? (os que já têm decisão ficam como estão)`)) return;
  novos.forEach(c => marcar(c, "aprovar")); salvarDec(); render();
}
function enviar() {
  const pend = Object.entries(decisoes).filter(([, d]) => !d.enviadoEm);
  const usar = pend.length ? pend : Object.entries(decisoes);
  if (!usar.length) return;
  const nomeCanal = k => (CANAIS[k] || {}).nome || k;
  const nota = d => d.nota ? `\n  > ${d.nota.replace(/\s+/g, " ")}` : "";
  const linha = d => `- **${ROTULO[d.acao]}** · ${nomeCanal(d.canal)} · ${d.formato === "Short" ? "Short" : "Longo"}${d.dia ? " · " + curto(d.dia) : ""} · ${d.titulo}${nota(d)}`;
  const maquina = `<!-- decisoes\n${JSON.stringify(usar.map(([id, d]) => ({ id: id.slice(0, 20), acao: d.acao, nota: d.nota || "" })))}\n-->`;
  const conta = k => usar.filter(([, d]) => d.acao === k).length;
  const titulo = `Decisões do painel · ${conta("aprovar")} aprovar · ${conta("revisar")} revisar · ${conta("excluir")} excluir`;
  const montar = corpo => `https://github.com/${REPO}/issues/new?labels=decisao&title=${encodeURIComponent(titulo)}&body=${encodeURIComponent(corpo)}`;
  let url = montar(`Decisões marcadas no painel da Fábrica. Clique em **Submit new issue** para enviar.\n\n${usar.map(([, d]) => linha(d)).join("\n")}\n\n${maquina}`);
  if (url.length > 7500)   // lista longa demais para o link: manda só os pedidos de revisão por extenso
    url = montar(`Decisões marcadas no painel da Fábrica. Clique em **Submit new issue** para enviar.\n\n${titulo}.\n\n${usar.filter(([, d]) => d.acao !== "aprovar").map(([, d]) => linha(d)).join("\n")}\n\n${maquina}`);
  window.open(url, "_blank", "noopener");
  const t = new Date().toISOString(); usar.forEach(([id]) => { decisoes[id].enviadoEm = t; }); salvarDec(); render();
}
function barra() {
  let b = $("barra-dec");
  if (!b) { b = el("div", { id: "barra-dec", class: "barra-dec", role: "region", "aria-label": "Decisões marcadas" }); document.body.append(b); }
  const lista = Object.values(decisoes), pend = lista.filter(d => !d.enviadoEm).length;
  b.hidden = !lista.length;
  if (!lista.length) return;
  const n = k => lista.filter(d => d.acao === k).length;
  b.replaceChildren(
    el("span", { class: "txt" }, el("b", {}, `${lista.length} decis${lista.length > 1 ? "ões" : "ão"}`),
      ` · ${n("aprovar")} aprovar · ${n("revisar")} revisar · ${n("excluir")} excluir`,
      pend < lista.length ? el("small", {}, ` · ${lista.length - pend} enviada${lista.length - pend > 1 ? "s" : ""}, aguardando o painel aplicar`) : null),
    el("button", { class: "enviar", onclick: enviar }, pend ? `Enviar ${pend} no GitHub ↗` : "Reenviar ↗"),
    el("button", { class: "limpar", onclick: () => { if (confirm("Limpar todas as decisões marcadas nesta página?")) { decisoes = {}; salvarDec(); render(); } } }, "Limpar"));
}

/* ---------- agenda: horários que o plano exige ---------- */
function esperados(canal, dia) {
  if (CANAIS[canal].inicio && dia < CANAIS[canal].inicio) return [];   // canal novo: sem horário obrigatório antes de estrear
  const s = [{ formato: "Short", hora: HORA_SHORT }];
  return s;                                       // longos (19h) seguem a agenda semanal: aparecem quando agendados, sem slot fixo
}
function slotsDoDia(canal, dia) {
  const doDia = cards.filter(c => c.channel === canal && c.dia === dia);
  const usados = new Set(), out = [];
  for (const e of esperados(canal, dia)) {
    const achou = doDia.filter(c => c.format === e.formato && !usados.has(c.id));
    if (achou.length) achou.forEach(c => { usados.add(c.id); out.push({ card: c, hora: c.hora || e.hora, formato: e.formato }); });
    else out.push({ falta: true, hora: e.hora, formato: e.formato });
  }
  doDia.filter(c => !usados.has(c.id)).forEach(c => out.push({ card: c, hora: c.hora, formato: c.format }));   // extras fora do plano
  return out.sort((a, b) => (a.hora || "99").localeCompare(b.hora || "99"));
}

/* ---------- resumo ---------- */
function resumo() {
  const box = $("resumo"); box.replaceChildren();
  for (const [k, c] of Object.entries(CANAIS)) {
    const meus = cards.filter(x => x.channel === k);
    const noAr7 = meus.filter(x => x.stage === "publicado" && x.dia && num(hojeStr) - num(x.dia) <= 6 && num(hojeStr) >= num(x.dia)).length;
    let pauta7 = 0, vazios7 = 0;
    for (let i = 0; i < 7; i++) {
      const d = maisDias(hojeStr, i);
      for (const s of slotsDoDia(k, d)) { if (s.falta) vazios7++; else if (s.card.stage !== "publicado") pauta7++; }
    }
    const ideias = meus.filter(x => x.stage === "ideias").length;
    box.append(el("button", { class: "canal", style: `--cor:${c.cor}`, "aria-pressed": String(estado.canal === k),
      title: "Filtrar por este canal", onclick: () => { estado.canal = estado.canal === k ? "" : k; render(); } },
      el("h3", {}, c.nome), el("p", { class: "serie" }, c.serie),
      MET.canais[k] ? el("div", { class: "nums met" },
        el("div", { class: "num" }, el("b", {}, fmtNum(MET.canais[k].inscritos)), el("span", {}, "inscritos")),
        el("div", { class: "num" }, el("b", {}, fmtNum(MET.canais[k].views)), el("span", {}, "views")),
        el("div", { class: "num" }, el("b", {}, fmtNum(MET.canais[k].views7)), el("span", {}, "views · vídeos de 7 dias")),
        el("div", { class: "num" }, el("b", {}, String(MET.canais[k].videos)), el("span", {}, "vídeos"))) : null,
      el("div", { class: "nums" },
        el("div", { class: "num" }, el("b", {}, String(noAr7)), el("span", {}, "no ar em 7 dias")),
        el("div", { class: "num" }, el("b", {}, String(pauta7)), el("span", {}, "na pauta (7 dias)")),
        el("div", { class: "num" + (vazios7 ? " alerta" : "") }, el("b", {}, String(vazios7)), el("span", {}, "horários vazios")),
        el("div", { class: "num" }, el("b", {}, String(ideias)), el("span", {}, "ideias")))));
  }
}

/* ---------- filtros ---------- */
function filtros() {
  const box = $("filtro-canal"); box.replaceChildren();
  const opcoes = [["", "Todos os canais", "var(--texto)"], ...Object.entries(CANAIS).map(([k, c]) => [k, c.nome, c.cor])];
  for (const [k, nome, cor] of opcoes)
    box.append(el("button", { class: "chip", style: `--cor:${cor}`, "aria-pressed": String(estado.canal === k),
      onclick: () => { estado.canal = k; render(); } }, k ? el("i") : null, nome));
  for (const b of $("filtro-formato").children) b.setAttribute("aria-pressed", String(b.dataset.v === estado.formato));
}

/* ---------- quadro ---------- */
function cartao(c) {
  const ch = CANAIS[c.channel], p = prazo(c), d = decisoes[c.id];
  const botao = el("button", { class: "cartao" + (d ? " dec-" + d.acao : ""), style: `--cor:${ch.cor}`, onclick: () => detalhe(c) },
    el("img", { src: c.image, alt: "", loading: "lazy" }),
    el("div", {},
      el("div", { class: "canalnome" }, ch.nome.replace("Arquivo ", "")),
      el("div", { class: "titulo" }, c.title),
      el("div", { class: "meta" },
        el("span", { class: "tag" }, c.format === "Short" ? "Short" : "Longo"),
        c.serie ? el("span", { class: "tag" }, c.serie) : null,
        p ? el("span", { class: "tag " + p.cls }, p.txt) : null,
        c.roteiro ? el("span", { class: "tag" }, "📝 roteiro") : null,
        c.revisar ? el("span", { class: "tag revisar", title: c.revisar }, "✏️ revisão pedida") : null,
        d ? el("span", { class: "tag dec " + d.acao }, ROTULO[d.acao] + (d.enviadoEm ? " · enviado" : "")) : null,
        metCard(c) ? el("span", { class: "tag views", title: "views · curtidas" }, `▶ ${fmtNum(metCard(c).views)} · ♥ ${fmtNum(metCard(c).likes)}`) : null)));
  return decidivel(c) ? el("div", { class: "cartao-box" }, botao, acoes(c)) : botao;
}
function quadro() {
  const box = $("visao-quadro"); box.replaceChildren();
  const vis = cards.filter(passaFiltro);
  for (const [id, nome, etapas, cor] of COLUNAS) {
    let lista = vis.filter(c => etapas.includes(c.stage));
    lista.sort(id === "publicado" ? (a, b) => ordemData(b, a) : ordemData);
    const emMassa = (id === "ideias" || id === "roteiro") && lista.some(c => !decisoes[c.id]);
    box.append(el("section", { class: "coluna", "aria-label": nome },
      el("header", {}, el("h2", { style: `--c:${cor}` }, el("i"), nome),
        el("span", { class: "dir" }, emMassa ? el("button", { class: "todos", title: "Marca como aprovados os cartões visíveis desta coluna (respeita os filtros)",
          onclick: () => aprovarVisiveis(lista) }, "✅ aprovar visíveis") : null, el("span", {}, String(lista.length)))),
      el("div", { class: "lista" }, lista.length ? lista.map(cartao) : el("p", { class: "vazio" }, "Nada aqui"))));
  }
}

/* ---------- agenda ---------- */
function agenda() {
  const box = $("agenda-grade"); box.replaceChildren();
  const canais = Object.entries(CANAIS).filter(([k]) => !estado.canal || k === estado.canal);
  const grade = el("div", { class: "grade", style: `grid-template-columns:110px repeat(${canais.length},minmax(0,1fr))` });
  grade.append(el("div", { class: "cab" }, "Dia"), ...canais.map(([, c]) => el("div", { class: "cab", style: `--cor:${c.cor}` }, c.nome)));
  for (let i = 0; i < DIAS_AGENDA; i++) {
    const d = maisDias(hojeStr, i), hoje = i === 0;
    grade.append(el("div", { class: "dia" + (hoje ? " hoje" : "") }, el("b", {}, hoje ? "Hoje" : i === 1 ? "Amanhã" : curto(d)), hoje || i === 1 ? curto(d) : ""));
    for (const [k, c] of canais) {
      const cel = el("div", { class: "cel" + (hoje ? " hoje" : ""), style: `--cor:${c.cor}`, "data-canal": c.nome });
      for (const s of slotsDoDia(k, d)) {
        if (estado.formato && s.formato !== estado.formato) continue;
        if (s.falta) {
          cel.append(el("div", { class: "slot falta", role: "note" }, el("span", { class: "h" }, s.hora),
            el("span", { class: "t" }, `Falta ${s.formato === "Short" ? "Short" : "longo"}`)));
        } else if (!estado.busca || passaFiltro(s.card)) {
          const ok = s.card.stage === "publicado";
          cel.append(el("button", { class: "slot " + (ok ? "ok" : "prog"), onclick: () => detalhe(s.card) },
            el("span", { class: "h" }, s.hora || "—"),
            el("span", { class: "t" }, (s.formato === "Short" ? "" : "Longo · ") + s.card.title)));
        }
      }
      grade.append(cel);
    }
  }
  box.append(grade);
}

/* ---------- detalhe ---------- */
function detalhe(c) {
  const ch = CANAIS[c.channel], p = prazo(c);
  $("detalhe-corpo").replaceChildren(
    c.image ? el("img", { src: c.image, alt: "" }) : null,
    el("div", { class: "conteudo" },
      el("div", { class: "canalnome", style: `color:${ch.cor};font-weight:700;font-size:12px;text-transform:uppercase;letter-spacing:.04em` }, ch.nome),
      el("h2", { id: "detalhe-titulo" }, c.title),
      el("div", { class: "meta" },
        el("span", { class: "tag" }, c.format === "Short" ? "Short" : "Longo"),
        el("span", { class: "tag" }, NOME_ETAPA[c.stage] || c.stage),
        c.serie ? el("span", { class: "tag" }, c.serie) : null,
        p ? el("span", { class: "tag " + p.cls }, p.txt) : null),
      metCard(c) ? el("p", { class: "metricas" }, `${fmtNum(metCard(c).views)} views · ${fmtNum(metCard(c).likes)} curtidas · ${fmtNum(metCard(c).comments)} comentários`) : null,
      c.note ? el("p", {}, c.note) : null,
      c.revisar ? el("p", { class: "pedido" }, el("b", {}, "✏️ Revisão pedida: "), c.revisar) : null,
      decidivel(c) ? acoes(c, true) : null,
      decisoes[c.id] && decisoes[c.id].nota ? el("p", { class: "pedido" }, el("b", {}, "Sua nota: "), decisoes[c.id].nota) : null,
      c.roteiro && c.roteiro.length ? el("details", { class: "roteiro", open: true },
        el("summary", {}, `Roteiro · ${c.roteiro.length} blocos · ${c.roteiro.reduce((n, b) => n + b.fala.split(/\s+/).length, 0)} palavras (~${Math.max(1, Math.round(c.roteiro.reduce((n, b) => n + b.fala.split(/\s+/).length, 0) / 2.9 / 60 * 10) / 10).toString().replace(".", ",")} min)`),
        el("ol", {}, c.roteiro.map(b => el("li", {}, el("span", { class: "bloco" }, b.id), b.fala)))) : null,
      c.url ? el("a", { class: "botao", href: c.url, target: "_blank", rel: "noopener" }, "Abrir no YouTube ↗") : null));
  $("detalhe").showModal();
}

/* ---------- render ---------- */
function render() {
  for (const b of document.querySelectorAll(".abas button")) b.setAttribute("aria-selected", String(b.dataset.visao === estado.visao));
  $("visao-quadro").hidden = estado.visao !== "quadro";
  $("visao-agenda").hidden = estado.visao !== "agenda";
  resumo(); filtros();
  if (estado.visao === "quadro") quadro(); else agenda();
  barra();
}
document.querySelectorAll(".abas button").forEach(b => b.addEventListener("click", () => {
  estado.visao = b.dataset.visao; history.replaceState(null, "", estado.visao === "agenda" ? "#agenda" : "#"); render();
}));
$("filtro-formato").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { estado.formato = b.dataset.v; render(); } });
$("busca").addEventListener("input", e => { estado.busca = e.target.value; render(); });
$("detalhe").addEventListener("click", e => { if (e.target === $("detalhe")) $("detalhe").close(); });
if (dados.checkedAt) {
  const t = new Date(dados.checkedAt);
  $("atualizado").textContent = "atualizado " + t.toLocaleString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) + (MET.lidoEm ? " · números do YouTube" : "");
}
render();
