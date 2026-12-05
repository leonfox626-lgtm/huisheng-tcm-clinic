"use client";

import { useMemo, useState } from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Filter,
  List,
  Sparkles,
} from "lucide-react";
import {
  formatMonthLabel,
  formatShortDate,
  getDoctorsOnDay,
  getMonthCalendarCells,
  parseDateParts,
} from "@/lib/date-utils";
import { isDateInReturnPeriods } from "@/lib/normalize-config";
import {
  SESSION_TIMES,
  type DoctorId,
  type DoctorProfile,
  type ReturnPeriod,
  type ScheduleDay,
} from "@/types/clinic";

interface ScheduleSectionProps {
  doctors: DoctorProfile[];
  returnPeriods: ReturnPeriod[];
  schedules: ScheduleDay[];
  todayStr: string;
}

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];
const MONTH_CHINESE = [
  "",
  "一月",
  "二月",
  "三月",
  "四月",
  "五月",
  "六月",
  "七月",
  "八月",
  "九月",
  "十月",
  "十一月",
  "十二月",
];

function formatCompactMonth(year: number, month: number): string {
  return `${year} ${MONTH_CHINESE[month] ?? `${month}月`}`;
}

function getDoctorBadgeStyle(doctorId: DoctorId) {
  if (doctorId === "lin") {
    return {
      pill: "bg-[#244538] text-white",
      soft: "bg-[#E9F1ED] text-[#1F4033] border-[#C5DBD0]",
      dot: "bg-[#244538]",
      char: "林",
      shortName: "林醫師",
      fullName: "林胡弘 醫師",
    };
  }
  return {
    pill: "bg-[#A85D38] text-white",
    soft: "bg-[#FBF0E8] text-[#8A4725] border-[#EACCB8]",
    dot: "bg-[#A85D38]",
    char: "余",
    shortName: "余醫師",
    fullName: "余佳學 醫師",
  };
}

