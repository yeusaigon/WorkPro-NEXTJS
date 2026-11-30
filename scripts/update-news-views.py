#!/usr/bin/env python3
"""
Cập nhật số lượt xem (View Counts) trực tiếp từ Cổng thông tin IUH (iuh.edu.vn)
cho toàn bộ bài viết trong public/data/iuh_news.json
"""

import json
import os
import re
import time
import urllib.request
import urllib.parse
from concurrent.futures import ThreadPoolExecutor

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JSON_FILE = os.path.join(BASE_DIR, "public", "data", "iuh_news.json")

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
}

def fetch_single_view(item):
    url = item.get("link")
    if not url:
        return item
    try:
        encoded_url = urllib.parse.quote(url, safe=":/?&=#")
        req = urllib.request.Request(encoded_url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=10) as resp:
            html = resp.read().decode("utf-8", errors="ignore")
        
        # Pattern 1: sau icon eye SVG
        m = re.search(r'</svg>\s*([\d\.,]+)\s*lượt\s*xem', html, re.IGNORECASE)
        if not m:
            # Pattern 2: trước thẻ đóng </article>
            m = re.search(r'([\d\.,]+)\s*lượt\s*xem\s*</div>\s*</div>\s*</div>\s*</article>', html, re.IGNORECASE)
        if not m:
            # Pattern 3: khớp lượt xem bất kỳ trong nội dung
            m = re.search(r'([\d\.,]+)\s*lượt\s*xem', html, re.IGNORECASE)

        if m:
            clean_digits = m.group(1).replace(".", "").replace(",", "")
            item["views"] = int(clean_digits)
        else:
            if "views" not in item:
                item["views"] = 0
    except Exception as e:
        if "views" not in item:
            item["views"] = 0
    return item

def main():
    if not os.path.exists(JSON_FILE):
        print(f"Lỗi: Không tìm thấy tệp {JSON_FILE}")
        return

    print("=== CẬP NHẬT LƯỢT XEM TIN TỨC & THÔNG BÁO IUH ===")
    with open(JSON_FILE, "r", encoding="utf-8") as f:
        items = json.load(f)

    print(f"-> Đang quét lượt xem cho {len(items)} bài viết...")
    start_time = time.time()

    with ThreadPoolExecutor(max_workers=15) as executor:
        updated_items = list(executor.map(fetch_single_view, items))

    total_views = sum(i.get("views", 0) for i in updated_items)
    with_views = sum(1 for i in updated_items if i.get("views", 0) > 0)

    with open(JSON_FILE, "w", encoding="utf-8") as f:
        json.dump(updated_items, f, ensure_ascii=False, indent=2)

    elapsed = time.time() - start_time
    print(f"=> Hoàn thành trong {elapsed:.2f}s!")
    print(f"=> Đã cập nhật lượt xem: {with_views}/{len(items)} bài viết. Tổng lượt xem: {total_views:,}")

if __name__ == "__main__":
    main()
