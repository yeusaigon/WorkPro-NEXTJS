'use client';

import './app-notifications.css';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { usePathname } from 'next/navigation';
import { DEFAULT_EVENT_NOTIFICATION_CONFIG } from '@/lib/event-booking-constants';

export type AppToastTone = 'success' | 'info' | 'warn' | 'error';

export interface ToastOptions {
  durationMs?: number;
  actionLabel?: string;
  onAction?: () => void;
}

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
}

export interface PromptOptions {
  title?: string;
  label: string;
  initialValue?: string;
  placeholder?: string;
  confirmLabel?: string;
}

export interface NotificationHistoryEntry {
  id: number;
  tone: AppToastTone;
  message: string;
  path: string;
  timestamp: string;
  read: boolean;
}

interface ActiveToastItem {
  id: number;
  tone: AppToastTone;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface RouteGuideSpec {
  scopeLabel: string;
  title: string;
  steps: string[];
  tip: string;
}

const ROUTE_GUIDES: Array<{ match: (path: string) => boolean; guide: RouteGuideSpec }> = [
  {
    match: (p) => p === '/' || p === '',
    guide: {
      scopeLabel: 'Cổng công khai ICC',
      title: 'Hướng dẫn sử dụng Trang chủ Trạm Truyền thông ICC',
      steps: [
        'Thanh trên cùng hiển thị tin tức mới nhất từ Trường Đại học Công nghiệp TP.HCM (bấm để đọc chi tiết).',
        'Khu vực Khai thác hình ảnh cho phép chuyển nhanh 5 hoạt động nổi bật, mở Album Google Photos hoặc sao chép liên kết ảnh.',
        'Bên dưới hiển thị công khai Sự kiện hôm nay và Lịch mặt bằng sắp diễn ra để tra cứu nhanh.',
      ],
      tip: 'Cán bộ ICC truy cập mục Nghiệp vụ ICC trên menu để xem các phân hệ và mở bàn làm việc nội bộ.',
    },
  },
  {
    match: (p) => p.startsWith('/su-kien/dang-ky'),
    guide: {
      scopeLabel: 'Đặt mặt bằng sự kiện',
      title: 'Hướng dẫn nộp Hồ sơ Đăng ký Sự kiện (22 vị trí)',
      steps: [
        'Điền thông tin Đơn vị, Người phụ trách và Chọn vị trí / ngày dự kiến (những vị trí đã có người đặt sẽ tự động khóa chống trùng).',
        'Khai báo đầy đủ Danh sách nhân sự (CCCD) và Thiết bị nếu có thi công, dùng điện hoặc đưa xe vào trường.',
        'Hoàn tất xác thực Captcha, bấm Kiểm tra & Nộp hồ sơ; sau đó dùng SĐT người đăng ký (hoặc mã SK-...) để tra cứu tiến độ.',
      ],
      tip: 'Hồ sơ sân trường chuẩn cần gửi tối thiểu 10 ngày làm việc trước ngày tổ chức; hệ thống tự lưu nháp trên trình duyệt phòng trường hợp mất kết nối.',
    },
  },
  {
    match: (p) => p.startsWith('/su-kien'),
    guide: {
      scopeLabel: 'Tra cứu Lịch mặt bằng',
      title: 'Hướng dẫn khai thác Lịch Mặt bằng & Sơ đồ 22 vị trí',
      steps: [
        'Mặc định hiển thị Theo tháng; dùng nút Theo tháng / Theo tuần ngay trên thanh công cụ và chọn Bàn/Booth hoặc Backdrop.',
        'Nhập SĐT người đăng ký vào thanh Tìm kiếm để tra nhanh tiến trình xử lý hồ sơ, hoặc lọc theo tên đơn vị, vị trí.',
        'Mở menu Các chức năng ở góc phải để truy cập Tra cứu hồ sơ, Quy định & Biểu mẫu hoặc Sơ đồ vị trí.',
      ],
      tip: 'Bấm trực tiếp vào ô trống (+) trên bảng lịch để mở phiếu đăng ký điền sẵn đúng ngày & vị trí vừa chọn.',
    },
  },
  {
    match: (p) => p.startsWith('/led-nha-h'),
    guide: {
      scopeLabel: 'Dịch vụ Nội bộ & Đơn vị',
      title: 'Hướng dẫn chuẩn bị & đăng ký Màn hình LED Nhà H',
      steps: [
        'Chuẩn bị file tổng kích thước chuẩn 3328 × 832 px gồm 2 vùng: MHL lớn (3328 × 768 px) ở trên và dải MHL nhỏ (3328 × 64 px) ở dưới.',
        'Dùng công cụ Kiểm tra nhanh kích thước file ngay trên trang để xác nhận thông số trước khi tải lên Google Drive.',
        'Kiểm tra Lịch khung giờ trống và gửi link Google Drive kèm thông tin liên hệ để ICC kiểm duyệt trình chiếu.',
      ],
      tip: 'Nên gửi hồ sơ và xin lịch chạy thử tối thiểu trước buổi lễ 1–2 ngày để kịp xử lý kỹ thuật hiển thị.',
    },
  },
  {
    match: (p) => p.startsWith('/nghiep-vu'),
    guide: {
      scopeLabel: 'Điều phối Nội bộ',
      title: 'Giới thiệu Hệ thống Nghiệp vụ ICC WorkFlow',
      steps: [
        'Trang liệt kê toàn bộ các phân hệ nghiệp vụ: Sự kiện doanh nghiệp, Màn hình LED Nhà H, Nhiếp ảnh, Tin tức và Báo cáo tháng.',
        'Nếu đã đăng nhập tài khoản nội bộ, bấm Mở Bảng điều khiển (/admin/) để vào thẳng không gian làm việc.',
      ],
      tip: 'Tài khoản công khai bên ngoài chỉ dùng trang Lịch mặt bằng và Đặt Màn hình LED.',
    },
  },
  {
    match: (p) => p.startsWith('/gate-icc'),
    guide: {
      scopeLabel: 'Xác thực Nội bộ',
      title: 'Hướng dẫn Đăng nhập Cổng điều hành ICC',
      steps: [
        'Cán bộ sử dụng Email nội bộ định dạng hovaten@iuh.edu.vn cùng mật khẩu đã được cấp tại /gate-icc/.',
        'Quản trị viên hệ thống sử dụng đường dẫn riêng /gate-icc-admin/ xác thực qua Google Allowlist.',
      ],
      tip: 'Nếu quên mật khẩu hoặc cần cấp mới quyền truy cập, vui lòng liên hệ trực tiếp quản trị viên kỹ thuật ICC.',
    },
  },
  {
    match: (p) => p.startsWith('/admin/business'),
    guide: {
      scopeLabel: 'Admin · Sự kiện Doanh nghiệp',
      title: 'Quy trình Thẩm định & Điều phối Sự kiện Doanh nghiệp',
      steps: [
        'Mở hồ sơ chờ duyệt, kiểm tra danh sách nhân sự/CCCD, nguồn điện/thi công và dấu cảnh báo hồ sơ gấp (< 10 ngày).',
        'Cập nhật trạng thái tuần tự: Chờ kiểm tra -> Phối hợp đơn vị -> Trình BGH -> Đã duyệt tổ chức.',
        'Sau khi sự kiện kết thúc, cập nhật tình trạng hậu kiểm mặt bằng hoặc xuất biểu mẫu Word (.docx).',
      ],
      tip: 'Trạng thái mới sẽ tự động đồng bộ real-time sang Lịch công khai /su-kien/.',
    },
  },
  {
    match: (p) => p.startsWith('/admin/led'),
    guide: {
      scopeLabel: 'Admin · Màn hình LED',
      title: 'Quy trình Kiểm duyệt File & Lịch Màn hình LED Nhà H',
      steps: [
        'Mở link Google Drive đơn vị gửi, đối chiếu thông số 3328 × 832 px (tách 2 vùng 768px + 64px).',
        'Bấm Duyệt trình chiếu để khóa khung giờ công khai hoặc Yêu cầu chỉnh sửa kèm ghi chú cụ thể.',
      ],
      tip: 'Cán bộ có thể tự thêm lịch nội bộ khẩn cho Nhà trường trực tiếp tại bảng này.',
    },
  },
  {
    match: (p) => p.startsWith('/admin/schedule'),
    guide: {
      scopeLabel: 'Admin · Nhiếp ảnh',
      title: 'Hướng dẫn Đồng bộ Lịch Chụp hình & Khớp Album ICC',
      steps: [
        'Chọn tháng/tuần để hệ thống tải lịch công tác mới nhất và tự động đối chiếu Album ảnh từ Kho ICC.',
        'Ghim thủ công Album chuẩn hoặc bấm Xuất Word / Nạp việc để đưa đầu việc sang Báo cáo tháng.',
      ],
      tip: 'Dùng nút xuất file .ics nếu muốn đồng bộ lịch chụp nhanh sang Google Calendar cá nhân.',
    },
  },
  {
    match: (p) => p.startsWith('/admin/news'),
    guide: {
      scopeLabel: 'Admin · Tin tức & Truyền thông',
      title: 'Tổng hợp Tin bài & Nạp số liệu Báo cáo',
      steps: [
        'Lọc tin tức theo tháng/chuyên mục hoặc từ khóa và bấm chọn những tin bài phụ trách.',
        'Bấm Nạp vào Báo cáo tháng hoặc Xuất Excel để tổng hợp hiệu quả truyền thông.',
      ],
      tip: 'Có thể sao chép nhanh danh sách tin bài đã định dạng vào bộ nhớ tạm để gửi báo cáo nhanh.',
    },
  },
  {
    match: (p) => p.startsWith('/admin/report'),
    guide: {
      scopeLabel: 'Admin · Báo cáo Tháng',
      title: 'Biên tập & Kết xuất Báo cáo Công tác Tháng',
      steps: [
        'Chọn đúng phân hệ báo cáo (Cá nhân, Nhiếp ảnh, Tin tức, Công đoàn) và kiểm tra tháng/năm.',
        'Kéo thả sắp xếp thứ tự các mục, bật/tắt mục cần đưa vào văn bản và kiểm tra chữ ký lãnh đạo.',
        'Xuất file Word (.docx) chuẩn thể thức hành chính để nộp tổng hợp.',
      ],
      tip: 'Hệ thống lưu lịch sử phiên bản tự động trong 24h; có thể nhấn Ctrl/Cmd + Z để hoàn tác nhanh.',
    },
  },
  {
    match: (p) => p.startsWith('/admin/union'),
    guide: {
      scopeLabel: 'Admin · Tổ Công đoàn',
      title: 'Quản lý Đoàn viên & Hoạt động Công đoàn ICC',
      steps: [
        'Nhập Mã PIN Tổ trưởng để mở khóa quyền chỉnh sửa danh sách đoàn viên và dọn/xóa dữ liệu.',
        'Ghi nhận các hoạt động sinh hoạt, chăm lo, phong trào và nạp vào Báo cáo tháng hoặc xuất Word.',
      ],
      tip: 'Nhớ khóa lại quyền Tổ trưởng sau khi hoàn tất chỉnh sửa trên máy tính dùng chung.',
    },
  },
  {
    match: (p) => p.startsWith('/admin/settings'),
    guide: {
      scopeLabel: 'Admin · Cài đặt Hệ thống',
      title: 'Cấu hình Quy chế Sự kiện & Thông báo EmailJS',
      steps: [
        'Kiểm tra và cập nhật số Hotline điều phối, chế độ kiểm tra 10 ngày làm việc (Cảnh báo mềm / Bắt buộc chặt).',
        'Cấu hình EmailJS Service / Template và thử nghiệm gửi Email trước khi lưu.',
      ],
      tip: 'Số Hotline cấu hình tại đây sẽ tự động cập nhật sang Thanh hỗ trợ trên cổng công khai /su-kien/.',
    },
  },
  {
    match: (p) => p.startsWith('/admin'),
    guide: {
      scopeLabel: 'Admin · Bàn làm việc ICC',
      title: 'Hướng dẫn Bàn làm việc & Trung tâm Thông báo',
      steps: [
        'Theo dõi Chuông Thông báo trên thanh đỉnh trang để nắm ngay: Hồ sơ Sự kiện mới, Đăng ký Màn hình LED chờ duyệt và Công việc đến hạn hôm nay.',
        'Sử dụng menu bên trái để chuyển nhanh giữa Việc cá nhân, Nhật ký, Việc định kỳ và các phân hệ Nghiệp vụ ICC.',
      ],
      tip: 'Dữ liệu thay đổi trên các phân hệ công tác được lưu đồng bộ real-time trên Firestore.',
    },
  },
];

function getGuideForPath(pathname: string): RouteGuideSpec {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  const found = ROUTE_GUIDES.find((item) => item.match(normalized));
  return found ? found.guide : ROUTE_GUIDES[0].guide;
}

interface AppNotificationContextValue {
  toast: {
    success: (message: string, options?: ToastOptions) => void;
    info: (message: string, options?: ToastOptions) => void;
    warn: (message: string, options?: ToastOptions) => void;
    error: (message: string, options?: ToastOptions) => void;
  };
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  prompt: (options: PromptOptions) => Promise<string | null>;
  openHelpCenter: (tab?: 'guide' | 'history') => void;
  closeHelpCenter: () => void;
  isOnline: boolean;
  history: NotificationHistoryEntry[];
  unreadCount: number;
  markAllRead: () => void;
  clearHistory: () => void;
}

const noopAsyncFalse = async () => false;
const noopAsyncNull = async () => null;
const DEFAULT_CONTEXT: AppNotificationContextValue = {
  toast: {
    success: () => undefined,
    info: () => undefined,
    warn: () => undefined,
    error: () => undefined,
  },
  confirm: noopAsyncFalse,
  prompt: noopAsyncNull,
  openHelpCenter: () => undefined,
  closeHelpCenter: () => undefined,
  isOnline: true,
  history: [],
  unreadCount: 0,
  markAllRead: () => undefined,
  clearHistory: () => undefined,
};

const AppNotificationContext = createContext<AppNotificationContextValue>(DEFAULT_CONTEXT);

export function useAppNotify(): AppNotificationContextValue {
  return useContext(AppNotificationContext);
}

/** Root provider delivering unified toasts, accessible confirm/prompt modals, offline monitor, and contextual help across all routes. */
export default function AppNotificationProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname() || '/';
  const [toasts, setToasts] = useState<ActiveToastItem[]>([]);
  const [history, setHistory] = useState<NotificationHistoryEntry[]>([]);
  const [isOnline, setIsOnline] = useState(true);

