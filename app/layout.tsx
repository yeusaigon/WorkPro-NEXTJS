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
  title: 'ICC WorkFlow - Quản trị Tác nghiệp & Báo cáo số ICC IUH',
  description: 'Hệ thống quản trị tác nghiệp, lịch công tác và xuất báo cáo tự động chuẩn hành chính - Trung tâm Thông tin - Truyền thông (ICC), Trường ĐH Công nghiệp TP.HCM.',
  manifest: '/manifest.json',
  icons: {
    icon: '/logo.svg',
    apple: '/logo.svg',
  },
};

export const viewport: Viewport = {
  themeColor: '#1B365D',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" data-scroll-behavior="smooth" className={inter.variable} suppressHydrationWarning>
      <body className={inter.className} suppressHydrationWarning>
        <SwRegister />
        {children}
      </body>
    </html>
  );
}
