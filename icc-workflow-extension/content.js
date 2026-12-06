/**
 * ICC WorkFlow - Content Script cho trang Lịch công tác ICC Online (icc.iuh.edu.vn)
 * Phiên bản v2.3.0 - Đồng bộ Thông minh & Chống trùng lặp:
 * - Modal chọn Tháng / Năm linh hoạt (cho cả 2 tính năng: Đẩy sang ICC WorkFlow & Xuất file Excel)
 * - Bộ lọc chống trùng lặp 2 lớp: bỏ qua sự kiện đã đồng bộ trước đó tại extension + đối soát trực tiếp cơ sở dữ liệu trên ICC WorkFlow
 * - Thuật toán duyệt tuần 1 chiều SIÊU TỐC: Lùi về tuần đầu tháng rồi tiến 1 mạch qua các tuần (1 - 2 giây)
 * - Khắc phục triệt để lỗi HTTP ERROR 431 bằng cơ chế URL Hash (#import_icc=...) & window.name
 * - Xuất file Excel (.xlsx) chuẩn SheetJS gọn nhẹ, rõ ràng và tải về tức thì
 */

(function () {
  'use strict';

  if (window.__ICC_WORKFLOW_EXTENSION_LOADED__) return;
  window.__ICC_WORKFLOW_EXTENSION_LOADED__ = true;

  const STORAGE_KEY_DEST = 'icc_workflow_dest_url';
  const STORAGE_KEY_SYNC_LEDGER = 'icc_workflow_synced_ledger_v1';

  function getSavedDestination() {
    return localStorage.getItem(STORAGE_KEY_DEST) || 'http://localhost:3000/admin/';
  }

  function setSavedDestination(url) {
    localStorage.setItem(STORAGE_KEY_DEST, url);
  }

  function loadSyncLedger() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_SYNC_LEDGER);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveSyncLedger(ledger) {
    try {
      localStorage.setItem(STORAGE_KEY_SYNC_LEDGER, JSON.stringify(ledger));
    } catch {
      // Safe ignore when storage quota is tight
    }
  }

  function getLedgerBucketKey(destUrl, month, year) {
    const cleanDest = (destUrl || '').trim().replace(/\/+$/, '').toLowerCase();
    return `${cleanDest}|${year}-${String(month).padStart(2, '0')}`;
  }

  function makeEventFingerprint(ev) {
    const dateKey = (ev.endDate || ev.startDate || ev.date || '').trim();
    const normTitle = normalizeEventTitle(ev.title || '');
    return `${dateKey}::${normTitle}`;
  }

  function getBucketSyncedCount(destUrl, month, year) {
    const ledger = loadSyncLedger();
    const list = ledger[getLedgerBucketKey(destUrl, month, year)];
    return Array.isArray(list) ? list.length : 0;
  }

  function recordSyncedEvents(destUrl, month, year, events) {
    if (!events || !events.length) return;
    const ledger = loadSyncLedger();
    const key = getLedgerBucketKey(destUrl, month, year);
    const existing = new Set(Array.isArray(ledger[key]) ? ledger[key] : []);
    events.forEach((ev) => existing.add(makeEventFingerprint(ev)));
    ledger[key] = Array.from(existing).slice(-500);
    saveSyncLedger(ledger);
  }

  function clearBucketLedger(destUrl, month, year) {
    const ledger = loadSyncLedger();
    delete ledger[getLedgerBucketKey(destUrl, month, year)];
    saveSyncLedger(ledger);
  }

  // Bộ 150+ kịch bản từ khóa phân loại chuẩn ICC (trả về Category ID chuẩn của hệ thống)
  const ICC_RULES = [
    {
      cat: 'tot_nghiep',
      keywords: [
        'tốt nghiệp', 'lễ tốt nghiệp', 'trao bằng', 'bế giảng', 'lễ bế giảng', 'nhận bằng tốt nghiệp', 'nhận bằng',
        'cử nhân', 'kỹ sư', 'thạc sĩ', 'tiến sĩ',
        'khoảnh khắc tốt nghiệp', 'khoảnh khắc (vinh danh', 'chụp hình cử nhân', 'chụp hình tốt nghiệp',
        'vinh danh tốt nghiệp', 'thủ khoa tốt nghiệp', 'lễ trao bằng tốt nghiệp',
        'khai giảng', 'lễ khai giảng', 'năm học mới', 'ngày truyền thống',
        'kỷ niệm thành lập trường', 'kỷ niệm thành lập', '70 năm iuh', 'kỷ niệm 70 năm',
        'ngày nhà giáo', 'ngày nhà giáo việt nam', '20/11', 'tri ân thầy cô', 'tri ân người khai sáng',
        'lễ trao tặng xe', 'trao tặng xe', 'ngân hàng agribank', 'agribank', 'tài trợ xe ô tô', 'xe ô tô',
        'khánh thành công trình', 'lễ khánh thành', 'khánh thành', 'công trình thể dục', 'thể dục thể thao sinh viên',
        'khởi công', 'lễ khởi công', 'cất nóc', 'lễ cất nóc', 'lễ công bố', 'lễ ra mắt', 'gắn biển công trình',
        'tiếp nhận tài trợ', 'bàn giao công trình', 'bàn giao xe',
        'chấm áo cưới', 'áo cưới', 'khoa may - tt', 'khoa may - thời trang', 'trình diễn thời trang', 'fashion show',
        'hội nghị viên chức', 'hội nghị người lao động', 'đại hội đại biểu', 'đại hội đoàn',
        'đại hội hội sinh viên', 'đại hội công đoàn', 'họp btc', 'ban tổ chức lễ', 'ban tổ chức sự kiện', 'tổng duyệt lễ',
        'backdrop nhà e', 'sảnh nhà h', 'sảnh nhà e', 'sân trường toàn cảnh', 'hội trường a', 'hội trường e',
      ],
    },
    {
      cat: 'tuyen_sinh',
      keywords: [
        'tuyển sinh', 'tư vấn tuyển sinh', 'ngày hội tuyển sinh', 'open day',
        'hướng nghiệp', 'tư vấn hướng nghiệp', 'thpt tham quan', 'học sinh tham quan',
        'tiếp đoàn thpt', 'đón trường thpt', 'đoàn học sinh', 'học sinh thpt', 'đoàn thpt',
        'cẩm nang tuyển sinh', 'quảng bá tuyển sinh', 'livestream tuyển sinh', 'tư vấn trực tuyến',
        'giới thiệu ngành', 'chương trình đào tạo iuh', 'đề án tuyển sinh', 'xét tuyển',
        'ngày hội việc làm & tuyển sinh', 'ngày hội việc làm', 'job fair', 'phỏng vấn tuyển dụng',
        'kết nối việc làm', 'hướng nghiệp việc làm',
      ],
    },
    {
      cat: 'dang_vien',
      keywords: [
        'chi bộ', 'chi bộ 1', 'chi bộ 2', 'chi bộ 3', 'đảng bộ', 'đảng ủy',
        'họp chi bộ', 'sinh hoạt chi bộ', 'kiểm điểm đảng viên', 'báo cáo kiểm điểm cá nhân', 'báo cáo kiểm điểm đảng viên',
        'học tập nghị quyết', 'nghị quyết trung ương', 'kết nạp đảng', 'chuyển đảng chính thức',
        'đánh giá đảng viên', 'phân loại đảng viên', 'hồ sơ đảng viên', 'lý luận chính trị', 'bồi dưỡng lý luận',
        'đảng viên mới', 'công tác đảng', 'đảng phí',
      ],
    },
    {
      cat: 'thiet_bi',
      keywords: [
        'màn hình led', 'màn hình led nhà h', 'màn hình led nhà e', 'led nhà h', 'led nhà e', 'cấu hình thiết bị',
        'bảo trì máy ảnh', 'bảo dưỡng máy ảnh', 'thiết bị media', 'mua sắm thiết bị', 'tài sản năm',
        'phòng studio', 'studio', 'phòng thu', 'phòng thu âm', 'thiết bị esec', 'test cấu hình',
        'thẻ nhớ', 'pin máy ảnh', 'ống kính', 'lens máy ảnh', 'camera', 'micro', 'chân máy', 'tripod', 'gimbal',
        'bảo dưỡng máy tính', 'kiểm kê tài sản', 'thanh lý thiết bị', 'sửa chữa thiết bị', 'hạ tầng kỹ thuật',
      ],
    },
    {
      cat: 'phoi_hop',
      keywords: [
        'phối hợp', 'hỗ trợ khoa', 'hỗ trợ viện', 'hỗ trợ phòng', 'hỗ trợ trung tâm',
        'viện khoa học công nghệ', 'khoa khoa học sức khoẻ', 'khoa công nghệ thông tin', 'khoa cntt',
        'khoa công nghệ hoá học', 'khoa hoá', 'viện tài chính kế toán', 'khoa công nghệ điện', 'khoa điện',
        'khoa công nghệ động lực', 'khoa động lực', 'viện sinh học', 'khoa luật', 'khoa cơ khí',
        'khoa thương mại du lịch', 'khoa tmdl', 'khoa quản trị kinh doanh', 'khoa qtkd', 'khoa ngoại ngữ',
        'phòng đào tạo', 'phòng ctsv', 'phòng công tác sinh viên', 'phòng qlkh', 'phòng qlcl', 'phòng tchc',
        'đoàn trường', 'hội sinh viên', 'công đoàn trường',
        'đoàn kiểm định', 'kiểm định aun-qa', 'aun-qa', 'kiểm định abet', 'abet', 'kiểm định moet', 'moet', 'đánh giá ngoài',
        'ký kết mou', 'ký kết hợp tác', 'tiếp đoàn doanh nghiệp', 'học bổng doanh nghiệp', 'trao học bổng',
        'hội thảo khoa học', 'tọa đàm khoa học', 'hội nghị khoa học',
        'đơn vị bên ngoài thăm', 'chúc mừng iuh', 'đối tác thăm', 'đoàn quốc tế',
      ],
    },
    {
      cat: 'tin_bai',
      keywords: [
        'cập nhật tin tức', 'tin tức trên website', 'viết bài', 'tin bài', 'bài viết',
        'website iuh', 'cổng thông tin', 'bản tin nội bộ', 'thông cáo báo chí',
        'bài viết tuyên truyền', 'đưa tin', 'biên tập tin tức', 'duyệt bài', 'đăng bài', 'đăng tin',
        'bài phỏng vấn', 'chuyên mục truyền thông',
      ],
    },
    {
      cat: 'chup_hinh',
      keywords: [
        'chụp hình', 'chụp ảnh', 'nhiếp ảnh', 'quay phim', 'ghi hình',
        'dựng video', 'recap video', 'clip tuyên truyền', 'trailer', 'teaser',
        'livestream', 'phát sóng trực tiếp', 'thiết kế poster', 'thiết kế banner',
        'thiết kế backdrop', 'standee', 'infographic', 'chọn hình ảnh',
        'chụp đón khách', 'chụp lãnh đạo', 'chụp toàn cảnh', 'bộ ảnh sự kiện',
        'xử lý ảnh', 'retouch', 'flycam', 'media', 'phóng sự ảnh', 'quay talkshow',
      ],
    },
    {
      cat: 'ke_hoach',
      keywords: [
        'kế hoạch công tác tháng tới', 'kế hoạch tháng tới', 'kế hoạch công việc tháng',
        'kế hoạch tháng 12', 'kế hoạch tháng 1', 'kế hoạch tháng 2', 'kế hoạch tháng 3',
        'làm báo cáo tháng', 'báo cáo tháng 11 + kế hoạch', 'báo cáo tháng 12 + kế hoạch',
        'dự thảo kế hoạch', 'phương hướng công tác', 'kế hoạch tuần tới',
      ],
    },
    {
      cat: 'khac',
      keywords: [
        'tiếp nhận công việc', 'đơn vị mới', 'nhận việc', 'bàn giao công việc',
        'nhận bàn giao', 'nhận nhiệm vụ', 'họp giao ban', 'điểm danh nhân sự', 'điểm danh',
        'trực văn phòng', 'trực cơ quan', 'nghỉ lễ', 'nghỉ bù', 'ngày văn hóa việt nam', 'nghỉ tết',
        'tham quan học tập', 'dã ngoại', 'đà lạt', 'thể dục thể thao', 'hội thao', 'văn nghệ', 'hiến máu',
        'sáng kiến', 'sáng kiến kinh nghiệm', 'giải pháp cải tiến',
      ],
    },
  ];

  // Tự động phân loại nhóm việc chuẩn ICC
  function detectICCCategory(title = '') {
    const t = title.toLowerCase();
    for (const rule of ICC_RULES) {
      for (const kw of rule.keywords) {
        if (t.includes(kw)) {
          return rule.cat;
        }
      }
    }
    if (t.includes('bài') || t.includes('tin tức') || t.includes('website') || t.includes('bản tin')) {
      return 'tin_bai';
    }
    if (t.includes('ảnh') || t.includes('hình') || t.includes('video') || t.includes('quay') || t.includes('media')) {
      return 'chup_hinh';
    }
    return 'khac';
  }

  // Chuẩn hóa tiêu đề
  function normalizeEventTitle(title = '') {
    return (title || '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .replace(/[\.\,\;\:\-]+$/, '')
      .trim();
  }

  // Tự động gom các sự kiện cùng nội dung nhưng diễn ra liên tiếp nhiều ngày (ví dụ: tham quan học tập từ 13/11 - 16/11)
  function mergeMultiDayEvents(events) {
    if (!events || events.length <= 1) return events;

    const parseDMY = (str) => {
      if (!str || !str.includes('/')) return 0;
      const [d, m, y] = str.split('/');
      return new Date(parseInt(y, 10), parseInt(m, 10) - 1, parseInt(d, 10)).getTime();
    };

    const formatDMY = (ts) => {
      const d = new Date(ts);
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      return `${day}/${month}/${year}`;
    };

    const formatYMD = (ts) => {
      const d = new Date(ts);
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      return `${year}-${month}-${day}`;
    };

    const groups = new Map();
    for (const item of events) {
      const norm = normalizeEventTitle(item.title);
      if (!norm) continue;
      const ts = parseDMY(item.date);
      if (!groups.has(norm)) groups.set(norm, []);
      groups.get(norm).push({ item, ts });
    }

    const result = [];
    const ONE_DAY_MS = 24 * 60 * 60 * 1000;

    for (const [, list] of groups.entries()) {
      list.sort((a, b) => a.ts - b.ts);

      let currentBlock = list[0];
      let startTs = currentBlock.ts;
      let endTs = currentBlock.ts;
      let startDay = currentBlock.item.day || '';
      let endDay = currentBlock.item.day || '';
      let loc = currentBlock.item.loc || '';
      let time = currentBlock.item.time || 'Cả ngày';

      for (let i = 1; i < list.length; i++) {
        const next = list[i];
        if (next.ts - endTs <= 3 * ONE_DAY_MS && next.ts >= startTs) {
          endTs = Math.max(endTs, next.ts);
          endDay = next.item.day || endDay;
          if (!loc && next.item.loc) loc = next.item.loc;
          if (next.item.time && next.item.time !== 'Cả ngày' && time === 'Cả ngày') {
            time = next.item.time;
          }
        } else {
          const isMulti = startTs !== endTs;
          result.push({
            ...currentBlock.item,
            startDate: formatYMD(startTs),
            endDate: formatYMD(endTs),
            date: isMulti ? `${formatDMY(startTs)} - ${formatDMY(endTs)}` : formatDMY(startTs),
            day: isMulti && startDay !== endDay ? `${startDay} - ${endDay}` : startDay,
            loc,
            time,
            isMultiDay: isMulti,
          });

          currentBlock = next;
          startTs = next.ts;
          endTs = next.ts;
          startDay = next.item.day || '';
          endDay = next.item.day || '';
          loc = next.item.loc || '';
          time = next.item.time || 'Cả ngày';
        }
      }

      const isMulti = startTs !== endTs;
      result.push({
        ...currentBlock.item,
        startDate: formatYMD(startTs),
        endDate: formatYMD(endTs),
        date: isMulti ? `${formatDMY(startTs)} - ${formatDMY(endTs)}` : formatDMY(startTs),
        day: isMulti && startDay !== endDay ? `${startDay} - ${endDay}` : startDay,
        loc,
        time,
        isMultiDay: isMulti,
      });
    }

    return result.sort((a, b) => {
      const getStart = (item) => {
        if (item.startDate) return new Date(item.startDate).getTime();
        const first = (item.date || '').split(' - ')[0];
        return parseDMY(first);
      };
      return getStart(a) - getStart(b);
    });
  }

  // Bóc tách bảng lịch hiện tại trên trang
  function parseCurrentICCTable() {
    const allTables = [
      document,
      ...Array.from(document.querySelectorAll('iframe'))
        .map((f) => {
          try {
            return f.contentDocument;
          } catch (e) {
            return null;
          }
        })
        .filter(Boolean),
    ].flatMap((d) => Array.from(d.querySelectorAll('table')));

    const events = [];
    let curDay = '';
    let curDate = '';

    allTables.forEach((tbl) => {
      tbl.querySelectorAll('tr').forEach((r) => {
        const tds = Array.from(r.querySelectorAll('td'));
        if (!tds.length) return;

        let time = '';
        let title = '';
        let loc = '';
        let assignee = '';

        const firstText = tds[0].innerText.trim();
        const dateMatch = firstText.match(/(\d{1,2}\/\d{1,2}\/\d{4})/);

        if (dateMatch) {
          curDate = dateMatch[1];
          const dm = firstText.match(/(Thứ\s*[^\(\n\+]+|CN|Chủ\s*nhật)/i);
          if (dm) curDay = dm[1].trim();

          time = (tds[1]?.innerText || '').trim();
          title = (tds[2]?.innerText || '').trim();
          loc = (tds[3]?.innerText || '').trim().replace(/\(null\)/gi, '').trim();
          assignee = (tds[4]?.innerText || '').trim();
        } else {
          time = firstText;
          title = (tds[1]?.innerText || '').trim();
          loc = (tds[2]?.innerText || '').trim().replace(/\(null\)/gi, '').trim();
          assignee = (tds[3]?.innerText || '').trim();
        }

        if (!title || title.toUpperCase() === 'NỘI DUNG' || title === '---' || title.length < 3) return;

        events.push({
          date: curDate,
          day: curDay,
          time: time || 'Cả ngày',
          title,
          loc,
          assignee: assignee || 'Phan Minh Trí',
          category: detectICCCategory(title),
        });
      });
    });

    return events;
  }

  // Lấy danh sách ngày trong bảng hiện tại
  function getCurrentTableDates() {
    const evs = parseCurrentICCTable();
    const dates = [];
    evs.forEach((e) => {
      if (e.date && !dates.includes(e.date)) dates.push(e.date);
    });
    return dates;
  }

  // Lấy dấu vân tay bảng hiện tại để phát hiện thay đổi DOM tức thì
  function getTableFingerprint() {
    const dates = getCurrentTableDates();
    const evs = parseCurrentICCTable();
    return `${dates.join(',')}_${evs.length}_${evs[0]?.title || ''}`;
  }

  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  // Chờ bảng cập nhật siêu tốc (thăm dò mỗi 40ms)
  async function waitForTableUpdateFast(prevFingerprint, maxWaitMs = 3000) {
    const startTime = Date.now();
    while (Date.now() - startTime < maxWaitMs) {
      await delay(40);
      const fp = getTableFingerprint();
      if (fp && fp !== prevFingerprint) {
        await delay(50); // Đệm cực ngắn để dữ liệu parse trọn vẹn
        return parseCurrentICCTable();
      }
    }
    return parseCurrentICCTable();
  }

  function getNavigationButtons() {
    const allButtons = Array.from(document.querySelectorAll('button, a'));
    const prevBtn = allButtons.find((el) => {
      const txt = (el.innerText || '').toLowerCase();
      return txt.includes('tuần trước') || txt.includes('trước') || el.id?.includes('prev') || el.className?.includes('prev');
    });
    const nextBtn = allButtons.find((el) => {
      const txt = (el.innerText || '').toLowerCase();
      return txt.includes('tuần tiếp') || txt.includes('sau') || el.id?.includes('next') || el.className?.includes('next');
    });
    return { prevBtn, nextBtn };
  }

  function getActiveMonthAndYear() {
    const events = parseCurrentICCTable();
    for (const ev of events) {
      if (ev.date && ev.date.includes('/')) {
        const parts = ev.date.split('/');
        if (parts.length === 3) {
          return { month: parseInt(parts[1], 10), year: parseInt(parts[2], 10) };
        }
      }
    }
    const today = new Date();
    return { month: today.getMonth() + 1, year: today.getFullYear() };
  }

  // ─── Modal Chọn Tháng / Năm & Đích đến ───
  function showConfigModal(actionType = 'sync') {
    return new Promise((resolve) => {
      const existing = document.getElementById('icc-config-modal');
      if (existing) existing.remove();

      const { month: defMonth, year: defYear } = getActiveMonthAndYear();
      const currentDest = getSavedDestination();

      const overlay = document.createElement('div');
      overlay.id = 'icc-config-modal';
      overlay.style.cssText =
        'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(15,23,42,0.6);backdrop-filter:blur(4px);z-index:999999;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;';

      const box = document.createElement('div');
      box.style.cssText =
        'background:#ffffff;padding:26px 30px;border-radius:14px;box-shadow:0 25px 50px -12px rgba(0,0,0,0.25);width:450px;max-width:92%;color:#0f172a;';

      const actionTitle = actionType === 'sync' ? 'Đẩy sang ICC WorkFlow' : 'Xuất file Excel (.xlsx)';

      box.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;">
          <h3 style="margin:0;font-size:17px;font-weight:700;color:#0f172a;">${actionTitle}</h3>
          <span style="font-size:11px;font-weight:700;padding:3px 8px;border-radius:4px;color:#fff;background:${actionType === 'sync' ? '#21409a' : '#15803d'};">v2.3 Thông minh</span>
        </div>
        <p style="margin:0 0 14px 0;font-size:13px;color:#475569;line-height:1.5;">
          Chọn tháng/năm bạn cần trích xuất. Tiện ích quét 1 chiều toàn bộ các tuần trong tháng và tự động gom sự kiện dài ngày.
        </p>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px;">
          <div>
            <label style="display:block;font-size:12px;font-weight:600;color:#334155;margin-bottom:4px;">Tháng:</label>
            <select id="icc-sel-month" style="width:100%;padding:8px 12px;border:1px solid #cbd5e1;border-radius:6px;font-size:14px;font-weight:600;background:#f8fafc;outline:none;">
              ${Array.from({ length: 12 }, (_, i) => i + 1)
                .map((m) => `<option value="${m}" ${m === defMonth ? 'selected' : ''}>Tháng ${m}</option>`)
                .join('')}
            </select>
          </div>
          <div>
            <label style="display:block;font-size:12px;font-weight:600;color:#334155;margin-bottom:4px;">Năm:</label>
            <select id="icc-sel-year" style="width:100%;padding:8px 12px;border:1px solid #cbd5e1;border-radius:6px;font-size:14px;font-weight:600;background:#f8fafc;outline:none;">
              ${[defYear - 1, defYear, defYear + 1]
                .map((y) => `<option value="${y}" ${y === defYear ? 'selected' : ''}>Năm ${y}</option>`)
                .join('')}
            </select>
          </div>
        </div>

        ${
          actionType === 'sync'
            ? `
          <div style="margin-bottom:12px;">
            <label style="display:block;font-size:12px;font-weight:600;color:#334155;margin-bottom:4px;">Địa chỉ phần mềm ICC WorkFlow:</label>
            <select id="icc-sel-dest" style="width:100%;padding:8px 12px;border:1px solid #cbd5e1;border-radius:6px;font-size:13px;background:#f8fafc;outline:none;">
              <option value="http://localhost:3000/admin/" ${currentDest.includes('localhost') ? 'selected' : ''}>Máy chủ nội bộ (http://localhost:3000/admin/)</option>
              <option value="https://job.appsviet.com/admin/" ${currentDest.includes('appsviet') ? 'selected' : ''}>Máy chủ trực tuyến (https://job.appsviet.com/admin/)</option>
            </select>
          </div>
          <label style="display:flex;align-items:flex-start;gap:8px;padding:10px 12px;border:1px solid #bfdbfe;background:#eff6ff;border-radius:6px;margin-bottom:12px;cursor:pointer;">
            <input id="icc-chk-dedupe" type="checkbox" checked style="margin-top:2px;width:15px;height:15px;accent-color:#21409a;cursor:pointer;" />
            <span style="font-size:12px;color:#1e293b;line-height:1.45;">
              <strong>Tự động bỏ qua sự kiện đã đồng bộ</strong><br/>
              <span id="icc-dedupe-hint" style="color:#475569;"></span>
            </span>
          </label>
        `
            : ''
        }

        <div style="background:#f8fafc;border-left:3px solid #21409a;padding:9px 12px;border-radius:6px;margin-bottom:18px;">
          <div style="font-size:12px;color:#334155;line-height:1.4;">
            <b>An toàn &amp; Thông minh:</b> Dữ liệu xử lý trực tiếp trên trình duyệt và phần mềm sẽ tiếp tục đối soát trùng lặp với cơ sở dữ liệu khi nạp.
          </div>
        </div>

        <div style="display:flex;justify-content:flex-end;gap:10px;">
          <button id="icc-btn-cancel" type="button" style="padding:8px 16px;background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;border-radius:6px;font-weight:600;font-size:13px;cursor:pointer;">Hủy bỏ</button>
          <button id="icc-btn-start" type="button" style="padding:8px 18px;background:#21409a;color:#ffffff;border:none;border-radius:6px;font-weight:700;font-size:13px;cursor:pointer;">Bắt đầu thực hiện</button>
        </div>
      `;

      overlay.appendChild(box);
      document.body.appendChild(overlay);

      const updateDedupeHint = () => {
        const hintEl = document.getElementById('icc-dedupe-hint');
        if (!hintEl) return;
        const m = parseInt(document.getElementById('icc-sel-month').value, 10);
        const y = parseInt(document.getElementById('icc-sel-year').value, 10);
        const destEl = document.getElementById('icc-sel-dest');
        const destVal = destEl ? destEl.value : currentDest;
        const count = getBucketSyncedCount(destVal, m, y);
        hintEl.innerText =
          count > 0
            ? `Đã ghi nhận ${count} sự kiện từng đẩy trong tháng ${m}/${y}. Chỉ gửi việc mới phát sinh.`
            : 'Chưa có lịch sử đẩy trong tháng này; phần mềm vẫn tự kiểm tra trùng lặp theo cơ sở dữ liệu.';
      };
      updateDedupeHint();
      ['icc-sel-month', 'icc-sel-year', 'icc-sel-dest'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('change', updateDedupeHint);
      });

      document.getElementById('icc-btn-cancel').onclick = () => {
        overlay.remove();
        resolve(null);
      };

      document.getElementById('icc-btn-start').onclick = () => {
        const month = parseInt(document.getElementById('icc-sel-month').value, 10);
        const year = parseInt(document.getElementById('icc-sel-year').value, 10);
        let dest = currentDest;
        const destSelect = document.getElementById('icc-sel-dest');
        if (destSelect) {
          dest = destSelect.value;
          setSavedDestination(dest);
        }
        const dedupeEl = document.getElementById('icc-chk-dedupe');
        const skipSynced = dedupeEl ? !!dedupeEl.checked : false;
        overlay.remove();
        resolve({ month, year, dest, skipSynced });
      };
    });
  }

  // ─── Modal Tiến Trình (% ProgressBar & Tips) ───
  function showProgressModal(title) {
    const existing = document.getElementById('icc-progress-modal');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'icc-progress-modal';
    overlay.style.cssText =
      'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(15,23,42,0.7);backdrop-filter:blur(5px);z-index:999999;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;';

    const box = document.createElement('div');
    box.style.cssText =
      'background:#ffffff;padding:26px 30px;border-radius:16px;box-shadow:0 25px 50px -12px rgba(0,0,0,0.3);width:450px;max-width:92%;text-align:center;color:#0f172a;';

    const tips = [
      'Đang tự động bóc tách các dòng sự kiện trong tháng...',
      'Chuẩn hóa tự động theo 5 nhóm nhiệm vụ báo cáo tháng của ICC...',
      'Áp dụng cơ chế truyền tải an toàn chống lỗi Header URL...',
      'Dữ liệu sẽ được tự động điền sẵn vào giao diện công việc...',
    ];
    let tipIdx = 0;

    box.innerHTML = `
      <h3 style="margin:0 0 10px 0;font-size:17px;font-weight:700;color:#0369a1;">${title}</h3>
      <p id="icc-progress-status" style="font-size:13px;font-weight:600;color:#1e293b;margin:0 0 14px 0;">Đang khởi động tiến trình...</p>
      
      <div style="background:#e2e8f0;height:10px;border-radius:8px;overflow:hidden;margin-bottom:10px;">
        <div id="icc-progress-bar" style="background:linear-gradient(90deg, #0284c7, #0ea5e9);height:100%;width:5%;transition:width 0.15s ease;border-radius:8px;"></div>
      </div>
      
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;font-size:12px;color:#64748b;font-weight:600;">
        <span id="icc-progress-percent">5%</span>
        <span id="icc-progress-count">Đã ghi nhận: 0 sự kiện</span>
      </div>

      <div style="background:#f8fafc;border:1px solid #e2e8f0;padding:8px 12px;border-radius:6px;font-size:12px;color:#475569;text-align:left;line-height:1.4;">
        <span style="font-weight:700;color:#0284c7;">Lưu ý:</span> <span id="icc-progress-tip">${tips[0]}</span>
      </div>
    `;

    overlay.appendChild(box);
    document.body.appendChild(overlay);

    const tipInterval = setInterval(() => {
      tipIdx = (tipIdx + 1) % tips.length;
      const el = document.getElementById('icc-progress-tip');
      if (el) el.innerText = tips[tipIdx];
    }, 2000);

    return {
      update: (percent, statusText, eventCount = 0) => {
        const bar = document.getElementById('icc-progress-bar');
        const pTxt = document.getElementById('icc-progress-percent');
        const sTxt = document.getElementById('icc-progress-status');
        const cTxt = document.getElementById('icc-progress-count');

        if (bar) bar.style.width = `${Math.min(100, Math.max(5, percent))}%`;
        if (pTxt) pTxt.innerText = `${Math.round(percent)}%`;
        if (sTxt) sTxt.innerText = statusText;
        if (cTxt && eventCount !== undefined) cTxt.innerText = `Đã ghi nhận: ${eventCount} sự kiện`;
      },
      close: () => {
        clearInterval(tipInterval);
        overlay.remove();
      },
    };
  }

  // ─── Thuật toán cào 1 chiều SIÊU TỐC ───
  async function crawlFastMonthEvents(targetMonth, targetYear) {
    const progress = showProgressModal(`Đang trích xuất Lịch tháng ${targetMonth}/${targetYear}`);
    const allEventsMap = new Map();

    const addEvents = (evList) => {
      evList.forEach((e) => {
        if (e.date && e.date.includes('/')) {
          const [, m, y] = e.date.split('/');
          if (parseInt(m, 10) === targetMonth && parseInt(y, 10) === targetYear) {
            const key = `${e.date}_${normalizeEventTitle(e.title)}_${(e.time || '').trim()}`;
            if (!allEventsMap.has(key)) {
              allEventsMap.set(key, e);
            }
          }
        }
      });
    };

    const { prevBtn, nextBtn } = getNavigationButtons();

    // 1. Lùi nhanh về tuần đầu tháng (chỉ lùi nếu tuần hiện tại chưa phải đầu tháng)
    progress.update(10, 'Định vị tuần đầu tháng...', allEventsMap.size);
    let backSteps = 0;
    while (prevBtn && backSteps < 6) {
      const curDates = getCurrentTableDates().map((d) => {
        const [, m] = d.split('/');
        return parseInt(m, 10);
      });

      // Nếu đã có ngày của tháng trước (hoặc ngày 1, 2, 3 của tháng này), ta đã ở đầu tháng
      const hasPrevMonth = curDates.some((m) => m < targetMonth || (targetMonth === 1 && m === 12));
      const hasTargetMonth = curDates.some((m) => m === targetMonth);

      if (hasPrevMonth && hasTargetMonth) {
        // Đang ở tuần giao giữa tháng trước và tháng này -> Đã đến đầu tháng!
        break;
      }
      if (hasPrevMonth && !hasTargetMonth) {
        // Đã lùi quá sang hẳn tháng trước -> dừng lùi
        break;
      }

      // Kiểm tra xem tuần này đã có ngày <= 7 của targetMonth chưa
      const hasEarlyDate = getCurrentTableDates().some((d) => {
        const [day, m] = d.split('/');
        return parseInt(m, 10) === targetMonth && parseInt(day, 10) <= 7;
      });
      if (hasEarlyDate) break;

      const fp = getTableFingerprint();
      backSteps++;
      prevBtn.click();
      await waitForTableUpdateFast(fp);
    }

    // 2. Tiến 1 mạch từ đầu tháng đến hết tháng (Siêu nhanh & gom toàn bộ)
    progress.update(30, 'Đang quét trọn vẹn từng tuần...', allEventsMap.size);
    let forwardSteps = 0;
    while (nextBtn && forwardSteps < 6) {
      const curEvs = parseCurrentICCTable();
      addEvents(curEvs);

      forwardSteps++;
      const pct = 30 + Math.round((forwardSteps / 5) * 60);
      progress.update(pct, `Đang quét tuần ${forwardSteps}...`, allEventsMap.size);

      // Kiểm tra xem tuần này đã có ngày sang tháng sau chưa
      const curDates = getCurrentTableDates().map((d) => {
        const [, m] = d.split('/');
        return parseInt(m, 10);
      });
      const hasNextMonth = curDates.some((m) => m > targetMonth || (targetMonth === 12 && m === 1));
      const hasTargetMonth = curDates.some((m) => m === targetMonth);

      if (hasNextMonth && !hasTargetMonth) {
        // Đã qua hẳn tháng sau -> hoàn tất
        break;
      }

      const fp = getTableFingerprint();
      nextBtn.click();
      const updatedEvs = await waitForTableUpdateFast(fp);
      addEvents(updatedEvs);

      if (hasNextMonth) break;
    }

    progress.update(95, 'Gom các sự kiện dài ngày liên tiếp & Sắp xếp...', allEventsMap.size);
    await delay(100);

    const sortedEvents = Array.from(allEventsMap.values()).sort((a, b) => {
      const parseD = (str) => {
        if (!str || !str.includes('/')) return 0;
        const [d, m, y] = str.split('/');
        return new Date(`${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`).getTime();
      };
      return parseD(a.date) - parseD(b.date);
    });

    const finalEvents = mergeMultiDayEvents(sortedEvents);

    progress.update(100, 'Hoàn thành!', finalEvents.length);
    await delay(200);
    progress.close();

    return finalEvents;
  }

  // ─── Hộp thoại thông báo kết quả lọc trùng trước khi đẩy ───
  function showSyncResultPrompt({ month, year, destUrl, allEvents, newEvents, skippedCount }) {
    const existing = document.getElementById('icc-dedupe-result-modal');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'icc-dedupe-result-modal';
    overlay.style.cssText =
      'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(15,23,42,0.65);backdrop-filter:blur(4px);z-index:999999;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;';

    const box = document.createElement('div');
    box.style.cssText =
      'background:#ffffff;padding:22px 24px;border-radius:10px;border:1px solid #cbd5e1;box-shadow:0 20px 44px rgba(15,23,42,0.22);width:440px;max-width:92%;color:#0f172a;';

    const hasNew = newEvents.length > 0;
    box.innerHTML = `
      <h3 style="margin:0 0 8px 0;font-size:16px;font-weight:700;color:#0f172a;">
        ${hasNew ? `Sẵn sàng đồng bộ ${newEvents.length} sự kiện mới` : `Không có sự kiện mới trong tháng ${month}/${year}`}
      </h3>
      <p style="margin:0 0 14px 0;font-size:13px;color:#475569;line-height:1.5;">
        Tiện ích đã quét <strong>${allEvents.length}</strong> sự kiện trong tháng ${month}/${year} và tự động bỏ qua <strong>${skippedCount}</strong> sự kiện đã đồng bộ trước đó.
      </p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;padding:10px 12px;border-radius:6px;margin-bottom:16px;font-size:12px;color:#334155;line-height:1.45;">
        Nếu bạn đã xóa việc trên phần mềm hoặc muốn kiểm tra lại, chọn <strong>Đẩy toàn bộ (${allEvents.length})</strong> — ICC WorkFlow sẽ tự đối soát với cơ sở dữ liệu thật để tránh trùng.
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;">
        <button id="icc-res-close" type="button" style="padding:7px 14px;background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;border-radius:6px;font-weight:600;font-size:12.5px;cursor:pointer;">Đóng</button>
        <button id="icc-res-force" type="button" style="padding:7px 14px;background:#ffffff;color:#21409a;border:1px solid #21409a;border-radius:6px;font-weight:700;font-size:12.5px;cursor:pointer;">Đẩy toàn bộ (${allEvents.length})</button>
        ${hasNew ? `<button id="icc-res-send-new" type="button" style="padding:7px 14px;background:#21409a;color:#ffffff;border:none;border-radius:6px;font-weight:700;font-size:12.5px;cursor:pointer;">Chỉ đẩy ${newEvents.length} việc mới</button>` : ''}
      </div>
    `;

    overlay.appendChild(box);
    document.body.appendChild(overlay);

    document.getElementById('icc-res-close').onclick = () => overlay.remove();
    document.getElementById('icc-res-force').onclick = () => {
      overlay.remove();
      clearBucketLedger(destUrl, month, year);
      openWorkFlowTransfer(destUrl, month, year, allEvents, allEvents.length, 0);
    };
    const sendNewBtn = document.getElementById('icc-res-send-new');
    if (sendNewBtn) {
      sendNewBtn.onclick = () => {
        overlay.remove();
        openWorkFlowTransfer(destUrl, month, year, newEvents, allEvents.length, skippedCount);
      };
    }
  }

  function openWorkFlowTransfer(destUrl, month, year, events, totalScanned, skippedCount) {
    if (!events.length) return;
    recordSyncedEvents(destUrl, month, year, events);

    const payloadObj = {
      source: 'icc-extension-v2.3',
      month,
      year,
      totalScanned,
      skippedByExtension: skippedCount,
      events,
    };
    const jsonStr = JSON.stringify(payloadObj);
    const encodedPayload = encodeURIComponent(jsonStr);

    let target = destUrl.trim();
    if (!target.endsWith('/')) target += '/';

    // Sử dụng URL Hash & window.name để không gửi dữ liệu qua HTTP Header (tránh lỗi 431)
    const finalUrl = `${target}#import_icc=${encodedPayload}`;
    const newWindow = window.open(finalUrl, '_blank');
    if (newWindow) {
      try {
        newWindow.name = `ICC_IMPORT:${encodedPayload}`;
      } catch {
        // Safe ignore
      }
    }
  }

  // ─── Đẩy sang ICC WorkFlow thông minh & chống trùng lặp ───
  function transferDataToWorkFlow(config, events) {
    if (!events.length) {
      alert(`Không tìm thấy sự kiện nào trong tháng ${config.month}/${config.year}!`);
      return;
    }

    if (!config.skipSynced) {
      openWorkFlowTransfer(config.dest, config.month, config.year, events, events.length, 0);
      return;
    }

    const ledger = loadSyncLedger();
    const bucketKey = getLedgerBucketKey(config.dest, config.month, config.year);
    const knownSet = new Set(Array.isArray(ledger[bucketKey]) ? ledger[bucketKey] : []);

    const newEvents = events.filter((ev) => !knownSet.has(makeEventFingerprint(ev)));
    const skippedCount = events.length - newEvents.length;

    if (skippedCount === 0) {
      openWorkFlowTransfer(config.dest, config.month, config.year, events, events.length, 0);
    } else {
      showSyncResultPrompt({
        month: config.month,
        year: config.year,
        destUrl: config.dest,
        allEvents: events,
        newEvents,
        skippedCount,
      });
    }
  }

  // ─── Xuất file Excel (.xlsx) cơ bản, rõ ràng & chuẩn SheetJS ───
  function exportToStyledExcel(month, year, events) {
    if (!events.length) {
      alert(`Không tìm thấy sự kiện nào trong tháng ${month}/${year}!`);
      return;
    }

    if (typeof XLSX === 'undefined') {
      alert('Không tìm thấy thư viện SheetJS (XLSX). Vui lòng tải lại trang!');
      return;
    }

    const titleRow = [`LỊCH CÔNG TÁC THÁNG ${month}/${year} - TRUNG TÂM THÔNG TIN TRUYỀN THÔNG (ICC)`];
    const subTitleRow = [`Trường ĐH Công nghiệp TP.HCM (IUH) - Tổng hợp: ${events.length} hoạt động`];
    const emptyRow = [];
    const headerRow = [
      'STT',
      'NGÀY',
      'THỨ',
      'GIỜ',
      'NỘI DUNG CÔNG TÁC',
      'ĐỊA ĐIỂM',
      'THÀNH PHẦN / PHÂN CÔNG',
      'NHÓM VIỆC CHUẨN ICC',
    ];

    const dataRows = events.map((ev, i) => [
      i + 1,
      ev.date,
      ev.day,
      ev.time,
      ev.title,
      ev.loc || '-',
      ev.assignee || 'Phan Minh Trí',
      ev.category,
    ]);

    const wsData = [titleRow, subTitleRow, emptyRow, headerRow, ...dataRows];
    const ws = XLSX.utils.aoa_to_sheet(wsData);

    ws['!cols'] = [
      { wch: 6 },  // STT
      { wch: 13 }, // Ngày
      { wch: 10 }, // Thứ
      { wch: 12 }, // Giờ
      { wch: 55 }, // Nội dung
      { wch: 25 }, // Địa điểm
      { wch: 30 }, // Phân công
      { wch: 45 }, // Phân nhóm ICC
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `Lich_Thang_${month}_${year}`);

    const filename = `Lich_Cong_Tac_ICC_Thang_${String(month).padStart(2, '0')}_${year}.xlsx`;
    XLSX.writeFile(wb, filename);
  }

  // ─── Nhúng thanh công cụ ───
  function injectToolbar() {
    if (document.getElementById('icc-workflow-extension-bar')) return;

    const regBtn = Array.from(document.querySelectorAll('button, a')).find((el) =>
      (el.innerText || '').includes('Đăng ký lịch')
    );

    const container = document.createElement('div');
    container.id = 'icc-workflow-extension-bar';
    container.style.cssText =
      'display:inline-flex;align-items:center;gap:8px;margin-left:12px;vertical-align:middle;';

    // Nút 1: Đẩy sang ICC WorkFlow
    const btnSync = document.createElement('button');
    btnSync.type = 'button';
    btnSync.title = 'Mở bảng chọn tháng, tự động bỏ qua trùng lặp và đẩy sang ICC WorkFlow';
    btnSync.innerText = 'Đẩy sang ICC WorkFlow';
    btnSync.style.cssText =
      'padding:8px 14px;background:#21409a;color:#ffffff;border:none;border-radius:6px;font-weight:700;font-size:13px;cursor:pointer;box-shadow:0 2px 6px rgba(33,64,154,0.28);transition:background 0.2s;';
    btnSync.onmouseover = () => (btnSync.style.background = '#162c6e');
    btnSync.onmouseout = () => (btnSync.style.background = '#21409a');

    btnSync.onclick = async () => {
      const config = await showConfigModal('sync');
      if (!config) return;

      btnSync.disabled = true;
      try {
        const events = await crawlFastMonthEvents(config.month, config.year);
        transferDataToWorkFlow(config, events);
      } catch (err) {
        console.error(err);
        alert('Có lỗi xảy ra trong quá trình trích xuất. Vui lòng thử lại!');
      } finally {
        btnSync.disabled = false;
      }
    };

    // Nút 2: Xuất file Excel (.xlsx)
    const btnExcel = document.createElement('button');
    btnExcel.type = 'button';
    btnExcel.title = 'Mở bảng chọn tháng và xuất file Excel (.xlsx) chuẩn SheetJS';
    btnExcel.innerText = 'Xuất file Excel';
    btnExcel.style.cssText =
      'padding:8px 16px;background:#15803d;color:#ffffff;border:none;border-radius:6px;font-weight:700;font-size:13px;cursor:pointer;box-shadow:0 2px 6px rgba(21,128,61,0.3);transition:background 0.2s;';
    btnExcel.onmouseover = () => (btnExcel.style.background = '#166534');
    btnExcel.onmouseout = () => (btnExcel.style.background = '#15803d');

    btnExcel.onclick = async () => {
      const config = await showConfigModal('excel');
      if (!config) return;

      btnExcel.disabled = true;
      try {
        const events = await crawlFastMonthEvents(config.month, config.year);
        exportToStyledExcel(config.month, config.year, events);
      } catch (err) {
        console.error(err);
        alert('Có lỗi xảy ra khi xuất file Excel. Vui lòng thử lại!');
      } finally {
        btnExcel.disabled = false;
      }
    };

    container.appendChild(btnSync);
    container.appendChild(btnExcel);

    if (regBtn && regBtn.parentNode) {
      regBtn.parentNode.insertBefore(container, regBtn.nextSibling);
    } else {
      const table = document.querySelector('table');
      if (table && table.parentNode) {
        table.parentNode.insertBefore(container, table);
      }
    }
  }

  window.addEventListener('load', () => setTimeout(injectToolbar, 500));
  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    setTimeout(injectToolbar, 200);
  }

  const observer = new MutationObserver(() => {
    if (!document.getElementById('icc-workflow-extension-bar')) {
      injectToolbar();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
})();
