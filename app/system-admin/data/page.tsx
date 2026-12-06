'use client';

import { collection, getDocs, writeBatch } from 'firebase/firestore';
import { useState } from 'react';
import { getFirebaseAuth, getFirebaseDb } from '@/lib/firebase';
import { useAppNotify } from '@/app/components/AppNotificationProvider';

export default function SystemAdminDataPage() {
  const appNotify = useAppNotify();
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [confirmDeleteText, setConfirmDeleteText] = useState('');
  const [isResetting, setIsResetting] = useState(false);

  const handleResetOwnTasks = async () => {
    const user = getFirebaseAuth().currentUser;
    if (!user) return;
    if (confirmDeleteText.trim() !== 'XÓA TẤT CẢ') {
      appNotify.toast.warn('Vui lòng nhập chính xác chữ XÓA TẤT CẢ để xác nhận.');
      return;
    }

    setIsResetting(true);
    try {
      const db = getFirebaseDb();
      const tasksCol = collection(db, 'users', user.uid, 'tasks');
      const snaps = await getDocs(tasksCol);
      const batch = writeBatch(db);
      snaps.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      setResetModalOpen(false);
      setConfirmDeleteText('');
      appNotify.toast.success(
        `Đã xóa ${snaps.size} đầu việc cá nhân của tài khoản quản trị hiện tại.`
      );
    } catch {
      appNotify.toast.error('Lỗi khi xóa dữ liệu công việc.');
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="sa-wrap">
      <header className="sa-header">
        <div className="sa-title-group">
          <h1>Quản trị Dữ liệu Hệ thống</h1>
          <span className="sa-pill sa-pill-warn">Thao tác nhạy cảm</span>
        </div>
      </header>

      <section className="sa-card">
        <div className="sa-card-head">
          <div>
            <h2 className="sa-card-title">Dọn dữ liệu đầu việc cá nhân của tài khoản quản trị</h2>
            <p className="sa-card-desc">
              Chỉ tác động tới collection users/&lt;uid&gt;/tasks của chính tài khoản Super Admin đang đăng nhập; hoàn toàn không ảnh hưởng dữ liệu sự kiện, LED hay nhật ký của chuyên viên.
            </p>
          </div>
          <button
            type="button"
            className="sa-btn sa-btn-danger"
            onClick={() => setResetModalOpen(true)}
          >
            Đặt lại dữ liệu công việc cá nhân
          </button>
        </div>
      </section>

      <section className="sa-card">
        <div className="sa-card-head">
          <div>
            <h2 className="sa-card-title">Danh mục Collection Firestore đang vận hành</h2>
            <p className="sa-card-desc">Tham chiếu phục vụ sao lưu và mở rộng các công cụ kiểm kê dữ liệu về sau.</p>
          </div>
        </div>
        <div className="sa-table-wrap">
          <table className="sa-table">
            <thead>
              <tr>
                <th>Tên Collection</th>
                <th>Mục đích</th>
                <th>Chính sách ghi</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="sa-mono">icc_staff_users</td>
                <td>Danh bạ chuyên viên ICC (@iuh.edu.vn), trạng thái khóa/mở và phạm vi phân hệ</td>
                <td>
                  <span className="sa-badge sa-badge-danger">Super Admin quản trị · Cá nhân cập nhật trạng thái MK</span>
                </td>
              </tr>
              <tr>
                <td className="sa-mono">icc_event_config</td>
                <td>Cấu hình quy chế 10 ngày, Hotline hỗ trợ và thông số EmailJS</td>
                <td>
                  <span className="sa-badge sa-badge-danger">Chỉ Super Admin</span>
                </td>
              </tr>
              <tr>
                <td className="sa-mono">icc_event_slots</td>
                <td>Lịch công khai mặt bằng Sự kiện Doanh nghiệp (không chứa PII)</td>
                <td>
                  <span className="sa-badge">Khách gửi mới · Chuyên viên xử lý</span>
                </td>
              </tr>
              <tr>
                <td className="sa-mono">icc_event_registrations</td>
                <td>Hồ sơ đăng ký sự kiện doanh nghiệp &amp; thông tin liên hệ đầy đủ</td>
                <td>
                  <span className="sa-badge">Khách gửi mới · Chuyên viên xử lý</span>
                </td>
              </tr>
              <tr>
                <td className="sa-mono">icc_event_activity_logs</td>
                <td>Nhật ký lịch sử tạo/duyệt/thay đổi cấu hình hệ thống</td>
                <td>
                  <span className="sa-badge">Ghi nhận theo tác vụ nội bộ (Bất biến)</span>
                </td>
              </tr>
              <tr>
                <td className="sa-mono">icc_led_slots</td>
                <td>Lịch công khai khung giờ Màn hình LED Nhà H (không chứa PII)</td>
                <td>
                  <span className="sa-badge">Khách gửi mới · Chuyên viên duyệt</span>
                </td>
              </tr>
              <tr>
                <td className="sa-mono">icc_led_bookings</td>
                <td>Hồ sơ đăng ký và duyệt trình chiếu Màn hình LED Nhà H</td>
                <td>
                  <span className="sa-badge">Khách gửi mới · Chuyên viên duyệt</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {resetModalOpen && (
        <div
          className="sa-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sa-reset-title"
          onClick={() => setResetModalOpen(false)}
        >
          <div className="sa-modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 id="sa-reset-title" className="sa-modal-title">
              Xác nhận xóa toàn bộ đầu việc cá nhân
            </h3>
            <p className="sa-modal-desc">
              Thao tác này không thể hoàn tác trên Firebase. Nhập chính xác{' '}
              <strong className="sa-mono">XÓA TẤT CẢ</strong> vào ô dưới để xác nhận.
            </p>
            <input
              type="text"
              className="sa-input"
              value={confirmDeleteText}
              onChange={(e) => setConfirmDeleteText(e.target.value)}
              placeholder="Nhập XÓA TẤT CẢ"
              autoFocus
            />
            <div className="sa-modal-actions">
              <button
                type="button"
                className="sa-btn"
                onClick={() => {
                  setResetModalOpen(false);
                  setConfirmDeleteText('');
                }}
              >
                Hủy
              </button>
              <button
                type="button"
                className="sa-btn sa-btn-danger"
                onClick={handleResetOwnTasks}
                disabled={isResetting || confirmDeleteText.trim() !== 'XÓA TẤT CẢ'}
              >
                {isResetting ? 'Đang xóa...' : 'Xác nhận xóa'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
