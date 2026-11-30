"use client";

import "./report.css";
import { onAuthStateChanged } from "firebase/auth";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getFirebaseAuth } from "@/lib/firebase";
import PersonalMonthlyReport from "./_components/PersonalMonthlyReport";
import PhotoSpecializedReport from "./_components/PhotoSpecializedReport";
import NewsWebsiteReport from "./_components/NewsWebsiteReport";
import UnionActivityReport from "./_components/UnionActivityReport";
import ReportOverviewStats from "./_components/ReportOverviewStats";

export type ReportHubTab = "personal" | "photo" | "news" | "union" | "overview";

interface TabItem {
  id: ReportHubTab;
  label: string;
  shortLabel: string;
  icon: (active: boolean) => React.ReactNode;
}

const HUB_TABS: TabItem[] = [
  {
    id: "personal",
    label: "Báo cáo Tháng (Cá nhân)",
    shortLabel: "Cá nhân",
    icon: (active) => (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={active ? "#1e3a8a" : "currentColor"} strokeWidth="2.2">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="16" y1="13" x2="8" y2="13" />
        <line x1="16" y1="17" x2="8" y2="17" />
        <polyline points="10 9 9 9 8 9" />
      </svg>
    ),
  },
  {
    id: "photo",
    label: "Báo cáo Nhiếp ảnh",
    shortLabel: "Nhiếp ảnh",
    icon: (active) => (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={active ? "#1e3a8a" : "currentColor"} strokeWidth="2.2">
        <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
        <circle cx="12" cy="13" r="4" />
      </svg>
    ),
  },
  {
    id: "news",
    label: "Báo cáo Website IUH",
    shortLabel: "Website IUH",
    icon: (active) => (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={active ? "#1e3a8a" : "currentColor"} strokeWidth="2.2">
        <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" />
        <path d="M18 14h-8M18 18h-8M18 10h-8" />
      </svg>
    ),
  },
  {
    id: "union",
    label: "Báo cáo Tổ Công đoàn",
    shortLabel: "Công đoàn",
    icon: (active) => (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={active ? "#1e3a8a" : "currentColor"} strokeWidth="2.2">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
  },
  {
    id: "overview",
    label: "Tổng hợp Số liệu",
    shortLabel: "Tổng quan",
    icon: (active) => (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={active ? "#1e3a8a" : "currentColor"} strokeWidth="2.2">
        <rect x="3" y="3" width="7" height="9" />
        <rect x="14" y="3" width="7" height="5" />
        <rect x="14" y="12" width="7" height="9" />
        <rect x="3" y="16" width="7" height="5" />
      </svg>
    ),
  },
];

export default function ReportPage() {
  const [user, setUser] = useState<any>(null);

  // Active Report Hub Tab
  const [activeTab, setActiveTab] = useState<ReportHubTab>(() => {
    if (typeof window === "undefined") return "personal";
    try {
      return (localStorage.getItem("aworkpro_report_active_tab") as ReportHubTab) || "personal";
    } catch {
      return "personal";
    }
  });

  const handleSelectTab = (tab: ReportHubTab) => {
    setActiveTab(tab);
    try {
      localStorage.setItem("aworkpro_report_active_tab", tab);
    } catch {
      // ignore
    }
  };

  // Synchronized Month & Year across all sub-reports
  const [selMonth, setSelMonth] = useState<number>(new Date().getMonth());
  const [selYear, setSelYear] = useState<number>(new Date().getFullYear());

  // Global Unified Toast
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" | "warning" | "info" } | null>(null);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const showToast = useCallback((message: string, type: "success" | "error" | "warning" | "info" = "info") => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToast({ message, type });
    toastTimeoutRef.current = setTimeout(() => {
      setToast(null);
    }, 3800);
  }, []);

  const auth = useMemo(() => getFirebaseAuth(), []);

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      if (!u) {
        window.location.href = "/login/";
        return;
      }
      setUser(u);
    });
  }, [auth]);

  return (
    <div className="rp-root">
      {/* ═══ GLOBAL REPORT HUB HEADER ═══ */}
      <header className="rp-hub-bar">
        <div className="rp-hub-title-box">
          <div className="rp-hub-title">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fcb625" strokeWidth="2.3">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" />
              <line x1="16" y1="17" x2="8" y2="17" />
              <polyline points="10 9 9 9 8 9" />
            </svg>
            <span>Cổng Quản trị Báo cáo ICC</span>
          </div>
          <span className="rp-hub-badge">Hệ thống số</span>
        </div>

        {/* Report Type Selector Tabs */}
        <nav className="rp-hub-nav" aria-label="Lựa chọn loại báo cáo">
          {HUB_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                className={`rp-hub-tab ${isActive ? "active" : ""}`}
                onClick={() => handleSelectTab(tab.id)}
                title={tab.label}
              >
                {tab.icon(isActive)}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* ═══ GLOBAL TOAST NOTIFICATION ═══ */}
      {toast && (
        <div
          className={`rp-toast rp-toast-${toast.type}`}
          style={{
            position: "fixed",
            bottom: "24px",
            right: "24px",
            zIndex: 99999,
            padding: "10px 16px",
            borderRadius: "10px",
            background:
              toast.type === "success"
                ? "#059669"
                : toast.type === "error"
                ? "#dc2626"
                : toast.type === "warning"
                ? "#d97706"
                : "#1d4ed8",
            color: "#ffffff",
            fontSize: "13px",
            fontWeight: "600",
            boxShadow: "0 10px 25px rgba(0, 0, 0, 0.2)",
            display: "flex",
            alignItems: "center",
            gap: "8px",
            animation: "page-enter 0.2s ease-out",
          }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <polyline points="20 6 9 17 4 12" />
          </svg>
          <span>{toast.message}</span>
        </div>
      )}

      {/* ═══ ACTIVE SUB-MODULE CONTENT ═══ */}
      {activeTab === "personal" && (
        <PersonalMonthlyReport
          user={user}
          selMonth={selMonth}
          setSelMonth={setSelMonth}
          selYear={selYear}
          setSelYear={setSelYear}
          showToast={showToast}
        />
      )}

      {activeTab === "photo" && (
        <PhotoSpecializedReport
          user={user}
          selMonth={selMonth}
          setSelMonth={setSelMonth}
          selYear={selYear}
          setSelYear={setSelYear}
          showToast={showToast}
        />
      )}

      {activeTab === "news" && (
        <NewsWebsiteReport
          user={user}
          selMonth={selMonth}
          setSelMonth={setSelMonth}
          selYear={selYear}
          setSelYear={setSelYear}
          showToast={showToast}
        />
      )}

      {activeTab === "union" && (
        <UnionActivityReport
          user={user}
          selMonth={selMonth}
          setSelMonth={setSelMonth}
          selYear={selYear}
          setSelYear={setSelYear}
          showToast={showToast}
        />
      )}

      {activeTab === "overview" && (
        <ReportOverviewStats
          user={user}
          selMonth={selMonth}
          setSelMonth={setSelMonth}
          selYear={selYear}
          setSelYear={setSelYear}
          onNavigateTab={handleSelectTab}
          showToast={showToast}
        />
      )}
    </div>
  );
}
