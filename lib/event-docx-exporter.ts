import {
  AlignmentType,
  BorderStyle,
  Document,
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
import {
  POST_EVENT_STATUS_LABELS,
  SETUP_FORMAT_LABELS,
  STATUS_LABELS,
  formatDisplayDate,
  getLocationName,
  getLocationShortName,
} from './event-booking-constants';
import type { EventRegistrationRecord, PostEventStatus } from './event-booking-types';

const FONT_NAME = 'Times New Roman';

const NO_BORDER = {
  top: { style: BorderStyle.NONE, size: 0, color: 'auto' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'auto' },
  left: { style: BorderStyle.NONE, size: 0, color: 'auto' },
  right: { style: BorderStyle.NONE, size: 0, color: 'auto' },
};

const THIN_BORDER = {
  top: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
  bottom: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
  left: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
  right: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
};

function txt(text: string, opts?: { bold?: boolean; italic?: boolean; size?: number }) {
  return new TextRun({
    text,
    font: FONT_NAME,
    size: opts?.size ?? 26, // 13pt
    bold: opts?.bold,
    italics: opts?.italic,
  });
}

function p(
  runs: TextRun | TextRun[],
  opts?: { align?: (typeof AlignmentType)[keyof typeof AlignmentType]; before?: number; after?: number }
) {
  return new Paragraph({
    alignment: opts?.align ?? AlignmentType.LEFT,
    spacing: { before: opts?.before ?? 60, after: opts?.after ?? 80, line: 276 },
    children: Array.isArray(runs) ? runs : [runs],
  });
}

function cell(
  paragraphs: Paragraph | Paragraph[],
  widthPct?: number,
  bordered = true,
  shading?: string
) {
  return new TableCell({
    borders: bordered ? THIN_BORDER : NO_BORDER,
    width: widthPct ? { size: widthPct, type: WidthType.PERCENTAGE } : undefined,
    shading: shading ? { fill: shading } : undefined,
    margins: { top: 80, bottom: 80, left: 100, right: 100 },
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
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function buildOfficialHeaderTable(unitUpper = 'TRUNG TÂM THÔNG TIN – TRUYỀN THÔNG') {
  const now = new Date();
  const d = String(now.getDate()).padStart(2, '0');
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const y = now.getFullYear();

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TableBorders.NONE,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            borders: NO_BORDER,
            width: { size: 48, type: WidthType.PERCENTAGE },
            margins: { top: 40, bottom: 40, left: 40, right: 40 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20, line: 240 },
                children: [txt('TRƯỜNG ĐẠI HỌC CÔNG NGHIỆP TP.HCM', { size: 20 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20, line: 240 },
                children: [txt(unitUpper, { bold: true, size: 19 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 40, line: 200 },
                children: [txt('───────────────', { size: 16 })],
              }),
            ],
          }),
          new TableCell({
            borders: NO_BORDER,
            width: { size: 52, type: WidthType.PERCENTAGE },
            margins: { top: 40, bottom: 40, left: 40, right: 40 },
            children: [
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
                children: [txt(`Thành phố Hồ Chí Minh, ngày ${d} tháng ${m} năm ${y}`, { italic: true, size: 21 })],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

function formatScheduleSummary(rec: EventRegistrationRecord): string {
  if (!rec.timeSlots || rec.timeSlots.length === 0) {
    return `${formatDisplayDate(rec.date)} (${rec.prepStart} - ${rec.teardownEnd})`;
  }
  return rec.timeSlots
    .map((s) => `${formatDisplayDate(s.date)} (Diễn ra: ${s.timeStart}–${s.timeEnd})`)
    .join('; ');
}

/**
 * 1. Xuất Biên bản đề nghị cho phép đối tác vào Trường (.docx)
 * Tự động chọn mẫu 1 chữ ký (TT TT-TT) hoặc mẫu 3 bên ký (QL KTX + Dịch vụ + TT TT-TT) khi có thi công/điện.
 */
export async function exportCoordinationMinutesDocx(rec: EventRegistrationRecord): Promise<void> {
  const locationsText = rec.locationIds.map(getLocationName).join(', ');
  const firstSlot = rec.timeSlots?.[0];
  const prepText = firstSlot
    ? `Từ ${firstSlot.prepStart} ngày ${formatDisplayDate(firstSlot.date)}`
    : `${rec.prepStart} ngày ${formatDisplayDate(rec.date)}`;
  const runText = formatScheduleSummary(rec);
  const teardownText = firstSlot
    ? `Đến ${firstSlot.teardownEnd} (kết thúc từng ngày tổ chức)`
    : rec.teardownEnd;

  const staffRows =
    rec.staffList.length > 0
      ? rec.staffList
      : [{ fullName: rec.supervisorName || rec.contactName || '', cccd: rec.supervisorCccd || '', role: 'Giám sát', dutyNote: '' }];

  const eqRows =
    rec.equipmentList.length > 0
      ? rec.equipmentList
      : [{ name: rec.equipmentDetailsSummary || 'Theo phương án đính kèm', unit: 'Bộ', quantity: 1 }];

  const signatureCells = rec.needsConstructionOrPower || rec.needsThreePartySign
    ? [
        cell(
          [
            p(txt('PHÒNG QUẢN LÝ KTX', { bold: true, size: 24 }), { align: AlignmentType.CENTER, before: 120 }),
            p(txt('TRƯỞNG PHÒNG', { bold: true, size: 22 }), { align: AlignmentType.CENTER, after: 900 }),
          ],
          33,
          false
        ),
        cell(
          [
            p(txt('PHÒNG DỊCH VỤ', { bold: true, size: 24 }), { align: AlignmentType.CENTER, before: 120 }),
            p(txt('TRƯỞNG PHÒNG', { bold: true, size: 22 }), { align: AlignmentType.CENTER, after: 900 }),
          ],
          33,
          false
        ),
        cell(
          [
            p(txt('TT THÔNG TIN - TRUYỀN THÔNG', { bold: true, size: 24 }), { align: AlignmentType.CENTER, before: 120 }),
            p(txt('GIÁM ĐỐC', { bold: true, size: 22 }), { align: AlignmentType.CENTER, after: 900 }),
          ],
          34,
          false
        ),
      ]
    : [
        cell([p(txt(''))], 50, false),
        cell(
          [
            p(txt('TRUNG TÂM THÔNG TIN - TRUYỀN THÔNG', { bold: true, size: 24 }), { align: AlignmentType.CENTER, before: 120 }),
            p(txt('GIÁM ĐỐC', { bold: true, size: 22 }), { align: AlignmentType.CENTER, after: 900 }),
          ],
          50,
          false
        ),
      ];

  const doc = new Document({
    sections: [
      {
        children: [
          buildOfficialHeaderTable(),
          p(txt('BIÊN BẢN ĐỀ NGHỊ', { bold: true, size: 30 }), { align: AlignmentType.CENTER, before: 180, after: 40 }),
          p(txt('Về việc cho phép đối tác vào Trường', { bold: true, italic: true, size: 26 }), {
            align: AlignmentType.CENTER,
            after: 160,
          }),
          p(txt(`Mã hồ sơ: ${rec.refCode}`, { italic: true, size: 22 }), { align: AlignmentType.RIGHT }),
          p(txt('I. THÔNG TIN CHUNG', { bold: true, size: 26 }), { before: 120 }),
          p(txt('Nhân sự đối tác giám sát chương trình:', { bold: true })),
          p(txt(`- Họ và tên: ${rec.supervisorName || rec.contactName || '........................................'}`)),
          p(txt(`- Số CCCD: ${rec.supervisorCccd || rec.representativeCccd || '........................................'}`)),
          p(txt(`- Số điện thoại: ${rec.supervisorPhone || rec.contactPhone || '........................................'}`)),
          p([txt('Tên đơn vị thực hiện: ', { bold: true }), txt(rec.companyName)]),
          p([txt('Nội dung công việc / Sự kiện: ', { bold: true }), txt(rec.programContent || rec.eventTitle)]),
          p([txt('Địa điểm thực hiện: ', { bold: true }), txt(`${locationsText} (${SETUP_FORMAT_LABELS[rec.setupFormat]})`)]),
          p(txt('Thời gian:', { bold: true })),
          p(txt(`- Thời gian chuẩn bị / lắp đặt: ${prepText}`)),
          p(txt(`- Thời gian thực hiện chương trình: ${runText}`)),
          p(txt(`- Thời gian tháo dỡ hoàn trả mặt bằng: ${teardownText}`)),

          p(txt('II. DANH SÁCH NHÂN SỰ', { bold: true, size: 26 }), { before: 160 }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  cell(p(txt('STT', { bold: true, size: 24 }), { align: AlignmentType.CENTER }), 10, true, 'f1f5f9'),
                  cell(p(txt('Họ và tên', { bold: true, size: 24 })), 35, true, 'f1f5f9'),
                  cell(p(txt('Số CCCD', { bold: true, size: 24 })), 28, true, 'f1f5f9'),
                  cell(p(txt('Ghi chú / Vai trò', { bold: true, size: 24 })), 27, true, 'f1f5f9'),
                ],
              }),
              ...staffRows.map(
                (st, idx) =>
                  new TableRow({
                    children: [
                      cell(p(txt(String(idx + 1), { size: 24 }), { align: AlignmentType.CENTER }), 10),
                      cell(p(txt(st.fullName, { size: 24 })), 35),
                      cell(p(txt(st.cccd, { size: 24 })), 28),
                      cell(p(txt([st.role, st.dutyNote].filter(Boolean).join(' - '), { size: 24 })), 27),
                    ],
                  })
              ),
            ],
          }),

          p(txt('III. DANH SÁCH THIẾT BỊ / PHƯƠNG TIỆN', { bold: true, size: 26 }), { before: 160 }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  cell(p(txt('STT', { bold: true, size: 24 }), { align: AlignmentType.CENTER }), 10, true, 'f1f5f9'),
                  cell(p(txt('Tên thiết bị / Vật tư / Phương tiện', { bold: true, size: 24 })), 52, true, 'f1f5f9'),
                  cell(p(txt('ĐVT', { bold: true, size: 24 }), { align: AlignmentType.CENTER }), 18, true, 'f1f5f9'),
                  cell(p(txt('Số lượng', { bold: true, size: 24 }), { align: AlignmentType.CENTER }), 20, true, 'f1f5f9'),
                ],
              }),
              ...eqRows.map(
                (eq, idx) =>
                  new TableRow({
                    children: [
                      cell(p(txt(String(idx + 1), { size: 24 }), { align: AlignmentType.CENTER }), 10),
                      cell(p(txt(eq.name, { size: 24 })), 52),
                      cell(p(txt(eq.unit || 'Cái', { size: 24 }), { align: AlignmentType.CENTER }), 18),
                      cell(p(txt(String(eq.quantity || 1), { size: 24 }), { align: AlignmentType.CENTER }), 20),
                    ],
                  })
              ),
            ],
          }),

          p(
            txt(
              rec.needsConstructionOrPower || rec.needsThreePartySign
                ? 'Ghi chú: Sự kiện có hạng mục thi công / sử dụng điện (Áp dụng Biên bản phối hợp 3 bên).'
                : 'Ghi chú: Không thi công kết cấu lớn hoặc đấu nối điện phức tạp.',
              { italic: true, size: 22 }
            ),
            { before: 140 }
          ),

          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: TableBorders.NONE,
            rows: [new TableRow({ children: signatureCells })],
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  downloadBlob(blob, `${rec.refCode}_Bien_ban_doi_tac_vao_truong.docx`);
}

/**
 * 2. Xuất Cam kết đảm bảo an toàn của đơn vị thực hiện/thi công (.docx)
 */
export async function exportSafetyCommitmentDocx(rec: EventRegistrationRecord): Promise<void> {
  const now = new Date();
  const locationsText = rec.locationIds.map(getLocationName).join(', ');
  const totalStaff = rec.staffCount || rec.staffList.length || 0;

  const doc = new Document({
    sections: [
      {
        children: [
          p(txt('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', { bold: true, size: 26 }), {
            align: AlignmentType.CENTER,
            after: 20,
          }),
          p(txt('Độc lập - Tự do - Hạnh phúc', { bold: true, size: 26 }), {
            align: AlignmentType.CENTER,
            after: 80,
          }),
          p(
            txt(
              `Thành phố Hồ Chí Minh, ngày ${String(now.getDate()).padStart(2, '0')} tháng ${String(now.getMonth() + 1).padStart(2, '0')} năm ${now.getFullYear()}`,
              { italic: true, size: 24 }
            ),
            { align: AlignmentType.RIGHT, after: 140 }
          ),
          p(txt('CAM KẾT CỦA ĐƠN VỊ THI CÔNG / THỰC HIỆN CHƯƠNG TRÌNH', { bold: true, size: 28 }), {
            align: AlignmentType.CENTER,
            after: 80,
          }),
          p(txt('Kính gửi: Trường Đại học Công nghiệp Thành phố Hồ Chí Minh', { bold: true }), {
            align: AlignmentType.CENTER,
            after: 120,
          }),
          p(
            txt(
              `Căn cứ nội dung Thư ngỏ / Kế hoạch thực hiện hoạt động "${rec.eventTitle}" tại Trường Đại học Công nghiệp Thành phố Hồ Chí Minh (Mã hồ sơ: ${rec.refCode}).`
            )
          ),
          p(txt(`Tôi là: ${rec.contactName || rec.supervisorName || '........................................'}`)),
          p(
            txt(
              `CCCD số: ${rec.representativeCccd || rec.supervisorCccd || '....................'}   Ngày cấp: ${rec.representativeCccdDate || '.../.../......'}   Nơi cấp: ${rec.representativeCccdPlace || 'Cục Cảnh sát QLHC về TTXH'}`
            )
          ),
          p(
            txt(
              `Hộ khẩu thường trú: ${rec.representativePermanentAddress || '................................................................'}`
            )
          ),
          p(
            txt(
              `Nơi ở hiện tại: ${rec.representativeCurrentAddress || rec.companyAddress || '................................................................'}`
            )
          ),
          p(
            txt(
              `Số điện thoại liên hệ: ${rec.contactPhone}     Chức vụ: ${rec.contactTitle || 'Đại diện đơn vị'}`
            )
          ),
          p(txt(`Đơn vị: ${rec.companyName}`)),
          p(txt(`Địa chỉ công ty: ${rec.companyAddress || '........................................'}`)),
          p(
            txt(
              `Là đơn vị tham gia thực hiện sự kiện "${rec.eventTitle}" tại Trường Đại học Công nghiệp TP.HCM, xin cam kết và chịu hoàn toàn trách nhiệm về những vấn đề sau:`
            ),
            { before: 100 }
          ),
          p(txt('1. Thời gian và địa điểm thực hiện công việc', { bold: true })),
          p(txt(`- Thời gian: ${formatScheduleSummary(rec)}`)),
          p(txt(`- Vị trí thực hiện: ${locationsText} (Quy mô/Diện tích: ${rec.areaSize || SETUP_FORMAT_LABELS[rec.setupFormat]})`)),
          p(txt(`- Số lượng nhân sự tham gia: ${totalStaff} người (trong đó: ${rec.staffMale} nam / ${rec.staffFemale} nữ).`)),
          p(txt('2. Nội dung công việc và an ninh trật tự', { bold: true })),
          p(
            txt(
              'Thực hiện đúng nội dung đã nêu trong Thư ngỏ/Kế hoạch và đúng vị trí được Ban Giám hiệu Nhà trường phê duyệt; đảm bảo đúng số lượng và thành phần nhân sự (có danh sách xác nhận kèm theo); nhân viên mặc trang phục lịch sự, đeo thẻ, không hút thuốc lá, không tự ý di chuyển sang khu vực khác, tuân thủ quy định về ATVSLĐ, sử dụng điện an toàn và PCCC-CNCH dưới sự điều hành của Bảo vệ, Phòng Dịch vụ và Trung tâm TT-TT.'
            )
          ),
          p(txt('3. Chất lượng nguyên vật liệu, sản phẩm và vệ sinh thực phẩm', { bold: true })),
          p(
            txt(
              rec.hasSamplingFood
                ? `Các sản phẩm sử dụng/phát mẫu (${rec.samplingDetails || 'đồ ăn, thức uống'}) có đầy đủ giấy chứng nhận ATVSTP, nguồn gốc xuất xứ rõ ràng và thực hiện lưu mẫu theo quy định.`
                : 'Các sản phẩm, vật tư giới thiệu đảm bảo nguồn gốc hợp pháp, an toàn và phù hợp môi trường giáo dục đại học.'
            )
          ),
          p(txt('4. Chất lượng kỹ thuật, an toàn công trình và hoàn trả mặt bằng', { bold: true })),
          p(
            txt(
              'Công trình/gian hàng đảm bảo kết cấu kỹ thuật an toàn trong suốt quá trình lắp đặt, vận hành và tháo dỡ; thu dọn sạch sẽ và hoàn trả nguyên trạng mặt bằng. Nếu để xảy ra sự cố mất an toàn hoặc hư hỏng tài sản, đơn vị xin chịu hoàn toàn trách nhiệm trước pháp luật và bồi thường thiệt hại vật chất theo quy định.'
            )
          ),

          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: TableBorders.NONE,
            rows: [
              new TableRow({
                children: [
                  cell(
                    [
                      p(txt('XÁC NHẬN CỦA NHÀ TRƯỜNG', { bold: true, size: 24 }), { align: AlignmentType.CENTER, before: 160 }),
                      p(txt('(TT Thông tin - Truyền thông)', { italic: true, size: 22 }), { align: AlignmentType.CENTER, after: 800 }),
                    ],
                    50,
                    false
                  ),
                  cell(
                    [
                      p(txt('ĐẠI DIỆN ĐƠN VỊ / CÔNG TY', { bold: true, size: 24 }), { align: AlignmentType.CENTER, before: 160 }),
                      p(txt('(Ký, ghi rõ họ tên và đóng dấu)', { italic: true, size: 22 }), { align: AlignmentType.CENTER, after: 800 }),
                    ],
                    50,
                    false
                  ),
                ],
              }),
            ],
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  downloadBlob(blob, `${rec.refCode}_Cam_ket_dam_bao_an_toan.docx`);
}

/**
 * 3. Xuất Danh sách nhân sự đăng ký thực hiện chương trình (.xlsx) theo mẫu ICC 2024
 */
export async function exportEventPersonnelXlsx(rec: EventRegistrationRecord): Promise<void> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Nhan su su kien');

  ws.columns = [
    { width: 8 },
    { width: 28 },
    { width: 26 },
    { width: 18 },
    { width: 18 },
    { width: 26 },
  ];

  ws.mergeCells('A1:C1');
  ws.getCell('A1').value = 'TRƯỜNG ĐẠI HỌC CÔNG NGHIỆP TP.HCM';
  ws.getCell('A1').font = { name: FONT_NAME, size: 11 };

  ws.mergeCells('D1:F1');
  ws.getCell('D1').value = 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM';
  ws.getCell('D1').font = { name: FONT_NAME, size: 11, bold: true };
  ws.getCell('D1').alignment = { horizontal: 'center' };

  ws.mergeCells('A2:C2');
  ws.getCell('A2').value = 'TRUNG TÂM THÔNG TIN – TRUYỀN THÔNG';
  ws.getCell('A2').font = { name: FONT_NAME, size: 11, bold: true };

  ws.mergeCells('D2:F2');
  ws.getCell('D2').value = 'Độc lập - Tự do - Hạnh phúc';
  ws.getCell('D2').font = { name: FONT_NAME, size: 11, bold: true };
  ws.getCell('D2').alignment = { horizontal: 'center' };

  ws.mergeCells('A4:F4');
  ws.getCell('A4').value = 'DANH SÁCH ĐĂNG KÝ THỰC HIỆN CHƯƠNG TRÌNH TẠI TRƯỜNG';
  ws.getCell('A4').font = { name: FONT_NAME, size: 13, bold: true };
  ws.getCell('A4').alignment = { horizontal: 'center' };

  ws.mergeCells('A5:F5');
  ws.getCell('A5').value = `Chương trình: ${rec.eventTitle} | Thời gian: ${formatScheduleSummary(rec)} | Vị trí: ${rec.locationIds.map(getLocationName).join(', ')}`;
  ws.getCell('A5').font = { name: FONT_NAME, size: 11, italic: true };

  const headerRow = ws.getRow(7);
  headerRow.values = ['STT', 'HỌ VÀ TÊN', 'ĐƠN VỊ', 'CMND / CCCD', 'VAI TRÒ', 'GHI CHÚ (NGÀY TRỰC)'];
  headerRow.eachCell((c) => {
    c.font = { name: FONT_NAME, size: 11, bold: true };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    c.border = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'thin' },
      right: { style: 'thin' },
    };
    c.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  const rows =
    rec.staffList.length > 0
      ? rec.staffList
      : [{ fullName: rec.supervisorName || rec.contactName || '', unit: rec.companyName, cccd: rec.supervisorCccd || '', role: 'Giám sát', dutyNote: 'Suốt chương trình' }];

  rows.forEach((st, idx) => {
    const r = ws.getRow(8 + idx);
    r.values = [
      idx + 1,
      st.fullName,
      st.unit || rec.companyName,
      st.cccd,
      st.role || 'Nhân sự thực hiện',
      st.dutyNote || '',
    ];
    r.eachCell((c, colIdx) => {
      c.font = { name: FONT_NAME, size: 11 };
      c.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
      c.alignment = { horizontal: colIdx === 1 ? 'center' : 'left', vertical: 'middle' };
    });
  });

  const signRowIdx = 10 + rows.length;
  ws.getCell(`B${signRowIdx}`).value = 'TRUNG TÂM THÔNG TIN - TRUYỀN THÔNG';
  ws.getCell(`B${signRowIdx}`).font = { name: FONT_NAME, size: 11, bold: true };
  ws.getCell(`B${signRowIdx + 1}`).value = 'GIÁM ĐỐC';
  ws.getCell(`B${signRowIdx + 1}`).font = { name: FONT_NAME, size: 11, bold: true };

  ws.getCell(`E${signRowIdx}`).value = 'NGƯỜI LẬP BẢNG / ĐẠI DIỆN ĐƠN VỊ';
  ws.getCell(`E${signRowIdx}`).font = { name: FONT_NAME, size: 11, bold: true };

  const buffer = await wb.xlsx.writeBuffer();
  downloadBlob(
    new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    `${rec.refCode}_Danh_sach_nhan_su_su_kien.xlsx`
  );
}

export interface BusinessMonthStatInput {
  month: string;
  label: string;
  total: number;
  online: number;
  approved: number;
  pendingFlow: number;
  rejectedOrCancelled: number;
  banBooth: number;
  backdrop: number;
  companyCount: number;
}

export interface BusinessPartnerStatInput {
  companyName: string;
  totalEvents: number;
  approvedEvents?: number;
  latestDate: string;
  latestTitle: string;
  contactPhone: string;
  contactEmail: string;
  worstPostStatus: PostEventStatus;
}

export interface BusinessReportExportOptions {
  periodLabel: string;
  year: string;
  month: string;
  reporterName: string;
  summary: {
    total: number;
    online: number;
    approved: number;
    pendingFlow: number;
    rejectedOrCancelled: number;
    uniqueCompanies: number;
    banBooth?: number;
    backdrop?: number;
    threePartyCount?: number;
    postGood?: number;
    postReminder?: number;
    postViolation?: number;
    postPending?: number;
  };
  monthRows: BusinessMonthStatInput[];
  records: EventRegistrationRecord[];
  partners: BusinessPartnerStatInput[];
}

function buildReportFileSlug(year: string, month: string): string {
  const yPart = year === 'all' ? 'TatCaNam' : year;
  const mPart = month === 'all' ? '' : `_Thang${month}`;
  return `Bao_cao_Su_kien_Doanh_nghiep_${yPart}${mPart}`;
}

/**
 * 4. Xuất Báo cáo Tổng hợp Thống kê Sự kiện Doanh nghiệp (.docx) theo thể thức văn bản Nghị định 30 ICC/IUH
 */
export async function exportBusinessStatsDocx(
  opts: BusinessReportExportOptions
): Promise<void> {
  const { periodLabel, year, month, reporterName, summary, monthRows, records, partners } = opts;
  const sortedRecords = [...records].sort((a, b) => a.date.localeCompare(b.date));
  const showMonthTable = month === 'all';

  const banBoothTotal =
    summary.banBooth ??
    sortedRecords.filter(
      (r) =>
        r.spaceCategory !== 'backdrop' &&
        r.status !== 'rejected' &&
        r.status !== 'cancelled'
    ).length;
  const backdropTotal =
    summary.backdrop ??
    sortedRecords.filter(
      (r) =>
        r.spaceCategory === 'backdrop' &&
        r.status !== 'rejected' &&
        r.status !== 'cancelled'
    ).length;
  const threePartyTotal =
    summary.threePartyCount ??
    sortedRecords.filter((r) => Boolean(r.needsConstructionOrPower || r.needsThreePartySign)).length;
  const postGoodTotal =
    summary.postGood ?? sortedRecords.filter((r) => r.postEventStatus === 'good').length;
  const postReminderTotal =
    summary.postReminder ?? sortedRecords.filter((r) => r.postEventStatus === 'reminder').length;
  const postViolationTotal =
    summary.postViolation ?? sortedRecords.filter((r) => r.postEventStatus === 'violation').length;

  const approvalRatePct =
    summary.total > 0 ? Math.round((summary.approved / summary.total) * 100) : 0;

  const children: Array<Paragraph | Table> = [
    buildOfficialHeaderTable('TRUNG TÂM THÔNG TIN – TRUYỀN THÔNG'),
    p(txt('BÁO CÁO TỔNG HỢP HOẠT ĐỘNG SỰ KIỆN DOANH NGHIỆP', { bold: true, size: 30 }), {
      align: AlignmentType.CENTER,
      before: 220,
      after: 40,
    }),
    p(txt(`Kỳ báo cáo: ${periodLabel} · Căn cứ Quy chế 919/QĐ-ĐHCN`, { italic: true, size: 24 }), {
      align: AlignmentType.CENTER,
      before: 0,
      after: 180,
    }),

    p(txt('I. TỔNG HỢP SỐ LIỆU & ĐÁNH GIÁ CHUNG', { bold: true, size: 26 }), { before: 100, after: 80 }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          tableHeader: true,
          cantSplit: true,
          children: [
            cell(p(txt('Chỉ tiêu thống kê', { bold: true, size: 23 }), { align: AlignmentType.LEFT }), 72, true, 'E2E8F0'),
            cell(p(txt('Kết quả', { bold: true, size: 23 }), { align: AlignmentType.CENTER }), 28, true, 'E2E8F0'),
          ],
        }),
        ...[
          ['Tổng số lượt tiếp nhận hồ sơ sự kiện doanh nghiệp', `${summary.total} hồ sơ (${summary.online} qua cổng trực tuyến)`],
          ['Đã phê duyệt / Tổ chức hoàn thành', `${summary.approved} hồ sơ (${approvalRatePct}%)`],
          ['Đang xử lý (Chờ duyệt, Phối hợp, Trình BGH)', `${summary.pendingFlow} hồ sơ`],
          ['Từ chối / Hủy lịch', `${summary.rejectedOrCancelled} hồ sơ`],
          ['Phân bổ mặt bằng hiệu lực (không gồm từ chối/hủy)', `${banBoothTotal} Bàn/Booth · ${backdropTotal} Backdrop (${threePartyTotal} ký 3 bên)`],
          ['Số lượng đơn vị doanh nghiệp đối tác', `${summary.uniqueCompanies} đơn vị`],
          ['Kết quả hậu kiểm Điều 9 (QĐ 919)', `Đạt: ${postGoodTotal} · Nhắc nhở: ${postReminderTotal} · Vi phạm: ${postViolationTotal}`],
        ].map(
          ([label, val]) =>
            new TableRow({
              cantSplit: true,
              children: [
                cell(p(txt(label, { size: 23 })), 72, true),
                cell(p(txt(val, { bold: true, size: 23 }), { align: AlignmentType.CENTER }), 28, true),
              ],
            })
        ),
      ],
    }),
  ];

  if (showMonthTable) {
    children.push(
      p(txt('II. BIẾN ĐỘNG SỐ LIỆU THEO 12 THÁNG', { bold: true, size: 26 }), {
        before: 200,
        after: 80,
      }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            tableHeader: true,
            cantSplit: true,
            children: [
              cell(p(txt('Tháng', { bold: true, size: 22 }), { align: AlignmentType.CENTER }), 16, true, 'E2E8F0'),
              cell(p(txt('Tổng ĐK', { bold: true, size: 22 }), { align: AlignmentType.CENTER }), 12, true, 'E2E8F0'),
              cell(p(txt('Đã duyệt', { bold: true, size: 22 }), { align: AlignmentType.CENTER }), 12, true, 'E2E8F0'),
              cell(p(txt('Đang xử lý', { bold: true, size: 22 }), { align: AlignmentType.CENTER }), 14, true, 'E2E8F0'),
              cell(p(txt('Từ chối/Hủy', { bold: true, size: 22 }), { align: AlignmentType.CENTER }), 14, true, 'E2E8F0'),
              cell(p(txt('Số DN', { bold: true, size: 22 }), { align: AlignmentType.CENTER }), 12, true, 'E2E8F0'),
              cell(p(txt('Bàn · Backdrop', { bold: true, size: 22 }), { align: AlignmentType.CENTER }), 20, true, 'E2E8F0'),
            ],
          }),
          ...monthRows.map(
            (m) =>
              new TableRow({
                cantSplit: true,
                children: [
                  cell(p(txt(m.label, { bold: true, size: 22 })), 16, true),
                  cell(p(txt(String(m.total), { size: 22 }), { align: AlignmentType.CENTER }), 12, true),
                  cell(p(txt(String(m.approved), { size: 22 }), { align: AlignmentType.CENTER }), 12, true),
                  cell(p(txt(String(m.pendingFlow), { size: 22 }), { align: AlignmentType.CENTER }), 14, true),
                  cell(p(txt(String(m.rejectedOrCancelled), { size: 22 }), { align: AlignmentType.CENTER }), 14, true),
                  cell(p(txt(String(m.companyCount), { size: 22 }), { align: AlignmentType.CENTER }), 12, true),
                  cell(p(txt(`${m.banBooth} · ${m.backdrop}`, { size: 22 }), { align: AlignmentType.CENTER }), 20, true),
                ],
              })
          ),
          new TableRow({
            cantSplit: true,
            children: [
              cell(p(txt('Tổng cộng', { bold: true, size: 22 })), 16, true, 'F1F5F9'),
              cell(p(txt(String(summary.total), { bold: true, size: 22 }), { align: AlignmentType.CENTER }), 12, true, 'F1F5F9'),
              cell(p(txt(String(summary.approved), { bold: true, size: 22 }), { align: AlignmentType.CENTER }), 12, true, 'F1F5F9'),
              cell(p(txt(String(summary.pendingFlow), { bold: true, size: 22 }), { align: AlignmentType.CENTER }), 14, true, 'F1F5F9'),
              cell(p(txt(String(summary.rejectedOrCancelled), { bold: true, size: 22 }), { align: AlignmentType.CENTER }), 14, true, 'F1F5F9'),
              cell(p(txt(String(summary.uniqueCompanies), { bold: true, size: 22 }), { align: AlignmentType.CENTER }), 12, true, 'F1F5F9'),
              cell(
                p(
                  txt(
                    `${monthRows.reduce((s, r) => s + r.banBooth, 0)} · ${monthRows.reduce((s, r) => s + r.backdrop, 0)}`,
                    { bold: true, size: 22 }
                  ),
                  { align: AlignmentType.CENTER }
                ),
                20,
                true,
                'F1F5F9'
              ),
            ],
          }),
        ],
      })
    );
  }

  let nextSectionNum = showMonthTable ? 3 : 2;
  const romanOf = (n: number) => (n === 2 ? 'II' : n === 3 ? 'III' : n === 4 ? 'IV' : String(n));

  children.push(
    p(
      txt(
        `${romanOf(nextSectionNum)}. CHI TIẾT HỒ SƠ SỰ KIỆN DOANH NGHIỆP (${sortedRecords.length} hồ sơ)`,
        { bold: true, size: 26 }
      ),
      { before: 200, after: 80 }
    )
  );
  nextSectionNum += 1;

  if (sortedRecords.length === 0) {
    children.push(p(txt('Không có hồ sơ sự kiện doanh nghiệp nào trong kỳ báo cáo.', { italic: true, size: 24 })));
  } else {
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            tableHeader: true,
            cantSplit: true,
            children: [
              cell(p(txt('STT', { bold: true, size: 20 }), { align: AlignmentType.CENTER }), 6, true, 'E2E8F0'),
              cell(p(txt('Thời gian', { bold: true, size: 20 }), { align: AlignmentType.CENTER }), 15, true, 'E2E8F0'),
              cell(p(txt('Doanh nghiệp & Chương trình', { bold: true, size: 20 })), 33, true, 'E2E8F0'),
              cell(p(txt('Vị trí & Quy mô', { bold: true, size: 20 })), 24, true, 'E2E8F0'),
              cell(p(txt('Trạng thái & Điều 9', { bold: true, size: 20 }), { align: AlignmentType.CENTER }), 22, true, 'E2E8F0'),
            ],
          }),
          ...sortedRecords.map((r, idx) => {
            const postLabel = POST_EVENT_STATUS_LABELS[r.postEventStatus || 'pending'];
            const noteLine = r.postEventNote || r.statusReason || '';
            return new TableRow({
              cantSplit: true,
              children: [
                cell(p(txt(String(idx + 1), { size: 20 }), { align: AlignmentType.CENTER }), 6, true),
                cell(
                  p(txt(`${formatDisplayDate(r.date)}\n${r.timeStart}–${r.timeEnd}`, { size: 20 }), {
                    align: AlignmentType.CENTER,
                  }),
                  15,
                  true
                ),
                cell(
                  [
                    p(txt(`${r.companyName} (${r.refCode})`, { bold: true, size: 20 }), { after: 20 }),
                    p(txt(r.eventTitle, { size: 20 }), { before: 0, after: 10 }),
                    ...(r.contactName || r.contactPhone
                      ? [
                          p(
                            txt(
                              `LH: ${[r.contactName, r.contactPhone].filter(Boolean).join(' · ')}`,
                              { italic: true, size: 18 }
                            ),
                            { before: 0, after: 0 }
                          ),
                        ]
                      : []),
                  ],
                  33,
                  true
                ),
                cell(
                  [
                    p(txt(r.locationIds.map(getLocationShortName).join(', '), { size: 20 }), { after: 10 }),
                    p(
                      txt(
                        `${SETUP_FORMAT_LABELS[r.setupFormat]}${
                          r.needsConstructionOrPower || r.needsThreePartySign ? ' · Ký 3 bên' : ''
                        }`,
                        { italic: true, size: 18 }
                      ),
                      { before: 0, after: 0 }
                    ),
                  ],
                  24,
                  true
                ),
                cell(
                  [
                    p(txt(STATUS_LABELS[r.status] || r.status, { bold: true, size: 20 }), {
                      align: AlignmentType.CENTER,
                      after: 10,
                    }),
                    p(txt(`Điều 9: ${postLabel}`, { size: 19 }), {
                      align: AlignmentType.CENTER,
                      before: 0,
                      after: noteLine ? 10 : 0,
                    }),
                    ...(noteLine
                      ? [
                          p(txt(noteLine, { italic: true, size: 18 }), {
                            align: AlignmentType.CENTER,
                            before: 0,
                            after: 0,
                          }),
                        ]
                      : []),
                  ],
                  22,
                  true
                ),
              ],
            });
          }),
        ],
      })
    );
  }

  // Chỉ lập bảng đối tác khi có nhiều đơn vị quay lại hoặc khi xuất báo cáo năm (tránh lặp nguyên xi danh sách chi tiết 1-1 ở báo cáo tháng)
  const repeatOrFlaggedPartners = partners.filter(
    (pt) => pt.totalEvents >= 2 || pt.worstPostStatus === 'reminder' || pt.worstPostStatus === 'violation'
  );
  const partnerSectionList = showMonthTable ? partners : repeatOrFlaggedPartners;

  if (partnerSectionList.length > 0) {
    children.push(
      p(
        txt(
          `${romanOf(nextSectionNum)}. ${
            showMonthTable
              ? `TỔNG HỢP DOANH NGHIỆP ĐỐI TÁC (${partnerSectionList.length} đơn vị)`
              : `ĐỐI TÁC THAM GIA NHIỀU LẦN & LƯU Ý ĐIỀU 9 (${partnerSectionList.length} đơn vị)`
          }`,
          { bold: true, size: 26 }
        ),
        { before: 200, after: 80 }
      ),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            tableHeader: true,
            cantSplit: true,
            children: [
              cell(p(txt('STT', { bold: true, size: 21 }), { align: AlignmentType.CENTER }), 7, true, 'E2E8F0'),
              cell(p(txt('Đơn vị / Doanh nghiệp', { bold: true, size: 21 })), 35, true, 'E2E8F0'),
              cell(p(txt('Số lượt', { bold: true, size: 21 }), { align: AlignmentType.CENTER }), 12, true, 'E2E8F0'),
              cell(p(txt('Liên hệ', { bold: true, size: 21 })), 26, true, 'E2E8F0'),
              cell(p(txt('Đánh giá Điều 9', { bold: true, size: 21 }), { align: AlignmentType.CENTER }), 20, true, 'E2E8F0'),
            ],
          }),
          ...partnerSectionList.map(
            (pt, idx) =>
              new TableRow({
                cantSplit: true,
                children: [
                  cell(p(txt(String(idx + 1), { size: 21 }), { align: AlignmentType.CENTER }), 7, true),
                  cell(p(txt(pt.companyName, { bold: true, size: 21 })), 35, true),
                  cell(p(txt(String(pt.totalEvents), { size: 21 }), { align: AlignmentType.CENTER }), 12, true),
                  cell(p(txt([pt.contactPhone, pt.contactEmail].filter(Boolean).join(' · ') || '--', { size: 20 })), 26, true),
                  cell(
                    p(txt(POST_EVENT_STATUS_LABELS[pt.worstPostStatus] || '--', { size: 21 }), {
                      align: AlignmentType.CENTER,
                    }),
                    20,
                    true
                  ),
                ],
              })
          ),
        ],
      })
    );
  }

  children.push(
    p(txt(''), { before: 120, after: 40 }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: TableBorders.NONE,
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            cell(
              [
                p(txt('GIÁM ĐỐC TRUNG TÂM', { bold: true, size: 24 }), { align: AlignmentType.CENTER, after: 40 }),
                p(txt('(Ký và ghi rõ họ tên)', { italic: true, size: 22 }), { align: AlignmentType.CENTER, after: 480 }),
              ],
              50,
              false
            ),
            cell(
              [
                p(txt('NGƯỜI LẬP BÁO CÁO', { bold: true, size: 24 }), { align: AlignmentType.CENTER, after: 40 }),
                p(txt('(Ký và ghi rõ họ tên)', { italic: true, size: 22 }), { align: AlignmentType.CENTER, after: 360 }),
                p(txt(reporterName || 'Cán bộ ICC', { bold: true, size: 24 }), { align: AlignmentType.CENTER }),
              ],
              50,
              false
            ),
          ],
        }),
      ],
    })
  );

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1134, bottom: 1134, left: 1701, right: 1134 },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  downloadBlob(blob, `${buildReportFileSlug(year, month)}.docx`);
}

