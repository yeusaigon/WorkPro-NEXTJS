export type EventSpaceCategory = 'ban_booth' | 'backdrop';

export type EventSetupFormat =
  | 'ban_12x20'
  | 'booth_3x3'
  | 'booth_lon'
  | 'backdrop'
  | 'ket_hop';

export type EventOrganizerType =
  | 'business'
  | 'internal_unit'
  | 'individual_lecturer'
  | 'school_event';

export type EventBookingStatus =
  | 'pending'
  | 'coordinating'
  | 'submitted_bgh'
  | 'approved'
  | 'completed'
  | 'rejected'
  | 'cancelled';

export type PostEventStatus = 'pending' | 'good' | 'reminder' | 'violation';

export interface EventLocationSpec {
  id: string;
  name: string;
  shortName: string;
  cluster: string;
  spaceCategory: EventSpaceCategory;
  capacityRule: string;
  maxTables?: number;
  dimensions?: string;
  legacyColumnLabel: string;
  notes?: string;
}

export interface EventTimeSlot {
  date: string; // YYYY-MM-DD
  prepStart: string; // HH:mm
  timeStart: string; // HH:mm
  timeEnd: string; // HH:mm
  teardownEnd: string; // HH:mm
}

export interface EventPersonnelItem {
  fullName: string;
  cccd: string;
  unit?: string;
  role: string;
  dutyNote?: string;
}

export interface EventEquipmentItem {
  name: string;
  unit: string;
  quantity: number;
  hasPowerOrLoad?: boolean;
}

export interface EventComplianceChecklist {
  thuNgo: boolean;
  camKetAnToan: boolean;
  danhSachNhanSu: boolean;
  yKienPhongDichVu: boolean;
  yKienPhongQuanTri: boolean;
  yKienPhongKtx: boolean;
  toTrinhBgh: boolean;
  nghiemThuMatBang: boolean;
}

export interface EventPublicSlotRecord {
  id: string;
  refCode: string;
  companyName: string;
  eventTitle: string;
  organizerType: EventOrganizerType;
  spaceCategory: EventSpaceCategory;
  setupFormat: EventSetupFormat;
  locationIds: string[];
  date: string; // First YYYY-MM-DD
  timeStart: string;
  timeEnd: string;
  prepStart: string;
  teardownEnd: string;
  timeSlots: EventTimeSlot[];
  status: EventBookingStatus;
  isHolidayBlock?: boolean;
  isRushRequest?: boolean;
  isBghOverride?: boolean;
  needsConstructionOrPower?: boolean;
  hasSamplingFood?: boolean;
  needsThreePartySign?: boolean;
  /** Lý do từ chối hoặc hủy hiển thị công khai khi doanh nghiệp tra cứu (tách biệt với adminNote nội bộ). */
  statusReason?: string;
  source: 'portal' | 'sheet_import' | 'admin';
  hasMergedConflictHint?: boolean;
  rawCellValue?: string;
  /** Token SHA-256 băm một chiều từ SĐT người đăng ký để tra cứu công khai không lộ PII. */
  lookupPhoneHashes?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface EventRegistrationRecord extends EventPublicSlotRecord {
  companyAddress: string;
  taxCode?: string;
  contactName: string;
  contactTitle?: string;
  contactPhone: string;
  contactEmail: string;
  representativeCccd?: string;
  representativeCccdDate?: string;
  representativeCccdPlace?: string;
  representativePermanentAddress?: string;
  representativeCurrentAddress?: string;
  supervisorName: string;
  supervisorCccd: string;
  supervisorPhone: string;
  programContent: string;
  areaSize: string;
  staffCount: number;
  staffMale: number;
  staffFemale: number;
  hasCommunicationPlan: boolean;
  communicationDetails?: string;
  samplingDetails?: string;
  samplingCosmetics?: boolean;
  samplingFood?: boolean;
  scanDeliveryMethod?: 'drive' | 'email';
  scanDriveUrl?: string;
  equipmentDetailsSummary?: string;
  notes?: string;
  staffList: EventPersonnelItem[];
  equipmentList: EventEquipmentItem[];
  complianceChecklist: EventComplianceChecklist;
  assignedCoordinator?: string;
  adminNote?: string;
  postEventStatus?: PostEventStatus;
  postEventNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  syncedToSchedule?: boolean;
}

export interface EventZaloContact {
  name: string;
  phone: string;
  role?: string;
}

export interface EventNotificationConfig {
  enabled: boolean;
  provider: 'emailjs';
  recipientEmails: string[];
  ledNotifyEmails?: string[];
  photoNotifyEmails?: string[];
  emailjsServiceId: string;
  emailjsTemplateStaffId: string;
  emailjsTemplateUserId: string;
  emailjsPublicKey: string;
  hotlinePhone: string;
  hotlineEmail: string;
  zaloContacts: EventZaloContact[];
  tenDayRuleMode: 'advisory' | 'strict';
  showHomeQuickLink: boolean;
  rulesSummary: string[];
  updatedAt?: string;
  updatedBy?: string;
}

export interface EventActivityLog {
  id?: string;
  action:
    | 'CREATE_REGISTRATION'
    | 'UPDATE_STATUS'
    | 'UPDATE_BOOKING'
    | 'DELETE_BOOKING'
    | 'IMPORT_SHEET'
    | 'EXPORT_DOC'
    | 'POST_EVENT_REVIEW';
  targetId: string;
  refCode?: string;
  actorName: string;
  details: string;
  timestamp: string;
}

export interface SlotConflict {
  locationId: string;
  locationName: string;
  date: string;
  timeStart: string;
  timeEnd: string;
  companyName: string;
  eventTitle: string;
  refCode: string;
  status: EventBookingStatus;
  isHolidayBlock?: boolean;
}
