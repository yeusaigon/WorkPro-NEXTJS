import type { User } from 'firebase/auth';

export const ADMIN_GATE_PATH = '/gate-icc/';
export const SUPER_ADMIN_GATE_PATH = '/gate-icc-admin/';
export const SYSTEM_ADMIN_PATH = '/system-admin/';
export const PUBLIC_HOME_PATH = '/';

/**
 * Danh sách email Google quản trị cấp cao được phép truy cập /system-admin/ và thao tác cấu hình toàn hệ thống.
 */
export const ALLOWED_GOOGLE_ADMIN_EMAILS: readonly string[] = ['vietnam.tri@gmail.com'];

export function isSuperAdminUser(user: User | null | undefined): boolean {
  if (!user || user.isAnonymous) return false;
  const providerIds = user.providerData?.map((p) => p?.providerId).filter(Boolean) || [];
  const email = (user.email || '').trim().toLowerCase();
  return Boolean(
    providerIds.includes('google.com') &&
      user.emailVerified &&
      email &&
      ALLOWED_GOOGLE_ADMIN_EMAILS.includes(email)
  );
}

export function isAuthorizedIccUser(user: User | null | undefined): boolean {
  if (!user || user.isAnonymous) return false;

  const providerIds = user.providerData?.map((p) => p?.providerId).filter(Boolean) || [];
  if (providerIds.includes('password')) {
    return true;
  }

  return isSuperAdminUser(user);
}
