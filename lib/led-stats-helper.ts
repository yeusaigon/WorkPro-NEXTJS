import {
  LED_UNIT_TYPE_LABELS,
  calcLedDurationMinutes,
  type LedUnitType,
} from './led-booking-constants';
import type { LedBookingRecord } from './led-booking-service';

export interface LedUnitTypeEfficiencyInput {
  unitType: LedUnitType;
  label: string;
  totalBookings: number;
  approvedBookings: number;
  approvedHours: number;
  sharePct: number;
}

export { calcLedDurationMinutes };

export function calcLedDurationHours(timeStart: string, timeEnd: string): number {
  return Math.round((calcLedDurationMinutes(timeStart, timeEnd) / 60) * 10) / 10;
}

export function buildLedEfficiencyBreakdowns(records: LedBookingRecord[]) {
  const unitOrder: LedUnitType[] = ['khoa_vien', 'phong_ban', 'trung_tam', 'doan_hoi', 'clb_khac'];
  const unitAgg = new Map<
    LedUnitType,
    { totalBookings: number; approvedBookings: number; approvedMinutes: number }
  >(unitOrder.map((k) => [k, { totalBookings: 0, approvedBookings: 0, approvedMinutes: 0 }]));

  const activeDaySet = new Set<string>();
  let totalApprovedMinutes = 0;
  let approvedCount = 0;
  let cancelledCount = 0;
  let rejectedCount = 0;
  let portalCount = 0;

  for (const rec of records) {
    const mins = calcLedDurationMinutes(rec.timeStart, rec.timeEnd);
    const isApproved = rec.status === 'approved';
    if (rec.source !== 'admin') portalCount += 1;
    if (isApproved) {
      approvedCount += 1;
      totalApprovedMinutes += mins;
      if (rec.date) activeDaySet.add(rec.date);
    } else if (rec.status === 'cancelled') {
      cancelledCount += 1;
    } else if (rec.status === 'rejected') {
      rejectedCount += 1;
    }

    const uKey: LedUnitType = unitAgg.has(rec.unitType) ? rec.unitType : 'clb_khac';
    const uEntry = unitAgg.get(uKey)!;
    uEntry.totalBookings += 1;
    if (isApproved) {
      uEntry.approvedBookings += 1;
      uEntry.approvedMinutes += mins;
    }
  }

  const totalHours = totalApprovedMinutes / 60;
  const unitTypeBreakdown: LedUnitTypeEfficiencyInput[] = unitOrder
    .map((uKey) => {
      const entry = unitAgg.get(uKey)!;
      const hours = Math.round((entry.approvedMinutes / 60) * 10) / 10;
      const sharePct =
        totalApprovedMinutes > 0 ? Math.round((entry.approvedMinutes / totalApprovedMinutes) * 100) : 0;
      return {
        unitType: uKey,
        label: LED_UNIT_TYPE_LABELS[uKey],
        totalBookings: entry.totalBookings,
        approvedBookings: entry.approvedBookings,
        approvedHours: hours,
        sharePct,
      };
    })
    .sort((a, b) => b.approvedHours - a.approvedHours || b.totalBookings - a.totalBookings);

  const nonCancelled = Math.max(0, records.length - cancelledCount);
  const approvalRate = records.length > 0 ? Math.round((approvedCount / records.length) * 100) : 0;
  const techPassRate =
    nonCancelled > 0 ? Math.round(((nonCancelled - rejectedCount) / nonCancelled) * 100) : 0;
  const avgHoursPerApproved =
    approvedCount > 0 ? Math.round((totalHours / approvedCount) * 10) / 10 : 0;

  return {
    unitTypeBreakdown,
    activeDays: activeDaySet.size,
    approvalRate,
    techPassRate,
    avgHoursPerApproved,
    portalCount,
  };
}
