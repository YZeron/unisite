# -*- coding: utf-8 -*-
"""
import_xlsx.py — импорт таблицы университетов из Excel в Supabase (PostgreSQL).
Запуск из корня проекта:  python scripts/import_xlsx.py
Требует: pandas, openpyxl, supabase, python-dotenv; файл .env с ключами.
"""
import re
import sys
import datetime as dt
from pathlib import Path

import pandas as pd
from dotenv import load_dotenv
from supabase import create_client

XLSX_PATH = Path(__file__).parent.parent / "data" / "Universities List.xlsx"
BATCH_SIZE = 50

# ---------- нормализация значений ----------

def clean(v):
    """None/пусто/'nan'/'N/A'/'-' -> None, иначе строка без пробелов по краям."""
    if v is None or (isinstance(v, float) and pd.isna(v)):
        return None
    s = str(v).replace("\xa0", " ").strip()
    return s if s and s.lower() not in ("nan", "n/a", "-") else None


def parse_rating(v):
    """'8' -> '8'; datetime(2021,5,1) -> '5-1' (Excel съел '5-1'); '(LAC)' -> is_lac=True."""
    if v is None or (isinstance(v, float) and pd.isna(v)):
        return None, False
    if isinstance(v, dt.datetime):
        return f"{v.month}-{v.day}", False
    s = str(v).strip()
    lac = "(LAC)" in s
    m = re.search(r"(\d+)", s.replace(" ", ""))
    return (m.group(1), lac) if m else (None, False)


def parse_admit(v):
    """0.052 / '10,7%' / '5%' -> доля (0..1) или None."""
    if v is None or (isinstance(v, float) and pd.isna(v)):
        return None
    if isinstance(v, (int, float)):
        x = float(v)
        return x if x <= 1 else x / 100
    s = str(v).strip().replace(",", ".").replace("%", "")
    try:
        x = float(s)
        return x if x <= 1 else x / 100
    except ValueError:
        return None


CURRENCY_RE = re.compile(r"(USD|EUR|GBP|AED|TRY|CNY|SEK|NOK|CZK|HUF|SGD|RMB|£|\$|€|¥)")
SYMBOL = {"$": "USD", "£": "GBP", "€": "EUR", "¥": "CNY"}

def parse_tuition(v):
    """-> (min, max, currency, текст-примечание). '13400' -> (13400, None, 'USD').
    '$2,000 -$3,000' -> (2000, 3000, 'USD', примечание)."""
    txt = clean(v)
    if txt is None:
        return None, None, None, None
    if isinstance(v, (int, float)) and not pd.isna(v):
        return int(v), None, "USD", None
    s = str(v)
    cur = "USD"
    m = CURRENCY_RE.search(s)
    if m:
        cur = SYMBOL.get(m.group(1), m.group(1).replace("RMB", "CNY"))
    s2 = re.sub(r"[,\u2019']", "", s)
    nums = [int(x) for x in re.findall(r"\d+", s2)]
    if not nums:
        return None, None, cur, txt
    note = txt if len(nums) > 1 or "per" in s.lower() else None
    return nums[0], (nums[1] if len(nums) > 1 else None), cur, note


MONTHS = {m: i for i, m in enumerate(
    ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1)}

def parse_deadline(v):
    """datetime | '22 Sep' | '5Sep' -> дата с ГОДОМ БЛИЖАЙШЕГО наступления
    (для напоминаний). Вернуть None, если распознать нельзя."""
    if v is None or (isinstance(v, float) and pd.isna(v)):
        return None
    if isinstance(v, dt.datetime):
        d = v.date()
    else:
        s = str(v).strip()
        m = re.search(r"(\d{1,2})\s*([A-Za-zА-Яа-я]{3})", s.replace(".", " "))
        if not m:
            return None
        mon = MONTHS.get(m.group(2).lower()[:3])
        if not mon:
            return None
        try:
            d = dt.date(2000, mon, int(m.group(1)))
        except ValueError:
            return None
    ref = dt.date.today()
    year = ref.year if (ref.month, ref.day) <= (d.month, d.day) else ref.year + 1
    return dt.date(year, d.month, d.day)


