const MONTHS_RU = ["янв","фев","мар","апр","мая","июн",
                   "июл","авг","сен","окт","ноя","дек"];

function fmtDate(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS_RU[d.getMonth()]}`;
}

function fmtMoney(row) {
  if (row.tuition_min == null) return row.tuition_text || "—";
  const cur = { USD: "$", EUR: "€", GBP: "£" }[row.currency] || row.currency || "";
  const max = row.tuition_max ? `–${row.tuition_max.toLocaleString("ru-RU")}` : "";
  return `${cur}${row.tuition_min.toLocaleString("ru-RU")}${max}`;
}

function esc(s) {
  return s == null ? "" : String(s)
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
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
    const aid = r.max_aid_text ? esc(r.max_aid_text).slice(0, 80) : "—";
    const link = r.site_url ||
      `https://www.google.com/search?q=${encodeURIComponent(r.name + " official website")}`;
    const nameCell = `<a href="${esc(link)}" target="_blank" rel="noopener"><b>${esc(r.name)}</b></a>`;
    return `<tr>
      <td class="rn">${i + 1}</td>
      <td>${nameCell}</td>
      <td>${esc(r.country)}${r.city ? ", " + esc(r.city) : ""}</td>
      <td>${esc(fmtMoney(r))}</td>
      <td>${grant}<div class="muted">${aid}</div></td>
      <td>${deadlines}</td>
      <td>${esc(r.qs_rank_world || "—")}</td>
      <td>${esc(r.english_req || "—")}</td>
      <td>${links || "—"}</td>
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

function currentRows() {
  const q   = document.getElementById("f-search").value.trim().toLowerCase();
  const c   = document.getElementById("f-country").value;
  const g   = document.getElementById("f-grant").value;
  const max = parseFloat(document.getElementById("f-max").value) || null;

  return ALL.filter(r =>
    (!q   || (r.name || "").toLowerCase().includes(q)) &&
    (!c   || r.country === c) &&
    (g === "" || String(r.full_grant) === g) &&
    (max == null || (r.tuition_min != null && r.tuition_min <= max))
  );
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
  rerender();
  setInterval(refresh, 5 * 60 * 1000); // автообновление раз в 5 минут
});
