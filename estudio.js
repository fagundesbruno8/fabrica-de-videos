"use strict";

const channels = {
  arquivo: { name: "Arquivo Inexplicado", subtitle: "Dossiês Inexplicados · mistérios reais" },
  multiverso: { name: "Arquivo Multiverso", subtitle: "Série Origens · HQs, filmes e desenhos" },
  genesis: { name: "Arquivo Gênesis", subtitle: "Bíblia × cinema × arqueologia" },
};
const stages = {
  ideias: "Ideias",
  producao: "Em produção",
  em_revisao: "Em revisão",
  fila: "Prontos",
  agendado: "No YouTube Studio",
  publicado: "Publicados",
};
const studioStates = {
  publicado: "publicado",
  agendado: "agendado",
  privado: "privado",
  rascunho: "rascunho",
  limite_diario_de_envios: "fila",
};
const studioLabels = { publicado: "Publicado", agendado: "Agendado", privado: "Privado no Studio", rascunho: "Rascunho no Studio" };
const timezone = "America/Sao_Paulo";
const dateFormatter = new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeZone: timezone });
const hourFormatter = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: timezone });
const dayFormatter = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: timezone });
const storageKey = "fabrica-estudio.v2";   // v2: pauta recomeçada do zero em 08/12/2026
const seed = window.PAUTA;
const reviews = window.REVISAO || { cards: [] };
const cards = new Map(reviews.cards.map(card => [card.id, { ...card, status: card.status || "em_revisao" }]));
for (const card of seed.cards) {
  if (!cards.has(card.id)) cards.set(card.id, card);
}
const custom = readSaved();
const state = { channel: "", text: "", format: "", stage: "", agenda: "upcoming", view: "producao", editing: "" };

