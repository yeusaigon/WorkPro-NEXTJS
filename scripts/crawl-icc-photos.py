#!/usr/bin/env python3
"""
Tự động thu thập toàn bộ album hình ảnh từ Cổng Thông tin & Truyền thông ICC (icc.iuh.edu.vn/web/)
Trích xuất: Tiêu đề sự kiện, Ngày chụp, Link Google Photos (photos.app.goo.gl), Link bài viết web, Ảnh đại diện thumbnail, và thống kê số lượng ảnh (photo_count).
Lưu vào public/data/icc_photos.json phục vụ tính năng Ghép nối link ảnh tự động cho Team Nhiếp ảnh.
"""

import json
import os
import re
import subprocess
import urllib.request
import urllib.error
from html import unescape
import concurrent.futures

WP_API_URL = "https://icc.iuh.edu.vn/web/wp-json/wp/v2/posts"
CATEGORY_PHOTO_ID = 68  # Category "Hình ảnh" của ICC
OUTPUT_FILE = os.path.join(os.path.dirname(__file__), "..", "public", "data", "icc_photos.json")
LATEST_OUTPUT_FILE = os.path.join(os.path.dirname(__file__), "..", "public", "data", "icc_photos_latest.json")

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
}

def clean_html(raw_html):
    if not raw_html:
        return ""
    clean = re.sub(r'<.*?>', '', raw_html)
    return unescape(clean).strip()

def detect_category(title):
    t = title.lower()
    if any(k in t for k in ["tốt nghiệp", "khai giảng", "bế giảng", "trao bằng"]):
        return "Lễ Khai giảng & Tốt nghiệp"
    if any(k in t for k in ["hội nghị", "doanh nghiệp", "kết nối", "tọa đàm"]):
        return "Hội nghị & Kết nối Doanh nghiệp"
    if any(k in t for k in ["hội thảo", "khoa học", "chuyển đổi số", "công nghệ"]):
        return "Hội thảo & Khoa học Công nghệ"
    if any(k in t for k in ["đảng", "chi bộ", "công đoàn", "viên chức", "lao động", "đại hội"]):
        return "Đảng bộ & Công đoàn"
    if any(k in t for k in ["đoàn", "hội", "sinh viên", "mùa hè xanh", "tình nguyện", "giải"]):
        return "Đoàn - Hội & Sinh viên"
    if any(k in t for k in ["khoa ", "viện ", "trung tâm "]):
        return "Hoạt động Khoa / Viện"
    return "Sự kiện & Hoạt động chung"

def extract_date(title, post_date_str):
    # Tìm định dạng [DD-MM-YYYY] hoặc [DD/MM/YYYY]
    m = re.search(r'\[(\d{1,2})[-/](\d{1,2})[-/](\d{4})\]', title)
    if m:
        day, month, year = m.groups()
        return f"{year}-{int(month):02d}-{int(day):02d}", f"{int(day):02d}/{int(month):02d}/{year}"

    if post_date_str:
        dt_part = post_date_str.split('T')[0]
        y, m, d = dt_part.split('-')
        return dt_part, f"{d}/{m}/{y}"

    return "", ""

def get_google_photos_meta(url):
    """
    Trích xuất số lượng ảnh và ảnh bìa từ Google Photos public shared album
    """
    if not url or "photos.app.goo.gl" not in url:
        return 0, ""
    try:
        out = subprocess.check_output(['curl', '-s', '-L', url], timeout=12).decode('utf-8', errors='ignore')
        pos = out.find("key: 'ds:1'")
        if pos != -1:
            sub = out[pos:pos+500000]
            m = re.search(r'data:\s*(\[.*?\])(?:,\s*sideChannel:|\}\);)', sub, re.DOTALL)
            if m:
                d = json.loads(m.group(1))
                d3 = d[3]
                count = d3[21] if len(d3) > 21 and isinstance(d3[21], int) else (len(d[1]) if len(d) > 1 and isinstance(d[1], list) else 0)
                cover = d3[4][0] if len(d3) > 4 and isinstance(d3[4], list) and len(d3[4]) > 0 else ''
                return count, cover
    except Exception:
        pass
    return 0, ""

def enrich_album_counts(albums, max_enrich=80, refresh_latest=15):
    limit = min(len(albums), max_enrich)
    print(f"Đang lấy/làm mới thống kê số lượng ảnh cho {limit} album gần nhất (luôn quét live {min(limit, refresh_latest)} album mới nhất)...")
    def worker(idx_item):
        idx, item = idx_item
        if not item.get("photo_link"):
            return item
        should_fetch = (idx < refresh_latest) or (not item.get("photo_count"))
        if should_fetch:
            count, cover = get_google_photos_meta(item["photo_link"])
            if count > 0:
                item["photo_count"] = count
            if cover and not item.get("cover_image"):
                item["cover_image"] = cover
        return item

    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as executor:
        enriched_first = list(executor.map(worker, enumerate(albums[:limit])))
    
    albums[:limit] = enriched_first
    return albums

