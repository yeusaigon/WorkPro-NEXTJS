#!/bin/bash
# Di chuyển vào thư mục chứa file script này
cd "$(dirname "$0")"

echo "========================================================="
echo "  Đang khởi động WorkPro - ICC IUH (Dev Mode)..."
echo "  Hệ thống Quản lý Công việc & Báo cáo Trung tâm TT-TT"
echo "========================================================="
echo ""

# Chạy dự án
npm run dev
