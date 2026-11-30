import type { ClinicConfig, DoctorId, ScheduleDay, SlotDoctor } from "@/types/clinic";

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

function normalizeSlotValue(
  value: boolean | SlotDoctor | undefined,
  legacyDoctorId?: DoctorId,
): SlotDoctor {
  if (value === "lin" || value === "yu") return value;
  if (value === true) return legacyDoctorId === "yu" ? "yu" : "lin";
  return null;
}

const OFFICIAL_BOOKING_URL =
  "https://webreg.timing-pharmacy.com/MobileGO.aspx?code=3812041583";
const OFFICIAL_LINE_URL = "https://line.me/R/ti/p/@666tglnf";
const OFFICIAL_LINE_ID = "@666tglnf";

/**
 * Normalizes and migrates both legacy (1 doctor per day) and new (1 doctor per slot)
 * schedule entries so existing saved data always upgrades seamlessly.
 */
export function normalizeClinicConfigData(raw: ClinicConfig): ClinicConfig {
  const dedupedByDate = new Map<string, ScheduleDay>();

  for (const item of (raw.schedules ?? []) as LegacyScheduleItem[]) {
    if (!item?.date || !/^\d{4}-\d{2}-\d{2}$/.test(item.date)) continue;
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

  // Upgrade legacy placeholder links if still present in saved localStorage/configs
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
    contact,
    schedules: sortedSchedules,
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };
}