/**
 * 5. Xuất Báo cáo Thống kê Sự kiện Doanh nghiệp (.xlsx) bằng ExcelJS chuẩn công thức & in ấn A4
 */
export async function exportBusinessStatsExcel(
  opts: BusinessReportExportOptions
): Promise<void> {
  const { periodLabel, year, month, reporterName, summary, monthRows, records, partners } = opts;
  const sortedRecords = [...records].sort((a, b) => a.date.localeCompare(b.date));

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Trung tâm Thông tin và Truyền thông - ICC IUH';
  wb.created = new Date();

  const headerBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FF94A3B8' } },
    left: { style: 'thin', color: { argb: 'FF94A3B8' } },
    bottom: { style: 'thin', color: { argb: 'FF94A3B8' } },
    right: { style: 'thin', color: { argb: 'FF94A3B8' } },
  };

  const applySheetHeader = (
    ws: ExcelJS.Worksheet,
    lastCol: string,
    title: string,
    subtitle: string
  ) => {
    ws.mergeCells(`A1:${lastCol}1`);
    ws.getCell('A1').value =
      'TRƯỜNG ĐẠI HỌC CÔNG NGHIỆP TP.HCM · TRUNG TÂM THÔNG TIN – TRUYỀN THÔNG';
    ws.getCell('A1').font = { name: FONT_NAME, size: 10, bold: true, color: { argb: 'FF21409A' } };
    ws.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(1).height = 22;

    ws.mergeCells(`A2:${lastCol}2`);
    ws.getCell('A2').value = title;
    ws.getCell('A2').font = { name: FONT_NAME, size: 13, bold: true, color: { argb: 'FF0F172A' } };
    ws.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(2).height = 26;

    ws.mergeCells(`A3:${lastCol}3`);
    ws.getCell('A3').value = subtitle;
    ws.getCell('A3').font = { name: FONT_NAME, size: 10.5, italic: true, color: { argb: 'FF475569' } };
    ws.getCell('A3').alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(3).height = 20;
  };

  const detailLastRow = Math.max(6, 5 + sortedRecords.length);

  // ── Sheet 1: Tong hop thong ke ──
  const wsSummary = wb.addWorksheet('Tong hop thong ke', {
    views: [{ showGridLines: true }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 1 },
  });
  wsSummary.columns = [
    { width: 16 },
    { width: 13 },
    { width: 15 },
    { width: 13 },
    { width: 14 },
    { width: 14 },
    { width: 12 },
    { width: 15 },
    { width: 14 },
  ];

  const exportedAt = new Date().toLocaleDateString('vi-VN');
  applySheetHeader(
    wsSummary,
    'I',
    'BÁO CÁO THỐNG KÊ HOẠT ĐỘNG SỰ KIỆN DOANH NGHIỆP',
    `Kỳ báo cáo: ${periodLabel} | Xuất ngày: ${exportedAt} | Người lập: ${reporterName}`
  );

  // KPI summary block driven by dynamic Excel formulas referencing Chi tiet ho so
  const kpiHead = wsSummary.getRow(5);
  wsSummary.mergeCells('A5:C5');
  wsSummary.getCell('A5').value = `CHỈ TIÊU TRONG KỲ (${periodLabel.toUpperCase()})`;
  wsSummary.getCell('D5').value = 'GIÁ TRỊ';
  ['A5', 'B5', 'C5', 'D5'].forEach((addr) => {
    const c = wsSummary.getCell(addr);
    c.font = { name: FONT_NAME, size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF21409A' } };
    c.border = headerBorder;
    c.alignment = { horizontal: addr === 'D5' ? 'center' : 'left', vertical: 'middle' };
  });
  kpiHead.height = 22;

  const hasDetails = sortedRecords.length > 0;
  const kpiItems: Array<[string, number | ExcelJS.CellFormulaValue]> = [
    [
      'Tổng số lượt đăng ký sự kiện doanh nghiệp',
      hasDetails ? { formula: `COUNTA('Chi tiet ho so'!B6:B${detailLastRow})`, result: summary.total } : 0,
    ],
    ['Hồ sơ doanh nghiệp gửi trực tuyến', summary.online],
    [
      'Đã duyệt / Tổ chức hoàn thành',
      hasDetails
        ? {
            formula: `COUNTIF('Chi tiet ho so'!O6:O${detailLastRow},"${STATUS_LABELS.approved}") + COUNTIF('Chi tiet ho so'!O6:O${detailLastRow},"${STATUS_LABELS.completed}")`,
            result: summary.approved,
          }
        : 0,
    ],
    ['Đang chờ duyệt & Phối hợp (BGH)', summary.pendingFlow],
    ['Từ chối / Hủy lịch', summary.rejectedOrCancelled],
    ['Số doanh nghiệp đối tác khác nhau', summary.uniqueCompanies],
    [
      'Hậu kiểm Điều 9 đạt chuẩn (Tốt / Đạt)',
      hasDetails
        ? {
            formula: `COUNTIF('Chi tiet ho so'!P6:P${detailLastRow},"${POST_EVENT_STATUS_LABELS.good}")`,
            result: summary.postGood ?? 0,
          }
        : 0,
    ],
  ];
  kpiItems.forEach(([label, val], idx) => {
    const rowIdx = 6 + idx;
    wsSummary.mergeCells(`A${rowIdx}:C${rowIdx}`);
    wsSummary.getCell(`A${rowIdx}`).value = label;
    wsSummary.getCell(`D${rowIdx}`).value = val;
    ['A', 'B', 'C', 'D'].forEach((col) => {
      const c = wsSummary.getCell(`${col}${rowIdx}`);
      c.font = { name: FONT_NAME, size: 11, bold: col === 'D' };
      c.border = headerBorder;
      c.alignment = { horizontal: col === 'D' ? 'center' : 'left', vertical: 'middle' };
    });
    wsSummary.getRow(rowIdx).height = 20;
  });

  // Monthly breakdown table (full year trend with live SUM row)
  const titleRowIdx = 14;
  wsSummary.mergeCells(`A${titleRowIdx}:I${titleRowIdx}`);
  wsSummary.getCell(`A${titleRowIdx}`).value = `BIẾN ĐỘNG THEO 12 THÁNG — NĂM ${year}`;
  wsSummary.getCell(`A${titleRowIdx}`).font = { name: FONT_NAME, size: 11.5, bold: true, color: { argb: 'FF0F172A' } };
  wsSummary.getRow(titleRowIdx).height = 22;

  const mHeaderRowIdx = 15;
  const mHeader = wsSummary.getRow(mHeaderRowIdx);
  mHeader.values = [
    'Tháng',
    'Tổng ĐK',
    'DN gửi online',
    'Đã duyệt',
    'Chờ / Xử lý',
    'Từ chối / Hủy',
    'Số DN',
    'Bàn / Booth',
    'Backdrop',
  ];
  mHeader.height = 24;
  mHeader.eachCell((c) => {
    c.font = { name: FONT_NAME, size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF21409A' } };
    c.border = headerBorder;
    c.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  const firstMonthRow = mHeaderRowIdx + 1;
  monthRows.forEach((m, idx) => {
    const r = wsSummary.getRow(firstMonthRow + idx);
    r.values = [
      m.label,
      m.total,
      m.online,
      m.approved,
      m.pendingFlow,
      m.rejectedOrCancelled,
      m.companyCount,
      m.banBooth,
      m.backdrop,
    ];
    r.height = 20;
    r.eachCell((c, colIdx) => {
      c.font = { name: FONT_NAME, size: 11, bold: colIdx <= 2 };
      c.border = headerBorder;
      c.alignment = { horizontal: colIdx === 1 ? 'left' : 'center', vertical: 'middle' };
      if (month !== 'all' && m.month === month) {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
      }
    });
  });

  const lastMonthRow = firstMonthRow + monthRows.length - 1;
  const totalRowIdx = lastMonthRow + 1;
  const totalRow = wsSummary.getRow(totalRowIdx);
  const sumCol = (colLetter: string, fallback: number): ExcelJS.CellFormulaValue => ({
    formula: `SUM(${colLetter}${firstMonthRow}:${colLetter}${lastMonthRow})`,
    result: fallback,
  });
  totalRow.values = [
    'Tổng cộng',
    sumCol('B', monthRows.reduce((s, r) => s + r.total, 0)),
    sumCol('C', monthRows.reduce((s, r) => s + r.online, 0)),
    sumCol('D', monthRows.reduce((s, r) => s + r.approved, 0)),
    sumCol('E', monthRows.reduce((s, r) => s + r.pendingFlow, 0)),
    sumCol('F', monthRows.reduce((s, r) => s + r.rejectedOrCancelled, 0)),
    month === 'all' ? summary.uniqueCompanies : '--',
    sumCol('H', monthRows.reduce((s, r) => s + r.banBooth, 0)),
    sumCol('I', monthRows.reduce((s, r) => s + r.backdrop, 0)),
  ];
  totalRow.height = 22;
  totalRow.eachCell((c, colIdx) => {
    c.font = { name: FONT_NAME, size: 11, bold: true };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    c.border = headerBorder;
    c.alignment = { horizontal: colIdx === 1 ? 'left' : 'center', vertical: 'middle' };
  });

  const signIdx = totalRowIdx + 3;
  wsSummary.mergeCells(`A${signIdx}:C${signIdx}`);
  wsSummary.getCell(`A${signIdx}`).value = 'GIÁM ĐỐC TRUNG TÂM';
  wsSummary.getCell(`A${signIdx}`).font = { name: FONT_NAME, size: 11, bold: true };
  wsSummary.getCell(`A${signIdx}`).alignment = { horizontal: 'center' };

  wsSummary.mergeCells(`F${signIdx}:I${signIdx}`);
  wsSummary.getCell(`F${signIdx}`).value = 'NGƯỜI LẬP BÁO CÁO';
  wsSummary.getCell(`F${signIdx}`).font = { name: FONT_NAME, size: 11, bold: true };
  wsSummary.getCell(`F${signIdx}`).alignment = { horizontal: 'center' };

  wsSummary.mergeCells(`F${signIdx + 3}:I${signIdx + 3}`);
  wsSummary.getCell(`F${signIdx + 3}`).value = reporterName || 'Cán bộ ICC';
  wsSummary.getCell(`F${signIdx + 3}`).font = { name: FONT_NAME, size: 11, bold: true };
  wsSummary.getCell(`F${signIdx + 3}`).alignment = { horizontal: 'center' };

  // ── Sheet 2: Chi tiet ho so (Frozen header + AutoFilter + đầy đủ quy mô/Điều 9) ──
  const wsDetails = wb.addWorksheet('Chi tiet ho so', {
    views: [{ state: 'frozen', ySplit: 5, showGridLines: true }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  wsDetails.columns = [
    { width: 6 },
    { width: 12 },
    { width: 13 },
    { width: 14 },
    { width: 9 },
    { width: 26 },
    { width: 30 },
    { width: 14 },
    { width: 20 },
    { width: 24 },
    { width: 10 },
    { width: 18 },
    { width: 14 },
    { width: 24 },
    { width: 18 },
    { width: 17 },
    { width: 28 },
  ];
  applySheetHeader(
    wsDetails,
    'Q',
    'CHI TIẾT HỒ SƠ SỰ KIỆN DOANH NGHIỆP',
    `Kỳ báo cáo: ${periodLabel} (${sortedRecords.length} hồ sơ)`
  );

  const detHead = wsDetails.getRow(5);
  detHead.values = [
    'STT',
    'Mã HS',
    'Ngày tổ chức',
    'Khung giờ',
    'Số buổi',
    'Doanh nghiệp',
    'Nội dung sự kiện',
    'Nhóm MB',
    'Quy mô',
    'Vị trí đặt',
    'Ký 3 bên',
    'Người liên hệ',
    'Số điện thoại',
    'Email',
    'Trạng thái',
    'Hậu kiểm Điều 9',
    'Ghi chú / Lý do',
  ];
  detHead.height = 26;
  detHead.eachCell((c) => {
    c.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF21409A' } };
    c.border = headerBorder;
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  });
  wsDetails.autoFilter = 'A5:Q5';

  sortedRecords.forEach((r, idx) => {
    const row = wsDetails.getRow(6 + idx);
    const sessionCount = r.timeSlots?.length ? r.timeSlots.length : 1;
    const isThreeParty = Boolean(r.needsConstructionOrPower || r.needsThreePartySign);
    const noteText = [r.postEventNote, r.statusReason].filter(Boolean).join(' | ');
    row.values = [
      idx + 1,
      r.refCode,
      formatDisplayDate(r.date),
      `${r.timeStart}–${r.timeEnd}`,
      sessionCount,
      r.companyName,
      r.eventTitle,
      r.spaceCategory === 'backdrop' ? 'Backdrop' : 'Bàn / Booth',
      SETUP_FORMAT_LABELS[r.setupFormat] || r.setupFormat,
      r.locationIds.map(getLocationShortName).join(', '),
      isThreeParty ? 'Có' : 'Không',
      r.contactName || '',
      r.contactPhone || '',
      r.contactEmail || '',
      STATUS_LABELS[r.status] || r.status,
      POST_EVENT_STATUS_LABELS[r.postEventStatus || 'pending'],
      noteText,
    ];
    row.eachCell((c, colIdx) => {
      c.font = { name: FONT_NAME, size: 10.5 };
      c.border = headerBorder;
      if (idx % 2 === 1) {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      }
      c.alignment = {
        horizontal: colIdx <= 5 || colIdx === 11 ? 'center' : 'left',
        vertical: 'middle',
        wrapText: true,
      };
    });
  });

  // ── Sheet 3: Doanh nghiep doi tac ──
  const wsPartners = wb.addWorksheet('Doanh nghiep doi tac', {
    views: [{ state: 'frozen', ySplit: 5, showGridLines: true }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  wsPartners.columns = [
    { width: 7 },
    { width: 32 },
    { width: 11 },
    { width: 12 },
    { width: 34 },
    { width: 16 },
    { width: 26 },
    { width: 20 },
  ];
  applySheetHeader(
    wsPartners,
    'H',
    'DANH SÁCH DOANH NGHIỆP ĐỐI TÁC & ĐÁNH GIÁ HỢP TÁC',
    `Kỳ báo cáo: ${periodLabel} (${partners.length} đơn vị)`
  );

  const ptHead = wsPartners.getRow(5);
  ptHead.values = [
    'STT',
    'Đơn vị / Doanh nghiệp',
    'Tổng ĐK',
    'Đã duyệt',
    'Lần tổ chức gần nhất',
    'Số điện thoại',
    'Email',
    'Đánh giá Điều 9',
  ];
  ptHead.height = 24;
  ptHead.eachCell((c) => {
    c.font = { name: FONT_NAME, size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF21409A' } };
    c.border = headerBorder;
    c.alignment = { horizontal: 'center', vertical: 'middle' };
  });
  wsPartners.autoFilter = 'A5:H5';

  partners.forEach((pt, idx) => {
    const row = wsPartners.getRow(6 + idx);
    row.values = [
      idx + 1,
      pt.companyName,
      pt.totalEvents,
      pt.approvedEvents ?? pt.totalEvents,
      `${formatDisplayDate(pt.latestDate)} — ${pt.latestTitle}`,
      pt.contactPhone || '',
      pt.contactEmail || '',
      POST_EVENT_STATUS_LABELS[pt.worstPostStatus],
    ];
    row.eachCell((c, colIdx) => {
      c.font = { name: FONT_NAME, size: 10.5 };
      c.border = headerBorder;
      if (idx % 2 === 1) {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      }
      c.alignment = {
        horizontal: colIdx === 1 || colIdx === 3 || colIdx === 4 ? 'center' : 'left',
        vertical: 'middle',
        wrapText: true,
      };
    });
  });

  const buffer = await wb.xlsx.writeBuffer();
  downloadBlob(
    new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    `${buildReportFileSlug(year, month)}.xlsx`
  );
}
