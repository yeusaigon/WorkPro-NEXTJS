import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableBorders,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import ExcelJS from 'exceljs';
import { formatDisplayDate } from './event-booking-constants';
import {
  LED_NHA_H_SPECS,
  LED_STATUS_LABELS,
  LED_UNIT_TYPE_LABELS,
  type LedUnitType,
  calcLedDurationMinutes,
} from './led-booking-constants';
import type { LedBookingRecord } from './led-booking-service';

const FONT_NAME = 'Times New Roman';

const NO_BORDER = {
  top: { style: BorderStyle.NONE, size: 0, color: 'auto' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'auto' },
  left: { style: BorderStyle.NONE, size: 0, color: 'auto' },
  right: { style: BorderStyle.NONE, size: 0, color: 'auto' },
};

const THIN_BORDER = {
  top: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' },
  bottom: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' },
  left: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' },
  right: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' },
};

export interface LedMonthStatInput {
  month: string;
  label: string;
  total: number;
  approved: number;
  pending: number;
  rejected: number;
  cancelled: number;
  approvedHours: number;
  unitCount: number;
}

export interface LedUnitStatInput {
  unitName: string;
  unitTypeLabel: string;
  totalBookings: number;
  approvedBookings: number;
  approvedHours: number;
  latestDate: string;
  latestProgram: string;
  requesterName: string;
  requesterPhone: string;
}

export interface LedUnitTypeEfficiencyInput {
  unitType: LedUnitType;
  label: string;
  totalBookings: number;
  approvedBookings: number;
  approvedHours: number;
  sharePct: number;
}

export interface LedStatsExportPayload {
  periodLabel: string;
  year: string;
  month: string; // '01'..'12' | 'all'
  reporterName: string;
  summary: {
    total: number;
    approved: number;
    pending: number;
    rejected: number;
    cancelled: number;
    approvedHours: number;
    uniqueUnits: number;
    approvalRate?: number;
    techPassRate?: number;
    activeDays?: number;
    avgHoursPerApproved?: number;
    portalCount?: number;
  };
  monthRows: LedMonthStatInput[];
  records: LedBookingRecord[];
  units: LedUnitStatInput[];
  unitTypeBreakdown?: LedUnitTypeEfficiencyInput[];
}

export { calcLedDurationMinutes };

export function calcLedDurationHours(timeStart: string, timeEnd: string): number {
  return Math.round((calcLedDurationMinutes(timeStart, timeEnd) / 60) * 10) / 10;
}

