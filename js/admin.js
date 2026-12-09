const sbAdmin = supabase.createClient(window.SUPABASE_URL, window.SUPABASE_KEY);

// Поля формы: [колонка в базе, подпись, тип]
const FIELDS = [
  ["name", "Название", "text"],
  ["country", "Страна", "text"],
  ["city", "Город", "text"],
  ["site_url", "Сайт", "url"],
  ["application_url", "Страница заявки", "url"],
  ["tuition_min", "Стоимость от, USD", "number"],
  ["tuition_max", "Стоимость до, USD", "number"],
  ["currency", "Валюта (USD/EUR/GBP)", "text"],
  ["tuition_text", "Стоимость текстом (если не число)", "text"],
  ["full_grant", "Полный грант", "checkbox"],
  ["max_aid_text", "Помощь/гранты (кратко)", "text"],
  ["deadline_early", "Дедлайн ранняя подача (ГГГГ-ММ-ДД)", "date"],
  ["deadline_main", "Дедлайн основная (ГГГГ-ММ-ДД)", "date"],
  ["qs_rank_world", "QS в мире", "text"],
  ["qs_rank_country", "QS в стране", "text"],
  ["english_req", "Английский (IELTS/TOEFL и т.п.)", "text"],
];

let editingId = null;

function esc(s) {
  return s == null ? "" : String(s)
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

// ---------- Вход / выход ----------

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
  buildForm("new-form", {});
  await loadRows();
}

// Проверяем сессию при открытии страницы
sbAdmin.auth.getSession().then(({ data }) => {
  if (data.session) showPanel();
});

// ---------- Таблица ----------

async function loadRows() {
  const { data, error } = await sbAdmin
    .from("universities").select("id, name, country").order("name");
  if (error) return alert("Не удалось загрузить список: " + error.message);
  document.getElementById("admin-count").textContent = "(" + data.length + ")";
  document.getElementById("admin-tbody").innerHTML = data.map(r => `
    <tr>
      <td>${esc(r.name)}</td>
      <td>${esc(r.country || "")}</td>
      <td>
        <button class="small" onclick="openEdit(${r.id})">✏️ Изменить</button>
        <button class="small danger" onclick="delRow(${r.id}, '${esc(r.name).replace(/'/g, "\\'")}')">🗑</button>
      </td>
    </tr>`).join("");
}

window.delRow = async (id, name) => {
  if (!confirm(`Удалить «${name}»?`)) return;
  const { error } = await sbAdmin.from("universities").delete().eq("id", id);
  if (error) return alert("Не удалось удалить: " + error.message);
  loadRows();
};

// ---------- Формы ----------

function buildForm(containerId, row) {
  document.getElementById(containerId).innerHTML = FIELDS.map(
    ([col, label, type]) => {
      const v = row[col] ?? "";
      if (type === "checkbox") {
        return `<label class="field"><input type="checkbox" id="f-${col}" ${v === true ? "checked" : ""}> ${esc(label)}</label>`;
      }
      return `<label class="field">${esc(label)}
        <input type="${type}" id="f-${col}" value="${esc(v)}"></label>`;
    }
  ).join("");
}

function collectForm() {
  const row = {};
  for (const [col, , type] of FIELDS) {
    const el = document.getElementById(`f-${col}`);
    if (type === "checkbox") row[col] = el.checked;
    else row[col] = el.value.trim() === "" ? null : el.value.trim();
  }
  return row;
}

// Добавление
document.getElementById("btn-save-new")?.addEventListener?.("click", () => {});

document.getElementById("new-form").addEventListener("change", () => {});
// Кнопка добавления собирается динамически вместе с формой:
// добавим её при построении — см. buildForm выше заменяем на appendNewBtn
function appendSaveButton(containerId, handler) {
  const btn = document.createElement("button");
  btn.textContent = containerId === "new-form" ? "Добавить" : "Сохранить";
  btn.onclick = handler;
  document.getElementById(containerId).appendChild(btn);
}

appendSaveButton("new-form", async () => {
  const row = collectForm();
  const { error } = await sbAdmin.from("universities").insert([row]);
  if (error) return alert("Не удалось добавить: " + error.message);
  document.getElementById("new-form").innerHTML = "";
  buildForm("new-form", {});
  appendSaveButton("new-form", arguments.callee);
  loadRows();
});

// Редактирование
window.openEdit = async (id) => {
  const { data, error } = await sbAdmin.from("universities").select("*").eq("id", id).single();
  if (error) return alert("Не удалось открыть запись: " + error.message);
  editingId = id;
  document.getElementById("edit-title").textContent = data.name || "Редактирование";
  buildForm("edit-form", data);
  appendSaveButton("edit-form", async () => {
    const row = collectForm();
    const { error: err } = await sbAdmin.from("universities").update(row).eq("id", id);
    const errEl = document.getElementById("edit-error");
    if (err) { errEl.textContent = err.message; return; }
    errEl.textContent = "";
    closeEdit();
    loadRows();
  });
  document.getElementById("edit-box").style.display = "";
  window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
};

function closeEdit() {
  document.getElementById("edit-box").style.display = "none";
  editingId = null;
}
document.getElementById("btn-cancel").onclick = closeEdit;
