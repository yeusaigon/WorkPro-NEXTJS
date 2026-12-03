'use client';

import React from 'react';
import Link from 'next/link';
import { PUBLIC_HOME_PATH } from '@/lib/admin-auth-guard';

export function extractFirebaseErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = (err as { code?: unknown }).code;
    if (typeof code === 'string') return code;
  }
  return '';
}

export function mapFirebaseAuthError(code: string): string {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'Email hoặc mật khẩu chưa chính xác. Vui lòng kiểm tra lại.';
    case 'auth/invalid-email':
      return 'Định dạng địa chỉ email không hợp lệ.';
    case 'auth/user-disabled':
      return 'Tài khoản này đã bị tạm khóa. Vui lòng liên hệ Quản trị viên ICC.';
    case 'auth/too-many-requests':
      return 'Đã thử đăng nhập sai quá nhiều lần. Vui lòng đợi ít phút hoặc liên hệ Quản trị viên ICC.';
    case 'auth/operation-not-allowed':
      return 'Phương thức đăng nhập chưa được kích hoạt trên Firebase Console.';
    case 'auth/network-request-failed':
      return 'Lỗi kết nối mạng. Vui lòng kiểm tra đường truyền và thử lại.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return '';
    default:
      return 'Không thể xác thực lúc này. Vui lòng thử lại sau.';
  }
}

export function IconShield() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

export function IconArrowLeft() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m12 19-7-7 7-7" />
      <path d="M19 12H5" />
    </svg>
  );
}

export function IconArrowRight() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}

export function IconMail() {
  return (
    <svg className="gate-input-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="20" height="16" x="2" y="4" rx="2" />
      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
    </svg>
  );
}

export function IconLock() {
  return (
    <svg className="gate-input-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

export function IconEye({ off }: { off?: boolean }) {
  if (off) {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
        <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
        <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
        <line x1="2" x2="22" y1="2" y2="22" />
      </svg>
    );
  }
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function IconKey() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="7.5" cy="15.5" r="5.5" />
      <path d="m21 2-9.6 9.6" />
      <path d="m15.5 7.5 3 3L22 7l-3-3" />
    </svg>
  );
}

export function IconAlert() {
  return (
    <svg className="shrink-0" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginTop: 2 }} aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" x2="12" y1="8" y2="12" />
      <line x1="12" x2="12.01" y1="16" y2="16" />
    </svg>
  );
}

interface IccGateShellProps {
  checkingSession: boolean;
  badgeText: string;
  title: string;
  subtitle: string;
  errorMsg?: string;
  headingId?: string;
  children: React.ReactNode;
}

