import { doc, getDoc, setDoc } from 'firebase/firestore';
import { getFirebaseDb } from './firebase';
import {
  DEFAULT_EVENT_NOTIFICATION_CONFIG,
  EVENT_CONFIG_COLLECTION,
  EVENT_CONFIG_DOC_ID,
  SETUP_FORMAT_LABELS,
  STATUS_LABELS,
  formatDisplayDate,
  getLocationName,
} from './event-booking-constants';
import type {
  EventBookingStatus,
  EventNotificationConfig,
  EventRegistrationRecord,
} from './event-booking-types';
import {
  PHOTO_EVENT_CATEGORY_LABELS,
  PHOTO_STATUS_LABELS,
} from './photo-booking-constants';
import type { PhotoBookingRecord } from './photo-booking-service';

const CONFIG_LOCAL_CACHE_KEY = 'icc_event_notification_config_v1';

export async function getEventNotificationConfig(): Promise<EventNotificationConfig> {
  try {
    const db = getFirebaseDb();
    const snap = await getDoc(doc(db, EVENT_CONFIG_COLLECTION, EVENT_CONFIG_DOC_ID));
    if (snap.exists()) {
      const merged: EventNotificationConfig = {
        ...DEFAULT_EVENT_NOTIFICATION_CONFIG,
        ...(snap.data() as Partial<EventNotificationConfig>),
      };
      if (typeof window !== 'undefined') {
        localStorage.setItem(CONFIG_LOCAL_CACHE_KEY, JSON.stringify(merged));
      }
      return merged;
    }
  } catch (err) {
    console.warn('[EventConfig] Không đọc được cấu hình từ Firestore, dùng cache/mặc định:', err);
  }

  if (typeof window !== 'undefined') {
    try {
      const cached = localStorage.getItem(CONFIG_LOCAL_CACHE_KEY);
      if (cached) {
        return {
          ...DEFAULT_EVENT_NOTIFICATION_CONFIG,
          ...(JSON.parse(cached) as Partial<EventNotificationConfig>),
        };
      }
    } catch {
      // ignore
    }
  }

  return DEFAULT_EVENT_NOTIFICATION_CONFIG;
}

export async function saveEventNotificationConfig(
  config: EventNotificationConfig,
  updatedBy: string
): Promise<void> {
  const db = getFirebaseDb();
  const payload: EventNotificationConfig = {
    ...DEFAULT_EVENT_NOTIFICATION_CONFIG,
    ...config,
    provider: 'emailjs',
    updatedAt: new Date().toISOString(),
    updatedBy,
  };
  await setDoc(doc(db, EVENT_CONFIG_COLLECTION, EVENT_CONFIG_DOC_ID), payload, { merge: true });
  if (typeof window !== 'undefined') {
    localStorage.setItem(CONFIG_LOCAL_CACHE_KEY, JSON.stringify(payload));
  }
}

async function postEmailJs(
  serviceId: string,
  templateId: string,
  publicKey: string,
  templateParams: Record<string, unknown>
): Promise<boolean> {
  const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      service_id: serviceId,
      template_id: templateId,
      user_id: publicKey,
      template_params: templateParams,
    }),
  });
  return res.ok;
}

/**
 * Gửi email thông báo cho Chuyên viên ICC và Email xác nhận cho Doanh nghiệp qua EmailJS.
 */
