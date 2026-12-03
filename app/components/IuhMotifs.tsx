import React from 'react';

/**
 * Biểu tượng Hoa 4 cánh nhận diện đặc trưng cạnh tiêu đề chuyên mục trên cổng icc.iuh.edu.vn
 */
export function IuhRosetteIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <path
        d="M12 2.5C13.8 5.2 13.8 8.3 12 11C10.2 8.3 10.2 5.2 12 2.5Z"
        fill="#21409A"
      />
      <path
        d="M12 13C13.8 15.7 13.8 18.8 12 21.5C10.2 18.8 10.2 15.7 12 13Z"
        fill="#21409A"
      />
      <path
        d="M2.5 12C5.2 10.2 8.3 10.2 11 12C8.3 13.8 5.2 13.8 2.5 12Z"
        fill="#FDB924"
      />
      <path
        d="M13 12C15.7 10.2 18.8 10.2 21.5 12C18.8 13.8 15.7 13.8 13 12Z"
        fill="#FDB924"
      />
      <circle cx="12" cy="12" r="2.1" fill="#21409A" />
    </svg>
  );
}

/**
 * Motif 3 mũi tên hướng lên theo QĐ 3186/QĐ-ĐHCN (Đổi mới - Đoàn kết - Nhân văn)
 */
export function IuhThreeArrowsSvg({
  className,
  opacity = 0.08,
}: {
  className?: string;
  opacity?: number;
}) {
  return (
    <svg
      viewBox="0 0 360 220"
      fill="none"
      aria-hidden="true"
      className={className}
      style={{ opacity }}
    >
      <path d="M50 220V92L108 58L166 92V220H50Z" fill="#8ED8F8" />
      <path d="M130 220V44L188 10L246 44V220H130Z" fill="#FDB924" />
      <path d="M210 220V116L268 82L326 116V220H210Z" fill="#FFFFFF" />
    </svg>
  );
}
