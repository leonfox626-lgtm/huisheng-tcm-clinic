import type {
  ClinicConfig,
  DoctorId,
  ReturnPeriod,
  ScheduleDay,
  SlotDoctor,
} from "@/types/clinic";

interface LegacyScheduleItem {
  date?: string;
  doctorId?: DoctorId;
  slots?: {
    morning?: boolean | SlotDoctor;
    afternoon?: boolean | SlotDoctor;
    evening?: boolean | SlotDoctor;
  };
  note?: string;
}

const OFFICIAL_BOOKING_URL =
  "https://webreg.timing-pharmacy.com/MobileGO.aspx?code=3812041583";
const OFFICIAL_LINE_URL = "https://line.me/R/ti/p/@666tglnf";
const OFFICIAL_LINE_ID = "@666tglnf";

const DEFAULT_RETURN_PERIODS: ReturnPeriod[] = [
  {
    id: "period-2026-12",
    startDate: "2026-12-21",
    endDate: "2027-01-09",
    label: "12/21 – 1/9 返台看診檔期",
  },
];

function isValidDateString(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

export function isDateInReturnPeriods(
  dateStr: string,
  periods: ReturnPeriod[],
): boolean {
  return periods.some((p) => dateStr >= p.startDate && dateStr <= p.endDate);
}

function normalizeSlotValue(
  value: boolean | SlotDoctor | undefined,
  legacyDoctorId?: DoctorId,
): SlotDoctor {
  if (value === "lin" || value === "yu") return value;
  if (value === true) return legacyDoctorId === "yu" ? "yu" : "lin";
  return null;
}

/**
 * Normalizes periods and schedules, automatically removing any dates outside
 * configured returnPeriods (dates outside returnPeriods are always 休診).
 */
export function normalizeClinicConfigData(raw: ClinicConfig): ClinicConfig {
  const rawPeriods = Array.isArray(raw.returnPeriods)
    ? raw.returnPeriods
    : DEFAULT_RETURN_PERIODS;

  const validPeriods: ReturnPeriod[] = rawPeriods
    .filter(
      (p) =>
        p &&
        isValidDateString(p.startDate) &&
        isValidDateString(p.endDate) &&
        p.startDate <= p.endDate,
    )
    .map((p, idx) => ({
      id: p.id || `period-${idx + 1}`,
      startDate: p.startDate,
      endDate: p.endDate,
      label: p.label?.trim() || undefined,
    }))
    .sort((a, b) => a.startDate.localeCompare(b.startDate));

  const dedupedByDate = new Map<string, ScheduleDay>();

  for (const item of (raw.schedules ?? []) as LegacyScheduleItem[]) {
    if (!isValidDateString(item?.date)) continue;
    // Enforce rule: any date outside returnPeriods is automatically 休診
    if (
      validPeriods.length > 0 &&
      !isDateInReturnPeriods(item.date, validPeriods)
    ) {
      continue;
    }

    const morning = normalizeSlotValue(item.slots?.morning, item.doctorId);
    const afternoon = normalizeSlotValue(item.slots?.afternoon, item.doctorId);
    const evening = normalizeSlotValue(item.slots?.evening, item.doctorId);

    if (!morning && !afternoon && !evening) continue;

    dedupedByDate.set(item.date, {
      date: item.date,
      slots: { morning, afternoon, evening },
      note: item.note?.trim() || undefined,
    });
  }

  const sortedSchedules = Array.from(dedupedByDate.values()).sort((a, b) =>
    a.date.localeCompare(b.date),
  );

  const contact = raw.contact
    ? {
        ...raw.contact,
        bookingUrl:
          !raw.contact.bookingUrl || raw.contact.bookingUrl === "#booking"
            ? OFFICIAL_BOOKING_URL
            : raw.contact.bookingUrl,
        lineUrl:
          !raw.contact.lineUrl || raw.contact.lineUrl === "#line-official"
            ? OFFICIAL_LINE_URL
            : raw.contact.lineUrl,
        lineIdLabel:
          !raw.contact.lineIdLabel ||
          raw.contact.lineIdLabel.includes("@huisheng-tcm")
            ? OFFICIAL_LINE_ID
            : raw.contact.lineIdLabel,
      }
    : raw.contact;

  return {
    ...raw,
    returnPeriods: validPeriods,
    contact,
    schedules: sortedSchedules,
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };
}
