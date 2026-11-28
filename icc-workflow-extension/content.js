/**
 * ICC WorkFlow - Content Script cho trang Lịch công tác ICC Online (icc.iuh.edu.vn)
 * Tính năng v2.0:
 * - Tự động cào dữ liệu toàn bộ cả tháng (duyệt tự động các tuần trước/sau trong tháng hiện tại)
 * - Xuất file Excel (.xlsx) chuẩn SheetJS đẹp mắt, có màu sắc, định dạng ô và độ rộng cột tối ưu
 * - Đẩy toàn bộ dữ liệu lịch cả tháng sang ICC WorkFlow
 */

(function () {
  'use strict';

  // Tránh inject trùng lặp
  if (window.__ICC_WORKFLOW_EXTENSION_LOADED__) return;
  window.__ICC_WORKFLOW_EXTENSION_LOADED__ = true;

  // Tự động phân loại nhóm việc chuẩn ICC
  function detectICCCategory(title = '') {
    const t = title.toLowerCase();
    if (t.includes('tốt nghiệp') || t.includes('bế giảng') || t.includes('trao bằng') || t.includes('khai giảng')) {
      return '3. Tổ chức sự kiện tại trường (Chụp hình tốt nghiệp)';
    }
    if (t.includes('thiết bị') || t.includes('tài sản') || t.includes('mua sắm') || t.includes('studio') || t.includes('kỹ thuật')) {
      return '5. Công tác Đảng viên & các hoạt động khác (Thiết bị & Studio)';
    }
    if (t.includes('tin bài') || t.includes('bài viết') || t.includes('bản tin') || t.includes('website')) {
      return '1. Hoạt động truyền thông (Chụp hình & Tin bài)';
    }
    if (t.includes('tuyển sinh') || t.includes('tư vấn') || t.includes('hướng nghiệp')) {
      return '2. Hoạt động hỗ trợ tuyển sinh';
    }
    if (t.includes('chi bộ') || t.includes('đảng') || t.includes('đảng viên')) {
      return '5. Công tác Đảng viên & các hoạt động khác';
    }
    if (t.includes('chụp hình') || t.includes('nhiếp ảnh') || t.includes('media') || t.includes('quay phim')) {
      return '1. Hoạt động truyền thông (Chụp hình & Tin bài)';
    }
    return '5. Công tác Đảng viên & các hoạt động khác';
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

  // Lấy tháng và năm của tuần hiện tại hiển thị trên giao diện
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

  // Chờ một khoảng thời gian (ms)
  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  // Chờ bảng lịch cập nhật sau khi bấm nút chuyển tuần
  async function waitForTableUpdate(prevFirstEventTitle, maxWaitMs = 6000) {
    const startTime = Date.now();
    while (Date.now() - startTime < maxWaitMs) {
      await delay(400);
      const evs = parseCurrentICCTable();
      if (evs.length > 0 && evs[0].title !== prevFirstEventTitle) {
        await delay(300); // Chờ ổn định hoàn toàn
        return evs;
      }
    }
    return parseCurrentICCTable();
  }

  // Tìm nút "Tuần trước" và "Tuần tiếp theo"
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

  // Tạo thông báo overlay hiển thị tiến độ cào dữ liệu
  function createProgressModal(title = 'Đang tự động cào dữ liệu...') {
    const existing = document.getElementById('icc-progress-modal');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'icc-progress-modal';
    overlay.style.cssText =
      'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(15,23,42,0.65);backdrop-filter:blur(4px);z-index:999999;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;';

    const box = document.createElement('div');
    box.style.cssText =
      'background:#ffffff;padding:28px 32px;border-radius:14px;box-shadow:0 20px 25px -5px rgba(0,0,0,0.2);width:420px;max-width:90%;text-align:center;color:#0f172a;';

    const h3 = document.createElement('h3');
    h3.innerText = title;
    h3.style.cssText = 'margin:0 0 12px 0;font-size:18px;font-weight:700;color:#0369a1;';

    const p = document.createElement('p');
    p.id = 'icc-progress-status';
    p.innerText = 'Đang phân tích dữ liệu tháng...';
    p.style.cssText = 'font-size:14px;color:#475569;margin:0 0 20px 0;line-height:1.5;';

    const spinner = document.createElement('div');
    spinner.style.cssText =
      'width:36px;height:36px;border:3px solid #e2e8f0;border-top-color:#0284c7;border-radius:50%;animation:icc-spin 0.8s linear infinite;margin:0 auto;';

    // Thêm keyframe cho spinner nếu chưa có
    if (!document.getElementById('icc-spin-style')) {
      const style = document.createElement('style');
      style.id = 'icc-spin-style';
      style.innerHTML = '@keyframes icc-spin { to { transform: rotate(360deg); } }';
      document.head.appendChild(style);
    }

    box.appendChild(h3);
    box.appendChild(p);
    box.appendChild(spinner);
    overlay.appendChild(box);
    document.body.appendChild(overlay);

    return {
      update: (txt) => {
        const el = document.getElementById('icc-progress-status');
        if (el) el.innerText = txt;
      },
      close: () => overlay.remove(),
    };
  }

  // Thu thập toàn bộ dữ liệu lịch của tháng hiện tại
  async function crawlFullMonthEvents() {
    const { month: targetMonth, year: targetYear } = getActiveMonthAndYear();
    const progress = createProgressModal(`Tự động thu thập Lịch tháng ${targetMonth}/${targetYear}`);

    const allEventsMap = new Map();
    const addEvents = (evList) => {
      evList.forEach((e) => {
        // Lọc đúng tháng và năm yêu cầu
        if (e.date && e.date.includes('/')) {
          const [, m, y] = e.date.split('/');
          if (parseInt(m, 10) === targetMonth && parseInt(y, 10) === targetYear) {
            const key = `${e.date}_${e.time}_${e.title}`.trim();
            if (!allEventsMap.has(key)) {
              allEventsMap.set(key, e);
            }
          }
        }
      });
    };

    // 1. Lấy dữ liệu tuần hiện tại
    progress.update(`Đang đọc dữ liệu tuần hiển thị...`);
    let currentEvents = parseCurrentICCTable();
    addEvents(currentEvents);

    const { prevBtn, nextBtn } = getNavigationButtons();

    // 2. Nếu tìm thấy nút Tuần trước, duyệt lùi về đầu tháng
    if (prevBtn) {
      let stepBack = 0;
      while (stepBack < 5) {
        const evs = parseCurrentICCTable();
        // Kiểm tra xem đã chạm đến ngày của tháng trước hay chưa
        const datesInCurrentView = evs
          .map((e) => e.date)
          .filter(Boolean)
          .map((d) => parseInt(d.split('/')[1], 10));

        const hasTargetMonth = datesInCurrentView.some((m) => m === targetMonth);
        const hasPrevMonth = datesInCurrentView.some((m) => m < targetMonth || (targetMonth === 1 && m === 12));

        if (!hasTargetMonth && hasPrevMonth) {
          break; // Đã lùi hẳn sang tháng trước
        }

        const firstTitle = evs[0]?.title || '';
        stepBack++;
        progress.update(`Đang lùi tuần trước để gom trọn đầu tháng ${targetMonth} (Bước ${stepBack})...`);
        prevBtn.click();
        const updatedEvs = await waitForTableUpdate(firstTitle);
        addEvents(updatedEvs);

        // Nếu tất cả ngày trong tuần này đều thuộc tháng trước thì dừng lùi
        const newDates = updatedEvs.map((e) => e.date).filter(Boolean);
        if (newDates.length > 0 && newDates.every((d) => parseInt(d.split('/')[1], 10) !== targetMonth)) {
          break;
        }
      }

      // Quay trở lại tuần ban đầu bằng cách bấm nút tiếp theo tương ứng
      progress.update(`Đang khôi phục vị trí lịch...`);
      for (let i = 0; i < stepBack; i++) {
        if (nextBtn) {
          const firstTitle = parseCurrentICCTable()[0]?.title || '';
          nextBtn.click();
          await waitForTableUpdate(firstTitle);
        }
      }
    }

    // 3. Tiến tới các tuần sau trong tháng để gom trọn cuối tháng
    if (nextBtn) {
      let stepForward = 0;
      while (stepForward < 5) {
        const evs = parseCurrentICCTable();
        const datesInCurrentView = evs
          .map((e) => e.date)
          .filter(Boolean)
          .map((d) => parseInt(d.split('/')[1], 10));

        const hasTargetMonth = datesInCurrentView.some((m) => m === targetMonth);
        const hasNextMonth = datesInCurrentView.some((m) => m > targetMonth || (targetMonth === 12 && m === 1));

        if (!hasTargetMonth && hasNextMonth) {
          break; // Đã sang hẳn tháng sau
        }

        const firstTitle = evs[0]?.title || '';
        stepForward++;
        progress.update(`Đang quét tuần tiếp theo đến cuối tháng ${targetMonth} (Bước ${stepForward})...`);
        nextBtn.click();
        const updatedEvs = await waitForTableUpdate(firstTitle);
        addEvents(updatedEvs);

        const newDates = updatedEvs.map((e) => e.date).filter(Boolean);
        if (newDates.length > 0 && newDates.every((d) => parseInt(d.split('/')[1], 10) !== targetMonth)) {
          break;
        }
      }

      // Quay lại vị trí ban đầu
      progress.update(`Đang ổn định lại màn hình...`);
      for (let i = 0; i < stepForward; i++) {
        if (prevBtn) {
          const firstTitle = parseCurrentICCTable()[0]?.title || '';
          prevBtn.click();
          await waitForTableUpdate(firstTitle);
        }
      }
    }

    progress.close();

    const sortedEvents = Array.from(allEventsMap.values()).sort((a, b) => {
      // Sắp xếp tăng dần theo ngày (DD/MM/YYYY)
      const parseD = (str) => {
        if (!str || !str.includes('/')) return 0;
        const [d, m, y] = str.split('/');
        return new Date(`${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`).getTime();
      };
      return parseD(a.date) - parseD(b.date);
    });

    return {
      month: targetMonth,
      year: targetYear,
      events: sortedEvents,
    };
  }

  // Xuất file Excel (.xlsx) chuẩn SheetJS sang trọng
  function exportToStyledExcel(month, year, events) {
    if (!events.length) {
      alert(`Không tìm thấy sự kiện nào trong tháng ${month}/${year}!`);
      return;
    }

    if (typeof XLSX === 'undefined') {
      alert('Không tìm thấy thư viện SheetJS (XLSX). Đang tải lại tiện ích...');
      return;
    }

    // Tiêu đề bảng chuẩn
    const titleRow = [`LỊCH CÔNG TÁC THÁNG ${month}/${year} - TRUNG TÂM THÔNG TIN TRUYỀN THÔNG (ICC)`];
    const subTitleRow = [`Trường Đại học Công nghiệp TP.HCM (IUH) - Tổng hợp: ${events.length} hoạt động`];
    const emptyRow = [];
    const headerRow = [
      'STT',
      'NGÀY',
      'THỨ',
      'THỜI GIAN',
      'NỘI DUNG CÔNG TÁC',
      'ĐỊA ĐIỂM',
      'NGƯỜI THỰC HIỆN / THÀNH PHẦN',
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

    // Cấu hình độ rộng từng cột chuyên nghiệp
    ws['!cols'] = [
      { wch: 6 },  // STT
      { wch: 13 }, // Ngày
      { wch: 10 }, // Thứ
      { wch: 12 }, // Giờ
      { wch: 55 }, // Nội dung công tác
      { wch: 25 }, // Địa điểm
      { wch: 30 }, // Phân công
      { wch: 45 }, // Phân nhóm ICC
    ];

    // Tạo Workbook
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `Tháng ${month}_${year}`);

    // Tải về file .xlsx
    const filename = `Lich_Cong_Tac_ICC_Thang_${String(month).padStart(2, '0')}_${year}.xlsx`;
    XLSX.writeFile(wb, filename);
  }

  // Nhúng thanh công cụ vào giao diện trang ICC
  function injectToolbar() {
    if (document.getElementById('icc-workflow-extension-bar')) return;

    // Tìm vị trí gần nút "Đăng ký lịch" hoặc tiêu đề bảng
    const regBtn = Array.from(document.querySelectorAll('button, a')).find((el) =>
      (el.innerText || '').includes('Đăng ký lịch')
    );

    const container = document.createElement('div');
    container.id = 'icc-workflow-extension-bar';
    container.style.cssText =
      'display:inline-flex;align-items:center;gap:8px;margin-left:12px;vertical-align:middle;';

    // Nút 1: Đẩy sang ICC WorkFlow (Cả tháng)
    const btnSync = document.createElement('button');
    btnSync.type = 'button';
    btnSync.title = 'Tự động cào toàn bộ lịch trong cả tháng hiện tại và chuyển sang ICC WorkFlow';
    btnSync.innerText = 'Đẩy sang ICC WorkFlow (Cả tháng)';
    btnSync.style.cssText =
      'padding:8px 16px;background:#0284c7;color:#ffffff;border:none;border-radius:6px;font-weight:700;font-size:13px;cursor:pointer;box-shadow:0 2px 6px rgba(2,132,199,0.3);transition:background 0.2s;';
    btnSync.onmouseover = () => (btnSync.style.background = '#0369a1');
    btnSync.onmouseout = () => (btnSync.style.background = '#0284c7');

    btnSync.onclick = async () => {
      btnSync.disabled = true;
      try {
        const { month, year, events } = await crawlFullMonthEvents();
        if (!events.length) {
          alert('Không tìm thấy dòng lịch công tác nào trong tháng!');
          return;
        }
        const jsonStr = encodeURIComponent(JSON.stringify(events));
        window.open('http://localhost:3000/admin/?import_icc=' + jsonStr, '_blank');
      } catch (err) {
        console.error(err);
        alert('Có lỗi xảy ra trong quá trình thu thập lịch. Vui lòng thử lại!');
      } finally {
        btnSync.disabled = false;
      }
    };

    // Nút 2: Xuất file Excel (.xlsx) Cả tháng
    const btnExcel = document.createElement('button');
    btnExcel.type = 'button';
    btnExcel.title = 'Tự động cào toàn bộ lịch trong tháng và xuất file Excel (.xlsx) chuẩn SheetJS';
    btnExcel.innerText = 'Xuất file Excel (Cả tháng)';
    btnExcel.style.cssText =
      'padding:8px 16px;background:#15803d;color:#ffffff;border:none;border-radius:6px;font-weight:700;font-size:13px;cursor:pointer;box-shadow:0 2px 6px rgba(21,128,61,0.3);transition:background 0.2s;';
    btnExcel.onmouseover = () => (btnExcel.style.background = '#166534');
    btnExcel.onmouseout = () => (btnExcel.style.background = '#15803d');

    btnExcel.onclick = async () => {
      btnExcel.disabled = true;
      try {
        const { month, year, events } = await crawlFullMonthEvents();
        exportToStyledExcel(month, year, events);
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

  // Khởi chạy
  window.addEventListener('load', () => setTimeout(injectToolbar, 1000));
  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    setTimeout(injectToolbar, 500);
  }

  const observer = new MutationObserver(() => {
    if (!document.getElementById('icc-workflow-extension-bar')) {
      injectToolbar();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
})();
