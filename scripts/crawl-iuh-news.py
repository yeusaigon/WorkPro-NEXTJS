#!/usr/bin/env python3
"""
Tự động thu thập tin tức, thông báo, nghiên cứu và hợp tác từ Cổng thông tin IUH (iuh.edu.vn)
Nguồn:
1. https://iuh.edu.vn/vi/tin-tuc.html (Tin tức chính thức)
2. https://iuh.edu.vn/vi/thong-bao.html (Thông báo điều hành & sinh viên)
3. https://iuh.edu.vn/vi/nghien-cuu.html (Tin tức Nghiên cứu & ĐMST)
4. https://iuh.edu.vn/vi/hop-tac.html (Tin tức Hợp tác Doanh nghiệp & Quốc tế)
Phân loại theo 10 Trụ cột chiến lược của IUH và lưu vào public/data/iuh_news.json
"""

import json
import os
import re
import urllib.request
import urllib.parse
from html import unescape
from concurrent.futures import ThreadPoolExecutor

BASE_URL = "https://iuh.edu.vn"
OUT_FILE = os.path.join(os.path.dirname(__file__), "..", "public", "data", "iuh_news.json")

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
}

# 10 Trụ cột chiến lược phân loại
PILLARS = [
    ("1. Đào tạo & ĐBCL", ["chương trình đào tạo", "chuẩn đầu ra", "abet", "aun-qa", "fibaa", "kiểm định", "sau đại học", "thạc sĩ", "tiến sĩ", "tốt nghiệp", "trao bằng", "học liệu", "thư viện"]),
    ("2. Tuyển sinh & Khảo thí", ["đề án tuyển sinh", "tuyển sinh", "xét tuyển", "open day", "đánh giá năng lực", "điểm chuẩn", "nhập học", "tân sinh viên", "hướng nghiệp", "học bổng"]),
    ("3. Nghiên cứu & ĐMST", ["hội thảo quốc tế", "hội thảo khoa học", "scopus", "isi", "bài báo", "sáng chế", "nckh", "euréka", "nghiệm thu", "jst-iuh", "chuyển giao công nghệ", "nghiên cứu"]),
    ("4. Hợp tác Doanh nghiệp", ["ký kết hợp tác", "mou", "moa", "ngày hội việc làm", "job fair", "doanh nghiệp", "tài trợ", "thực tập", "ojt", "alumni", "cựu sinh viên"]),
    ("5. Hợp tác Quốc tế", ["quốc tế", "lãnh sự quán", "đại sứ quán", "trao đổi sinh viên", "du học", "summer camp", "usaid", "jica", "song bằng", "đối tác nước ngoài"]),
    ("6. CSVC & Chuyển đổi số", ["khánh thành", "phòng thí nghiệm", "xưởng thực hành", "giảng đường", "smart classroom", "thư viện", "chuyển đổi số", "app sinh viên", "ký túc xá", "pccc", "sân bóng"]),
    ("7. Đoàn - Hội & Sinh viên", ["mùa hè xanh", "tình nguyện", "sinh viên 5 tốt", "khởi nghiệp", "startup", "robocon", "icpc", "hội thao", "văn nghệ", "thủ lĩnh", "hiến máu"]),
    ("8. Đảng bộ & Công đoàn", ["đảng bộ", "chi bộ", "đảng viên", "viên chức", "người lao động", "công đoàn", "bổ nhiệm", "hội đồng trường", "20/11", "nhà giáo", "20/10", "8/3"]),
    ("9. Xếp hạng & Thành tựu", ["xếp hạng", "the world", "qs asia", "qs world", "ui greenmetric", "giáo sư", "phó giáo sư", "huân chương", "bằng khen", "top 2%", "bộ công thương"]),
    ("10. Dấu ấn 70 năm & Trách nhiệm XH", ["70 năm", "1956 - 2026", "tuổi 70", "nhà tình thương", "nhà tình nghĩa", "cứu trợ", "bão lũ", "net zero", "xã hội"])
]

def clean_html(text):
    if not text:
        return ""
    clean = re.sub(r'<.*?>', '', text)
    return unescape(clean).strip()

def classify_title(title, default_pillar="10. Dấu ấn 70 năm & Trách nhiệm XH"):
    t_lower = title.lower()
    for pillar, keys in PILLARS:
        for k in keys:
            if k in t_lower:
                return pillar
    return default_pillar