  const [helpOpen, setHelpOpen] = useState(false);
  const [helpTab, setHelpTab] = useState<'guide' | 'history'>('guide');

  const [confirmState, setConfirmState] = useState<{
    options: ConfirmOptions;
    resolve: (ok: boolean) => void;
  } | null>(null);

  const [promptState, setPromptState] = useState<{
    options: PromptOptions;
    value: string;
    resolve: (val: string | null) => void;
  } | null>(null);

  const idSeqRef = useRef(1);
  const timersRef = useRef<Map<number, number>>(new Map());

  const dismissToast = useCallback((id: number) => {
    const t = timersRef.current.get(id);
    if (t) {
      window.clearTimeout(t);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (tone: AppToastTone, message: string, options?: ToastOptions) => {
      const cleanMsg = message.trim();
      if (!cleanMsg) return;
      const id = idSeqRef.current++;
      const nowTime = new Intl.DateTimeFormat('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(new Date());

      setToasts((prev) => [
        ...prev.slice(-3),
        {
          id,
          tone,
          message: cleanMsg,
          actionLabel: options?.actionLabel,
          onAction: options?.onAction,
        },
      ]);

      setHistory((prev) => [
        {
          id,
          tone,
          message: cleanMsg,
          path: pathname,
          timestamp: nowTime,
          read: false,
        },
        ...prev.slice(0, 39),
      ]);

      const duration = options?.durationMs ?? 3800;
      const timerId = window.setTimeout(() => {
        timersRef.current.delete(id);
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, duration);
      timersRef.current.set(id, timerId);
    },
    [pathname]
  );

  useEffect(() => {
    const timersMap = timersRef.current;
    const handleOnline = () => {
      setIsOnline(true);
      pushToast('success', 'Đã khôi phục kết nối mạng — hệ thống hoạt động bình thường.');
    };
    const handleOffline = () => {
      setIsOnline(false);
      pushToast(
        'warn',
        'Mất kết nối Internet. Vui lòng giữ nguyên trang và thử lại khi có mạng.',
        { durationMs: 6000 }
      );
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      timersMap.forEach((timerId) => window.clearTimeout(timerId));
      timersMap.clear();
    };
  }, [pushToast]);

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setConfirmState({ options, resolve });
    });
  }, []);

