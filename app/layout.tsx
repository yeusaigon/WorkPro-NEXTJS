import type { Metadata, Viewport } from 'next';
import { Bai_Jamjuree, Inter } from 'next/font/google';
import './globals.css';
import './components/shared.css';
import SwRegister from './sw-register';

const inter = Inter({
  subsets: ['latin', 'vietnamese'],
  display: 'swap',
  variable: '--font-sans',
});

const baiJamjuree = Bai_Jamjuree({
  subsets: ['latin', 'vietnamese'],
  weight: ['500', '600', '700'],
  display: 'swap',
  variable: '--font-display',
});

export const metadata: Metadata = {
  title: 'ICC IUH Portal 2027 - Cổng Điều phối Sự kiện & Truyền thông Số',
  description:
    'Cổng dịch vụ tra cứu mặt bằng sự kiện, tiếp nhận hồ sơ doanh nghiệp và tài nguyên truyền thông số - Trung tâm Thông tin - Truyền thông (ICC), Trường Đại học Công nghiệp Thành phố Hồ Chí Minh (IUH).',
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
    <html
      lang="vi"
      data-scroll-behavior="smooth"
      className={`${inter.variable} ${baiJamjuree.variable}`}
      suppressHydrationWarning
    >
      <body className={inter.className} suppressHydrationWarning>
        <SwRegister />
        {children}
      </body>
    </html>
  );
}
