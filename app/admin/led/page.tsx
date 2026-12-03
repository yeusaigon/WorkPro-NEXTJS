'use client';

import '../business/business.css';
import Link from 'next/link';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  LED_NHA_H_SPECS,
  LED_STATUS_LABELS,
  LED_UNIT_TYPE_LABELS,
  type LedBookingStatus,
  type LedUnitType,
} from '@/lib/led-booking-constants';
import {
  createLedBooking,
  deleteLedBooking,
  subscribeLedBookingsAdmin,
  updateLedBookingStatus,
  type LedBookingRecord,
} from '@/lib/led-booking-service';
import { STATUS_STYLES, formatDisplayDate, getTodayIso } from '@/lib/event-booking-constants';

export default function AdminLedPage() {
  const todayIso = getTodayIso();
  const [bookings, setBookings] = useState<LedBookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<'all' | LedBookingStatus>('all');
  const [searchText, setSearchText] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [selected, setSelected] = useState<LedBookingRecord | null>(null);
  const [adminNoteInput, setAdminNoteInput] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  // Quick manual slot create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newUnitName, setNewUnitName] = useState('');
  const [newUnitType, setNewUnitType] = useState<LedUnitType>('khoa_vien');
  const [newProgramTitle, setNewProgramTitle] = useState('');
  const [newDate, setNewDate] = useState(todayIso);
  const [newTimeStart, setNewTimeStart] = useState('07:00');
  const [newTimeEnd, setNewTimeEnd] = useState('11:30');
  const [newRequester, setNewRequester] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newDriveUrl, setNewDriveUrl] = useState('');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  useEffect(() => {
    return subscribeLedBookingsAdmin(
      (items) => {
        setBookings(items);
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );
  }, []);

  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return bookings.filter((b) => {
      if (filterStatus !== 'all' && b.status !== filterStatus) return false;
      if (!q) return true;
      return (
        b.unitName.toLowerCase().includes(q) ||
        b.programTitle.toLowerCase().includes(q) ||
        b.refCode.toLowerCase().includes(q) ||
        b.requesterName.toLowerCase().includes(q)
      );
    });
  }, [bookings, filterStatus, searchText]);

  const handleStatusChange = async (id: string, nextStatus: LedBookingStatus) => {
    setActionBusy(true);
    try {
      await updateLedBookingStatus(id, nextStatus, adminNoteInput);
      showToast(`Đã cập nhật trạng thái: ${LED_STATUS_LABELS[nextStatus]}.`);
      setSelected(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi cập nhật trạng thái.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    setActionBusy(true);
    try {
      await deleteLedBooking(id);
      showToast('Đã xóa hồ sơ đăng ký LED.');
      setSelected(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không xóa được hồ sơ.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!newUnitName.trim() || !newProgramTitle.trim()) {
      showToast('Vui lòng nhập Tên đơn vị và Tên chương trình.');
      return;
    }
    setActionBusy(true);
    try {
      const res = await createLedBooking({
        unitName: newUnitName,
        unitType: newUnitType,
        programTitle: newProgramTitle,
        date: newDate,
        timeStart: newTimeStart,
        timeEnd: newTimeEnd,
        requesterName: newRequester || 'Cán bộ ICC nhập lịch',
        requesterPhone: newPhone || '02838940390',
        requesterEmail: newEmail || 'icc@iuh.edu.vn',
        driveFileUrl: newDriveUrl || 'https://drive.google.com/',
        source: 'admin',
        initialStatus: 'approved',
      });
      showToast(`Đã thêm lịch LED (${res.refCode}).`);
      setCreateOpen(false);
      setNewUnitName('');
      setNewProgramTitle('');
      setNewDriveUrl('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi tạo lịch LED.');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="biz-wrap">
      {toastMsg && <div className="biz-toast">{toastMsg}</div>}

      <header className="biz-header">
        <div className="biz-title-group">
          <h1>Điều phối Màn hình LED khu vực Nhà H (Phòng Truyền thống)</h1>
          <span className="biz-subtitle-pill">3328 × 832 px</span>
        </div>

        <div className="biz-header-actions">
          <Link href="/led-nha-h/" target="_blank" rel="noopener noreferrer" className="biz-btn">
            Trang công khai Màn hình LED
          </Link>
          <button
            type="button"
            className="biz-btn biz-btn-primary"
            onClick={() => setCreateOpen(true)}
          >
            + Thêm lịch phát LED
          </button>
        </div>
      </header>

      <div className="biz-quicklinks-bar">
        <div className="biz-quicklinks-group">
          <strong>Quy chuẩn gốc:</strong>
          <span>
            {LED_NHA_H_SPECS.topScreen.label}: {LED_NHA_H_SPECS.topScreen.width}×
            {LED_NHA_H_SPECS.topScreen.height} px · {LED_NHA_H_SPECS.bottomScreen.label}:{' '}
            {LED_NHA_H_SPECS.bottomScreen.width}×{LED_NHA_H_SPECS.bottomScreen.height} px · Tổng ghép:{' '}
            <strong>3328×832 px</strong>
          </span>
        </div>
      </div>

      <div className="biz-panel">
        <div className="biz-panel-body">
          <div className="biz-filters">
            <input
              type="search"
              className="biz-input biz-search"
              placeholder="Tìm theo Khoa/đơn vị, chương trình, mã..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
            <select
              className="biz-select"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as 'all' | LedBookingStatus)}
            >
              <option value="all">Tất cả trạng thái ({bookings.length})</option>
              <option value="pending">Chờ tiếp nhận</option>
              <option value="approved">Đã duyệt phát LED</option>
              <option value="rejected">Yêu cầu chỉnh file</option>
              <option value="cancelled">Đã hủy</option>
            </select>
          </div>

          {loading ? (
            <p style={{ fontSize: 13, color: '#64748b', margin: '12px 0' }}>
              Đang tải danh sách đăng ký LED...
            </p>
          ) : filtered.length === 0 ? (
            <p style={{ fontSize: 13, color: '#64748b', margin: '12px 0' }}>
              Chưa có hồ sơ đăng ký khai thác Màn hình LED khu vực Nhà H (Phòng Truyền thống) nào.
            </p>
          ) : (
            <div className="biz-table-wrap">
              <table className="biz-table">
                <thead>
                  <tr>
                    <th>Mã HS</th>
                    <th>Ngày &amp; Giờ</th>
                    <th>Đơn vị đăng ký</th>
                    <th>Chương trình</th>
                    <th>File / Drive</th>
                    <th>Trạng thái</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((b) => {
                    const st = STATUS_STYLES[b.status] || STATUS_STYLES.pending;
                    return (
                      <tr key={b.id}>
                        <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{b.refCode}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <strong>{formatDisplayDate(b.date)}</strong>
                          <div style={{ fontSize: 11.5, color: '#64748b' }}>
                            {b.timeStart} – {b.timeEnd}
                          </div>
                        </td>
                        <td>
                          <strong>{b.unitName}</strong>
                          <div style={{ fontSize: 11.5, color: '#64748b' }}>
                            {LED_UNIT_TYPE_LABELS[b.unitType] || b.unitType}
                          </div>
                        </td>
                        <td>
                          {b.programTitle}
                          {b.fileSpecNote && (
                            <div style={{ fontSize: 11.5, color: '#475569', marginTop: 2 }}>
                              File: {b.fileSpecNote}
                            </div>
                          )}
                        </td>
                        <td>
                          <a
                            href={b.driveFileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="biz-inline-link"
                          >
                            Mở link file
                          </a>
                        </td>
                        <td>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '3px 8px',
                              borderRadius: 4,
                              fontSize: 11.5,
                              fontWeight: 700,
                              background: st.bg,
                              color: st.text,
                              border: `1px solid ${st.border}`,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {LED_STATUS_LABELS[b.status]}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="biz-btn"
                            onClick={() => {
                              setSelected(b);
                              setAdminNoteInput(b.adminNote || '');
                            }}
                          >
                            Xử lý
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {selected && (
        <div
          className="biz-modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && setSelected(null)}
        >
          <div className="biz-modal">
            <div className="biz-modal-head">
              <h3>Hồ sơ LED: {selected.refCode}</h3>
              <button type="button" className="biz-btn" onClick={() => setSelected(null)}>
                Đóng
              </button>
            </div>
            <div className="biz-modal-body" style={{ display: 'grid', gap: 8, fontSize: 13 }}>
              <div><strong>Đơn vị:</strong> {selected.unitName}</div>
              <div><strong>Chương trình:</strong> {selected.programTitle}</div>
              <div>
                <strong>Thời gian:</strong> {formatDisplayDate(selected.date)} ({selected.timeStart}–
                {selected.timeEnd})
              </div>
              <div>
                <strong>Liên hệ:</strong> {selected.requesterName} · {selected.requesterPhone} ·{' '}
                {selected.requesterEmail}
              </div>
              <div>
                <strong>Link file:</strong>{' '}
                <a href={selected.driveFileUrl} target="_blank" rel="noopener noreferrer">
                  {selected.driveFileUrl}
                </a>
              </div>
              {selected.fileSpecNote && (
                <div><strong>Kiểm tra kích thước:</strong> {selected.fileSpecNote}</div>
              )}
              {selected.notes && <div><strong>Ghi chú đơn vị:</strong> {selected.notes}</div>}

              <div style={{ marginTop: 6 }}>
                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 4 }}>
                  Phản hồi của ICC (nếu yêu cầu chỉnh kích thước/file):
                </label>
                <textarea
                  rows={2}
                  className="biz-input"
                  value={adminNoteInput}
                  onChange={(e) => setAdminNoteInput(e.target.value)}
                  placeholder="VD: File cần ghép đủ 3328×832 px và bỏ kênh âm thanh..."
                />
              </div>
            </div>
            <div className="biz-modal-foot" style={{ justifyContent: 'space-between' }}>
              <button
                type="button"
                className="biz-btn"
                style={{ color: '#dc2626', borderColor: '#fecaca' }}
                disabled={actionBusy}
                onClick={() => handleDelete(selected.id)}
              >
                Xóa hồ sơ
              </button>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="biz-btn"
                  disabled={actionBusy}
                  onClick={() => handleStatusChange(selected.id, 'rejected')}
                >
                  Yêu cầu chỉnh file
                </button>
                <button
                  type="button"
                  className="biz-btn biz-btn-primary"
                  disabled={actionBusy}
                  onClick={() => handleStatusChange(selected.id, 'approved')}
                >
                  Duyệt phát LED
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {createOpen && (
        <div
          className="biz-modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && setCreateOpen(false)}
        >
          <div className="biz-modal">
            <div className="biz-modal-head">
              <h3>Thêm lịch Màn hình LED khu vực Nhà H (Phòng Truyền thống)</h3>
              <button type="button" className="biz-btn" onClick={() => setCreateOpen(false)}>
                Đóng
              </button>
            </div>
            <form onSubmit={handleCreateSubmit}>
              <div className="biz-modal-body" style={{ display: 'grid', gap: 10 }}>
                <input
                  type="text"
                  className="biz-input"
                  placeholder="Tên Khoa / Đơn vị *"
                  value={newUnitName}
                  onChange={(e) => setNewUnitName(e.target.value)}
                  required
                />
                <select
                  className="biz-select"
                  value={newUnitType}
                  onChange={(e) => setNewUnitType(e.target.value as LedUnitType)}
                >
                  {Object.entries(LED_UNIT_TYPE_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  className="biz-input"
                  placeholder="Tên chương trình trình chiếu *"
                  value={newProgramTitle}
                  onChange={(e) => setNewProgramTitle(e.target.value)}
                  required
                />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                  <input
                    type="date"
                    className="biz-input"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    required
                  />
                  <input
                    type="time"
                    className="biz-input"
                    value={newTimeStart}
                    onChange={(e) => setNewTimeStart(e.target.value)}
                    required
                  />
                  <input
                    type="time"
                    className="biz-input"
                    value={newTimeEnd}
                    onChange={(e) => setNewTimeEnd(e.target.value)}
                    required
                  />
                </div>
                <input
                  type="url"
                  className="biz-input"
                  placeholder="Link Google Drive file 3328×832 px (tùy chọn)"
                  value={newDriveUrl}
                  onChange={(e) => setNewDriveUrl(e.target.value)}
                />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <input
                    type="text"
                    className="biz-input"
                    placeholder="Người phụ trách"
                    value={newRequester}
                    onChange={(e) => setNewRequester(e.target.value)}
                  />
                  <input
                    type="text"
                    className="biz-input"
                    placeholder="SĐT liên hệ"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                  />
                </div>
              </div>
              <div className="biz-modal-foot">
                <button type="button" className="biz-btn" onClick={() => setCreateOpen(false)}>
                  Hủy
                </button>
                <button type="submit" className="biz-btn biz-btn-primary" disabled={actionBusy}>
                  Lưu lịch LED
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
