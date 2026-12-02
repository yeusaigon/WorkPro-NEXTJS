import type { User } from 'firebase/auth';

export const ADMIN_GATE_PATH = '/gate-icc/';
export const PUBLIC_HOME_PATH = '/';

/**
 * Danh sách email Google quản trị cũ được phép giữ phiên đăng nhập trong giai đoạn chuyển sang Email + Mật khẩu.
 * Tất cả tài khoản Email + Mật khẩu (provider 'password') do Admin tạo trong Firebase Console mặc định hợp lệ.
 */
export const ALLOWED_GOOGLE_ADMIN_EMAILS: readonly string[] = ['vietnam.tri@gmail.com'];

export function isAuthorizedIccUser(user: User | null | undefined): boolean {
  if (!user || user.isAnonymous) return false;

  const providerIds = user.providerData?.map((p) => p?.providerId).filter(Boolean) || [];
  if (providerIds.includes('password')) {
    return true;
  }

  const email = (user.email || '').trim().toLowerCase();
  if (
    providerIds.includes('google.com') &&
    user.emailVerified &&
    email &&
    ALLOWED_GOOGLE_ADMIN_EMAILS.includes(email)
  ) {
    return true;
  }

  return false;
}