# ---------- маппинг колонок ----------

COLMAP = {
    "Университет": "name", "Страна": "country", "Город": "city",
    "Стоимость обучения (USD/год)": "tuition",
    "Процент Поступления": "admission_rate",
    "Максимальная Финансовая помощь (USD)": "max_aid",
    "Максимальная Финансовая помощь (€)": "max_aid",
    "Дают полный грант (обучение, проживание, перелет, питание) международным студентам?": "full_grant",
    "Дедлайн Ранней Подачи": "deadline_early",
    "Дедлайн Основной Подачи": "deadline",
    "TOEFL/IELTS": "english_req", "SAT": "sat_req", "Эссе": "essays",
    "Рекомендательные Письма": "rec_letters", "Стоимость Заявки": "app_fee",
    "Ссылка на заполнение заявки": "application_url",
    "Сайт Университета": "site_url", "Сайт Финансовой Помощи": "financial_aid_url",
    "Рейтинг по Стране": "qs_rank_country", "Рейтинг в Мире": "qs_rank_world",
    "Профессии": "programs", "Дополнительные Комментарии": "notes",
}


def read_records(xlsx_path):
    sheets = pd.read_excel(xlsx_path, sheet_name=None, header=None)
    records = []
    for sheet, d in sheets.items():
        hits = d.index[d.iloc[:, 0].astype(str).str.strip() == "Университет"]
        if len(hits) == 0:
            print(f"  ! лист {sheet}: заголовок не найден, пропущен")
            continue
        hdr_idx = hits[0]
        hdr = [clean(h) for h in d.iloc[hdr_idx]]
        for _, row in d.iloc[hdr_idx + 1:].iterrows():
            nm = clean(row[0])
            if nm is None or nm == "Университет":
                continue
            rec = {"sheet": sheet}
            for col, field in COLMAP.items():
                if col in hdr:
                    rec[field] = row[hdr.index(col)]
            records.append(rec)
    return records


def normalize(records):
    out = []
    for r in records:
        rec = {
            "name": clean(r.get("name")),
            "country": clean(r.get("country")) or r["sheet"],
            "city": clean(r.get("city")),
        }
        rmin, rmax, cur, txt = parse_tuition(r.get("tuition"))
        rec.update(tuition_min=rmin, tuition_max=rmax, currency=cur, tuition_text=txt)
        rec["admission_rate"] = parse_admit(r.get("admission_rate"))
        rec["max_aid_text"] = clean(r.get("max_aid"))
        g = clean(r.get("full_grant"))
        rec["full_grant"] = (True if g and g.lower() == "true"
                             else False if g and g.lower() == "false" else None)
        if rec["full_grant"] is None and g:
            rec["max_aid_text"] = (rec["max_aid_text"] + " | " if rec["max_aid_text"] else "") + g
        rec["deadline_early"] = parse_deadline(r.get("deadline_early"))
        rec["deadline_main"] = parse_deadline(r.get("deadline"))
        rec["deadline_early_text"] = (None if isinstance(r.get("deadline_early"), dt.datetime)
                                      else clean(r.get("deadline_early")))
        rec["deadline_main_text"] = (None if isinstance(r.get("deadline"), dt.datetime)
                                     else clean(r.get("deadline")))
        for f in ("english_req", "sat_req", "essays", "rec_letters", "app_fee",
                  "application_url", "site_url", "financial_aid_url", "programs", "notes"):
            rec[f] = clean(r.get(f))
        rc, lac = parse_rating(r.get("qs_rank_country"))
        rw, _ = parse_rating(r.get("qs_rank_world"))
        rec["qs_rank_country"], rec["is_lac"], rec["qs_rank_world"] = rc, lac, rw
        out.append(rec)
    return out


