/**
 * ICC WorkFlow - Content Script cho trang Lịch công tác ICC Online
 * Tự động nhúng nút "Đẩy sang ICC WorkFlow" và "Xuất file Excel"
 */

(function () {
  'use strict';

  // Hàm bóc tách bảng lịch
  function parseICCTable() {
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
        });
      });
    });

    return events;
  }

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

  // Hàm xuất file Excel (CSV UTF-8 with BOM)
  function exportToExcel(events) {
    if (!events.length) {
      alert('Không có dữ liệu lịch để xuất!');
      return;
    }

    const headers = ['STT', 'NGÀY', 'THỨ', 'GIỜ', 'NỘI DUNG CÔNG TÁC', 'ĐỊA ĐIỂM', 'THÀNH PHẦN', 'NHÓM VIỆC CHUẨN ICC'];
    const rows = events.map((ev, i) => [
      i + 1,
      `"${ev.date}"`,
      `"${ev.day}"`,
      `"${ev.time}"`,
      `"${ev.title.replace(/"/g, '""')}"`,
      `"${ev.loc.replace(/"/g, '""')}"`,
      `"${ev.assignee.replace(/"/g, '""')}"`,
      `"${detectICCCategory(ev.title)}"`,
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    // Tìm thông tin tuần từ trang
    const weekMatch = document.body.innerText.match(/Week\s*(\d+)[,\s]+(\d{4})/i);
    const filename = weekMatch
      ? `Lich_Cong_Tac_ICC_Tuan_${weekMatch[1]}_${weekMatch[2]}.csv`
      : `Lich_Cong_Tac_ICC_${new Date().toISOString().slice(0, 10)}.csv`;

    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // Nhúng thanh công cụ vào giao diện trang ICC
  function injectToolbar() {
    if (document.getElementById('icc-workflow-extension-bar')) return;

    // Tìm vị trí gần nút "Đăng ký lịch" hoặc tiêu đề bảng
    const regBtn = Array.from(document.querySelectorAll('button, a')).find((el) =>
      el.innerText.includes('Đăng ký lịch')
    );

    const container = document.createElement('div');
    container.id = 'icc-workflow-extension-bar';
    container.style.cssText =
      'display:inline-flex;align-items:center;gap:8px;margin-left:12px;vertical-align:middle;';

    // Nút 1: Đẩy sang ICC WorkFlow
    const btnSync = document.createElement('button');
    btnSync.type = 'button';
    btnSync.innerText = 'Đẩy sang ICC WorkFlow';
    btnSync.style.cssText =
      'padding:8px 16px;background:#0284c7;color:#ffffff;border:none;border-radius:6px;font-weight:700;font-size:13px;cursor:pointer;box-shadow:0 2px 6px rgba(2,132,199,0.3);transition:background 0.2s;';
    btnSync.onmouseover = () => (btnSync.style.background = '#0369a1');
    btnSync.onmouseout = () => (btnSync.style.background = '#0284c7');

    btnSync.onclick = () => {
      const events = parseICCTable();
      if (!events.length) {
        alert('Không tìm thấy dòng lịch công tác nào trên màn hình!');
        return;
      }
      const jsonStr = encodeURIComponent(JSON.stringify(events));
      window.open('http://localhost:3000/admin/schedule/?import_icc=' + jsonStr, '_blank');
    };

    // Nút 2: Xuất file Excel
    const btnExcel = document.createElement('button');
    btnExcel.type = 'button';
    btnExcel.innerText = 'Xuất file Excel';
    btnExcel.style.cssText =
      'padding:8px 16px;background:#15803d;color:#ffffff;border:none;border-radius:6px;font-weight:700;font-size:13px;cursor:pointer;box-shadow:0 2px 6px rgba(21,128,61,0.3);transition:background 0.2s;';
    btnExcel.onmouseover = () => (btnExcel.style.background = '#166534');
    btnExcel.onmouseout = () => (btnExcel.style.background = '#15803d');

    btnExcel.onclick = () => {
      const events = parseICCTable();
      exportToExcel(events);
    };

    container.appendChild(btnSync);
    container.appendChild(btnExcel);

    if (regBtn && regBtn.parentNode) {
      regBtn.parentNode.insertBefore(container, regBtn.nextSibling);
    } else {
      // Chèn ở đầu container bảng
      const table = document.querySelector('table');
      if (table && table.parentNode) {
        table.parentNode.insertBefore(container, table);
      }
    }
  }

  // Khởi chạy khi trang đã tải xong
  window.addEventListener('load', () => {
    setTimeout(injectToolbar, 1000);
  });

  // Chạy ngay nếu trang đã sẵn sàng
  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    setTimeout(injectToolbar, 500);
  }

  // Lắng nghe thay đổi DOM khi chuyển tuần qua AJAX
  const observer = new MutationObserver(() => {
    if (!document.getElementById('icc-workflow-extension-bar')) {
      injectToolbar();
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });
})();
