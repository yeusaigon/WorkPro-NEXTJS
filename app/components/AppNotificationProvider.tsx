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
import { subscribeSitePortalConfig } from '@/lib/site-config-service';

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
      scopeLabel: 'Đăng ký Sự kiện & Truyền thông',
      title: 'Hướng dẫn sử dụng Cổng Đăng ký Sự kiện & Truyền thông',
      steps: [
        'Bấm Đăng ký sự kiện, Đăng ký Màn hình LED hoặc chọn thẻ dịch vụ (Mặt bằng, LED Nhà H, Chụp hình) để gửi hồ sơ trực tuyến.',
        'Mục Sự kiện hôm nay hiển thị lịch công tác và sự kiện diễn ra trong ngày (đồng bộ theo tuần).',
        'Mục Lịch giữ chỗ sắp tới tổng hợp lịch Mặt bằng, Màn hình LED Nhà H và Chụp hình sự kiện để tra cứu nhanh.',
      ],
      tip: 'Mỗi phân hệ (Mặt bằng sự kiện, Màn hình LED Nhà H, Chụp hình sự kiện) đều có trang tra cứu lịch trống và hướng dẫn quy chuẩn riêng.',
    },
  },
  {
    match: (p) => p.startsWith('/su-kien/dang-ky'),
    guide: {
      scopeLabel: 'Đặt mặt bằng sự kiện',
      title: 'Hướng dẫn nộp Hồ sơ Đăng ký Sự kiện (22 vị trí)',
      steps: [
        'Điền đầy đủ đơn vị, SĐT (8–15 số), Email liên hệ (*) và chọn vị trí / ngày dự kiến (ô trùng lịch sẽ tự động báo khóa chống trùng).',
        'Nhóm Booth/Backdrop hoặc có thi công/dùng điện tự động áp dụng Biên bản Phối hợp 3 bên (KTX - Dịch vụ - ICC) và bản scan Cam kết an toàn.',
        'Kiểm tra xem trước hồ sơ, bấm Xác nhận gửi và giữ SĐT / mã SK-... để theo dõi 4 bước xử lý theo thời gian thực.',
      ],
      tip: 'Hồ sơ chuẩn cần gửi trước tối thiểu 10 ngày làm việc; hệ thống tự lưu toàn bộ biểu mẫu vào trình duyệt mỗi 0,5 giây để tránh mất dữ liệu.',
    },
  },
  {
    match: (p) => p.startsWith('/su-kien'),
    guide: {
      scopeLabel: 'Tra cứu Lịch mặt bằng',
      title: 'Hướng dẫn khai thác Lịch Mặt bằng & Tra cứu hồ sơ',
      steps: [
        'Mặc định hiển thị Theo tháng; chuyển nhanh Theo tuần và hai nhóm Bàn/Booth hoặc Backdrop ngay trên thanh công cụ.',
        'Nhập SĐT người đăng ký (từ 8 chữ số) hoặc Mã hồ sơ vào thanh Tìm kiếm để xem tiến độ 4 bước, hướng dẫn xử lý và lý do (nếu có).',
        'Bấm Quy định & Biểu mẫu hoặc Sơ đồ 22 vị trí trên thanh tab để đối chiếu kích thước và tải mẫu hồ sơ scan.',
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
        'Kiểm tra Lịch ngày trống và gửi link Google Drive kèm thông tin liên hệ để ICC kiểm duyệt trình chiếu.',
      ],
      tip: 'Nên gửi hồ sơ và xin lịch chạy thử tối thiểu trước buổi lễ 1–2 ngày để kịp xử lý kỹ thuật hiển thị.',
    },
  },
  {
    match: (p) => p.startsWith('/chup-hinh'),
    guide: {
      scopeLabel: 'Khoa / Viện / Đơn vị IUH',
      title: 'Hướng dẫn Đăng ký Chụp hình Sự kiện Trực tuyến',
      steps: [
        'Khoa, Viện gửi đăng ký 100% trực tuyến trước tối thiểu 7 ngày so với ngày tổ chức sự kiện (không cần công văn bản cứng).',
        'Điền chính xác thời gian bắt đầu, địa điểm và đầu mối liên hệ để Tổ Nhiếp ảnh ICC sắp xếp nhân sự.',
        'Sau sự kiện, vào mục Lịch chụp & Tra cứu nhập SĐT hoặc Mã phiếu (ICC-CH-...) để mở link Album Google Photos.',
      ],
      tip: 'Trường hợp sự kiện phát sinh gấp dưới 7 ngày, vui lòng liên hệ trực tiếp ICC để kiểm tra nhân sự dự phòng.',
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
      title: 'Quy trình Thẩm định, Điều phối & Hậu kiểm Sự kiện DN',
      steps: [
        'Kiểm tra cảnh báo hồ sơ gấp (< 10 ngày), cờ Ký 3 bên và cảnh báo lịch sử vi phạm Điều 9 trước khi phê duyệt hoặc trình BGH.',
        'Khi từ chối hoặc hủy lịch, hệ thống yêu cầu nhập lý do công khai để doanh nghiệp tự xem khi tra cứu bằng SĐT.',
        'Dùng mục Chờ hậu kiểm Điều 9 cho các sự kiện đã diễn ra để nghiệm thu mặt bằng và cập nhật trạng thái hoàn tất.',
      ],
      tip: 'Mọi thao tác duyệt, từ chối và xuất biểu mẫu đều được đồng bộ real-time sang Lịch công khai /su-kien/ và lưu vào Nhật ký thông báo.',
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
    match: (p) => p.startsWith('/admin/photo-booking'),
    guide: {
      scopeLabel: 'Admin · Chụp hình Sự kiện',
      title: 'Điều phối Lịch Chụp hình từ Khoa / Viện',
      steps: [
        'Tiếp nhận yêu cầu chụp hình trực tuyến (tối thiểu trước 7 ngày), kiểm tra cảnh báo trùng giờ và phân công nhiếp ảnh gia phụ trách.',
        'Sau khi tác nghiệp xong, gắn link Album ảnh Google Photos và chuyển trạng thái Đã chụp & trả ảnh để đơn vị nhận link qua email & tra cứu.',
      ],
      tip: 'Có thể bấm + Tạo lịch chụp để nhập nhanh yêu cầu khẩn qua điện thoại hoặc bấm Đẩy sang Việc cá nhân để ghi nhận vào báo cáo tháng.',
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
      scopeLabel: 'Admin · Trung tâm Báo cáo',
      title: 'Biên tập & Kết xuất Báo cáo Chuyên đề',
      steps: [
        'Chọn trực tiếp từng loại báo cáo tại nhóm menu "Trung tâm Báo cáo" trên thanh bên trái.',
        'Kiểm tra Tháng/Năm cần tổng hợp (tự đồng bộ giữa các báo cáo) và tùy chỉnh nội dung trước khi kết xuất.',
        'Xuất file Word (.docx), Excel (.xlsx) hoặc sao chép theo đúng thể thức từng phân hệ.',
      ],
      tip: 'Mỗi phân hệ báo cáo có URL độc lập để mở nhanh hoặc ghim bookmark trình duyệt.',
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
    match: (p) => p.startsWith('/system-admin'),
    guide: {
      scopeLabel: 'Quản trị cấp cao · System Admin',
      title: 'Cấu hình Hệ thống, Nhật ký & Phân quyền ICC',
      steps: [
        'Cập nhật số Hotline điều phối, chế độ kiểm tra 10 ngày làm việc (Cảnh báo mềm / Bắt buộc chặt) và EmailJS Service / Template.',
        'Theo dõi nhật ký vận hành trực tiếp, kiểm tra quy tắc bảo mật Firestore và đặt lại dữ liệu mẫu cá nhân khi cần.',
      ],
      tip: 'Trang này chỉ mở cho tài khoản Quản trị cấp cao (Google Allowlist); cấu hình Hotline đồng bộ trực tiếp sang /su-kien/.',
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
  const [contactConfig, setContactConfig] = useState({
    hotlinePhone: DEFAULT_EVENT_NOTIFICATION_CONFIG.hotlinePhone,
    hotlineEmail: DEFAULT_EVENT_NOTIFICATION_CONFIG.hotlineEmail,
  });

  useEffect(() => {
    const unsub = subscribeSitePortalConfig((cfg) => {
      setContactConfig({
        hotlinePhone:
          cfg.eventPortal?.hotlinePhone ||
          cfg.footer?.phoneDisplay ||
          DEFAULT_EVENT_NOTIFICATION_CONFIG.hotlinePhone,
        hotlineEmail:
          cfg.eventPortal?.hotlineEmail ||
          cfg.footer?.email ||
          DEFAULT_EVENT_NOTIFICATION_CONFIG.hotlineEmail,
      });
    });
    return () => {
      unsub();
    };
  }, []);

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
                      <strong>Hỗ trợ trực tiếp ICC:</strong> {contactConfig.hotlinePhone} ·{' '}
                      {contactConfig.hotlineEmail}
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="icc-sys-btn"
                        onClick={() =>
                          copyQuickContact(
                            contactConfig.hotlinePhone,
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
                            contactConfig.hotlineEmail,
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
