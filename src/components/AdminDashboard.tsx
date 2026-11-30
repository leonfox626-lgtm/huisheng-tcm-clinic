"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar as CalendarIcon,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  Info,
  Lock,
  LogOut,
  MapPin,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import {
  ADMIN_SESSION_KEY,
  clearLocalClinicConfig,
  fetchLatestClinicConfig,
  writeLocalClinicConfig,
} from "@/lib/client-config";
import {
  formatMonthLabel,
  formatShortDate,
  getMonthCalendarCells,
  parseDateParts,
  toDateString,
} from "@/lib/date-utils";
import {
  SESSION_TIMES,
  type AnnouncementSeverity,
  type ClinicConfig,
  type DoctorId,
  type ScheduleDay,
  type SlotAvailability,
} from "@/types/clinic";

interface AdminDashboardProps {
  defaultConfig: ClinicConfig;
}

type AdminTab = "announcement" | "schedule" | "contact" | "sync";

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

export default function AdminDashboard({ defaultConfig }: AdminDashboardProps) {
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [authedPin, setAuthedPin] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [config, setConfig] = useState<ClinicConfig>(defaultConfig);
  const [activeTab, setActiveTab] = useState<AdminTab>("announcement");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Calendar editor state
  const [calYear, setCalYear] = useState(2026);
  const [calMonth, setCalMonth] = useState(12);
  const [editingDate, setEditingDate] = useState<string>("2026-12-14");

  // Batch schedule add state
  const [batchStart, setBatchStart] = useState("2027-01-04");
  const [batchEnd, setBatchEnd] = useState("2027-01-09");
  const [batchDoctor, setBatchDoctor] = useState<DoctorId>("yu");
  const [batchSlots, setBatchSlots] = useState<SlotAvailability>({
    morning: true,
    afternoon: true,
    evening: true,
  });
  const [batchSkipSunday, setBatchSkipSunday] = useState(true);
  const [copiedJson, setCopiedJson] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Load latest clinic config & restore session PIN if present
  useEffect(() => {
    let active = true;
    fetchLatestClinicConfig(defaultConfig).then((latest) => {
      if (!active) return;
      try {
        const saved = window.sessionStorage.getItem(ADMIN_SESSION_KEY);
        if (saved) setAuthedPin(saved);
      } catch {
        // ignore
      }
      setConfig(latest);
      if (latest.schedules[0]) {
        const { year, month } = parseDateParts(latest.schedules[0].date);
        setCalYear(year);
        setCalMonth(month);
        setEditingDate(latest.schedules[0].date);
      }
    });
    return () => {
      active = false;
    };
  }, [defaultConfig]);

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 5500);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: pin }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setAuthError(data.error || "密碼錯誤，預設密碼為 8888。");
        return;
      }
      setAuthedPin(pin);
      try {
        window.sessionStorage.setItem(ADMIN_SESSION_KEY, pin);
      } catch {
        // ignore
      }
    } catch {
      setAuthError("連線驗證失敗，請稍後再試。");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    setAuthedPin(null);
    setPin("");
    try {
      window.sessionStorage.removeItem(ADMIN_SESSION_KEY);
    } catch {
      // ignore
    }
  };

  const updateConfig = (updater: (prev: ClinicConfig) => ClinicConfig) => {
    setConfig((prev) => updater(prev));
    setDirty(true);
  };

  const handleSave = async () => {
    if (!authedPin) return;
    setSaving(true);
    const payload: ClinicConfig = {
      ...config,
      updatedAt: new Date().toISOString(),
    };
    try {
      // Always save to browser localStorage for instant cross-page reflection
      writeLocalClinicConfig(payload);

      const res = await fetch("/api/config", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-password": authedPin,
        },
        body: JSON.stringify({ config: payload }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
        config?: ClinicConfig;
      };

      if (!res.ok || !data.ok) {
        showToast("error", data.error || "伺服器儲存失敗，已先儲存於本機瀏覽器。");
        return;
      }

      if (data.config) {
        setConfig(data.config);
        writeLocalClinicConfig(data.config);
      }
      setDirty(false);
      showToast("success", data.message || "設定已儲存成功！");
    } catch {
      setDirty(false);
      showToast("success", "已暫存於此裝置瀏覽器，可透過「同步與備份」匯出 JSON。");
    } finally {
      setSaving(false);
    }
  };

  // Schedule helpers
  const scheduleByDate = useMemo(() => {
    const map = new Map<string, ScheduleDay>();
    for (const s of config.schedules) map.set(s.date, s);
    return map;
  }, [config.schedules]);

  const calendarCells = useMemo(
    () => getMonthCalendarCells(calYear, calMonth),
    [calYear, calMonth],
  );

  const currentEditingEntry = scheduleByDate.get(editingDate) ?? null;

  const setDateSchedule = (
    dateStr: string,
    doctorId: DoctorId | null,
    slots?: SlotAvailability,
    note?: string,
  ) => {
    updateConfig((prev) => {
      const others = prev.schedules.filter((s) => s.date !== dateStr);
      if (!doctorId) {
        return { ...prev, schedules: others };
      }
      const nextSlots: SlotAvailability = slots ?? {
        morning: true,
        afternoon: true,
        evening: true,
      };
      if (!nextSlots.morning && !nextSlots.afternoon && !nextSlots.evening) {
        return { ...prev, schedules: others };
      }
      const nextList = [
        ...others,
        {
          date: dateStr,
          doctorId,
          slots: nextSlots,
          note: note?.trim() || undefined,
        },
      ].sort((a, b) => a.date.localeCompare(b.date));
      return { ...prev, schedules: nextList };
    });
  };

  const handleBatchAdd = () => {
    if (!batchStart || !batchEnd || batchStart > batchEnd) {
      showToast("error", "請確認開始日期不可晚於結束日期。");
      return;
    }
    if (!batchSlots.morning && !batchSlots.afternoon && !batchSlots.evening) {
      showToast("error", "請至少勾選一個看診時段（早／午／晚診）。");
      return;
    }
    const startDt = new Date(batchStart + "T00:00:00");
    const endDt = new Date(batchEnd + "T00:00:00");
    const addedDates: ScheduleDay[] = [];
    const cursor = new Date(startDt);
    let safety = 0;
    while (cursor <= endDt && safety < 45) {
      safety += 1;
      const dayOfWeek = cursor.getDay();
      if (!(batchSkipSunday && dayOfWeek === 0)) {
        const ds = toDateString(
          cursor.getFullYear(),
          cursor.getMonth() + 1,
          cursor.getDate(),
        );
        addedDates.push({
          date: ds,
          doctorId: batchDoctor,
          slots: { ...batchSlots },
        });
      }
      cursor.setDate(cursor.getDate() + 1);
    }

    updateConfig((prev) => {
      const map = new Map<string, ScheduleDay>();
      for (const s of prev.schedules) map.set(s.date, s);
      for (const item of addedDates) map.set(item.date, item);
      return {
        ...prev,
        schedules: Array.from(map.values()).sort((a, b) =>
          a.date.localeCompare(b.date),
        ),
      };
    });

    const { year, month } = parseDateParts(batchStart);
    setCalYear(year);
    setCalMonth(month);
    setEditingDate(batchStart);
    showToast(
      "success",
      `已批次加入 ${addedDates.length} 個門診日，記得點右上角「儲存設定」生效！`,
    );
  };

  const handleExportJson = () => {
    const json = JSON.stringify(config, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "clinic-config.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(config, null, 2));
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2000);
      showToast("success", "已複製完整設定檔 JSON！");
    } catch {
      showToast("error", "無法存取剪貼簿，請改用「下載 JSON」。");
    }
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ClinicConfig;
      if (!parsed.contact || !Array.isArray(parsed.schedules)) {
        showToast("error", "JSON 格式不正確，請確認為惠生中醫診所設定檔。");
        return;
      }
      setConfig(parsed);
      setDirty(true);
      showToast("success", "已匯入設定檔，請按「儲存設定」套用。");
    } catch {
      showToast("error", "讀取 JSON 檔案失敗。");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleResetDefault = () => {
    clearLocalClinicConfig();
    setConfig(defaultConfig);
    setDirty(true);
    showToast("success", "已還原為系統初始範例設定，請按「儲存設定」確認。");
  };

  // Password Gate Screen
  if (!authedPin) {
    return (
      <div className="bg-herbal-paper flex min-h-screen flex-col items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm rounded-3xl border border-[#E6DFD3] bg-white p-7 shadow-lg shadow-[#244538]/5">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#244538] text-white shadow-sm">
              <Lock className="h-5 w-5" />
            </div>
            <h1 className="font-serif-tc mt-4 text-2xl font-bold text-[#1F2723]">
              惠生中醫・醫師後台
            </h1>
            <p className="mt-1.5 text-xs text-[#6B756F]">
              請輸入管理密碼以編輯休診公告、返台排班與診所資訊
            </p>
          </div>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#4E5953]">
                管理密碼（預設：8888）
              </label>
              <div className="relative">
                <input
                  type={showPin ? "text" : "password"}
                  inputMode="numeric"
                  autoFocus
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="請輸入密碼"
                  className="w-full rounded-2xl border border-[#DDD5C7] bg-[#FAF7F2] px-4 py-3.5 pr-11 text-base tracking-widest text-[#1F2723] outline-none transition focus:border-[#244538] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  aria-label="顯示或隱藏密碼"
                  className="absolute top-1/2 right-3 -translate-y-1/2 p-1 text-[#76807A] hover:text-[#1F2723]"
                >
                  {showPin ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {authError && (
              <div className="rounded-xl bg-[#FDF0F0] px-3.5 py-2.5 text-xs font-medium text-[#992B2B]">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading || !pin.trim()}
              className="w-full rounded-2xl bg-[#244538] py-3.5 text-sm font-semibold text-white transition hover:bg-[#1B352B] disabled:opacity-50"
            >
              {authLoading ? "驗證中..." : "進入後台管理"}
            </button>
          </form>

          <div className="mt-5 text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#6B756F] hover:text-[#244538]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              返回診所首頁
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2] pb-28 text-[#1F2723]">
      {/* Sticky Admin Header */}
      <header className="sticky top-0 z-40 border-b border-[#E6DFD3] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Link
              href="/"
              className="inline-flex items-center gap-1 rounded-xl border border-[#E6DFD3] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#4E5953] hover:bg-[#EFEAE0]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              回首頁
            </Link>
            <div>
              <div className="font-serif-tc text-base font-bold text-[#1F2723]">
                惠生中醫後台
              </div>
              <div className="text-[11px] text-[#76807A]">
                {dirty ? "尚有未儲存變更" : "所有變更已套用"}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-xs transition sm:text-sm ${
                dirty
                  ? "bg-[#A85D38] hover:bg-[#8E4B2B]"
                  : "bg-[#244538] hover:bg-[#1B352B]"
              } disabled:opacity-60`}
            >
              <Save className="h-4 w-4" />
              {saving ? "儲存中..." : "儲存設定"}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              title="登出"
              className="rounded-xl border border-[#E6DFD3] p-2 text-[#6B756F] hover:bg-[#FAF7F2] hover:text-[#1F2723]"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto flex max-w-4xl gap-1 overflow-x-auto px-4 pb-2.5">
          {[
            { id: "announcement" as const, label: "1. 休診公告", icon: AlertTriangle },
            { id: "schedule" as const, label: "2. 返台排班", icon: CalendarIcon },
            { id: "contact" as const, label: "3. 連結與地址", icon: MapPin },
            { id: "sync" as const, label: "4. 同步與備份", icon: Database },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                  active
                    ? "bg-[#244538] text-white"
                    : "bg-[#F4EFE6] text-[#4E5953] hover:bg-[#E9E1D3]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Toast Message */}
      {toast && (
        <div className="mx-auto mt-4 max-w-4xl px-4">
          <div
            className={`rounded-2xl border px-4 py-3 text-xs font-medium sm:text-sm ${
              toast.type === "success"
                ? "border-[#B9D6C6] bg-[#E9F4EE] text-[#1D4031]"
                : "border-[#E9BCBC] bg-[#FDF0F0] text-[#992B2B]"
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}

      <main className="mx-auto max-w-4xl px-4 py-6">
        {/* TAB 1: Announcement Editor */}
        {activeTab === "announcement" && (
          <div className="space-y-5">
            <div className="rounded-3xl border border-[#E6DFD3] bg-white p-5 shadow-xs sm:p-6">
              <div className="flex items-center justify-between gap-4 border-b border-[#EFEAE0] pb-4">
                <div>
                  <h2 className="font-serif-tc text-lg font-bold text-[#1F2723]">
                    緊急／颱風／國定假日休診公告
                  </h2>
                  <p className="mt-0.5 text-xs text-[#6B756F]">
                    開啟後將置頂顯示於首頁最上方；關閉時自動完全隱藏。
                  </p>
                </div>

                {/* Toggle Switch */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={config.announcement.enabled}
                  onClick={() =>
                    updateConfig((prev) => ({
                      ...prev,
                      announcement: {
                        ...prev.announcement,
                        enabled: !prev.announcement.enabled,
                      },
                    }))
                  }
                  className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition ${
                    config.announcement.enabled ? "bg-[#244538]" : "bg-[#D2CBC0]"
                  }`}
                >
                  <span
                    className={`inline-block h-6 w-6 transform rounded-full bg-white shadow transition ${
                      config.announcement.enabled
                        ? "translate-x-7"
                        : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              {/* Quick Templates */}
              <div className="mt-4">
                <div className="text-xs font-semibold text-[#6B756F]">
                  一鍵套用常用公告範本：
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      updateConfig((prev) => ({
                        ...prev,
                        announcement: {
                          enabled: true,
                          severity: "urgent",
                          title: "【颱風緊急休診公告】",
                          message:
                            "因應颱風來襲，新竹市政府宣布停止上班上課，本診所今日同步休診一天，已預約病患請留意官方 LINE 後續改約通知，外出請注意安全。",
                          updatedAt: new Date().toISOString(),
                        },
                      }))
                    }
                    className="rounded-xl border border-[#EAC6C6] bg-[#FDF2F2] px-3 py-1.5 text-xs font-semibold text-[#992B2B]"
                  >
                    套用：颱風休診
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateConfig((prev) => ({
                        ...prev,
                        announcement: {
                          enabled: true,
                          severity: "holiday",
                          title: "【國定假日休診公告】",
                          message:
                            "本診所於國定假日期間休診，造成不便敬請見諒。最新返台門診日期請參閱下方行事曆。",
                          updatedAt: new Date().toISOString(),
                        },
                      }))
                    }
                    className="rounded-xl border border-[#EACCB8] bg-[#FBF0E8] px-3 py-1.5 text-xs font-semibold text-[#8A4725]"
                  >
                    套用：國定假日休診
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateConfig((prev) => ({
                        ...prev,
                        announcement: {
                          ...prev.announcement,
                          enabled: false,
                        },
                      }))
                    }
                    className="rounded-xl border border-[#DFD7C9] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#4E5953]"
                  >
                    立即關閉公告
                  </button>
                </div>
              </div>

              {/* Severity */}
              <div className="mt-5">
                <label className="mb-1.5 block text-xs font-semibold text-[#4E5953]">
                  橫幅提醒樣式
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: "urgent", label: "緊急／颱風（紅）" },
                      { id: "holiday", label: "假日提醒（暖橘）" },
                      { id: "info", label: "一般公告（松綠）" },
                    ] as Array<{ id: AnnouncementSeverity; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        updateConfig((prev) => ({
                          ...prev,
                          announcement: {
                            ...prev.announcement,
                            severity: opt.id,
                          },
                        }))
                      }
                      className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                        config.announcement.severity === opt.id
                          ? "border-[#244538] bg-[#E9F1ED] text-[#1F4033]"
                          : "border-[#E6DFD3] bg-[#FAF7F2] text-[#5F6A64]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Title & Content */}
              <div className="mt-4 space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#4E5953]">
                    公告標題
                  </label>
                  <input
                    type="text"
                    value={config.announcement.title}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        announcement: {
                          ...prev.announcement,
                          title: e.target.value,
                        },
                      }))
                    }
                    placeholder="例如：【颱風休診公告】"
                    className="w-full rounded-xl border border-[#DDD5C7] bg-[#FAF7F2] px-3.5 py-2.5 text-sm outline-none focus:border-[#244538] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#4E5953]">
                    公告內容
                  </label>
                  <textarea
                    rows={4}
                    value={config.announcement.message}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        announcement: {
                          ...prev.announcement,
                          message: e.target.value,
                        },
                      }))
                    }
                    placeholder="輸入休診日期、原因或病患注意事項..."
                    className="w-full rounded-xl border border-[#DDD5C7] bg-[#FAF7F2] px-3.5 py-2.5 text-sm outline-none focus:border-[#244538] focus:bg-white"
                  />
                </div>
              </div>

              {/* Live Preview */}
              <div className="mt-5">
                <div className="mb-2 text-xs font-semibold text-[#6B756F]">
                  前台顯示即時預覽：
                </div>
                {config.announcement.enabled ? (
                  <div
                    className={`flex items-start gap-2.5 rounded-2xl p-3.5 text-xs text-white sm:text-sm ${
                      config.announcement.severity === "urgent"
                        ? "bg-[#992B2B]"
                        : config.announcement.severity === "holiday"
                          ? "bg-[#9B5523]"
                          : "bg-[#244538]"
                    }`}
                  >
                    {config.announcement.severity === "info" ? (
                      <Info className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    )}
                    <div>
                      <strong className="mr-1.5">
                        {config.announcement.title}
                      </strong>
                      <span>{config.announcement.message}</span>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-[#D8CFC0] bg-[#FAF7F2] p-4 text-center text-xs text-[#76807A]">
                    公告已關閉 — 首頁將自動隱藏公告橫幅
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Schedule Editor */}
        {activeTab === "schedule" && (
          <div className="space-y-6">
            {/* Batch Add Return Stint */}
            <div className="rounded-3xl border border-[#E6DFD3] bg-white p-5 shadow-xs sm:p-6">
              <div className="flex items-center gap-2">
                <CalendarPlus className="h-5 w-5 text-[#244538]" />
                <h2 className="font-serif-tc text-lg font-bold text-[#1F2723]">
                  快速批次新增返台檔期（一次排整週）
                </h2>
              </div>
              <p className="mt-1 text-xs text-[#6B756F]">
                選擇返台起迄日期與看診醫師，系統會自動排入並確保兩位醫師日期不重疊。
              </p>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#4E5953]">
                    開始日期
                  </label>
                  <input
                    type="date"
                    value={batchStart}
                    onChange={(e) => setBatchStart(e.target.value)}
                    className="w-full rounded-xl border border-[#DDD5C7] bg-[#FAF7F2] px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#4E5953]">
                    結束日期
                  </label>
                  <input
                    type="date"
                    value={batchEnd}
                    onChange={(e) => setBatchEnd(e.target.value)}
                    className="w-full rounded-xl border border-[#DDD5C7] bg-[#FAF7F2] px-3 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#4E5953]">
                    看診醫師
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setBatchDoctor("lin")}
                      className={`rounded-xl border py-2.5 text-xs font-semibold transition ${
                        batchDoctor === "lin"
                          ? "border-[#244538] bg-[#244538] text-white"
                          : "border-[#DDD5C7] bg-[#FAF7F2] text-[#244538]"
                      }`}
                    >
                      林胡弘 醫師
                    </button>
                    <button
                      type="button"
                      onClick={() => setBatchDoctor("yu")}
                      className={`rounded-xl border py-2.5 text-xs font-semibold transition ${
                        batchDoctor === "yu"
                          ? "border-[#A85D38] bg-[#A85D38] text-white"
                          : "border-[#DDD5C7] bg-[#FAF7F2] text-[#8A4725]"
                      }`}
                    >
                      余佳學 醫師
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#4E5953]">
                    預設時段
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {SESSION_TIMES.map((s) => (
                      <button
                        key={s.key}
                        type="button"
                        onClick={() =>
                          setBatchSlots((prev) => ({
                            ...prev,
                            [s.key]: !prev[s.key],
                          }))
                        }
                        className={`rounded-xl border py-2.5 text-xs font-semibold transition ${
                          batchSlots[s.key]
                            ? "border-[#244538] bg-[#E9F1ED] text-[#1F4033]"
                            : "border-[#E6DFD3] bg-[#FAF7F2] text-[#97A09A]"
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#4E5953]">
                  <input
                    type="checkbox"
                    checked={batchSkipSunday}
                    onChange={(e) => setBatchSkipSunday(e.target.checked)}
                    className="h-4 w-4 accent-[#244538]"
                  />
                  自動跳過星期日（週日休診）
                </label>

                <button
                  type="button"
                  onClick={handleBatchAdd}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#244538] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#1B352B]"
                >
                  <Plus className="h-4 w-4" />
                  批次加入排班
                </button>
              </div>
            </div>

            {/* Interactive Single-Day Calendar Picker */}
            <div className="rounded-3xl border border-[#E6DFD3] bg-white p-5 shadow-xs sm:p-6">
              <div className="flex items-center justify-between">
                <h3 className="font-serif-tc text-lg font-bold text-[#1F2723]">
                  點選日曆微調單日排班：{formatMonthLabel(calYear, calMonth)}
                </h3>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (calMonth === 1) {
                        setCalYear((y) => y - 1);
                        setCalMonth(12);
                      } else {
                        setCalMonth((m) => m - 1);
                      }
                    }}
                    className="rounded-xl border border-[#E6DFD3] p-2 hover:bg-[#FAF7F2]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (calMonth === 12) {
                        setCalYear((y) => y + 1);
                        setCalMonth(1);
                      } else {
                        setCalMonth((m) => m + 1);
                      }
                    }}
                    className="rounded-xl border border-[#E6DFD3] p-2 hover:bg-[#FAF7F2]"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-7 text-center text-xs font-semibold text-[#76807A]">
                {WEEKDAYS.map((w) => (
                  <div key={w} className="py-1.5">
                    {w}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {calendarCells.map((cell) => {
                  const entry = scheduleByDate.get(cell.date);
                  const isSelected = editingDate === cell.date;
                  return (
                    <button
                      key={cell.date}
                      type="button"
                      onClick={() => setEditingDate(cell.date)}
                      className={`flex min-h-[54px] flex-col items-center justify-center rounded-xl border p-1 text-xs transition ${
                        !cell.inMonth
                          ? "border-transparent bg-[#FAF8F4] text-[#C0BAB0]"
                          : entry
                            ? entry.doctorId === "lin"
                              ? "border-[#C5DBD0] bg-[#E9F1ED] text-[#1F4033]"
                              : "border-[#EACCB8] bg-[#FBF0E8] text-[#8A4725]"
                            : "border-[#EFEAE0] bg-white text-[#4E5953]"
                      } ${isSelected ? "ring-2 ring-[#244538]" : ""}`}
                    >
                      <span className="font-bold">{cell.day}</span>
                      {entry && (
                        <span className="mt-0.5 text-[10px] font-semibold">
                          {entry.doctorId === "lin" ? "林" : "余"}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Selected Date Inline Editor */}
              <div className="mt-5 rounded-2xl border border-[#E6DFD3] bg-[#FAF7F2] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-bold text-[#1F2723]">
                    編輯日期：{editingDate}（週
                    {parseDateParts(editingDate).weekdayZh}）
                  </div>
                  {currentEditingEntry && (
                    <button
                      type="button"
                      onClick={() => setDateSchedule(editingDate, null)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#FDF0F0] px-2.5 py-1 text-xs font-semibold text-[#992B2B]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      設為休診
                    </button>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setDateSchedule(
                        editingDate,
                        "lin",
                        currentEditingEntry?.slots,
                        currentEditingEntry?.note,
                      )
                    }
                    className={`rounded-xl border py-2.5 text-xs font-semibold transition ${
                      currentEditingEntry?.doctorId === "lin"
                        ? "border-[#244538] bg-[#244538] text-white"
                        : "border-[#DDD5C7] bg-white text-[#244538]"
                    }`}
                  >
                    林胡弘 醫師
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDateSchedule(
                        editingDate,
                        "yu",
                        currentEditingEntry?.slots,
                        currentEditingEntry?.note,
                      )
                    }
                    className={`rounded-xl border py-2.5 text-xs font-semibold transition ${
                      currentEditingEntry?.doctorId === "yu"
                        ? "border-[#A85D38] bg-[#A85D38] text-white"
                        : "border-[#DDD5C7] bg-white text-[#8A4725]"
                    }`}
                  >
                    余佳學 醫師
                  </button>
                  <button
                    type="button"
                    onClick={() => setDateSchedule(editingDate, null)}
                    className={`rounded-xl border py-2.5 text-xs font-semibold transition ${
                      !currentEditingEntry
                        ? "border-[#5F6A64] bg-[#5F6A64] text-white"
                        : "border-[#DDD5C7] bg-white text-[#5F6A64]"
                    }`}
                  >
                    休診
                  </button>
                </div>

                {currentEditingEntry && (
                  <div className="mt-3 space-y-3">
                    <div className="grid grid-cols-3 gap-2">
                      {SESSION_TIMES.map((s) => {
                        const open = currentEditingEntry.slots[s.key];
                        return (
                          <button
                            key={s.key}
                            type="button"
                            onClick={() =>
                              setDateSchedule(
                                editingDate,
                                currentEditingEntry.doctorId,
                                {
                                  ...currentEditingEntry.slots,
                                  [s.key]: !open,
                                },
                                currentEditingEntry.note,
                              )
                            }
                            className={`rounded-xl border px-2 py-2.5 text-xs font-semibold transition ${
                              open
                                ? "border-[#244538] bg-[#E9F1ED] text-[#1F4033]"
                                : "border-[#E6DFD3] bg-white text-[#9AA39D] line-through"
                            }`}
                          >
                            {s.label} {open ? "✓" : "休"}
                          </button>
                        );
                      })}
                    </div>

                    <input
                      type="text"
                      value={currentEditingEntry.note ?? ""}
                      onChange={(e) =>
                        setDateSchedule(
                          editingDate,
                          currentEditingEntry.doctorId,
                          currentEditingEntry.slots,
                          e.target.value,
                        )
                      }
                      placeholder="當日備註（選填，例如：晚診休診、返台首日）"
                      className="w-full rounded-xl border border-[#DDD5C7] bg-white px-3 py-2 text-xs outline-none focus:border-[#244538]"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* All Scheduled Dates Summary */}
            <div className="rounded-3xl border border-[#E6DFD3] bg-white p-5 shadow-xs sm:p-6">
              <div className="flex items-center justify-between">
                <h3 className="font-serif-tc text-base font-bold text-[#1F2723]">
                  已排定看診日期總覽（共 {config.schedules.length} 日）
                </h3>
              </div>
              <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
                {config.schedules.map((item) => (
                  <div
                    key={item.date}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#EFEAE0] bg-[#FAF7F2] px-3.5 py-2.5 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const { year, month } = parseDateParts(item.date);
                        setCalYear(year);
                        setCalMonth(month);
                        setEditingDate(item.date);
                      }}
                      className="flex flex-1 flex-wrap items-center gap-2 text-left"
                    >
                      <span className="font-bold text-[#1F2723]">
                        {item.date} {formatShortDate(item.date).slice(-3)}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold text-white ${
                          item.doctorId === "lin"
                            ? "bg-[#244538]"
                            : "bg-[#A85D38]"
                        }`}
                      >
                        {item.doctorId === "lin" ? "林胡弘" : "余佳學"}
                      </span>
                      <span className="text-[#5F6A64]">
                        {[
                          item.slots.morning && "早",
                          item.slots.afternoon && "午",
                          item.slots.evening && "晚",
                        ]
                          .filter(Boolean)
                          .join("・")}
                        診
                      </span>
                      {item.note && (
                        <span className="text-[#8A4725]">({item.note})</span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDateSchedule(item.date, null)}
                      aria-label="刪除此日排班"
                      className="rounded-lg p-1.5 text-[#992B2B] hover:bg-[#FDF0F0]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: Contact, Links, Address & Parking */}
        {activeTab === "contact" && (
          <div className="space-y-5">
            <div className="rounded-3xl border border-[#E6DFD3] bg-white p-5 shadow-xs sm:p-6">
              <h2 className="font-serif-tc text-lg font-bold text-[#1F2723]">
                預約網址、官方 LINE、電話與地址
              </h2>

              <div className="mt-4 space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#4E5953]">
                    線上預約掛號網址（預設 #booking，可填入外部掛號系統網址）
                  </label>
                  <input
                    type="text"
                    value={config.contact.bookingUrl}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        contact: { ...prev.contact, bookingUrl: e.target.value },
                      }))
                    }
                    placeholder="https://... 或 #booking"
                    className="w-full rounded-xl border border-[#DDD5C7] bg-[#FAF7F2] px-3.5 py-2.5 text-sm outline-none focus:border-[#244538] focus:bg-white"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#4E5953]">
                      官方 LINE 加入連結
                    </label>
                    <input
                      type="text"
                      value={config.contact.lineUrl}
                      onChange={(e) =>
                        updateConfig((prev) => ({
                          ...prev,
                          contact: { ...prev.contact, lineUrl: e.target.value },
                        }))
                      }
                      placeholder="https://line.me/R/ti/p/@..."
                      className="w-full rounded-xl border border-[#DDD5C7] bg-[#FAF7F2] px-3.5 py-2.5 text-sm outline-none focus:border-[#244538] focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#4E5953]">
                      官方 LINE ID 顯示文字
                    </label>
                    <input
                      type="text"
                      value={config.contact.lineIdLabel}
                      onChange={(e) =>
                        updateConfig((prev) => ({
                          ...prev,
                          contact: {
                            ...prev.contact,
                            lineIdLabel: e.target.value,
                          },
                        }))
                      }
                      className="w-full rounded-xl border border-[#DDD5C7] bg-[#FAF7F2] px-3.5 py-2.5 text-sm outline-none focus:border-[#244538] focus:bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#4E5953]">
                    診所電話
                  </label>
                  <input
                    type="tel"
                    value={config.contact.phone}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        contact: { ...prev.contact, phone: e.target.value },
                      }))
                    }
                    placeholder="03-521-8888"
                    className="w-full rounded-xl border border-[#DDD5C7] bg-[#FAF7F2] px-3.5 py-2.5 text-sm outline-none focus:border-[#244538] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#4E5953]">
                    診所完整地址（顯示於首頁與交通區塊）
                  </label>
                  <input
                    type="text"
                    value={config.contact.address}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        contact: { ...prev.contact, address: e.target.value },
                      }))
                    }
                    placeholder="新竹市北區..."
                    className="w-full rounded-xl border border-[#DDD5C7] bg-[#FAF7F2] px-3.5 py-2.5 text-sm outline-none focus:border-[#244538] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#4E5953]">
                    Google 地圖定位關鍵字（例如：新竹市北區中正路XX號 或 惠生中醫診所 新竹）
                  </label>
                  <input
                    type="text"
                    value={config.contact.mapQuery}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        contact: { ...prev.contact, mapQuery: e.target.value },
                      }))
                    }
                    className="w-full rounded-xl border border-[#DDD5C7] bg-[#FAF7F2] px-3.5 py-2.5 text-sm outline-none focus:border-[#244538] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#4E5953]">
                    停車總說明
                  </label>
                  <textarea
                    rows={2}
                    value={config.contact.parkingNote}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        contact: {
                          ...prev.contact,
                          parkingNote: e.target.value,
                        },
                      }))
                    }
                    className="w-full rounded-xl border border-[#DDD5C7] bg-[#FAF7F2] px-3.5 py-2.5 text-sm outline-none focus:border-[#244538] focus:bg-white"
                  />
                </div>
              </div>
            </div>

            {/* Parking Spots Editor */}
            <div className="rounded-3xl border border-[#E6DFD3] bg-white p-5 shadow-xs sm:p-6">
              <div className="flex items-center justify-between">
                <h3 className="font-serif-tc text-base font-bold text-[#1F2723]">
                  周邊停車場清單
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    updateConfig((prev) => ({
                      ...prev,
                      contact: {
                        ...prev.contact,
                        parkingSpots: [
                          ...prev.contact.parkingSpots,
                          {
                            name: "新增停車場",
                            distance: "步行約 3 分鐘",
                            detail: "請輸入停車場位置與說明",
                          },
                        ],
                      },
                    }))
                  }
                  className="inline-flex items-center gap-1 rounded-xl bg-[#E9F1ED] px-3 py-1.5 text-xs font-semibold text-[#244538]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  新增停車場
                </button>
              </div>

              <div className="mt-4 space-y-3">
                {config.contact.parkingSpots.map((spot, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl border border-[#EFEAE0] bg-[#FAF7F2] p-3.5"
                  >
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={spot.name}
                        onChange={(e) =>
                          updateConfig((prev) => {
                            const next = [...prev.contact.parkingSpots];
                            next[idx] = { ...next[idx], name: e.target.value };
                            return {
                              ...prev,
                              contact: { ...prev.contact, parkingSpots: next },
                            };
                          })
                        }
                        placeholder="停車場名稱"
                        className="rounded-xl border border-[#DDD5C7] bg-white px-3 py-2 text-xs font-semibold"
                      />
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={spot.distance}
                          onChange={(e) =>
                            updateConfig((prev) => {
                              const next = [...prev.contact.parkingSpots];
                              next[idx] = {
                                ...next[idx],
                                distance: e.target.value,
                              };
                              return {
                                ...prev,
                                contact: { ...prev.contact, parkingSpots: next },
                              };
                            })
                          }
                          placeholder="步行距離"
                          className="flex-1 rounded-xl border border-[#DDD5C7] bg-white px-3 py-2 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateConfig((prev) => ({
                              ...prev,
                              contact: {
                                ...prev.contact,
                                parkingSpots: prev.contact.parkingSpots.filter(
                                  (_, i) => i !== idx,
                                ),
                              },
                            }))
                          }
                          className="rounded-xl bg-[#FDF0F0] px-2.5 text-[#992B2B]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={spot.detail}
                      onChange={(e) =>
                        updateConfig((prev) => {
                          const next = [...prev.contact.parkingSpots];
                          next[idx] = { ...next[idx], detail: e.target.value };
                          return {
                            ...prev,
                            contact: { ...prev.contact, parkingSpots: next },
                          };
                        })
                      }
                      placeholder="補充說明"
                      className="mt-2 w-full rounded-xl border border-[#DDD5C7] bg-white px-3 py-2 text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: Sync & Backup */}
        {activeTab === "sync" && (
          <div className="rounded-3xl border border-[#E6DFD3] bg-white p-5 shadow-xs sm:p-6">
            <h2 className="font-serif-tc text-lg font-bold text-[#1F2723]">
              設定檔匯出、匯入與永久同步說明
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#5F6A64]">
              本系統採零外部資料庫架構，開箱即可部署使用。您在後台按「儲存設定」後會立即於本機生效；若要將設定永久寫入所有病患皆可見的正式網站，提供以下兩種免申請資料庫的方式：
            </p>

            <div className="mt-4 space-y-3 rounded-2xl border border-[#EFEAE0] bg-[#FAF7F2] p-4 text-xs leading-relaxed text-[#4E5953]">
              <div>
                <strong className="text-[#1F2723]">
                  方式一（一鍵複製貼上 GitHub）：
                </strong>
                點下方「複製設定檔 JSON」，至 GitHub 專案內的{" "}
                <code className="rounded bg-white px-1.5 py-0.5">
                  src/data/clinic-config.json
                </code>{" "}
                貼上並儲存，Vercel 會在 30 秒內自動重新部署全站。
              </div>
              <div>
                <strong className="text-[#1F2723]">
                  方式二（手機一鍵自動同步）：
                </strong>
                在 Vercel 專案環境變數加入{" "}
                <code className="rounded bg-white px-1.5 py-0.5">
                  GITHUB_TOKEN
                </code>{" "}
                與{" "}
                <code className="rounded bg-white px-1.5 py-0.5">
                  GITHUB_REPO
                </code>
                （例如{" "}
                <code className="rounded bg-white px-1.5 py-0.5">
                  leonfox626-lgtm/huisheng-tcm-clinic
                </code>
                ），以後在國外用手機點「儲存設定」就會自動提交 GitHub 並全球即時更新。
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleCopyJson}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#244538] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1B352B]"
              >
                {copiedJson ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                {copiedJson ? "已複製 JSON" : "複製設定檔 JSON"}
              </button>

              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD5C7] bg-white px-4 py-2.5 text-xs font-semibold text-[#1F2723] hover:bg-[#FAF7F2]"
              >
                <Download className="h-4 w-4" />
                下載 clinic-config.json
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD5C7] bg-white px-4 py-2.5 text-xs font-semibold text-[#1F2723] hover:bg-[#FAF7F2]"
              >
                <Upload className="h-4 w-4" />
                匯入 JSON 設定檔
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportJson}
                className="hidden"
              />

              <button
                type="button"
                onClick={handleResetDefault}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAC6C6] bg-[#FDF2F2] px-4 py-2.5 text-xs font-semibold text-[#992B2B]"
              >
                <RotateCcw className="h-4 w-4" />
                還原初始範例
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Mobile Floating Save Bar when dirty */}
      {dirty && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E6DFD3] bg-white/95 p-3 shadow-lg backdrop-blur-md">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
            <span className="text-xs font-semibold text-[#8A4725]">
              您有未儲存的修改內容
            </span>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#A85D38] px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#8E4B2B]"
            >
              <Save className="h-4 w-4" />
              {saving ? "儲存中..." : "立即儲存變更"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
