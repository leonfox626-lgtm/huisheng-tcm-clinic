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
  getMonthCalendarCells,
  groupIntoReturnStints,
  parseDateParts,
} from "@/lib/date-utils";
import {
  SESSION_TIMES,
  type DoctorId,
  type DoctorProfile,
  type ScheduleDay,
} from "@/types/clinic";

interface ScheduleSectionProps {
  doctors: DoctorProfile[];
  schedules: ScheduleDay[];
  todayStr: string;
}

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

function getDoctorBadgeStyle(doctorId: DoctorId) {
  if (doctorId === "lin") {
    return {
      pill: "bg-[#244538] text-white",
      soft: "bg-[#E9F1ED] text-[#1F4033] border-[#C5DBD0]",
      dot: "bg-[#244538]",
      ring: "ring-[#244538]/30",
      shortName: "林醫師",
      fullName: "林胡弘 醫師",
    };
  }
  return {
    pill: "bg-[#A85D38] text-white",
    soft: "bg-[#FBF0E8] text-[#8A4725] border-[#EACCB8]",
    dot: "bg-[#A85D38]",
    ring: "ring-[#A85D38]/30",
    shortName: "余醫師",
    fullName: "余佳學 醫師",
  };
}

export default function ScheduleSection({
  doctors,
  schedules,
  todayStr,
}: ScheduleSectionProps) {
  // Choose initial month based on first upcoming schedule or current Taipei month
  const initialYM = useMemo(() => {
    const upcoming = schedules.find((s) => s.date >= todayStr) ?? schedules[0];
    if (upcoming) {
      const { year, month } = parseDateParts(upcoming.date);
      return { year, month };
    }
    const { year, month } = parseDateParts(todayStr);
    return { year, month };
  }, [schedules, todayStr]);

  const [viewYear, setViewYear] = useState(initialYM.year);
  const [viewMonth, setViewMonth] = useState(initialYM.month);
  const [doctorFilter, setDoctorFilter] = useState<"all" | DoctorId>("all");
  const [viewMode, setViewMode] = useState<"both" | "calendar" | "list">("both");
  const [selectedDate, setSelectedDate] = useState<string | null>(
    schedules.find((s) => s.date >= todayStr)?.date ?? schedules[0]?.date ?? null,
  );

  const doctorMap = useMemo(() => {
    const map = new Map<DoctorId, DoctorProfile>();
    for (const doc of doctors) map.set(doc.id, doc);
    return map;
  }, [doctors]);

  const filteredSchedules = useMemo(() => {
    if (doctorFilter === "all") return schedules;
    return schedules.filter((s) => s.doctorId === doctorFilter);
  }, [schedules, doctorFilter]);

  const scheduleByDate = useMemo(() => {
    const map = new Map<string, ScheduleDay>();
    for (const s of filteredSchedules) map.set(s.date, s);
    return map;
  }, [filteredSchedules]);

  const stints = useMemo(
    () => groupIntoReturnStints(filteredSchedules),
    [filteredSchedules],
  );

  const calendarCells = useMemo(
    () => getMonthCalendarCells(viewYear, viewMonth),
    [viewYear, viewMonth],
  );

  const currentMonthSchedules = useMemo(() => {
    const prefix = `${viewYear}-${String(viewMonth).padStart(2, "0")}-`;
    return filteredSchedules.filter((s) => s.date.startsWith(prefix));
  }, [filteredSchedules, viewYear, viewMonth]);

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
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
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
              林胡弘醫師與余佳學醫師長居海外，每月輪流返台看診 1～2 週。兩位醫師看診檔期錯開不重疊，請依下方日曆與時刻表安排您的就診時間。
            </p>
          </div>

          {/* Filter & View Switch */}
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
              目前尚未排定此篩選條件的返台看診日期，請留意官方 LINE 或稍後再查詢。
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {stints.map((stint) => {
                const style = getDoctorBadgeStyle(stint.doctorId);
                const doc = doctorMap.get(stint.doctorId);
                const isActiveRange =
                  stint.startDate <= todayStr && stint.endDate >= todayStr;
                return (
                  <button
                    key={stint.id}
                    type="button"
                    onClick={() => jumpToDate(stint.startDate)}
                    className={`group flex flex-col items-start rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md ${style.soft}`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${style.pill}`}
                      >
                        {doc?.name ?? style.fullName}
                      </span>
                      {isActiveRange ? (
                        <span className="rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-[#244538] shadow-xs">
                          本週看診中
                        </span>
                      ) : (
                        <span className="text-xs opacity-75">
                          共 {stint.days.length} 個門診日
                        </span>
                      )}
                    </div>
                    <div className="mt-2.5 text-base font-bold tracking-tight text-[#1F2723]">
                      {formatShortDate(stint.startDate)}
                      {stint.startDate !== stint.endDate &&
                        ` — ${formatShortDate(stint.endDate)}`}
                    </div>
                    <p className="mt-1 text-xs opacity-80">
                      點擊於月曆查看每日早／午／晚診時段 →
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
              className={`rounded-3xl border border-[#E6DFD3] bg-white p-5 shadow-xs sm:p-6 ${
                viewMode === "both" ? "lg:col-span-7" : ""
              }`}
            >
              <div className="flex items-center justify-between">
                <h3 className="font-serif-tc text-xl font-bold text-[#1F2723]">
                  {formatMonthLabel(viewYear, viewMonth)}
                </h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={goPrevMonth}
                    aria-label="上個月"
                    className="rounded-xl border border-[#E6DFD3] p-2 text-[#4E5953] transition hover:bg-[#F4EFE6]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setViewYear(initialYM.year);
                      setViewMonth(initialYM.month);
                    }}
                    className="rounded-xl border border-[#E6DFD3] px-3 py-1.5 text-xs font-medium text-[#4E5953] transition hover:bg-[#F4EFE6]"
                  >
                    近期檔期
                  </button>
                  <button
                    type="button"
                    onClick={goNextMonth}
                    aria-label="下個月"
                    className="rounded-xl border border-[#E6DFD3] p-2 text-[#4E5953] transition hover:bg-[#F4EFE6]"
                  >
                    <ChevronRight className="h-4 w-4" />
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
                  點擊日期可查看當日詳細門診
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
                  const style = sched ? getDoctorBadgeStyle(sched.doctorId) : null;
                  const isToday = cell.date === todayStr;
                  const isSelected = cell.date === selectedDate;

                  return (
                    <button
                      key={cell.date}
                      type="button"
                      onClick={() => setSelectedDate(cell.date)}
                      className={`relative flex min-h-[68px] flex-col items-start justify-between rounded-2xl border p-1.5 text-left transition sm:min-h-[82px] sm:p-2 ${
                        !cell.inMonth
                          ? "border-transparent bg-[#FAF8F4]/60 text-[#B7B2A8]"
                          : sched && style
                            ? `${style.soft} hover:brightness-[0.98]`
                            : "border-[#F0EBE1] bg-white text-[#4E5953] hover:bg-[#FAF7F2]"
                      } ${isSelected ? "ring-2 ring-[#244538] ring-offset-1" : ""} ${
                        isToday && !isSelected ? "border-[#244538]" : ""
                      }`}
                    >
                      <div className="flex w-full items-center justify-between">
                        <span
                          className={`text-xs font-semibold sm:text-sm ${
                            isToday
                              ? "inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#1F2723] text-[11px] text-white"
                              : ""
                          }`}
                        >
                          {cell.day}
                        </span>
                        {sched && style && (
                          <span
                            className={`h-2 w-2 rounded-full sm:hidden ${style.dot}`}
                          />
                        )}
                      </div>

                      {sched && style ? (
                        <div className="mt-1 w-full space-y-1">
                          <div
                            className={`truncate rounded-md px-1.5 py-0.5 text-[10px] font-semibold sm:text-[11px] ${style.pill}`}
                          >
                            {style.shortName}
                          </div>
                          <div className="flex flex-wrap gap-0.5 text-[10px] font-medium">
                            {sched.slots.morning && (
                              <span className="rounded bg-white/85 px-1 text-[#1F2723]">
                                早
                              </span>
                            )}
                            {sched.slots.afternoon && (
                              <span className="rounded bg-white/85 px-1 text-[#1F2723]">
                                午
                              </span>
                            )}
                            {sched.slots.evening && (
                              <span className="rounded bg-white/85 px-1 text-[#1F2723]">
                                晚
                              </span>
                            )}
                          </div>
                        </div>
                      ) : (
                        cell.inMonth && (
                          <span className="text-[10px] text-[#B8B2A6]">休診</span>
                        )
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Selected Day Detail Bar */}
              {selectedDate && (
                <div className="mt-5 rounded-2xl border border-[#E6DFD3] bg-[#FAF7F2] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-[#1F2723]">
                      {selectedDate}（週{parseDateParts(selectedDate).weekdayZh}）
                    </div>
                    {selectedSchedule ? (
                      <span
                        className={`rounded-full px-3 py-0.5 text-xs font-semibold ${
                          getDoctorBadgeStyle(selectedSchedule.doctorId).pill
                        }`}
                      >
                        {doctorMap.get(selectedSchedule.doctorId)?.name ??
                          getDoctorBadgeStyle(selectedSchedule.doctorId).fullName}
                      </span>
                    ) : (
                      <span className="rounded-full bg-[#E8E2D7] px-3 py-0.5 text-xs font-medium text-[#5F6A64]">
                        當日無門診（休診）
                      </span>
                    )}
                  </div>

                  {selectedSchedule ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {SESSION_TIMES.map((s) => {
                        const open = selectedSchedule.slots[s.key];
                        return (
                          <div
                            key={s.key}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium ${
                              open
                                ? "border-[#C5DBD0] bg-white text-[#1F2723]"
                                : "border-transparent bg-[#EFEAE0]/70 text-[#979F9A] line-through"
                            }`}
                          >
                            <Clock className="h-3.5 w-3.5 text-[#244538]" />
                            <span>
                              {s.label} {s.time}
                            </span>
                            <span
                              className={`ml-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                open
                                  ? "bg-[#E9F1ED] text-[#244538]"
                                  : "bg-[#E3DDD2] text-[#7D8580]"
                              }`}
                            >
                              {open ? "看診" : "休診"}
                            </span>
                          </div>
                        );
                      })}
                      {selectedSchedule.note && (
                        <p className="mt-1 w-full text-xs text-[#8A4725]">
                          備註：{selectedSchedule.note}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-[#6B756F]">
                      該日醫師未排診，請點選有顏色標記的日期或上方「返台檔期快速導覽」查看最近看診日。
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Weekly / Monthly Timetable List */}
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

              <div className="mt-4 max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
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
                    const style = getDoctorBadgeStyle(item.doctorId);
                    const doc = doctorMap.get(item.doctorId);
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
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${style.pill}`}
                          >
                            {doc?.name ?? style.fullName}
                          </span>
                        </div>

                        <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center text-xs">
                          {SESSION_TIMES.map((s) => {
                            const open = item.slots[s.key];
                            return (
                              <div
                                key={s.key}
                                className={`rounded-xl px-2 py-1.5 font-medium ${
                                  open
                                    ? "bg-[#E9F1ED] text-[#1F4033]"
                                    : "bg-[#F5F2EC] text-[#A2ABA5]"
                                }`}
                              >
                                <div>{s.label}</div>
                                <div className="text-[10px] opacity-85">
                                  {open ? "看診" : "休診"}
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