def fetch_all_photos():
    print("Đang quét dữ liệu hình ảnh từ icc.iuh.edu.vn...")
    page = 1
    all_items = []

    while True:
        url = f"{WP_API_URL}?categories={CATEGORY_PHOTO_ID}&per_page=100&page={page}&_embed"
        req = urllib.request.Request(url, headers=HEADERS)
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                data = json.loads(resp.read().decode('utf-8'))
                if not data:
                    break

                for post in data:
                    raw_title = clean_html(post.get("title", {}).get("rendered", ""))
                    content_html = post.get("content", {}).get("rendered", "")
                    if not raw_title:
                        m_dt = re.search(r'data-title=["\']([^"\']+)["\']', content_html)
                        if m_dt:
                            raw_title = clean_html(m_dt.group(1))
                        else:
                            plain = clean_html(re.sub(r'LINK TẠI.*$', '', content_html, flags=re.S | re.I))
                            raw_title = plain.splitlines()[0].strip() if plain else f"Album #{post.get('id')}"

                    # 1. Trích xuất link Google Photos
                    photo_match = re.search(r'https?://photos\.app\.goo\.gl/[A-Za-z0-9_-]+', content_html)
                    photo_link = photo_match.group(0) if photo_match else ""

                    # 2. Trích xuất link Web gốc
                    web_link = post.get("link", "")

                    # 3. Trích xuất ngày
                    post_date = post.get("date", "")
                    iso_date, display_date = extract_date(raw_title, post_date)

                    # 4. Làm sạch tiêu đề (bỏ tiền tố [DD-MM-YYYY])
                    clean_title = re.sub(r'^\s*\[\d{1,2}[-/]\d{1,2}[-/]\d{4}\]\s*', '', raw_title).strip()
                    if not clean_title:
                        clean_title = raw_title

                    # 5. Phân loại
                    category = detect_category(clean_title)

                    # 6. Ảnh đại diện thumbnail
                    thumbnail = ""
                    try:
                        fmedia = post.get("_embedded", {}).get("wp:featuredmedia", [])
                        if fmedia and isinstance(fmedia, list) and len(fmedia) > 0:
                            thumbnail = fmedia[0].get("source_url", "")
                    except Exception:
                        pass

                    all_items.append({
                        "id": post.get("id"),
                        "title": clean_title,
                        "raw_title": raw_title,
                        "date": iso_date,
                        "display_date": display_date,
                        "category": category,
                        "photo_link": photo_link,
                        "web_link": web_link,
                        "thumbnail": thumbnail,
                        "photo_count": 0,
                        "cover_image": ""
                    })

                print(f"  -> Đã tải trang {page} ({len(data)} bài viết)...")
                page += 1

        except urllib.error.HTTPError as e:
            if e.code == 400:
                print("Đã duyệt hết tất cả các trang.")
                break
            else:
                print(f"Lỗi HTTP {e.code}: {e}")
                break
        except Exception as e:
            print(f"Lỗi kết nối: {e}")
            break

    # Sắp xếp theo ngày giảm dần, ưu tiên bài mới đăng cùng ngày
    all_items.sort(key=lambda x: (x["date"], x.get("id") or 0), reverse=True)
    return all_items

if __name__ == "__main__":
    # Đọc dữ liệu đã có để tái sử dụng photo_count nếu có sẵn
    existing_map = {}
    if os.path.exists(OUTPUT_FILE):
        try:
            with open(OUTPUT_FILE, "r", encoding="utf-8") as f:
                for item in json.load(f):
                    if item.get("photo_link"):
                        existing_map[item["photo_link"]] = item
        except Exception:
            pass

    items = fetch_all_photos()
    if not items:
        # Nếu API không phản hồi (offline/chặn), nạp lại từ existing
        items = list(existing_map.values())
        items.sort(key=lambda x: x["date"], reverse=True)

    # Khôi phục các photo_count đã từng lấy
    for item in items:
        pl = item.get("photo_link")
        if pl and pl in existing_map:
            if existing_map[pl].get("photo_count"):
                item["photo_count"] = existing_map[pl]["photo_count"]
            if existing_map[pl].get("cover_image"):
                item["cover_image"] = existing_map[pl]["cover_image"]

    # Bổ sung photo count cho 80 album gần nhất và luôn làm mới 15 album mới nhất
    items = enrich_album_counts(items, max_enrich=80, refresh_latest=15)

    # Đảm bảo thư mục tồn tại
    os.makedirs(os.path.dirname(OUTPUT_FILE), exist_ok=True)
    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(items, f, ensure_ascii=False, indent=2)

    # Xuất bản gọn nhẹ riêng cho Trang chủ (chỉ 15 album gần nhất + tổng số)
    with open(LATEST_OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump({"totalCount": len(items), "items": items[:15]}, f, ensure_ascii=False, indent=2)

    valid_photo_links = sum(1 for x in items if x["photo_link"])
    with_counts = sum(1 for x in items if x.get("photo_count", 0) > 0)
    print(f"Hoàn thành! Đã lưu {len(items)} album vào {OUTPUT_FILE} và {len(items[:15])} album mới nhất vào {LATEST_OUTPUT_FILE}")
    print(f"Số album có link Google Photos: {valid_photo_links}/{len(items)}")
    print(f"Số album đã có thống kê số lượng ảnh: {with_counts}")