export function buildLedEfficiencyBreakdowns(records: LedBookingRecord[]) {
  const unitOrder: LedUnitType[] = ['khoa_vien', 'phong_ban', 'trung_tam', 'doan_hoi', 'clb_khac'];
  const unitAgg = new Map<
    LedUnitType,
    { totalBookings: number; approvedBookings: number; approvedMinutes: number }
  >(unitOrder.map((k) => [k, { totalBookings: 0, approvedBookings: 0, approvedMinutes: 0 }]));

  const activeDaySet = new Set<string>();
  let totalApprovedMinutes = 0;
  let approvedCount = 0;
  let cancelledCount = 0;
  let rejectedCount = 0;
  let portalCount = 0;

  for (const rec of records) {
    const mins = calcLedDurationMinutes(rec.timeStart, rec.timeEnd);
    const isApproved = rec.status === 'approved';
    if (rec.source !== 'admin') portalCount += 1;
    if (isApproved) {
      approvedCount += 1;
      totalApprovedMinutes += mins;
      if (rec.date) activeDaySet.add(rec.date);
    } else if (rec.status === 'cancelled') {
      cancelledCount += 1;
    } else if (rec.status === 'rejected') {
      rejectedCount += 1;
    }

    const uKey: LedUnitType = unitAgg.has(rec.unitType) ? rec.unitType : 'clb_khac';
    const uEntry = unitAgg.get(uKey)!;
    uEntry.totalBookings += 1;
    if (isApproved) {
      uEntry.approvedBookings += 1;
      uEntry.approvedMinutes += mins;
    }
  }

  const totalHours = totalApprovedMinutes / 60;
  const unitTypeBreakdown: LedUnitTypeEfficiencyInput[] = unitOrder
    .map((uKey) => {
      const entry = unitAgg.get(uKey)!;
      const hours = Math.round((entry.approvedMinutes / 60) * 10) / 10;
      const sharePct = totalApprovedMinutes > 0 ? Math.round((entry.approvedMinutes / totalApprovedMinutes) * 100) : 0;
      return {
        unitType: uKey,
        label: LED_UNIT_TYPE_LABELS[uKey],
        totalBookings: entry.totalBookings,
        approvedBookings: entry.approvedBookings,
        approvedHours: hours,
        sharePct,
      };
    })
    .sort((a, b) => b.approvedHours - a.approvedHours || b.totalBookings - a.totalBookings);

  const nonCancelled = Math.max(0, records.length - cancelledCount);
  const approvalRate = records.length > 0 ? Math.round((approvedCount / records.length) * 100) : 0;
  const techPassRate =
    nonCancelled > 0 ? Math.round(((nonCancelled - rejectedCount) / nonCancelled) * 100) : 0;
  const avgHoursPerApproved =
    approvedCount > 0 ? Math.round((totalHours / approvedCount) * 10) / 10 : 0;

  return {
    unitTypeBreakdown,
    activeDays: activeDaySet.size,
    approvalRate,
    techPassRate,
    avgHoursPerApproved,
    portalCount,
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Kết xuất hình ảnh biểu đồ hiệu quả khai thác LED (PNG 1400×580) để nhúng vào Word (.docx)
 */
async function renderLedEfficiencyChartPng(
  payload: LedStatsExportPayload,
  metrics: {
    unitTypeBreakdown: LedUnitTypeEfficiencyInput[];
    approvalRate: number;
    techPassRate: number;
    activeDays: number;
    avgHoursPerApproved: number;
  },
): Promise<Uint8Array | null> {
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = 1400;
  canvas.height = 580;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const FONT_UI = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';

  // Background card
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 1400, 580);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 1398, 578);

  // Top Header Strip
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(2, 2, 1396, 54);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(2, 56);
  ctx.lineTo(1398, 56);
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = `700 20px ${FONT_UI}`;
  ctx.fillText(
    `BIỂU ĐỒ HIỆU QUẢ KHAI THÁC MÀN HÌNH LED NHÀ H — ${payload.periodLabel.toUpperCase()}`,
    24,
    35,
  );

  // Legend on header right
  ctx.fillStyle = '#21409a';
  ctx.fillRect(1020, 22, 14, 14);
  ctx.fillStyle = '#334155';
  ctx.font = `600 15px ${FONT_UI}`;
  ctx.fillText('Giờ phát duyệt', 1040, 34);

  if (payload.month !== 'all') {
    ctx.fillStyle = '#0d9488';
    ctx.fillRect(1168, 22, 14, 14);
    ctx.fillStyle = '#334155';
    ctx.fillText(`Tháng ${payload.month}`, 1188, 34);
  } else {
    ctx.fillStyle = '#93c5fd';
    ctx.fillRect(1168, 22, 14, 14);
    ctx.fillStyle = '#334155';
    ctx.fillText('Lượt ĐK', 1188, 34);
  }

  // Left Panel: Monthly Trend Chart
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, 20, 74, 830, 486, 10);
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = `700 17px ${FONT_UI}`;
  ctx.fillText(`Xu hướng giờ phát duyệt & lượt đăng ký theo tháng (Năm ${payload.year})`, 40, 105);

  const chartLeft = 74;
  const chartTop = 140;
  const chartWidth = 754;
  const chartHeight = 355;
  const chartBottom = chartTop + chartHeight;
  const maxHours = Math.max(4, ...payload.monthRows.map((m) => m.approvedHours));
  const yCeiling = Math.ceil(maxHours / 4) * 4;

  // Gridlines
  ctx.font = `500 13px ${FONT_UI}`;
  for (let step = 0; step <= 4; step += 1) {
    const val = (yCeiling / 4) * step;
    const yPos = chartBottom - (chartHeight * step) / 4;
    ctx.strokeStyle = step === 0 ? '#94a3b8' : '#e2e8f0';
    ctx.lineWidth = step === 0 ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(chartLeft, yPos);
    ctx.lineTo(chartLeft + chartWidth, yPos);
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(val * 10) / 10}g`, chartLeft - 10, yPos + 4);
  }

  const colGap = chartWidth / 12;
  const barW = 34;

  payload.monthRows.forEach((m, idx) => {
    const centerX = chartLeft + colGap * idx + colGap / 2;
    const isActive = payload.month !== 'all' && m.month === payload.month;
    const barH = yCeiling > 0 ? (m.approvedHours / yCeiling) * (chartHeight - 16) : 0;

    // Bar
    if (barH > 0) {
      ctx.fillStyle = isActive ? '#0d9488' : '#21409a';
      drawRoundedRect(ctx, centerX - barW / 2, chartBottom - barH, barW, barH, 5);
      ctx.fill();
    } else {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(centerX - barW / 2, chartBottom - 3, barW, 3);
    }

    // Top Value Label
    ctx.textAlign = 'center';
    if (m.approvedHours > 0 || m.total > 0) {
      ctx.fillStyle = isActive ? '#0f766e' : '#1e3a8a';
      ctx.font = `700 13px ${FONT_UI}`;
      ctx.fillText(`${m.approvedHours}g`, centerX, Math.max(chartTop + 12, chartBottom - barH - 22));
      ctx.fillStyle = '#64748b';
      ctx.font = `500 12px ${FONT_UI}`;
      ctx.fillText(`(${m.total} ĐK)`, centerX, Math.max(chartTop + 26, chartBottom - barH - 6));
    }

    // X Label
    ctx.fillStyle = isActive ? '#0f766e' : '#334155';
    ctx.font = `${isActive ? '700' : '600'} 14px ${FONT_UI}`;
    ctx.fillText(`T${m.month}`, centerX, chartBottom + 24);
  });
  ctx.textAlign = 'left';

  // Right Panel: Unit Type Distribution + Quality Metrics
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, 870, 74, 510, 486, 10);
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = `700 17px ${FONT_UI}`;
  ctx.fillText(`Tỷ trọng khai thác theo nhóm đơn vị (${payload.periodLabel})`, 890, 105);

  const unitPalette = ['#21409a', '#0d9488', '#2563eb', '#7c3aed', '#d97706'];
  metrics.unitTypeBreakdown.slice(0, 5).forEach((u, idx) => {
    const rowY = 136 + idx * 58;
    ctx.fillStyle = '#1e293b';
    ctx.font = `600 14.5px ${FONT_UI}`;
    ctx.fillText(u.label, 890, rowY + 12);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 14px ${FONT_UI}`;
    ctx.fillText(`${u.approvedHours} giờ (${u.sharePct}%) · ${u.totalBookings} lượt`, 1360, rowY + 12);
    ctx.textAlign = 'left';

    // Track
    ctx.fillStyle = '#f1f5f9';
    drawRoundedRect(ctx, 890, rowY + 22, 470, 12, 6);
    ctx.fill();

    // Fill
    if (u.sharePct > 0) {
      ctx.fillStyle = unitPalette[idx % unitPalette.length];
      drawRoundedRect(ctx, 890, rowY + 22, Math.max(12, (470 * u.sharePct) / 100), 12, 6);
      ctx.fill();
    }
  });

  // Bottom Right: 3 Executive Efficiency Boxes
  ctx.strokeStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.moveTo(890, 444);
  ctx.lineTo(1360, 444);
  ctx.stroke();

  const summaryBoxes = [
    { label: 'Tỷ lệ duyệt phát', val: `${metrics.approvalRate}%`, sub: `${payload.summary.approved}/${payload.summary.total} lượt` },
    { label: 'Chuẩn 3328×832', val: `${metrics.techPassRate}%`, sub: `${payload.summary.rejected} chỉnh file` },
    { label: 'Ngày có lịch phát', val: `${metrics.activeDays} ngày`, sub: `TB ${metrics.avgHoursPerApproved}g/lịch` },
  ];
  summaryBoxes.forEach((box, idx) => {
    const boxX = 890 + idx * 160;
    const boxY = 462;
    ctx.fillStyle = '#f8fafc';
    drawRoundedRect(ctx, boxX, boxY, 150, 78, 8);
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.stroke();

    ctx.fillStyle = '#475569';
    ctx.font = `600 13px ${FONT_UI}`;
    ctx.fillText(box.label, boxX + 12, boxY + 22);
    ctx.fillStyle = '#21409a';
    ctx.font = `700 20px ${FONT_UI}`;
    ctx.fillText(box.val, boxX + 12, boxY + 48);
    ctx.fillStyle = '#64748b';
    ctx.font = `500 12px ${FONT_UI}`;
    ctx.fillText(box.sub, boxX + 12, boxY + 67);
  });

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return null;
  return new Uint8Array(await blob.arrayBuffer());
}