export async function sendEventRegistrationEmails(
  record: EventRegistrationRecord,
  explicitConfig?: EventNotificationConfig
): Promise<{ staffSent: boolean; userSent: boolean; skippedReason?: string }> {
  const config = explicitConfig || (await getEventNotificationConfig());
  if (!config.enabled) {
    return { staffSent: false, userSent: false, skippedReason: 'Tính năng EmailJS đang tắt' };
  }
  if (!config.emailjsServiceId || !config.emailjsPublicKey) {
    return { staffSent: false, userSent: false, skippedReason: 'Chưa cấu hình Service ID / Public Key EmailJS' };
  }

  const locationSummary = record.locationIds.map(getLocationName).join(', ');
  const dateSummary = record.timeSlots
    .map((s) => `${formatDisplayDate(s.date)} (${s.prepStart}–${s.teardownEnd})`)
    .join('; ');
  const baseParams = {
    ref_code: record.refCode,
    company_name: record.companyName,
    event_title: record.eventTitle,
    setup_format: SETUP_FORMAT_LABELS[record.setupFormat],
    locations: locationSummary,
    schedule_summary: dateSummary,
    contact_name: record.contactName,
    contact_phone: record.contactPhone,
    contact_email: record.contactEmail,
    program_content: record.programContent,
    construction_power: record.needsConstructionOrPower ? 'Có thi công / dùng điện (cần 3 bên ký)' : 'Không',
    sampling_food: [
      record.samplingCosmetics ? 'Hóa mỹ phẩm (Công bố & Kiểm định chất lượng)' : '',
      record.samplingFood || record.hasSamplingFood ? 'Đồ ăn/thức uống (Công bố & Kiểm định ATVSTP)' : '',
    ]
      .filter(Boolean)
      .join('; ') || 'Không',
    scan_delivery:
      record.scanDeliveryMethod === 'email'
        ? 'Gửi bản scan qua Email ICC (dhcn@iuh.edu.vn)'
        : record.scanDriveUrl
        ? `Link Drive công khai: ${record.scanDriveUrl}`
        : 'Chưa gắn link Drive',
    rush_flag: record.isRushRequest ? 'Lưu ý: Nộp cận ngày (< 10 ngày làm việc)' : 'Đúng hạn quy định >= 10 ngày làm việc',
    admin_url:
      typeof window !== 'undefined' ? `${window.location.origin}/admin/business/` : '/admin/business/',
    tracking_url:
      typeof window !== 'undefined'
        ? `${window.location.origin}/su-kien/?ref=${encodeURIComponent(record.refCode)}`
        : `/su-kien/?ref=${encodeURIComponent(record.refCode)}`,
  };

  let staffSent = false;
  let userSent = false;

  if (config.emailjsTemplateStaffId && config.recipientEmails.length > 0) {
    try {
      staffSent = await postEmailJs(
        config.emailjsServiceId,
        config.emailjsTemplateStaffId,
        config.emailjsPublicKey,
        {
          ...baseParams,
          to_email: config.recipientEmails.join(', '),
          to_emails: config.recipientEmails.join(', '),
          reply_to: record.contactEmail || config.recipientEmails[0],
        }
      );
    } catch (err) {
      console.error('[EmailJS Staff] Lỗi gửi email:', err);
    }
  }

  if (config.emailjsTemplateUserId && record.contactEmail) {
    try {
      userSent = await postEmailJs(
        config.emailjsServiceId,
        config.emailjsTemplateUserId,
        config.emailjsPublicKey,
        {
          ...baseParams,
          to_email: record.contactEmail,
          to_name: record.contactName || record.companyName,
          hotline_phone: config.hotlinePhone,
          hotline_email: config.hotlineEmail,
        }
      );
    } catch (err) {
      console.error('[EmailJS User] Lỗi gửi email:', err);
    }
  }

  return { staffSent, userSent };
}

/**
 * Gửi email thông báo cho Doanh nghiệp khi cán bộ ICC cập nhật trạng thái quan trọng (Duyệt / Từ chối / Hủy).
 */
export async function sendEventStatusUpdateEmail(
  record: EventRegistrationRecord,
  nextStatus: EventBookingStatus,
  statusReason?: string,
  explicitConfig?: EventNotificationConfig
): Promise<{ sent: boolean; skippedReason?: string }> {
  const config = explicitConfig || (await getEventNotificationConfig());
  if (!config.enabled) {
    return { sent: false, skippedReason: 'Tính năng EmailJS đang tắt' };
  }
  if (!config.emailjsServiceId || !config.emailjsPublicKey || !config.emailjsTemplateUserId) {
    return { sent: false, skippedReason: 'Chưa cấu hình Template Email người đăng ký' };
  }
  if (!record.contactEmail || !record.contactEmail.includes('@')) {
    return { sent: false, skippedReason: 'Hồ sơ chưa có Email liên hệ hợp lệ' };
  }

  const locationSummary = record.locationIds.map(getLocationName).join(', ');
  const dateSummary = (record.timeSlots?.length
    ? record.timeSlots
    : [{ date: record.date, prepStart: record.prepStart, timeStart: record.timeStart, timeEnd: record.timeEnd, teardownEnd: record.teardownEnd }]
  )
    .map((s) => `${formatDisplayDate(s.date)} (${s.prepStart || s.timeStart}–${s.teardownEnd || s.timeEnd})`)
    .join('; ');

  const statusLabel = STATUS_LABELS[nextStatus] || nextStatus;
  const statusDetail = statusReason?.trim()
    ? `${statusLabel} — Ghi chú/Lý do: ${statusReason.trim()}`
    : statusLabel;

  try {
    const ok = await postEmailJs(
      config.emailjsServiceId,
      config.emailjsTemplateUserId,
      config.emailjsPublicKey,
      {
        ref_code: record.refCode,
        company_name: record.companyName,
        event_title: `[${statusLabel}] ${record.eventTitle}`,
        setup_format: SETUP_FORMAT_LABELS[record.setupFormat],
        locations: locationSummary,
        schedule_summary: dateSummary,
        contact_name: record.contactName,
        contact_phone: record.contactPhone,
        contact_email: record.contactEmail,
        program_content: statusDetail,
        construction_power: record.needsThreePartySign
          ? 'Có thi công / dùng điện (cần mang Biên bản 3 bên ký)'
          : 'Không',
        sampling_food: record.hasSamplingFood ? 'Có phát mẫu' : 'Không',
        scan_delivery: statusDetail,
        rush_flag: `Cập nhật trạng thái hồ sơ: ${statusLabel}`,
        to_email: record.contactEmail,
        to_name: record.contactName || record.companyName,
        hotline_phone: config.hotlinePhone,
        hotline_email: config.hotlineEmail,
        tracking_url:
          typeof window !== 'undefined'
            ? `${window.location.origin}/su-kien/?ref=${encodeURIComponent(record.refCode)}`
            : `/su-kien/?ref=${encodeURIComponent(record.refCode)}`,
      }
    );
    return { sent: ok, skippedReason: ok ? undefined : 'Máy chủ EmailJS từ chối gửi' };
  } catch (err) {
    console.error('[EmailJS Status Update] Lỗi gửi email:', err);
    return { sent: false, skippedReason: 'Lỗi kết nối EmailJS' };
  }
}

