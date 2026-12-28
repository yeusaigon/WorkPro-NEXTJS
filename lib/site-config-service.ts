import { doc, getDoc, onSnapshot, setDoc } from 'firebase/firestore';
import { getFirebaseDb } from './firebase';
import {
  DEFAULT_EVENT_NOTIFICATION_CONFIG,
  ICC_EVENT_DRIVE_FOLDER_URL,
  ICC_REGULATION_PDF_URL,
  sanitizePublicHttpUrl,
} from './event-booking-constants';
import { LED_NHA_H_SPECS } from './led-booking-constants';
import { PHOTO_BOOKING_RULES, PHOTO_MIN_ADVANCE_DAYS } from './photo-booking-constants';
import { SHEET_ID, type SheetWeekInfo } from './schedule-parser';

export const PORTAL_CONFIG_COLLECTION = 'icc_event_config';
export const PORTAL_CONFIG_DOC_ID = 'portal_settings';
const PORTAL_CONFIG_CACHE_KEY = 'icc_portal_settings_v1';
const MEMORY_TTL_MS = 120_000;

export type PortalNoticeLevel = 'info' | 'warn' | 'danger';

export interface FooterLinkItem {
  label: string;
  href: string;
}

export interface SitePortalConfig {
  general: {
    portalNoticeEnabled: boolean;
    portalNoticeLevel: PortalNoticeLevel;
    portalNoticeText: string;
    portalNoticeLink: string;
    portalNoticeLinkLabel: string;
    flashNewsEnabled: boolean;
    flashNewsLimit: number;
    flashNewsRotateMs: number;
    enableEventMenu: boolean;
    enableLedMenu: boolean;
    enablePhotoMenu: boolean;
  };
  home: {
    heroTitle: string;
    heroDesc: string;
    heroBgUrl: string;
    heroPrimaryBtnLabel: string;
    heroPrimaryBtnHref: string;
    heroSecondaryBtnLabel: string;
    heroSecondaryBtnHref: string;
    showPhotosSection: boolean;
    showTodaySection: boolean;
    showSpacesSection: boolean;
    homePhotoSlideCount: number;
    homePhotoSlideMs: number;
    homeUpcomingSpacesLimit: number;
    photoArchiveUrl: string;
  };
  dataSources: {
    scheduleSheetId: string;
    extraSheetWeeks: SheetWeekInfo[];
    wpPhotoApiUrl: string;
    githubRawBaseUrl: string;
  };
  eventPortal: {
    registrationOpen: boolean;
    closedNotice: string;
    regulationPdfUrl: string;
    driveFolderUrl: string;
    minWorkingDays: number;
    defaultTimeStart: string;
    defaultTimeEnd: string;
    disabledLocationIds: string[];
    hotlinePhone?: string;
    hotlineEmail?: string;
    tenDayRuleMode?: 'advisory' | 'strict';
  };
  ledPortal: {
    registrationOpen: boolean;
    closedNotice: string;
    defaultTimeStart: string;
    defaultTimeEnd: string;
    screenTitle: string;
    combinedSpecLabel: string;
    topSpecLabel: string;
    bottomSpecLabel: string;
    videoFormatHint: string;
    imageFormatHint: string;
    mandatoryRules: string[];
    ledNotifyEmails: string[];
  };
  photoPortal: {
    registrationOpen: boolean;
    closedNotice: string;
    minAdvanceDays: number;
    defaultTimeStart: string;
    defaultTimeEnd: string;
    mandatoryRules: string[];
    photoNotifyEmails: string[];
  };
  footer: {
    universityName: string;
    unitName: string;
    address: string;
    phoneDisplay: string;
    phoneHref: string;
    email: string;
    copyrightOwner: string;
    creditText: string;
    links: FooterLinkItem[];
  };
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_SITE_PORTAL_CONFIG: SitePortalConfig = {
  general: {
    portalNoticeEnabled: false,
    portalNoticeLevel: 'info',
    portalNoticeText: '',
    portalNoticeLink: '',
    portalNoticeLinkLabel: 'Xem chi tiết',
    flashNewsEnabled: false,
    flashNewsLimit: 6,
    flashNewsRotateMs: 6500,
    enableEventMenu: true,
    enableLedMenu: true,
    enablePhotoMenu: true,
  },
  home: {
    heroTitle: 'Đăng ký Sự kiện & Truyền thông',
    heroDesc:
      'Đặt lịch mặt bằng sự kiện, phát sóng Màn hình LED Nhà H, chụp hình sự kiện và theo dõi lịch tác nghiệp tại IUH.',
    heroBgUrl: '/brand/hero-halftone-wave.svg',
    heroPrimaryBtnLabel: 'Đăng ký sự kiện',
    heroPrimaryBtnHref: '/su-kien/dang-ky/',
    heroSecondaryBtnLabel: 'Đăng ký Màn hình LED',
    heroSecondaryBtnHref: '/led-nha-h/dang-ky/',
    showPhotosSection: false,
    showTodaySection: true,
    showSpacesSection: true,
    homePhotoSlideCount: 5,
    homePhotoSlideMs: 5000,
    homeUpcomingSpacesLimit: 5,
    photoArchiveUrl: 'https://icc.iuh.edu.vn/web/data/hinhanh/',
  },
  dataSources: {
    scheduleSheetId: SHEET_ID,
    extraSheetWeeks: [],
    wpPhotoApiUrl:
      'https://icc.iuh.edu.vn/web/wp-json/wp/v2/posts?categories=68&per_page=10&_embed=wp:featuredmedia',
    githubRawBaseUrl: 'https://raw.githubusercontent.com/yeusaigon/WorkPro-NEXTJS/main/public/data',
  },
  eventPortal: {
    registrationOpen: true,
    closedNotice:
      'Cổng đăng ký mặt bằng sự kiện đang tạm ngưng tiếp nhận hồ sơ mới để bảo trì / nghỉ lễ. Vui lòng liên hệ ICC khi cần hỗ trợ.',
    regulationPdfUrl: ICC_REGULATION_PDF_URL,
    driveFolderUrl: ICC_EVENT_DRIVE_FOLDER_URL,
    minWorkingDays: 10,
    defaultTimeStart: '07:30',
    defaultTimeEnd: '17:00',
    disabledLocationIds: [],
    hotlinePhone: DEFAULT_EVENT_NOTIFICATION_CONFIG.hotlinePhone,
    hotlineEmail: DEFAULT_EVENT_NOTIFICATION_CONFIG.hotlineEmail,
    tenDayRuleMode: DEFAULT_EVENT_NOTIFICATION_CONFIG.tenDayRuleMode,
  },
  ledPortal: {
    registrationOpen: true,
    closedNotice:
      'Màn hình LED khu vực Nhà H đang tạm ngưng tiếp nhận lịch mới để bảo trì kỹ thuật.',
    defaultTimeStart: '07:00',
    defaultTimeEnd: '11:30',
    screenTitle: LED_NHA_H_SPECS.screenName,
    combinedSpecLabel: LED_NHA_H_SPECS.combinedNotationVideo,
    topSpecLabel: '3328 × 768 px',
    bottomSpecLabel: '3328 × 64 px',
    videoFormatHint: LED_NHA_H_SPECS.recommendedFormats.videoContainer,
    imageFormatHint: LED_NHA_H_SPECS.recommendedFormats.imageFormat,
    mandatoryRules: [...LED_NHA_H_SPECS.mandatoryRules],
    ledNotifyEmails: [],
  },
  photoPortal: {
    registrationOpen: true,
    closedNotice:
      'Cổng đăng ký chụp hình sự kiện trực tuyến đang tạm đóng để bảo trì. Vui lòng liên hệ Trung tâm ICC để được hỗ trợ.',
    minAdvanceDays: PHOTO_MIN_ADVANCE_DAYS,
    defaultTimeStart: '07:30',
    defaultTimeEnd: '11:30',
    mandatoryRules: [...PHOTO_BOOKING_RULES],
    photoNotifyEmails: [],
  },
  footer: {
    universityName: 'ĐẠI HỌC CÔNG NGHIỆP TP. HỒ CHÍ MINH',
    unitName: 'TRUNG TÂM THÔNG TIN - TRUYỀN THÔNG (ICC)',
    address: 'Tầng 4, Tòa nhà T · 12 Nguyễn Văn Bảo, phường Hạnh Thông, TP. Hồ Chí Minh',
    phoneDisplay: '0283.8940.390 (máy lẻ 829)',
    phoneHref: '02838940390',
    email: 'dhcn@iuh.edu.vn',
    copyrightOwner: 'Trung tâm Thông tin - Truyền thông',
    creditText: 'Đăng ký Sự kiện & Truyền thông · Phát triển: Phan Minh Trí',
    links: [
      { label: 'Kho Biểu mẫu sự kiện', href: ICC_EVENT_DRIVE_FOLDER_URL },
      { label: 'Cổng thông tin IUH', href: 'https://www.iuh.edu.vn' },
      { label: 'Trang tin tức ICC', href: 'https://icc.iuh.edu.vn/web/' },
      {
        label: 'Bộ nhận diện',
        href: 'https://icc.iuh.edu.vn/web/he-thong-nhan-dien-thuong-hieu/',
      },
    ],
  },
};

let memoryConfigCache: { value: SitePortalConfig; fetchedAt: number } | null = null;

const LEGACY_HERO_TITLES = new Set(['Trạm Truyền thông ICC']);
const LEGACY_HERO_DESCS = new Set([
  'Tra cứu lịch mặt bằng sự kiện, khai thác Màn hình LED và cập nhật phóng sự ảnh hoạt động tại IUH.',
  'Đặt lịch 22 vị trí mặt bằng sự kiện, đăng ký phát sóng Màn hình LED Nhà H và tra cứu lịch công tác tại IUH.',
  'Cổng điều phối sự kiện, màn hình LED và lịch hoạt động trực tuyến tại IUH.',
  'Cổng điều phối sự kiện, màn hình LED và lịch tác nghiệp sự kiện',
]);
const LEGACY_CREDIT_TEXTS = new Set([
  'Trạm Truyền thông · Phát triển: Phan Minh Trí',
]);
const LEGACY_HERO_BGS = new Set([
  '/brand/iuh-campus-pano.webp',
  '/brand/hero-halftone-wave.webp',
]);

function normalizeLegacyText(
  val: string | undefined,
  legacySet: Set<string>,
  nextDefault: string
): string {
  const trimmed = (val || '').trim();
  if (!trimmed || legacySet.has(trimmed)) return nextDefault;
  return trimmed;
}

function sanitizeNavTarget(url: string, fallback: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  return sanitizePublicHttpUrl(trimmed) || fallback;
}

export function mergeSitePortalConfig(
  raw?: Partial<SitePortalConfig> | null
): SitePortalConfig {
  const r = raw || {};
  const def = DEFAULT_SITE_PORTAL_CONFIG;

  return {
    general: {
      ...def.general,
      ...(r.general || {}),
      portalNoticeLink: sanitizeNavTarget(r.general?.portalNoticeLink || '', ''),
      flashNewsLimit: Math.max(1, Math.min(12, Number(r.general?.flashNewsLimit) || def.general.flashNewsLimit)),
      flashNewsRotateMs: Math.max(2000, Number(r.general?.flashNewsRotateMs) || def.general.flashNewsRotateMs),
    },
    home: {
      ...def.home,
      ...(r.home || {}),
      heroTitle: normalizeLegacyText(
        r.home?.heroTitle,
        LEGACY_HERO_TITLES,
        def.home.heroTitle
      ),
      heroDesc: normalizeLegacyText(
        r.home?.heroDesc,
        LEGACY_HERO_DESCS,
        def.home.heroDesc
      ),
      heroBgUrl: normalizeLegacyText(
        sanitizeNavTarget(r.home?.heroBgUrl || def.home.heroBgUrl, def.home.heroBgUrl),
        LEGACY_HERO_BGS,
        def.home.heroBgUrl
      ),
      heroPrimaryBtnHref: sanitizeNavTarget(
        r.home?.heroPrimaryBtnHref || def.home.heroPrimaryBtnHref,
        def.home.heroPrimaryBtnHref
      ),
      heroSecondaryBtnHref: sanitizeNavTarget(
        r.home?.heroSecondaryBtnHref || def.home.heroSecondaryBtnHref,
        def.home.heroSecondaryBtnHref
      ),
      photoArchiveUrl: sanitizeNavTarget(
        r.home?.photoArchiveUrl || def.home.photoArchiveUrl,
        def.home.photoArchiveUrl
      ),
      homePhotoSlideCount: Math.max(
        1,
        Math.min(10, Number(r.home?.homePhotoSlideCount) || def.home.homePhotoSlideCount)
      ),
      homePhotoSlideMs: Math.max(
        2000,
        Number(r.home?.homePhotoSlideMs) || def.home.homePhotoSlideMs
      ),
      homeUpcomingSpacesLimit: Math.max(
        1,
        Math.min(20, Number(r.home?.homeUpcomingSpacesLimit) || def.home.homeUpcomingSpacesLimit)
      ),
    },
    dataSources: {
      ...def.dataSources,
      ...(r.dataSources || {}),
      scheduleSheetId: (r.dataSources?.scheduleSheetId || def.dataSources.scheduleSheetId).trim() || def.dataSources.scheduleSheetId,
      extraSheetWeeks: Array.isArray(r.dataSources?.extraSheetWeeks)
        ? r.dataSources.extraSheetWeeks
        : [],
      wpPhotoApiUrl:
        sanitizePublicHttpUrl(r.dataSources?.wpPhotoApiUrl || '') || def.dataSources.wpPhotoApiUrl,
      githubRawBaseUrl:
        sanitizePublicHttpUrl(r.dataSources?.githubRawBaseUrl || '') ||
        def.dataSources.githubRawBaseUrl,
    },
    eventPortal: {
      ...def.eventPortal,
      ...(r.eventPortal || {}),
      regulationPdfUrl:
        sanitizePublicHttpUrl(r.eventPortal?.regulationPdfUrl || '') ||
        def.eventPortal.regulationPdfUrl,
      driveFolderUrl:
        sanitizePublicHttpUrl(r.eventPortal?.driveFolderUrl || '') ||
        def.eventPortal.driveFolderUrl,
      minWorkingDays: Math.max(
        0,
        Math.min(60, Number.isFinite(Number(r.eventPortal?.minWorkingDays)) ? Number(r.eventPortal?.minWorkingDays) : def.eventPortal.minWorkingDays)
      ),
      disabledLocationIds: Array.isArray(r.eventPortal?.disabledLocationIds)
        ? r.eventPortal.disabledLocationIds
        : [],
      hotlinePhone:
        (r.eventPortal?.hotlinePhone || '').trim() || def.eventPortal.hotlinePhone,
      hotlineEmail:
        (r.eventPortal?.hotlineEmail || '').trim() || def.eventPortal.hotlineEmail,
      tenDayRuleMode:
        r.eventPortal?.tenDayRuleMode === 'strict' ? 'strict' : 'advisory',
    },
    ledPortal: {
      ...def.ledPortal,
      ...(r.ledPortal || {}),
      mandatoryRules:
        Array.isArray(r.ledPortal?.mandatoryRules) && r.ledPortal.mandatoryRules.length > 0
          ? r.ledPortal.mandatoryRules
          : def.ledPortal.mandatoryRules,
      ledNotifyEmails: Array.isArray(r.ledPortal?.ledNotifyEmails)
        ? r.ledPortal.ledNotifyEmails
        : [],
    },
    photoPortal: {
      ...def.photoPortal,
      ...(r.photoPortal || {}),
      minAdvanceDays:
        typeof r.photoPortal?.minAdvanceDays === 'number' &&
        Number.isFinite(r.photoPortal.minAdvanceDays) &&
        r.photoPortal.minAdvanceDays >= 0
          ? r.photoPortal.minAdvanceDays
          : def.photoPortal.minAdvanceDays,
      mandatoryRules:
        Array.isArray(r.photoPortal?.mandatoryRules) && r.photoPortal.mandatoryRules.length > 0
          ? r.photoPortal.mandatoryRules
          : def.photoPortal.mandatoryRules,
      photoNotifyEmails: Array.isArray(r.photoPortal?.photoNotifyEmails)
        ? r.photoPortal.photoNotifyEmails
        : [],
    },
    footer: {
      ...def.footer,
      ...(r.footer || {}),
      creditText: normalizeLegacyText(
        r.footer?.creditText,
        LEGACY_CREDIT_TEXTS,
        def.footer.creditText
      ),
      links:
        Array.isArray(r.footer?.links) && r.footer.links.length > 0
          ? r.footer.links
              .map((l) => ({
                label: String(l?.label || '').trim(),
                href: sanitizeNavTarget(String(l?.href || ''), '#'),
              }))
              .filter((l) => l.label && l.href !== '#')
          : def.footer.links,
    },
    updatedAt: r.updatedAt,
    updatedBy: r.updatedBy,
  };
}

export function getCachedSitePortalConfig(): SitePortalConfig {
  if (memoryConfigCache) return memoryConfigCache.value;
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(PORTAL_CONFIG_CACHE_KEY);
      if (raw) {
        const merged = mergeSitePortalConfig(JSON.parse(raw) as Partial<SitePortalConfig>);
        memoryConfigCache = { value: merged, fetchedAt: Date.now() };
        return merged;
      }
    } catch {
      // ignore
    }
  }
  return DEFAULT_SITE_PORTAL_CONFIG;
}

