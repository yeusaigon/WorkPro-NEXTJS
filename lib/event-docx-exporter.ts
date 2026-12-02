import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import ExcelJS from 'exceljs';
import {
  SETUP_FORMAT_LABELS,
  formatDisplayDate,
  getLocationName,
} from './event-booking-constants';
import type { EventRegistrationRecord } from './event-booking-types';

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
    rows: [
      new TableRow({
        children: [
          cell(
            [
              p(txt('BỘ CÔNG THƯƠNG', { size: 22 }), { align: AlignmentType.CENTER, after: 20 }),
              p(txt('TRƯỜNG ĐẠI HỌC CÔNG NGHIỆP TP.HCM', { bold: true, size: 22 }), {
                align: AlignmentType.CENTER,
                after: 20,
              }),
              p(txt(unitUpper, { bold: true, size: 22 }), {
                align: AlignmentType.CENTER,
                after: 40,
              }),
            ],
            46,
            false
          ),
          cell(
            [
              p(txt('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', { bold: true, size: 22 }), {
                align: AlignmentType.CENTER,
                after: 20,
              }),
              p(txt('Độc lập - Tự do - Hạnh phúc', { bold: true, size: 24 }), {
                align: AlignmentType.CENTER,
                after: 40,
              }),
              p(txt(`Thành phố Hồ Chí Minh, ngày ${d} tháng ${m} năm ${y}`, { italic: true, size: 22 }), {
                align: AlignmentType.CENTER,
              }),
            ],
            54,
            false
          ),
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
  ws.getCell('A1').value = 'BỘ CÔNG THƯƠNG';
  ws.getCell('A1').font = { name: FONT_NAME, size: 11 };

  ws.mergeCells('D1:F1');
  ws.getCell('D1').value = 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM';
  ws.getCell('D1').font = { name: FONT_NAME, size: 11, bold: true };
  ws.getCell('D1').alignment = { horizontal: 'center' };

  ws.mergeCells('A2:C2');
  ws.getCell('A2').value = 'TRƯỜNG ĐẠI HỌC CÔNG NGHIỆP TP.HCM';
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
