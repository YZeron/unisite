const MONTHS_RU = ["янв","фев","мар","апр","мая","июн",
                   "июл","авг","сен","окт","ноя","дек"];

function fmtDate(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS_RU[d.getMonth()]}`;
}

function fmtMoney(row) {
  if (row.tuition_min == null) {
    const t = (row.tuition_text || "").trim();
    return /^(https?:\/\/|www\.)/i.test(t) ? "см. сайт" : (t || "—");
  }
  const cur = { USD: "$", EUR: "€", GBP: "£" }[row.currency] || row.currency || "";
  const max = row.tuition_max ? `–${row.tuition_max.toLocaleString("ru-RU")}` : "";
  return `${cur}${row.tuition_min.toLocaleString("ru-RU")}${max}`;
}


// Ссылки в текстовых полях делаем кликабельными и компактными
const linkify = (text) => {
  const safe = (text || "").replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return safe.replace(
    /(https?:\/\/[^\s]+|www\.[^\s]+)/gi,
    (m) => {
      const href = m.startsWith("www.") ? "https://" + m : m;
      const label = m.length > 40 ? m.slice(0, 40) + "…" : m;
      return `<a href="${href}" target="_blank" rel="noopener">${label}</a>`;
    }
  );
};


function esc(s) {
  return s == null ? "" : String(s)
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

// Колонки: как сортировать (get) и по чему фильтровать (filterGet)
const COLS = [
  { key: "rn",   label: "#",            get: null, filterGet: null },
  { key: "name", label: "Университет",  get: r => r.name || "", filterGet: null },
  { key: "loc",  label: "Страна, город",get: r => [r.country, r.city].filter(Boolean).join(", "), filterGet: r => r.country || "не указана" },
  { key: "mon",  label: "Стоимость",    get: r => r.tuition_min ?? null, filterGet: r => fmtMoney(r) },
  { key: "aid",  label: "Помощь",       get: r => r.full_grant, filterGet: r => r.full_grant === true ? "полное покрытие" : r.full_grant === false ? "без полного" : "неизвестно" },
  { key: "dl",   label: "Дедлайны",     get: r => r.deadline_early || r.deadline_main || "", filterGet: r => fmtDate(r.deadline_early) || fmtDate(r.deadline_main) || "нет данных" },
  { key: "qsw",  label: "QS мир",       get: r => r.qs_rank_world ?? null, filterGet: r => r.qs_rank_world ? String(r.qs_rank_world) : "нет в рейтинге" },
  { key: "qsc",  label: "QS страна",    get: r => r.qs_rank_country ?? null, filterGet: r => r.qs_rank_country ? String(r.qs_rank_country) : "нет в рейтинге" },
  { key: "sat",  label: "SAT",          get: r => r.sat_min ?? null, filterGet: r => r.sat_min ? String(r.sat_min) : "—" },
  { key: "gpa",  label: "GPA",          get: r => r.gpa_min ?? null, filterGet: r => r.gpa_min ? String(r.gpa_min) : "—" },
  { key: "ielts",label: "IELTS",        get: r => r.ielts_min ?? null, filterGet: r => r.ielts_min ? String(r.ielts_min) : "не указано" },
  { key: "toefl",label: "TOEFL",        get: r => r.toefl_ibt_min ?? r.toefl_pbt_min ?? null, filterGet: r => r.toefl_ibt_min ? `iBT ${r.toefl_ibt_min}` : r.toefl_pbt_min ? `PBT ${r.toefl_pbt_min}` : "не указано" },
  { key: "lang", label: "Язык",         get: r => r.lang_note || "", filterGet: r => r.lang_note || "—" },
  { key: "lk",   label: "Ссылки",       get: null, filterGet: r => r.site_url ? "есть сайт" : "нет" },
  { key: "notes",label: "Примечания",   get: r => r.notes || "", filterGet: null }
];

let sortKey = null, sortDir = 1;   // текущая сортировка
const colSel = {};                 // key -> Set выбранных значений

let openPanel = null;              // сейчас открытая панель фильтра

function openFilter(key, btn) {
  closeFilter();
  const col = COLS.find(c => c.key === key);
  const values = [...new Set(ALL.map(r => col.filterGet(r) || "—"))]
    .sort((a, b) => String(a).localeCompare(String(b), "ru"));
  const sel = colSel[key] || new Set(values);

  const panel = document.createElement("div");
  panel.className = "filter-panel";
  panel.innerHTML =
    `<div class="fp-actions">
       <button data-a="all">Все</button>
       <button data-a="none">Снять</button>
     </div>
     <input class="fp-search" type="text" placeholder="Найти в списке…">
     ` + values.map(v =>
      `<label><input type="checkbox" value="${esc(v)}"${sel.has(v) ? " checked" : ""}> ${esc(v)}</label>`
    ).join("");

  btn.closest("th").appendChild(panel);
  openPanel = panel;

  panel.querySelector(".fp-search").addEventListener("input", e => {
    const q = e.target.value.toLowerCase();
    panel.querySelectorAll("label").forEach(l =>
      l.style.display = l.textContent.toLowerCase().includes(q) ? "" : "none");
  });
  panel.querySelectorAll(".fp-actions button").forEach(b =>
    b.addEventListener("click", e => {
      e.stopPropagation();
      panel.querySelectorAll("input[type=checkbox]").forEach(cb =>
        cb.checked = b.dataset.a === "all");
    }));
  panel.addEventListener("click", e => e.stopPropagation());
  panel.querySelectorAll("input[type=checkbox]").forEach(cb =>
    cb.addEventListener("change", applyPanelFilter));

  function applyPanelFilter() {
    const chosen = new Set(
      [...panel.querySelectorAll("input[type=checkbox]")]
        .filter(cb => cb.checked).map(cb => cb.value));
    colSel[key] = chosen;
    rerender();
  }
}

function closeFilter() {
  if (openPanel) { openPanel.remove(); openPanel = null; }
}

// один слушатель на страницу, а не по одному на каждую перерисовку шапки
document.addEventListener("click", e => {
  if (openPanel && !openPanel.contains(e.target)) closeFilter();
});

function buildThead() {
  document.getElementById("thead").innerHTML = "<tr>" + COLS.map(col =>
    `<th data-key="${col.key}">
       ${col.label}${sortKey === col.key ? (sortDir > 0 ? " ▲" : " ▼") : ""}
       ${col.filterGet ? `<button class="fltr" data-key="${col.key}" title="Фильтр колонки">▾</button>` : ""}
     </th>`).join("") + "</tr>";

  document.querySelectorAll("#thead th").forEach(th =>
    th.addEventListener("click", e => {
      if (e.target.closest(".fltr")) return;
      const col = COLS.find(c => c.key === th.dataset.key);
      if (!col || !col.get) return;
      if (sortKey === col.key) sortDir = -sortDir;
      else { sortKey = col.key; sortDir = 1; }
      buildThead(); rerender();
    }));

  document.querySelectorAll("#thead .fltr").forEach(btn =>
    btn.addEventListener("click", e => {
      e.stopPropagation();
      openFilter(btn.dataset.key, btn);
    }));
}

function render(rows) {
  const tbody = document.getElementById("tbody");
  document.getElementById("count").textContent = rows.length;
  tbody.innerHTML = rows.map((r, i) => {
    const grant = r.full_grant === true ? "✅ да"
                : r.full_grant === false ? "—" : "?";
    const deadlines = [fmtDate(r.deadline_early), fmtDate(r.deadline_main)]
      .filter(Boolean).map(d => `<div>${esc(d)}</div>`).join("") || "—";
    const links =
      (r.site_url ? `<a href="${esc(r.site_url)}" target="_blank">сайт</a> ` : "") +
      (r.application_url ? `<a href="${esc(r.application_url)}" target="_blank">заявка</a>` : "");
    const aid = r.max_aid_text ? linkify(r.max_aid_text) : "—";
    const link = r.site_url ||
      `https://www.google.com/search?q=${encodeURIComponent(r.name + " official website")}`;
    const nameCell = `<a href="${esc(link)}" target="_blank" rel="noopener"><b>${esc(r.name)}</b></a>`;
    return `<tr>
      <td class="rn">${i + 1}</td>
      <td>${nameCell}</td>
      <td>${esc(r.country)}${r.city ? ", " + esc(r.city) : ""}</td>
      <td class="tuition" title="${esc(r.tuition_text || "")}">${esc(fmtMoney(r))}</td>
      <td class="aid">${grant}<div class="muted">${aid}</div></td>
      <td>${deadlines}</td>
      <td>${esc(r.qs_rank_world || "—")}</td>
      <td>${esc(r.qs_rank_country || "—")}</td>
      <td>${esc(r.sat_min || "—")}</td>
      <td>${esc(r.gpa_min || "—")}</td>
      <td>${esc(r.ielts_min || "—")}</td>
      <td>${r.toefl_ibt_min ? "iBT " + esc(r.toefl_ibt_min)
            : r.toefl_pbt_min ? "PBT " + esc(r.toefl_pbt_min) : "—"}</td>
      <td class="lang" title="${esc(r.lang_note || "")}">${esc(r.lang_note || "—")}</td>
      <td>${links || "—"}</td>
      <td class="notes">${linkify(r.notes)}</td>
    </tr>`;
  }).join("");
}

