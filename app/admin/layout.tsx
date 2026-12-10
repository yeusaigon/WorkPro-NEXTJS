"use client";

import { onAuthStateChanged, signOut } from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { getFirebaseAuth, getFirebaseDb } from '@/lib/firebase';
import {
  ADMIN_GATE_PATH,
  PUBLIC_HOME_PATH,
  SYSTEM_ADMIN_PATH,
  isAuthorizedIccUser,
  isSuperAdminUser,
} from '@/lib/admin-auth-guard';
import {
  EVENT_REGISTRATIONS_COLLECTION,
  formatDisplayDate,
  getTodayIso,
} from '@/lib/event-booking-constants';
import { LED_BOOKINGS_COLLECTION } from '@/lib/led-booking-constants';
import { PHOTO_BOOKINGS_COLLECTION } from '@/lib/photo-booking-constants';
import {
  STAFF_ROLE_LABELS,
  fetchMyStaffProfile,
  type StaffModuleScope,
  type StaffRole,
} from '@/lib/staff-management-service';
import { useAppNotify } from '@/app/components/AppNotificationProvider';
import './sidebar.css';

/* ─── Types ─── */

type NavItem = {
  href: string;
  label: string;
  icon: () => React.JSX.Element;
  badgeKey?: string;
  moduleScope?: StaffModuleScope;
};

type NavGroup = {
  title: string;
  items: NavItem[];
};

/* ─── Data ─── */

const standaloneOverviewItems: NavItem[] = [
  { href: '/admin/dashboard/', label: 'Bảng điều hành', icon: OverviewIcon },
  { href: '/admin/dashboard/logs/', label: 'Nhật ký Luồng công việc', icon: JournalIcon },
];

const standaloneHelpItems: NavItem[] = [
  { href: '/admin/dashboard/extension/', label: 'Tiện ích Chrome', icon: ExtensionIcon },
  { href: '/admin/help/', label: 'Trung tâm Trợ giúp', icon: HelpIcon },
];

const navGroups: NavGroup[] = [
  {
    title: 'Nghiệp vụ ICC',
    items: [
      { href: '/admin/business/', label: 'Sự kiện doanh nghiệp', icon: BusinessIcon, badgeKey: 'businessPending', moduleScope: 'business' },
      { href: '/admin/led/', label: 'Màn hình LED', icon: LedIcon, badgeKey: 'ledPending', moduleScope: 'led' },
      { href: '/admin/photo-booking/', label: 'Đặt lịch chụp hình', icon: CameraIcon, badgeKey: 'photoPending', moduleScope: 'schedule' },
      { href: '/admin/schedule/', label: 'Nhiếp ảnh sự kiện', icon: CameraIcon, moduleScope: 'schedule' },
      { href: '/admin/news/', label: 'Tin tức & truyền thông', icon: NewsIcon, moduleScope: 'news' },
      { href: '/admin/union/', label: 'Tổ Công đoàn', icon: UnionIcon, moduleScope: 'union' },
    ],
  },
  {
    title: 'Cá nhân',
    items: [
      { href: '/admin/', label: 'Cập nhật công việc', icon: DashboardIcon, badgeKey: 'doing' },
      { href: '/admin/journal/', label: 'Nhật ký công việc', icon: JournalIcon },
      { href: '/admin/templates/', label: 'Việc định kỳ', icon: RepeatIcon },
    ],
  },
  {
    title: 'Trung tâm Báo cáo',
    items: [
      { href: '/admin/report/personal/', label: 'Báo cáo Cá nhân', icon: ReportIcon, moduleScope: 'reports' },
      { href: '/admin/report/business/', label: 'Sự kiện Doanh nghiệp', icon: BusinessIcon, moduleScope: 'business' },
      { href: '/admin/report/led/', label: 'Màn hình LED', icon: LedIcon, moduleScope: 'led' },
      { href: '/admin/report/photo/', label: 'Nhiếp ảnh Sự kiện', icon: CameraIcon, moduleScope: 'schedule' },
      { href: '/admin/report/news/', label: 'Website & Truyền thông', icon: NewsIcon, moduleScope: 'news' },
      { href: '/admin/report/union/', label: 'Hoạt động Công đoàn', icon: UnionIcon, moduleScope: 'union' },
    ],
  },
  {
    title: 'Mở rộng (Sắp ra mắt)',
    items: [
      { href: '/admin/video/', label: 'Đa phương tiện', icon: VideoIcon },
      { href: '/admin/ctv/', label: 'Cộng tác viên', icon: UsersIcon },
    ],
  },
];

const navItems: NavItem[] = [...standaloneOverviewItems, ...navGroups.flatMap((g) => g.items), ...standaloneHelpItems];

/* ─── Icons ─── */

function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M14.5 4h-5L7.7 6.5H4.5A2.5 2.5 0 0 0 2 9v9.5A2.5 2.5 0 0 0 4.5 21h15a2.5 2.5 0 0 0 2.5-2.5V9a2.5 2.5 0 0 0-2.5-2.5h-3.2L14.5 4Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <circle cx="12" cy="13.5" r="3.75" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="17.5" cy="10" r="0.75" fill="currentColor" />
    </svg>
  );
}

function NewsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M18 14h-8M15 18h-5M10 6h8v4h-8V6Z" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function VideoIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="m22 8-6 4 6 4V8Z" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <rect width="14" height="12" x="2" y="6" rx="2" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function UsersIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="9" cy="7" r="4" stroke="currentColor" strokeWidth="1.8" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function BusinessIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3 21h18M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16M9 9h1M9 13h1M9 17h1M14 9h1M14 13h1M14 17h1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function LedIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="2" y="4" width="20" height="12" rx="2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 20h8M12 16v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function UnionIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1v12Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M4 22v-7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="12" cy="7.5" r="1.5" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function DashboardIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h4A1.5 1.5 0 0 1 11 5.5v4A1.5 1.5 0 0 1 9.5 11h-4A1.5 1.5 0 0 1 4 9.5v-4Z" stroke="currentColor" strokeWidth="1.7" />
      <path d="M13 5.5A1.5 1.5 0 0 1 14.5 4h4A1.5 1.5 0 0 1 20 5.5v4A1.5 1.5 0 0 1 18.5 11h-4A1.5 1.5 0 0 1 13 9.5v-4Z" stroke="currentColor" strokeWidth="1.7" />
      <path d="M4 14.5A1.5 1.5 0 0 1 5.5 13h4A1.5 1.5 0 0 1 11 14.5v4A1.5 1.5 0 0 1 9.5 20h-4A1.5 1.5 0 0 1 4 18.5v-4Z" stroke="currentColor" strokeWidth="1.7" />
      <path d="M13 14.5A1.5 1.5 0 0 1 14.5 13h4A1.5 1.5 0 0 1 20 14.5v4A1.5 1.5 0 0 1 18.5 20h-4A1.5 1.5 0 0 1 13 18.5v-4Z" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  );
}

function JournalIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M7 4.5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-10a2 2 0 0 1 2-2Z" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8.5 8h7M8.5 12h7M8.5 16h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function RepeatIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M7 7h10l-2-2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M17 17H7l2 2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M17 7a5 5 0 0 1 0 10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M7 17a5 5 0 0 1 0-10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}


function ReportIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M7 4.75h7l4 4v10.5A1.75 1.75 0 0 1 16.25 21h-9.5A1.75 1.75 0 0 1 5 19.25V6.5A1.75 1.75 0 0 1 6.75 4.75Z" stroke="currentColor" strokeWidth="1.8" />
      <path d="M14 4.75V9h4.25" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M8.5 13h7M8.5 16h5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function OverviewIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 19h16M7 15v-4M12 15V7M17 15v-6" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

function ExtensionIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function HelpIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
      <path d="M9.5 9.25a2.6 2.6 0 0 1 5 .8c0 1.7-2.5 2.2-2.5 3.45" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="12" cy="16.75" r="0.85" fill="currentColor" />
    </svg>
  );
}

function getHelpTopicForPath(pathname: string): string {
  const clean = (pathname || '').replace(/\/+$/, '');
  if (clean.startsWith('/admin/dashboard/extension')) return 'extension';
  if (clean.startsWith('/admin/business') || clean.startsWith('/admin/led')) return 'business_led';
  if (clean.startsWith('/admin/photo-booking') || clean.startsWith('/admin/schedule') || clean.startsWith('/admin/news')) return 'schedule_news';
  if (clean.startsWith('/admin/report') || clean.startsWith('/admin/journal') || clean.startsWith('/admin/templates') || clean === '/admin') {
    return 'personal_report';
  }
  if (clean.startsWith('/admin/dashboard/logs')) return 'security_troubleshoot';
  return 'all';
}

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

interface PendingBizNotice {
  id: string;
  refCode: string;
  companyName: string;
  eventTitle: string;
  date: string;
  isRushRequest?: boolean;
  needsThreePartySign?: boolean;
}

interface PendingLedNotice {
  id: string;
  refCode: string;
  unitName: string;
  programTitle: string;
  date: string;
}

interface PendingPhotoNotice {
  id: string;
  refCode: string;
  unitName: string;
  eventTitle: string;
  date: string;
}

interface DueTaskNotice {
  id: string;
  title: string;
  dueDate: string;
}