function txt(text: string, opts?: { bold?: boolean; italic?: boolean; size?: number; color?: string }) {
  return new TextRun({
    text,
    font: FONT_NAME,
    size: opts?.size ?? 24,
    bold: opts?.bold,
    italics: opts?.italic,
    color: opts?.color,
  });
}

function p(
  runs: TextRun | TextRun[],
  opts?: { align?: (typeof AlignmentType)[keyof typeof AlignmentType]; before?: number; after?: number },
) {
  return new Paragraph({
    alignment: opts?.align ?? AlignmentType.LEFT,
    spacing: { before: opts?.before ?? 40, after: opts?.after ?? 60, line: 276 },
    children: Array.isArray(runs) ? runs : [runs],
  });
}

function cell(
  paragraphs: Paragraph | Paragraph[],
  widthPct?: number,
  bordered = true,
  shading?: string,
) {
  return new TableCell({
    borders: bordered ? THIN_BORDER : NO_BORDER,
    width: widthPct ? { size: widthPct, type: WidthType.PERCENTAGE } : undefined,
    shading: shading ? { fill: shading } : undefined,
    margins: { top: 75, bottom: 75, left: 95, right: 95 },
    children: Array.isArray(paragraphs) ? paragraphs : [paragraphs],
  });
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Xuất Báo cáo Khai thác Màn hình LED (.docx) kèm biểu đồ trực quan hiệu suất sử dụng
 */
export async function exportLedStatsDocx(payload: LedStatsExportPayload) {
  const now = new Date();
  const dateLine = `TP. Hồ Chí Minh, ngày ${String(now.getDate()).padStart(2, '0')} tháng ${String(
    now.getMonth() + 1,
  ).padStart(2, '0')} năm ${now.getFullYear()}`;

  const sortedRecords = [...payload.records].sort(
    (a, b) => a.date.localeCompare(b.date) || a.timeStart.localeCompare(b.timeStart),
  );
  const derived = buildLedEfficiencyBreakdowns(sortedRecords);
  const unitTypeBreakdown = payload.unitTypeBreakdown ?? derived.unitTypeBreakdown;
  const approvalRate = payload.summary.approvalRate ?? derived.approvalRate;
  const techPassRate = payload.summary.techPassRate ?? derived.techPassRate;
  const activeDays = payload.summary.activeDays ?? derived.activeDays;
  const avgHoursPerApproved = payload.summary.avgHoursPerApproved ?? derived.avgHoursPerApproved;
  const portalCount = payload.summary.portalCount ?? derived.portalCount;
  const showMonthTable = payload.month === 'all';

  const chartPng = await renderLedEfficiencyChartPng(payload, {
    unitTypeBreakdown,
    approvalRate,
    techPassRate,
    activeDays,
    avgHoursPerApproved,
  });

  const headerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TableBorders.NONE,
    rows: [
      new TableRow({
        children: [
          cell(
            [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20, line: 240 },
                children: [txt('TRƯỜNG ĐẠI HỌC CÔNG NGHIỆP TP.HCM', { size: 20 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20, line: 240 },
                children: [txt('TRUNG TÂM THÔNG TIN – TRUYỀN THÔNG', { bold: true, size: 19 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 40, line: 200 },
                children: [txt('───────────────', { size: 16 })],
              }),
            ],
            48,
            false,
          ),
          cell(
            [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20, line: 240 },
                children: [txt('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', { bold: true, size: 20 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20, line: 240 },
                children: [txt('Độc lập - Tự do - Hạnh phúc', { bold: true, size: 22 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 40, line: 200 },
                children: [txt('──────────────────────', { size: 16 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 20, after: 0, line: 240 },
                children: [txt(dateLine, { italic: true, size: 21 })],
              }),
            ],
            52,
            false,
          ),
        ],
      }),
    ],
  });

  const summaryTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: [
          cell(p(txt('NHÓM CHỈ TIÊU HIỆU SUẤT', { bold: true, size: 21, color: 'FFFFFF' })), 38, true, '21409A'),
          cell(p(txt('KẾT QUẢ THỰC HIỆN TRONG KỲ', { bold: true, size: 21, color: 'FFFFFF' })), 62, true, '21409A'),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          cell(p(txt('Tổng nhu cầu đăng ký phát LED', { bold: true, size: 22 })), 38),
          cell(
            p(
              txt(
                `${payload.summary.total} lượt (${portalCount} đăng ký trực tuyến) · ${payload.summary.uniqueUnits} đơn vị tham gia.`,
                { size: 22 },
              ),
            ),
            62,
          ),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          cell(p(txt('Tỷ lệ phê duyệt & Chuẩn kỹ thuật', { bold: true, size: 22 })), 38, true, 'F8FAFC'),
          cell(
            p(
              txt(
                `Đã duyệt: ${payload.summary.approved}/${payload.summary.total} lượt (tỷ lệ duyệt ${approvalRate}%) · Đạt chuẩn kỹ thuật 3328×832: ${techPassRate}% (${payload.summary.rejected} lượt yêu cầu chỉnh file).`,
                { size: 22 },
              ),
            ),
            62,
            true,
            'F8FAFC',
          ),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          cell(p(txt('Hiệu suất thời lượng vận hành', { bold: true, size: 22 })), 38),
          cell(
            p(
              txt(
                `${payload.summary.approvedHours} giờ phát đã duyệt trên ${activeDays} ngày hoạt động (trung bình ${avgHoursPerApproved} giờ/chương trình).`,
                { size: 22 },
              ),
            ),
            62,
          ),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          cell(p(txt('Hồ sơ đang chờ & Đã hủy', { bold: true, size: 22 })), 38, true, 'F8FAFC'),
          cell(
            p(
              txt(
                `Chờ tiếp nhận: ${payload.summary.pending} · Yêu cầu chỉnh file: ${payload.summary.rejected} · Đã hủy: ${payload.summary.cancelled}.`,
                { size: 22 },
              ),
            ),
            62,
            true,
            'F8FAFC',
          ),
        ],
      }),
    ],
  });

  const children: Array<Paragraph | Table> = [
    headerTable,
    p(txt('BÁO CÁO HIỆU QUẢ KHAI THÁC & VẬN HÀNH MÀN HÌNH LED', { bold: true, size: 28 }), {
      align: AlignmentType.CENTER,
      before: 180,
      after: 30,
    }),
    p(txt(`${LED_NHA_H_SPECS.screenName} — ${payload.periodLabel}`, { bold: true, italic: true, size: 24 }), {
      align: AlignmentType.CENTER,
      before: 0,
      after: 120,
    }),
    p(txt('I. TỔNG HỢP CHỈ TIÊU HIỆU SUẤT KHAI THÁC', { bold: true, size: 25 }), {
      before: 100,
      after: 60,
    }),
    summaryTable,
    p(txt('II. BIỂU ĐỒ MỨC ĐỘ HIỆU QUẢ SỬ DỤNG MÀN HÌNH LED', { bold: true, size: 25 }), {
      before: 160,
      after: 60,
    }),
  ];

  if (chartPng) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 40, after: 40 },
        children: [
          new ImageRun({
            type: 'png',
            data: chartPng,
            transformation: { width: 615, height: 255 },
          }),
        ],
      }),
      p(
        txt(
          `Biểu đồ 1: Xu hướng giờ phát duyệt theo tháng (Năm ${payload.year}), tỷ trọng khai thác theo nhóm đơn vị và các chỉ số vận hành — ${payload.periodLabel}.`,
          { italic: true, size: 20, color: '475569' },
        ),
        { align: AlignmentType.CENTER, before: 0, after: 100 },
      ),
    );
  } else {
    children.push(
      p(
        txt(
          unitTypeBreakdown
            .filter((u) => u.totalBookings > 0)
            .map((u) => `${u.label}: ${u.approvedHours} giờ (${u.sharePct}%)`)
            .join(' | ') || 'Chưa có dữ liệu biểu đồ.',
          { italic: true, size: 22 },
        ),
      ),
    );
  }

  let nextSec = 3;
  const romanOf = (n: number) => (n === 3 ? 'III' : n === 4 ? 'IV' : 'V');

  if (showMonthTable) {
    const yearTotals = payload.monthRows.reduce(
      (acc, m) => ({
        total: acc.total + m.total,
        approved: acc.approved + m.approved,
        pending: acc.pending + m.pending,
        rejected: acc.rejected + m.rejected,
        cancelled: acc.cancelled + m.cancelled,
        approvedHours: Math.round((acc.approvedHours + m.approvedHours) * 10) / 10,
      }),
      { total: 0, approved: 0, pending: 0, rejected: 0, cancelled: 0, approvedHours: 0 },
    );

    children.push(
      p(txt(`${romanOf(nextSec)}. BẢNG THỐNG KÊ THEO 12 THÁNG — NĂM ${payload.year}`, { bold: true, size: 25 }), {
        before: 160,
        after: 80,
      }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            tableHeader: true,
            cantSplit: true,
            children: [
              cell(p(txt('Tháng', { bold: true, size: 21, color: 'FFFFFF' }), { align: AlignmentType.CENTER }), 14, true, '21409A'),
              cell(p(txt('Tổng ĐK', { bold: true, size: 21, color: 'FFFFFF' }), { align: AlignmentType.CENTER }), 12, true, '21409A'),
              cell(p(txt('Đã duyệt', { bold: true, size: 21, color: 'FFFFFF' }), { align: AlignmentType.CENTER }), 12, true, '21409A'),
              cell(p(txt('Chờ duyệt', { bold: true, size: 21, color: 'FFFFFF' }), { align: AlignmentType.CENTER }), 12, true, '21409A'),
              cell(p(txt('Chỉnh file', { bold: true, size: 21, color: 'FFFFFF' }), { align: AlignmentType.CENTER }), 12, true, '21409A'),
              cell(p(txt('Đã hủy', { bold: true, size: 21, color: 'FFFFFF' }), { align: AlignmentType.CENTER }), 12, true, '21409A'),
              cell(p(txt('Giờ phát', { bold: true, size: 21, color: 'FFFFFF' }), { align: AlignmentType.CENTER }), 14, true, '21409A'),
              cell(p(txt('Đơn vị', { bold: true, size: 21, color: 'FFFFFF' }), { align: AlignmentType.CENTER }), 12, true, '21409A'),
            ],
          }),
          ...payload.monthRows.map(
            (m, idx) =>
              new TableRow({
                cantSplit: true,
                children: [
                  cell(p(txt(m.label, { bold: true, size: 21 })), 14, true, idx % 2 === 1 ? 'F8FAFC' : undefined),
                  cell(p(txt(String(m.total), { size: 21 }), { align: AlignmentType.CENTER }), 12, true, idx % 2 === 1 ? 'F8FAFC' : undefined),
                  cell(p(txt(String(m.approved), { size: 21 }), { align: AlignmentType.CENTER }), 12, true, idx % 2 === 1 ? 'F8FAFC' : undefined),
                  cell(p(txt(String(m.pending), { size: 21 }), { align: AlignmentType.CENTER }), 12, true, idx % 2 === 1 ? 'F8FAFC' : undefined),
                  cell(p(txt(String(m.rejected), { size: 21 }), { align: AlignmentType.CENTER }), 12, true, idx % 2 === 1 ? 'F8FAFC' : undefined),
                  cell(p(txt(String(m.cancelled), { size: 21 }), { align: AlignmentType.CENTER }), 12, true, idx % 2 === 1 ? 'F8FAFC' : undefined),
                  cell(p(txt(`${m.approvedHours} giờ`, { size: 21 }), { align: AlignmentType.CENTER }), 14, true, idx % 2 === 1 ? 'F8FAFC' : undefined),
                  cell(p(txt(String(m.unitCount), { size: 21 }), { align: AlignmentType.CENTER }), 12, true, idx % 2 === 1 ? 'F8FAFC' : undefined),
                ],
              }),
          ),
          new TableRow({
            cantSplit: true,
            children: [
              cell(p(txt('Tổng cả năm', { bold: true, size: 21 })), 14, true, 'E2E8F0'),
              cell(p(txt(String(yearTotals.total), { bold: true, size: 21 }), { align: AlignmentType.CENTER }), 12, true, 'E2E8F0'),
              cell(p(txt(String(yearTotals.approved), { bold: true, size: 21 }), { align: AlignmentType.CENTER }), 12, true, 'E2E8F0'),
              cell(p(txt(String(yearTotals.pending), { bold: true, size: 21 }), { align: AlignmentType.CENTER }), 12, true, 'E2E8F0'),
              cell(p(txt(String(yearTotals.rejected), { bold: true, size: 21 }), { align: AlignmentType.CENTER }), 12, true, 'E2E8F0'),
              cell(p(txt(String(yearTotals.cancelled), { bold: true, size: 21 }), { align: AlignmentType.CENTER }), 12, true, 'E2E8F0'),
              cell(p(txt(`${yearTotals.approvedHours} giờ`, { bold: true, size: 21 }), { align: AlignmentType.CENTER }), 14, true, 'E2E8F0'),
              cell(p(txt(String(payload.summary.uniqueUnits), { bold: true, size: 21 }), { align: AlignmentType.CENTER }), 12, true, 'E2E8F0'),
            ],
          }),
        ],
      }),
    );
    nextSec += 1;
  }

  children.push(
    p(
      txt(`${romanOf(nextSec)}. DANH SÁCH LỊCH PHÁT MÀN HÌNH LED (${sortedRecords.length} HỒ SƠ)`, {
        bold: true,
        size: 25,
      }),
      { before: 180, after: 80 },
    ),
  );
  nextSec += 1;

  if (sortedRecords.length === 0) {
    children.push(p(txt('Không có lịch phát Màn hình LED ghi nhận trong kỳ này.', { italic: true, size: 22 })));
  } else {
    const detailRows: TableRow[] = [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: [
          cell(p(txt('STT', { bold: true, size: 20, color: 'FFFFFF' }), { align: AlignmentType.CENTER }), 6, true, '21409A'),
          cell(p(txt('Mã HS & Thời gian', { bold: true, size: 20, color: 'FFFFFF' }), { align: AlignmentType.CENTER }), 20, true, '21409A'),
          cell(p(txt('Thời lượng', { bold: true, size: 20, color: 'FFFFFF' }), { align: AlignmentType.CENTER }), 10, true, '21409A'),
          cell(p(txt('Đơn vị đăng ký', { bold: true, size: 20, color: 'FFFFFF' })), 23, true, '21409A'),
          cell(p(txt('Chương trình / Nội dung phát', { bold: true, size: 20, color: 'FFFFFF' })), 26, true, '21409A'),
          cell(p(txt('Trạng thái', { bold: true, size: 20, color: 'FFFFFF' }), { align: AlignmentType.CENTER }), 15, true, '21409A'),
        ],
      }),
      ...sortedRecords.map((rec, idx) => {
        const bg = idx % 2 === 1 ? 'F8FAFC' : undefined;
        const hrs = calcLedDurationHours(rec.timeStart, rec.timeEnd);
        return new TableRow({
          cantSplit: true,
          children: [
            cell(p(txt(String(idx + 1), { size: 20 }), { align: AlignmentType.CENTER }), 6, true, bg),
            cell(
              [
                p(txt(rec.refCode, { bold: true, size: 19, color: '1E3A8A' }), { before: 10, after: 10 }),
                p(txt(`${formatDisplayDate(rec.date)} · ${rec.timeStart}–${rec.timeEnd}`, { size: 20 }), { before: 10, after: 10 }),
              ],
              20,
              true,
              bg,
            ),
            cell(p(txt(`${hrs} giờ`, { size: 20 }), { align: AlignmentType.CENTER }), 10, true, bg),
            cell(
              [
                p(txt(rec.unitName, { bold: true, size: 20 }), { before: 10, after: 10 }),
                p(txt(LED_UNIT_TYPE_LABELS[rec.unitType] || rec.unitType, { italic: true, size: 18, color: '475569' }), { before: 10, after: 10 }),
              ],
              23,
              true,
              bg,
            ),
            cell(
              [
                p(txt(rec.programTitle, { size: 20 }), { before: 10, after: 10 }),
                ...(rec.adminNote
                  ? [p(txt(`Ghi chú ICC: ${rec.adminNote}`, { italic: true, size: 18, color: '64748B' }), { before: 10, after: 10 })]
                  : []),
              ],
              26,
              true,
              bg,
            ),
            cell(p(txt(LED_STATUS_LABELS[rec.status] || rec.status, { bold: true, size: 19 }), { align: AlignmentType.CENTER }), 15, true, bg),
          ],
        });
      }),
    ];

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: detailRows,
      }),
    );
  }

  const repeatOrMultiUnits = payload.units.filter((u) => u.totalBookings >= 2 || showMonthTable);
  if (repeatOrMultiUnits.length > 0 && payload.units.length > 0) {
    children.push(
      p(
        txt(
          `${romanOf(nextSec)}. TỔNG HỢP ĐƠN VỊ SỬ DỤNG MÀN HÌNH LED (${payload.units.length} ĐƠN VỊ)`,
          { bold: true, size: 25 },
        ),
        { before: 180, after: 80 },
      ),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            tableHeader: true,
            cantSplit: true,
            children: [
              cell(p(txt('STT', { bold: true, size: 20, color: 'FFFFFF' }), { align: AlignmentType.CENTER }), 7, true, '21409A'),
              cell(p(txt('Đơn vị', { bold: true, size: 20, color: 'FFFFFF' })), 33, true, '21409A'),
              cell(p(txt('Phân loại', { bold: true, size: 20, color: 'FFFFFF' })), 22, true, '21409A'),
              cell(p(txt('Lượt ĐK', { bold: true, size: 20, color: 'FFFFFF' }), { align: AlignmentType.CENTER }), 11, true, '21409A'),
              cell(p(txt('Đã duyệt', { bold: true, size: 20, color: 'FFFFFF' }), { align: AlignmentType.CENTER }), 12, true, '21409A'),
              cell(p(txt('Giờ phát', { bold: true, size: 20, color: 'FFFFFF' }), { align: AlignmentType.CENTER }), 15, true, '21409A'),
            ],
          }),
          ...payload.units.map((u, idx) => {
            const bg = idx % 2 === 1 ? 'F8FAFC' : undefined;
            return new TableRow({
              cantSplit: true,
              children: [
                cell(p(txt(String(idx + 1), { size: 20 }), { align: AlignmentType.CENTER }), 7, true, bg),
                cell(p(txt(u.unitName, { bold: true, size: 20 })), 33, true, bg),
                cell(p(txt(u.unitTypeLabel, { size: 19 })), 22, true, bg),
                cell(p(txt(String(u.totalBookings), { size: 20 }), { align: AlignmentType.CENTER }), 11, true, bg),
                cell(p(txt(String(u.approvedBookings), { size: 20 }), { align: AlignmentType.CENTER }), 12, true, bg),
                cell(p(txt(`${u.approvedHours} giờ`, { bold: true, size: 20 }), { align: AlignmentType.CENTER }), 15, true, bg),
              ],
            });
          }),
        ],
      }),
    );
  }

  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: TableBorders.NONE,
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            cell(
              [
                p(txt('LÃNH ĐẠO TRUNG TÂM', { bold: true, size: 23 }), {
                  align: AlignmentType.CENTER,
                  before: 240,
                  after: 40,
                }),
                p(txt('(Ký, ghi rõ họ tên)', { italic: true, size: 21 }), {
                  align: AlignmentType.CENTER,
                  before: 0,
                  after: 420,
                }),
              ],
              50,
              false,
            ),
            cell(
              [
                p(txt('NGƯỜI LẬP BÁO CÁO', { bold: true, size: 23 }), {
                  align: AlignmentType.CENTER,
                  before: 240,
                  after: 40,
                }),
                p(txt('(Ký, ghi rõ họ tên)', { italic: true, size: 21 }), {
                  align: AlignmentType.CENTER,
                  before: 0,
                  after: 320,
                }),
                p(txt(payload.reporterName || 'Chuyên viên ICC', { bold: true, size: 23 }), {
                  align: AlignmentType.CENTER,
                  before: 0,
                  after: 0,
                }),
              ],
              50,
              false,
            ),
          ],
        }),
      ],
    }),
  );

  const doc = new Document({
    sections: [
      {
        properties: {
          page: { margin: { top: 900, right: 900, bottom: 900, left: 1000 } },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const tag = payload.month === 'all' ? payload.year : `${payload.month}_${payload.year}`;
  downloadBlob(blob, `Bao_cao_Man_hinh_LED_${tag}.docx`);
}

/**
 * Xuất Báo cáo Hiệu suất Màn hình LED (.xlsx) bằng ExcelJS chuẩn công thức & in ấn A4
 */
export async function exportLedStatsExcel(payload: LedStatsExportPayload) {
  const wb = new ExcelJS.Workbook();
  wb.creator = payload.reporterName || 'ICC IUH';
  wb.created = new Date();

  const sortedRecords = [...payload.records].sort(
    (a, b) => a.date.localeCompare(b.date) || a.timeStart.localeCompare(b.timeStart),
  );
  const derived = buildLedEfficiencyBreakdowns(sortedRecords);
  const unitTypeBreakdown = payload.unitTypeBreakdown ?? derived.unitTypeBreakdown;
  const approvalRate = payload.summary.approvalRate ?? derived.approvalRate;
  const techPassRate = payload.summary.techPassRate ?? derived.techPassRate;
  const activeDays = payload.summary.activeDays ?? derived.activeDays;

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FF94A3B8' } },
    left: { style: 'thin', color: { argb: 'FF94A3B8' } },
    bottom: { style: 'thin', color: { argb: 'FF94A3B8' } },
    right: { style: 'thin', color: { argb: 'FF94A3B8' } },
  };

  const applySheetBanner = (
    ws: ExcelJS.Worksheet,
    lastCol: string,
    title: string,
    subtitle: string,
  ) => {
    ws.mergeCells(`A1:${lastCol}1`);
    ws.getCell('A1').value =
      'TRƯỜNG ĐẠI HỌC CÔNG NGHIỆP TP.HCM · TRUNG TÂM THÔNG TIN – TRUYỀN THÔNG';
    ws.getCell('A1').font = { name: FONT_NAME, size: 10, bold: true, color: { argb: 'FF21409A' } };
    ws.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(1).height = 20;

    ws.mergeCells(`A2:${lastCol}2`);
    ws.getCell('A2').value = title;
    ws.getCell('A2').font = { name: FONT_NAME, size: 13, bold: true, color: { argb: 'FF0F172A' } };
    ws.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(2).height = 24;

    ws.mergeCells(`A3:${lastCol}3`);
    ws.getCell('A3').value = subtitle;
    ws.getCell('A3').font = { name: FONT_NAME, size: 10.5, italic: true, color: { argb: 'FF475569' } };
    ws.getCell('A3').alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(3).height = 18;
    ws.getRow(4).height = 8;
  };

  const styleTableHeader = (row: ExcelJS.Row, fontSize = 10.5) => {
    row.height = 25;
    row.eachCell((c) => {
      c.font = { name: FONT_NAME, bold: true, color: { argb: 'FFFFFFFF' }, size: fontSize };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF21409A' } };
      c.border = thinBorder;
      c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    });
  };

  const exportedAt = new Date().toLocaleDateString('vi-VN');
  const subtitleText = `Kỳ báo cáo: ${payload.periodLabel} | Xuất ngày: ${exportedAt} | Người lập: ${payload.reporterName}`;

  // ── Sheet 1: Hieu suat khai thac ──
  const wsSummary = wb.addWorksheet('Hieu suat khai thac', {
    views: [{ showGridLines: true }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  wsSummary.columns = [
    { width: 22 },
    { width: 14 },
    { width: 15 },
    { width: 15 },
    { width: 15 },
    { width: 13 },
    { width: 15 },
    { width: 14 },
  ];
  applySheetBanner(
    wsSummary,
    'H',
    `BÁO CÁO HIỆU QUẢ KHAI THÁC MÀN HÌNH LED NHÀ H — NĂM ${payload.year}`,
    subtitleText,
  );

  const detailLastRow = Math.max(6, 5 + sortedRecords.length);
  const hasDetails = sortedRecords.length > 0;

  wsSummary.mergeCells('A5:C5');
  wsSummary.getCell('A5').value = `CHỈ TIÊU HIỆU SUẤT (${payload.periodLabel.toUpperCase()})`;
  wsSummary.getCell('D5').value = 'GIÁ TRỊ';
  ['A5', 'B5', 'C5', 'D5'].forEach((addr) => {
    const c = wsSummary.getCell(addr);
    c.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF21409A' } };
    c.border = thinBorder;
    c.alignment = { horizontal: addr === 'D5' ? 'center' : 'left', vertical: 'middle' };
  });
  wsSummary.getRow(5).height = 22;

  const kpiRows: Array<[string, number | string | ExcelJS.CellFormulaValue]> = [
    [
      'Tổng lượt đăng ký phát LED',
      hasDetails ? { formula: `COUNTA('Chi tiet lich phat LED'!B6:B${detailLastRow})`, result: payload.summary.total } : 0,
    ],
    [
      'Số lượt đã duyệt phát LED',
      hasDetails
        ? {
            formula: `COUNTIF('Chi tiet lich phat LED'!I6:I${detailLastRow},"${LED_STATUS_LABELS.approved}")`,
            result: payload.summary.approved,
          }
        : 0,
    ],
    [
      'Tổng giờ phát đã duyệt (giờ)',
      hasDetails
        ? {
            formula: `SUMIF('Chi tiet lich phat LED'!I6:I${detailLastRow},"${LED_STATUS_LABELS.approved}",'Chi tiet lich phat LED'!E6:E${detailLastRow})`,
            result: payload.summary.approvedHours,
          }
        : 0,
    ],
    ['Tỷ lệ duyệt phát (%)', `${approvalRate}%`],
    ['Tỷ lệ đạt chuẩn kỹ thuật 3328×832 (%)', `${techPassRate}%`],
    ['Số ngày có lịch phát hiệu lực', activeDays],
    ['Số đơn vị tham gia trong kỳ', payload.summary.uniqueUnits],
  ];

  kpiRows.forEach(([label, val], idx) => {
    const rIdx = 6 + idx;
    wsSummary.mergeCells(`A${rIdx}:C${rIdx}`);
    wsSummary.getCell(`A${rIdx}`).value = label;
    wsSummary.getCell(`D${rIdx}`).value = val;
    ['A', 'B', 'C', 'D'].forEach((col) => {
      const c = wsSummary.getCell(`${col}${rIdx}`);
      c.font = { name: FONT_NAME, size: 10.5, bold: col === 'D' };
      c.border = thinBorder;
      c.alignment = { horizontal: col === 'D' ? 'center' : 'left', vertical: 'middle' };
    });
    wsSummary.getRow(rIdx).height = 20;
  });

  // Unit Type Efficiency breakdown
  wsSummary.mergeCells('F5:H5');
  wsSummary.getCell('F5').value = 'CƠ CẤU THEO NHÓM ĐƠN VỊ';
  ['F5', 'G5', 'H5'].forEach((addr) => {
    const c = wsSummary.getCell(addr);
    c.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
    c.border = thinBorder;
    c.alignment = { horizontal: 'center', vertical: 'middle' };
  });
  wsSummary.getCell('F6').value = 'Nhóm đơn vị';
  wsSummary.getCell('G6').value = 'Giờ phát (h)';
  wsSummary.getCell('H6').value = 'Tỷ trọng (%)';
  ['F6', 'G6', 'H6'].forEach((addr) => {
    const c = wsSummary.getCell(addr);
    c.font = { name: FONT_NAME, size: 10, bold: true };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    c.border = thinBorder;
    c.alignment = { horizontal: addr === 'F6' ? 'left' : 'center', vertical: 'middle' };
  });
  unitTypeBreakdown.slice(0, 5).forEach((u, idx) => {
    const rIdx = 7 + idx;
    wsSummary.getCell(`F${rIdx}`).value = u.label;
    wsSummary.getCell(`G${rIdx}`).value = u.approvedHours;
    wsSummary.getCell(`H${rIdx}`).value = `${u.sharePct}%`;
    ['F', 'G', 'H'].forEach((col) => {
      const c = wsSummary.getCell(`${col}${rIdx}`);
      c.font = { name: FONT_NAME, size: 10 };
      c.border = thinBorder;
      c.alignment = { horizontal: col === 'F' ? 'left' : 'center', vertical: 'middle' };
    });
  });

  // 12-Month Breakdown Table
  const mTitleRow = 14;
  wsSummary.mergeCells(`A${mTitleRow}:H${mTitleRow}`);
  wsSummary.getCell(`A${mTitleRow}`).value = `BIẾN ĐỘNG THEO 12 THÁNG — NĂM ${payload.year}`;
  wsSummary.getCell(`A${mTitleRow}`).font = { name: FONT_NAME, size: 11.5, bold: true, color: { argb: 'FF0F172A' } };
  wsSummary.getRow(mTitleRow).height = 22;

  const mHeadRow = 15;
  const mHeader = wsSummary.getRow(mHeadRow);
  mHeader.values = [
    'Tháng',
    'Tổng ĐK',
    'Đã duyệt phát LED',
    'Chờ tiếp nhận',
    'Yêu cầu chỉnh file',
    'Đã hủy',
    'Giờ phát duyệt',
    'Số đơn vị',
  ];
  styleTableHeader(mHeader, 10.5);

  const firstMonthRow = mHeadRow + 1;
  payload.monthRows.forEach((m, idx) => {
    const r = wsSummary.getRow(firstMonthRow + idx);
    r.values = [
      m.label,
      m.total,
      m.approved,
      m.pending,
      m.rejected,
      m.cancelled,
      m.approvedHours,
      m.unitCount,
    ];
    r.height = 20;
    const isSel = payload.month !== 'all' && m.month === payload.month;
    r.eachCell((c, colIdx) => {
      c.font = { name: FONT_NAME, size: 10.5, bold: colIdx <= 2 };
      c.border = thinBorder;
      c.alignment = { horizontal: colIdx === 1 ? 'left' : 'center', vertical: 'middle' };
      if (isSel) {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
      } else if (idx % 2 === 1) {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      }
    });
  });

  const lastMonthRow = firstMonthRow + payload.monthRows.length - 1;
  const totalRow = wsSummary.getRow(lastMonthRow + 1);
  const sumFormula = (colLetter: string, fallback: number): ExcelJS.CellFormulaValue => ({
    formula: `SUM(${colLetter}${firstMonthRow}:${colLetter}${lastMonthRow})`,
    result: fallback,
  });
  totalRow.values = [
    'Tổng cả năm',
    sumFormula('B', payload.monthRows.reduce((s, r) => s + r.total, 0)),
    sumFormula('C', payload.monthRows.reduce((s, r) => s + r.approved, 0)),
    sumFormula('D', payload.monthRows.reduce((s, r) => s + r.pending, 0)),
    sumFormula('E', payload.monthRows.reduce((s, r) => s + r.rejected, 0)),
    sumFormula('F', payload.monthRows.reduce((s, r) => s + r.cancelled, 0)),
    sumFormula('G', Math.round(payload.monthRows.reduce((s, r) => s + r.approvedHours, 0) * 10) / 10),
    payload.month === 'all' ? payload.summary.uniqueUnits : '--',
  ];
  totalRow.height = 22;
  totalRow.eachCell((c, colIdx) => {
    c.font = { name: FONT_NAME, size: 10.5, bold: true };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    c.border = thinBorder;
    c.alignment = { horizontal: colIdx === 1 ? 'left' : 'center', vertical: 'middle' };
  });

  // ── Sheet 2: Chi tiet lich phat LED ──
  const wsDetail = wb.addWorksheet('Chi tiet lich phat LED', {
    views: [{ state: 'frozen', ySplit: 5, showGridLines: true }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  wsDetail.columns = [
    { width: 6 },
    { width: 18 },
    { width: 13 },
    { width: 15 },
    { width: 14 },
    { width: 28 },
    { width: 22 },
    { width: 34 },
    { width: 18 },
    { width: 20 },
    { width: 14 },
    { width: 24 },
    { width: 28 },
  ];
  applySheetBanner(
    wsDetail,
    'M',
    `CHI TIẾT LỊCH PHÁT MÀN HÌNH LED NHÀ H — ${payload.periodLabel.toUpperCase()}`,
    subtitleText,
  );
  const dHeader = wsDetail.getRow(5);
  dHeader.values = [
    'STT',
    'Mã HS',
    'Ngày chiếu',
    'Khung giờ',
    'Thời lượng (giờ)',
    'Đơn vị đăng ký',
    'Nhóm đơn vị',
    'Chương trình / Nội dung',
    'Trạng thái',
    'Người đăng ký',
    'SĐT',
    'Email',
    'Ghi chú ICC',
  ];
  styleTableHeader(dHeader);
  wsDetail.autoFilter = 'A5:M5';

  sortedRecords.forEach((rec, idx) => {
    const row = wsDetail.getRow(6 + idx);
    row.values = [
      idx + 1,
      rec.refCode,
      formatDisplayDate(rec.date),
      `${rec.timeStart} - ${rec.timeEnd}`,
      calcLedDurationHours(rec.timeStart, rec.timeEnd),
      rec.unitName,
      LED_UNIT_TYPE_LABELS[rec.unitType] || rec.unitType,
      rec.programTitle,
      LED_STATUS_LABELS[rec.status] || rec.status,
      rec.requesterName,
      rec.requesterPhone,
      rec.requesterEmail,
      rec.adminNote || '',
    ];
    row.eachCell((c, colIdx) => {
      c.font = { name: FONT_NAME, size: 10.5 };
      c.border = thinBorder;
      if (idx % 2 === 1) {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      }
      c.alignment = {
        horizontal: colIdx <= 5 ? 'center' : 'left',
        vertical: 'middle',
        wrapText: true,
      };
    });
  });

  // ── Sheet 3: Don vi su dung ──
  const wsUnits = wb.addWorksheet('Don vi su dung', {
    views: [{ state: 'frozen', ySplit: 5, showGridLines: true }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  wsUnits.columns = [
    { width: 6 },
    { width: 30 },
    { width: 24 },
    { width: 13 },
    { width: 12 },
    { width: 15 },
    { width: 14 },
    { width: 34 },
    { width: 24 },
  ];
  applySheetBanner(
    wsUnits,
    'I',
    `TỔNG HỢP ĐƠN VỊ SỬ DỤNG MÀN HÌNH LED — ${payload.periodLabel.toUpperCase()}`,
    subtitleText,
  );
  const uHeader = wsUnits.getRow(5);
  uHeader.values = [
    'STT',
    'Đơn vị đăng ký',
    'Phân loại',
    'Tổng lượt ĐK',
    'Đã duyệt',
    'Tổng giờ duyệt',
    'Ngày gần nhất',
    'Chương trình gần nhất',
    'Liên hệ',
  ];
  styleTableHeader(uHeader);
  wsUnits.autoFilter = 'A5:I5';

  payload.units.forEach((u, idx) => {
    const row = wsUnits.getRow(6 + idx);
    row.values = [
      idx + 1,
      u.unitName,
      u.unitTypeLabel,
      u.totalBookings,
      u.approvedBookings,
      u.approvedHours,
      formatDisplayDate(u.latestDate),
      u.latestProgram,
      [u.requesterName, u.requesterPhone].filter(Boolean).join(' · '),
    ];
    row.eachCell((c, colIdx) => {
      c.font = { name: FONT_NAME, size: 10.5 };
      c.border = thinBorder;
      if (idx % 2 === 1) {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      }
      c.alignment = {
        horizontal: colIdx === 1 || (colIdx >= 4 && colIdx <= 7) ? 'center' : 'left',
        vertical: 'middle',
        wrapText: true,
      };
    });
  });

  const buffer = await wb.xlsx.writeBuffer();
  const tag = payload.month === 'all' ? payload.year : `${payload.month}_${payload.year}`;
  downloadBlob(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `Bao_cao_Man_hinh_LED_${tag}.xlsx`,
  );
}