export async function sendTestEmailViaConfig(
  config: EventNotificationConfig,
  testRecipient: string
): Promise<{ ok: boolean; message: string }> {
  if (!config.emailjsServiceId || !config.emailjsPublicKey || !config.emailjsTemplateStaffId) {
    return {
      ok: false,
      message: 'Vui lòng nhập đủ Service ID, Template ID (Cán bộ) và Public Key trước khi gửi thử.',
    };
  }
  const target = testRecipient.trim() || config.recipientEmails[0];
  if (!target) {
    return { ok: false, message: 'Vui lòng nhập ít nhất 01 Email nhận thông báo.' };
  }

  try {
    const ok = await postEmailJs(
      config.emailjsServiceId,
      config.emailjsTemplateStaffId,
      config.emailjsPublicKey,
      {
        to_email: target,
        to_emails: target,
        ref_code: 'SK-48219',
        company_name: 'Công ty Thử nghiệm Truyền thông IUH',
        event_title: 'Kiểm thử kết nối EmailJS từ ICC WorkFlow',
        setup_format: 'Booth tiêu chuẩn (3 x 3m)',
        locations: 'Nhà H — Phía nhà A',
        schedule_summary: '08:00 - 17:00',
        contact_name: 'Phan Minh Trí',
        contact_phone: '02838940390',
        contact_email: target,
        program_content: 'Đây là email kiểm thử tự động từ cấu hình EmailJS trong WorkPro-NEXTJS.',
      }
    );
    return ok
      ? { ok: true, message: `Đã gửi email kiểm thử tới ${target} thành công.` }
      : { ok: false, message: 'EmailJS trả về lỗi HTTP. Kiểm tra lại Service ID / Template ID / Public Key.' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Lỗi kết nối EmailJS.',
    };
  }
}

/**
 * Gửi email thông báo cho Chuyên viên ICC & người đăng ký khi có lịch chụp hình mới / cập nhật trạng thái.
 */