export default function ScheduleSection({
  doctors,
  returnPeriods,
  schedules,
  todayStr,
}: ScheduleSectionProps) {
  const initialYM = useMemo(() => {
    const upcomingPeriod =
      returnPeriods.find((p) => p.endDate >= todayStr) ?? returnPeriods[0];
    if (upcomingPeriod) {
      const { year, month } = parseDateParts(upcomingPeriod.startDate);
      return { year, month };
    }
    const upcoming = schedules.find((s) => s.date >= todayStr) ?? schedules[0];
    if (upcoming) {
      const { year, month } = parseDateParts(upcoming.date);
      return { year, month };
    }
    const { year, month } = parseDateParts(todayStr);
    return { year, month };
  }, [returnPeriods, schedules, todayStr]);

  const [viewYear, setViewYear] = useState(initialYM.year);
  const [viewMonth, setViewMonth] = useState(initialYM.month);
  const [doctorFilter, setDoctorFilter] = useState<"all" | DoctorId>("all");
  const [viewMode, setViewMode] = useState<"both" | "calendar" | "list">("both");
  const [selectedDate, setSelectedDate] = useState<string | null>(
    schedules.find((s) => s.date >= todayStr)?.date ??
      returnPeriods[0]?.startDate ??
      schedules[0]?.date ??
      null,
  );

  const doctorMap = useMemo(() => {
    const map = new Map<DoctorId, DoctorProfile>();
    for (const doc of doctors) map.set(doc.id, doc);
    return map;
  }, [doctors]);

  // Only allow schedules inside configured returnPeriods (outside = always 休診)
  const inPeriodSchedules = useMemo<ScheduleDay[]>(() => {
    if (returnPeriods.length === 0) return [];
    return schedules.filter((s) => isDateInReturnPeriods(s.date, returnPeriods));
  }, [schedules, returnPeriods]);

  // When filtering by a single doctor, mask out other doctor's slots cleanly
  const filteredSchedules = useMemo<ScheduleDay[]>(() => {
    if (doctorFilter === "all") return inPeriodSchedules;
    return inPeriodSchedules
      .map((s) => ({
        ...s,
        slots: {
          morning: s.slots.morning === doctorFilter ? doctorFilter : null,
          afternoon: s.slots.afternoon === doctorFilter ? doctorFilter : null,
          evening: s.slots.evening === doctorFilter ? doctorFilter : null,
        },
      }))
      .filter((s) => getDoctorsOnDay(s).length > 0);
  }, [inPeriodSchedules, doctorFilter]);

  const scheduleByDate = useMemo(() => {
    const map = new Map<string, ScheduleDay>();
    for (const s of filteredSchedules) map.set(s.date, s);
    return map;
  }, [filteredSchedules]);

  const stints = useMemo(() => {
    return returnPeriods.map((period) => {
      const days = filteredSchedules.filter(
        (s) => s.date >= period.startDate && s.date <= period.endDate,
      );
      const docSet = new Set<DoctorId>();
      for (const d of days) {
        for (const id of getDoctorsOnDay(d)) docSet.add(id);
      }
      return {
        id: period.id,
        startDate: period.startDate,
        endDate: period.endDate,
        label: period.label,
        doctors: Array.from(docSet),
        days,
      };
    });
  }, [returnPeriods, filteredSchedules]);

  const calendarCells = useMemo(
    () => getMonthCalendarCells(viewYear, viewMonth),
    [viewYear, viewMonth],
  );

  const currentMonthSchedules = useMemo(() => {
    const prefix = `${viewYear}-${String(viewMonth).padStart(2, "0")}-`;
    return filteredSchedules.filter((s) => s.date.startsWith(prefix));
  }, [filteredSchedules, viewYear, viewMonth]);

  const prevYM = useMemo(
    () =>
      viewMonth === 1
        ? { year: viewYear - 1, month: 12 }
        : { year: viewYear, month: viewMonth - 1 },
    [viewYear, viewMonth],
  );

  const nextYM = useMemo(
    () =>
      viewMonth === 12
        ? { year: viewYear + 1, month: 1 }
        : { year: viewYear, month: viewMonth + 1 },
    [viewYear, viewMonth],
  );

  const prevHasSchedules = useMemo(() => {
    const prefix = `${prevYM.year}-${String(prevYM.month).padStart(2, "0")}-`;
    return filteredSchedules.some((s) => s.date.startsWith(prefix));
  }, [filteredSchedules, prevYM]);

  const nextHasSchedules = useMemo(() => {
    const prefix = `${nextYM.year}-${String(nextYM.month).padStart(2, "0")}-`;
    return filteredSchedules.some((s) => s.date.startsWith(prefix));
  }, [filteredSchedules, nextYM]);

  const selectedSchedule = selectedDate
    ? scheduleByDate.get(selectedDate) ?? null
    : null;

  const goPrevMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const jumpToDate = (dateStr: string) => {
    const { year, month } = parseDateParts(dateStr);
    setViewYear(year);
    setViewMonth(month);
    setSelectedDate(dateStr);
  };

  return (
    <section id="schedule" className="scroll-mt-24 py-14 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        {/* Section Heading */}
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#D9CFC0] bg-white/80 px-3.5 py-1 text-xs font-medium tracking-wider text-[#244538]">
              <CalendarIcon className="h-3.5 w-3.5" />
              海外返台駐診排班表
            </div>
            <h2 className="font-serif-tc mt-3 text-2xl font-bold tracking-tight text-[#1F2723] sm:text-3xl">
              近期返台看診檔期表
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#4E5953] sm:text-base">
              林胡弘醫師與余佳學醫師長居海外，每月定期返台看診。每日早／午／晚診皆清楚標示當診主治醫師，未排班時段即為休診。
            </p>
          </div>

          {/* Doctor Filter */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-xl border border-[#E6DFD3] bg-white p-1 shadow-xs">
              <button
                type="button"
                onClick={() => setDoctorFilter("all")}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition sm:text-sm ${
                  doctorFilter === "all"
                    ? "bg-[#1F2723] text-white"
                    : "text-[#4E5953] hover:bg-[#F4EFE6]"
                }`}
              >
                全部醫師
              </button>
              <button
                type="button"
                onClick={() => setDoctorFilter("lin")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition sm:text-sm ${
                  doctorFilter === "lin"
                    ? "bg-[#244538] text-white"
                    : "text-[#244538] hover:bg-[#E9F1ED]"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    doctorFilter === "lin" ? "bg-white" : "bg-[#244538]"
                  }`}
                />
                林胡弘醫師
              </button>
              <button
                type="button"
                onClick={() => setDoctorFilter("yu")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition sm:text-sm ${
                  doctorFilter === "yu"
                    ? "bg-[#A85D38] text-white"
                    : "text-[#8A4725] hover:bg-[#FBF0E8]"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    doctorFilter === "yu" ? "bg-white" : "bg-[#A85D38]"
                  }`}
                />
                余佳學醫師
              </button>
            </div>
          </div>
        </div>

        {/* Return Stints Overview Strip */}
        <div className="mt-7">
          <div className="mb-3 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[#5F6A64] uppercase">
              <Sparkles className="h-3.5 w-3.5 text-[#A85D38]" />
              已公告返台檔期快速導覽（點擊切換月份）
            </span>
            <div className="hidden items-center gap-1 rounded-lg border border-[#E6DFD3] bg-white p-0.5 text-xs sm:inline-flex">
              <button
                type="button"
                onClick={() => setViewMode("both")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  viewMode === "both"
                    ? "bg-[#F3EDE2] text-[#1F2723]"
                    : "text-[#6D7771] hover:text-[#1F2723]"
                }`}
              >
                並排檢視
              </button>
              <button
                type="button"
                onClick={() => setViewMode("calendar")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                  viewMode === "calendar"
                    ? "bg-[#F3EDE2] text-[#1F2723]"
                    : "text-[#6D7771] hover:text-[#1F2723]"
                }`}
              >
                <CalendarIcon className="h-3 w-3" />
                月曆
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                  viewMode === "list"
                    ? "bg-[#F3EDE2] text-[#1F2723]"
                    : "text-[#6D7771] hover:text-[#1F2723]"
                }`}
              >
                <List className="h-3 w-3" />
                時刻表
              </button>
            </div>
          </div>

          {stints.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D8CFC0] bg-white/70 p-6 text-center text-sm text-[#5F6A64]">
              目前尚未排定此篩選條件的返台看診日期，請留意本網站最新公告或稍後再查詢。
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {stints.map((stint) => {
                const isActiveRange =
                  stint.startDate <= todayStr && stint.endDate >= todayStr;
                const isPendingSchedule = stint.days.length === 0;
                return (
                  <button
                    key={stint.id}
                    type="button"
                    onClick={() => jumpToDate(stint.startDate)}
                    className={`group flex flex-col items-start rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md ${
                      isPendingSchedule
                        ? "border-dashed border-[#D8C5B0] bg-[#FDFBF7] hover:border-[#A85D38]/50"
                        : "border-[#E2D9CA] bg-white hover:border-[#244538]/40"
                    }`}
                  >
                    <div className="flex w-full flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1.5">
                        {isPendingSchedule ? (
                          <span className="inline-flex items-center rounded-full bg-[#FBF0E8] px-2.5 py-0.5 text-xs font-semibold text-[#A85D38]">
                            排班確認中
                          </span>
                        ) : (
                          stint.doctors.map((docId) => {
                            const style = getDoctorBadgeStyle(docId);
                            const doc = doctorMap.get(docId);
                            return (
                              <span
                                key={docId}
                                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${style.pill}`}
                              >
                                {doc?.name ?? style.fullName}
                              </span>
                            );
                          })
                        )}
                      </div>
                      {isPendingSchedule ? (
                        <span className="text-xs font-medium text-[#8A6D53]">
                          預計返台檔期
                        </span>
                      ) : isActiveRange ? (
                        <span className="rounded-full bg-[#E9F1ED] px-2 py-0.5 text-[11px] font-semibold text-[#244538]">
                          本週看診中
                        </span>
                      ) : (
                        <span className="text-xs text-[#6B756F]">
                          共 {stint.days.length} 個門診日
                        </span>
                      )}
                    </div>
                    <div className="mt-2.5 text-base font-bold tracking-tight text-[#1F2723]">
                      {formatShortDate(stint.startDate)}
                      {stint.startDate !== stint.endDate &&
                        ` — ${formatShortDate(stint.endDate)}`}
                    </div>
                    <p className="mt-1 text-xs text-[#6B756F]">
                      {isPendingSchedule
                        ? stint.label?.trim() ||
                          "詳細早／午／晚診班表將於確認後公告"
                        : "點擊查看每日早／午／晚診醫師排班 →"}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Main Calendar + Weekly Timetable Grid */}
        <div
          className={`mt-8 grid gap-6 ${
            viewMode === "both" ? "lg:grid-cols-12" : "grid-cols-1"
          }`}
        >
          {/* Monthly Calendar */}
          {viewMode !== "list" && (
            <div
              className={`rounded-3xl border border-[#E6DFD3] bg-white p-4 shadow-xs sm:p-6 ${
                viewMode === "both" ? "lg:col-span-7" : ""
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-serif-tc text-xl font-bold text-[#1F2723]">
                  {formatMonthLabel(viewYear, viewMonth)}
                </h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={goPrevMonth}
                    aria-label={`切換至 ${formatCompactMonth(prevYM.year, prevYM.month)}`}
                    className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs transition ${
                      prevHasSchedules
                        ? "border-[#244538]/35 bg-[#E9F1ED] font-semibold text-[#244538] hover:bg-[#DCEAE3]"
                        : "border-[#E6DFD3] text-[#4E5953] hover:bg-[#F4EFE6]"
                    }`}
                  >
                    <ChevronLeft className="h-3.5 w-3.5 shrink-0" />
                    {prevHasSchedules && (
                      <span>{formatCompactMonth(prevYM.year, prevYM.month)}</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={goNextMonth}
                    aria-label={`切換至 ${formatCompactMonth(nextYM.year, nextYM.month)}`}
                    className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs transition ${
                      nextHasSchedules
                        ? "border-[#244538]/35 bg-[#E9F1ED] font-semibold text-[#244538] hover:bg-[#DCEAE3]"
                        : "border-[#E6DFD3] font-medium text-[#4E5953] hover:bg-[#F4EFE6]"
                    }`}
                  >
                    <span>{formatCompactMonth(nextYM.year, nextYM.month)}</span>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                  </button>
                </div>
              </div>

              {/* Legend */}
              <div className="mt-4 flex flex-wrap items-center gap-4 border-b border-[#EFEAE0] pb-3 text-xs text-[#5F6A64]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#244538]" />
                  林胡弘 醫師
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#A85D38]" />
                  余佳學 醫師
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-sm border border-[#244538] bg-[#FAF7F2]" />
                  今日
                </span>
                <span className="ml-auto hidden text-[11px] text-[#7A847E] sm:inline">
                  空白時段即為休診・點擊日期看詳情
                </span>
              </div>

              {/* Weekday Headers */}
              <div className="mt-3 grid grid-cols-7 text-center text-xs font-semibold text-[#76807A]">
                {WEEKDAYS.map((w, idx) => (
                  <div
                    key={w}
                    className={`py-2 ${
                      idx === 0
                        ? "text-[#A85D38]"
                        : idx === 6
                          ? "text-[#244538]"
                          : ""
                    }`}
                  >
                    週{w}
                  </div>
                ))}
              </div>

              {/* Calendar Grid */}
              <div className="mt-1 grid grid-cols-7 gap-1 sm:gap-1.5">
                {calendarCells.map((cell) => {
                  const sched = scheduleByDate.get(cell.date);
                  const isToday = cell.date === todayStr;
                  const isSelected = cell.date === selectedDate;
                  const hasAnySlot = Boolean(
                    sched &&
                      (sched.slots.morning ||
                        sched.slots.afternoon ||
                        sched.slots.evening),
                  );

                  return (
                    <button
                      key={cell.date}
                      type="button"
                      onClick={() => setSelectedDate(cell.date)}
                      className={`relative flex flex-col items-start rounded-2xl border p-1 text-left transition sm:p-1.5 ${
                        !cell.inMonth
                          ? "border-transparent bg-[#FAF8F4]/60 text-[#B7B2A8]"
                          : hasAnySlot
                            ? "border-[#DFD6C7] bg-[#FCFBF8] text-[#1F2723] hover:border-[#244538]/50"
                            : "border-[#F0EBE1] bg-white text-[#4E5953] hover:bg-[#FAF7F2]"
                      } ${isSelected ? "ring-2 ring-[#244538] ring-offset-1" : ""} ${
                        isToday && !isSelected ? "border-[#244538]" : ""
                      }`}
                    >
                      <span
                        className={`text-xs font-semibold sm:text-sm ${
                          isToday
                            ? "inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#1F2723] text-[11px] text-white"
                            : ""
                        }`}
                      >
                        {cell.day}
                      </span>

                      {/* Fixed 3-row alignment: top=早診, middle=午診, bottom=晚診; empty stays blank */}
                      <div className="mt-1.5 grid w-full grid-rows-3 gap-0.5 sm:gap-1">
                        {SESSION_TIMES.map((s) => {
                          const docId = sched ? sched.slots[s.key] : null;
                          if (!docId) {
                            return (
                              <div
                                key={s.key}
                                aria-hidden="true"
                                className="h-[18px] sm:h-[21px]"
                              />
                            );
                          }
                          const style = getDoctorBadgeStyle(docId);
                          return (
                            <div
                              key={s.key}
                              className={`flex h-[18px] items-center justify-between rounded-md px-1 text-[10px] leading-none font-semibold sm:h-[21px] sm:px-1.5 sm:text-[11px] ${style.pill}`}
                            >
                              <span>{s.label.slice(0, 1)}</span>
                              <span>{style.char}</span>
                            </div>
                          );
                        })}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Selected Day Detail Bar */}
              {selectedDate && (
                <div className="mt-5 rounded-2xl border border-[#E6DFD3] bg-[#FAF7F2] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-[#1F2723]">
                      {selectedDate}（週{parseDateParts(selectedDate).weekdayZh}）
                    </div>
                    {!selectedSchedule && (
                      <span className="rounded-full bg-[#E8E2D7] px-3 py-0.5 text-xs font-medium text-[#5F6A64]">
                        當日休診
                      </span>
                    )}
                  </div>

                  {selectedSchedule ? (
                    <div className="mt-3 grid gap-2 sm:grid-cols-3">
                      {SESSION_TIMES.map((s) => {
                        const docId = selectedSchedule.slots[s.key];
                        const style = docId ? getDoctorBadgeStyle(docId) : null;
                        return (
                          <div
                            key={s.key}
                            className={`rounded-xl border p-3 text-xs ${
                              style
                                ? `${style.soft}`
                                : "border-dashed border-[#DFD8CC] bg-white/60 text-[#979F9A]"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold">{s.label}</span>
                              <span className="inline-flex items-center gap-1 font-mono text-[11px] opacity-80">
                                <Clock className="h-3 w-3" />
                                {s.time}
                              </span>
                            </div>
                            <div className="mt-2 text-sm font-bold">
                              {docId && style
                                ? doctorMap.get(docId)?.name ?? style.fullName
                                : "休診"}
                            </div>
                          </div>
                        );
                      })}
                      {selectedSchedule.note && (
                        <p className="mt-1 text-xs text-[#8A4725] sm:col-span-3">
                          備註：{selectedSchedule.note}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-[#6B756F]">
                      該日無門診排班，請點選有標示早／午／晚診醫師的日期，或使用上方「返台檔期快速導覽」切換。
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Monthly Timetable List */}
          {viewMode !== "calendar" && (
            <div
              className={`rounded-3xl border border-[#E6DFD3] bg-white p-5 shadow-xs sm:p-6 ${
                viewMode === "both" ? "lg:col-span-5" : ""
              }`}
            >
              <div className="flex items-center justify-between border-b border-[#EFEAE0] pb-4">
                <div>
                  <h3 className="font-serif-tc text-xl font-bold text-[#1F2723]">
                    {viewMonth} 月門診時刻表
                  </h3>
                  <p className="mt-0.5 text-xs text-[#6B756F]">
                    {currentMonthSchedules.length > 0
                      ? `本月共排定 ${currentMonthSchedules.length} 個看診日`
                      : "本月目前無排定看診日，可切換其他月份檢視"}
                  </p>
                </div>
                <Filter className="h-4 w-4 text-[#76807A]" />
              </div>

              <div className="mt-4 max-h-[580px] space-y-2.5 overflow-y-auto pr-1">
                {currentMonthSchedules.length === 0 ? (
                  <div className="rounded-2xl bg-[#FAF7F2] p-6 text-center text-sm text-[#6B756F]">
                    {formatMonthLabel(viewYear, viewMonth)} 目前沒有門診排班。
                    {schedules.length > 0 && (
                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={() => jumpToDate(schedules[0].date)}
                          className="rounded-xl bg-[#244538] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1C382D]"
                        >
                          查看最近一次返台檔期
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  currentMonthSchedules.map((item) => {
                    const isSelected = selectedDate === item.date;
                    return (
                      <div
                        key={item.date}
                        onClick={() => setSelectedDate(item.date)}
                        className={`cursor-pointer rounded-2xl border p-3.5 transition ${
                          isSelected
                            ? "border-[#244538] bg-[#FAF7F2] shadow-xs"
                            : "border-[#EFEAE0] bg-white hover:border-[#D6CCBC] hover:bg-[#FCFBF8]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-[#1F2723]">
                              {formatShortDate(item.date)}
                            </span>
                            {item.date === todayStr && (
                              <span className="rounded-full bg-[#1F2723] px-2 py-0.5 text-[10px] font-semibold text-white">
                                今日
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-[#76807A]">
                            早 / 午 / 晚
                          </span>
                        </div>

                        <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center text-xs">
                          {SESSION_TIMES.map((s) => {
                            const docId = item.slots[s.key];
                            const style = docId
                              ? getDoctorBadgeStyle(docId)
                              : null;
                            return (
                              <div
                                key={s.key}
                                className={`rounded-xl border px-2 py-2 font-medium ${
                                  style
                                    ? style.soft
                                    : "border-transparent bg-[#F5F2EC] text-[#A2ABA5]"
                                }`}
                              >
                                <div className="text-[10px] opacity-80">
                                  {s.label}
                                </div>
                                <div className="mt-0.5 font-bold">
                                  {style ? style.shortName : "休診"}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {item.note && (
                          <p className="mt-2 text-xs text-[#8A4725]">
                            ※ {item.note}
                          </p>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