def main():
    load_dotenv()
    import os
    import time
    import urllib.request
    import httpx
    from supabase import ClientOptions

    in_ci = os.environ.get("GITHUB_ACTIONS") == "true"

    if not in_ci:
        PING_URL = os.environ["SUPABASE_URL"] + "/rest/v1/"

        def network_ok():
            ok = 0
            for _ in range(2):
                try:
                    urllib.request.urlopen(PING_URL, timeout=15)
                    ok += 1
                except urllib.error.HTTPError:
                    ok += 1  # 401 — тоже успех: сервер отвечает
                except Exception:
                    return False
            return ok == 2

        def wait_for_window(minutes=20):
            print("Жду открытое окно в сети...")
            for i in range(minutes):
                if network_ok():
                    print("  Сеть отвечает! Запускаю импорт.")
                    return
                print(f"  попытка {i+1}/{minutes}: сеть молчит, жду 60с...")
                time.sleep(60)
            raise RuntimeError("За отведённое время окно не открылось")

        wait_for_window()

    sb = create_client(
        os.environ["SUPABASE_URL"],
        os.environ["SUPABASE_SECRET_KEY"],
        options=ClientOptions(postgrest_client_timeout=60),
    )

    def retry(fn, attempts=8):
        for i in range(attempts):
            try:
                return fn.execute()
            except (httpx.ConnectTimeout, httpx.ReadTimeout,
                    httpx.ConnectError, httpx.RemoteProtocolError):
                wait = min(2 ** i, 60)
                print(f"Сбой сети, повтор {i+1}/{attempts} через {wait}с...")
                time.sleep(wait)
        raise RuntimeError("Сеть недоступна после всех повторов")

    print(f"Читаю {XLSX_PATH} ...")
    rows = normalize(read_records(XLSX_PATH))
    rows = [r for r in rows if r.get("name")]
    print(f"Собрано строк из Excel: {len(rows)}")

    # --- что можем заполнять (всё, кроме ключа name) ---
    FIELDS = [
        "country", "city", "tuition_min", "tuition_max", "currency",
        "tuition_text", "admission_rate", "max_aid_text", "full_grant",
        "deadline_early", "deadline_main", "deadline_early_text",
        "deadline_main_text", "english_req", "sat_req", "essays",
        "rec_letters", "app_fee", "application_url", "site_url",
        "financial_aid_url", "qs_rank_country", "qs_rank_world",
        "is_lac", "programs", "notes",
    ]

    print("Читаю текущую базу...")
    existing = retry(sb.table("universities").select("*")).data or []
    by_name = {}
    for e in existing:
        by_name.setdefault((e.get("name") or "").strip().lower(), e)
    print(f"В базе сейчас: {len(existing)} вузов")

    to_insert, updated, filled = [], 0, 0
    for r in rows:
        key = r["name"].strip().lower()
        cur = by_name.get(key)
        if cur is None:
            to_insert.append({k: v for k, v in r.items() if k != "sheet"})
            continue
        upd = {}
        for f in FIELDS:
            if r.get(f) is not None:
                dbv = cur.get(f)
                if dbv is None or dbv == "":
                    upd[f] = r[f]
        if upd:
            retry(sb.table("universities").update(upd).eq("id", cur["id"]))
            updated += 1
            filled += len(upd)

    # новые вузы — пачками
    added = 0
    for i in range(0, len(to_insert), BATCH_SIZE):
        chunk = to_insert[i:i + BATCH_SIZE]
        retry(sb.table("universities").insert(chunk))
        added += len(chunk)
        print(f"  добавлено {added}/{len(to_insert)}")

    print(f"Готово: обновлено вузов с дозаполнением — {updated}, "
          f"заполнено пустых полей — {filled}, добавлено новых — {added}. "
          f"Вручную заполненные поля не тронуты.")


if __name__ == "__main__":
    sys.exit(main())
