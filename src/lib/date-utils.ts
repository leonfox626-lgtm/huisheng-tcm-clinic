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

export function addDaysToDate(dateStr: string, offsetDays: number): string {
  const { year, month, day } = parseDateParts(dateStr);
  const dt = new Date(year, month - 1, day + offsetDays);
  return toDateString(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
}

/**
 * Returns every date string (inclusive) between startDate and endDate (capped safely at 120 days).
 */
export function getDatesInRange(startDate: string, endDate: string): string[] {
  if (!startDate || !endDate || startDate > endDate) return [];
  const dates: string[] = [];
  let cursor = startDate;
  let safety = 0;
  while (cursor <= endDate && safety < 120) {
    dates.push(cursor);
    cursor = addDaysToDate(cursor, 1);
    safety += 1;
  }
  return dates;
}

/**
 * Splits a date range into Monday-aligned week chunks (preserving only dates inside the range).
 */
export function splitRangeIntoWeeks(
  startDate: string,
  endDate: string,
): Array<{ weekIndex: number; dates: string[] }> {
  const allDates = getDatesInRange(startDate, endDate);
  if (allDates.length === 0) return [];

  const weeks: Array<{ weekIndex: number; dates: string[] }> = [];
  let current: string[] = [];

  for (const d of allDates) {
    const { weekday } = parseDateParts(d);
    if (weekday === 1 && current.length > 0) {
      weeks.push({ weekIndex: weeks.length + 1, dates: current });
      current = [];
    }
    current.push(d);
  }
  if (current.length > 0) {
    weeks.push({ weekIndex: weeks.length + 1, dates: current });
  }
  return weeks;
}

/**
 * Returns the 7 dates (Mon..Sun) of the week containing `dateStr`.
 */
export function getWeekDatesMondayStart(dateStr: string): string[] {
  const { weekday } = parseDateParts(dateStr);
  // weekday: 0=Sun, 1=Mon, ..., 6=Sat -> offset back to Monday
  const diffToMonday = weekday === 0 ? -6 : 1 - weekday;
  const monday = addDaysToDate(dateStr, diffToMonday);
  return Array.from({ length: 7 }, (_, i) => addDaysToDate(monday, i));
}

export function getMonthCalendarCells(
  year: number,
  month: number,
): Array<{ date: string; day: number; inMonth: boolean }> {
  const firstDay = new Date(year, month - 1, 1);
  const startWeekday = firstDay.getDay();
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

export function getDoctorsOnDay(day: ScheduleDay): DoctorId[] {
  const set = new Set<DoctorId>();
  if (day.slots.morning) set.add(day.slots.morning);
  if (day.slots.afternoon) set.add(day.slots.afternoon);
  if (day.slots.evening) set.add(day.slots.evening);
  return Array.from(set);
}

export interface ReturnSessionGroup {
  id: string;
  doctors: DoctorId[];
  startDate: string;
  endDate: string;
  days: ScheduleDay[];
}

/**
 * Groups sorted schedule days into contiguous clinic periods (separated by <= 3 days).
 * Supports mixed-doctor days seamlessly.
 */
export function groupIntoReturnStints(
  schedules: ScheduleDay[],
): ReturnSessionGroup[] {
  const sorted = [...schedules].sort((a, b) => a.date.localeCompare(b.date));
  const groups: ReturnSessionGroup[] = [];

  for (const item of sorted) {
    const dayDoctors = getDoctorsOnDay(item);
    if (dayDoctors.length === 0) continue;

    const last = groups[groups.length - 1];
    if (last) {
      const prevTs = Date.parse(last.endDate + "T00:00:00");
      const currTs = Date.parse(item.date + "T00:00:00");
      const diffDays = Math.round((currTs - prevTs) / (1000 * 60 * 60 * 24));
      if (diffDays <= 3) {
        last.days.push(item);
        last.endDate = item.date;
        for (const d of dayDoctors) {
          if (!last.doctors.includes(d)) last.doctors.push(d);
        }
        continue;
      }
    }
    groups.push({
      id: `${item.date}`,
      doctors: [...dayDoctors],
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
