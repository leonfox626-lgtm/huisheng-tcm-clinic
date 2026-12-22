"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Calendar as CalendarIcon,
  CalendarRange,
  Check,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  Info,
  LogOut,
  MapPin,
  Plus,
  Repeat,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import LineAudiencePanel from "@/components/LineAudiencePanel";
import {
  ADMIN_SESSION_KEY,
  clearLocalClinicConfig,
  fetchLatestClinicConfig,
  writeLocalClinicConfig,
} from "@/lib/client-config";
import {
  addDaysToDate,
  formatShortDate,
  getDatesInRange,
  parseDateParts,
  splitRangeIntoWeeks,
} from "@/lib/date-utils";
import {
  isDateInReturnPeriods,
  normalizeClinicConfigData,
} from "@/lib/normalize-config";
import {
  SESSION_TIMES,
  type AnnouncementSeverity,
  type ClinicConfig,
  type ReturnPeriod,
  type ScheduleDay,
  type SessionKey,
  type SlotAssignments,
  type SlotDoctor,
} from "@/types/clinic";

interface AdminDashboardProps {
  defaultConfig: ClinicConfig;
}

type AdminTab = "announcement" | "schedule" | "contact" | "sync" | "line";

const EMPTY_SLOTS: SlotAssignments = {
  morning: null,
  afternoon: null,
  evening: null,
};

function hasAnyAssignedSlot(slots: SlotAssignments): boolean {
  return Boolean(slots.morning || slots.afternoon || slots.evening);
}

