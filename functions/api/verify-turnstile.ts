interface Env {
  TURNSTILE_SECRET?: string;
  TURNSTILE_HOSTNAMES?: string;
  CF_PAGES_BRANCH?: string;
}

interface PagesFunctionContext {
  request: Request;
  env: Env;
}

interface VerifyRequestBody {
  token?: unknown;
  action?: unknown;
}

interface SiteverifyResult {
  success?: boolean;
  action?: string;
  hostname?: string;
  'error-codes'?: string[];
}

const ALLOWED_ACTIONS = new Set(['event_booking', 'led_booking', 'photo_booking']);

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function isAllowedHostname(hostname: unknown, env: Env): boolean {
  if (typeof hostname !== 'string' || !hostname) return false;
  const clean = hostname.trim().toLowerCase();
  if (!clean || clean === 'localhost' || clean === '127.0.0.1') {
    return false;
  }

  const allowed = new Set(
    (env.TURNSTILE_HOSTNAMES ?? '')
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter((item) => item && item !== 'localhost' && item !== '127.0.0.1')
  );

  if (allowed.has(clean)) {
    return true;
  }

  // Cho phép preview deployments trên Cloudflare Pages nhánh không phải main
  const branch = (env.CF_PAGES_BRANCH ?? '').trim();
  if (branch && branch !== 'main' && clean.endsWith('.workpro-nextjs.pages.dev')) {
    return true;
  }

  return false;
}

export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  const { request, env } = context;

  const secret = (env.TURNSTILE_SECRET ?? '').trim();
  if (!secret || !(env.TURNSTILE_HOSTNAMES ?? '').trim()) {
    return jsonResponse({ ok: false, error: 'Turnstile chưa được cấu hình đầy đủ trên máy chủ.' }, 503);
  }

  let body: VerifyRequestBody;
  try {
    body = (await request.json()) as VerifyRequestBody;
  } catch {
    return jsonResponse({ ok: false, error: 'Dữ liệu yêu cầu không hợp lệ.' }, 400);
  }

  const token = body.token;
  const action = body.action;

  if (
    typeof token !== 'string' ||
    token.length === 0 ||
    token.length > 2048 ||
    typeof action !== 'string' ||
    !ALLOWED_ACTIONS.has(action)
  ) {
    return jsonResponse({ ok: false, error: 'Mã xác thực bảo mật không hợp lệ.' }, 403);
  }

  const remoteip = request.headers.get('CF-Connecting-IP') ?? undefined;

  let result: SiteverifyResult;
  try {
    const verifyRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams({
        secret,
        response: token,
        ...(remoteip ? { remoteip } : {}),
      }),
    });

    if (!verifyRes.ok) {
      return jsonResponse({ ok: false, error: 'Không thể kết nối máy chủ xác thực.' }, 403);
    }

    result = (await verifyRes.json()) as SiteverifyResult;
  } catch {
    return jsonResponse({ ok: false, error: 'Xác thực chống spam quá thời gian hoặc bị gián đoạn.' }, 403);
  }

  if (
    result.success !== true ||
    result.action !== action ||
    !isAllowedHostname(result.hostname, env)
  ) {
    return jsonResponse({ ok: false, error: 'Xác thực chống spam Turnstile không hợp lệ hoặc đã hết hạn.' }, 403);
  }

  return jsonResponse({ ok: true, action: result.action, hostname: result.hostname }, 200);
}