/** Shared notification dropdown listing corporate events, LED requests, and due personal tasks. */
function AdminBellDropdownContent({
  pendingEvents,
  pendingLeds,
  pendingPhotos,
  dueTasks,
  onClose,
  onOpenHistory,
}: {
  pendingEvents: PendingBizNotice[];
  pendingLeds: PendingLedNotice[];
  pendingPhotos: PendingPhotoNotice[];
  dueTasks: DueTaskNotice[];
  onClose: () => void;
  onOpenHistory: () => void;
}) {
  const totalCount =
    pendingEvents.length + pendingLeds.length + pendingPhotos.length + dueTasks.length;
  return (
    <div className="admin-bell-dropdown">
      <div className="admin-bell-drop-head">
        <span>Trung tâm thông báo ({totalCount})</span>
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenHistory();
          }}
          style={{
            background: 'none',
            border: 'none',
            padding: 0,
            color: '#21409a',
            fontSize: 12,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Nhật ký &amp; Trợ giúp
        </button>
      </div>
      <div className="admin-bell-drop-list">
        {totalCount === 0 ? (
          <div className="admin-bell-drop-empty">
            Không có hồ sơ chờ duyệt hoặc đầu việc đến hạn cần xử lý ngay.
          </div>
        ) : (
          <>
            {pendingEvents.length > 0 && (
              <div style={{ padding: '6px 12px', background: '#f8fafc', fontSize: 11, fontWeight: 700, color: '#21409a', borderBottom: '1px solid #e2e8f0' }}>
                SỰ KIỆN DOANH NGHIỆP CHỜ XỬ LÝ ({pendingEvents.length})
              </div>
            )}
            {pendingEvents.map((ev) => (
              <Link
                key={`biz_${ev.id}`}
                href={`/admin/business/?ref=${encodeURIComponent(ev.refCode)}`}
                className="admin-bell-drop-item"
                onClick={onClose}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 700, color: '#0f172a' }}>{ev.companyName}</span>
                  {ev.isRushRequest && (
                    <span style={{ fontSize: 10, fontWeight: 700, padding: '1px 5px', borderRadius: 4, background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca' }}>
                      Gấp &lt;10n
                    </span>
                  )}
                  {ev.needsThreePartySign && (
                    <span style={{ fontSize: 10, fontWeight: 700, padding: '1px 5px', borderRadius: 4, background: '#fffbeb', color: '#92400e', border: '1px solid #fcd34d' }}>
                      Ký 3 bên
                    </span>
                  )}
                </div>
                <div style={{ color: '#475569', marginTop: 2 }}>{ev.eventTitle}</div>
                <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                  {ev.refCode} | {formatDisplayDate(ev.date)}
                </div>
              </Link>
            ))}

            {pendingLeds.length > 0 && (
              <div style={{ padding: '6px 12px', background: '#f8fafc', fontSize: 11, fontWeight: 700, color: '#92400e', borderBottom: '1px solid #e2e8f0' }}>
                MÀN HÌNH LED NHÀ H CHỜ DUYỆT ({pendingLeds.length})
              </div>
            )}
            {pendingLeds.map((led) => (
              <Link
                key={`led_${led.id}`}
                href="/admin/led/"
                className="admin-bell-drop-item"
                onClick={onClose}
              >
                <div style={{ fontWeight: 700, color: '#0f172a' }}>{led.unitName}</div>
                <div style={{ color: '#475569', marginTop: 2 }}>{led.programTitle}</div>
                <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                  {led.refCode} | {formatDisplayDate(led.date)}
                </div>
              </Link>
            ))}

            {pendingPhotos.length > 0 && (
              <div style={{ padding: '6px 12px', background: '#f8fafc', fontSize: 11, fontWeight: 700, color: '#0369a1', borderBottom: '1px solid #e2e8f0' }}>
                ĐẶT LỊCH CHỤP HÌNH CHỜ TIẾP NHẬN ({pendingPhotos.length})
              </div>
            )}
            {pendingPhotos.map((ph) => (
              <Link
                key={`photo_${ph.id}`}
                href={`/admin/photo-booking/?ref=${encodeURIComponent(ph.refCode)}`}
                className="admin-bell-drop-item"
                onClick={onClose}
              >
                <div style={{ fontWeight: 700, color: '#0f172a' }}>{ph.unitName}</div>
                <div style={{ color: '#475569', marginTop: 2 }}>{ph.eventTitle}</div>
                <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                  {ph.refCode} | {formatDisplayDate(ph.date)}
                </div>
              </Link>
            ))}

            {dueTasks.length > 0 && (
              <div style={{ padding: '6px 12px', background: '#f8fafc', fontSize: 11, fontWeight: 700, color: '#0f766e', borderBottom: '1px solid #e2e8f0' }}>
                CÔNG VIỆC ĐẾN HẠN / ƯU TIÊN ({dueTasks.length})
              </div>
            )}
            {dueTasks.map((task) => (
              <Link
                key={`task_${task.id}`}
                href="/admin/"
                className="admin-bell-drop-item"
                onClick={onClose}
              >
                <div style={{ fontWeight: 700, color: '#0f172a' }}>{task.title}</div>
                {task.dueDate && (
                  <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                    Hạn hoàn thành: {formatDisplayDate(task.dueDate)}
                  </div>
                )}
              </Link>
            ))}
          </>
        )}
      </div>
    </div>
  );
}


/* ─── Component ─── */

