// Клиент Supabase и запросы каталога
const sb = supabase.createClient(window.SUPABASE_URL, window.SUPABASE_KEY);

async function loadUniversities() {
  const { data, error } = await sb
    .from("universities")
    .select("*")
    .order("name");
  if (error) throw error;
  return data;
}