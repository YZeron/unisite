import pandas as pd
from dotenv import load_dotenv
from supabase import create_client
import os

load_dotenv()  # SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY из .env
sb = create_client(os.environ["SUPABASE_URL"],
                   os.environ["SUPABASE_SERVICE_ROLE_KEY"])

df = pd.read_excel("data/Universities List.xlsx")
# дальше — разбор вашей структуры: парсинг "#9(LAC)" в is_lac и qs_rank_country,
# цены в локальных валютах -> tuition_local + currency, дедлайны -> date
records = []  # список словарей по колонкам таблицы universities

for chunk in [records[i:i+50] for i in range(0, len(records), 50)]:
    sb.table("universities").insert(chunk).execute()