export default function IccGateShell({
  checkingSession,
  badgeText,
  title,
  subtitle,
  errorMsg,
  headingId = 'gate-heading',
  children,
}: IccGateShellProps) {
  if (checkingSession) {
    return (
      <main className="gate-shell">
        <div className="gate-loading-card">
          <div className="gate-spinner" aria-hidden="true" />
          <p className="gate-loading-text">Đang kiểm tra phiên làm việc ICC...</p>
        </div>
        <style jsx>{`
          .gate-shell {
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 24px;
            background:
              radial-gradient(circle at 18% 15%, rgba(66, 114, 232, 0.45) 0%, transparent 45%),
              radial-gradient(circle at 82% 85%, rgba(253, 185, 36, 0.18) 0%, transparent 42%),
              linear-gradient(155deg, #21409a 0%, #162c6e 52%, #0f2156 100%);
            font-family: var(--font-display, -apple-system, BlinkMacSystemFont, sans-serif);
          }
          .gate-loading-card {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 14px;
            background: rgba(255, 255, 255, 0.88);
            backdrop-filter: blur(22px) saturate(180%);
            -webkit-backdrop-filter: blur(22px) saturate(180%);
            border: 1px solid rgba(255, 255, 255, 0.78);
            border-radius: 12px;
            padding: 28px 36px;
            box-shadow:
              inset 0 1px 0 rgba(255, 255, 255, 0.9),
              0 20px 48px rgba(10, 22, 58, 0.36);
          }
          .gate-spinner {
            width: 30px;
            height: 30px;
            border: 3px solid #dbeafe;
            border-top-color: #21409a;
            border-radius: 999px;
            animation: spin 0.75s linear infinite;
          }
          .gate-loading-text {
            margin: 0;
            font-size: 14px;
            color: #475569;
            font-weight: 500;
          }
          @keyframes spin {
            to {
              transform: rotate(360deg);
            }
          }
        `}</style>
      </main>
    );
  }

  return (
    <main className="gate-shell">
      <div className="gate-container">
        <Link
          href={PUBLIC_HOME_PATH}
          className="inline-flex items-center gap-1.5 self-start rounded-md border border-white/25 bg-white/10 px-3 py-1.5 text-[13px] font-semibold text-white/95 backdrop-blur-md transition hover:bg-white/20 hover:text-white"
        >
          <IconArrowLeft />
          <span>Về trang chủ</span>
        </Link>

        <section className="gate-card" aria-labelledby={headingId}>
          <div className="gate-brand">
            <div className="gate-logo-box">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/iuh-logo.svg" alt="IUH" className="gate-logo-img" />
            </div>
            <div className="gate-brand-text">
              <div className="gate-badge">
                <IconShield />
                <span>{badgeText}</span>
              </div>
              <h1 id={headingId} className="gate-title">
                {title}
              </h1>
              <p className="gate-subtitle">{subtitle}</p>
            </div>
          </div>

          {errorMsg && (
            <div className="gate-alert gate-alert-error" role="alert">
              <IconAlert />
              <span>{errorMsg}</span>
            </div>
          )}

          {children}
        </section>
      </div>

      <style jsx global>{`
        .gate-shell {
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 24px 16px;
          background:
            radial-gradient(circle at 18% 15%, rgba(66, 114, 232, 0.45) 0%, transparent 45%),
            radial-gradient(circle at 82% 85%, rgba(253, 185, 36, 0.18) 0%, transparent 42%),
            linear-gradient(155deg, #21409a 0%, #162c6e 52%, #0f2156 100%);
          font-family: var(--font-display, -apple-system, BlinkMacSystemFont, sans-serif);
          color: #0f172a;
        }
        .gate-container {
          width: 100%;
          max-width: 440px;
          display: flex;
          flex-direction: column;
          gap: 14px;
        }
        .gate-card {
          background: rgba(255, 255, 255, 0.88);
          backdrop-filter: var(--glass-blur-lg, blur(22px) saturate(180%));
          -webkit-backdrop-filter: var(--glass-blur-lg, blur(22px) saturate(180%));
          border: 1px solid rgba(255, 255, 255, 0.78);
          border-top: 4px solid #fdb924;
          border-radius: 12px;
          padding: 28px 26px 24px;
          box-shadow:
            var(--glass-specular-top, inset 0 1px 0 rgba(255, 255, 255, 0.9)),
            0 24px 56px rgba(10, 22, 58, 0.42);
        }
        .gate-brand {
          display: flex;
          align-items: center;
          gap: 14px;
          margin-bottom: 22px;
        }
        .gate-logo-box {
          width: 50px;
          height: 50px;
          border-radius: 8px;
          background: #eef2ff;
          border: 1px solid #dbeafe;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          padding: 8px;
        }
        .gate-logo-img {
          width: 100%;
          height: 100%;
          object-fit: contain;
        }
        .gate-brand-text {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .gate-badge {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font-size: 10.5px;
          font-weight: 700;
          letter-spacing: 0.05em;
          color: #21409a;
        }
        .gate-title {
          margin: 0;
          font-family: var(--font-display, var(--font-sans, sans-serif));
          font-size: 20px;
          font-weight: 700;
          letter-spacing: -0.01em;
          color: #0f172a;
          line-height: 1.2;
        }
        .gate-subtitle {
          margin: 0;
          font-size: 12.5px;
          color: #64748b;
          font-weight: 500;
        }
        .gate-alert {
          display: flex;
          align-items: flex-start;
          gap: 9px;
          padding: 10px 12px;
          border-radius: 8px;
          font-size: 13px;
          line-height: 1.45;
          margin-bottom: 18px;
        }
        .gate-alert-error {
          background: #fef2f2;
          border: 1px solid #fecaca;
          color: #b91c1c;
        }
        .gate-form {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .gate-field {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .gate-label {
          font-size: 13px;
          font-weight: 600;
          color: #334155;
        }
        .gate-input-wrap {
          position: relative;
          display: flex;
          align-items: center;
        }
        .gate-input-icon {
          position: absolute;
          left: 13px;
          color: #94a3b8;
          pointer-events: none;
        }
        .gate-input {
          width: 100%;
          height: 42px;
          padding: 0 12px 0 40px;
          border-radius: 6px;
          border: 1px solid #cbd5e1;
          background: #f8fafc;
          font-size: 14px;
          color: #0f172a;
          outline: none;
          transition: border-color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease;
        }
        .gate-input-password {
          padding-right: 42px;
        }
        .gate-input:focus {
          background: #ffffff;
          border-color: #21409a;
          box-shadow: 0 0 0 3px rgba(33, 64, 154, 0.12);
        }
        .gate-eye-btn {
          position: absolute;
          right: 8px;
          width: 30px;
          height: 30px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border: none;
          background: transparent;
          color: #64748b;
          border-radius: 6px;
          cursor: pointer;
        }
        .gate-eye-btn:hover {
          background: #e2e8f0;
          color: #0f172a;
        }
        .gate-submit-btn {
          margin-top: 4px;
          height: 44px;
          width: 100%;
          border: none;
          border-radius: 6px;
          background: #21409a;
          color: #ffffff;
          font-family: var(--font-display, var(--font-sans, sans-serif));
          font-size: 14.5px;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          cursor: pointer;
          transition: background-color 0.15s ease, opacity 0.15s ease;
        }
        .gate-submit-btn:hover:not(:disabled) {
          background: #162c6e;
        }
        .gate-submit-btn:disabled {
          opacity: 0.65;
          cursor: not-allowed;
        }
        .gate-footnote {
          margin: 18px 0 0;
          padding-top: 14px;
          border-top: 1px dashed rgba(148, 163, 184, 0.45);
          font-size: 11.5px;
          line-height: 1.5;
          color: #475569;
          text-align: center;
        }
        @media (max-width: 480px) {
          .gate-card {
            padding: 24px 18px 20px;
            border-radius: 12px;
          }
        }
      `}</style>
    </main>
  );
}
