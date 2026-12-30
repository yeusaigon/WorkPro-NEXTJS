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
          <h1>Quản trị dữ liệu</h1>
        </div>
      </header>

      <section className="sa-card">
        <div className="sa-card-head">
          <div>
            <h2 className="sa-card-title">Xóa việc cá nhân của tài khoản đang đăng nhập</h2>
            <p className="sa-card-desc">
              Chỉ xóa danh sách công việc cá nhân của chính tài khoản Super Admin hiện tại, không ảnh hưởng tới dữ liệu sự kiện, LED, chụp hình hay nhân sự khác.
            </p>
          </div>
          <button
            type="button"
            className="sa-btn sa-btn-danger"
            onClick={() => setResetModalOpen(true)}
          >
            Xóa việc cá nhân
          </button>
        </div>
      </section>

      <section className="sa-card">
        <div className="sa-card-head">
          <div>
            <h2 className="sa-card-title">Phân chia vùng dữ liệu trên hệ thống</h2>
          </div>
        </div>
        <div className="sa-table-wrap">
          <table className="sa-table">
            <thead>
              <tr>
                <th>Nhóm dữ liệu</th>
                <th>Nội dung lưu trữ</th>
                <th>Ai được cập nhật</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style={{ fontWeight: 700, color: '#0f172a' }}>Hồ sơ &amp; lịch đăng ký</td>
                <td>Đặt bàn sự kiện, Màn hình LED Nhà H và Đặt lịch chụp hình</td>
                <td>Khách gửi mới · Cán bộ ICC duyệt</td>
              </tr>
              <tr>
                <td style={{ fontWeight: 700, color: '#0f172a' }}>Cấu hình &amp; danh mục</td>
                <td>Trang chủ, Hotline, quy chế, EmailJS và danh sách Khoa/Viện</td>
                <td>Chỉ Super Admin</td>
              </tr>
              <tr>
                <td style={{ fontWeight: 700, color: '#0f172a' }}>Tài khoản nội bộ</td>
                <td>Danh bạ chuyên viên @iuh.edu.vn, trạng thái khóa/mở và quyền mảng</td>
                <td>Super Admin · Tự đổi mật khẩu cá nhân</td>
              </tr>
              <tr>
                <td style={{ fontWeight: 700, color: '#0f172a' }}>Việc cá nhân &amp; Công đoàn</td>
                <td>Đầu việc hàng tháng, việc định kỳ và sổ đoàn viên theo từng tài khoản</td>
                <td>Chủ tài khoản đang đăng nhập</td>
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
              Xác nhận xóa việc cá nhân
            </h3>
            <p className="sa-modal-desc">
              Thao tác này không thể hoàn tác. Nhập <strong className="sa-mono">XÓA TẤT CẢ</strong> vào ô dưới để xác nhận.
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
