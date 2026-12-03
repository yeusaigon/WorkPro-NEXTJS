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
  isAuthorizedIccUser,
} from '@/lib/admin-auth-guard';
import {
  EVENT_REGISTRATIONS_COLLECTION,
  formatDisplayDate,
  getTodayIso,
} from '@/lib/event-booking-constants';
import { LED_BOOKINGS_COLLECTION } from '@/lib/led-booking-constants';
import { useAppNotify } from '@/app/components/AppNotificationProvider';
import './sidebar.css';

/* ─── Types ─── */

type NavItem = {
  href: string;
  label: string;
  icon: () => React.JSX.Element;
  badgeKey?: string;
};

type NavGroup = {
  title: string;
  items: NavItem[];
};

/* ─── Data ─── */

const navGroups: NavGroup[] = [
  {
    title: 'Cá nhân',
    items: [
      { href: '/admin/', label: 'Cập nhật công việc', icon: DashboardIcon, badgeKey: 'doing' },
      { href: '/admin/journal/', label: 'Nhật ký công việc', icon: JournalIcon, badgeKey: 'completed' },
      { href: '/admin/templates/', label: 'Việc định kỳ', icon: RepeatIcon, badgeKey: 'templates' },
    ],
  },
  {
    title: 'Nghiệp vụ ICC',
    items: [
      { href: '/admin/business/', label: 'Sự kiện doanh nghiệp', icon: BusinessIcon, badgeKey: 'businessPending' },
      { href: '/admin/led/', label: 'Màn hình LED', icon: LedIcon, badgeKey: 'ledPending' },
      { href: '/admin/schedule/', label: 'Nhiếp ảnh sự kiện', icon: CameraIcon },
      { href: '/admin/news/', label: 'Tin tức & truyền thông', icon: NewsIcon },
    ],
  },
  {
    title: 'Báo cáo & Hệ thống',
    items: [
      { href: '/admin/report/', label: 'Báo cáo tháng', icon: ReportIcon },
      { href: '/admin/settings/', label: 'Cài đặt hệ thống', icon: SettingsIcon },
    ],
  },
  {
    title: 'Phân hệ đang phát triển',
    items: [
      { href: '/admin/video/', label: 'Đa phương tiện', icon: VideoIcon },
      { href: '/admin/ctv/', label: 'Cộng tác viên', icon: UsersIcon },
      { href: '/admin/union/', label: 'Tổ Công đoàn', icon: UnionIcon },
    ],
  },
];

const navItems: NavItem[] = navGroups.flatMap((g) => g.items);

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

function SettingsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 8.25A3.75 3.75 0 1 0 12 15.75A3.75 3.75 0 1 0 12 8.25Z" stroke="currentColor" strokeWidth="1.8" />
      <path d="M19 12a7.1 7.1 0 0 0-.06-.96l1.57-1.23-1.6-2.77-1.9.64a7 7 0 0 0-1.67-.96l-.3-1.98h-3.2l-.3 1.98a7 7 0 0 0-1.67.96l-1.9-.64-1.6 2.77 1.57 1.23A7.1 7.1 0 0 0 5 12c0 .33.02.65.06.96L3.5 14.19l1.6 2.77 1.9-.64c.5.38 1.06.69 1.67.96l.3 1.98h3.2l.3-1.98c.61-.27 1.17-.58 1.67-.96l1.9.64 1.6-2.77-1.57-1.23c.04-.31.06-.63.06-.96Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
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

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function HelpCircleIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="M9.6 9.5a2.4 2.4 0 0 1 4.6.8c0 1.6-2.2 2-2.2 3.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="12" cy="17" r="0.9" fill="currentColor" />
    </svg>
  );
}

interface PendingBizNotice {
  id: string;
  refCode: string;
  companyName: string;
  eventTitle: string;
  date: string;
}

