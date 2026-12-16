const sbAdmin = supabase.createClient(window.SUPABASE_URL, window.SUPABASE_KEY);

/* Колонки Excel-редактора.
   editable: false — правятся в полной форме по кнопке ✏️ */
const ADMIN_COLS = [
  { key: "id",              label: "ID",            type: "id" },
  { key: "name",            label: "Название",      type: "text",  width: 220 },
  { key: "country",         label: "Страна",        type: "text",  width: 110 },
  { key: "city",            label: "Город",         type: "text",  width: 110 },
  { key: "tuition_min",     label: "Стоим. от",     type: "number", width: 90 },
  { key: "tuition_max",     label: "Стоим. до",     type: "number", width: 90 },
  { key: "currency",        label: "Валюта",        type: "text",  width: 70 },
  { key: "tuition_text",    label: "Стоим. текстом",type: "text",  width: 140 },
  { key: "full_grant",      label: "Грант",         type: "bool",  width: 60 },
  { key: "deadline_early",  label: "Дедлайн ранняя",type: "date",  width: 110 },
  { key: "deadline_main",   label: "Дедлайн осн.",  type: "date",  width: 110 },
  { key: "qs_rank_world",   label: "QS мир",        type: "number", width: 70 },
  { key: "qs_rank_country", label: "QS страна",     type: "number", width: 80 },
  { key: "ielts_min",     label: "IELTS",        type: "number", width: 70 },
  { key: "toefl_ibt_min", label: "TOEFL iBT",    type: "number", width: 80 },
  { key: "toefl_pbt_min", label: "TOEFL PBT",    type: "number", width: 80 },
  { key: "lang_note",     label: "Язык (прим.)", type: "text",  width: 140 },
  { key: "sat_min",       label: "SAT от",       type: "number", width: 70 },
  { key: "gpa_min",       label: "GPA от",       type: "number", width: 70 },
  { key: "site_url",        label: "Сайт",          type: "url" },
  { key: "application_url", label: "Заявка",        type: "url" },
  { key: "max_aid_text",    label: "Помощь",        type: "linktext", width: 160 },
  { key: "checked",         label: "Проверено",     type: "bool",  width: 90 }
];

/* Поля полной формы (кнопка ✏️): ссылки и длинный текст */
const FIELDS = [
  ["site_url", "Сайт", "url"],
  ["application_url", "Страница заявки", "url"],
  ["max_aid_text", "Помощь/гранты (кратко, можно ссылками)", "text"],
  ["name", "Название", "text"]
];

let editingId = null;
let ALL_ROWS = [];

