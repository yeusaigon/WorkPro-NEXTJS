import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import './components/shared.css';
import SwRegister from './sw-register';
import AppNotificationProvider from './components/AppNotificationProvider';

const inter = Inter({
  subsets: ['latin', 'vietnamese'],
  display: 'swap',
  variable: '--font-sans',
});

export const metadata: Metadata = {
  title: 'Đăng ký Sự kiện & Truyền thông | ICC - IUH',
  description:
    'Đặt lịch mặt bằng sự kiện, phát sóng Màn hình LED Nhà H, đăng ký chụp hình sự kiện và theo dõi lịch tác nghiệp - Trung tâm Thông tin - Truyền thông (ICC), Trường Đại học Công nghiệp TP.HCM.',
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
        <AppNotificationProvider>{children}</AppNotificationProvider>
      </body>
    </html>
  );
}