let ALL = [];
let lastJson = "";

function buildCountryOptions() {
  const sel = document.getElementById("f-country");
  const prev = sel.value;
  const countries = [...new Set(ALL.map(r => r.country).filter(Boolean))].sort();
  sel.innerHTML =
    '<option value="">Все страны</option>' +
    countries.map(x => `<option>${esc(x)}</option>`).join("");
  if (prev) sel.value = prev; // возвращаем выбранную страну
}

function cmp(a, b) {
  if (a == null && b == null) return 0;
  if (a == null) return 1;          // пустые всегда внизу
  if (b == null) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "ru");
}

function currentRows() {
  const q   = document.getElementById("f-search").value.trim().toLowerCase();
  const c   = document.getElementById("f-country").value;
  const g   = document.getElementById("f-grant").value;
  const max = parseFloat(document.getElementById("f-max").value) || null;

  let rows = ALL.filter(r =>
    (!q   || (r.name || "").toLowerCase().includes(q)) &&
    (!c   || r.country === c) &&
    (g === "" || String(r.full_grant) === g) &&
    (max == null || (r.tuition_min != null && r.tuition_min <= max))
  );

  for (const col of COLS) {                 // колонковые фильтры
    const sel = colSel[col.key];
    if (col.filterGet && sel) rows = rows.filter(r => sel.has(col.filterGet(r) || "—"));
  }

  if (sortKey) {                            // сортировка
    const col = COLS.find(x => x.key === sortKey);
    if (col && col.get) rows = [...rows].sort((a, b) => cmp(col.get(a), col.get(b)) * sortDir);
  }
  return rows;
}

const rerender = () => render(currentRows());

async function refresh() {
  try {
    ALL = await loadUniversities();
    const json = JSON.stringify(ALL);
    if (json !== lastJson) {       // перерисовываем только при изменениях
      lastJson = json;
      buildCountryOptions();
      rerender();
    }
  } catch (e) {
    // при тихом сбое фоновой перезагрузки не роняем страницу;
    // полная ошибка уже показана при первом запуске ниже
  }
}

refresh().then(() => {
  ["f-search", "f-country", "f-grant", "f-max"].forEach(id =>
    document.getElementById(id).addEventListener("input", rerender));
  buildThead();
  rerender();
  setInterval(refresh, 5 * 60 * 1000);
});
