import { NextRequest, NextResponse } from 'next/server';

export interface ICCPortalEvent {
  id: string;
  date: string;
  weekday: string;
  time: string;
  title: string;
  location: string;
  assignee: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { username, password, week } = body;

    if (!username || !password) {
      return NextResponse.json(
        { success: false, error: 'Vui lòng cung cấp mã số nhân sự và mật khẩu ICC.' },
        { status: 400 }
      );
    }

    const initialUrl = 'https://icc.iuh.edu.vn/online/login.php';
    const loginUrl = 'https://icc.iuh.edu.vn/online/login_process.php';

    // 1. Bước 1: Khởi tạo phiên làm việc ban đầu từ trang login.php
    let initialCookie = '';
    try {
      const initRes = await fetch(initialUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
      });

      const rawInitCookies = typeof (initRes.headers as any).getSetCookie === 'function'
        ? (initRes.headers as any).getSetCookie()
        : [initRes.headers.get('set-cookie')].filter(Boolean);

      for (const c of rawInitCookies) {
        const m = c.match(/ICC_PLATFORM_SESSION=([^;]+)/);
        if (m) {
          initialCookie = `ICC_PLATFORM_SESSION=${m[1]}`;
          break;
        }
      }
    } catch (e) {
      console.warn('[API /api/sync-icc-portal] Lỗi khởi tạo cookie ban đầu:', e);
    }

    // 2. Bước 2: Gửi request đăng nhập kèm cookie phiên
    const formParams = new URLSearchParams();
    formParams.append('username', username.trim());
    formParams.append('password', password);

    const loginRes = await fetch(loginUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': initialUrl,
        'Origin': 'https://icc.iuh.edu.vn',
        ...(initialCookie ? { 'Cookie': initialCookie } : {}),
      },
      body: formParams.toString(),
      redirect: 'manual', // Để bắt Set-Cookie từ HTTP 302
    });

    const locationHeader = loginRes.headers.get('location') || '';

    // Kiểm tra nếu sai mật khẩu
    if (locationHeader.includes('error') || loginRes.status === 401) {
      return NextResponse.json(
        { success: false, error: 'Đăng nhập không thành công. Sai mã số nhân sự hoặc mật khẩu.' },
        { status: 401 }
      );
    }

    // Lấy cookie sau khi đăng nhập
    let sessionCookie = initialCookie;
    const rawSetCookies = typeof (loginRes.headers as any).getSetCookie === 'function'
      ? (loginRes.headers as any).getSetCookie()
      : [loginRes.headers.get('set-cookie')].filter(Boolean);

    for (const cookieStr of rawSetCookies) {
      const match = cookieStr.match(/ICC_PLATFORM_SESSION=([^;]+)/);
      if (match) {
        sessionCookie = `ICC_PLATFORM_SESSION=${match[1]}`;
        break;
      }
    }

    // 3. Bước 3: Tải trang Lịch công tác
    let scheduleUrl = 'https://icc.iuh.edu.vn/online/modules/lichcongtac/';
    if (week) {
      scheduleUrl += `?week=${encodeURIComponent(week)}`;
    }

    const pageRes = await fetch(scheduleUrl, {
      headers: {
        'Cookie': sessionCookie,
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': 'https://icc.iuh.edu.vn/online/index.php',
      },
      redirect: 'manual',
    });

    // Kiểm tra nếu bị máy chủ chuyển hướng ngược về login.php
    const pageLocation = pageRes.headers.get('location') || '';
    if (pageRes.status === 302 && pageLocation.includes('login.php')) {
      return NextResponse.json(
        {
          success: false,
          error: 'Máy chủ ICC bảo vệ phiên bằng LiteSpeed Session Guard (yêu cầu xác thực trực tiếp trên trình duyệt). Bạn hãy dùng tính năng "Bookmarklet" hoặc "Dán lịch nhanh" để trích xuất trực tiếp 100% thành công!',
        },
        { status: 403 }
      );
    }

    const html = await pageRes.text();

    // 4. Bước 4: Phân tích HTML bóc tách bảng lịch
    const events: ICCPortalEvent[] = [];
    const rowMatches = html.match(/<tr[\s\S]*?<\/tr>/gi) || [];

    let currentWeekday = '';
    let currentDate = '';

    for (const rowHtml of rowMatches) {
      if (rowHtml.includes('<th') || !rowHtml.includes('<td')) continue;

      const tdMatches = [...rowHtml.matchAll(/<td[\s\S]*?>([\s\S]*?)<\/td>/gi)].map((m) =>
        m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
      );

      if (tdMatches.length < 3) continue;

      let time = '';
      let title = '';
      let location = '';
      let assignee = '';

      const firstCell = tdMatches[0] || '';
      const dateMatch = firstCell.match(/(\d{1,2}\/\d{1,2}\/\d{4})/);

      if (dateMatch) {
        currentDate = dateMatch[1];
        const dayMatch = firstCell.match(/(Thứ\s*[^\(\n\+]+|CN|Chủ\s*nhật)/i);
        if (dayMatch) {
          currentWeekday = dayMatch[1].trim();
        }

        time = tdMatches[1] || '';
        title = tdMatches[2] || '';
        location = (tdMatches[3] || '').replace(/\(null\)/gi, '').trim();
        assignee = tdMatches[4] || '';
      } else {
        time = firstCell;
        title = tdMatches[1] || '';
        location = (tdMatches[2] || '').replace(/\(null\)/gi, '').trim();
        assignee = tdMatches[3] || '';
      }

      if (title && title !== 'NỘI DUNG' && title !== '---') {
        const id = `icc_portal_${currentDate.replace(/\//g, '-')}_${time || 'allday'}_${Math.abs(
          title.split('').reduce((acc, c) => (acc * 31 + c.charCodeAt(0)) | 0, 0)
        )}`;

        events.push({
          id,
          date: currentDate,
          weekday: currentWeekday,
          time,
          title,
          location,
          assignee,
        });
      }
    }

    if (events.length === 0) {
      return NextResponse.json({
        success: false,
        error: 'Đăng nhập thành công nhưng bảng lịch chưa có dữ liệu hoặc được nạp động bằng JavaScript. Bạn hãy dùng tính năng "Bookmarklet" hoặc "Dán lịch nhanh" để trích xuất ngay!',
      });
    }

    return NextResponse.json({
      success: true,
      count: events.length,
      events,
    });
  } catch (err: any) {
    console.error('[API /api/sync-icc-portal] Error:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Lỗi khi đồng bộ từ ICC Online.' },
      { status: 500 }
    );
  }
}