  const prompt = useCallback((options: PromptOptions) => {
    return new Promise<string | null>((resolve) => {
      setPromptState({
        options,
        value: options.initialValue || '',
        resolve,
      });
    });
  }, []);

  useEffect(() => {
    const hasModal = Boolean(confirmState || promptState || helpOpen);
    if (!hasModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (confirmState) {
        confirmState.resolve(false);
        setConfirmState(null);
      } else if (promptState) {
        promptState.resolve(null);
        setPromptState(null);
      } else if (helpOpen) {
        setHelpOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmState, promptState, helpOpen]);

  const markAllRead = useCallback(() => {
    setHistory((prev) => prev.map((h) => ({ ...h, read: true })));
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
  }, []);

  const openHelpCenter = useCallback(
    (tab: 'guide' | 'history' = 'guide') => {
      setHelpTab(tab);
      setHelpOpen(true);
      if (tab === 'history') {
        markAllRead();
      }
    },
    [markAllRead]
  );

  const unreadCount = useMemo(
    () => history.filter((item) => !item.read).length,
    [history]
  );

  const guide = useMemo(() => getGuideForPath(pathname), [pathname]);

  const contextValue = useMemo<AppNotificationContextValue>(
    () => ({
      toast: {
        success: (msg, opts) => pushToast('success', msg, opts),
        info: (msg, opts) => pushToast('info', msg, opts),
        warn: (msg, opts) => pushToast('warn', msg, opts),
        error: (msg, opts) => pushToast('error', msg, opts),
      },
      confirm,
      prompt,
      openHelpCenter,
      closeHelpCenter: () => setHelpOpen(false),
      isOnline,
      history,
      unreadCount,
      markAllRead,
      clearHistory,
    }),
    [pushToast, confirm, prompt, openHelpCenter, isOnline, history, unreadCount, markAllRead, clearHistory]
  );

  const copyQuickContact = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      pushToast('success', `Đã sao chép ${label}: ${value}`);
    } catch {
      pushToast('info', `${label}: ${value}`);
    }
  };