def scrape_url(url, section_slug, section_type, section_label, default_pillar, max_pages=6):
    items = []
    seen = set()

    for p in range(max_pages):
        page_url = f"{url}/p={p}" if p > 0 else url
        try:
            req = urllib.request.Request(page_url, headers=HEADERS)
            html = urllib.request.urlopen(req, timeout=15).read().decode('utf-8')
            cards = re.split(r'<div\s+class=[\"\x27][^\"\x27]*group\s+bg-white', html)

            for c in cards[1:]:
                # Khớp chính xác các link thuộc phân hệ chuyên mục để tránh widget sidebar
                m_link = re.search(rf'href=[\"\x27](vi/{section_slug}/[^\"\x27]+\.html)[\"\x27]', c)
                if not m_link:
                    continue
                link_path = m_link.group(1)
                if link_path in seen:
                    continue

                m_date = re.search(r'(\d{2}/\d{2}/\d{4})', c)
                display_date = m_date.group(1) if m_date else ''
                if not display_date:
                    continue

                m_title = re.search(r'<h[34][^>]*>(.*?)</h[34]>', c, re.DOTALL)
                m_alt = re.search(r'alt=[\"\x27]([^\"\x27]+)[\"\x27]', c)
                title = clean_html(m_title.group(1)) if m_title else (clean_html(m_alt.group(1)) if m_alt else '')
                if len(title) < 15:
                    continue

                m_img = re.search(r'src=[\"\x27]([^\"\x27]+)[\"\x27]', c)
                img_src = m_img.group(1) if m_img else '/assets/news-placeholder.jpg'

                seen.add(link_path)
                d, m, y = display_date.split('/')
                iso_date = f"{y}-{m}-{d}"

                full_link = f"{BASE_URL}/{link_path}"
                full_thumb = f"{BASE_URL}{img_src}" if img_src.startswith('/') else img_src

                category = classify_title(title, default_pillar)

                items.append({
                    "id": f"iuh-{y}{m}{d}-{len(items)+1:03d}",
                    "title": title,
                    "date": iso_date,
                    "display_date": display_date,
                    "link": full_link,
                    "thumbnail": full_thumb,
                    "type": section_type,
                    "type_label": section_label,
                    "category": category
                })
        except Exception as e:
            print(f"Error {page_url}: {e}")
            break

    return items

def fetch_item_views(item):
    url = item.get("link")
    if not url:
        item["views"] = 0
        return item
    try:
        encoded_url = urllib.parse.quote(url, safe=":/?&=#")
        req = urllib.request.Request(encoded_url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=8) as resp:
            html = resp.read().decode("utf-8", errors="ignore")
        m = re.search(r'</svg>\s*([\d\.,]+)\s*lượt\s*xem', html, re.IGNORECASE)
        if not m:
            m = re.search(r'([\d\.,]+)\s*lượt\s*xem\s*</div>\s*</div>\s*</div>\s*</article>', html, re.IGNORECASE)
        if not m:
            m = re.search(r'([\d\.,]+)\s*lượt\s*xem', html, re.IGNORECASE)
        if m:
            item["views"] = int(m.group(1).replace(".", "").replace(",", ""))
        else:
            item["views"] = 0
    except Exception:
        item["views"] = 0
    return item

def main():
    print("=== THU THẬP DỮ LIỆU TỪ CỔNG THÔNG TIN IUH ===")
    existing_views_map = {}
    if os.path.exists(OUT_FILE):
        try:
            with open(OUT_FILE, "r", encoding="utf-8") as f:
                for old_it in json.load(f):
                    if old_it.get("link"):
                        existing_views_map[old_it["link"]] = old_it.get("views", 0) or 0
        except Exception:
            pass

    news = scrape_url("https://iuh.edu.vn/vi/tin-tuc.html", "tin-tuc", "tin_tuc", "Tin tức", "10. Dấu ấn 70 năm & Trách nhiệm XH", 8)
    print(f"-> Thu thập được {len(news)} bài Tin tức")

    tb = scrape_url("https://iuh.edu.vn/vi/thong-bao.html", "thong-bao", "thong_bao", "Thông báo", "1. Đào tạo & ĐBCL", 6)
    print(f"-> Thu thập được {len(tb)} bài Thông báo")

    nc = scrape_url("https://iuh.edu.vn/vi/nghien-cuu.html", "nghien-cuu", "nghien_cuu", "Nghiên cứu", "3. Nghiên cứu & ĐMST", 6)
    print(f"-> Thu thập được {len(nc)} bài Nghiên cứu")

    ht = scrape_url("https://iuh.edu.vn/vi/hop-tac.html", "hop-tac", "hop_tac", "Hợp tác", "4. Hợp tác Doanh nghiệp", 6)
    print(f"-> Thu thập được {len(ht)} bài Hợp tác")

    all_dict = {}
    for it in news + tb + nc + ht:
        all_dict[it["link"]] = it

    all_list = list(all_dict.values())
    all_list.sort(key=lambda x: x["date"], reverse=True)

    if len(all_list) == 0 or (len(existing_views_map) >= 50 and len(all_list) < 10):
        print(f"Cảnh báo: Chỉ thu thập được {len(all_list)} bài (dữ liệu cũ có {len(existing_views_map)} bài), giữ nguyên {OUT_FILE} để tránh mất dữ liệu do lỗi mạng.")
        return

    print(f"-> Đang lấy lượt xem thực tế cho {len(all_list)} bài viết...")
    with ThreadPoolExecutor(max_workers=15) as executor:
        all_list = list(executor.map(fetch_item_views, all_list))

    # Bảo toàn lượt xem cũ nếu bài viết tạm thời timeout khi quét
    for it in all_list:
        prev_views = existing_views_map.get(it.get("link", ""), 0)
        if prev_views > (it.get("views", 0) or 0):
            it["views"] = prev_views

    total_views = sum(i.get("views", 0) for i in all_list)
    print(f"-> Tổng lượt xem ghi nhận: {total_views:,}")

    os.makedirs(os.path.dirname(OUT_FILE), exist_ok=True)
    with open(OUT_FILE, "w", encoding="utf-8") as f:
        json.dump(all_list, f, ensure_ascii=False, indent=2)

    print(f"=> Tổng cộng đã lưu {len(all_list)} bài viết vào: {OUT_FILE}")

if __name__ == "__main__":
    main()
