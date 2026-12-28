import ExcelJS from 'exceljs';
import { getICCCategoryShortLabel } from './icc';

export interface PersonalReportExcelItem {
  id: string;
  title: string;
  isGroup: boolean;
  reportInclude: boolean;
  category?: string;
  description?: string;
  collaborator?: string;
  startDate?: string;
  endDate?: string;
  location?: string;
  time?: string;
  status?: string;
}

export async function exportPersonalReportExcel(params: {
  items: PersonalReportExcelItem[];
  month: number; // 0 = cả năm, 1..12 = tháng
  year: number;
  staffName: string;
}): Promise<Blob> {
  const { items, month, year, staffName } = params;
  const isFullYear = month === 0;
  const mStr = String(month).padStart(2, '0');
  const periodUpper = isFullYear ? `NĂM ${year}` : `THÁNG ${mStr}/${year}`;

  const includedTasks = items.filter(
    (it) => !it.isGroup && it.reportInclude && it.category !== 'ke_hoach'
  );

  const wb = new ExcelJS.Workbook();
  wb.creator = staffName || 'Chuyên viên ICC - IUH';
  wb.created = new Date();

  const borderThin: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  };

  // Sheet 1: Tổng hợp theo nhóm việc ICC (+ theo tháng nếu cả năm)
  const wsSummary = wb.addWorksheet('Tổng hợp Công việc', {
    views: [{ showGridLines: true }],
  });
  wsSummary.columns = [
    { width: 8 },
    { width: 36 },
    { width: 16 },
    { width: 16 },
    { width: 32 },
  ];

  wsSummary.mergeCells('A1:E1');
  wsSummary.getCell('A1').value =
    'TRƯỜNG ĐẠI HỌC CÔNG NGHIỆP TP.HCM - TRUNG TÂM THÔNG TIN TRUYỀN THÔNG';
  wsSummary.getCell('A1').font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF1E3A8A' } };
  wsSummary.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  wsSummary.getRow(1).height = 22;

  wsSummary.mergeCells('A2:E2');
  wsSummary.getCell('A2').value = `THỐNG KÊ KẾT QUẢ CÔNG TÁC CÁ NHÂN - ${periodUpper}`;
  wsSummary.getCell('A2').font = { name: 'Arial', size: 13, bold: true, color: { argb: 'FF1E3A8A' } };
  wsSummary.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };
  wsSummary.getRow(2).height = 26;

  wsSummary.mergeCells('A3:E3');
  wsSummary.getCell('A3').value = `Cán bộ thực hiện: ${staffName || 'Chuyên viên ICC'} | Tổng đầu việc: ${includedTasks.length} | Xuất ngày: ${new Date().toLocaleDateString('vi-VN')}`;
  wsSummary.getCell('A3').font = { name: 'Arial', size: 10, italic: true, color: { argb: 'FF64748B' } };
  wsSummary.getCell('A3').alignment = { horizontal: 'center', vertical: 'middle' };
  wsSummary.getRow(3).height = 18;

  const h1 = wsSummary.getRow(5);
  h1.values = ['STT', 'Nhóm công việc chuyên môn', 'Số đầu việc', 'Tỷ trọng (%)', 'Ví dụ tiêu biểu'];
  h1.height = 24;
  h1.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = borderThin;
  });

  const catMap = new Map<string, PersonalReportExcelItem[]>();
  includedTasks.forEach((it) => {
    const label = getICCCategoryShortLabel(it.category || 'khac') || 'Hoạt động khác';
    if (!catMap.has(label)) catMap.set(label, []);
    catMap.get(label)!.push(it);
  });

  const catEntries = Array.from(catMap.entries()).sort((a, b) => b[1].length - a[1].length);
  catEntries.forEach(([label, list], idx) => {
    const pct = includedTasks.length > 0 ? Math.round((list.length / includedTasks.length) * 100) : 0;
    const r = wsSummary.getRow(6 + idx);
    r.values = [idx + 1, label, list.length, `${pct}%`, list[0]?.title || '—'];
    r.height = 22;
    r.eachCell((cell, col) => {
      cell.border = borderThin;
      cell.font = { name: 'Arial', size: 10 };
      if (col === 1 || col === 4) cell.alignment = { horizontal: 'center', vertical: 'middle' };
      else if (col === 3) {
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
        cell.numFmt = '#,##0';
      } else cell.alignment = { horizontal: 'left', vertical: 'middle' };
    });
  });

  if (isFullYear) {
    const startMRow = 8 + catEntries.length;
    wsSummary.getCell(`A${startMRow}`).value = `PHÂN BỔ CÔNG VIỆC THEO 12 THÁNG NĂM ${year}`;
    wsSummary.getCell(`A${startMRow}`).font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FF1E3A8A' } };
    const mh = wsSummary.getRow(startMRow + 1);
    mh.values = ['Tháng', 'Kỳ báo cáo', 'Số đầu việc', 'Tỷ trọng (%)', 'Đầu việc tiêu biểu'];
    mh.height = 23;
    mh.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
      cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.border = borderThin;
    });

    for (let m = 1; m <= 12; m += 1) {
      const mPfx = `${year}-${String(m).padStart(2, '0')}`;
      const mItems = includedTasks.filter((it) => {
        const d = (it.endDate || it.startDate || '').slice(0, 7);
        return d === mPfx;
      });
      const pct = includedTasks.length > 0 ? Math.round((mItems.length / includedTasks.length) * 100) : 0;
      const mr = wsSummary.getRow(startMRow + 1 + m);
      mr.values = [m, `Tháng ${String(m).padStart(2, '0')}/${year}`, mItems.length, `${pct}%`, mItems[0]?.title || '—'];
      mr.height = 21;
      mr.eachCell((cell, col) => {
        cell.border = borderThin;
        cell.font = { name: 'Arial', size: 10 };
        if (col === 1 || col === 4) cell.alignment = { horizontal: 'center', vertical: 'middle' };
        else if (col === 3) {
          cell.alignment = { horizontal: 'right', vertical: 'middle' };
          cell.numFmt = '#,##0';
        }
      });
    }
  }

  // Sheet 2: Danh sách đầu việc chi tiết
  const wsDetail = wb.addWorksheet('Chi tiết Đầu việc', {
    views: [{ showGridLines: true }],
  });
  wsDetail.columns = [
    { width: 7 },
    { width: 22 },
    { width: 44 },
    { width: 14 },
    { width: 14 },
    { width: 22 },
    { width: 34 },
  ];

  wsDetail.mergeCells('A1:G1');
  wsDetail.getCell('A1').value = `CHI TIẾT CÔNG VIỆC CÁ NHÂN - ${periodUpper}`;
  wsDetail.getCell('A1').font = { name: 'Arial', size: 12, bold: true, color: { argb: 'FF1E3A8A' } };
  wsDetail.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  wsDetail.getRow(1).height = 24;

  const h2 = wsDetail.getRow(3);
  h2.values = ['STT', 'Nhóm công việc', 'Nội dung công việc', 'Bắt đầu', 'Kết thúc', 'Địa điểm', 'Mô tả / Phối hợp'];
  h2.height = 24;
  h2.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = borderThin;
  });

  includedTasks.forEach((it, idx) => {
    const r = wsDetail.getRow(4 + idx);
    r.values = [
      idx + 1,
      getICCCategoryShortLabel(it.category || 'khac') || 'Khác',
      it.title,
      (it.startDate || '').slice(0, 10),
      (it.endDate || '').slice(0, 10),
      it.location || '',
      [it.description || '', it.collaborator ? `Phối hợp: ${it.collaborator}` : '']
        .filter(Boolean)
        .join(' | '),
    ];
    r.height = 22;
    r.eachCell((cell, col) => {
      cell.border = borderThin;
      cell.font = { name: 'Arial', size: 10 };
      if (col === 1 || col === 4 || col === 5) cell.alignment = { horizontal: 'center', vertical: 'middle' };
      else cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
    });
  });

  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}