interface PendingLedNotice {
  id: string;
  refCode: string;
  unitName: string;
  programTitle: string;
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
  dueTasks,
  onClose,
  onOpenHistory,
}: {
  pendingEvents: PendingBizNotice[];
  pendingLeds: PendingLedNotice[];
  dueTasks: DueTaskNotice[];
  onClose: () => void;
  onOpenHistory: () => void;
}) {
  const totalCount = pendingEvents.length + pendingLeds.length + dueTasks.length;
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
                <div style={{ fontWeight: 700, color: '#0f172a' }}>{ev.companyName}</div>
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
  const [bellOpen, setBellOpen] = useState(false);
  const desktopBellRef = useRef<HTMLDivElement>(null);
  const mobileBellRef = useRef<HTMLDivElement>(null);
  const bizInitRef = useRef(false);
  const ledInitRef = useRef(false);
  const prevBizCountRef = useRef(0);
  const prevLedCountRef = useRef(0);

  /* ─── Auth guard ─── */

  const [authReady, setAuthReady] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    const auth = getFirebaseAuth();

    const offAuth = onAuthStateChanged(auth, async (user) => {
      if (isAuthorizedIccUser(user)) {
        setIsAuthenticated(true);
        setAuthReady(true);
      } else {
        if (user && !user.isAnonymous) {
          await signOut(auth);
        }
        setIsAuthenticated(false);
        setAuthReady(true);
        router.replace(PUBLIC_HOME_PATH);
      }
    });

    return () => {
      offAuth();
    };
  }, [router]);

  /* ─── Badge counts & Event Bell from Firestore ─── */

  const [badgeCounts, setBadgeCounts] = useState<Record<string, number>>({});
  const [pendingEvents, setPendingEvents] = useState<PendingBizNotice[]>([]);
  const [pendingLeds, setPendingLeds] = useState<PendingLedNotice[]>([]);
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
    let unsubCompleted: (() => void) | undefined;
    let unsubTemplates: (() => void) | undefined;
    let unsubBusinessPending: (() => void) | undefined;
    let unsubLedPending: (() => void) | undefined;

    const offAuth = onAuthStateChanged(auth, (user) => {
      unsubDoing?.();
      unsubCompleted?.();
      unsubTemplates?.();
      unsubBusinessPending?.();
      unsubLedPending?.();

      if (!user || !isAuthorizedIccUser(user)) return;
      const db = getFirebaseDb();
      const tasksCol = collection(db, 'users', user.uid, 'tasks');

      // Doing count + due/urgent tasks
      const todayIso = getTodayIso();
      const qDoing = query(tasksCol, where('status', '==', 'doing'));
      unsubDoing = onSnapshot(qDoing, (snap) => {
        setBadgeCounts((prev) => ({ ...prev, doing: snap.size }));
        const dueList: DueTaskNotice[] = [];
        for (const docSnap of snap.docs) {
          const data = docSnap.data() as Record<string, unknown>;
          const dueDate = String(data.dueDate || data.endDate || '');
          const priority = String(data.priority || '');
          if ((dueDate && dueDate <= todayIso) || priority === 'high' || priority === 'urgent') {
            dueList.push({
              id: docSnap.id,
              title: String(data.title || 'Công việc đang thực hiện'),
              dueDate,
            });
          }
        }
        setDueTasks(dueList.slice(0, 12));
      });

      // Completed count (today + past)
      const qCompleted = query(tasksCol, where('status', '==', 'completed'));
      unsubCompleted = onSnapshot(qCompleted, (snap) => {
        setBadgeCounts((prev) => ({ ...prev, completed: snap.size }));
      });

      // Templates count (recurring templates)
      const qTemplates = query(tasksCol, where('isRecurring', '==', true));
      unsubTemplates = onSnapshot(qTemplates, (snap) => {
        const activeCount = snap.docs.filter((d) => !d.data().deletedAt).length;
        setBadgeCounts((prev) => ({ ...prev, templates: activeCount }));
      });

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
          const list = snap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              id: d.id,
              refCode: String(data.refCode || d.id),
              companyName: String(data.companyName || ''),
              eventTitle: String(data.eventTitle || ''),
              date: String(data.date || ''),
            };
          });
          if (bizInitRef.current && list.length > prevBizCountRef.current) {
            toast.info(
              `Có ${list.length - prevBizCountRef.current} hồ sơ Sự kiện doanh nghiệp mới chờ kiểm tra.`,
              {
                actionLabel: 'Mở duyệt',
                onAction: () => router.push('/admin/business/'),
              }
            );
          }
          bizInitRef.current = true;
          prevBizCountRef.current = list.length;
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
            toast.info(
              `Có ${ledList.length - prevLedCountRef.current} đăng ký Màn hình LED mới chờ duyệt.`,
              {
                actionLabel: 'Kiểm duyệt',
                onAction: () => router.push('/admin/led/'),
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
    });

    return () => {
      unsubDoing?.();
      unsubCompleted?.();
      unsubTemplates?.();
      unsubBusinessPending?.();
      unsubLedPending?.();
      offAuth();
    };
  }, [isAuthenticated, router, toast]);

  /* ─── Active check ─── */

  const isActive = useCallback(
    (href: string) => {
      const target = href.replace(/\/+$/, '') || '/';
      if (target === '/admin') return currentPath === target;
      return currentPath === target || currentPath.startsWith(`${target}/`);
    },
    [currentPath],
  );

  /* ─── Page title ─── */

  const pageTitle = useMemo(() => {
    const item = navItems.find((n) => isActive(n.href));
    return item?.label || '';
  }, [currentPath, isActive]);

  /* ─── Accordion State: Mở nhóm này sẽ đóng nhóm kia ─── */

  const activeGroupTitle = useMemo(() => {
    const found = navGroups.find((g) => g.items.some((item) => isActive(item.href)));
    return found ? found.title : navGroups[0].title;
  }, [isActive]);

  const [openGroupTitle, setOpenGroupTitle] = useState<string>('');

  useEffect(() => {
    setOpenGroupTitle(activeGroupTitle);
  }, [activeGroupTitle]);

  const handleToggleGroup = (title: string) => {
    setOpenGroupTitle((prev) => (prev === title ? '' : title));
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
    setMobileNavOpen(false);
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
    <div className="admin-shell">
      <div
        className={`admin-mobile-overlay${mobileNavOpen ? ' open' : ''}`}
        onClick={() => setMobileNavOpen(false)}
        aria-hidden="true"
      />

      <aside className={`admin-sidebar${mobileNavOpen ? ' open' : ''}`} aria-label="Điều hướng admin">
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
            {navGroups.map((group) => {
              const isOpen = openGroupTitle === group.title;
              const hasActiveChild = group.items.some((item) => isActive(item.href));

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
          </nav>

          {/* Bottom block: user + logout + copyright */}
          <div className="admin-sidebar-bottom">
            <div className="admin-sidebar-bottom-row">
              <span className="admin-brand-greeting">{userLabel}</span>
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
            <span className="admin-sidebar-footer-copy">
              &copy; {new Date().getFullYear()} Phan Minh Trí.
            </span>
          </div>
        </div>
      </aside>

      <div className="admin-workspace">
        <div className="admin-bell-bar">
          <div className="admin-topbar-actions">
            <Link href="/" className="admin-topbar-link">
              Trang chủ
            </Link>
            <Link href="/su-kien/" className="admin-topbar-link">
              Lịch mặt bằng
            </Link>
            <button
              type="button"
              className="admin-topbar-link"
              onClick={() => openHelpCenter('guide')}
              title="Hướng dẫn thao tác nhanh và nhật ký thông báo"
            >
              <span style={{ display: 'inline-flex', width: 15, height: 15, marginRight: 5 }}>
                <HelpCircleIcon />
              </span>
              Trợ giúp
            </button>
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
                {pendingEvents.length + pendingLeds.length + dueTasks.length > 0 && (
                  <span className="admin-bell-count">
                    {pendingEvents.length + pendingLeds.length + dueTasks.length}
                  </span>
                )}
              </button>
              {bellOpen && (
                <AdminBellDropdownContent
                  pendingEvents={pendingEvents}
                  pendingLeds={pendingLeds}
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
            <button
              type="button"
              className="admin-bell-btn"
              style={{ minHeight: 30, padding: '0 7px' }}
              onClick={() => openHelpCenter('guide')}
              aria-label="Hướng dẫn thao tác"
              title="Trợ giúp"
            >
              <HelpCircleIcon />
            </button>
            <div className="admin-bell-wrap admin-mobile-bell-slot" ref={mobileBellRef}>
              <button
                type="button"
                className="admin-bell-btn"
                style={{ minHeight: 30, padding: '0 8px' }}
                onClick={() => setBellOpen((v) => !v)}
                aria-label="Trung tâm thông báo điều hành"
              >
                <BellIcon />
                {pendingEvents.length + pendingLeds.length + dueTasks.length > 0 && (
                  <span className="admin-bell-count">
                    {pendingEvents.length + pendingLeds.length + dueTasks.length}
                  </span>
                )}
              </button>
              {bellOpen && (
                <AdminBellDropdownContent
                  pendingEvents={pendingEvents}
                  pendingLeds={pendingLeds}
                  dueTasks={dueTasks}
                  onClose={() => setBellOpen(false)}
                  onOpenHistory={() => openHelpCenter('history')}
                />
              )}
            </div>
          </div>
        </header>

        <main className="admin-main">{children}</main>

      </div>
    </div>
  );
}