export async function getSitePortalConfig(forceRefresh = false): Promise<SitePortalConfig> {
  if (
    !forceRefresh &&
    memoryConfigCache &&
    Date.now() - memoryConfigCache.fetchedAt < MEMORY_TTL_MS
  ) {
    return memoryConfigCache.value;
  }

  try {
    const db = getFirebaseDb();
    const snap = await getDoc(doc(db, PORTAL_CONFIG_COLLECTION, PORTAL_CONFIG_DOC_ID));
    if (snap.exists()) {
      const merged = mergeSitePortalConfig(snap.data() as Partial<SitePortalConfig>);
      memoryConfigCache = { value: merged, fetchedAt: Date.now() };
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(PORTAL_CONFIG_CACHE_KEY, JSON.stringify(merged));
        } catch {
          // ignore
        }
      }
      return merged;
    }
  } catch (err) {
    console.warn('[PortalConfig] Không đọc được từ Firestore, dùng cache/mặc định:', err);
  }

  return getCachedSitePortalConfig();
}

export function subscribeSitePortalConfig(
  onUpdate: (cfg: SitePortalConfig) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const db = getFirebaseDb();
  return onSnapshot(
    doc(db, PORTAL_CONFIG_COLLECTION, PORTAL_CONFIG_DOC_ID),
    (snap) => {
      const merged = snap.exists()
        ? mergeSitePortalConfig(snap.data() as Partial<SitePortalConfig>)
        : DEFAULT_SITE_PORTAL_CONFIG;
      memoryConfigCache = { value: merged, fetchedAt: Date.now() };
      try {
        window.localStorage.setItem(PORTAL_CONFIG_CACHE_KEY, JSON.stringify(merged));
      } catch {
        // ignore
      }
      onUpdate(merged);
    },
    () => {
      onUpdate(getCachedSitePortalConfig());
    }
  );
}

export async function saveSitePortalConfig(
  config: SitePortalConfig,
  updatedBy: string
): Promise<SitePortalConfig> {
  const db = getFirebaseDb();
  const normalized = mergeSitePortalConfig({
    ...config,
    updatedAt: new Date().toISOString(),
    updatedBy,
  });
  await setDoc(doc(db, PORTAL_CONFIG_COLLECTION, PORTAL_CONFIG_DOC_ID), normalized, {
    merge: true,
  });
  memoryConfigCache = { value: normalized, fetchedAt: Date.now() };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PORTAL_CONFIG_CACHE_KEY, JSON.stringify(normalized));
    } catch {
      // ignore
    }
  }
  return normalized;
}