export default function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const pathname = usePathname();
  const router = useRouter();
  const { toast, openHelpCenter } = useAppNotify();
  const currentPath = pathname.replace(/\/+$/, '') || '/';
  const [userLabel, setUserLabel] = useState('Đang tải...');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      try {
        if (window.localStorage.getItem('icc_admin_sidebar_collapsed') === '1') {
          setSidebarCollapsed(true);
        }
      } catch {
        // Bỏ qua nếu trình duyệt chặn storage
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, []);

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('icc_admin_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // Bỏ qua
      }
      return next;
    });
  };
  const [bellOpen, setBellOpen] = useState(false);
  const desktopBellRef = useRef<HTMLDivElement>(null);
  const mobileBellRef = useRef<HTMLDivElement>(null);
  const bizInitRef = useRef(false);
  const ledInitRef = useRef(false);
  const photoInitRef = useRef(false);
  const seenBizIdsRef = useRef<Set<string>>(new Set());
  const prevLedCountRef = useRef(0);
  const prevPhotoCountRef = useRef(0);
  const toastRef = useRef(toast);
  const routerRef = useRef(router);

  useEffect(() => {
    toastRef.current = toast;
    routerRef.current = router;
  }, [toast, router]);

  /* ─── Auth guard ─── */

  const [authReady, setAuthReady] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [staffRole, setStaffRole] = useState<StaffRole | null>(null);
  const [allowedModules, setAllowedModules] = useState<StaffModuleScope[] | null>(null);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [pwBannerDismissed, setPwBannerDismissed] = useState(false);

  useEffect(() => {
    const auth = getFirebaseAuth();

    const offAuth = onAuthStateChanged(auth, async (user) => {
      if (isAuthorizedIccUser(user)) {
        const superAdmin = isSuperAdminUser(user);
        if (user && !superAdmin) {
          const staffState = await fetchMyStaffProfile(user).catch(() => ({
            profile: null,
            disabled: false,
          }));
          if (staffState.disabled) {
            await signOut(auth);
            setIsAuthenticated(false);
            setIsSuperAdmin(false);
            setStaffRole(null);
            setAllowedModules(null);
            setMustChangePassword(false);
            setAuthReady(true);
            router.replace(ADMIN_GATE_PATH);
            return;
          }
          setStaffRole(staffState.profile?.role || null);
          setAllowedModules(
            Array.isArray(staffState.profile?.modules) && staffState.profile.modules.length > 0
              ? staffState.profile.modules
              : null
          );
          setMustChangePassword(Boolean(staffState.profile?.mustChangePassword));
        } else {
          setStaffRole(null);
          setAllowedModules(null);
          setMustChangePassword(false);
        }
        setIsAuthenticated(true);
        setIsSuperAdmin(superAdmin);
        setAuthReady(true);
      } else {
        if (user && !user.isAnonymous) {
          await signOut(auth);
        }
        setIsAuthenticated(false);
        setIsSuperAdmin(false);
        setStaffRole(null);
        setAllowedModules(null);
        setMustChangePassword(false);
        setAuthReady(true);
        router.replace(PUBLIC_HOME_PATH);
      }
    });

    const handleProfileUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ mustChangePassword?: boolean }>).detail;
      if (typeof detail?.mustChangePassword === 'boolean') {
        setMustChangePassword(detail.mustChangePassword);
      }
    };
    window.addEventListener('icc:staff-profile-updated', handleProfileUpdated);

    return () => {
      offAuth();
      window.removeEventListener('icc:staff-profile-updated', handleProfileUpdated);
    };
  }, [router]);

  /* ─── Badge counts & Event Bell from Firestore ─── */

  const [badgeCounts, setBadgeCounts] = useState<Record<string, number>>({});
  const [pendingEvents, setPendingEvents] = useState<PendingBizNotice[]>([]);
  const [pendingLeds, setPendingLeds] = useState<PendingLedNotice[]>([]);
  const [pendingPhotos, setPendingPhotos] = useState<PendingPhotoNotice[]>([]);
  const [dueTasks, setDueTasks] = useState<DueTaskNotice[]>([]);

  useEffect(() => {
    if (!bellOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const outsideDesktop = !desktopBellRef.current || !desktopBellRef.current.contains(target);
      const outsideMobile = !mobileBellRef.current || !mobileBellRef.current.contains(target);
      if (outsideDesktop && outsideMobile) {
        setBellOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [bellOpen]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const auth = getFirebaseAuth();
    let unsubDoing: (() => void) | undefined;
    let unsubBusinessPending: (() => void) | undefined;
    let unsubLedPending: (() => void) | undefined;
    let unsubPhotoPending: (() => void) | undefined;

    const offAuth = onAuthStateChanged(auth, (user) => {
      unsubDoing?.();
      unsubBusinessPending?.();
      unsubLedPending?.();
      unsubPhotoPending?.();

      if (!user || !isAuthorizedIccUser(user)) return;
      const db = getFirebaseDb();
      const tasksCol = collection(db, 'users', user.uid, 'tasks');

      // Doing count + due/urgent tasks
      const todayIso = getTodayIso();
      const qDoing = query(tasksCol, where('status', '==', 'doing'));
      unsubDoing = onSnapshot(
        qDoing,
        (snap) => {
          const activeDoingDocs = snap.docs.filter((d) => !d.data().deletedAt);
          setBadgeCounts((prev) => ({ ...prev, doing: activeDoingDocs.length }));
          const dueList: DueTaskNotice[] = [];
          for (const docSnap of activeDoingDocs) {
            const data = docSnap.data() as Record<string, unknown>;
            const dueDate = String(data.dueDate || data.endDate || '');
            const priority = String(data.priority || '');
            if (
              (dueDate && dueDate <= todayIso) ||
              priority === 'high' ||
              priority === 'urgent' ||
              priority === 'Khẩn cấp' ||
              priority === 'Quan trọng'
            ) {
              dueList.push({
                id: docSnap.id,
                title: String(data.title || 'Công việc đang thực hiện'),
                dueDate,
              });
            }
          }
          setDueTasks(dueList.slice(0, 12));
        },
        (err) => {
          console.warn('[AdminLayout] qDoing listener error:', err.code || err.message);
        }
      );

      // Pending corporate event bookings
      const qBizPending = query(
        collection(db, EVENT_REGISTRATIONS_COLLECTION),
        where('status', '==', 'pending'),
        limit(25)
      );
      unsubBusinessPending = onSnapshot(
        qBizPending,
        (snap) => {
          setBadgeCounts((prev) => ({ ...prev, businessPending: snap.size }));
          const list: PendingBizNotice[] = snap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              id: d.id,
              refCode: String(data.refCode || d.id),
              companyName: String(data.companyName || ''),
              eventTitle: String(data.eventTitle || ''),
              date: String(data.date || ''),
              isRushRequest: Boolean(data.isRushRequest),
              needsThreePartySign: Boolean(data.needsThreePartySign || data.needsConstructionOrPower),
            };
          });
          if (bizInitRef.current) {
            const arrived = list.filter((ev) => !seenBizIdsRef.current.has(ev.id));
            if (arrived.length > 0) {
              const hasRush = arrived.some((x) => x.isRushRequest);
              const firstRef = arrived[0].refCode;
              toastRef.current[hasRush ? 'warn' : 'info'](
                `Có ${arrived.length} hồ sơ Sự kiện doanh nghiệp mới chờ kiểm tra${hasRush ? ' (có hồ sơ GẤP < 10 ngày)' : ''}.`,
                {
                  actionLabel: 'Mở duyệt',
                  onAction: () => routerRef.current.push(`/admin/business/?ref=${encodeURIComponent(firstRef)}`),
                }
              );
            }
          }
          bizInitRef.current = true;
          seenBizIdsRef.current = new Set(list.map((x) => x.id));
          setPendingEvents(list);
        },
        () => {
          // Bỏ qua nhẹ nhàng nếu Firestore rules chưa bật collection mới
        }
      );

      const qLedPending = query(
        collection(db, LED_BOOKINGS_COLLECTION),
        where('status', '==', 'pending'),
        limit(25)
      );
      unsubLedPending = onSnapshot(
        qLedPending,
        (snap) => {
          setBadgeCounts((prev) => ({ ...prev, ledPending: snap.size }));
          const ledList: PendingLedNotice[] = snap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              id: d.id,
              refCode: String(data.refCode || d.id),
              unitName: String(data.unitName || 'Đơn vị IUH'),
              programTitle: String(data.programTitle || ''),
              date: String(data.date || ''),
            };
          });
          if (ledInitRef.current && ledList.length > prevLedCountRef.current) {
            toastRef.current.info(
              `Có ${ledList.length - prevLedCountRef.current} đăng ký Màn hình LED mới chờ duyệt.`,
              {
                actionLabel: 'Kiểm duyệt',
                onAction: () => routerRef.current.push('/admin/led/'),
              }
            );
          }
          ledInitRef.current = true;
          prevLedCountRef.current = ledList.length;
          setPendingLeds(ledList);
        },
        () => {
          // Bỏ qua nhẹ nhàng nếu collection LED chưa bật quyền
        }
      );

      const qPhotoPending = query(
        collection(db, PHOTO_BOOKINGS_COLLECTION),
        where('status', '==', 'pending'),
        limit(25)
      );
      unsubPhotoPending = onSnapshot(
        qPhotoPending,
        (snap) => {
          setBadgeCounts((prev) => ({ ...prev, photoPending: snap.size }));
          const photoList: PendingPhotoNotice[] = snap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              id: d.id,
              refCode: String(data.refCode || d.id),
              unitName: String(data.unitName || 'Đơn vị IUH'),
              eventTitle: String(data.eventTitle || ''),
              date: String(data.date || ''),
            };
          });
          if (photoInitRef.current && photoList.length > prevPhotoCountRef.current) {
            toastRef.current.info(
              `Có ${photoList.length - prevPhotoCountRef.current} yêu cầu Chụp hình sự kiện mới chờ tiếp nhận.`,
              {
                actionLabel: 'Xử lý ngay',
                onAction: () => routerRef.current.push('/admin/photo-booking/'),
              }
            );
          }
          photoInitRef.current = true;
          prevPhotoCountRef.current = photoList.length;
          setPendingPhotos(photoList);
        },
        () => {
          // Bỏ qua nhẹ nhàng nếu collection chụp hình chưa bật quyền
        }
      );
    });

    return () => {
      unsubDoing?.();
      unsubBusinessPending?.();
      unsubLedPending?.();
      unsubPhotoPending?.();
      offAuth();
    };
  }, [isAuthenticated]);

  /* ─── Active check ─── */

  const isActive = useCallback(
    (href: string) => {
      const target = href.replace(/\/+$/, '') || '/';
      if (target === '/admin' || target === '/admin/report' || target === '/admin/dashboard') {
        return currentPath === target;
      }
      return currentPath === target || currentPath.startsWith(`${target}/`);
    },
    [currentPath],
  );

  /* ─── Page title ─── */

  const pageTitle = useMemo(() => {
    if (currentPath === '/admin/account' || currentPath.startsWith('/admin/account/')) {
      return 'Tài khoản & Mật khẩu';
    }
    const item = navItems.find((n) => isActive(n.href));
    return item?.label || '';
  }, [currentPath, isActive]);

  /* ─── Single-Accordion State: Luôn chỉ mở 1 nhóm (ưu tiên nhóm đang active; ở Tổng quan/Công cụ thì mở Nghiệp vụ ICC) ─── */

  const [groupSelection, setGroupSelection] = useState<{
    path: string;
    group: string;
  } | null>(null);

  const visibleNavGroups = useMemo(() => {
    if (isSuperAdmin || !allowedModules || allowedModules.length === 0) return navGroups;
    const allowed = new Set<StaffModuleScope>(allowedModules);
    return navGroups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => !item.moduleScope || allowed.has(item.moduleScope)),
      }))
      .filter((group) => group.items.length > 0);
  }, [isSuperAdmin, allowedModules]);

  const activeGroupTitle = useMemo(() => {
    const found = visibleNavGroups.find((g) => g.items.some((item) => isActive(item.href)));
    return found ? found.title : 'Nghiệp vụ ICC';
  }, [isActive, visibleNavGroups]);

  const openGroupTitle =
    groupSelection && groupSelection.path === currentPath
      ? groupSelection.group
      : activeGroupTitle;

  const isGroupOpen = (title: string) => openGroupTitle === title;

  const handleToggleGroup = (title: string) => {
    setGroupSelection({
      path: currentPath,
      group: openGroupTitle === title ? '' : title,
    });
  };

  /* ─── User label ─── */

  useEffect(() => {
    if (!isAuthenticated) return;
    const auth = getFirebaseAuth();
    return onAuthStateChanged(auth, (user) => {
      const displayName = user?.displayName || (user?.email ? user.email.split('@')[0] : '');
      setUserLabel(displayName ? `Chào ${displayName}!` : 'Chào chuyên viên!');
    });
  }, [isAuthenticated]);

  /* ─── Mobile nav ─── */

  useEffect(() => {
    queueMicrotask(() => setMobileNavOpen(false));
  }, [pathname]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.body.style.overflow = mobileNavOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileNavOpen]);



  /* ─── Auth loading screen ─── */

  if (!authReady || !isAuthenticated) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-slate-50 z-50">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-cyan-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-600 font-medium">Đang xác thực...</p>
        </div>
      </div>
    );
  }

  /* ─── Render ─── */

  return (
    <div className={`admin-shell${sidebarCollapsed ? ' is-sidebar-collapsed' : ''}`}>
      <div
        className={`admin-mobile-overlay${mobileNavOpen ? ' open' : ''}`}
        onClick={() => setMobileNavOpen(false)}
        aria-hidden="true"
      />

      <aside className={`admin-sidebar${mobileNavOpen ? ' open' : ''}`} aria-label="Điều hướng admin">
        <button
          type="button"
          className="admin-sidebar-rail-toggle"
          onClick={toggleSidebarCollapsed}
          aria-expanded={!sidebarCollapsed}
          aria-label={sidebarCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
          title={sidebarCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {sidebarCollapsed ? (
              <polyline points="9 18 15 12 9 6" />
            ) : (
              <polyline points="15 18 9 12 15 6" />
            )}
          </svg>
        </button>
        <div className="admin-sidebar-inner">
          {/* Sidebar header with Brand logo linking to Home */}
          <div className="admin-sidebar-header">
            <Link href="/" className="admin-sidebar-brand" title="Về trang chủ">
              <span className="admin-sidebar-brand-mark">
                <Image src="/logo.svg" alt="" width={22} height={22} priority />
              </span>
              <span className="admin-sidebar-brand-copy">
                <span className="admin-sidebar-brand-title">ICC WorkFlow</span>
              </span>
            </Link>
            <button
              type="button"
              className="admin-mobile-close-button"
              aria-label="Đóng menu"
              onClick={() => setMobileNavOpen(false)}
            >
              <span />
              <span />
            </button>
          </div>

          <nav className="admin-nav">
            <div className="admin-nav-standalone">
              <div className="admin-nav-standalone-label">Tổng quan</div>
              {standaloneOverviewItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`admin-nav-item${active ? ' active' : ''}`}
                    aria-current={active ? 'page' : undefined}
                    title={item.label}
                    onClick={() => setMobileNavOpen(false)}
                  >
                    <span className="admin-nav-item-icon">
                      <Icon />
                    </span>
                    <span className="admin-nav-item-label">{item.label}</span>
                  </Link>
                );
              })}
            </div>

            {visibleNavGroups.map((group) => {
              const hasActiveChild = group.items.some((item) => isActive(item.href));
              const isOpen = isGroupOpen(group.title);

              return (
                <div key={group.title} className={`admin-nav-group${isOpen ? ' open' : ' collapsed'}`}>
                  <button
                    type="button"
                    className="admin-nav-group-header"
                    onClick={() => handleToggleGroup(group.title)}
                    aria-expanded={isOpen}
                    title={`${isOpen ? 'Thu gọn' : 'Mở rộng'} nhóm ${group.title}`}
                  >
                    <span className="admin-nav-group-title">
                      {group.title}
                      {!isOpen && hasActiveChild && <span className="admin-nav-group-dot" />}
                    </span>
                    <svg
                      className="admin-nav-group-chevron"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path
                        fillRule="evenodd"
                        d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                        clipRule="evenodd"
                      />
                    </svg>
                  </button>

                  <div className={`admin-nav-group-items${isOpen ? ' expanded' : ' collapsed'}`}>
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = isActive(item.href);
                      const badgeCount = item.badgeKey ? badgeCounts[item.badgeKey] : undefined;
                      const showBadge = badgeCount !== undefined && badgeCount > 0;

                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          className={`admin-nav-item${active ? ' active' : ''}`}
                          aria-current={active ? 'page' : undefined}
                          title={item.label}
                          onClick={() => setMobileNavOpen(false)}
                        >
                          <span className="admin-nav-item-icon">
                            <Icon />
                          </span>
                          <span className="admin-nav-item-label">{item.label}</span>
                          {showBadge && (
                            <span className="admin-nav-badge">{badgeCount}</span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            <div className="admin-nav-standalone" style={{ marginTop: 6, paddingTop: 10, borderTop: '1px solid rgba(255, 255, 255, 0.14)' }}>
              <div className="admin-nav-standalone-label">Công cụ &amp; Hỗ trợ</div>
              {standaloneHelpItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`admin-nav-item${active ? ' active' : ''}`}
                    aria-current={active ? 'page' : undefined}
                    title={item.label}
                    onClick={() => setMobileNavOpen(false)}
                  >
                    <span className="admin-nav-item-icon">
                      <Icon />
                    </span>
                    <span className="admin-nav-item-label">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </nav>

          {/* Bottom block: user + logout + copyright */}
          <div className="admin-sidebar-bottom">
            <div className="admin-sidebar-bottom-row">
              <Link
                href="/admin/account/"
                className="admin-brand-greeting"
                style={{ textDecoration: 'none', color: 'inherit' }}
                title="Xem thông tin tài khoản và đổi mật khẩu"
                onClick={() => setMobileNavOpen(false)}
              >
                <div>{userLabel}</div>
                {(isSuperAdmin || staffRole) && (
                  <div style={{ fontSize: 10.5, opacity: 0.78, fontWeight: 500, marginTop: 1 }}>
                    {isSuperAdmin ? 'Quản trị Hệ thống' : STAFF_ROLE_LABELS[staffRole!]}
                  </div>
                )}
              </Link>
              <button
                type="button"
                className="admin-signout-icon"
                onClick={async () => {
                  await signOut(getFirebaseAuth());
                  window.location.href = ADMIN_GATE_PATH;
                }}
                aria-label="Đăng xuất"
                title="Đăng xuất"
              >
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="m16 17 5-5-5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M21 12H9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
            </div>
            {isSuperAdmin && (
              <Link
                href={SYSTEM_ADMIN_PATH}
                className="admin-sidebar-superadmin-link"
                title="Mở không gian Quản trị Hệ thống cấp cao"
              >
                <span className="admin-sidebar-superadmin-text">Quản trị hệ thống</span>
                <span aria-hidden="true">&rarr;</span>
              </Link>
            )}
            <span className="admin-sidebar-footer-copy">
              &copy; {new Date().getFullYear()} Trung tâm Thông tin - Truyền thông (ICC) &middot; IUH.
            </span>
          </div>
        </div>
      </aside>

      <div className="admin-workspace">
        <div className="admin-bell-bar">
          <div className="admin-topbar-actions">
            <Link
              href="/admin/account/"
              className="admin-topbar-link"
              title="Thông tin tài khoản và đổi mật khẩu đăng nhập"
            >
              Tài khoản &middot; Đổi MK
            </Link>
            <Link
              href={`/admin/help/?topic=${getHelpTopicForPath(pathname)}`}
              className="admin-topbar-link"
              title="Mở Trung tâm Trợ giúp & FAQ theo trang hiện tại"
            >
              Trợ giúp &middot; FAQ
            </Link>
            <div className="admin-bell-wrap" ref={desktopBellRef}>
              <button
                type="button"
                className="admin-bell-btn"
                onClick={() => setBellOpen((v) => !v)}
                aria-expanded={bellOpen}
                aria-label="Trung tâm thông báo điều hành"
              >
                <BellIcon />
                <span>Thông báo</span>
                {pendingEvents.length + pendingLeds.length + pendingPhotos.length + dueTasks.length > 0 && (
                  <span className="admin-bell-count">
                    {pendingEvents.length + pendingLeds.length + pendingPhotos.length + dueTasks.length}
                  </span>
                )}
              </button>
              {bellOpen && (
                <AdminBellDropdownContent
                  pendingEvents={pendingEvents}
                  pendingLeds={pendingLeds}
                  pendingPhotos={pendingPhotos}
                  dueTasks={dueTasks}
                  onClose={() => setBellOpen(false)}
                  onOpenHistory={() => openHelpCenter('history')}
                />
              )}
            </div>
          </div>
        </div>

        <header className="admin-mobile-topbar">
          <button
            type="button"
            className="admin-mobile-menu-button"
            aria-label={mobileNavOpen ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen((value) => !value)}
          >
            <span />
            <span />
            <span />
          </button>

          <Link href="/" className="admin-mobile-brand" aria-label="Về trang chủ">
            <span className="admin-mobile-brand-mark">
              <Image src="/logo.svg" alt="" width={20} height={20} priority />
            </span>
            <span className="admin-mobile-brand-copy">
              <span className="admin-mobile-brand-title">ICC WorkFlow</span>
            </span>
          </Link>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {pageTitle && (
              <span className="admin-mobile-page-title">{pageTitle}</span>
            )}
            <Link
              href={`/admin/help/?topic=${getHelpTopicForPath(pathname)}`}
              className="admin-bell-btn"
              style={{ minHeight: 30, padding: '0 8px', textDecoration: 'none' }}
              aria-label="Trung tâm Trợ giúp FAQ"
              title="Trung tâm Trợ giúp & FAQ"
            >
              <HelpIcon />
            </Link>
            <div className="admin-bell-wrap admin-mobile-bell-slot" ref={mobileBellRef}>
              <button
                type="button"
                className="admin-bell-btn"
                style={{ minHeight: 30, padding: '0 8px' }}
                onClick={() => setBellOpen((v) => !v)}
                aria-label="Trung tâm thông báo điều hành"
              >
                <BellIcon />
                {pendingEvents.length + pendingLeds.length + pendingPhotos.length + dueTasks.length > 0 && (
                  <span className="admin-bell-count">
                    {pendingEvents.length + pendingLeds.length + pendingPhotos.length + dueTasks.length}
                  </span>
                )}
              </button>
              {bellOpen && (
                <AdminBellDropdownContent
                  pendingEvents={pendingEvents}
                  pendingLeds={pendingLeds}
                  pendingPhotos={pendingPhotos}
                  dueTasks={dueTasks}
                  onClose={() => setBellOpen(false)}
                  onOpenHistory={() => openHelpCenter('history')}
                />
              )}
            </div>
          </div>
        </header>

        <main className="admin-main">
          {mustChangePassword &&
            !pwBannerDismissed &&
            !currentPath.startsWith('/admin/account') && (
              <div
                style={{
                  marginBottom: 12,
                  padding: '10px 14px',
                  borderRadius: 8,
                  background: '#fffbeb',
                  border: '1px solid #fde68a',
                  color: '#92400e',
                  fontSize: 12.5,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <span>
                  Bạn đang sử dụng mật khẩu cấp ban đầu từ Quản trị viên — hãy chủ động đổi sang mật khẩu
                  riêng để bảo mật tài khoản.
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Link
                    href="/admin/account/"
                    style={{
                      padding: '4px 10px',
                      borderRadius: 6,
                      background: '#21409a',
                      color: '#ffffff',
                      fontWeight: 600,
                      fontSize: 12,
                      textDecoration: 'none',
                    }}
                  >
                    Đổi mật khẩu ngay &rarr;
                  </Link>
                  <button
                    type="button"
                    onClick={() => setPwBannerDismissed(true)}
                    style={{
                      background: 'none',
                      border: 0,
                      color: '#92400e',
                      fontSize: 12,
                      cursor: 'pointer',
                      textDecoration: 'underline',
                    }}
                  >
                    Để sau
                  </button>
                </div>
              </div>
            )}
          {children}
        </main>

      </div>
    </div>
  );
}