export default function AdminDashboard({ defaultConfig }: AdminDashboardProps) {
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [authedPin, setAuthedPin] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [config, setConfig] = useState<ClinicConfig>(defaultConfig);
  const [activeTab, setActiveTab] = useState<AdminTab>("schedule");
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>(
    defaultConfig.returnPeriods[0]?.id ?? "period-2026-12",
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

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
      if (latest.returnPeriods[0]) {
        setSelectedPeriodId(latest.returnPeriods[0].id);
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
        setAuthError(data.error || "密碼錯誤，請重新輸入。");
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
    const payload: ClinicConfig = normalizeClinicConfigData({
      ...config,
      updatedAt: new Date().toISOString(),
    });
    try {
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

  // Active return period
  const activePeriod: ReturnPeriod | null = useMemo(() => {
    if (config.returnPeriods.length === 0) return null;
    return (
      config.returnPeriods.find((p) => p.id === selectedPeriodId) ??
      config.returnPeriods[0]
    );
  }, [config.returnPeriods, selectedPeriodId]);

  const scheduleByDate = useMemo(() => {
    const map = new Map<string, ScheduleDay>();
    for (const s of config.schedules) map.set(s.date, s);
    return map;
  }, [config.schedules]);

  const activePeriodDates = useMemo(() => {
    if (!activePeriod) return [];
    return getDatesInRange(activePeriod.startDate, activePeriod.endDate);
  }, [activePeriod]);

  const activePeriodWeeks = useMemo(() => {
    if (!activePeriod) return [];
    return splitRangeIntoWeeks(activePeriod.startDate, activePeriod.endDate);
  }, [activePeriod]);

  const updatePeriodRange = (
    periodId: string,
    field: "startDate" | "endDate",
    value: string,
  ) => {
    if (!value) return;
    updateConfig((prev) => {
      const nextPeriods = prev.returnPeriods.map((p) => {
        if (p.id !== periodId) return p;
        const nextStart = field === "startDate" ? value : p.startDate;
        let nextEnd = field === "endDate" ? value : p.endDate;
        if (nextStart > nextEnd) {
          nextEnd = nextStart;
        }
        return {
          ...p,
          startDate: nextStart,
          endDate: nextEnd,
          label: `${formatShortDate(nextStart).split("（")[0]} – ${formatShortDate(nextEnd).split("（")[0]} 返台看診檔期`,
        };
      });

      // Automatically clear any schedules outside the configured return periods
      const prunedSchedules = prev.schedules.filter((s) =>
        isDateInReturnPeriods(s.date, nextPeriods),
      );

      return {
        ...prev,
        returnPeriods: nextPeriods,
        schedules: prunedSchedules,
      };
    });
  };

  const handleAddReturnPeriod = () => {
    const lastPeriod = config.returnPeriods[config.returnPeriods.length - 1];
    const startDate = lastPeriod
      ? addDaysToDate(lastPeriod.endDate, 14)
      : "2026-12-21";
    const endDate = addDaysToDate(startDate, 13);
    const newId = `period-${Date.now()}`;
    const newPeriod: ReturnPeriod = {
      id: newId,
      startDate,
      endDate,
      label: `${formatShortDate(startDate).split("（")[0]} – ${formatShortDate(endDate).split("（")[0]} 返台看診檔期`,
    };
    updateConfig((prev) => ({
      ...prev,
      returnPeriods: [...prev.returnPeriods, newPeriod],
    }));
    setSelectedPeriodId(newId);
    showToast("success", "已新增下一波返台看診期間，請先設定起迄日期再調整診次。");
  };

  const handleDeletePeriod = (periodId: string) => {
    updateConfig((prev) => {
      const nextPeriods = prev.returnPeriods.filter((p) => p.id !== periodId);
      const prunedSchedules = prev.schedules.filter((s) =>
        isDateInReturnPeriods(s.date, nextPeriods),
      );
      return {
        ...prev,
        returnPeriods: nextPeriods,
        schedules: prunedSchedules,
      };
    });
  };

  const setDaySchedule = (
    dateStr: string,
    slots: SlotAssignments,
    note?: string,
  ) => {
    updateConfig((prev) => {
      const others = prev.schedules.filter((s) => s.date !== dateStr);
      if (!hasAnyAssignedSlot(slots)) {
        return { ...prev, schedules: others };
      }
      const nextList = [
        ...others,
        {
          date: dateStr,
          slots: {
            morning: slots.morning ?? null,
            afternoon: slots.afternoon ?? null,
            evening: slots.evening ?? null,
          },
          note: note?.trim() || undefined,
        },
      ].sort((a, b) => a.date.localeCompare(b.date));
      return { ...prev, schedules: nextList };
    });
  };

  const setSingleSlot = (
    dateStr: string,
    sessionKey: SessionKey,
    doctor: SlotDoctor,
  ) => {
    const existing = scheduleByDate.get(dateStr);
    const nextSlots: SlotAssignments = {
      ...(existing?.slots ?? EMPTY_SLOTS),
      [sessionKey]: doctor,
    };
    setDaySchedule(dateStr, nextSlots, existing?.note);
  };

  const setWholeDayDoctor = (dateStr: string, doctor: SlotDoctor) => {
    const existing = scheduleByDate.get(dateStr);
    setDaySchedule(
      dateStr,
      { morning: doctor, afternoon: doctor, evening: doctor },
      existing?.note,
    );
  };

  const handleClearPeriodSchedules = () => {
    if (!activePeriod) return;
    const rangeSet = new Set(activePeriodDates);
    updateConfig((prev) => ({
      ...prev,
      schedules: prev.schedules.filter((s) => !rangeSet.has(s.date)),
    }));
    showToast("success", "已清空此檔期內所有診次為休診。");
  };

  /**
   * Copies a source week's weekday pattern (Mon..Sun) to either the next week
   * or all remaining weeks strictly within the activePeriod's endDate.
   */
  const handleRepeatWeekWithinPeriod = (
    sourceWeekIndex: number,
    mode: "next-only" | "all-remaining",
  ) => {
    if (!activePeriod) return;
    const sourceWeek = activePeriodWeeks.find(
      (w) => w.weekIndex === sourceWeekIndex,
    );
    if (!sourceWeek) return;

    // Map weekday (0..6) -> slots from sourceWeek
    const patternByWeekday = new Map<
      number,
      { slots: SlotAssignments; note?: string }
    >();
    let hasAnySlot = false;
    for (const d of sourceWeek.dates) {
      const { weekday } = parseDateParts(d);
      const entry = scheduleByDate.get(d);
      const slots = entry ? { ...entry.slots } : { ...EMPTY_SLOTS };
      if (hasAnyAssignedSlot(slots)) hasAnySlot = true;
      patternByWeekday.set(weekday, { slots, note: entry?.note });
    }

    if (!hasAnySlot) {
      showToast(
        "error",
        `第 ${sourceWeekIndex} 週目前全部都是休診，請先排好診次再依此類推。`,
      );
      return;
    }

    const targetWeeks =
      mode === "next-only"
        ? activePeriodWeeks.filter((w) => w.weekIndex === sourceWeekIndex + 1)
        : activePeriodWeeks.filter((w) => w.weekIndex > sourceWeekIndex);

    if (targetWeeks.length === 0) {
      showToast("error", "此檔期後方已無其他週次可套用。");
      return;
    }

    let updatedCount = 0;
    updateConfig((prev) => {
      const map = new Map<string, ScheduleDay>();
      for (const s of prev.schedules) map.set(s.date, s);

      for (const tw of targetWeeks) {
        for (const targetDate of tw.dates) {
          const { weekday } = parseDateParts(targetDate);
          const source = patternByWeekday.get(weekday);
          if (!source) continue;
          updatedCount += 1;
          if (hasAnyAssignedSlot(source.slots)) {
            map.set(targetDate, {
              date: targetDate,
              slots: { ...source.slots },
              note: source.note,
            });
          } else {
            map.delete(targetDate);
          }
        }
      }

      return {
        ...prev,
        schedules: Array.from(map.values()).sort((a, b) =>
          a.date.localeCompare(b.date),
        ),
      };
    });

    showToast(
      "success",
      mode === "all-remaining"
        ? `已將第 ${sourceWeekIndex} 週的班表依此類推套用至本檔期後續全部 ${targetWeeks.length} 週（共 ${updatedCount} 天，止於 ${formatShortDate(activePeriod.endDate)}），記得按「儲存設定」生效！`
        : `已將第 ${sourceWeekIndex} 週班表套用至第 ${sourceWeekIndex + 1} 週（不超過 ${formatShortDate(activePeriod.endDate)}），記得按「儲存設定」生效！`,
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
      const normalized = normalizeClinicConfigData(parsed);
      setConfig(normalized);
      if (normalized.returnPeriods[0]) {
        setSelectedPeriodId(normalized.returnPeriods[0].id);
      }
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
    if (defaultConfig.returnPeriods[0]) {
      setSelectedPeriodId(defaultConfig.returnPeriods[0].id);
    }
    setDirty(true);
    showToast("success", "已還原為系統初始設定（12/21–1/9），請按「儲存設定」確認。");
  };

  // Password Gate Screen
  if (!authedPin) {
    return (
      <div className="bg-herbal-paper flex min-h-screen flex-col items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm rounded-3xl border border-[#E6DFD3] bg-white p-7 shadow-lg shadow-[#244538]/5">
          <div className="flex flex-col items-center text-center">
            <Image
              src="/huisheng-logo.png"
              alt="惠生中醫診所經典標誌"
              width={52}
              height={64}
              className="h-14 w-auto object-contain"
            />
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
                管理密碼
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
            { id: "schedule" as const, label: "1. 返台排班", icon: CalendarIcon },
            { id: "announcement" as const, label: "2. 休診公告", icon: AlertTriangle },
            { id: "contact" as const, label: "3. 連結與地址", icon: MapPin },
            { id: "sync" as const, label: "4. 同步與備份", icon: Database },
            { id: "line" as const, label: "5. LINE 推播", icon: Bell },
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
        {/* TAB 1 (Default): 2-Step Return Period & In-Range Schedule Editor */}
        {activeTab === "schedule" && (
          <div className="space-y-6">
            {/* STEP 1: Define Return Consultation Date Range */}
            <div className="rounded-3xl border-2 border-[#244538]/20 bg-white p-5 shadow-xs sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#244538] px-3 py-0.5 text-[11px] font-bold tracking-wider text-white">
                    <CalendarRange className="h-3.5 w-3.5" />
                    步驟一
                  </span>
                  <h2 className="font-serif-tc mt-2 text-lg font-bold text-[#1F2723] sm:text-xl">
                    填寫返台看診日期區間（幾號到幾號）
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#5F6A64]">
                    先設定這次回國看診的起迄日期，<strong>不在此期間內的所有日期將自動視為休診</strong>，不需要額外操作或調整。
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleAddReturnPeriod}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#C5DBD0] bg-[#E9F1ED] px-3 py-2 text-xs font-semibold text-[#1F4033] hover:brightness-95"
                >
                  <Plus className="h-3.5 w-3.5" />
                  新增下一波檔期
                </button>
              </div>

              {config.returnPeriods.length === 0 ? (
                <div className="mt-4 rounded-2xl border border-dashed border-[#D8CFC0] bg-[#FAF7F2] p-5 text-center text-xs text-[#6B756F]">
                  目前未設定任何返台看診期間（全站將顯示「目前休診中」）。
                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={handleAddReturnPeriod}
                      className="rounded-xl bg-[#244538] px-4 py-2 text-xs font-semibold text-white"
                    >
                      新增返台看診日期區間
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {config.returnPeriods.map((period, idx) => {
                    const isSelected = activePeriod?.id === period.id;
                    const daysCount = getDatesInRange(
                      period.startDate,
                      period.endDate,
                    ).length;

                    return (
                      <div
                        key={period.id}
                        onClick={() => setSelectedPeriodId(period.id)}
                        className={`cursor-pointer rounded-2xl border p-4 transition ${
                          isSelected
                            ? "border-[#244538] bg-[#F5F9F7] shadow-2xs"
                            : "border-[#E6DFD3] bg-[#FAF7F2] hover:border-[#C5DBD0]"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                isSelected
                                  ? "bg-[#244538] text-white"
                                  : "bg-[#E4DDD1] text-[#4E5953]"
                              }`}
                            >
                              {config.returnPeriods.length > 1
                                ? `第 ${idx + 1} 波返台檔期`
                                : "本次返台看診期間"}
                            </span>
                            <span className="text-xs font-semibold text-[#244538]">
                              共 {daysCount} 天
                            </span>
                          </div>

                          {config.returnPeriods.length > 1 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeletePeriod(period.id);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#FDF0F0] px-2.5 py-1 text-[11px] font-semibold text-[#992B2B]"
                            >
                              <Trash2 className="h-3 w-3" />
                              刪除此檔期
                            </button>
                          )}
                        </div>

                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-[#4E5953]">
                              開始看診日期
                            </label>
                            <input
                              type="date"
                              value={period.startDate}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) =>
                                updatePeriodRange(
                                  period.id,
                                  "startDate",
                                  e.target.value,
                                )
                              }
                              className="w-full rounded-xl border border-[#CFC7B9] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#1F2723] outline-none focus:border-[#244538]"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-[#4E5953]">
                              結束看診日期
                            </label>
                            <input
                              type="date"
                              value={period.endDate}
                              min={period.startDate}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) =>
                                updatePeriodRange(
                                  period.id,
                                  "endDate",
                                  e.target.value,
                                )
                              }
                              className="w-full rounded-xl border border-[#CFC7B9] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#1F2723] outline-none focus:border-[#244538]"
                            />
                          </div>
                        </div>

                        <div className="mt-3">
                          <label className="mb-1 block text-xs font-semibold text-[#4E5953]">
                            檔期備註（選填・尚未排定班表時將顯示於首頁卡片）
                          </label>
                          <input
                            type="text"
                            value={period.label ?? ""}
                            placeholder="例如：預計 1 月初確認排班後公告詳細診表"
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              updateConfig((prev) => ({
                                ...prev,
                                returnPeriods: prev.returnPeriods.map((p) =>
                                  p.id === period.id
                                    ? { ...p, label: nextVal }
                                    : p,
                                ),
                              }));
                            }}
                            className="w-full rounded-xl border border-[#CFC7B9] bg-white px-3.5 py-2 text-xs text-[#1F2723] outline-none focus:border-[#244538]"
                          />
                        </div>

                        <p className="mt-2.5 text-xs text-[#5F6A64]">
                          看診範圍：
                          <strong className="text-[#1F2723]">
                            {formatShortDate(period.startDate)} ～{" "}
                            {formatShortDate(period.endDate)}
                          </strong>
                          （範圍外日期自動休診）
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* STEP 2: Edit ONLY the Dates Inside the Selected Return Period */}
            {activePeriod && (
              <div className="rounded-3xl border border-[#E6DFD3] bg-white p-5 shadow-xs sm:p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#A85D38] px-3 py-0.5 text-[11px] font-bold tracking-wider text-white">
                      步驟二
                    </span>
                    <h2 className="font-serif-tc mt-2 text-lg font-bold text-[#1F2723] sm:text-xl">
                      調整期間內每日三診班表（
                      {formatShortDate(activePeriod.startDate)} ～{" "}
                      {formatShortDate(activePeriod.endDate)}）
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-[#5F6A64]">
                      下方<strong>只列出您設定的這段看診期間</strong>。每天的早／午／晚診可自由指定「林」或「余」，維持「休」即自動休診空白。
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleClearPeriodSchedules}
                    className="inline-flex shrink-0 items-center gap-1 self-start rounded-xl border border-[#EAC6C6] bg-[#FDF2F2] px-3 py-2 text-xs font-semibold text-[#992B2B]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    清空此期間為休診
                  </button>
                </div>

                {/* One-Tap Repeat Week 1 to Rest of Period */}
                {activePeriodWeeks.length > 1 && (
                  <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-[#CFE0D6] bg-[#F2F8F5] p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="text-xs leading-relaxed text-[#1F4033]">
                      <div className="flex items-center gap-1.5 font-bold">
                        <Repeat className="h-4 w-4 text-[#244538]" />
                        快速排班：下週依此類推（自動止於{" "}
                        {formatShortDate(activePeriod.endDate)}）
                      </div>
                      <p className="mt-0.5 text-[#4E5953]">
                        排好第 1 週後，按一下即可把週一～週日的早／午／晚診規則套用到本期間後續全部週次。
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleRepeatWeekWithinPeriod(1, "all-remaining")
                      }
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#244538] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1B352B]"
                    >
                      <Repeat className="h-3.5 w-3.5" />
                      第 1 週依此類推套用全檔期
                    </button>
                  </div>
                )}

                {/* Legend */}
                <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-[#5F6A64]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block rounded bg-[#244538] px-1.5 py-0.5 text-[11px] font-bold text-white">
                      林
                    </span>
                    林胡弘 醫師
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block rounded bg-[#A85D38] px-1.5 py-0.5 text-[11px] font-bold text-white">
                      余
                    </span>
                    余佳學 醫師
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block rounded bg-[#EFEAE0] px-1.5 py-0.5 text-[11px] font-bold text-[#5F6A64]">
                      休
                    </span>
                    該診次休診（空白）
                  </span>
                </div>

                {/* Weeks strictly inside activePeriod */}
                <div className="mt-5 space-y-6">
                  {activePeriodWeeks.map((week) => {
                    const hasNextWeek = week.weekIndex < activePeriodWeeks.length;
                    return (
                      <div
                        key={week.weekIndex}
                        className="rounded-2xl border border-[#E6DFD3] bg-[#FAF7F2]/70 p-3.5 sm:p-4"
                      >
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#E6DFD3] pb-2.5">
                          <div className="text-sm font-bold text-[#1F2723]">
                            第 {week.weekIndex} 週：
                            {formatShortDate(week.dates[0])}
                            {week.dates.length > 1 &&
                              ` — ${formatShortDate(week.dates[week.dates.length - 1])}`}
                          </div>

                          {hasNextWeek && (
                            <button
                              type="button"
                              onClick={() =>
                                handleRepeatWeekWithinPeriod(
                                  week.weekIndex,
                                  "next-only",
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-[#C5DBD0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#244538] hover:bg-[#E9F1ED]"
                            >
                              <Repeat className="h-3 w-3" />
                              套用到第 {week.weekIndex + 1} 週
                            </button>
                          )}
                        </div>

                        {/* Desktop Header */}
                        <div className="mb-2 hidden grid-cols-12 gap-2 px-3 text-xs font-semibold text-[#6B756F] md:grid">
                          <div className="col-span-3">日期</div>
                          <div className="col-span-3 text-center">
                            早診 (09:00-12:00)
                          </div>
                          <div className="col-span-3 text-center">
                            午診 (14:30-17:30)
                          </div>
                          <div className="col-span-3 text-center">
                            晚診 (18:00-20:30)
                          </div>
                        </div>

                        <div className="space-y-2">
                          {week.dates.map((dateStr) => {
                            const entry = scheduleByDate.get(dateStr);
                            const slots = entry?.slots ?? EMPTY_SLOTS;
                            const { weekday } = parseDateParts(dateStr);
                            const isOpen = hasAnyAssignedSlot(slots);

                            return (
                              <div
                                key={dateStr}
                                className={`rounded-2xl border p-3 transition ${
                                  isOpen
                                    ? "border-[#DFD6C7] bg-white"
                                    : "border-[#EFEAE0] bg-[#FAF8F4]/70"
                                }`}
                              >
                                <div className="grid grid-cols-1 gap-2 md:grid-cols-12 md:items-center">
                                  <div className="flex items-center justify-between md:col-span-3">
                                    <span
                                      className={`text-sm font-bold ${
                                        weekday === 0
                                          ? "text-[#A85D38]"
                                          : "text-[#1F2723]"
                                      }`}
                                    >
                                      {formatShortDate(dateStr)}
                                    </span>
                                    <div className="flex items-center gap-1 md:hidden">
                                      {isOpen && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setWholeDayDoctor(dateStr, null)
                                          }
                                          className="rounded-lg bg-[#FDF0F0] px-2 py-0.5 text-[11px] font-semibold text-[#992B2B]"
                                        >
                                          全休
                                        </button>
                                      )}
                                    </div>
                                  </div>

                                  {SESSION_TIMES.map((s) => {
                                    const assigned = slots[s.key];
                                    return (
                                      <div
                                        key={s.key}
                                        className="flex items-center justify-between gap-2 md:col-span-3 md:justify-center"
                                      >
                                        <span className="w-10 shrink-0 text-xs font-semibold text-[#5F6A64] md:hidden">
                                          {s.label}
                                        </span>
                                        <div className="grid flex-1 grid-cols-3 gap-1 rounded-xl border border-[#E6DFD3] bg-[#FAF7F2] p-1 md:w-full md:flex-none">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setSingleSlot(dateStr, s.key, null)
                                            }
                                            className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                                              assigned === null
                                                ? "bg-[#E6E0D5] text-[#4E5953]"
                                                : "text-[#9AA39D] hover:bg-white"
                                            }`}
                                          >
                                            休
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setSingleSlot(dateStr, s.key, "lin")
                                            }
                                            className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                                              assigned === "lin"
                                                ? "bg-[#244538] text-white shadow-2xs"
                                                : "text-[#244538] hover:bg-[#E9F1ED]"
                                            }`}
                                          >
                                            林
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setSingleSlot(dateStr, s.key, "yu")
                                            }
                                            className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                                              assigned === "yu"
                                                ? "bg-[#A85D38] text-white shadow-2xs"
                                                : "text-[#8A4725] hover:bg-[#FBF0E8]"
                                            }`}
                                          >
                                            余
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>

                                {isOpen && (
                                  <div className="mt-2 flex items-center gap-2">
                                    <input
                                      type="text"
                                      value={entry?.note ?? ""}
                                      onChange={(e) =>
                                        setDaySchedule(
                                          dateStr,
                                          slots,
                                          e.target.value,
                                        )
                                      }
                                      placeholder="當日備註（選填，例如：返台首日、晚診休診）"
                                      className="flex-1 rounded-xl border border-[#EAE3D7] bg-[#FAF7F2] px-3 py-1.5 text-xs outline-none focus:border-[#244538] focus:bg-white"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setWholeDayDoctor(dateStr, null)
                                      }
                                      className="hidden shrink-0 rounded-lg px-2 py-1 text-[11px] font-medium text-[#8B948E] hover:bg-[#FDF0F0] hover:text-[#992B2B] md:inline-block"
                                    >
                                      設為全休
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: Announcement Editor */}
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
                            "因應颱風來襲，新竹市政府宣布停止上班上課，本診所今日同步休診一天，已預約病患請留意本網站後續公告，外出請注意安全。",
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
                    線上預約掛號網址（點擊時將另開新分頁）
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
                    placeholder="https://..."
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
                      value={config.contact.lineUrl ?? ""}
                      onChange={(e) =>
                        updateConfig((prev) => ({
                          ...prev,
                          contact: { ...prev.contact, lineUrl: e.target.value },
                        }))
                      }
                      placeholder="https://line.me/R/ti/p/@356roshr"
                      className="w-full rounded-xl border border-[#DDD5C7] bg-[#FAF7F2] px-3.5 py-2.5 text-sm outline-none focus:border-[#244538] focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#4E5953]">
                      官方 LINE ID 顯示文字
                    </label>
                    <input
                      type="text"
                      value={config.contact.lineIdLabel ?? ""}
                      onChange={(e) =>
                        updateConfig((prev) => ({
                          ...prev,
                          contact: {
                            ...prev.contact,
                            lineIdLabel: e.target.value,
                          },
                        }))
                      }
                      placeholder="@356roshr"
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
                    placeholder="03-5250905"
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
                    Google 地圖定位關鍵字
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
        {/* TAB 5: LINE Active Audience & Precision Broadcast */}
        {activeTab === "line" && (
          <LineAudiencePanel
            authedPin={authedPin}
            config={config}
            showToast={showToast}
          />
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