  return (
    <AppNotificationContext.Provider value={contextValue}>
      {!isOnline && (
        <div className="icc-offline-bar" role="alert">
          Mất kết nối mạng Internet — một số thao tác lưu dữ liệu hoặc tải ảnh tạm thời không khả dụng.
        </div>
      )}

      {children}

      {/* Stacked Toast Viewport */}
      {toasts.length > 0 && (
        <div className="icc-toast-viewport" aria-live="polite" aria-atomic="false">
          {toasts.map((item) => (
            <div
              key={item.id}
              className={`icc-toast-card tone-${item.tone}`}
              role={item.tone === 'error' ? 'alert' : 'status'}
            >
              <div className="icc-toast-lead">
                <span className="icc-toast-dot" aria-hidden="true" />
                <span className="icc-toast-msg">{item.message}</span>
              </div>
              <div className="icc-toast-controls">
                {item.actionLabel && item.onAction && (
                  <button
                    type="button"
                    className="icc-toast-action-btn"
                    onClick={() => {
                      item.onAction?.();
                      dismissToast(item.id);
                    }}
                  >
                    {item.actionLabel}
                  </button>
                )}
                <button
                  type="button"
                  className="icc-toast-close-btn"
                  onClick={() => dismissToast(item.id)}
                  aria-label="Đóng thông báo"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Non-blocking Confirm Dialog */}
      {confirmState && (
        <div
          className="icc-sys-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              confirmState.resolve(false);
              setConfirmState(null);
            }
          }}
        >
          <div
            className="icc-sys-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="icc-confirm-title"
          >
            <div className="icc-sys-head">
              <h3 id="icc-confirm-title" className="icc-sys-title">
                {confirmState.options.title || 'Xác nhận thao tác'}
              </h3>
              <button
                type="button"
                className="icc-sys-icon-close"
                aria-label="Hủy"
                onClick={() => {
                  confirmState.resolve(false);
                  setConfirmState(null);
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
            <div className="icc-sys-body">{confirmState.options.message}</div>
            <div className="icc-sys-foot">
              <button
                type="button"
                className="icc-sys-btn"
                onClick={() => {
                  confirmState.resolve(false);
                  setConfirmState(null);
                }}
              >
                {confirmState.options.cancelLabel || 'Hủy bỏ'}
              </button>
              <button
                type="button"
                className={`icc-sys-btn ${
                  confirmState.options.tone === 'danger'
                    ? 'icc-sys-btn-danger'
                    : 'icc-sys-btn-primary'
                }`}
                onClick={() => {
                  confirmState.resolve(true);
                  setConfirmState(null);
                }}
              >
                {confirmState.options.confirmLabel || 'Xác nhận'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Non-blocking Prompt Dialog */}
      {promptState && (
        <div
          className="icc-sys-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              promptState.resolve(null);
              setPromptState(null);
            }
          }}
        >
          <div
            className="icc-sys-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="icc-prompt-title"
          >
            <div className="icc-sys-head">
              <h3 id="icc-prompt-title" className="icc-sys-title">
                {promptState.options.title || 'Nhập thông tin'}
              </h3>
              <button
                type="button"
                className="icc-sys-icon-close"
                aria-label="Đóng"
                onClick={() => {
                  promptState.resolve(null);
                  setPromptState(null);
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const val = promptState.value.trim();
                promptState.resolve(val ? val : null);
                setPromptState(null);
              }}
            >
              <div className="icc-sys-body">
                <label htmlFor="icc-prompt-input" style={{ fontWeight: 600, display: 'block' }}>
                  {promptState.options.label}
                </label>
                <input
                  id="icc-prompt-input"
                  type="text"
                  autoFocus
                  className="icc-sys-input"
                  placeholder={promptState.options.placeholder}
                  value={promptState.value}
                  onChange={(e) =>
                    setPromptState((prev) =>
                      prev ? { ...prev, value: e.target.value } : null
                    )
                  }
                />
              </div>
              <div className="icc-sys-foot">
                <button
                  type="button"
                  className="icc-sys-btn"
                  onClick={() => {
                    promptState.resolve(null);
                    setPromptState(null);
                  }}
                >
                  Hủy bỏ
                </button>
                <button type="submit" className="icc-sys-btn icc-sys-btn-primary">
                  {promptState.options.confirmLabel || 'Xác nhận'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Contextual Help & Session Notification History Center */}
      {helpOpen && (
        <div
          className="icc-sys-backdrop"
          onClick={(e) => e.target === e.currentTarget && setHelpOpen(false)}
        >
          <div
            className="icc-sys-dialog is-wide"
            role="dialog"
            aria-modal="true"
            aria-labelledby="icc-help-title"
          >
            <div className="icc-sys-head">
              <div>
                <h3 id="icc-help-title" className="icc-sys-title">
                  Trung tâm Trợ giúp &amp; Thông báo ICC
                </h3>
                <p className="icc-sys-sub">
                  Tự động nhận diện ngữ cảnh tại đường dẫn: <code>{pathname}</code>
                </p>
              </div>
              <button
                type="button"
                className="icc-sys-icon-close"
                onClick={() => setHelpOpen(false)}
                aria-label="Đóng trung tâm trợ giúp"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <div className="icc-help-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={helpTab === 'guide'}
                className={`icc-help-tab ${helpTab === 'guide' ? 'active' : ''}`}
                onClick={() => setHelpTab('guide')}
              >
                Hướng dẫn tại trang này
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={helpTab === 'history'}
                className={`icc-help-tab ${helpTab === 'history' ? 'active' : ''}`}
                onClick={() => {
                  setHelpTab('history');
                  markAllRead();
                }}
              >
                <span>Nhật ký thông báo</span>
                <span className="icc-help-count">{history.length}</span>
              </button>
            </div>

            <div className="icc-sys-body">
              {helpTab === 'guide' ? (
                <div>
                  <span className="icc-guide-badge">{guide.scopeLabel}</span>
                  <h4 style={{ margin: '0 0 8px', fontSize: 15, color: '#0f172a' }}>
                    {guide.title}
                  </h4>
                  <ol className="icc-guide-steps">
                    {guide.steps.map((st, idx) => (
                      <li key={idx}>{st}</li>
                    ))}
                  </ol>
                  <div className="icc-guide-tips">
                    <strong>Lưu ý hỗ trợ:</strong> {guide.tip}
                  </div>
                  <div className="icc-contact-strip">
                    <div>
                      <strong>Hỗ trợ trực tiếp ICC:</strong> {DEFAULT_EVENT_NOTIFICATION_CONFIG.hotlinePhone} ·{' '}
                      {DEFAULT_EVENT_NOTIFICATION_CONFIG.hotlineEmail}
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="icc-sys-btn"
                        onClick={() =>
                          copyQuickContact(
                            DEFAULT_EVENT_NOTIFICATION_CONFIG.hotlinePhone,
                            'Hotline ICC'
                          )
                        }
                      >
                        Sao chép Hotline
                      </button>
                      <button
                        type="button"
                        className="icc-sys-btn"
                        onClick={() =>
                          copyQuickContact(
                            DEFAULT_EVENT_NOTIFICATION_CONFIG.hotlineEmail,
                            'Email ICC'
                          )
                        }
                      >
                        Sao chép Email
                      </button>
                    </div>
                  </div>
                </div>
              ) : history.length === 0 ? (
                <div style={{ padding: '16px 4px', color: '#64748b', textAlign: 'center' }}>
                  Chưa có thông báo thao tác nào phát sinh trong phiên làm việc hiện tại.
                </div>
              ) : (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>
                    <button
                      type="button"
                      className="icc-sys-btn"
                      onClick={clearHistory}
                    >
                      Xóa nhật ký phiên này
                    </button>
                  </div>
                  <div className="icc-history-list">
                    {history.map((item) => (
                      <div key={item.id} className="icc-history-item">
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                          <span
                            className="icc-toast-dot"
                            style={{
                              background:
                                item.tone === 'success'
                                  ? '#16a34a'
                                  : item.tone === 'warn'
                                  ? '#d97706'
                                  : item.tone === 'error'
                                  ? '#dc2626'
                                  : '#2563eb',
                            }}
                          />
                          <div>
                            <div style={{ fontWeight: 600, color: '#0f172a' }}>{item.message}</div>
                            <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                              Tại: {item.path}
                            </div>
                          </div>
                        </div>
                        <span className="icc-history-time">{item.timestamp}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </AppNotificationContext.Provider>
  );
}
