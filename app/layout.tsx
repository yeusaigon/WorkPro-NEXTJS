import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import './components/shared.css';
import SwRegister from './sw-register';

const inter = Inter({
  subsets: ['latin', 'vietnamese'],
  display: 'swap',
  variable: '--font-sans',
});

export const metadata: Metadata = {
  title: 'Trạm Truyền thông & Điều phối Sự kiện IUH',
  description:
    'Tra cứu lịch mặt bằng sự kiện, tiếp nhận hồ sơ phối hợp doanh nghiệp (QĐ 919/QĐ-ĐHCN) và kết nối thư viện hình ảnh - Trung tâm Thông tin - Truyền thông (ICC), Trường Đại học Công nghiệp TP.HCM.',
  manifest: '/manifest.json',
  icons: {
    icon: '/logo.svg',
    apple: '/logo.svg',
  },
};

export const viewport: Viewport = {
  themeColor: '#21409A',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" data-scroll-behavior="smooth" className={inter.variable} suppressHydrationWarning>
      <body suppressHydrationWarning>
        <SwRegister />
        {children}
      </body>
    </html>
  );
}
