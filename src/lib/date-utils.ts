import type { DoctorId, ScheduleDay } from "@/types/clinic";

const WEEKDAY_ZH = ["日", "一", "二", "三", "四", "五", "六"];

export function parseDateParts(dateStr: string): {
  year: number;
  month: number;
  day: number;
  weekday: number;
  weekdayZh: string;
} {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const weekday = dt.getDay();
  return {
    year: y,
    month: m,
    day: d,
    weekday,
    weekdayZh: WEEKDAY_ZH[weekday] ?? "",
  };
}

export function formatShortDate(dateStr: string): string {
  const { month, day, weekdayZh } = parseDateParts(dateStr);
  return `${month}/${day}（${weekdayZh}）`;
}

export function formatMonthLabel(year: number, month: number): string {
  return `${year} 年 ${month} 月`;
}

export function toDateString(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function getMonthCalendarCells(
  year: number,
  month: number,
): Array<{ date: string; day: number; inMonth: boolean }> {
  const firstDay = new Date(year, month - 1, 1);
  const startWeekday = firstDay.getDay(); // 0 = Sun
  const daysInMonth = new Date(year, month, 0).getDate();
  const prevMonthDays = new Date(year, month - 1, 0).getDate();

  const cells: Array<{ date: string; day: number; inMonth: boolean }> = [];

  for (let i = startWeekday - 1; i >= 0; i--) {
    const day = prevMonthDays - i;
    const prevDate = new Date(year, month - 2, day);
    cells.push({
      date: toDateString(
        prevDate.getFullYear(),
        prevDate.getMonth() + 1,
        prevDate.getDate(),
      ),
      day,
      inMonth: false,
    });
  }

  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({
      date: toDateString(year, month, day),
      day,
      inMonth: true,
    });
  }

  const remaining = (7 - (cells.length % 7)) % 7;
  for (let day = 1; day <= remaining; day++) {
    const nextDate = new Date(year, month, day);
    cells.push({
      date: toDateString(
        nextDate.getFullYear(),
        nextDate.getMonth() + 1,
        nextDate.getDate(),
      ),
      day,
      inMonth: false,
    });
  }

  return cells;
}

export interface ReturnSessionGroup {
  id: string;
  doctorId: DoctorId;
  startDate: string;
  endDate: string;
  days: ScheduleDay[];
}

/**
 * Groups sorted schedule days by doctor into contiguous return periods
 * (if same doctor has dates separated by <= 3 days, e.g. Sunday off, they belong to the same return stint).
 */
export function groupIntoReturnStints(
  schedules: ScheduleDay[],
): ReturnSessionGroup[] {
  const sorted = [...schedules].sort((a, b) => a.date.localeCompare(b.date));
  const groups: ReturnSessionGroup[] = [];

  for (const item of sorted) {
    const last = groups[groups.length - 1];
    if (last && last.doctorId === item.doctorId) {
      const prevTs = Date.parse(last.endDate + "T00:00:00");
      const currTs = Date.parse(item.date + "T00:00:00");
      const diffDays = Math.round((currTs - prevTs) / (1000 * 60 * 60 * 24));
      if (diffDays <= 3) {
        last.days.push(item);
        last.endDate = item.date;
        continue;
      }
    }
    groups.push({
      id: `${item.doctorId}-${item.date}`,
      doctorId: item.doctorId,
      startDate: item.date,
      endDate: item.date,
      days: [item],
    });
  }

  return groups;
}

export function getTodayTaipeiString(): string {
  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Taipei",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    return formatter.format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}
