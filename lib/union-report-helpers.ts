export interface UnionActivityItem {
  id: string;
  title: string;
  date: string;
  month?: number;
  category: 'sinh_hoat' | 'cham_lo' | 'phong_trao' | 'thi_dua';
  categoryLabel: string;
  notes?: string;
  cost?: number;
  status: 'done' | 'in_progress';
}

export interface UnionMember {
  id: string;
  name: string;
  gender: 'Nam' | 'Nữ';
  title: string;
  birthday: string;
  paidFee: boolean;
  phone?: string;
  email?: string;
  isPartyMember?: boolean;
}

export interface UnionReportDocxOptions {
  year: number;
  month: number;
  totalMembers: number;
  femaleMembers: number;
  docDate: string;
  signName: string;
  activities: UnionActivityItem[];
  nextMonthPlan: string[];
  notes?: string;
}

/**
 * Xây dựng chuỗi văn bản nạp vào Báo cáo tháng Mục I.5
 */
export function buildUnionReportString(activities: UnionActivityItem[]): string {
  if (!activities || activities.length === 0) return '';
  const lines = activities.map((act) => {
    const dateStr = act.date ? ` (${act.date})` : '';
    return `+ Công tác Công đoàn: ${act.title}${dateStr}`;
  });
  return lines.join('\n');
}