function get(id) { return document.getElementById(id); }
function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}
function hasKey(object, key) { return Object.hasOwn(object, key); }
function searchText(value) { return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim(); }
function validDate(value) {
  return typeof value === "string" && /^\d{4}-\d\d-\d\d(?:T\d\d:\d\d(?::\d\d)?-03:00)?$/.test(value) && Number.isFinite(Date.parse(value));
}
function dayValue(value) { return value.slice(0, 10); }
function dateObject(value) { return new Date(value.length === 10 ? value + "T12:00:00-03:00" : value); }
function formatDate(value) { return dateFormatter.format(dateObject(value)); }
function formatTime(value) { return value.length > 10 ? hourFormatter.format(dateObject(value)) : ""; }
function dateWithTime(value) { return [formatDate(value), formatTime(value)].filter(Boolean).join(" · "); }
function announcement(message) { get("announce").textContent = message; }
function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(custom));
    return true;
  } catch {
    announcement("O navegador não conseguiu salvar as alterações.");
    return false;
  }
}
function readSaved() {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) || "{}");
    if (value && typeof value === "object" && !Array.isArray(value)) return value;
  } catch {}
  return {};
}
function model() {
  const list = new Map(cards);
  for (const [id, update] of Object.entries(custom)) {
    if (!update || typeof update !== "object") continue;
    const base = list.get(id);
    const row = { ...base, ...update, id };
    if (row.status === "aguardando") row.status = base?.status || "fila";
    if (base?.queueChangedAt && !update.studio && (!update.editedAt || update.editedAt < base.queueChangedAt)) {
      Object.assign(row, { status: base.status, date: base.date, note: base.note });
    }
    if (base?.studio && (!update.studioCheckedAt || update.studioCheckedAt <= (base.studioCheckedAt || seed.checkedAt))) {
      Object.assign(row, { status: base.status, date: base.date, url: base.url, studio: base.studio });
    }
    if (hasKey(channels, row.channel) && hasKey(stages, row.status) && typeof row.title === "string") list.set(id, row);
  }
  return Array.from(list.values());
}
function laneFor(card) {
  if (card.studio === "publicado") return "publicado";
  if (card.studio) return "agendado";
  return ["ideias", "producao", "em_revisao"].includes(card.status) ? card.status : "fila";
}
function nextDate(a, b) {
  if (!a.date) return b.date ? 1 : 0;
  if (!b.date) return -1;
  return a.date.localeCompare(b.date);
}
function cardButton(card, style) {
  const button = element("button", style, "");
  button.type = "button";
  button.dataset.id = card.id;
  button.dataset.channel = card.channel;
  return button;
}
function chip(card) { return element("span", "pill", channels[card.channel].name); }
function statusLabel(card) {
  if (card.studio) return studioLabels[card.studio];
  if (["ideias", "producao", "em_revisao"].includes(card.status)) return stages[card.status];
  return card.date ? "Pauta" : "Pronto";
}
function boardCard(card) {
  const button = cardButton(card, "card");
  button.draggable = !card.studio;
  if (card.image) {
    const image = element("img", "card-image");
    image.src = card.image;
    image.alt = "";
    image.loading = "lazy";
    button.append(image);
  }
  const content = element("span", "card-text");
  content.append(chip(card), element("span", "card-title", card.title));
  const meta = element("span", "card-meta");
  meta.append(element("span", "", card.format), element("span", "state-tag", statusLabel(card)));
  if (validDate(card.date)) meta.append(element("span", "", dateWithTime(card.date)));
  content.append(meta);
  button.append(content);
  return button;
}
function renderHero(all) {
  const published = all.filter(item => item.studio === "publicado").length;
  const progress = get("publish-progress");
  progress.max = Math.max(1, all.length);
  progress.value = published;
  get("progress-percent").textContent = Math.round(published * 100 / progress.max) + "%";
  get("progress-text").textContent = `${published} de ${all.length} vídeos publicados`;
  const upcoming = all.filter(item => item.studio === "agendado" && validDate(item.date) && dateObject(item.date) >= new Date()).sort(nextDate);
  const next = upcoming[0];
  const content = get("next-item");
  content.replaceChildren();
  if (!next) {
    content.append(element("p", "next-meta", "Sem agendamentos confirmados no Studio."));
    return;
  }
  const title = cardButton(next, "next-name");
  title.textContent = next.title;
  content.append(chip(next), document.createElement("br"), title);
  content.append(element("span", "next-meta", `${dateWithTime(next.date)} · ${statusLabel(next)}`));
}
function renderChannels(all) {
  get("all-channels").setAttribute("aria-pressed", String(!state.channel));
  const grid = get("channel-grid");
  grid.replaceChildren();
  for (const [id, channel] of Object.entries(channels)) {
    const button = element("button", "channel");
    button.type = "button";
    button.dataset.channelFilter = id;
    button.dataset.channel = id;
    button.setAttribute("aria-pressed", String(state.channel === id));
    const items = all.filter(item => item.channel === id);
    const count = items.length;
    const published = items.filter(item => item.studio === "publicado").length;
    button.append(element("span", "channel-title", channel.name),
      element("span", "channel-meta", `${count} vídeos · ${published} no ar`));
    grid.append(button);
  }
}
function renderBoard(items) {
  const board = get("board");
  board.replaceChildren();
  get("board-summary").textContent = `${items.length} ${items.length === 1 ? "vídeo" : "vídeos"}${state.channel ? " · " + channels[state.channel].name : ""}`;
  for (const [status, label] of Object.entries(stages)) {
    if (state.stage && state.stage !== status) continue;
    const column = element("section", "lane");
    column.dataset.status = status;
    column.setAttribute("aria-label", label);
    const heading = element("div", "lane-head");
    const rows = items.filter(item => laneFor(item) === status).sort(nextDate);
    if (status === "publicado") rows.reverse();
    heading.append(element("h3", "", label), element("span", "", rows.length));
    const list = element("div", "lane-cards");
    list.append(...(rows.length ? rows.map(boardCard) : [element("p", "empty", "Nenhum vídeo")]));
    column.append(heading, list);
    board.append(column);
  }
}
function renderCalendar(items) {
  const agenda = get("calendar");
  agenda.replaceChildren();
  const groups = new Map();
  const today = dayFormatter.format(new Date());
  const dated = items.filter(item => validDate(item.date) && (
    state.agenda === "all" || (state.agenda === "published" ? item.studio === "publicado" : item.studio !== "publicado" && (dayValue(item.date) >= today || item.studio === "agendado"))
  )).sort(nextDate);
  if (state.agenda === "published") dated.reverse();
  for (const card of dated) {
    const date = dayValue(card.date);
    if (!groups.has(date)) groups.set(date, []);
    groups.get(date).push(card);
  }
  if (!groups.size) {
    agenda.append(element("p", "empty", "Nenhum vídeo com data neste filtro."));
    return;
  }
  for (const [date, rows] of groups) {
    const day = element("section", "day");
    day.append(element("h3", "", formatDate(date)));
    for (const card of rows) {
      const row = cardButton(card, "day-item");
      const details = element("span", "day-title", card.title);
      details.append(chip(card));
      const status = element("span", "day-status", !card.studio && card.status === "em_revisao" ? "Pauta · Em revisão" : statusLabel(card));
      status.dataset.state = card.studio || card.status;
      row.append(element("span", "day-time", formatTime(card.date) || "—"), details, status);
      day.append(row);
    }
    agenda.append(day);
  }
}
function render() {
  const all = model();
  const channelItems = all.filter(item => !state.channel || item.channel === state.channel);
  const visible = channelItems.filter(item =>
    (!state.format || item.format === state.format) && (!state.stage || laneFor(item) === state.stage) && searchText(item.title).includes(state.text));
  const agendaVisible = state.view === "agenda";
  get("producao").hidden = agendaVisible;
  get("agenda").hidden = !agendaVisible;
  for (const link of document.querySelectorAll("[data-view]")) {
    if (link.dataset.view === state.view) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  renderHero(channelItems);
  renderChannels(all);
  if (agendaVisible) renderCalendar(channelItems);
  else renderBoard(visible);
}

const dialog = get("detail");
const form = get("card-form");
function setField(name, value) { form.elements.namedItem(name).value = value; }
function openCard(card) {
  state.editing = card?.id || "";
  get("detail-title").textContent = card ? "Detalhes do vídeo" : "Novo card";
  form.reset();
  setField("title", card?.title || "");
  setField("channel", card?.channel || state.channel || "arquivo");
  setField("format", card?.format || "Short");
  setField("status", card?.status || "fila");
  const locked = Boolean(card?.studio);
  for (const field of ["status", "date", "time"]) form.elements.namedItem(field).disabled = locked;
  const studioState = get("studio-state");
  studioState.hidden = !locked;
  studioState.textContent = locked ? `YouTube Studio · ${statusLabel(card)}` : "";
  setField("note", card?.note || "");
  if (validDate(card?.date)) {
    setField("date", dayValue(card.date));
    setField("time", formatTime(card.date));
  }
  const media = get("media");
  media.replaceChildren();
  if (card?.preview) {
    const video = element("video");
    video.src = card.preview;
    video.poster = card.image;
    video.controls = true;
    video.playsInline = true;
    video.preload = "none";
    video.setAttribute("aria-label", card.title);
    if (card.captions) {
      const track = element("track");
      track.kind = "captions";
      track.srclang = "pt-BR";
      track.label = "Português";
      track.src = card.captions;
      video.append(track);
    }
    media.append(video);
  } else if (card?.image) {
    const image = element("img");
    image.src = card.image;
    image.alt = "Miniatura do vídeo";
    media.append(image);
  }
  const link = get("youtube-link");
  link.hidden = !card?.url;
  if (card?.url) {
    link.href = card.url;
    link.textContent = card.url.startsWith("https://studio.youtube.com/")
      ? "Abrir no YouTube Studio"
      : card.status === "publicado" ? "Assistir no YouTube" : "Abrir no YouTube";
  } else link.removeAttribute("href");
  dialog.showModal();
}
function closeCard() { dialog.close(); }
form.addEventListener("submit", event => {
  event.preventDefault();
  const fields = new FormData(form);
  const title = fields.get("title").trim();
  if (!title) { get("card-title").focus(); return; }
  const day = fields.get("date");
  const time = fields.get("time");
  const date = day ? (time ? `${day}T${time}:00-03:00` : day) : null;
  const id = state.editing || "local-" + crypto.randomUUID();
  const update = { ...custom[id], title, channel: fields.get("channel"), format: fields.get("format"), note: fields.get("note").trim() };
  if (!form.elements.namedItem("status").disabled) Object.assign(update, { status: fields.get("status"), date, editedAt: new Date().toISOString() });
  custom[id] = update;
  const saved = save();
  closeCard();
  render();
  if (saved) announcement("Card salvo.");
});
get("close-card").addEventListener("click", closeCard);
get("cancel-card").addEventListener("click", closeCard);
dialog.addEventListener("close", () => get("media").replaceChildren());
get("new-card").addEventListener("click", () => openCard());
get("all-channels").addEventListener("click", () => { state.channel = ""; render(); });
get("search").addEventListener("input", event => { state.text = searchText(event.target.value); render(); });
get("format").addEventListener("change", event => { state.format = event.target.value; render(); });
get("stage-filter").addEventListener("change", event => { state.stage = event.target.value; render(); });
get("agenda-filter").addEventListener("change", event => { state.agenda = event.target.value; render(); });
document.addEventListener("click", event => {
  const filter = event.target.closest("[data-channel-filter]");
  if (filter) { state.channel = state.channel === filter.dataset.channelFilter ? "" : filter.dataset.channelFilter; render(); return; }
  const button = event.target.closest("button[data-id]");
  if (button) openCard(model().find(card => card.id === button.dataset.id));
});
function changeView() {
  state.view = location.hash === "#agenda" ? "agenda" : "producao";
  render();
}
window.addEventListener("hashchange", changeView);

get("board").addEventListener("dragstart", event => {
  const card = event.target.closest("button[data-id]");
  if (card) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", card.dataset.id);
  }
});
get("board").addEventListener("dragover", event => {
  if (event.target.closest(".lane")) event.preventDefault();
});
get("board").addEventListener("drop", event => {
  const lane = event.target.closest(".lane");
  if (!lane) return;
  event.preventDefault();
  const id = event.dataTransfer.getData("text/plain");
  const card = model().find(row => row.id === id);
  if (!card || card.studio || card.status === lane.dataset.status || !["ideias", "producao", "em_revisao", "fila"].includes(lane.dataset.status)) return;
  custom[id] = { ...custom[id], status: lane.dataset.status, date: card.date, editedAt: new Date().toISOString() };
  if (save()) announcement(`Card movido para ${stages[lane.dataset.status]}.`);
  render();
});

