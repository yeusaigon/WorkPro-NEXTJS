'use client';

import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import Script from 'next/script';
import MathCaptcha, { type MathCaptchaRef } from './MathCaptcha';

export type TurnstileBookingAction = 'event_booking' | 'led_booking' | 'photo_booking';

type TurnstileWidgetId = string;
type TurnstileApi = {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      theme?: 'light' | 'dark' | 'auto';
      language?: string;
      callback: (token: string) => void;
      'expired-callback'?: () => void;
      'error-callback'?: () => void;
    }
  ) => TurnstileWidgetId;
  reset: (widgetId: TurnstileWidgetId) => void;
  remove?: (widgetId: TurnstileWidgetId) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export interface TurnstileWidgetRef {
  validate: () => boolean;
  getToken: () => string;
  refresh: () => void;
}

interface TurnstileWidgetProps {
  action: TurnstileBookingAction;
  onTokenChange?: (token: string) => void;
}

const TURNSTILE_SITEKEY = (process.env.NEXT_PUBLIC_TURNSTILE_SITEKEY || '').trim();

export async function verifyTurnstileBeforeSubmit(
  token: string,
  action: TurnstileBookingAction
): Promise<void> {
  if (!TURNSTILE_SITEKEY) {
    return;
  }
  if (!token || token.length > 2048) {
    throw new Error('Vui lòng hoàn tất xác thực bảo mật Cloudflare Turnstile trước khi gửi.');
  }

  let res: Response;
  try {
    res = await fetch('/api/verify-turnstile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, action }),
    });
  } catch {
    throw new Error('Không thể kết nối máy chủ xác thực bảo mật. Vui lòng thử lại.');
  }

  // Cho phép kiểm thử trên localhost dev khi chạy `next dev` (chưa gắn Cloudflare Pages Functions -> 404)
  if (
    res.status === 404 &&
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  ) {
    return;
  }

  let data: { ok?: boolean; error?: string } | null = null;
  try {
    data = (await res.json()) as { ok?: boolean; error?: string };
  } catch {
    data = null;
  }

  if (!res.ok || data?.ok !== true) {
    throw new Error(
      data?.error || 'Xác thực chống gửi tự động không hợp lệ hoặc đã hết hạn. Vui lòng xác nhận lại.'
    );
  }
}

const TurnstileWidget = forwardRef<TurnstileWidgetRef, TurnstileWidgetProps>(
  ({ action, onTokenChange }, ref) => {
    const mathFallbackRef = useRef<MathCaptchaRef>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const widgetIdRef = useRef<TurnstileWidgetId | null>(null);

    const [token, setToken] = useState('');
    const [tried, setTried] = useState(false);
    const [scriptError, setScriptError] = useState(false);

    const updateToken = useCallback(
      (next: string) => {
        setToken(next);
        onTokenChange?.(next);
      },
      [onTokenChange]
    );

    const renderWidget = useCallback(() => {
      if (!TURNSTILE_SITEKEY || !containerRef.current || !window.turnstile) return;
      if (widgetIdRef.current !== null) return;
      try {
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: TURNSTILE_SITEKEY,
          action,
          theme: 'light',
          language: 'vi',
          callback: (issuedToken: string) => {
            setTried(false);
            setScriptError(false);
            updateToken(issuedToken);
          },
          'expired-callback': () => {
            updateToken('');
          },
          'error-callback': () => {
            updateToken('');
          },
        });
      } catch {
        setScriptError(true);
      }
    }, [action, updateToken]);

    useEffect(() => {
      if (typeof window !== 'undefined' && window.turnstile) {
        renderWidget();
      }
      return () => {
        if (widgetIdRef.current !== null && typeof window !== 'undefined' && window.turnstile?.remove) {
          try {
            window.turnstile.remove(widgetIdRef.current);
          } catch {
            // ignore
          }
          widgetIdRef.current = null;
        }
      };
    }, [renderWidget]);

    useImperativeHandle(ref, () => ({
      validate: () => {
        if (!TURNSTILE_SITEKEY) {
          return mathFallbackRef.current?.validate() ?? true;
        }
        setTried(true);
        return Boolean(token);
      },
      getToken: () => token,
      refresh: () => {
        if (!TURNSTILE_SITEKEY) {
          mathFallbackRef.current?.refresh();
          return;
        }
        setTried(false);
        updateToken('');
        if (widgetIdRef.current !== null && typeof window !== 'undefined' && window.turnstile) {
          try {
            window.turnstile.reset(widgetIdRef.current);
          } catch {
            // ignore
          }
        }
      },
    }));

    if (!TURNSTILE_SITEKEY) {
      return <MathCaptcha ref={mathFallbackRef} />;
    }

    return (
      <div className="ev-captcha-box">
        <Script
          src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
          strategy="afterInteractive"
          onReady={renderWidget}
          onError={() => setScriptError(true)}
        />
        <div className="ev-captcha-head">
          <span className="ev-label">
            Xác thực bảo mật chống gửi tự động <span className="ev-req">*</span>
          </span>
          <button
            type="button"
            className="ev-link-btn"
            onClick={() => {
              setTried(false);
              updateToken('');
              if (widgetIdRef.current !== null && typeof window !== 'undefined' && window.turnstile) {
                try {
                  window.turnstile.reset(widgetIdRef.current);
                } catch {
                  // ignore
                }
              } else {
                renderWidget();
              }
            }}
          >
            Làm mới
          </button>
        </div>
        <div ref={containerRef} style={{ minHeight: 65 }} />
        {scriptError && (
          <p className="ev-field-error">
            Không thể tải tiện ích xác thực Cloudflare Turnstile. Vui lòng tắt trình chặn quảng cáo và tải lại trang.
          </p>
        )}
        {tried && !token && !scriptError && (
          <p className="ev-field-error">
            Vui lòng chờ hoặc tích vào ô xác thực Cloudflare Turnstile trước khi gửi.
          </p>
        )}
      </div>
    );
  }
);

TurnstileWidget.displayName = 'TurnstileWidget';

export default TurnstileWidget;