function esc(s) {
  return s == null ? "" : String(s)
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

/* ---------- Вход / выход ---------- */

document.getElementById("btn-login").onclick = async () => {
  const email = document.getElementById("login-email").value;
  const password = document.getElementById("login-password").value;
  const { error } = await sbAdmin.auth.signInWithPassword({ email, password });
  if (error) {
    document.getElementById("login-error").textContent = "Ошибка входа: " + error.message;
  } else {
    showPanel();
  }
};

document.getElementById("btn-logout").onclick = () =>
  sbAdmin.auth.signOut().then(() => location.reload());

async function showPanel() {
  document.getElementById("login-box").style.display = "none";
  document.getElementById("admin-panel").style.display = "";
  await loadRows();
}

sbAdmin.auth.getSession().then(({ data }) => {
  if (data.session) showPanel();
});

/* ---------- Загрузка и фильтры ---------- */

async function loadRows() {
  const { data, error } = await sbAdmin
    .from("universities").select("*").order("name");
  if (error) return alert("Не удалось загрузить список: " + error.message);
  ALL_ROWS = data;
  buildCountryOptions();
  renderRows();
}

function filteredRows() {
  const q  = document.getElementById("a-search").value.trim().toLowerCase();
  const c  = document.getElementById("a-country").value;
  const ch = document.getElementById("a-checked").value;
  return ALL_ROWS.filter(r =>
    (!q  || (r.name || "").toLowerCase().includes(q)) &&
    (!c  || r.country === c) &&
    (ch === "" || String(r.checked) === ch)
  );
}

function buildCountryOptions() {
  const sel = document.getElementById("a-country");
  const prev = sel.value;
  const countries = [...new Set(ALL_ROWS.map(r => r.country).filter(Boolean))].sort();
  sel.innerHTML = '<option value="">Все страны</option>' +
    countries.map(x => `<option>${esc(x)}</option>`).join("");
  if (prev) sel.value = prev;
}

["a-search", "a-country", "a-checked"].forEach(id =>
  document.getElementById(id).addEventListener("input", renderRows));

/* ---------- Рендер таблицы ---------- */

function cellHtml(r, c) {
  const v = r[c.key];
  if (c.type === "bool") {
    return `<td><input type="checkbox" data-id="${r.id}" data-col="${c.key}" ${v ? "checked" : ""}></td>`;
  }
  if (c.type === "url") {
    const txt = v ? `<a href="${esc(v)}" target="_blank" rel="noopener">открыть</a>` : "—";
    return `<td class="cell-link" title="Правится в полной форме (✏️)">${txt}</td>`;
  }
  if (c.type === "linktext") {
    const t = v ? (String(v).length > 60 ? String(v).slice(0, 60) + "…" : String(v)) : "—";
    return `<td class="cell-link" title="${esc(r.max_aid_text || "")}">${esc(t)}</td>`;
  }
  const shown = v == null ? "" : String(v);
  return `<td><div class="edit-cell" contenteditable="true" spellcheck="false"
    data-id="${r.id}" data-col="${c.key}" data-type="${c.type}">${esc(shown)}</div></td>`;
}

function renderRows() {
  const rows = filteredRows();
  document.getElementById("admin-count").textContent = "(" + rows.length + ")";
  document.getElementById("admin-thead").innerHTML = "<tr>" +
    ADMIN_COLS.map(c =>
      `<th${c.width ? ` style="min-width:${c.width}px"` : ""}>${c.label}</th>`).join("") +
    "<th>Действия</th></tr>";
  document.getElementById("admin-tbody").innerHTML = rows.map(r => "<tr>" +
    ADMIN_COLS.map(c => cellHtml(r, c)).join("") +
    `<td class="actions">
       <button class="small" onclick="openEdit(${r.id})" title="Ссылки и подробности">✏️</button>
       <button class="small danger" onclick="delRow(${r.id}, ${JSON.stringify(r.name || "")})">🗑</button>
     </td></tr>`).join("");
  attachCellHandlers();
}

/* ---------- Сохранение ячеек ---------- */

async function saveCell(id, col, value) {
  const patch = { [col]: value };
  if (col === "checked") patch.checked_at = value ? new Date().toISOString() : null;
  const { error } = await sbAdmin.from("universities").update(patch).eq("id", id);
  if (error) throw error;
  const row = ALL_ROWS.find(x => x.id === id);
  if (row) {
    row[col] = value;
    if (col === "checked") row.checked_at = patch.checked_at;
  }
}

function attachCellHandlers() {
  document.querySelectorAll(".edit-cell").forEach(cell => {
    cell.dataset.orig = cell.textContent;
    cell.addEventListener("keydown", e => {
      if (e.key === "Enter") { e.preventDefault(); cell.blur(); }
      if (e.key === "Escape") { cell.textContent = cell.dataset.orig; cell.blur(); }
    });
    cell.addEventListener("blur", async () => {
      const id = +cell.dataset.id, col = cell.dataset.col;
      let val = cell.textContent.trim();
      if (val === cell.dataset.orig) return;
      if (cell.dataset.type === "number" && val !== "") {
        const n = Number(String(val).replace(",", "."));
        if (isNaN(n)) { cell.textContent = cell.dataset.orig; return; }
        val = n;
      }
      if (val === "") val = null;
      cell.classList.add("saving");
      try {
        await saveCell(id, col, val);
        cell.dataset.orig = val == null ? "" : String(val);
        cell.classList.remove("saving");
        cell.classList.add("saved");
        setTimeout(() => cell.classList.remove("saved"), 1200);
      } catch (err) {
        cell.textContent = cell.dataset.orig;
        cell.classList.remove("saving");
        alert("Не удалось сохранить: " + err.message);
      }
    });
  });

  document.querySelectorAll('input[type="checkbox"][data-id]').forEach(cb => {
    cb.addEventListener("change", async () => {
      const id = +cb.dataset.id, col = cb.dataset.col, val = cb.checked;
      try {
        await saveCell(id, col, val);
        if (col === "checked") renderRows();   // чтобы фильтр «непроверенные» жил
      } catch (err) {
        cb.checked = !val;
        alert("Не удалось сохранить: " + err.message);
      }
    });
  });
}

/* ---------- Добавление ---------- */

document.getElementById("btn-add").addEventListener("click", async () => {
  const { data, error } = await sbAdmin
    .from("universities").insert([{ name: "Новый вуз" }]).select().single();
  if (error) return alert("Не удалось добавить: " + error.message);
  ALL_ROWS.push(data);
  ALL_ROWS.sort((a, b) => String(a.name).localeCompare(String(b.name), "ru"));
  buildCountryOptions();
  renderRows();
  const cell = document.querySelector(`.edit-cell[data-id="${data.id}"][data-col="name"]`);
  if (cell) { cell.focus(); document.execCommand && document.getSelection().selectAllChildren(cell); }
});

/* ---------- Удаление ---------- */

window.delRow = async (id, name) => {
  if (!confirm(`Удалить «${name}»?`)) return;
  const { error } = await sbAdmin.from("universities").delete().eq("id", id);
  if (error) return alert("Не удалось удалить: " + error.message);
  ALL_ROWS = ALL_ROWS.filter(r => r.id !== id);
  buildCountryOptions();
  renderRows();
};

/* ---------- Полная форма (ссылки и подробности) ---------- */

function buildForm(containerId, row) {
  document.getElementById(containerId).innerHTML = FIELDS.map(
    ([col, label, type]) => {
      const v = row[col] ?? "";
      return `<label class="field">${esc(label)}
        <input type="${type}" id="f-${col}" value="${esc(v)}"></label>`;
    }
  ).join("");
}

function collectForm() {
  const row = {};
  for (const [col, , ] of FIELDS) {
    const el = document.getElementById(`f-${col}`);
    row[col] = el.value.trim() === "" ? null : el.value.trim();
  }
  return row;
}

window.openEdit = async (id) => {
  const row = ALL_ROWS.find(r => r.id === id);
  if (!row) return;
  editingId = id;
  document.getElementById("edit-title").textContent = row.name || "Редактирование";
  buildForm("edit-form", row);
  document.getElementById("edit-box").style.display = "";
  document.getElementById("edit-box").scrollIntoView({ behavior: "smooth", block: "start" });
};

function closeEdit() {
  document.getElementById("edit-box").style.display = "none";
  editingId = null;
}

document.getElementById("btn-save").addEventListener("click", async () => {
  if (!editingId) return;
  const row = collectForm();
  const { error } = await sbAdmin.from("universities").update(row).eq("id", editingId);
  const errEl = document.getElementById("edit-error");
  if (error) { errEl.textContent = "Ошибка: " + error.message; return; }
  errEl.textContent = "";
  Object.assign(ALL_ROWS.find(r => r.id === editingId) || {}, row);
  closeEdit();
  renderRows();
});

document.getElementById("btn-cancel").onclick = closeEdit;