get("import-button").addEventListener("click", () => get("import-file").click());
get("import-file").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data?.itens)) throw new Error("O arquivo não é um retorno do Studio.");
    if (!validDate(data.conferido_em)) throw new Error("O retorno precisa informar quando foi conferido.");
    if (data.conferido_em <= seed.checkedAt) throw new Error("O painel já contém uma conferência mais recente.");
    let updated = 0;
    for (const entry of data.itens) {
      if (!entry || !cards.has(entry.chave) || !hasKey(studioStates, entry.status)) continue;
      if (custom[entry.chave]?.studioCheckedAt >= data.conferido_em) continue;
      const studio = studioStates[entry.status];
      const item = { ...custom[entry.chave], status: ["privado", "rascunho"].includes(studio) ? "agendado" : studio, studio: hasKey(studioLabels, studio) ? studio : null, studioCheckedAt: data.conferido_em };
      const fullDate = entry.hora && entry.hora !== "agora" ? `${entry.data}T${entry.hora}:00-03:00` : entry.data;
      if (validDate(fullDate)) item.date = fullDate;
      if (typeof entry.youtube_url === "string" && /^https:\/\/(?:www\.youtube\.com\/|youtube\.com\/|youtu\.be\/|studio\.youtube\.com\/)[\w?&=./-]+$/.test(entry.youtube_url)) item.url = entry.youtube_url;
      custom[entry.chave] = item;
      updated++;
    }
    if (!updated) throw new Error("Nenhum vídeo conhecido foi encontrado.");
    save();
    render();
    window.alert(`${updated} ${updated === 1 ? "vídeo atualizado" : "vídeos atualizados"} com o retorno do Studio.`);
  } catch (error) {
    window.alert("Falha ao importar o retorno. " + error.message);
  } finally { event.target.value = ""; }
});
for (const [value, channel] of Object.entries(channels)) get("card-channel").add(new Option(channel.name, value));
for (const [value, label] of Object.entries(stages)) get("card-status").add(new Option(label, value, false));
for (const option of get("card-status").options) if (["agendado", "publicado"].includes(option.value)) option.disabled = true;
const selectedId = new URLSearchParams(location.search).get("video");
const selectedCard = selectedId ? model().find(card => card.id === selectedId) : undefined;
if (selectedCard) state.channel = selectedCard.channel;
get("snapshot").textContent = "Studio conferido em " + dateWithTime(seed.checkedAt || seed.snapshot);
changeView();
if (selectedCard) openCard(selectedCard);
