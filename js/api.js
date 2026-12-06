// Запросы для каталога
async function getUniversities(filters = {}) {
  let q = sb.from("universities").select("*").order("qs_rank_world", { nullsFirst: false });
  if (filters.country)      q = q.eq("country", filters.country);
  if (filters.maxTuition)   q = q.lte("tuition_usd", filters.maxTuition);
  if (filters.fullGrant)    q = q.eq("full_grant", true);
  if (filters.deadlineBefore) q = q.lte("deadline", filters.deadlineBefore);
  const { data, error } = await q;
  if (error) throw error;
  return data;
}