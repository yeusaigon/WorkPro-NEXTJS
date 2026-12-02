#!/usr/bin/env python3
"""
Tự động quét danh mục các tuần công tác (tab sheet + GID) từ Google Sheet Lịch ICC
và lưu vào public/data/sheet_weeks.json để web luôn nhận diện được các tuần mới tạo.
"""

import json
import os
import re
import urllib.request

SHEET_ID = "1KErvUkgKwXwgfXdabd_-Z05OnbIgh9iw99eDwWVnJbs"
HTMLVIEW_URL = f"https://docs.google.com/spreadsheets/d/{SHEET_ID}/htmlview"
OUT_FILE = os.path.join(os.path.dirname(__file__), "..", "public", "data", "sheet_weeks.json")

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
}


def sync_weeks():
    print("Đang quét danh mục tuần từ Google Sheet Lịch công tác ICC...")
    req = urllib.request.Request(HTMLVIEW_URL, headers=HEADERS)
    html = urllib.request.urlopen(req, timeout=20).read().decode("utf-8", errors="ignore")

    matches = re.findall(
        r'name:\s*"([^"]+)",\s*pageUrl:\s*"[^"]+",\s*gid:\s*"(\d+)"',
        html,
    )

    weeks = []
    seen_gids = set()
    for raw_name, gid in matches:
        if gid in seen_gids:
            continue
        clean_name = raw_name.replace("\\/", "/").strip()
        m = re.search(
            r"Tuần\s*(\d+)\s*\((\d{1,2}/\d{1,2})\s*[-–]\s*(\d{1,2}/\d{1,2})\)",
            clean_name,
            re.IGNORECASE,
        )
        if not m:
            continue

        seen_gids.add(gid)
        week_num = int(m.group(1))
        s_parts = m.group(2).split("/")
        e_parts = m.group(3).split("/")
        s_date = f"{int(s_parts[0]):02d}/{int(s_parts[1]):02d}"
        e_date = f"{int(e_parts[0]):02d}/{int(e_parts[1]):02d}"

        weeks.append(
            {
                "gid": gid,
                "name": f"Tuần {week_num:02d} ({s_date}-{e_date})",
                "week": week_num,
                "startDate": s_date,
                "endDate": e_date,
            }
        )

    if not weeks:
        print("Cảnh báo: Không trích xuất được tab tuần nào, giữ nguyên dữ liệu cũ.")
        return

    os.makedirs(os.path.dirname(OUT_FILE), exist_ok=True)
    with open(OUT_FILE, "w", encoding="utf-8") as f:
        json.dump(weeks, f, ensure_ascii=False, indent=2)

    print(f"=> Đã đồng bộ {len(weeks)} tuần vào {OUT_FILE} (Mới nhất: {weeks[0]['name']})")


if __name__ == "__main__":
    sync_weeks()