export async function sendPhotoBookingEmails(
  record: PhotoBookingRecord,
  notifyEmails?: string[],
  explicitConfig?: EventNotificationConfig
): Promise<{ staffSent: boolean; userSent: boolean; skippedReason?: string }> {
  const config = explicitConfig || (await getEventNotificationConfig());
  if (!config.enabled) {
    return { staffSent: false, userSent: false, skippedReason: 'Tính năng EmailJS đang tắt' };
  }
  if (!config.emailjsServiceId || !config.emailjsPublicKey) {
    return { staffSent: false, userSent: false, skippedReason: 'Chưa cấu hình EmailJS' };
  }

  const baseParams = {
    ref_code: record.refCode,
    company_name: record.unitName,
    event_title: `[Chụp hình] ${record.eventTitle}`,
    setup_format: PHOTO_EVENT_CATEGORY_LABELS[record.eventCategory] || 'Chụp hình sự kiện',
    locations: record.location,
    schedule_summary: `${formatDisplayDate(record.date)} (${record.timeStart}–${record.timeEnd})`,
    contact_name: record.requesterName,
    contact_phone: record.requesterPhone,
    contact_email: record.requesterEmail,
    program_content: record.notes || 'Đăng ký hỗ trợ chụp hình sự kiện trực tuyến',
    construction_power: 'Không',
    sampling_food: 'Không',
    scan_delivery: 'Đăng ký trực tuyến (không cần giấy tờ)',
    rush_flag: record.expectedGuests ? `Quy mô dự kiến: ${record.expectedGuests}` : 'Tiêu chuẩn',
    hotline_phone: config.hotlinePhone,
    hotline_email: config.hotlineEmail,
    tracking_url:
      typeof window !== 'undefined'
        ? `${window.location.origin}/chup-hinh/?ref=${encodeURIComponent(record.refCode)}`
        : `/chup-hinh/?ref=${encodeURIComponent(record.refCode)}`,
  };

  let staffSent = false;
  let userSent = false;
  const targets =
    notifyEmails && notifyEmails.length > 0
      ? notifyEmails
      : config.photoNotifyEmails && config.photoNotifyEmails.length > 0
      ? config.photoNotifyEmails
      : config.recipientEmails;

  if (config.emailjsTemplateStaffId && targets.length > 0) {
    try {
      staffSent = await postEmailJs(
        config.emailjsServiceId,
        config.emailjsTemplateStaffId,
        config.emailjsPublicKey,
        {
          ...baseParams,
          to_email: targets[0],
          to_emails: targets.join(', '),
          admin_url:
            typeof window !== 'undefined'
              ? `${window.location.origin}/admin/photo-booking/?ref=${encodeURIComponent(record.refCode)}`
              : `/admin/photo-booking/?ref=${encodeURIComponent(record.refCode)}`,
        }
      );
    } catch {
      // ignore
    }
  }

  if (config.emailjsTemplateUserId && record.requesterEmail && record.requesterEmail.includes('@')) {
    try {
      userSent = await postEmailJs(
        config.emailjsServiceId,
        config.emailjsTemplateUserId,
        config.emailjsPublicKey,
        {
          ...baseParams,
          to_email: record.requesterEmail,
          to_name: record.requesterName || record.unitName,
        }
      );
    } catch {
      // ignore
    }
  }

  return { staffSent, userSent };
}

export async function sendPhotoStatusUpdateEmail(
  record: PhotoBookingRecord,
  explicitConfig?: EventNotificationConfig
): Promise<{ sent: boolean; skippedReason?: string }> {
  const config = explicitConfig || (await getEventNotificationConfig());
  if (!config.enabled) {
    return { sent: false, skippedReason: 'Tính năng EmailJS đang tắt' };
  }
  if (!config.emailjsServiceId || !config.emailjsPublicKey || !config.emailjsTemplateUserId) {
    return { sent: false, skippedReason: 'Chưa cấu hình Template Email người đăng ký' };
  }
  if (!record.requesterEmail || !record.requesterEmail.includes('@')) {
    return { sent: false, skippedReason: 'Hồ sơ chưa có Email liên hệ hợp lệ' };
  }

  const statusLabel = PHOTO_STATUS_LABELS[record.status] || record.status;
  const details: string[] = [statusLabel];
  if (record.assignedPhotographer) {
    details.push(`Phụ trách chụp: ${record.assignedPhotographer}`);
  }
  if (record.albumUrl) {
    details.push(`Link Album ảnh: ${record.albumUrl}`);
  }
  if (record.statusReason?.trim()) {
    details.push(`Ghi chú: ${record.statusReason.trim()}`);
  }
  const summaryText = details.join(' — ');

  try {
    const ok = await postEmailJs(
      config.emailjsServiceId,
      config.emailjsTemplateUserId,
      config.emailjsPublicKey,
      {
        ref_code: record.refCode,
        company_name: record.unitName,
        event_title: `[${statusLabel}] ${record.eventTitle}`,
        setup_format: PHOTO_EVENT_CATEGORY_LABELS[record.eventCategory] || 'Chụp hình sự kiện',
        locations: record.location,
        schedule_summary: `${formatDisplayDate(record.date)} (${record.timeStart}–${record.timeEnd})`,
        contact_name: record.requesterName,
        contact_phone: record.requesterPhone,
        contact_email: record.requesterEmail,
        program_content: summaryText,
        construction_power: 'Không',
        sampling_food: 'Không',
        scan_delivery: record.albumUrl || summaryText,
        rush_flag: `Trạng thái lịch chụp: ${statusLabel}`,
        to_email: record.requesterEmail,
        to_name: record.requesterName || record.unitName,
        hotline_phone: config.hotlinePhone,
        hotline_email: config.hotlineEmail,
        tracking_url:
          typeof window !== 'undefined'
            ? `${window.location.origin}/chup-hinh/?ref=${encodeURIComponent(record.refCode)}`
            : `/chup-hinh/?ref=${encodeURIComponent(record.refCode)}`,
      }
    );
    return { sent: ok, skippedReason: ok ? undefined : 'Máy chủ EmailJS từ chối gửi' };
  } catch {
    return { sent: false, skippedReason: 'Lỗi kết nối EmailJS' };
  }
}
