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

    const loginUrl = 'https://icc.iuh.edu.vn/online/login_process.php';
    const formParams = new URLSearchParams();
    formParams.append('username', username.trim());
    formParams.append('password', password);

    // 1. Gửi request đăng nhập
    const loginRes = await fetch(loginUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 WorkPro-ICC',
      },
      body: formParams.toString(),
      redirect: 'manual', // Để bắt Set-Cookie từ HTTP 302
    });

    const setCookie = loginRes.headers.get('set-cookie');
    let sessionCookie = '';
    if (setCookie) {
      const match = setCookie.match(/ICC_PLATFORM_SESSION=([^;]+)/);
      if (match) sessionCookie = `ICC_PLATFORM_SESSION=${match[1]}`;
    }

    // Nếu không lấy được cookie hoặc bị redirect lỗi
    const locationHeader = loginRes.headers.get('location') || '';
    if (locationHeader.includes('error') || loginRes.status === 401) {
      return NextResponse.json(
        { success: false, error: 'Đăng nhập không thành công. Sai mã số nhân sự hoặc mật khẩu.' },
        { status: 401 }
      );
    }

    if (!sessionCookie) {
      // Có thể cookie đã được set ở bước trước
      sessionCookie = setCookie ? setCookie.split(';')[0] : '';
    }

    // 2. Tải trang Lịch công tác
    let scheduleUrl = 'https://icc.iuh.edu.vn/online/modules/lichcongtac/';
    if (week) {
      scheduleUrl += `?week=${encodeURIComponent(week)}`;
    }

    const pageRes = await fetch(scheduleUrl, {
      headers: {
        Cookie: sessionCookie,
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 WorkPro-ICC',
      },
    });

    if (!pageRes.ok) {
      return NextResponse.json(
        { success: false, error: `Không thể tải trang lịch công tác (HTTP ${pageRes.status})` },
        { status: 502 }
      );
    }

    const html = await pageRes.text();

    // 3. Phân tích HTML bóc tách bảng lịch
    // Bóc tách các dòng <tr> có chứa thời gian và nội dung
    const events: ICCPortalEvent[] = [];
    
    // Tìm các dòng trong bảng table-responsive
    const rowMatches = html.match(/<tr[\s\S]*?<\/tr>/gi) || [];

    let currentWeekday = '';
    let currentDate = '';

    for (const rowHtml of rowMatches) {
      // Bỏ qua hàng header (th)
      if (rowHtml.includes('<th') || !rowHtml.includes('<td')) continue;

      // Trích xuất các ô <td>
      const tdMatches = [...rowHtml.matchAll(/<td[\s\S]*?>([\s\S]*?)<\/td>/gi)].map((m) =>
        m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
      );

      if (tdMatches.length < 3) continue;

      // Cấu trúc bảng theo ảnh chụp hệ thống ICC:
      // Hàng có ngày: THỜI GIAN (Thứ, ngày) | GIỜ | NỘI DUNG | ĐỊA ĐIỂM | THÀNH PHẦN | THAO TÁC
      // Hàng con (rowspan): GIỜ | NỘI DUNG | ĐỊA ĐIỂM | THÀNH PHẦN | THAO TÁC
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

      if (title && title !== 'NỘI DUNG') {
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
