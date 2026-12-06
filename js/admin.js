// Логин и добавление вуза
async function adminLogin(email, password) {
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) return false;
  // RLS сам проверит права: если юзер не в admin_users, select вернёт пусто
  const { data: me } = await sb.from("admin_users").select("user_id");
  return me && me.length > 0;
}

async function addUniversity(fields) {
  const { error } = await sb.from("universities").insert(fields);
  if (error) throw error;
}